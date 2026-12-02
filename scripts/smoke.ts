// Local end-to-end scenario on a throwaway anvil node. Uses the exact ABI and bytecode the browser app ships
// and sends transactions the way the app does (gas and fees priced up front, contract creation with no `to`).
// Run `forge build` and `bun run contracts:export` first. Nothing here touches a real network.
import { createPublicClient, createTestClient, createWalletClient, encodeDeployData, encodeFunctionData, http, parseUnits, type Abi, type Address, type Hex } from 'viem';
import { privateKeyToAccount } from 'viem/accounts';
import { foundry } from 'viem/chains';
import { readFileSync } from 'node:fs';
import { agentPayWalletAbi, agentPayWalletBytecode } from '../src/contracts/agentPayWallet';

const PORT = 8600 + Math.floor(Math.random() * 300);
const node = Bun.spawn(['anvil', '--port', String(PORT), '--silent'], { stdout: 'ignore', stderr: 'ignore' });
const rpc = `http://127.0.0.1:${PORT}`;
const pub = createPublicClient({ chain: foundry, transport: http(rpc) });
const test = createTestClient({ chain: foundry, mode: 'anvil', transport: http(rpc) });

// Three separate anvil accounts: owner, agent, payee.
const owner = privateKeyToAccount('0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80');
const agent = privateKeyToAccount('0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d');
const payee = privateKeyToAccount('0x5de4111afa1a4b94908f83103eb1f1706367c2e68ca870fc3fb9a804cdd5f5ac');
const stranger = '0x00000000000000000000000000000000000000f1' as Address;
const as = (a: typeof owner) => createWalletClient({ account: a, chain: foundry, transport: http(rpc) });

let passed = 0;
const ok = (name: string, cond: boolean, extra = '') => {
  if (!cond) throw new Error(`FAIL ${name} ${extra}`);
  passed++;
  console.log('ok  ', name);
};
const U = (n: string) => parseUnits(n, 6);

async function send(signer: typeof owner, to: Address | undefined, data: Hex) {
  const gas = await pub.estimateGas({ account: signer.address, to, data });
  const fees = await pub.estimateFeesPerGas();
  const hash = await as(signer).sendTransaction({ to, data, gas: (gas * 13n) / 10n, maxFeePerGas: fees.maxFeePerGas, maxPriorityFeePerGas: fees.maxPriorityFeePerGas });
  const r = await pub.waitForTransactionReceipt({ hash });
  if (r.status !== 'success') throw new Error('transaction reverted');
  return r;
}
async function revertName(signer: typeof owner, address: Address, abi: Abi, functionName: string, args: unknown[] = []) {
  try {
    await pub.simulateContract({ account: signer.address, address, abi, functionName, args });
    return null;
  } catch (e) {
    const err = e as { walk?: (f: (x: unknown) => boolean) => { data?: { errorName?: string } } | null };
    return err.walk?.((x) => !!(x as { data?: { errorName?: string } })?.data?.errorName)?.data?.errorName ?? 'unknown';
  }
}

try {
  for (let i = 0; i < 50; i++) {
    try { await pub.getChainId(); break; } catch { await Bun.sleep(100); }
  }
  const mock = JSON.parse(readFileSync('contracts/out/AgentPayMocks.sol/MockUSDC.json', 'utf8'));
  const usdc = (await send(owner, undefined, encodeDeployData({ abi: mock.abi, bytecode: mock.bytecode.object }))).contractAddress!;
  const erc20 = mock.abi as Abi;
  const wallet = (await send(owner, undefined, encodeDeployData({
    abi: agentPayWalletAbi, bytecode: agentPayWalletBytecode as Hex,
    args: [owner.address, agent.address, usdc, U('5'), U('10')],
  }))).contractAddress!;
  const W = { address: wallet, abi: agentPayWalletAbi } as const;
  const read = <T,>(fn: string, args: unknown[] = []) => pub.readContract({ ...W, functionName: fn as never, args: args as never }) as Promise<T>;
  const bal = async (a: Address) => (await pub.readContract({ address: usdc, abi: erc20, functionName: 'balanceOf', args: [a] })) as bigint;
  const call = (signer: typeof owner, fn: string, args: unknown[] = []) => send(signer, wallet, encodeFunctionData({ abi: agentPayWalletAbi, functionName: fn as never, args: args as never }));
  const status = async (id: bigint) => Number(await read<number>('statusOf', [id]));
  const S = { Pending: 0, PaidAuto: 1, PaidApproved: 2, Rejected: 3, Declined: 4, Expired: 5, Cancelled: 6 };

  // ---- setup: 5 USDC per payment, 10 per day, 20 deposited, payee approved
  await send(owner, usdc, encodeFunctionData({ abi: erc20, functionName: 'mint', args: [owner.address, U('20')] }));
  await send(owner, usdc, encodeFunctionData({ abi: erc20, functionName: 'transfer', args: [wallet, U('20')] }));
  await call(owner, 'setRecipient', [payee.address, true]);
  ok('setup: owner, agent and payee are three different accounts', new Set([owner.address, agent.address, payee.address]).size === 3);
  ok('setup: wallet holds 20 USDC', (await bal(wallet)) === U('20'));

  // ---- the scenario from the spec
  await call(agent, 'requestPayment', [payee.address, U('4')]);
  ok('1. 4 USDC -> Paid (auto); contract keeps 16', (await status(0n)) === S.PaidAuto && (await bal(wallet)) === U('16'));
  await call(agent, 'requestPayment', [payee.address, U('7')]);
  ok('2. 7 USDC -> Needs approval; contract still 16', (await status(1n)) === S.Pending && (await bal(wallet)) === U('16'));
  await call(owner, 'approveRequest', [1n]);
  ok('3. owner approves: Paid (owner approved); contract 9, spent today 11', (await status(1n)) === S.PaidApproved && (await bal(wallet)) === U('9') && (await read<bigint>('spentToday')) === U('11'));
  ok('3b. payee received 4 + 7', (await bal(payee.address)) === U('11'));
  await call(agent, 'requestPayment', [payee.address, U('1')]);
  ok('4. 1 more USDC -> Needs approval (daily limit)', (await status(2n)) === S.Pending);
  await call(owner, 'freeze');
  ok('5. freeze cancels the waiting request', (await status(2n)) === S.Cancelled);
  ok('5b. frozen agent cannot send a new request', (await revertName(agent, wallet, agentPayWalletAbi, 'requestPayment', [payee.address, U('1')])) === 'WalletFrozen');
  ok('5c. cancelled request cannot be approved', (await revertName(owner, wallet, agentPayWalletAbi, 'approveRequest', [2n])) === 'RequestCancelled');
  await call(owner, 'withdraw', [U('1')]);
  ok('5d. owner can withdraw while frozen', (await bal(wallet)) === U('8') && (await bal(owner.address)) === U('1'));
  await call(owner, 'unfreeze');
  ok('6. unfrozen: old request stays cancelled', (await status(2n)) === S.Cancelled);
  await call(agent, 'requestPayment', [payee.address, U('1')]);
  ok('6b. unfrozen: agent can create a new request (waits, daily limit passed)', (await status(3n)) === S.Pending);

  // ---- edge cases
  await call(agent, 'requestPayment', [stranger, U('1')]);
  ok('unlisted recipient: Declined, nothing waiting, nothing moved', (await status(4n)) === S.Declined && (await bal(stranger)) === 0n);
  ok('approving a declined request is refused', (await revertName(owner, wallet, agentPayWalletAbi, 'approveRequest', [4n])) === 'RequestNotPending');
  await call(owner, 'setRecipient', [payee.address, false]);
  ok('recipient removed while a request waits: approval refused', (await revertName(owner, wallet, agentPayWalletAbi, 'approveRequest', [3n])) === 'RecipientNotAllowed');
  await call(owner, 'setRecipient', [payee.address, true]);
  await call(owner, 'approveRequest', [3n]);
  ok('after the recipient is back the request can be approved', (await status(3n)) === S.PaidApproved);
  ok('double approval is refused', (await revertName(owner, wallet, agentPayWalletAbi, 'approveRequest', [3n])) === 'RequestNotPending');
  ok('a stranger cannot send requests', (await revertName(payee, wallet, agentPayWalletAbi, 'requestPayment', [payee.address, U('1')])) === 'UnauthorizedAgent');
  ok('only the owner can approve', (await revertName(agent, wallet, agentPayWalletAbi, 'approveRequest', [0n])) !== null);

  await call(agent, 'requestPayment', [payee.address, U('7')]);
  const waiting = (await read<bigint>('requestCount')) - 1n;
  await test.increaseTime({ seconds: 24 * 3600 + 5 });
  await test.mine({ blocks: 1 });
  ok('request left waiting for over 24 hours expires', (await status(waiting)) === S.Expired);
  ok('an expired request cannot be approved', (await revertName(owner, wallet, agentPayWalletAbi, 'approveRequest', [waiting])) === 'RequestExpired');
  ok('new UTC day: spent today resets', (await read<bigint>('spentToday')) === 0n);
  await call(agent, 'requestPayment', [payee.address, U('2')]);
  ok('new UTC day: auto-pay works again', (await status(waiting + 1n)) === S.PaidAuto);
  await call(owner, 'withdraw', [await bal(wallet)]);
  await call(agent, 'requestPayment', [payee.address, U('1')]);
  ok('empty wallet: request is Declined (not enough USDC)', (await status(waiting + 2n)) === S.Declined);

  // History paging view
  const page = await read<readonly { status: number }[]>('getRequests', [0n, 5n]);
  ok('getRequests pages in order with effective status', page.length === 5 && Number(page[2].status) === S.Cancelled);

  // ---- the reference agent script, against this local node
  await send(owner, usdc, encodeFunctionData({ abi: erc20, functionName: 'mint', args: [owner.address, U('10')] }));
  await send(owner, usdc, encodeFunctionData({ abi: erc20, functionName: 'transfer', args: [wallet, U('10')] }));
  const run = async (key: string | undefined, argv: string[]) => {
    const env: Record<string, string> = { ...(process.env as Record<string, string>), ARC_RPC_URL: rpc, ARC_CHAIN_ID: String(foundry.id) };
    delete env.AGENT_PRIVATE_KEY;
    if (key) env.AGENT_PRIVATE_KEY = key;
    const p = Bun.spawn(['bun', 'scripts/agent-pay.ts', ...argv], { env, stdout: 'pipe', stderr: 'pipe' });
    const [out, err] = await Promise.all([new Response(p.stdout).text(), new Response(p.stderr).text(), p.exited]);
    return { out, err, code: p.exitCode };
  };
  const base = ['--wallet', wallet, '--to', payee.address];
  const AGENT_KEY = '0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d';
  const auto = await run(AGENT_KEY, ['pay', ...base, '--amount', '1']);
  if (!auto.out) throw new Error(`agent script failed: ${auto.err}`);
  const autoJson = JSON.parse(auto.out);
  ok('agent script: small payment is Paid and reports txHash, requestId, status', auto.code === 0 && autoJson.status === 'PaidAuto' && autoJson.paid === true && /^0x[0-9a-f]{64}$/.test(autoJson.txHash) && autoJson.requestId !== undefined);
  const big = await run(AGENT_KEY, ['pay', ...base, '--amount', '7']);
  const bigJson = JSON.parse(big.out);
  ok('agent script: large payment is Pending and says it is not paid yet', big.code === 0 && bigJson.status === 'Pending' && bigJson.paid === false && bigJson.waiting === true);
  const before = await run(undefined, ['status', '--wallet', wallet, '--request-id', bigJson.requestId]);
  ok('agent script: status shows waiting, not paid', JSON.parse(before.out).waiting === true && JSON.parse(before.out).paid === false);
  await call(owner, 'approveRequest', [BigInt(bigJson.requestId)]);
  const after = await run(undefined, ['status', '--wallet', wallet, '--request-id', bigJson.requestId, '--watch', '--interval', '1']);
  ok('agent script: after approval status is PaidApproved and paid', JSON.parse(after.out).status === 'PaidApproved' && JSON.parse(after.out).paid === true && after.code === 0);
  const wrong = await run('0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80', ['pay', ...base, '--amount', '1']);
  ok('agent script: refuses a signer that is not the agent, and never prints a key', wrong.code === 1 && wrong.err.includes('not this wallet') && !wrong.out.includes('ac0974') && !wrong.err.includes('ac0974'));
  const nokey = await run(undefined, ['pay', ...base, '--amount', '1']);
  ok('agent script: refuses to run without a signer', nokey.code === 1 && nokey.err.includes('No signer'));
  await call(owner, 'freeze');
  const frozen = await run(AGENT_KEY, ['pay', ...base, '--amount', '1']);
  ok('agent script: refuses while the agent is frozen', frozen.code === 1 && frozen.err.includes('frozen'));

  console.log(`\nAll ${passed} smoke checks passed.`);
} catch (e) {
  console.error(e instanceof Error ? e.message : e);
  process.exitCode = 1;
} finally {
  node.kill();
}
