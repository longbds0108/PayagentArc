import clsx from 'clsx';
import { AnimatePresence, motion } from 'framer-motion';
import { Bot, Check, Clock, RotateCcw, ShieldCheck, X } from 'lucide-react';
import { useReducer, useRef } from 'react';
import { Button, StatusBadge, type BadgeKind } from '@/components/ui';
import { useCountUp } from '@/hooks/useCountUp';
import { DEMO, demoReducer, initialState, type Tx, type TxStatus } from '@/lib/demo';

const statusMeta: Record<TxStatus, { kind: BadgeKind; label: string }> = {
  'paid-auto': { kind: 'paid', label: 'Paid · Auto' },
  'paid-approved': { kind: 'paid', label: 'Paid · You approved' },
  pending: { kind: 'pending', label: 'Needs approval' },
  rejected: { kind: 'rejected', label: 'Rejected' },
};

const outcomeKind: Record<'paid' | 'needs-approval' | 'rejected', BadgeKind> = {
  paid: 'paid',
  'needs-approval': 'pending',
  rejected: 'rejected',
};

const outcomeFrame: Record<'paid' | 'needs-approval' | 'rejected', string> = {
  paid: 'border-mint/25 bg-mint/[0.06]',
  'needs-approval': 'border-amber/30 bg-amber/[0.07]',
  rejected: 'border-danger/30 bg-danger/[0.07]',
};

function ActivityRow({ tx }: { tx: Tx }) {
  const meta = statusMeta[tx.status];
  const muted = tx.status === 'rejected';
  return (
    <motion.li
      layout
      initial={{ opacity: 0, y: -10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0 }}
      transition={{ type: 'spring', stiffness: 420, damping: 34 }}
      className="flex items-center justify-between gap-3 rounded-xl bg-white/[0.03] px-3 py-2.5"
    >
      <div className="min-w-0">
        <p className="truncate text-sm font-medium">{DEMO.recipientName}</p>
        <p className="truncate text-xs text-fg-dim">{tx.when}</p>
      </div>
      <div className="flex shrink-0 flex-col items-end gap-1">
        <span className={clsx('num text-sm font-medium', muted && 'text-fg-dim line-through decoration-fg-dim/60')}>
          {tx.status === 'pending' || muted ? '' : '−'}
          {tx.amount} USDC
        </span>
        <StatusBadge kind={meta.kind} className="px-2 py-0.5 text-[0.68rem]">
          {meta.label}
        </StatusBadge>
      </div>
    </motion.li>
  );
}

export function WalletDemo() {
  const [state, dispatch] = useReducer(demoReducer, undefined, initialState);
  const outcomeRef = useRef<HTMLDivElement>(null);

  const shownSpent = Math.round(useCountUp(state.spent));
  const left = DEMO.dailyLimit - shownSpent;
  const pendingAmount = state.pending?.amount ?? 0;

  const run = (type: 'pay' | 'request' | 'approve' | 'reject') => {
    dispatch({ type });
    requestAnimationFrame(() => outcomeRef.current?.focus({ preventScroll: true }));
  };

  const outcome = state.outcome;

  return (
    <div id="demo" className="relative w-full min-w-0">
      {/* soft glow behind the card */}
      <div
        aria-hidden
        className="pointer-events-none absolute -inset-6 rounded-[2.5rem] bg-[radial-gradient(60%_50%_at_50%_30%,rgb(104_229_191_/_0.16),transparent_70%)] blur-2xl"
      />
      <div className="relative rounded-[1.6rem] bg-gradient-to-b from-mint/40 via-line-strong to-line p-px shadow-[0_30px_80px_-30px_rgb(0_0_0_/_0.7)]">
        <section aria-label="Interactive demo" className="rounded-[calc(1.6rem-1px)] bg-surface p-4 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-2 rounded-full border border-mint/30 bg-mint/10 px-3 py-1 text-xs font-semibold text-mint">
              <span aria-hidden className="size-1.5 rounded-full bg-mint" />
              Interactive demo
            </span>
            <span className="text-xs text-fg-dim">Simulated data. No wallet needed.</span>
          </div>

          <div className="mt-5 flex items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <span className="grid size-10 shrink-0 place-items-center rounded-xl border border-line-strong bg-surface-2">
                <Bot aria-hidden className="size-5 text-fg" />
              </span>
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold">{DEMO.agent}</p>
                <p className="text-xs text-fg-muted">Spending wallet on Arc</p>
              </div>
            </div>
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-fg-muted">
              <ShieldCheck aria-hidden className="size-4 text-mint" />
              Rules on
            </span>
          </div>

          {/* Budget */}
          <div className="relative mt-5 rounded-2xl border border-line bg-ink-2 p-4">
            <div className="flex items-end justify-between gap-3">
              <div>
                <p className="text-xs font-medium uppercase tracking-[0.08em] text-fg-muted">Spent today</p>
                <p className="num mt-1.5 flex items-baseline gap-1.5 text-fg" aria-label={`${state.spent} of ${DEMO.dailyLimit} USDC spent today`}>
                  <span className="inline-block min-w-[2ch] text-right text-4xl font-semibold leading-none sm:text-[2.6rem]">
                    {shownSpent}
                  </span>
                  <span className="text-lg text-fg-dim">/ {DEMO.dailyLimit}</span>
                  <span className="text-sm text-fg-muted">USDC</span>
                </p>
              </div>
              <AnimatePresence>
                {outcome?.kind === 'paid' && state.txs[0] ? (
                  <motion.span
                    key={`${state.txs[0].id}-${state.txs[0].status}`}
                    aria-hidden
                    initial={{ opacity: 0, y: 14, scale: 0.9 }}
                    animate={{ opacity: [0, 1, 1, 0], y: [14, -6, -12, -26], scale: 1 }}
                    transition={{ duration: 1.6, times: [0, 0.2, 0.7, 1] }}
                    className="num pointer-events-none absolute right-4 top-3 rounded-full bg-mint px-2.5 py-1 text-xs font-semibold text-mint-ink shadow-[0_0_24px_rgb(104_229_191_/_0.5)]"
                  >
                    −{state.txs[0].amount} USDC
                  </motion.span>
                ) : null}
              </AnimatePresence>
              <p className="num pb-1 text-right text-xs text-fg-muted">
                {left} USDC
                <br />
                left today
              </p>
            </div>

            <div
              role="progressbar"
              aria-label="Daily budget used"
              aria-valuemin={0}
              aria-valuemax={DEMO.dailyLimit}
              aria-valuenow={state.spent}
              className="relative mt-4 h-2.5 overflow-hidden rounded-full bg-white/[0.07]"
            >
              <div
                className="hatch absolute inset-0 origin-left transition-transform duration-500 ease-out motion-reduce:transition-none"
                style={{ transform: `scaleX(${Math.min(1, (state.spent + pendingAmount) / DEMO.dailyLimit)})`, opacity: pendingAmount ? 1 : 0 }}
              />
              <div
                className="absolute inset-0 origin-left rounded-full bg-mint transition-transform duration-500 ease-out motion-reduce:transition-none"
                style={{ transform: `scaleX(${state.spent / DEMO.dailyLimit})` }}
              />
            </div>
            {pendingAmount ? (
              <p className="mt-2 flex items-center gap-1.5 text-xs text-amber">
                <span aria-hidden className="hatch inline-block h-2 w-4 rounded-sm" />
                <span className="num">{pendingAmount} USDC</span> waiting for your approval
              </p>
            ) : null}

            <dl className="mt-4 grid grid-cols-2 gap-3 border-t border-line pt-4 text-xs">
              <div>
                <dt className="text-fg-dim">Daily limit</dt>
                <dd className="num mt-0.5 text-sm font-medium">{DEMO.dailyLimit} USDC</dd>
              </div>
              <div>
                <dt className="text-fg-dim">Auto-approval limit</dt>
                <dd className="num mt-0.5 text-sm font-medium">{DEMO.autoLimit} USDC / payment</dd>
              </div>
            </dl>
          </div>

          <div className="mt-3 flex items-center justify-between gap-3 rounded-xl border border-line px-3 py-2.5 text-sm">
            <span className="text-xs text-fg-dim">Approved recipient</span>
            <span className="min-w-0 truncate text-right">
              {DEMO.recipientName} <span className="text-fg-dim">·</span>{' '}
              <span className="num text-fg-muted">{DEMO.recipientShort}</span>
            </span>
          </div>

          {/* Actions */}
          <div className="mt-4 grid grid-cols-1 gap-2.5 min-[420px]:grid-cols-2">
            <Button variant="primary" onClick={() => run('pay')}>
              Pay {DEMO.payAmount} USDC
            </Button>
            <Button variant="secondary" onClick={() => run('request')}>
              Request {DEMO.requestAmount} USDC
            </Button>
          </div>

          {/* Result */}
          <div
            ref={outcomeRef}
            tabIndex={-1}
            className={clsx(
              'mt-4 rounded-2xl border p-4 outline-none transition-colors duration-200',
              outcome ? outcomeFrame[outcome.kind] : 'border-dashed border-line',
            )}
          >
            <div role="status" aria-live="polite" aria-atomic="true">
              {outcome ? (
                <div className="flex flex-col items-start gap-2">
                  <StatusBadge kind={outcomeKind[outcome.kind]}>{outcome.title}</StatusBadge>
                  <p className="text-sm leading-relaxed text-fg">{outcome.detail}</p>
                </div>
              ) : (
                <p className="text-sm leading-relaxed text-fg-muted">
                  Try a payment. Small ones go through. Larger ones wait for you.
                </p>
              )}
            </div>
            {state.pending ? (
              <div className="mt-3 grid grid-cols-2 gap-2.5">
                <Button variant="primary" onClick={() => run('approve')}>
                  <Check aria-hidden className="size-4" strokeWidth={2.6} />
                  Approve
                </Button>
                <Button variant="danger" onClick={() => run('reject')}>
                  <X aria-hidden className="size-4" strokeWidth={2.6} />
                  Reject
                </Button>
              </div>
            ) : null}
          </div>

          {/* Activity */}
          <div className="mt-5">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold tracking-normal">Activity</h3>
              <Button
                variant="ghost"
                className="-mr-3 min-h-11 px-3 text-xs"
                onClick={() => dispatch({ type: 'reset' })}
              >
                <RotateCcw aria-hidden className="size-3.5" />
                Reset demo
              </Button>
            </div>
            <ul className="mt-1 flex flex-col gap-2">
              <AnimatePresence initial={false}>
                {state.txs.map((tx) => (
                  <ActivityRow key={tx.id} tx={tx} />
                ))}
              </AnimatePresence>
            </ul>
          </div>

          <p className="mt-4 flex items-start gap-2 text-xs leading-relaxed text-fg-dim">
            <Clock aria-hidden className="mt-0.5 size-3.5 shrink-0" />
            Nothing here is signed or sent onchain. In the real app, Arc confirms every payment.
          </p>
        </section>
      </div>
    </div>
  );
}
