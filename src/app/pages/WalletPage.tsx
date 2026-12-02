import clsx from 'clsx';
import { ArrowLeft, ChevronDown, CircleDashed, ExternalLink } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { Address } from 'viem';
import { addressUrl, arc, shortAddr } from '@/app/chain';
import type { WalletCtx } from '@/app/ctx';
import { usePendingRequests, useRefreshWallet, useRole, useWalletState } from '@/app/hooks';
import { Approvals } from '@/app/pages/Approvals';
import { History } from '@/app/pages/History';
import { Overview } from '@/app/pages/Overview';
import { Pay } from '@/app/pages/Pay';
import { Rules } from '@/app/pages/Rules';
import { AppLink, CopyButton, EmptyState, linkButtonClass } from '@/app/parts';
import { freshWindowExpired, FRESH_WALLET_POLL_MS } from '@/app/probe';
import { rememberWallet } from '@/app/storage';
import { Button, StatusBadge } from '@/components/ui';

const TABS = [
  { id: 'overview', label: 'Overview' },
  { id: 'rules', label: 'Rules' },
  { id: 'approvals', label: 'Approvals' },
  { id: 'pay', label: 'Pay' },
  { id: 'history', label: 'History' },
] as const;

type TabId = (typeof TABS)[number]['id'];

const ROLE_LABEL = { owner: 'You are the owner', agent: 'You are the agent', viewer: 'View only' } as const;

export function WalletPage({ wallet, tab }: { wallet: Address; tab: string }) {
  // A wallet deployed a moment ago may not be visible to every RPC node yet. Poll for a bounded time.
  const fresh = sessionStorage.getItem('agentpay:new') === wallet;
  const [startedAt, setStartedAt] = useState(() => Date.now());
  const [expired, setExpired] = useState(false);
  const { state, probe, refetch } = useWalletState(wallet, fresh && !expired);
  const role = useRole(state);
  const pendingQ = usePendingRequests(wallet, state?.requestCount);
  const refresh = useRefreshWallet(wallet, refetch);

  useEffect(() => {
    if (!fresh || state) return;
    const id = window.setInterval(() => setExpired(freshWindowExpired(startedAt, Date.now())), FRESH_WALLET_POLL_MS);
    return () => window.clearInterval(id);
  }, [fresh, state, startedAt]);

  useEffect(() => {
    if (state) {
      rememberWallet(wallet);
      sessionStorage.removeItem('agentpay:new');
    }
  }, [state, wallet]);

  const retry = () => {
    setStartedAt(Date.now());
    setExpired(false);
    void refetch();
  };

  const waitingForFresh = fresh && !expired && probe.kind !== 'ready';
  if (probe.kind === 'loading' || waitingForFresh) {
    return (
      <div className="flex items-center gap-3 py-20 text-fg-muted" role="status">
        <CircleDashed aria-hidden className="size-5 animate-spin motion-reduce:animate-none" />
        {fresh ? 'Waiting for Arc to confirm your new wallet…' : `Loading wallet from ${arc.name}…`}
      </div>
    );
  }

  const back = (
    <div className="flex flex-wrap justify-center gap-3">
      <Button variant="secondary" onClick={retry}>
        Try again
      </Button>
      <AppLink href="/app" className={linkButtonClass('ghost')}>
        Back to Agent Pay
      </AppLink>
    </div>
  );

  if (probe.kind === 'rpc-error') {
    return <EmptyState title="Cannot read this wallet right now" body={`The ${arc.name} RPC did not answer, so we cannot tell what is at this address. Nothing is wrong with the wallet. Try again in a moment.`} action={back} />;
  }
  if (probe.kind === 'no-contract') {
    return (
      <EmptyState
        title="No contract at this address"
        body={`${arc.name} has no contract here. Check the address, and that you are on the right network. If you just deployed it, the transaction may still be confirming.`}
        action={back}
      />
    );
  }
  if (probe.kind === 'incompatible' || !state) {
    return <EmptyState title="This is not an Agent Pay wallet" body={probe.kind === 'incompatible' ? probe.reason : 'The contract did not answer as expected.'} action={back} />;
  }

  const ctx: WalletCtx = {
    wallet,
    base: `/app/w/${wallet}`,
    state,
    role,
    pending: {
      items: pendingQ.data?.items ?? [],
      isLoading: pendingQ.isLoading,
      isError: pendingQ.isError,
      complete: pendingQ.data?.complete ?? true,
      refetch: () => void pendingQ.refetch(),
    },
    pendingCount: pendingQ.data?.items.length ?? 0,
    refresh,
  };

  return <WalletLayout ctx={ctx} tab={tab} />;
}

const PRIMARY_TABS: Record<'owner' | 'agent' | 'viewer', readonly TabId[]> = {
  owner: ['overview', 'approvals', 'history'],
  agent: ['overview', 'pay', 'history'],
  viewer: ['overview', 'history'],
};

function tabClass(active: boolean) {
  return clsx(
    'flex min-h-11 items-center gap-2 rounded-full px-4 text-sm font-medium transition-colors',
    active ? 'bg-fg text-ink' : 'text-fg-muted hover:text-fg',
  );
}

function PendingCount({ n }: { n: number }) {
  if (n <= 0) return null;
  return (
    <span className="num grid min-w-5 place-items-center rounded-full bg-amber px-1.5 text-xs font-semibold text-ink" aria-label={`${n} waiting`}>
      {n}
    </span>
  );
}

/** Header, role badges and section tabs for every wallet page. */
export function WalletLayout({ ctx, tab }: { ctx: WalletCtx; tab: string }) {
  const { wallet, state, role, base } = ctx;
  const current: TabId = (TABS.find((t) => t.id === tab)?.id ?? 'overview') as TabId;
  const [moreOpen, setMoreOpen] = useState(false);
  const href = (id: TabId) => `${base}${id === 'overview' ? '' : `/${id}`}`;
  const primary = TABS.filter((t) => PRIMARY_TABS[role].includes(t.id));
  const more = TABS.filter((t) => !PRIMARY_TABS[role].includes(t.id));
  const moreActive = more.some((t) => t.id === current);

  return (
    <div className="space-y-6">
      <div>
        <AppLink href="/app" className="inline-flex min-h-9 items-center gap-1.5 text-sm text-fg-muted hover:text-fg">
          <ArrowLeft aria-hidden className="size-4" />
          All wallets
        </AppLink>
        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-2">
          <h1 className="text-3xl font-semibold sm:text-4xl">Agent wallet</h1>
          {state.frozen ? <StatusBadge kind="frozen">Agent frozen</StatusBadge> : <StatusBadge kind="paid">Agent active</StatusBadge>}
          <StatusBadge kind="neutral">{ROLE_LABEL[role]}</StatusBadge>
        </div>
        <div className="mt-2 flex min-w-0 items-center gap-1 text-sm text-fg-muted">
          <span className="num truncate" title={wallet}>
            <span className="sm:hidden">{shortAddr(wallet)}</span>
            <span className="hidden sm:inline">{wallet}</span>
          </span>
          <CopyButton value={wallet} label="Copy wallet address" />
          <a
            href={addressUrl(wallet)}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="View wallet on explorer"
            className="inline-grid size-9 shrink-0 place-items-center rounded-lg hover:bg-white/[0.07] hover:text-fg"
          >
            <ExternalLink aria-hidden className="size-4" />
          </a>
        </div>
      </div>

      <nav aria-label="Wallet sections">
        <ul className="hidden w-max gap-1 rounded-full border border-line-strong bg-surface p-1.5 md:flex">
          {TABS.map((t) => (
            <li key={t.id}>
              <AppLink href={href(t.id)} aria-current={t.id === current ? 'page' : undefined} className={tabClass(t.id === current)}>
                {t.label}
                {t.id === 'approvals' ? <PendingCount n={ctx.pendingCount} /> : null}
              </AppLink>
            </li>
          ))}
        </ul>

        <div className="relative md:hidden">
          <ul className="flex gap-1 rounded-full border border-line-strong bg-surface p-1.5">
            {primary.map((t) => (
              <li key={t.id} className="min-w-0 flex-1">
                <AppLink href={href(t.id)} aria-current={t.id === current ? 'page' : undefined} className={clsx(tabClass(t.id === current), 'justify-center px-2')}>
                  {t.label}
                  {t.id === 'approvals' ? <PendingCount n={ctx.pendingCount} /> : null}
                </AppLink>
              </li>
            ))}
            {more.length > 0 ? (
              <li className="shrink-0">
                <button
                  type="button"
                  aria-expanded={moreOpen}
                  aria-controls="wallet-more"
                  onClick={() => setMoreOpen((v) => !v)}
                  className={clsx(tabClass(moreActive), 'px-3.5')}
                >
                  {moreActive ? more.find((t) => t.id === current)?.label : 'More'}
                  <ChevronDown aria-hidden className={clsx('size-4 transition-transform motion-reduce:transition-none', moreOpen && 'rotate-180')} />
                </button>
              </li>
            ) : null}
          </ul>
          {moreOpen ? (
            <ul id="wallet-more" className="absolute right-0 top-full z-20 mt-2 w-56 rounded-2xl border border-line-strong bg-surface-2 p-1.5 shadow-lg">
              {more.map((t) => (
                <li key={t.id}>
                  <AppLink
                    href={href(t.id)}
                    onClick={() => setMoreOpen(false)}
                    aria-current={t.id === current ? 'page' : undefined}
                    className={clsx('flex min-h-11 items-center justify-between rounded-xl px-3.5 text-sm', t.id === current ? 'bg-white/[0.08] text-fg' : 'text-fg-muted hover:text-fg')}
                  >
                    {t.label}
                    {t.id === 'approvals' ? <PendingCount n={ctx.pendingCount} /> : null}
                  </AppLink>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      </nav>

      {current === 'overview' ? <Overview ctx={ctx} /> : null}
      {current === 'rules' ? <Rules ctx={ctx} /> : null}
      {current === 'approvals' ? <Approvals ctx={ctx} /> : null}
      {current === 'pay' ? <Pay ctx={ctx} /> : null}
      {current === 'history' ? <History ctx={ctx} /> : null}
    </div>
  );
}
