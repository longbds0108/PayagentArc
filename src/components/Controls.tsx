import clsx from 'clsx';
import { Gauge, Hand, ListChecks, Snowflake } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { motion } from 'framer-motion';
import { Reveal, Spot } from '@/components/fx';
import { SectionHeading, StatusBadge } from '@/components/ui';

function Card({
  icon: Icon,
  title,
  body,
  tone = 'mint',
  children,
  delay = 0,
}: {
  delay?: number;
  icon: LucideIcon;
  title: string;
  body: string;
  tone?: 'mint' | 'amber' | 'danger';
  children: ReactNode;
}) {
  const iconTone = { mint: 'text-mint', amber: 'text-amber', danger: 'text-danger' }[tone];
  return (
    <Reveal delay={delay} className="h-full min-w-0">
    <Spot className="card flex h-full min-w-0 flex-col p-5 transition-[border-color,transform] duration-300 hover:-translate-y-1 hover:border-line-strong motion-reduce:hover:translate-y-0 sm:p-7">
      <div className="flex items-center gap-3">
        <span className="grid size-10 place-items-center rounded-xl border border-line-strong bg-surface-2">
          <Icon aria-hidden className={clsx('size-5', iconTone)} />
        </span>
        <h3 className="text-xl font-semibold">{title}</h3>
      </div>
      <p className="mt-3 max-w-[46ch] text-sm leading-relaxed text-fg-muted">{body}</p>
      <div className="mt-6 flex-1 content-end">{children}</div>
    </Spot>
    </Reveal>
  );
}

function Meter({ label, value, max, unit }: { label: string; value: number; max: number; unit: string }) {
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3 text-xs">
        <span className="text-fg-muted">{label}</span>
        <span className="num text-sm font-medium text-fg">
          {value} <span className="text-fg-dim">/ {max} USDC</span>
        </span>
      </div>
      <div className="mt-2 h-2 overflow-hidden rounded-full bg-white/[0.07]" role="img" aria-label={`${value} of ${max} USDC ${unit}`}>
        <motion.div
          className="h-full origin-left rounded-full bg-mint"
          initial={{ scaleX: 0 }}
          whileInView={{ scaleX: value / max }}
          viewport={{ once: true }}
          transition={{ duration: 1, delay: 0.3, ease: [0.22, 1, 0.36, 1] }}
        />
      </div>
    </div>
  );
}

const recipients = [
  { name: 'Data API', addr: '0x71…9B2E', on: true },
  { name: 'Image service', addr: '0x3c…A410', on: true },
  { name: 'Unknown address', addr: '0xe9…07D3', on: false },
];

export function Controls() {
  return (
    <section id="controls" aria-labelledby="controls-title" className="border-t border-line">
      <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6 lg:py-28">
        <Reveal>
        <SectionHeading
          id="controls-title"
          eyebrow="Spending Controls"
          title="Four controls. Always in your hands."
          lede="Each rule is checked every time your agent tries to pay. Examples below use sample data."
        />
        </Reveal>
        <div className="mt-12 grid gap-4 md:grid-cols-2">
          <Card
            icon={Gauge}
            title="Spending Limits"
            body="Set how much the agent can send in one payment and in one day. Anything above goes to you."
          >
            <div className="space-y-4 rounded-xl border border-line bg-ink-2 p-4">
              <Meter label="Auto-approval, per payment" value={8} max={25} unit="of the per-payment limit" />
              <Meter label="Daily limit, used today" value={34} max={100} unit="of the daily limit" />
            </div>
          </Card>

          <Card
            delay={0.08}
            icon={ListChecks}
            title="Approved Recipients"
            body="The agent can only pay addresses on your list. A payment to anyone else is declined."
          >
            <ul className="divide-y divide-line rounded-xl border border-line bg-ink-2">
              {recipients.map((r) => (
                <li key={r.addr} className="flex items-center justify-between gap-3 px-4 py-3">
                  <div className="min-w-0">
                    <p className={clsx('truncate text-sm font-medium', !r.on && 'text-fg-muted')}>{r.name}</p>
                    <p className="num text-xs text-fg-dim">{r.addr}</p>
                  </div>
                  {r.on ? (
                    <StatusBadge kind="paid">Allowed</StatusBadge>
                  ) : (
                    <StatusBadge kind="rejected">Declined</StatusBadge>
                  )}
                </li>
              ))}
            </ul>
          </Card>

          <Card
            delay={0.04}
            icon={Hand}
            tone="amber"
            title="Manual Approval"
            body="Larger payments wait for you. You see the amount, the recipient and why it needs a review."
          >
            <div className="rounded-xl border border-amber/30 bg-amber/[0.06] p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="num text-2xl font-semibold">60 USDC</p>
                  <p className="mt-1 truncate text-xs text-fg-muted">
                    To Data API · <span className="num">0x71…9B2E</span>
                  </p>
                </div>
                <StatusBadge kind="pending" className="animate-blink">Needs approval</StatusBadge>
              </div>
              <p className="mt-3 text-sm text-fg">Over the 25 USDC auto-approval limit.</p>
              <div aria-hidden className="mt-4 grid grid-cols-2 gap-2 text-center text-sm font-semibold">
                <span className="rounded-full bg-mint py-2.5 text-mint-ink">Approve</span>
                <span className="rounded-full border border-line-strong py-2.5 text-fg">Reject</span>
              </div>
            </div>
          </Card>

          <Card
            delay={0.12}
            icon={Snowflake}
            tone="danger"
            title="Emergency Freeze"
            body="Freeze the agent in one step. It can't make any new payments, and pending requests are cancelled. You can still withdraw your USDC."
          >
            <div className="relative overflow-hidden rounded-xl border border-danger/35 bg-danger/[0.07] p-4">
              <span aria-hidden className="animate-ring-out absolute -right-6 -top-6 size-24 rounded-full border border-danger/50" />
              <span aria-hidden className="animate-ring-out absolute -right-6 -top-6 size-24 rounded-full border border-danger/50 [animation-delay:2.4s]" />
              <div className="relative flex items-center justify-between gap-3">
                <p className="text-sm font-medium">Research Agent</p>
                <StatusBadge kind="frozen">Agent frozen</StatusBadge>
              </div>
              <p className="mt-3 text-sm text-fg-muted">New payments are blocked until you unfreeze or replace the agent.</p>
            </div>
          </Card>
        </div>
      </div>
    </section>
  );
}
