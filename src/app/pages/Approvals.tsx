import { Check, CircleDashed, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useChainSend } from '@/app/hooks';
import { arc, fmtUsdc, reasonText, shortAddr } from '@/app/chain';
import type { WalletCtx } from '@/app/ctx';
import type { Req } from '@/app/hooks';
import { AppLink, CopyButton, EmptyState, Panel, TxButton, linkButtonClass } from '@/app/parts';
import { Button, StatusBadge } from '@/components/ui';
import { agentPayWalletAbi } from '@/contracts/agentPayWallet';

function useNowSeconds() {
  const [now, setNow] = useState(() => Math.floor(Date.now() / 1000));
  useEffect(() => {
    const id = window.setInterval(() => setNow(Math.floor(Date.now() / 1000)), 15_000);
    return () => window.clearInterval(id);
  }, []);
  return now;
}

function timeLeft(expiresAt: bigint, now: number): string {
  const s = Number(expiresAt) - now;
  if (s <= 0) return 'Expired';
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return h > 0 ? `${h}h ${m}m left` : `${Math.max(1, m)}m left`;
}

function RequestCard({ r, ctx, now }: { r: Req; ctx: WalletCtx; now: number }) {
  const { wallet, state, refresh } = ctx;
  const { call: writeContractAsync } = useChainSend();
  const recipientOk = state.recipients.some((a) => a.toLowerCase() === r.to.toLowerCase());
  const enough = state.balance >= r.amount;
  const blocker = state.frozen
    ? 'The agent is frozen. Unfreeze it to approve payments.'
    : !recipientOk
      ? 'This recipient was removed from your approved list.'
      : !enough
        ? 'The wallet does not have enough USDC. Deposit first.'
        : null;

  return (
    <li className="card border-line-strong p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <p className="num text-3xl font-semibold">
          {fmtUsdc(r.amount)} <span className="text-base font-normal text-fg-muted">USDC</span>
        </p>
        <StatusBadge kind="pending">Needs approval</StatusBadge>
      </div>
      <dl className="mt-4 space-y-2.5 text-sm">
        <div className="flex items-center justify-between gap-3">
          <dt className="text-fg-muted">To</dt>
          <dd className="num flex items-center">
            <span title={r.to}>{shortAddr(r.to)}</span>
            <CopyButton value={r.to} label="Copy recipient address" />
          </dd>
        </div>
        <div className="flex items-start justify-between gap-3">
          <dt className="text-fg-muted">Why it needs you</dt>
          <dd className="text-right font-medium text-amber">{reasonText(r.reason)}</dd>
        </div>
        <div className="flex items-center justify-between gap-3">
          <dt className="text-fg-muted">Time left</dt>
          <dd className="num">{timeLeft(r.expiresAt, now)}</dd>
        </div>
      </dl>
      <div className="mt-5 grid gap-3 sm:grid-cols-2">
        <div className="min-w-0">
          {blocker ? (
            <p className="mb-2 text-xs leading-relaxed text-amber" role="note">
              {blocker}
            </p>
          ) : null}
          <TxButton
            label="Approve and pay"
            successText="Paid."
            disabled={!!blocker}
            send={() => writeContractAsync({ address: wallet, abi: agentPayWalletAbi, functionName: 'approveRequest', args: [BigInt(r.id)], chainId: arc.id })}
            onSuccess={refresh}
          />
        </div>
        <TxButton
          variant="secondary"
          label="Reject"
          successText="Rejected."
          send={() => writeContractAsync({ address: wallet, abi: agentPayWalletAbi, functionName: 'rejectRequest', args: [BigInt(r.id)], chainId: arc.id })}
          onSuccess={refresh}
        />
      </div>
    </li>
  );
}

export function Approvals({ ctx }: { ctx: WalletCtx }) {
  const now = useNowSeconds();
  const pending = ctx.pending;

  if (ctx.role !== 'owner') {
    return (
      <EmptyState
        title="Only the owner can review approvals"
        body="Connect the owner wallet to approve or reject payments. Everyone can see the outcome in History."
        action={
          <AppLink href={`${ctx.base}/history`} className={linkButtonClass('secondary')}>
            Open history
          </AppLink>
        }
      />
    );
  }

  return (
    <div className="space-y-5">
      <Panel
        title="Waiting for you"
        description="Each request pays only the recorded amount to the recorded address. Requests expire after 24 hours. Approved payments count toward today\u2019s total."
      >
        {pending.isLoading ? (
          <p className="flex items-center gap-2 text-sm text-fg-muted" role="status">
            <CircleDashed aria-hidden className="size-4 animate-spin motion-reduce:animate-none" />
            Looking for requests waiting for you…
          </p>
        ) : pending.isError ? (
          <EmptyState
            title="Could not load your requests"
            body="We could not read the request list from Arc, so we cannot tell whether anything is waiting. This is not an empty list."
            action={
              <Button variant="secondary" onClick={pending.refetch}>
                Try again
              </Button>
            }
          />
        ) : (
          <>
            {!pending.complete ? (
              <p role="alert" className="mb-4 rounded-xl border border-amber/30 bg-amber/[0.07] px-4 py-3 text-sm text-amber">
                This list may be incomplete: the search stopped early. Reload to search again.
              </p>
            ) : null}
            {pending.items.length === 0 ? (
              <EmptyState title="Nothing to approve" body="When your agent asks for more than your limits allow, the request appears here." />
            ) : (
              <ul className="space-y-4">
                {pending.items.map((r) => (
                  <RequestCard key={r.id} r={r} ctx={ctx} now={now} />
                ))}
              </ul>
            )}
          </>
        )}
      </Panel>
      <p className="flex items-center gap-2 text-xs text-fg-dim">
        <Check aria-hidden className="size-3.5" />
        Approving pays right away.
        <X aria-hidden className="ml-2 size-3.5" />
        Rejecting sends nothing.
      </p>
    </div>
  );
}
