import { useQuery } from '@tanstack/react-query';
import { useCallback, useRef, useState } from 'react';
import { BaseError, ContractFunctionRevertedError, erc20Abi, type Address, type Hash, type TransactionReceipt } from 'viem';
import { useAccount, usePublicClient, useReadContract, useReadContracts } from 'wagmi';
import { arc, USDC_ADDRESS } from '@/app/chain';
import { agentPayWalletAbi } from '@/contracts/agentPayWallet';

/* ---------- reading ---------- */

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

/** `fast` polls quickly, for a wallet that was just deployed and may not be visible to every RPC node yet. */
export function useWalletState(wallet: Address, fast = false) {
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
    ],
    query: { refetchInterval: fast ? 2_000 : 8_000 },
  });

  const r = q.data;
  let state: WalletState | null = null;
  if (r && r.every((x) => x.status === 'success')) {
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
  const notAWallet = !!r && !state && !q.isFetching;
  return { state, isLoading: q.isLoading, notAWallet, refetch: q.refetch };
}

export interface Req {
  id: number;
  to: Address;
  amount: bigint;
  createdAt: bigint;
  expiresAt: bigint;
  status: number;
  reason: number;
}

const PAGE = 60n;

/** Latest requests, newest first, with the contract's effective status. */
export function useRequests(wallet: Address, count: bigint | undefined) {
  const offset = count && count > PAGE ? count - PAGE : 0n;
  const q = useReadContract({
    address: wallet,
    abi: agentPayWalletAbi,
    functionName: 'getRequests',
    args: [offset, PAGE],
    chainId: arc.id,
    query: { enabled: count !== undefined, refetchInterval: 8_000 },
  });
  const items: Req[] = (q.data ?? [])
    .map((r, i) => ({
      id: Number(offset) + i,
      to: r.to,
      amount: r.amount,
      createdAt: r.createdAt,
      expiresAt: r.expiresAt,
      status: Number(r.status),
      reason: Number(r.reason),
    }))
    .reverse();
  return { items, isLoading: q.isLoading, refetch: q.refetch };
}

/** Maps request id -> the transaction that last changed it, scanned from recent blocks. */
export function useTxHashes(wallet: Address, fromBlock: bigint | undefined, count: bigint | undefined) {
  const client = usePublicClient({ chainId: arc.id });
  return useQuery({
    queryKey: ['agentpay-tx-hashes', wallet, count?.toString()],
    enabled: !!client && fromBlock !== undefined && count !== undefined && count > 0n,
    staleTime: 15_000,
    queryFn: async () => {
      const map = new Map<number, Hash>();
      if (!client || fromBlock === undefined) return map;
      const head = await client.getBlockNumber();
      const events = [
        { name: 'PaymentRequested', final: false },
        { name: 'RequestApproved', final: true },
        { name: 'RequestRejected', final: true },
      ] as const;
      const abiEvents = agentPayWalletAbi.filter((x) => x.type === 'event' && events.some((e) => e.name === x.name));

      const scan = async (from: bigint, to: bigint) => {
        const logs = await client.getLogs({ address: wallet, events: abiEvents, fromBlock: from, toBlock: to, strict: true });
        for (const log of logs) {
          const id = Number((log.args as { id: bigint }).id);
          const isFinal = log.eventName !== 'PaymentRequested';
          if (isFinal || !map.has(id)) map.set(id, log.transactionHash);
        }
      };

      // Arc's public RPC rejects log ranges of about 10,000 blocks or more, so walk back from the head in small steps.
      const STEP = 9_000n;
      let to: bigint = head;
      for (let i = 0; i < 60 && to >= fromBlock; i++) {
        const from: bigint = to - STEP + 1n > fromBlock ? to - STEP + 1n : fromBlock;
        try {
          await scan(from, to);
        } catch {
          break;
        }
        if (from === fromBlock) break;
        to = from - 1n;
      }
      return map;
    },
  });
}

/* ---------- writing ---------- */

export type TxPhase = 'idle' | 'signing' | 'confirming' | 'success' | 'error';
export interface TxState {
  phase: TxPhase;
  hash?: Hash;
  message?: string;
}

const REVERT_TEXT: Record<string, string> = {
  UnauthorizedAgent: 'Only the active agent can send payments from this wallet.',
  WalletFrozen: 'The agent is frozen. Unfreeze it first.',
  AlreadyFrozen: 'The agent is already frozen.',
  NotFrozen: 'The agent is not frozen.',
  ZeroAmount: 'Enter an amount above zero.',
  ZeroAddress: 'That address is not valid.',
  RequestExpired: 'This request has expired.',
  RequestCancelled: 'This request was cancelled by a freeze or an agent change.',
  RequestNotPending: 'This request is no longer waiting for approval.',
  RecipientNotAllowed: 'The recipient is not on the approved list.',
  InsufficientBalance: 'The wallet does not have enough USDC.',
  OwnableUnauthorizedAccount: 'Only the wallet owner can do this.',
};

/** Returns null for a user-cancelled signature, which is not an error. */
export function parseTxError(e: unknown): string | null {
  if (e instanceof BaseError) {
    if (e.walk((x) => (x as { name?: string }).name === 'UserRejectedRequestError')) return null;
    // -32002: the wallet already has a popup open and waiting for an answer.
    if (e.walk((x) => (x as { name?: string; code?: number }).name === 'ResourceUnavailableRpcError' || (x as { code?: number }).code === -32002)) {
      return 'Your wallet already has a request waiting, possibly hidden. Open the wallet extension, approve or reject every pending request, reload this page, then try again.';
    }
    if (e.walk((x) => (x as { name?: string }).name === 'SwitchChainError' || (x as { name?: string }).name === 'ChainNotConfiguredError')) {
      return 'Could not switch your wallet to Arc Testnet. Add the network in your wallet, then try again.';
    }
    const revert = e.walk((x) => x instanceof ContractFunctionRevertedError);
    if (revert instanceof ContractFunctionRevertedError && revert.data?.errorName) {
      return REVERT_TEXT[revert.data.errorName] ?? `The contract refused this (${revert.data.errorName}).`;
    }
    const msg = e.shortMessage.toLowerCase();
    if (msg.includes('insufficient funds') || msg.includes('exceeds the balance')) {
      return 'Not enough USDC to pay the network fee. Get test USDC from the faucet.';
    }
    return e.shortMessage;
  }
  const m = e instanceof Error ? e.message : '';
  if (m.toLowerCase().includes('user rejected')) return null;
  return m ? `Something went wrong: ${m.slice(0, 160)}` : 'Something went wrong. Please try again.';
}

/** Runs one wallet transaction: switch network, sign, wait for the receipt. */
export function useTx() {
  const { chainId } = useAccount();
  const client = usePublicClient({ chainId: arc.id });
  const [state, setState] = useState<TxState>({ phase: 'idle' });
  const running = useRef(false);

  const run = useCallback(
    async (send: () => Promise<Hash>): Promise<TransactionReceipt | null> => {
      // One wallet request at a time. A second click while a popup is open makes the wallet refuse with "resource not available".
      if (running.current) return null;
      running.current = true;
      setState({ phase: 'signing' });
      try {
        // Switching networks is its own step in the UI. Sending a transaction while the wallet is still
        // asking about the network makes it refuse with "resource not available".
        if (chainId !== arc.id) throw new Error('Switch your wallet to Arc Testnet first.');
        const hash = await send();
        setState({ phase: 'confirming', hash });
        if (!client) throw new Error('No RPC client');
        const receipt = await client.waitForTransactionReceipt({ hash });
        if (receipt.status !== 'success') {
          setState({ phase: 'error', hash, message: 'The transaction was reverted onchain.' });
          return null;
        }
        setState({ phase: 'success', hash });
        return receipt;
      } catch (e) {
        const message = parseTxError(e);
        setState(message === null ? { phase: 'idle' } : { phase: 'error', message });
        return null;
      } finally {
        running.current = false;
      }
    },
    [chainId, client],
  );

  const reset = useCallback(() => setState({ phase: 'idle' }), []);
  return { state, run, reset };
}

export type Role = 'owner' | 'agent' | 'viewer';

export function useRole(state: WalletState | null): Role {
  const { address } = useAccount();
  if (!address || !state) return 'viewer';
  if (address.toLowerCase() === state.owner.toLowerCase()) return 'owner';
  if (address.toLowerCase() === state.agent.toLowerCase()) return 'agent';
  return 'viewer';
}
