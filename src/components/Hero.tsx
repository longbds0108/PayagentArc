import { motion } from 'framer-motion';
import { ArrowRight, Play, ShieldCheck, Snowflake } from 'lucide-react';
import { Coin, Tilt } from '@/components/fx';
import { WalletDemo } from '@/components/WalletDemo';
import { LinkButton } from '@/components/ui';

const points = [
  { k: 'Budget', v: 'You fund it in USDC' },
  { k: 'Recipients', v: 'You pick who it can pay' },
  { k: 'Approvals', v: 'You review the big ones' },
];

const rise = (i: number) => ({
  initial: { opacity: 0, y: 18 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 0.65, delay: 0.08 * i, ease: [0.22, 1, 0.36, 1] as const },
});

function Backdrop() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
      <div className="grid-bg absolute inset-x-0 top-0 h-[680px]" />
      <div className="animate-drift-a absolute -left-32 top-10 size-[420px] rounded-full bg-mint/[0.14] blur-[110px]" />
      <div className="animate-drift-b absolute -right-24 top-40 size-[380px] rounded-full bg-[#3b6cff]/[0.16] blur-[120px]" />
      <div className="animate-drift-a absolute bottom-0 left-1/3 size-[280px] rounded-full bg-amber/[0.07] blur-[110px]" />
      <Coin className="animate-float absolute left-[6%] top-[58%] hidden size-9 opacity-70 lg:block" />
      <Coin className="animate-float-slow absolute left-[44%] top-[12%] hidden size-6 opacity-50 lg:block" />
      <Coin className="animate-float-slow absolute bottom-[12%] right-[4%] hidden size-8 opacity-60 xl:block" />
    </div>
  );
}

export function Hero() {
  return (
    <section aria-labelledby="hero-title" className="relative overflow-hidden">
      <Backdrop />
      <div className="relative mx-auto grid max-w-6xl items-center gap-12 px-4 pb-20 pt-12 sm:px-6 sm:pt-16 lg:grid-cols-[1.02fr_0.98fr] lg:gap-14 lg:pb-28 lg:pt-24">
        <div className="min-w-0">
          <motion.p
            {...rise(0)}
            className="inline-flex items-center gap-2 rounded-full border border-line bg-white/[0.03] px-3 py-1 text-xs font-medium text-fg-muted backdrop-blur"
          >
            <span aria-hidden className="animate-blink size-1.5 rounded-full bg-mint" />
            Spending wallets for AI agents, on Arc
          </motion.p>
          <motion.h1
            {...rise(1)}
            id="hero-title"
            className="mt-6 text-[2.55rem] font-semibold leading-[1.02] sm:text-6xl lg:text-[4.1rem]"
          >
            Let your AI agent spend USDC.{' '}
            <span className="bg-gradient-to-r from-mint via-[#9af5da] to-mint bg-clip-text text-transparent">
              You set the rules.
            </span>
          </motion.h1>
          <motion.p {...rise(2)} className="mt-6 max-w-[48ch] text-lg leading-relaxed text-fg-muted">
            Give your agent a budget on Arc. Choose who it can pay, set spending limits, and review larger payments.
          </motion.p>
          <motion.div {...rise(3)} className="mt-8 flex flex-col gap-3 min-[420px]:flex-row">
            <LinkButton href="/app" internal size="lg" className="shadow-[0_10px_40px_-10px_rgb(104_229_191_/_0.6)]">
              Launch App
              <ArrowRight aria-hidden className="size-4" />
            </LinkButton>
            <LinkButton href="#demo" variant="secondary" size="lg">
              <Play aria-hidden className="size-4" />
              Try the Demo
            </LinkButton>
          </motion.div>
          <motion.dl
            {...rise(4)}
            className="mt-10 hidden max-w-xl grid-cols-3 gap-x-6 gap-y-4 border-t border-line pt-6 lg:grid"
          >
            {points.map((p) => (
              <div key={p.k}>
                <dt className="text-xs font-semibold uppercase tracking-[0.08em] text-fg-dim">{p.k}</dt>
                <dd className="mt-1 text-sm text-fg">{p.v}</dd>
              </div>
            ))}
          </motion.dl>
        </div>

        <motion.div {...rise(2)} className="relative min-w-0">
          <Tilt>
            <WalletDemo />
          </Tilt>
          {/* floating callouts, large screens only */}
          <div
            aria-hidden
            className="animate-float absolute -left-14 top-28 hidden items-center gap-2 rounded-2xl border border-line-strong bg-surface-2/90 px-3.5 py-2.5 text-xs font-medium shadow-xl backdrop-blur xl:flex"
          >
            <ShieldCheck className="size-4 text-mint" />
            Recipient verified
          </div>
          <div
            aria-hidden
            className="animate-float-slow absolute -right-10 bottom-52 hidden items-center gap-2 rounded-2xl border border-danger/30 bg-surface-2/90 px-3.5 py-2.5 text-xs font-medium shadow-xl backdrop-blur xl:flex"
          >
            <Snowflake className="size-4 text-danger" />
            Freeze anytime
          </div>
        </motion.div>
      </div>
    </section>
  );
}
