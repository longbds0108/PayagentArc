import clsx from 'clsx';
import { ExternalLink } from 'lucide-react';
import { useState } from 'react';
import { fmtDateTime, fmtUsdc, reasonText, shortAddr, Status, statusInfo, txUrl } from '@/app/chain';
import type { WalletCtx } from '@/app/ctx';
import { useRequestHistory, useTxHashes } from '@/app/hooks';
import { linkFor } from '@/app/requests';
import { CopyButton, EmptyState, Panel } from '@/app/parts';
import { Button, StatusBadge } from '@/components/ui';

const FILTERS = [
  { id: 'all', label: 'All', test: () => true },
  { id: 'paid', label: 'Paid', test: (s: number) => s === Status.PaidAuto || s === Status.PaidApproved },
  { id: 'waiting', label: 'Waiting', test: (s: number) => s === Status.Pending },
  { id: 'refused', label: 'Declined', test: (s: number) => s === Status.Declined || s === Status.Rejected },
  { id: 'ended', label: 'Expired', test: (s: number) => s === Status.Expired || s === Status.Cancelled },
] as const;

export function History({ ctx }: { ctx: WalletCtx }) {
  const { wallet, state } = ctx;
  const [filter, setFilter] = useState<(typeof FILTERS)[number]['id']>('all');
  const history = useRequestHistory(wallet, state.requestCount);
  const hashes = useTxHashes(wallet, state.createdAtBlock, state.requestCount);
  const active = FILTERS.find((f) => f.id === filter) ?? FILTERS[0];

  const all = history.data?.pages.flatMap((p) => p.items) ?? [];
  const rows = all.filter((r) => active.test(r.status));
  const total = Number(state.requestCount);

  return (
    <Panel title="History" description="Every request the agent has made, with the final result from the contract.">
      <div role="group" aria-label="Filter history" className="-mx-1 flex flex-wrap gap-2">
        {FILTERS.map((f) => (
          <button
            key={f.id}
            type="button"
            aria-pressed={filter === f.id}
            onClick={() => setFilter(f.id)}
            className={clsx(
              'min-h-10 rounded-full border px-4 text-sm font-medium transition-colors',
              filter === f.id ? 'border-fg bg-fg text-ink' : 'border-line-strong text-fg-muted hover:text-fg',
            )}
          >
            {f.label}
          </button>
        ))}
      </div>

      <div className="mt-5">
        {history.isLoading ? (
          <p role="status" className="text-sm text-fg-muted">
            Loading history…
          </p>
        ) : history.isError ? (
          <EmptyState
            title="Could not load history"
            body="The request list did not load from Arc. This is not an empty history."
            action={
              <Button variant="secondary" onClick={() => void history.refetch()}>
                Try again
              </Button>
            }
          />
        ) : rows.length === 0 ? (
          <EmptyState
            title={total === 0 ? 'No payments yet' : 'Nothing loaded matches this filter'}
            body={
              total === 0
                ? 'Requests from your agent will show up here.'
                : history.hasNextPage
                  ? 'Older requests are not loaded yet. Load more, or try another filter.'
                  : 'Try another filter.'
            }
          />
        ) : (
          <ul className="divide-y divide-line rounded-2xl border border-line">
            {rows.map((r) => {
              const info = statusInfo(r.status);
              const link = linkFor(r.status, r.id, hashes.data);
              const why = reasonText(r.reason);
              return (
                <li key={r.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3.5">
                  <div className="min-w-0">
                    <p className="flex items-center gap-2 text-sm">
                      <span className="num text-fg-dim">#{r.id}</span>
                      <span className="num font-medium">{fmtUsdc(r.amount)} USDC</span>
                    </p>
                    <p className="mt-0.5 flex items-center text-xs text-fg-muted">
                      To <span className="num ml-1">{shortAddr(r.to)}</span>
                      <CopyButton value={r.to} label="Copy recipient address" />
                      <span className="mx-1">·</span>
                      {fmtDateTime(r.createdAt)}
                    </p>
                    {why && r.status !== Status.PaidAuto && r.status !== Status.PaidApproved ? <p className="mt-0.5 text-xs text-fg-dim">{why}</p> : null}
                  </div>
                  <div className="flex items-center gap-3">
                    <StatusBadge kind={info.kind}>{info.label}</StatusBadge>
                    {link ? (
                      <a
                        href={txUrl(link.hash)}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`View the ${link.label} transaction for request ${r.id} on the explorer`}
                        title={`View ${link.label} transaction`}
                        className="grid size-9 place-items-center rounded-lg text-fg-muted hover:bg-white/[0.07] hover:text-fg"
                      >
                        <ExternalLink aria-hidden className="size-4" />
                      </a>
                    ) : (
                      <span className="size-9" aria-hidden />
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}

        {history.hasNextPage ? (
          <div className="mt-4 flex items-center gap-3">
            <Button variant="secondary" disabled={history.isFetchingNextPage} onClick={() => void history.fetchNextPage()}>
              {history.isFetchingNextPage ? 'Loading…' : 'Load older requests'}
            </Button>
            <span className="text-xs text-fg-dim">
              Showing {all.length} of {total}
            </span>
          </div>
        ) : total > 0 ? (
          <p className="mt-3 text-xs text-fg-dim">All {total} requests are shown.</p>
        ) : null}
        {hashes.data?.partial || hashes.isError ? (
          <p className="mt-2 text-xs text-fg-dim">Some explorer links are unavailable for older requests.</p>
        ) : null}
      </div>
    </Panel>
  );
}
