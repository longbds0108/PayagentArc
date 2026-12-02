/**
 * Simulated wallet state for the homepage demo.
 * Nothing here signs or sends anything. It only models the rules the product enforces.
 */

export const DEMO = {
  agent: 'Research Agent',
  dailyLimit: 100,
  autoLimit: 25,
  baseSpent: 34,
  payAmount: 8,
  requestAmount: 60,
  recipientName: 'Data API',
  recipientShort: '0x71…9B2E',
} as const;

export type TxStatus = 'paid-auto' | 'paid-approved' | 'pending' | 'rejected';

export interface Tx {
  id: number;
  amount: number;
  status: TxStatus;
  when: string;
}

export type OutcomeKind = 'paid' | 'needs-approval' | 'rejected';

export interface Outcome {
  kind: OutcomeKind;
  title: string;
  detail: string;
}

export interface DemoState {
  spent: number;
  txs: Tx[];
  pending: Tx | null;
  outcome: Outcome | null;
  nextId: number;
}

export type DemoAction =
  | { type: 'pay' }
  | { type: 'request' }
  | { type: 'approve' }
  | { type: 'reject' }
  | { type: 'reset' };

const baseTxs = (): Tx[] => [
  { id: 2, amount: 12, status: 'paid-auto', when: 'Earlier today' },
  { id: 1, amount: 22, status: 'paid-auto', when: 'Earlier today' },
];

export const initialState = (): DemoState => ({
  spent: DEMO.baseSpent,
  txs: baseTxs(),
  pending: null,
  outcome: null,
  nextId: 3,
});

/** Why a payment needs the owner. Returns null when it can be paid automatically. */
export function approvalReason(amount: number, spent: number): string | null {
  if (amount > DEMO.autoLimit) {
    return `${amount} USDC is over the ${DEMO.autoLimit} USDC auto-approval limit.`;
  }
  if (spent + amount > DEMO.dailyLimit) {
    return `This would take today's spending past ${DEMO.dailyLimit} USDC.`;
  }
  return null;
}

/** Each scenario starts from the same 34 / 100 USDC baseline. */
function attempt(amount: number): DemoState {
  const base = initialState();
  const reason = approvalReason(amount, base.spent);
  if (!reason) {
    const tx: Tx = { id: base.nextId, amount, status: 'paid-auto', when: 'Just now' };
    return {
      ...base,
      spent: base.spent + amount,
      txs: [tx, ...base.txs],
      nextId: base.nextId + 1,
      outcome: {
        kind: 'paid',
        title: 'Paid',
        detail: `${amount} USDC sent to ${DEMO.recipientName}. Within your limits, so no approval needed.`,
      },
    };
  }
  const tx: Tx = { id: base.nextId, amount, status: 'pending', when: 'Just now' };
  return {
    ...base,
    txs: [tx, ...base.txs],
    pending: tx,
    nextId: base.nextId + 1,
    outcome: {
      kind: 'needs-approval',
      title: 'Needs approval',
      detail: reason,
    },
  };
}

export function demoReducer(state: DemoState, action: DemoAction): DemoState {
  switch (action.type) {
    case 'pay':
      return attempt(DEMO.payAmount);
    case 'request':
      return attempt(DEMO.requestAmount);
    case 'approve': {
      const p = state.pending;
      if (!p) return state;
      return {
        ...state,
        spent: state.spent + p.amount,
        pending: null,
        txs: state.txs.map((t) =>
          t.id === p.id ? { ...t, status: 'paid-approved', when: 'Just now' } : t,
        ),
        outcome: {
          kind: 'paid',
          title: 'Paid',
          detail: `You approved ${p.amount} USDC to ${DEMO.recipientName}. It counts toward today's total.`,
        },
      };
    }
    case 'reject': {
      const p = state.pending;
      if (!p) return state;
      return {
        ...state,
        pending: null,
        txs: state.txs.map((t) => (t.id === p.id ? { ...t, status: 'rejected' } : t)),
        outcome: {
          kind: 'rejected',
          title: 'Rejected',
          detail: `You rejected ${p.amount} USDC. Nothing was spent.`,
        },
      };
    }
    case 'reset':
      return initialState();
  }
}
