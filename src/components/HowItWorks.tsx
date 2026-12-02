import { ArrowRight, Coins, Info, SlidersHorizontal, Zap } from 'lucide-react';
import { motion } from 'framer-motion';
import { Reveal, Spot } from '@/components/fx';
import { SectionHeading, StatusBadge } from '@/components/ui';

function FundVisual() {
  return (
    <div className="rounded-xl border border-line bg-ink-2 p-3.5">
      <p className="text-xs text-fg-dim">Wallet balance</p>
      <p className="num mt-1 text-2xl font-semibold">
        15 <span className="text-sm font-normal text-fg-muted">USDC</span>
      </p>
      <p className="num mt-2 inline-flex items-center gap-1.5 rounded-full bg-mint/10 px-2.5 py-1 text-xs font-medium text-mint">
        + 15 USDC deposited
      </p>
    </div>
  );
}

function RulesVisual() {
  return (
    <div className="space-y-2 rounded-xl border border-line bg-ink-2 p-3.5 text-xs">
      <div className="flex items-center justify-between gap-2">
        <span className="text-fg-muted">Per payment</span>
        <span className="num rounded-md bg-white/[0.06] px-2 py-1 text-sm font-medium text-fg">5 USDC</span>
      </div>
      <div className="flex items-center justify-between gap-2">
        <span className="text-fg-muted">Per day</span>
        <span className="num rounded-md bg-white/[0.06] px-2 py-1 text-sm font-medium text-fg">10 USDC</span>
      </div>
      <div className="flex items-center justify-between gap-2">
        <span className="text-fg-muted">Can pay</span>
        <span className="num rounded-md bg-white/[0.06] px-2 py-1 text-sm font-medium text-fg">1 address</span>
      </div>
    </div>
  );
}

function PayVisual() {
  return (
    <div className="rounded-xl border border-line bg-ink-2 p-3.5">
      <div className="flex items-center gap-2 text-xs text-fg-muted">
        <span className="truncate">Research Agent</span>
        <ArrowRight aria-hidden className="size-3.5 shrink-0 text-fg-dim" />
        <span className="truncate">Data API</span>
      </div>
      <div className="mt-2 flex items-center justify-between gap-2">
        <span className="num text-xl font-semibold">4 USDC</span>
        <StatusBadge kind="paid">Paid</StatusBadge>
      </div>
      <p className="mt-2 text-xs text-fg-dim">Within limits. No approval needed.</p>
    </div>
  );
}

const steps = [
  {
    n: '01',
    icon: Coins,
    title: 'Fund your wallet',
    body: 'Deposit USDC into a spending wallet you own. The agent can only use what you put in.',
    visual: <FundVisual />,
  },
  {
    n: '02',
    icon: SlidersHorizontal,
    title: 'Set spending rules',
    body: 'Pick the agent, set per-payment and daily limits, and add the addresses it may pay.',
    visual: <RulesVisual />,
  },
  {
    n: '03',
    icon: Zap,
    title: 'Let your agent pay',
    body: 'Payments inside your rules go through on their own. Anything larger waits for you.',
    visual: <PayVisual />,
  },
];

export function HowItWorks() {
  return (
    <section id="how-it-works" aria-labelledby="how-title" className="border-t border-line bg-ink-2/60">
      <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6 lg:py-28">
        <Reveal>
        <SectionHeading
          id="how-title"
          eyebrow="How It Works"
          title="From budget to payment in three steps"
          lede="You stay in charge the whole way. The agent only moves money inside the rules you set."
        />
        </Reveal>
        <div role="list" className="relative mt-12 grid gap-4 md:grid-cols-3">
          <motion.span
            aria-hidden
            className="absolute left-[16%] right-[16%] top-[2.75rem] hidden h-px origin-left bg-gradient-to-r from-mint/0 via-mint/60 to-mint/0 md:block"
            initial={{ scaleX: 0 }}
            whileInView={{ scaleX: 1 }}
            viewport={{ once: true }}
            transition={{ duration: 1.2, delay: 0.3, ease: 'easeOut' }}
          />
          {steps.map((s, i) => (
            <Reveal key={s.n} delay={i * 0.12} className="h-full min-w-0">
            <div role="listitem" className="h-full">
            <Spot className="card flex h-full min-w-0 flex-col p-5 transition-[border-color,transform] duration-300 hover:-translate-y-1 hover:border-line-strong motion-reduce:hover:translate-y-0 sm:p-6">
              <div className="flex items-center justify-between">
                <span className="grid size-10 place-items-center rounded-xl border border-line-strong bg-surface-2">
                  <s.icon aria-hidden className="size-5 text-mint" />
                </span>
                <span className="num text-sm text-fg-dim">{s.n}</span>
              </div>
              <h3 className="mt-5 text-xl font-semibold">{s.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-fg-muted">{s.body}</p>
              <div className="mt-6 flex-1 content-end">{s.visual}</div>
            </Spot>
            </div>
            </Reveal>
          ))}
        </div>
        <p className="mt-6 flex items-center gap-2 text-sm text-fg-muted">
          <Info aria-hidden className="size-4 text-fg-dim" />
          Example amounts shown for illustration.
        </p>
      </div>
    </section>
  );
}
