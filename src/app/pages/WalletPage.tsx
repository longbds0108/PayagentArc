import clsx from 'clsx';
import { ArrowLeft, CircleDashed, ExternalLink } from 'lucide-react';
import { useEffect } from 'react';
import type { Address } from 'viem';
import { addressUrl, arc, Status } from '@/app/chain';
import type { WalletCtx } from '@/app/ctx';
import { useRequests, useRole, useWalletState } from '@/app/hooks';
import { Approvals } from '@/app/pages/Approvals';
import { History } from '@/app/pages/History';
import { Overview } from '@/app/pages/Overview';
import { Pay } from '@/app/pages/Pay';
import { Rules } from '@/app/pages/Rules';
import { AppLink, CopyButton, EmptyState, linkButtonClass } from '@/app/parts';
import { rememberWallet } from '@/app/storage';
import { StatusBadge } from '@/components/ui';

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
  const fresh = sessionStorage.getItem('agentpay:new') === wallet;
  const { state, isLoading, notAWallet, refetch } = useWalletState(wallet, fresh);
  const role = useRole(state);
  const reqs = useRequests(wallet, state?.requestCount);

  useEffect(() => {
    if (state) {
      rememberWallet(wallet);
      sessionStorage.removeItem('agentpay:new');
    }
  }, [state, wallet]);

  if (isLoading || (!state && (!notAWallet || fresh))) {
    return (
      <div className="flex items-center gap-3 py-20 text-fg-muted" role="status">
        <CircleDashed aria-hidden className="size-5 animate-spin motion-reduce:animate-none" />
        {fresh ? 'Waiting for Arc to confirm your new wallet…' : `Loading wallet from ${arc.name}…`}
      </div>
    );
  }

  if (!state) {
    return (
      <EmptyState
        title="This is not an Agent Pay wallet"
        body={`No wallet contract answered at this address on ${arc.name}. Check the address and the network.`}
        action={
          <AppLink href="/app" className={linkButtonClass('secondary')}>
            Back to Agent Pay
          </AppLink>
        }
      />
    );
  }

  const ctx: WalletCtx = {
    wallet,
    base: `/app/w/${wallet}`,
    state,
    role,
    requests: reqs.items,
    pendingCount: reqs.items.filter((r) => r.status === Status.Pending).length,
    refresh: () => {
      void refetch();
      void reqs.refetch();
    },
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
