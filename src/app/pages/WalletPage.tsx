import clsx from 'clsx';
import { ArrowLeft, CircleDashed, ExternalLink } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { Address } from 'viem';
import { addressUrl, arc } from '@/app/chain';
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

/** Header, role badges and section tabs for every wallet page. */
export function WalletLayout({ ctx, tab }: { ctx: WalletCtx; tab: string }) {
  const { wallet, state, role, base } = ctx;
  const current: TabId = (TABS.find((t) => t.id === tab)?.id ?? 'overview') as TabId;

  return (
    <div className="space-y-7">
      <div>
        <AppLink href="/app" className="inline-flex items-center gap-1.5 text-sm text-fg-muted hover:text-fg">
          <ArrowLeft aria-hidden className="size-4" />
          All wallets
        </AppLink>
        <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-2">
          <h1 className="text-3xl font-semibold sm:text-4xl">Agent wallet</h1>
          {state.frozen ? <StatusBadge kind="frozen">Agent frozen</StatusBadge> : <StatusBadge kind="paid">Agent active</StatusBadge>}
          <StatusBadge kind="neutral">{ROLE_LABEL[role]}</StatusBadge>
        </div>
          <div className="mt-2 flex min-w-0 items-center gap-1 text-sm text-fg-muted">
            <span className="num truncate">{wallet}</span>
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

      <nav aria-label="Wallet sections" className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
        <ul className="flex w-max gap-1 rounded-full border border-line bg-surface p-1.5">
          {TABS.map((t) => (
            <li key={t.id}>
              <AppLink
                href={`${base}${t.id === 'overview' ? '' : `/${t.id}`}`}
                aria-current={t.id === current ? 'page' : undefined}
                className={clsx(
                  'flex min-h-10 items-center gap-2 rounded-full px-4 text-sm font-medium transition-colors',
                  t.id === current ? 'bg-fg text-ink' : 'text-fg-muted hover:text-fg',
                )}
              >
                {t.label}
                {t.id === 'approvals' && ctx.pendingCount > 0 ? (
                  <span className="num grid min-w-5 place-items-center rounded-full bg-amber px-1.5 text-xs font-semibold text-ink">
                    {ctx.pendingCount}
                  </span>
                ) : null}
              </AppLink>
            </li>
          ))}
        </ul>
      </nav>

      {current === 'overview' ? <Overview ctx={ctx} /> : null}
      {current === 'rules' ? <Rules ctx={ctx} /> : null}
      {current === 'approvals' ? <Approvals ctx={ctx} /> : null}
      {current === 'pay' ? <Pay ctx={ctx} /> : null}
      {current === 'history' ? <History ctx={ctx} /> : null}
    </div>
  );
}
