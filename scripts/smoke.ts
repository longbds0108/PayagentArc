// Local end-to-end check of the exported ABI and bytecode on an anvil node.
// Usage: anvil &  then  bun scripts/smoke.ts
import { readFileSync } from 'node:fs';
import { createPublicClient, createWalletClient, erc20Abi, http, parseEventLogs, type Address, type Hex } from 'viem';
import { privateKeyToAccount } from 'viem/accounts';
import { foundry } from 'viem/chains';
import { agentPayWalletAbi, agentPayWalletBytecode } from '../src/contracts/agentPayWallet';

const rpc = process.env.SMOKE_RPC ?? 'http://127.0.0.1:8545';
// Public anvil dev keys. Local node only.
const KEYS = [
  '0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80',
  '0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d',
  '0x5de4111afa1a4b94908f83103eb1f1706367c2e68ca870fc3fb9a804cdab365a',
] as const;
const [owner, agent, payee] = KEYS.map((k) => privateKeyToAccount(k));
const pub = createPublicClient({ chain: foundry, transport: http(rpc) });
const walletFor = (account: typeof owner) => createWalletClient({ account, chain: foundry, transport: http(rpc) });
const ownerW = walletFor(owner!);
const agentW = walletFor(agent!);

const ok = (cond: unknown, msg: string) => {
  if (!cond) throw new Error(`FAIL: ${msg}`);
  console.log(`ok   ${msg}`);
};
const wait = (hash: Hex) => pub.waitForTransactionReceipt({ hash });
const U = (n: number) => BigInt(n) * 1_000_000n;

const mock = JSON.parse(readFileSync('contracts/out/AgentPayMocks.sol/MockUSDC.json', 'utf8'));
const mockHash = await ownerW.deployContract({ abi: mock.abi, bytecode: mock.bytecode.object as Hex });
const usdc = (await wait(mockHash)).contractAddress as Address;
await wait(await ownerW.writeContract({ address: usdc, abi: mock.abi, functionName: 'mint', args: [owner!.address, U(1000)] }));

const dep = await wait(
  await ownerW.deployContract({
    abi: agentPayWalletAbi,
    bytecode: agentPayWalletBytecode as Hex,
    args: [owner!.address, agent!.address, usdc, U(5), U(10)],
  }),
);
const wallet = dep.contractAddress as Address;
ok(wallet, 'wallet deployed from exported bytecode');

const read = <T,>(fn: string, args: unknown[] = []) =>
  pub.readContract({ address: wallet, abi: agentPayWalletAbi, functionName: fn as never, args: args as never }) as Promise<T>;
const w = (c: typeof ownerW, fn: string, args: unknown[] = []) =>
  c.writeContract({ address: wallet, abi: agentPayWalletAbi, functionName: fn as never, args: args as never } as never).then(wait);

ok((await read<Address>('owner')) === owner!.address, 'owner set');
ok((await read<Address>('agent')) === agent!.address, 'agent set');

await wait(await ownerW.writeContract({ address: usdc, abi: erc20Abi, functionName: 'transfer', args: [wallet, U(15)] }));
ok((await pub.readContract({ address: usdc, abi: erc20Abi, functionName: 'balanceOf', args: [wallet] })) === U(15), 'funded with 15 USDC');

await w(ownerW, 'setRecipient', [payee!.address, true]);
ok(((await read<Address[]>('recipients')).length) === 1, 'recipient approved');

const req = async (to: Address, amount: bigint) => {
  const r = await w(agentW, 'requestPayment', [to, amount]);
  const log = parseEventLogs({ abi: agentPayWalletAbi, eventName: 'PaymentRequested', logs: r.logs })[0]!;
  return { id: log.args.id, status: Number(log.args.status), reason: Number(log.args.reason) };
};

const a = await req(payee!.address, U(4));
ok(a.status === 1, 'request 4 USDC: paid automatically');
ok((await read<bigint>('spentToday')) === U(4), 'spent today is 4 USDC');
const b = await req(payee!.address, U(7));
ok(b.status === 0 && b.reason === 1, 'request 7 USDC: needs approval (over per-payment limit)');
ok((await pub.readContract({ address: usdc, abi: erc20Abi, functionName: 'balanceOf', args: [wallet] })) === U(11), 'pending request did not move funds');
const c = await req('0x000000000000000000000000000000000000dEaD', U(1));
ok(c.status === 4 && c.reason === 3, 'unapproved recipient: declined, recorded');

await w(ownerW, 'approveRequest', [b.id]);
ok((await read<bigint>('spentToday')) === U(11), 'approved payment counts toward today (11 USDC)');
ok((await pub.readContract({ address: usdc, abi: erc20Abi, functionName: 'balanceOf', args: [payee!.address] })) === U(11), 'recipient received 4 + 7 USDC');

const d = await req(payee!.address, U(1));
ok(d.status === 0 && d.reason === 2, 'next payment waits (daily limit passed)');
await w(ownerW, 'freeze');
const pageRaw = await pub.readContract({ address: wallet, abi: agentPayWalletAbi, functionName: 'getRequests', args: [0n, 60n] });
ok(pageRaw.length === 4 && Number(pageRaw[3]!.status) === 6, 'freeze cancels the pending request');
await w(ownerW, 'withdraw', [U(2)]);
ok((await pub.readContract({ address: usdc, abi: erc20Abi, functionName: 'balanceOf', args: [wallet] })) === U(2), 'owner can withdraw while frozen');

console.log('\nAll smoke checks passed.');
