import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useRef, useState } from 'react';
import {
  BaseError,
  encodeFunctionData,
  erc20Abi,
  type Abi,
  type Address,
  type ContractFunctionArgs,
  type ContractFunctionName,
  type EncodeFunctionDataParameters,
  type Hash,
  type Hex,
  type TransactionReceipt,
} from 'viem';
import { useAccount, usePublicClient, useReadContracts, useSendTransaction } from 'wagmi';
import { arc, Status, USDC_ADDRESS } from '@/app/chain';
import { AppError, describeTxError, named } from '@/app/errors';
import { canAfford, gasLimitFor, worstCaseFeeNative } from '@/app/money';
import { classifyWallet, type WalletProbe } from '@/app/probe';
import { pageBounds, scanPending, type PendingScan, type Req } from '@/app/requests';
import { agentPayWalletAbi } from '@/contracts/agentPayWallet';

export type { Req };
export { AppError, describeTxError };

type ArcClient = NonNullable<ReturnType<typeof usePublicClient>>;

/* ---------- reading the wallet ---------- */

export interface WalletState {
  owner: Address;
  agent: Address;
  perTxLimit: bigint;
  dailyLimit: bigint;
  frozen: boolean;
  spentToday: bigint;
  requestCount: bigint;
  recipients: readonly Address[];
  balance: bigint;
  createdAtBlock: bigint;
}

/**
 * Reads the wallet and says what the address is: loading, an RPC problem, no contract, a different contract, or ready.
 * `fast` polls quickly for a wallet that was just deployed and may not be visible to every RPC node yet.
 */
export function useWalletState(wallet: Address, fast = false) {
  const client = usePublicClient({ chainId: arc.id });
  const codeQ = useQuery({
    queryKey: ['agentpay', wallet, 'code'],
    enabled: !!client,
    retry: 1,
    staleTime: 30_000,
    refetchInterval: (q) => (fast && (!q.state.data || q.state.data === '0x') ? 2_000 : false),
    queryFn: async () => (await client?.getCode({ address: wallet })) ?? '0x',
  });
  const hasCode = !!codeQ.data && codeQ.data !== '0x';

  const base = { address: wallet, abi: agentPayWalletAbi, chainId: arc.id } as const;
  const q = useReadContracts({
    allowFailure: true,
    contracts: [
      { ...base, functionName: 'owner' },
      { ...base, functionName: 'agent' },
      { ...base, functionName: 'perTxLimit' },
      { ...base, functionName: 'dailyLimit' },
      { ...base, functionName: 'frozen' },
      { ...base, functionName: 'spentToday' },
      { ...base, functionName: 'requestCount' },
      { ...base, functionName: 'recipients' },
      { ...base, functionName: 'createdAtBlock' },
      { address: USDC_ADDRESS, abi: erc20Abi, functionName: 'balanceOf', args: [wallet], chainId: arc.id },
      { ...base, functionName: 'usdc' },
    ],
    query: { enabled: hasCode, refetchInterval: fast ? 2_000 : 8_000 },
  });

  const r = q.data;
  const failedCalls = r ? r.filter((x) => x.status !== 'success').length : 0;
  const tokenMatches = r && r[10]?.status === 'success' ? String(r[10].result).toLowerCase() === USDC_ADDRESS.toLowerCase() : null;

  const probe: WalletProbe = classifyWallet({
    code: { phase: codeQ.isError ? 'error' : codeQ.isLoading || codeQ.isPending ? 'loading' : 'success', value: codeQ.data },
    reads: { phase: q.isError ? 'error' : q.isLoading || (hasCode && !r) ? 'loading' : 'success', failedCalls },
    tokenMatches,
  });

  let state: WalletState | null = null;
  if (probe.kind === 'ready' && r) {
    state = {
      owner: r[0].result as Address,
      agent: r[1].result as Address,
      perTxLimit: r[2].result as bigint,
      dailyLimit: r[3].result as bigint,
      frozen: r[4].result as boolean,
      spentToday: r[5].result as bigint,
      requestCount: r[6].result as bigint,
      recipients: r[7].result as readonly Address[],
      createdAtBlock: r[8].result as bigint,
      balance: r[9].result as bigint,
    };
  }

  const refetch = useCallback(async () => {
    await codeQ.refetch();
    await q.refetch();
  }, [codeQ, q]);

  return { state, probe, refetch };
}

/* ---------- reading requests ---------- */

const rawPage = async (client: ArcClient, wallet: Address, offset: number, limit: number): Promise<Req[]> => {
  const rows = await client.readContract({
    address: wallet,
    abi: agentPayWalletAbi,
    functionName: 'getRequests',
    args: [BigInt(offset), BigInt(limit)],
  });
  return rows.map((r, i) => ({
    id: offset + i,
    to: r.to,
    amount: r.amount,
    createdAt: r.createdAt,
    expiresAt: r.expiresAt,
    status: Number(r.status),
    reason: Number(r.reason),
  }));
};

const HISTORY_PAGE = 20;
const PENDING_PAGE = 100;

/** Every request still waiting for the owner, wherever it sits in the history. Errors are surfaced, not hidden. */
export function usePendingRequests(wallet: Address, count: bigint | undefined) {
  const client = usePublicClient({ chainId: arc.id });
  return useQuery<PendingScan>({
    queryKey: ['agentpay', wallet, 'pending', count?.toString()],
    enabled: !!client && count !== undefined,
    refetchInterval: 15_000,
    retry: 1,
    queryFn: () =>
      scanPending({
        count: Number(count),
        pageSize: PENDING_PAGE,
        pendingStatus: Status.Pending,
        nowSeconds: Math.floor(Date.now() / 1000),
        fetchPage: (offset, limit) => (client ? rawPage(client, wallet, offset, limit) : Promise.resolve([])),
      }),
  });
}

/** History, newest first, one page at a time. Loading older pages is explicit. */
export function useRequestHistory(wallet: Address, count: bigint | undefined) {
  const client = usePublicClient({ chainId: arc.id });
  return useInfiniteQuery({
    queryKey: ['agentpay', wallet, 'history'],
    enabled: !!client && count !== undefined,
    retry: 1,
    initialPageParam: Number(count ?? 0n),
    queryFn: async ({ pageParam }) => {
      const { offset, limit } = pageBounds(pageParam, HISTORY_PAGE);
      const items = client && limit > 0 ? await rawPage(client, wallet, offset, limit) : [];
      return { offset, items: items.reverse() };
    },
    getNextPageParam: (last) => (last.offset > 0 ? last.offset : undefined),
  });
}

export interface TxHashes {
  /** The transaction that created each request. */
  requestTx: Map<number, Hash>;
  /** The transaction that approved or rejected it. */
  resolveTx: Map<number, Hash>;
  /** True when the scan could not cover the whole history, so some links are missing. */
  partial: boolean;
}

/** Maps request ids to their transactions. Arc's RPC rejects log ranges of ~10,000 blocks, so scan in small steps. */
export function useTxHashes(wallet: Address, fromBlock: bigint | undefined, count: bigint | undefined) {
  const client = usePublicClient({ chainId: arc.id });
  return useQuery<TxHashes>({
    queryKey: ['agentpay', wallet, 'hashes', count?.toString()],
    enabled: !!client && fromBlock !== undefined && count !== undefined && count > 0n,
    staleTime: 15_000,
    queryFn: async () => {
      const out: TxHashes = { requestTx: new Map(), resolveTx: new Map(), partial: false };
      if (!client || fromBlock === undefined) return out;
      const head = await client.getBlockNumber();
      const names = ['PaymentRequested', 'RequestApproved', 'RequestRejected'];
      const events = agentPayWalletAbi.filter((x) => x.type === 'event' && names.includes(x.name));
      const STEP = 9_000n;
      let to: bigint = head;
      for (let i = 0; i < 60 && to >= fromBlock; i++) {
        const from: bigint = to - STEP + 1n > fromBlock ? to - STEP + 1n : fromBlock;
        try {
          const logs = await client.getLogs({ address: wallet, events, fromBlock: from, toBlock: to, strict: true });
          for (const log of logs) {
            const id = Number((log.args as { id: bigint }).id);
            (log.eventName === 'PaymentRequested' ? out.requestTx : out.resolveTx).set(id, log.transactionHash);
          }
        } catch {
          out.partial = true;
          break;
        }
        if (from === fromBlock) return out;
        to = from - 1n;
      }
      out.partial = true;
      return out;
    },
  });
}

/** Refetches everything that depends on wallet state after a confirmed transaction. */
export function useRefreshWallet(wallet: Address, refetchState: () => Promise<void>) {
  const qc = useQueryClient();
  return useCallback(() => {
    void refetchState();
    void qc.invalidateQueries({ queryKey: ['agentpay', wallet, 'pending'] });
    void qc.invalidateQueries({ queryKey: ['agentpay', wallet, 'hashes'] });
    void qc.resetQueries({ queryKey: ['agentpay', wallet, 'history'] });
  }, [qc, refetchState, wallet]);
}

/* ---------- errors ---------- */

/* ---------- sending ---------- */

export interface TxQuote {
  gasLimit: bigint;
  maxFeePerGas: bigint;
  maxPriorityFeePerGas: bigint;
  /** Worst-case fee in native units (18 decimals). */
  feeNative: bigint;
  /** The sender's balance in native units (18 decimals). */
  nativeBalance: bigint;
}

/** Prices a transaction through the app's own Arc RPC. */
export async function quoteTx(client: ArcClient, from: Address, to: Address | undefined, data: Hex): Promise<TxQuote> {
  const [gas, fees, nativeBalance] = await Promise.all([
    client.estimateGas({ account: from, to, data }),
    client.estimateFeesPerGas(),
    client.getBalance({ address: from }),
  ]);
  const gasLimit = gasLimitFor(gas);
  return {
    gasLimit,
    maxFeePerGas: fees.maxFeePerGas,
    maxPriorityFeePerGas: fees.maxPriorityFeePerGas,
    feeNative: worstCaseFeeNative(gasLimit, fees.maxFeePerGas),
    nativeBalance,
  };
}

/**
 * Sends transactions with gas and fees worked out through the app's Arc RPC instead of the wallet's own.
 * Checks the sender can pay the fee plus any USDC moved in the same transaction (`spendUsdc`), because on Arc
 * the fee and the funds come from one USDC balance.
 */
export function useChainSend() {
  const { address } = useAccount();
  const client = usePublicClient({ chainId: arc.id });
  const { sendTransactionAsync } = useSendTransaction();

  const send = useCallback(
    async (to: Address | undefined, data: Hex, spendUsdc = 0n): Promise<Hash> => {
      if (!client || !address) throw new AppError('Connect your wallet first.');
      const q = await quoteTx(client, address, to, data);
      if (!canAfford(q.nativeBalance, q.feeNative, spendUsdc)) {
        throw new AppError(
          spendUsdc > 0n
            ? 'Not enough USDC to cover this amount and the network fee. Lower the amount or use Max.'
            : 'Not enough USDC to pay the network fee. Get test USDC from the faucet.',
        );
      }
      return sendTransactionAsync({
        to,
        data,
        gas: q.gasLimit,
        maxFeePerGas: q.maxFeePerGas,
        maxPriorityFeePerGas: q.maxPriorityFeePerGas,
        chainId: arc.id,
      });
    },
    [address, client, sendTransactionAsync],
  );

  const call = useCallback(
    <const abi extends Abi, fn extends ContractFunctionName<abi, 'nonpayable' | 'payable'>>(p: {
      address: Address;
      abi: abi;
      functionName: fn;
      args?: ContractFunctionArgs<abi, 'nonpayable' | 'payable', fn>;
      chainId?: number;
      /** USDC (6 decimals) that leaves the sender's balance in this transaction, besides the fee. */
      spendUsdc?: bigint;
    }): Promise<Hash> => {
      const data = encodeFunctionData({ abi: p.abi, functionName: p.functionName, args: p.args } as unknown as EncodeFunctionDataParameters);
      return send(p.address, data, p.spendUsdc);
    },
    [send],
  );

  return { send, call };
}

export type TxPhase = 'idle' | 'signing' | 'confirming' | 'success' | 'cancelled' | 'reverted' | 'timeout' | 'error';
export interface TxState {
  phase: TxPhase;
  hash?: Hash;
  message?: string;
  /** Raw error text from the wallet or node, shown under the message to help find the cause. */
  detail?: string;
}

const RECEIPT_TIMEOUT_MS = 90_000;

/** Runs one wallet transaction and reports each real stage: waiting for signature, sent, confirming, done or failed. */
export function useTx() {
  const { chainId } = useAccount();
  const client = usePublicClient({ chainId: arc.id });
  const [state, setState] = useState<TxState>({ phase: 'idle' });
  const running = useRef(false);

  const settle = useCallback((hash: Hash, receipt: TransactionReceipt): TransactionReceipt | null => {
    if (receipt.status !== 'success') {
      setState({ phase: 'reverted', hash, message: 'The transaction was included but reverted onchain. No funds moved.' });
      return null;
    }
    setState({ phase: 'success', hash });
    return receipt;
  }, []);

  const run = useCallback(
    async (send: () => Promise<Hash>): Promise<TransactionReceipt | null> => {
      // One wallet request at a time. A second click while a prompt is open makes the wallet refuse.
      if (running.current) return null;
      running.current = true;
      setState({ phase: 'signing' });
      let hash: Hash | undefined;
      try {
        if (chainId !== arc.id) throw new AppError('Switch your wallet to Arc Testnet first.');
        hash = await send();
        setState({ phase: 'confirming', hash });
        if (!client) throw new AppError('No connection to Arc. Reload and try again.');
        const receipt = await client.waitForTransactionReceipt({ hash, timeout: RECEIPT_TIMEOUT_MS });
        return settle(hash, receipt);
      } catch (e) {
        if (hash && e instanceof BaseError && named(e, 'WaitForTransactionReceiptTimeoutError')) {
          setState({
            phase: 'timeout',
            hash,
            message: 'Still waiting for Arc to confirm. Your transaction was sent. Check it on the explorer, or check again.',
          });
          return null;
        }
        const failure = describeTxError(e);
        if (!failure.cancelled) console.error('[agentpay] transaction failed:', failure.detail || failure.message);
        setState(
          failure.cancelled
            ? { phase: 'cancelled', message: failure.message }
            : { phase: 'error', hash, message: failure.message, detail: failure.detail },
        );
        return null;
      } finally {
        running.current = false;
      }
    },
    [chainId, client, settle],
  );

  /** After a timeout: look the transaction up again without sending anything new. */
  const recheck = useCallback(async (): Promise<TransactionReceipt | null> => {
    const hash = state.hash;
    if (!hash || !client) return null;
    try {
      const receipt = await client.getTransactionReceipt({ hash });
      return settle(hash, receipt);
    } catch {
      setState({ phase: 'timeout', hash, message: 'Not confirmed yet. Your transaction is still pending, or it was dropped. Check the explorer.' });
      return null;
    }
  }, [client, settle, state.hash]);

  const reset = useCallback(() => setState({ phase: 'idle' }), []);
  return { state, run, recheck, reset };
}

export type Role = 'owner' | 'agent' | 'viewer';

export function useRole(state: WalletState | null): Role {
  const { address } = useAccount();
  if (!address || !state) return 'viewer';
  if (address.toLowerCase() === state.owner.toLowerCase()) return 'owner';
  if (address.toLowerCase() === state.agent.toLowerCase()) return 'agent';
  return 'viewer';
}

/** A small read of a saved wallet for the "Recent wallets" list. Null until every field loaded. */
export function useWalletSummary(wallet: Address) {
  const base = { address: wallet, abi: agentPayWalletAbi, chainId: arc.id } as const;
  const q = useReadContracts({
    allowFailure: true,
    contracts: [
      { ...base, functionName: 'owner' },
      { ...base, functionName: 'agent' },
      { ...base, functionName: 'frozen' },
      { address: USDC_ADDRESS, abi: erc20Abi, functionName: 'balanceOf', args: [wallet], chainId: arc.id },
    ],
    query: { staleTime: 15_000, retry: 0 },
  });
  const r = q.data;
  if (!r || r.some((x) => x.status !== 'success')) return null;
  return { owner: r[0].result as Address, agent: r[1].result as Address, frozen: r[2].result as boolean, balance: r[3].result as bigint };
}

/** The newest request, for the agent's "latest status" card. Null when there is none yet. */
export function useLatestRequest(wallet: Address, count: bigint | undefined) {
  const client = usePublicClient({ chainId: arc.id });
  return useQuery({
    queryKey: ['agentpay', wallet, 'latest', count?.toString()],
    enabled: !!client && count !== undefined && count > 0n,
    retry: 1,
    queryFn: async () => {
      if (!client || count === undefined) return null;
      const items = await rawPage(client, wallet, Number(count) - 1, 1);
      return items[0] ?? null;
    },
  });
}
