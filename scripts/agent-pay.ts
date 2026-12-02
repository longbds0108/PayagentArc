#!/usr/bin/env bun
// Reference integration for an AI agent: send a payment request from the agent's own signer, then read it back.
//
//   AGENT_PRIVATE_KEY=0x... bun scripts/agent-pay.ts pay --wallet 0xWALLET --to 0xRECIPIENT --amount 4
//   bun scripts/agent-pay.ts status --wallet 0xWALLET --request-id 3 [--watch]
//
// The signer is supplied at run time through AGENT_PRIVATE_KEY (or `--key-stdin`). The key is never written to
// disk, never put in an argument, and never printed. Everything the script prints is JSON on stdout.
//
// Optional environment: ARC_RPC_URL (default: Arc Testnet public RPC), ARC_CHAIN_ID (default 5042002).
// Exit codes: 0 ok / paid, 1 error, 2 request finished but was not paid, 3 still waiting after --timeout.
import { createPublicClient, createWalletClient, encodeFunctionData, http, isAddress, parseEventLogs, parseUnits, type Address, type Hex } from 'viem';
import { privateKeyToAccount } from 'viem/accounts';
import { arcTestnet } from 'viem/chains';
import { agentPayWalletAbi } from '../src/contracts/agentPayWallet';

const STATUS = ['Pending', 'PaidAuto', 'PaidApproved', 'Rejected', 'Declined', 'Expired', 'Cancelled'] as const;
const REASON = ['None', 'OverPerTxLimit', 'OverDailyLimit', 'RecipientNotAllowed', 'InsufficientBalance'] as const;
const PAID = new Set(['PaidAuto', 'PaidApproved']);

const rpcUrl = process.env.ARC_RPC_URL?.trim() || arcTestnet.rpcUrls.default.http[0];
const expectedChainId = Number(process.env.ARC_CHAIN_ID ?? arcTestnet.id);

function fail(message: string, code = 1): never {
  console.error(JSON.stringify({ error: message }));
  process.exit(code);
}

function args(argv: string[]) {
  const out: Record<string, string | true> = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) continue;
    const next = argv[i + 1];
    if (next === undefined || next.startsWith('--')) out[a.slice(2)] = true;
    else {
      out[a.slice(2)] = next;
      i++;
    }
  }
  return out;
}

const jsonSafe = (v: unknown) => JSON.stringify(v, (_, x) => (typeof x === 'bigint' ? x.toString() : x), 2);

async function readKey(fromStdin: boolean): Promise<Hex> {
  const raw = (fromStdin ? await Bun.stdin.text() : process.env.AGENT_PRIVATE_KEY ?? '').trim();
  if (!raw) fail('No signer. Set AGENT_PRIVATE_KEY in the environment, or pass --key-stdin and pipe the key in.');
  const key = (raw.startsWith('0x') ? raw : `0x${raw}`) as Hex;
  if (!/^0x[0-9a-fA-F]{64}$/.test(key)) fail('The signer is not a 32-byte hex private key.');
  return key;
}

function parseAmount(v: string | true | undefined): bigint {
  if (typeof v !== 'string' || !/^\d{1,12}(\.\d{1,6})?$/.test(v)) fail('--amount must be a USDC amount with up to 6 decimals, e.g. 4 or 4.25.');
  const n = parseUnits(v, 6);
  if (n === 0n) fail('--amount must be above 0.');
  return n;
}

function walletArg(v: string | true | undefined): Address {
  if (typeof v !== 'string' || !isAddress(v)) fail('--wallet must be the Agent Pay wallet contract address.');
  return v as Address;
}

// ARC_CHAIN_ID only differs from Arc Testnet for local rehearsals against a throwaway node.
const chain = expectedChainId === arcTestnet.id ? arcTestnet : { ...arcTestnet, id: expectedChainId };
const client = createPublicClient({ chain, transport: http(rpcUrl) });

async function requireChain() {
  const id = await client.getChainId();
  if (id !== expectedChainId) fail(`Wrong network: the RPC reports chain ${id}, expected ${expectedChainId}.`);
}

async function readRequest(wallet: Address, id: bigint) {
  const r = await client.readContract({ address: wallet, abi: agentPayWalletAbi, functionName: 'getRequest', args: [id] });
  const status = STATUS[Number(r.status)];
  return {
    wallet,
    requestId: id.toString(),
    status,
    reason: REASON[Number(r.reason)],
    to: r.to,
    amount: r.amount.toString(),
    amountUsdc: (Number(r.amount) / 1e6).toString(),
    createdAt: Number(r.createdAt),
    expiresAt: Number(r.expiresAt),
    /** True only once the USDC has actually moved to the recipient. */
    paid: PAID.has(status),
    /** True while the owner can still approve it. */
    waiting: status === 'Pending',
  };
}

async function pay(opts: Record<string, string | true>) {
  const wallet = walletArg(opts.wallet);
  if (typeof opts.to !== 'string' || !isAddress(opts.to)) fail('--to must be a recipient address.');
  const to = opts.to as Address;
  const amount = parseAmount(opts.amount);
  const account = privateKeyToAccount(await readKey(opts['key-stdin'] === true));

  await requireChain();
  const code = await client.getCode({ address: wallet });
  if (!code || code === '0x') fail('There is no contract at --wallet on this network.');

  const [agent, frozen, token] = await Promise.all([
    client.readContract({ address: wallet, abi: agentPayWalletAbi, functionName: 'agent' }),
    client.readContract({ address: wallet, abi: agentPayWalletAbi, functionName: 'frozen' }),
    client.readContract({ address: wallet, abi: agentPayWalletAbi, functionName: 'usdc' }),
  ]).catch(() => fail('The contract at --wallet does not answer like an Agent Pay wallet.'));

  if (agent.toLowerCase() !== account.address.toLowerCase()) fail(`The signer ${account.address} is not this wallet's agent (${agent}).`);
  if (frozen) fail('The agent is frozen by the owner. Nothing was sent.');

  const data = encodeFunctionData({ abi: agentPayWalletAbi, functionName: 'requestPayment', args: [to, amount] });
  const [gas, fees] = await Promise.all([client.estimateGas({ account: account.address, to: wallet, data }), client.estimateFeesPerGas()]).catch((e) =>
    fail(`The wallet would refuse this request: ${(e as { shortMessage?: string }).shortMessage ?? 'estimation failed'}.`),
  );

  const signer = createWalletClient({ account, chain, transport: http(rpcUrl) });
  const txHash = await signer
    .sendTransaction({ to: wallet, data, gas: (gas * 13n) / 10n, maxFeePerGas: fees.maxFeePerGas, maxPriorityFeePerGas: fees.maxPriorityFeePerGas })
    .catch((e) => fail(`Could not send: ${(e as { shortMessage?: string }).shortMessage ?? 'rejected'}.`));
  const receipt = await client.waitForTransactionReceipt({ hash: txHash, timeout: 120_000 }).catch(() => fail(`Sent ${txHash} but it is not confirmed yet. Check it, then run the status command.`));
  if (receipt.status !== 'success') fail(`The transaction ${txHash} reverted. No payment was made.`);

  const log = parseEventLogs({ abi: agentPayWalletAbi, eventName: 'PaymentRequested', logs: receipt.logs }).find((l) => l.address.toLowerCase() === wallet.toLowerCase());
  if (!log) fail(`The transaction ${txHash} confirmed but this wallet recorded no request in it.`);

  const status = STATUS[Number(log.args.status)];
  console.log(
    jsonSafe({
      txHash,
      requestId: log.args.id.toString(),
      status,
      reason: REASON[Number(log.args.reason)],
      wallet,
      token,
      to,
      amount: amount.toString(),
      paid: PAID.has(status),
      waiting: status === 'Pending',
      next:
        status === 'Pending'
          ? `Waiting for the owner. Check with: bun scripts/agent-pay.ts status --wallet ${wallet} --request-id ${log.args.id} --watch`
          : undefined,
    }),
  );
  process.exit(status === 'Declined' ? 2 : 0);
}

async function status(opts: Record<string, string | true>) {
  const wallet = walletArg(opts.wallet);
  if (typeof opts['request-id'] !== 'string' || !/^\d+$/.test(opts['request-id'])) fail('--request-id must be a whole number.');
  const id = BigInt(opts['request-id']);
  await requireChain();
  const count = await client.readContract({ address: wallet, abi: agentPayWalletAbi, functionName: 'requestCount' }).catch(() => fail('Could not read the wallet.'));
  if (id >= count) fail(`There is no request ${id}. The wallet has ${count}.`);

  const watch = opts.watch === true;
  const deadline = Date.now() + Number(opts.timeout ?? 3600) * 1000;
  const every = Number(opts.interval ?? 5) * 1000;
  for (;;) {
    const r = await readRequest(wallet, id);
    if (!watch || !r.waiting) {
      console.log(jsonSafe(r));
      process.exit(r.paid || r.waiting ? 0 : 2);
    }
    if (Date.now() > deadline) {
      console.log(jsonSafe(r));
      process.exit(3);
    }
    await Bun.sleep(every);
  }
}

const [command, ...rest] = process.argv.slice(2);
const opts = args(rest);
if (command === 'pay') await pay(opts);
else if (command === 'status') await status(opts);
else fail('Usage: agent-pay.ts pay --wallet 0x… --to 0x… --amount 4   |   agent-pay.ts status --wallet 0x… --request-id N [--watch]');
