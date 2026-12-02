import clsx from 'clsx';
import { AnimatePresence, motion, useInView, useReducedMotion } from 'framer-motion';
import { Bot, Check, CircleDashed, Minus, RotateCcw, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Reveal } from '@/components/fx';
import { Button, SectionHeading, StatusBadge, type BadgeKind } from '@/components/ui';

type CheckState = 'pass' | 'review' | 'fail';

interface Check {
  label: string;
  state: CheckState;
}

interface Scenario {
  id: string;
  tab: string;
  amount: number;
  to: string;
  addr: string;
  checks: Check[];
  result: { kind: BadgeKind; title: string; detail: string };
}

const scenarios: Scenario[] = [
  {
    id: 'paid',
    tab: 'Paid',
    amount: 8,
    to: 'Data API',
    addr: '0x71…9B2E',
    checks: [
      { label: 'Agent is authorized', state: 'pass' },
      { label: 'Wallet is not frozen', state: 'pass' },
      { label: 'Recipient is on your list', state: 'pass' },
      { label: 'Balance covers the payment', state: 'pass' },
      { label: 'Within 25 USDC per payment', state: 'pass' },
      { label: 'Within 100 USDC per day', state: 'pass' },
    ],
    result: { kind: 'paid', title: 'Paid', detail: 'USDC moves to Data API right away. Today\u2019s total goes up by 8.' },
  },
  {
    id: 'approval',
    tab: 'Needs approval',
    amount: 60,
    to: 'Data API',
    addr: '0x71…9B2E',
    checks: [
      { label: 'Agent is authorized', state: 'pass' },
      { label: 'Wallet is not frozen', state: 'pass' },
      { label: 'Recipient is on your list', state: 'pass' },
      { label: 'Balance covers the payment', state: 'pass' },
      { label: 'Within 25 USDC per payment', state: 'review' },
    ],
    result: {
      kind: 'pending',
      title: 'Needs approval',
      detail: 'No USDC moves yet. The request waits for you for 24 hours.',
    },
  },
  {
    id: 'declined',
    tab: 'Declined',
    amount: 12,
    to: 'Unknown address',
    addr: '0xe9…07D3',
    checks: [
      { label: 'Agent is authorized', state: 'pass' },
      { label: 'Wallet is not frozen', state: 'pass' },
      { label: 'Recipient is on your list', state: 'fail' },
    ],
    result: { kind: 'rejected', title: 'Declined', detail: 'The address is not on your list, so no request is created.' },
  },
];

const stateStyle: Record<CheckState, string> = {
  pass: 'bg-mint/15 text-mint',
  review: 'bg-amber/15 text-amber',
  fail: 'bg-danger/15 text-danger',
};

function CheckRow({ c, instant }: { c: Check; instant: boolean }) {
  const Icon = c.state === 'pass' ? Check : c.state === 'review' ? Minus : X;
  return (
    <motion.li
      initial={instant ? false : { opacity: 0, x: -10 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ duration: 0.28 }}
      className="flex items-center gap-3 rounded-xl bg-white/[0.03] px-3 py-2.5 text-sm"
    >
      <span className={clsx('grid size-6 shrink-0 place-items-center rounded-full', stateStyle[c.state])}>
        <Icon aria-hidden className="size-3.5" strokeWidth={3} />
      </span>
      <span className={clsx('min-w-0', c.state === 'pass' ? 'text-fg' : c.state === 'review' ? 'text-amber' : 'text-danger')}>
        {c.label}
      </span>
      <span className="sr-only">{c.state === 'pass' ? 'passed' : c.state === 'review' ? 'needs review' : 'failed'}</span>
    </motion.li>
  );
}

export function Walkthrough() {
  const reduce = useReducedMotion() ?? false;
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true, margin: '0px 0px -120px 0px' });
  const [idx, setIdx] = useState(0);
  const [run, setRun] = useState(0);
  const s = scenarios[idx]!;
  const total = s.checks.length;
  // 0 = request, 1..total = checks shown, total + 1 = result
  const [step, setStep] = useState(0);

  useEffect(() => {
    if (!inView) return;
    if (reduce) {
      setStep(total + 1);
      return;
    }
    setStep(0);
    let n = 0;
    const id = window.setInterval(() => {
      n += 1;
      setStep(n);
      if (n >= total + 1) window.clearInterval(id);
    }, 620);
    return () => window.clearInterval(id);
  }, [inView, idx, run, total, reduce]);

  const shown = Math.min(Math.max(step, 0), total);
  const done = step >= total + 1;

  return (
    <section id="walkthrough" aria-labelledby="walk-title" className="border-t border-line bg-ink-2/60">
      <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6 lg:py-28">
        <Reveal>
          <SectionHeading
            id="walk-title"
            eyebrow="One payment, step by step"
            title="Watch the rules decide in real time"
            lede="Pick an outcome. The wallet runs the same checks every time your agent asks to pay."
          />
        </Reveal>

        <div ref={ref} className="mt-12 grid items-start gap-5 lg:grid-cols-[0.9fr_1.1fr]">
          {/* left: tabs + request */}
          <Reveal className="min-w-0">
            <div role="tablist" aria-label="Payment outcome" className="grid grid-cols-3 gap-1.5 rounded-full border border-line bg-surface p-1.5">
              {scenarios.map((sc, i) => (
                <button
                  key={sc.id}
                  role="tab"
                  type="button"
                  id={`tab-${sc.id}`}
                  aria-selected={i === idx}
                  aria-controls="walk-panel"
                  tabIndex={i === idx ? 0 : -1}
                  onClick={() => setIdx(i)}
                  onKeyDown={(e) => {
                    if (e.key === 'ArrowRight') setIdx((idx + 1) % scenarios.length);
                    if (e.key === 'ArrowLeft') setIdx((idx + scenarios.length - 1) % scenarios.length);
                  }}
                  className={clsx(
                    'min-h-11 rounded-full px-2 text-xs font-semibold transition-colors sm:text-sm',
                    i === idx ? 'bg-fg text-ink' : 'text-fg-muted hover:text-fg',
                  )}
                >
                  {sc.tab}
                </button>
              ))}
            </div>

            <div className="card relative mt-4 overflow-hidden p-5 sm:p-6">
              <div aria-hidden className="animate-sheen pointer-events-none absolute inset-y-0 left-0 w-1/3 bg-gradient-to-r from-transparent via-white/[0.04] to-transparent" />
              <div className="flex items-center gap-3">
                <span className="grid size-10 place-items-center rounded-xl border border-line-strong bg-surface-2">
                  <Bot aria-hidden className="size-5" />
                </span>
                <div>
                  <p className="text-sm font-semibold">Research Agent</p>
                  <p className="text-xs text-fg-muted">sends a payment request</p>
                </div>
              </div>
              <AnimatePresence mode="wait">
                <motion.div
                  key={s.id}
                  initial={reduce ? false : { opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.22 }}
                  className="mt-5 rounded-xl border border-line bg-ink-2 p-4"
                >
                  <p className="text-xs uppercase tracking-[0.08em] text-fg-dim">Request</p>
                  <p className="num mt-1 text-4xl font-semibold">
                    {s.amount} <span className="text-lg font-normal text-fg-muted">USDC</span>
                  </p>
                  <p className="mt-2 truncate text-sm text-fg-muted">
                    To {s.to} <span className="num text-fg-dim">· {s.addr}</span>
                  </p>
                </motion.div>
              </AnimatePresence>
              <Button variant="ghost" className="mt-3 -ml-3 text-xs" onClick={() => setRun((r) => r + 1)}>
                <RotateCcw aria-hidden className="size-3.5" />
                Replay
              </Button>
            </div>
          </Reveal>

          {/* right: checks + result */}
          <Reveal delay={0.1} className="min-w-0">
            <div id="walk-panel" role="tabpanel" aria-labelledby={`tab-${s.id}`} className="card p-5 sm:p-6">
              <div className="flex items-center justify-between gap-3">
                <h3 className="text-base font-semibold tracking-normal">Wallet checks</h3>
                <span className="inline-flex items-center gap-1.5 text-xs text-fg-muted">
                  {!done && inView ? <CircleDashed aria-hidden className="size-3.5 animate-spin text-mint motion-reduce:animate-none" /> : null}
                  {done ? 'Done' : 'Checking'}
                </span>
              </div>
              <div className="mt-3 h-1 overflow-hidden rounded-full bg-white/[0.07]">
                <div
                  className="h-full origin-left rounded-full bg-mint transition-transform duration-500 motion-reduce:transition-none"
                  style={{ transform: `scaleX(${shown / total})` }}
                />
              </div>
              <ol className="mt-4 flex min-h-[19rem] flex-col gap-2" aria-live="polite">
                {s.checks.slice(0, shown).map((c) => (
                  <CheckRow key={`${s.id}-${c.label}`} c={c} instant={reduce} />
                ))}
              </ol>
              <div className="mt-2 min-h-[6.5rem]" aria-live="polite">
                {done ? (
                  <motion.div
                    initial={reduce ? false : { opacity: 0, y: 10, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    transition={{ type: 'spring', stiffness: 380, damping: 28 }}
                    className={clsx(
                      'rounded-2xl border p-4',
                      s.result.kind === 'paid' && 'border-mint/30 bg-mint/[0.07]',
                      s.result.kind === 'pending' && 'border-amber/30 bg-amber/[0.07]',
                      s.result.kind === 'rejected' && 'border-danger/30 bg-danger/[0.07]',
                    )}
                  >
                    <StatusBadge kind={s.result.kind}>{s.result.title}</StatusBadge>
                    <p className="mt-2 text-sm leading-relaxed">{s.result.detail}</p>
                  </motion.div>
                ) : null}
              </div>
            </div>
          </Reveal>
        </div>
      </div>
    </section>
  );
}
