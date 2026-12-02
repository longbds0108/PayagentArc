/** What we know about an address someone asked to open as an Agent Pay wallet. */
export type WalletProbe =
  | { kind: 'loading' }
  | { kind: 'rpc-error' }
  | { kind: 'no-contract' }
  | { kind: 'incompatible'; reason: string }
  | { kind: 'ready' };

type Phase = 'loading' | 'error' | 'success';

export interface ProbeInput {
  /** Result of reading the bytecode at the address. */
  code: { phase: Phase; value?: string | null };
  /** Result of reading the wallet's functions in one multicall. */
  reads: { phase: Phase; failedCalls?: number };
  /** Whether the wallet's token matches the configured USDC. null while unknown. */
  tokenMatches: boolean | null;
}

/**
 * Only an RPC that answered the bytecode read successfully with empty code may say "no contract".
 * A failed or pending request is never treated as proof that nothing is there.
 */
export function classifyWallet({ code, reads, tokenMatches }: ProbeInput): WalletProbe {
  if (code.phase === 'loading') return { kind: 'loading' };
  if (code.phase === 'error') return { kind: 'rpc-error' };
  if (!code.value || code.value === '0x') return { kind: 'no-contract' };

  if (reads.phase === 'loading') return { kind: 'loading' };
  if (reads.phase === 'error') return { kind: 'rpc-error' };
  if ((reads.failedCalls ?? 0) > 0) {
    return { kind: 'incompatible', reason: 'The contract at this address does not answer like an Agent Pay wallet.' };
  }
  if (tokenMatches === false) {
    return { kind: 'incompatible', reason: 'This wallet holds a different token than the USDC this app uses.' };
  }
  return { kind: 'ready' };
}

/** A just-deployed wallet may not be visible to the RPC yet. Poll for a bounded time, then offer a retry. */
export const FRESH_WALLET_WINDOW_MS = 30_000;
export const FRESH_WALLET_POLL_MS = 2_000;

export function freshWindowExpired(startedAt: number, now: number): boolean {
  return now - startedAt >= FRESH_WALLET_WINDOW_MS;
}
