import { Reason, Status } from '@/app/requests';

export type OutcomeKind = 'paid' | 'pending' | 'rejected';

export interface Outcome {
  kind: OutcomeKind;
  title: string;
  detail: string;
}

export interface PayContext {
  isAgent: boolean;
  frozen: boolean;
  recipients: readonly string[];
  /** USDC held by the wallet contract, 6 decimals. */
  balance: bigint;
  perTxLimit: bigint;
  dailyLimit: bigint;
  spentToday: bigint;
}

/** Why the form must not send. The contract checks all of this again, because an agent can also call it directly. */
export function blockReason(ctx: PayContext, to: string, amount: bigint): string | null {
  if (!ctx.isAgent) return 'Only the agent wallet can send payments.';
  if (ctx.frozen) return 'The agent is frozen. The owner must unfreeze it first.';
  if (!ctx.recipients.some((r) => r.toLowerCase() === to.toLowerCase())) {
    return 'This recipient is not on the approved list. Ask the owner to add it in Rules.';
  }
  if (ctx.balance < amount) return 'The wallet does not hold enough USDC for this payment.';
  return null;
}

/** What the contract is expected to do with this request, from the wallet's current state. */
export function predictOutcome(ctx: PayContext, amount: bigint): Outcome {
  if (amount > ctx.perTxLimit) return { kind: 'pending', title: 'Needs approval', detail: 'Over the per-payment limit. It waits for the owner.' };
  if (ctx.spentToday + amount > ctx.dailyLimit) return { kind: 'pending', title: 'Needs approval', detail: 'This would pass the daily limit. It waits for the owner.' };
  return { kind: 'paid', title: 'Paid right away', detail: 'Within both limits, so no approval is needed.' };
}

/** The result the contract actually recorded, taken from the PaymentRequested event. */
export function describeResult(status: number, reason: number): Outcome {
  if (status === Status.PaidAuto) return { kind: 'paid', title: 'Paid', detail: 'The USDC was sent to the recipient in this transaction.' };
  if (status === Status.Pending) {
    return {
      kind: 'pending',
      title: 'Waiting for owner approval',
      detail: 'The request was recorded but no USDC has moved. The owner has 24 hours to approve or reject it.',
    };
  }
  if (status === Status.Declined) {
    const why =
      reason === Reason.RecipientNotAllowed
        ? 'The recipient is not on the approved list.'
        : reason === Reason.InsufficientBalance
          ? 'The wallet did not hold enough USDC.'
          : 'The contract declined it.';
    return { kind: 'rejected', title: 'Declined', detail: `${why} No USDC moved and nothing is waiting.` };
  }
  return { kind: 'rejected', title: 'Not paid', detail: 'The contract did not pay this request.' };
}

export type AutoPayLimit = 'frozen' | 'balance' | 'per-payment' | 'daily' | 'none';

/**
 * The most the agent can pay on its own in a single request right now, and what sets that ceiling.
 * It is the smallest of: the wallet balance, the per-payment limit and what is left of today's limit. Zero while frozen.
 */
export function autoPayAvailable(s: { frozen: boolean; balance: bigint; perTxLimit: bigint; dailyLimit: bigint; spentToday: bigint }): { amount: bigint; limitedBy: AutoPayLimit } {
  if (s.frozen) return { amount: 0n, limitedBy: 'frozen' };
  const dailyLeft = s.dailyLimit > s.spentToday ? s.dailyLimit - s.spentToday : 0n;
  const candidates: [bigint, AutoPayLimit][] = [
    [s.balance, 'balance'],
    [s.perTxLimit, 'per-payment'],
    [dailyLeft, 'daily'],
  ];
  let best = candidates[0];
  for (const c of candidates) if (c[0] < best[0]) best = c;
  return { amount: best[0], limitedBy: best[0] === 0n && s.balance === 0n ? 'balance' : best[1] };
}

export function autoPayExplanation(limitedBy: AutoPayLimit): string {
  switch (limitedBy) {
    case 'frozen':
      return 'The agent is frozen, so it cannot pay anything until you unfreeze it.';
    case 'balance':
      return 'Limited by the USDC in this wallet. Deposit more to raise it.';
    case 'per-payment':
      return 'Limited by your per-payment limit. Larger payments wait for your approval.';
    case 'daily':
      return 'Limited by what is left of today\u2019s daily limit. It resets at 00:00 UTC.';
    default:
      return '';
  }
}
