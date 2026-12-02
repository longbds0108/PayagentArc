import { ArrowRight, Lock } from 'lucide-react';
import type { ReactNode } from 'react';
import type { Address } from 'viem';
import { AppLink } from '@/app/parts';
import { Reveal } from '@/components/fx';
import { StatusBadge } from '@/components/ui';

/* Small static pictures of each page. Numbers are examples, not real data. */

const row = 'flex items-center justify-between gap-2 rounded-lg bg-white/[0.04] px-2.5 py-1.5 text-[0.7rem]';
const pill = 'rounded-full px-2.5 py-1 text-[0.68rem] font-semibold';
const fakeInput = 'rounded-lg border border-line-strong bg-ink px-2.5 py-1.5 text-[0.7rem] text-fg-muted';

function PicHome() {
  return (
    <div className="space-y-2">
      <div className="flex gap-2">
        <span className={`${pill} flex-1 bg-mint text-center text-mint-ink`}>Create wallet</span>
        <span className={`${pill} flex-1 border border-line-strong text-center`}>Open by address</span>
      </div>
      <div className={row}>
        <span className="text-fg-muted">Network</span>
        <span className="flex items-center gap-1.5"><span className="size-1.5 rounded-full bg-mint" />Arc Testnet</span>
      </div>
      <div className={row}>
        <span className="text-fg-muted">Wallet</span>
        <span className="num">0x71…9B2E</span>
      </div>
    </div>
  );
}

function PicCreate() {
  return (
    <div className="space-y-2">
      <div className={fakeInput}>Agent address 0x…</div>
      <div className="grid grid-cols-2 gap-2">
        <div className={fakeInput}>5 USDC</div>
        <div className={fakeInput}>10 USDC</div>
      </div>
      <span className={`${pill} block bg-mint text-center text-mint-ink`}>Deploy wallet</span>
    </div>
  );
}

function PicOverview() {
  return (
    <div className="space-y-2.5">
      <p className="num text-2xl font-semibold leading-none">
        15.00 <span className="text-xs font-normal text-fg-muted">USDC</span>
      </p>
      <div className="h-1.5 overflow-hidden rounded-full bg-white/[0.08]">
        <div className="h-full w-[40%] rounded-full bg-mint" />
      </div>
      <div className="flex gap-1.5">
        <span className={`${pill} flex-1 bg-fg text-center text-ink`}>Deposit</span>
        <span className={`${pill} flex-1 border border-line-strong text-center`}>Withdraw</span>
        <span className={`${pill} flex-1 border border-danger/40 bg-danger/10 text-center text-danger`}>Freeze</span>
      </div>
    </div>
  );
}

function PicRules() {
  return (
    <div className="space-y-2">
      <div className="grid grid-cols-2 gap-2">
        <div className={fakeInput}>Per payment 5</div>
        <div className={fakeInput}>Per day 10</div>
      </div>
      <div className={row}>
        <span className="num">0x71…9B2E</span>
        <span className="text-fg-dim">Remove</span>
      </div>
      <div className={row}>
        <span className="num">0x3c…A410</span>
        <span className="text-fg-dim">Remove</span>
      </div>
    </div>
  );
}

function PicApprovals() {
  return (
    <div className="space-y-2 rounded-lg border border-amber/30 bg-amber/[0.06] p-2.5">
      <div className="flex items-center justify-between">
        <span className="num text-lg font-semibold">60 USDC</span>
        <StatusBadge kind="pending" className="px-2 py-0.5 text-[0.65rem]">Needs approval</StatusBadge>
      </div>
      <p className="text-[0.7rem] text-amber">Over the per-payment limit</p>
      <div className="flex gap-1.5">
        <span className={`${pill} flex-[1.6] bg-mint text-center text-mint-ink`}>Approve and pay</span>
        <span className={`${pill} flex-1 border border-line-strong text-center`}>Reject</span>
      </div>
    </div>
  );
}

function PicPay() {
  return (
    <div className="space-y-2">
      <div className={fakeInput}>Recipient 0x71…9B2E</div>
      <div className={fakeInput}>8 USDC</div>
      <div className={row}>
        <span className="text-fg-muted">Expected</span>
        <StatusBadge kind="paid" className="px-2 py-0.5 text-[0.65rem]">Paid right away</StatusBadge>
      </div>
    </div>
  );
}

function PicHistory() {
  return (
    <div className="space-y-1.5">
      {[
        ['#2', '8 USDC', 'paid', 'Paid · Auto'],
        ['#1', '60 USDC', 'paid', 'Paid · Owner approved'],
        ['#0', '12 USDC', 'rejected', 'Declined'],
      ].map(([id, amt, kind, label]) => (
        <div key={id} className={row}>
          <span className="num"><span className="text-fg-dim">{id}</span> {amt}</span>
          <StatusBadge kind={kind as 'paid' | 'rejected'} className="px-2 py-0.5 text-[0.62rem]">{label}</StatusBadge>
        </div>
      ))}
    </div>
  );
}

interface Item {
  n: string;
  title: string;
  who: string;
  body: string;
  picture: ReactNode;
  /** Wallet pages open inside a wallet; the tab name is appended to the wallet URL. */
  tab?: string;
  href?: string;
}

const ITEMS: Item[] = [
  { n: '01', title: 'Home', who: 'Everyone', body: 'Create a wallet or open one by its contract address. Shows the Arc network and your connection.', picture: <PicHome /> },
  { n: '02', title: 'Create wallet', who: 'Owner', body: 'Enter the agent address and both limits. Review the summary, sign once, and land on the overview.', picture: <PicCreate />, href: '/app/create' },
  { n: '03', title: 'Overview', who: 'Owner and agent', body: 'USDC balance, spent today, auto-pay left and agent status. The owner can deposit, withdraw and freeze here.', picture: <PicOverview />, tab: '' },
  { n: '04', title: 'Spending rules', who: 'Owner', body: 'Change both limits, add or remove approved recipients, or replace the agent. Each change shows pending until Arc confirms.', picture: <PicRules />, tab: '/rules' },
  { n: '05', title: 'Approvals', who: 'Owner', body: 'Each request shows amount, recipient, time left and why it needs you. Approve and pay in one signature, or reject.', picture: <PicApprovals />, tab: '/approvals' },
  { n: '06', title: 'Pay', who: 'Agent', body: 'The agent enters a recipient and amount, sees the expected result, then gets the final result from the contract.', picture: <PicPay />, tab: '/pay' },
  { n: '07', title: 'History', who: 'Owner and agent', body: 'Every request with its recipient, amount, status and explorer link. Paid ones say Auto or Owner approved.', picture: <PicHistory />, tab: '/history' },
];

export function PagesGuide({ wallet }: { wallet: Address | undefined }) {
  return (
    <section aria-labelledby="guide-title">
      <h2 id="guide-title" className="text-2xl font-semibold">What is inside Agent Pay</h2>
      <p className="mt-2 max-w-[60ch] text-sm leading-relaxed text-fg-muted">
        Seven pages. The first two are open now. The other five live inside a wallet, so create or open one to use them. Pictures show example data.
      </p>
      <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {ITEMS.map((it, i) => {
          const target = it.href ?? (it.tab !== undefined && wallet ? `/app/w/${wallet}${it.tab}` : undefined);
          return (
            <li key={it.n} className="min-w-0">
              <Reveal delay={(i % 3) * 0.07} className="h-full">
                <article className="card flex h-full flex-col p-4 sm:p-5">
                  <div aria-hidden className="rounded-xl border border-line bg-ink-2 p-3">{it.picture}</div>
                  <div className="mt-4 flex items-center justify-between gap-2">
                    <h3 className="text-base font-semibold tracking-normal">
                      <span className="num mr-2 text-xs text-fg-dim">{it.n}</span>
                      {it.title}
                    </h3>
                    <span className="shrink-0 rounded-full border border-line px-2 py-0.5 text-[0.68rem] text-fg-muted">{it.who}</span>
                  </div>
                  <p className="mt-2 flex-1 text-sm leading-relaxed text-fg-muted">{it.body}</p>
                  <div className="mt-4 text-sm font-medium">
                    {target ? (
                      <AppLink href={target} className="inline-flex min-h-10 items-center gap-1.5 text-mint hover:underline">
                        Open page
                        <ArrowRight aria-hidden className="size-4" />
                      </AppLink>
                    ) : it.n === '01' ? (
                      <span className="inline-flex min-h-10 items-center text-fg-dim">You are here</span>
                    ) : (
                      <span className="inline-flex min-h-10 items-center gap-1.5 text-fg-dim">
                        <Lock aria-hidden className="size-3.5" />
                        Opens inside a wallet
                      </span>
                    )}
                  </div>
                </article>
              </Reveal>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
