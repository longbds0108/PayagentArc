import { ArrowRight } from 'lucide-react';
import { AgentOrb, Coin, Reveal } from '@/components/fx';
import { LogoMark } from '@/components/Logo';
import { LinkButton } from '@/components/ui';

export function FinalCta() {
  return (
    <section aria-labelledby="cta-title" className="border-t border-line">
      <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6 lg:py-28">
        <Reveal>
        <div className="noise relative overflow-hidden rounded-[1.75rem] border border-line-strong bg-surface px-6 py-14 text-center sm:px-12 sm:py-20">
          <Coin className="animate-float absolute left-[8%] top-[18%] hidden size-8 opacity-60 sm:block" />
          <Coin className="animate-float-slow absolute bottom-[16%] right-[9%] hidden size-10 opacity-50 sm:block" />
          <Coin className="animate-float-slow absolute right-[22%] top-[12%] hidden size-5 opacity-40 md:block" />
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0 bg-[radial-gradient(50%_70%_at_50%_0%,rgb(104_229_191_/_0.16),transparent_70%)]"
          />
          <div className="relative flex flex-col items-center">
            <AgentOrb className="w-44 sm:w-52">
              <LogoMark className="size-14 drop-shadow-[0_0_24px_rgb(104_229_191_/_0.5)]" />
            </AgentOrb>
            <h2 id="cta-title" className="mt-4 max-w-xl text-4xl font-semibold leading-[1.05] sm:text-5xl">
              Give your agent its first budget.
            </h2>
            <p className="mt-4 max-w-md text-base text-fg-muted">Fund it, set the rules, and stay in control.</p>
            <LinkButton href="/app" internal size="lg" className="mt-8">
              Launch App
              <ArrowRight aria-hidden className="size-4" />
            </LinkButton>
          </div>
        </div>
        </Reveal>
      </div>
    </section>
  );
}

export function Footer() {
  return (
    <footer className="border-t border-line">
      <div className="mx-auto flex max-w-6xl flex-col gap-2 px-4 py-8 text-xs text-fg-dim sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <p>Agent Pay. Built for Arc.</p>
        <p>The demo on this page uses simulated data.</p>
      </div>
    </footer>
  );
}
