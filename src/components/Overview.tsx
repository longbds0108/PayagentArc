import { Bot, Gauge, Hand, ListChecks, Snowflake, UserRound, Coins, Network } from 'lucide-react';
import { AgentOrb, Reveal, Spot } from '@/components/fx';
import { LogoMark } from '@/components/Logo';
import { SectionHeading, StatusBadge } from '@/components/ui';

const ticker = [
  { icon: Gauge, label: 'Daily spending limit' },
  { icon: ListChecks, label: 'Approved recipients only' },
  { icon: Hand, label: 'Manual approval for big payments' },
  { icon: Snowflake, label: 'One-step emergency freeze' },
  { icon: Coins, label: 'USDC on Arc' },
  { icon: Network, label: 'Rules checked on every payment' },
];

export function Marquee() {
  const row = [...ticker, ...ticker];
  return (
    <div aria-hidden className="relative overflow-hidden border-y border-line bg-ink-2/70 py-4">
      <div className="pointer-events-none absolute inset-y-0 left-0 z-10 w-24 bg-gradient-to-r from-ink to-transparent" />
      <div className="pointer-events-none absolute inset-y-0 right-0 z-10 w-24 bg-gradient-to-l from-ink to-transparent" />
      <div className="animate-marquee flex w-max items-center gap-10 pr-10">
        {row.map((t, i) => (
          <span key={i} className="flex items-center gap-2.5 whitespace-nowrap text-sm font-medium text-fg-muted">
            <t.icon className="size-4 text-mint" />
            {t.label}
            <span className="ml-8 size-1 rounded-full bg-line-strong" />
          </span>
        ))}
      </div>
    </div>
  );
}

/** A dot that travels along a line to show money moving. */
function Connector({ label, tone = 'mint' }: { label: string; tone?: 'mint' | 'amber' }) {
  const dot = tone === 'mint' ? 'bg-mint shadow-[0_0_12px_3px_rgb(104_229_191_/_0.65)]' : 'bg-amber';
  return (
    <div className="flex flex-row items-center justify-center gap-3 py-1 md:min-w-24 md:flex-1 md:flex-col md:gap-2.5 md:py-0">
      <div className="relative h-12 w-px overflow-hidden bg-line-strong md:h-px md:w-full">
        <span className={`animate-flow-y absolute left-1/2 top-0 size-2 -translate-x-1/2 rounded-full md:hidden ${dot}`} />
        <span className={`animate-flow-x absolute left-0 top-1/2 hidden size-2 -translate-y-1/2 rounded-full md:block ${dot}`} />
      </div>
      <span className="eyebrow !text-fg-dim">{label}</span>
    </div>
  );
}

function Node({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return (
    <Spot className={`card min-w-0 p-5 transition-colors hover:border-line-strong md:p-6 ${className}`}>{children}</Spot>
  );
}

export function Overview() {
  return (
    <section aria-labelledby="overview-title" className="relative">
      <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6 lg:py-28">
        <Reveal>
          <SectionHeading
            id="overview-title"
            eyebrow="The idea"
            title="You hold the keys. The agent gets an allowance."
            lede="Your USDC sits in a wallet that checks every payment against your rules before any money moves."
          />
        </Reveal>

        <Reveal delay={0.1} className="mt-14">
          <div className="flex flex-col items-stretch md:flex-row md:items-center">
            <Node className="md:w-56 md:shrink-0">
              <div className="flex items-center gap-3">
                <span className="grid size-11 place-items-center rounded-xl border border-line-strong bg-surface-2">
                  <UserRound aria-hidden className="size-5" />
                </span>
                <div>
                  <p className="font-semibold">You</p>
                  <p className="text-xs text-fg-muted">Wallet owner</p>
                </div>
              </div>
              <ul className="mt-4 space-y-1.5 text-sm text-fg-muted">
                <li>Fund the budget</li>
                <li>Set the rules</li>
                <li>Approve or reject</li>
              </ul>
            </Node>

            <Connector label="Deposit" />

            <div className="relative min-w-0 md:flex-[1.5]">
              <div
                aria-hidden
                className="pointer-events-none absolute -inset-4 rounded-[2rem] bg-[radial-gradient(closest-side,rgb(104_229_191_/_0.12),transparent)]"
              />
              <div className="relative rounded-[1.4rem] bg-gradient-to-b from-mint/40 via-line-strong to-line p-px">
                <div className="rounded-[calc(1.4rem-1px)] bg-surface p-5 text-center sm:p-7">
                  <div className="animate-float mx-auto inline-flex max-w-full items-center gap-2 rounded-full border border-amber/30 bg-amber/10 px-3 py-1.5 text-xs font-medium text-amber">
                    <Bot aria-hidden className="size-3.5 shrink-0" />
                    <span className="truncate">
                      Research Agent asks to pay <span className="num">8 USDC</span>
                    </span>
                  </div>
                  <AgentOrb className="mx-auto mt-4 w-48 sm:w-56">
                    <LogoMark className="size-16 drop-shadow-[0_0_24px_rgb(104_229_191_/_0.5)]" />
                  </AgentOrb>
                  <p className="mt-3 text-lg font-semibold">Agent Pay wallet</p>
                  <p className="mx-auto mt-1 max-w-[34ch] text-sm text-fg-muted">
                    Holds your USDC on Arc and checks the rules first.
                  </p>
                  <div className="mt-4 flex flex-wrap justify-center gap-2">
                    {['Limits', 'Recipients', 'Approvals'].map((c) => (
                      <span key={c} className="rounded-full border border-line bg-white/[0.04] px-3 py-1 text-xs text-fg-muted">
                        {c}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            <Connector label="Pays" />

            <Node className="md:w-56 md:shrink-0">
              <div className="flex items-center gap-3">
                <span className="grid size-11 place-items-center rounded-xl border border-line-strong bg-surface-2">
                  <Network aria-hidden className="size-5" />
                </span>
                <div className="min-w-0">
                  <p className="truncate font-semibold">Data API</p>
                  <p className="num text-xs text-fg-muted">0x71…9B2E</p>
                </div>
              </div>
              <div className="mt-4 flex items-center justify-between gap-2">
                <span className="text-sm text-fg-muted">Recipient</span>
                <StatusBadge kind="paid">Approved</StatusBadge>
              </div>
            </Node>
          </div>
        </Reveal>
      </div>
    </section>
  );
}
