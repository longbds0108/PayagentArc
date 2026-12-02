import { Plus } from 'lucide-react';
import { SectionHeading } from '@/components/ui';

const faqs = [
  {
    q: 'Where is my USDC held?',
    a: 'In a smart contract on Arc, not with the agent. You deposit and withdraw from your own wallet. You can withdraw even while the agent is frozen.',
  },
  {
    q: 'Who can the agent pay?',
    a: 'Only addresses on your approved list. If the agent tries to pay anyone else, the payment is declined and no request is created.',
  },
  {
    q: 'When do I need to approve a payment?',
    a: 'When a payment goes over your per-payment limit or your daily limit. It waits for you for 24 hours, then expires. Approved payments still count toward that day\u2019s total (UTC).',
  },
  {
    q: 'What happens when I freeze an agent?',
    a: 'The agent can\u2019t create new payment requests, and any pending ones are cancelled. If you unfreeze or replace the agent, only new requests are processed.',
  },
];

export function Faq() {
  return (
    <section id="faq" aria-labelledby="faq-title" className="border-t border-line bg-ink-2/60">
      <div className="mx-auto grid max-w-6xl gap-10 px-4 py-20 sm:px-6 lg:grid-cols-[0.8fr_1.2fr] lg:gap-16 lg:py-28">
        <SectionHeading id="faq-title" eyebrow="FAQ" title="Short answers" lede="The rules, in plain words." />
        <div className="min-w-0 divide-y divide-line rounded-2xl border border-line bg-surface">
          {faqs.map((f) => (
            <details key={f.q} className="group px-5 sm:px-6">
              <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 py-4 text-left text-base font-medium marker:hidden [&::-webkit-details-marker]:hidden">
                {f.q}
                <Plus
                  aria-hidden
                  className="size-5 shrink-0 text-fg-muted transition-transform duration-200 group-open:rotate-45 motion-reduce:transition-none"
                />
              </summary>
              <p className="max-w-[58ch] pb-5 text-sm leading-relaxed text-fg-muted">{f.a}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}
