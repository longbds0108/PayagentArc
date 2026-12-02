import { useQuery } from '@tanstack/react-query';
import clsx from 'clsx';
import { Bot, Clock, Send, Snowflake } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { encodeFunctionData, erc20Abi, formatUnits } from 'viem';
import { useAccount, usePublicClient, useReadContract } from 'wagmi';
import { arc, FAUCET_URL, fmtUsdc, parseUsdc, shortAddr, statusInfo, USDC_ADDRESS, USDC_DECIMALS } from '@/app/chain';
import type { WalletCtx } from '@/app/ctx';
import { quoteTx, useChainSend, useLatestRequest } from '@/app/hooks';
import { canAfford, maxDeposit, nativeToUsdcCeil, withFeeMargin } from '@/app/money';
import { autoPayAvailable, autoPayExplanation } from '@/app/payment';
import { AppLink, CopyButton, Field, Panel, TxButton, linkButtonClass } from '@/app/parts';
import { Button, StatusBadge } from '@/components/ui';
import { agentPayWalletAbi } from '@/contracts/agentPayWallet';

type Action = 'deposit' | 'withdraw';

function OwnerActions({ ctx }: { ctx: WalletCtx }) {
  const { wallet, state, refresh } = ctx;
  const { address } = useAccount();
  const client = usePublicClient({ chainId: arc.id });
  const { call } = useChainSend();
  const [action, setAction] = useState<Action>(state.frozen ? 'withdraw' : 'deposit');
  const [amount, setAmount] = useState('');
  const [busy, setBusy] = useState(false);

  const mine = useReadContract({
    address: USDC_ADDRESS,
    abi: erc20Abi,
    functionName: 'balanceOf',
    args: address ? [address] : undefined,
    chainId: arc.id,
    query: { enabled: !!address, refetchInterval: 10_000 },
  });
  const ownerUsdc = mine.data;
  const parsed = parseUsdc(amount);

  // Price the transaction through the app's RPC. A 1-unit amount stands in until a valid amount is typed:
  // the fee does not depend on the amount, and "Use max" needs the fee before there is an amount.
  const probeAmount = parsed !== null && parsed > 0n ? parsed : 1n;
  const quote = useQuery({
    queryKey: ['agentpay', wallet, 'quote', action, probeAmount.toString(), address],
    enabled: !!client && !!address,
    staleTime: 8_000,
    retry: 0,
    queryFn: async () => {
      if (!client || !address) return null;
      const data =
        action === 'deposit'
          ? encodeFunctionData({ abi: erc20Abi, functionName: 'transfer', args: [wallet, probeAmount] })
          : encodeFunctionData({ abi: agentPayWalletAbi, functionName: 'withdraw', args: [probeAmount] });
      try {
        return await quoteTx(client, address, action === 'deposit' ? USDC_ADDRESS : wallet, data);
      } catch {
        return null;
      }
    },
  });
  const q = quote.data;
  const feeUsdc = q ? nativeToUsdcCeil(q.feeNative) : null;

  let error: string | null = null;
  if (amount && (parsed === null || parsed === 0n)) error = 'Enter an amount above 0, up to 6 decimals.';
  else if (parsed !== null && action === 'deposit' && ownerUsdc !== undefined && parsed > ownerUsdc) error = 'That is more than your balance.';
  else if (parsed !== null && action === 'withdraw' && parsed > state.balance) error = 'That is more than the wallet holds.';
  else if (parsed !== null && q && !canAfford(q.nativeBalance, q.feeNative, action === 'deposit' ? parsed : 0n)) {
    error = action === 'deposit' ? 'Not enough left to pay the network fee. Use Max, or lower the amount.' : 'Not enough USDC to pay the network fee.';
  }
  const ready = parsed !== null && parsed > 0n && !error && !!q;

  const max =
    action === 'deposit'
      ? q && ownerUsdc !== undefined
        ? maxDeposit(q.nativeBalance, withFeeMargin(q.feeNative), ownerUsdc)
        : undefined
      : state.balance;

  const done = () => {
    setAmount('');
    refresh();
    void mine.refetch();
    void quote.refetch();
  };

  return (
    <Panel title="Manage funds" description={state.frozen ? "The agent is frozen. You can still withdraw." : undefined}>
      <div role="tablist" aria-label="Wallet actions" className="grid grid-cols-2 gap-1.5 rounded-full border border-line bg-ink-2 p-1.5">
        {(
          [
            { id: 'deposit', label: 'Deposit USDC' },
            { id: 'withdraw', label: 'Withdraw USDC' },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={action === t.id}
            disabled={busy}
            onClick={() => {
              setAction(t.id);
              setAmount('');
            }}
            className={clsx('min-h-11 rounded-full px-2 text-sm font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-60', action === t.id ? 'bg-fg text-ink' : 'text-fg-muted hover:text-fg')}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="mt-5 max-w-sm">
        <Field
          label="Amount"
          inputMode="decimal"
          placeholder="0.00"
          suffix="USDC"
          value={amount}
          disabled={busy}
          onChange={(e) => setAmount(e.target.value)}
          error={error}
          hint={action === 'deposit' ? `Your balance: ${ownerUsdc !== undefined ? fmtUsdc(ownerUsdc) : '…'} USDC` : `Available in wallet: ${fmtUsdc(state.balance)} USDC`}
        />
        {max !== undefined && max > 0n ? (
          <button type="button" className="mt-2 text-xs font-medium text-mint hover:underline" onClick={() => setAmount(formatUnits(max, USDC_DECIMALS))}>
            {action === 'deposit' ? 'Use max (keeps room for the fee)' : 'Use max'}
          </button>
        ) : null}

        <dl className="mt-4 space-y-1.5 rounded-xl border border-line bg-ink-2 px-3.5 py-3 text-xs">
          <div className="flex justify-between gap-3">
            <dt className="text-fg-muted">{action === 'deposit' ? 'Deposit' : 'Withdraw'}</dt>
            <dd className="num">{parsed ? `${fmtUsdc(parsed)} USDC` : '—'}</dd>
          </div>
          <div className="flex justify-between gap-3">
            <dt className="text-fg-muted">Network fee (estimate)</dt>
            <dd className="num">{feeUsdc !== null ? `≈ ${fmtUsdc(feeUsdc)} USDC` : quote.isLoading ? '…' : '—'}</dd>
          </div>
        </dl>
        {q && feeUsdc !== null && !canAfford(q.nativeBalance, q.feeNative) ? (
          <p role="alert" className="mt-3 text-xs text-amber">
            You need a little USDC for the network fee.{' '}
            <a href={FAUCET_URL} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">
              Get test USDC
            </a>
            .
          </p>
        ) : null}

        <TxButton
          className="mt-4"
          label={action === 'deposit' ? 'Deposit' : 'Withdraw'}
          successText={action === 'deposit' ? 'Deposit confirmed.' : 'Withdrawal confirmed.'}
          disabled={!ready}
          send={() => {
            if (parsed === null) throw new Error('Invalid amount');
            return action === 'deposit'
              ? call({ address: USDC_ADDRESS, abi: erc20Abi, functionName: 'transfer', args: [wallet, parsed], spendUsdc: parsed })
              : call({ address: wallet, abi: agentPayWalletAbi, functionName: 'withdraw', args: [parsed] });
          }}
          onSuccess={done}
          onBusyChange={setBusy}
        />
              </div>
    </Panel>
  );
}

function FreezeControl({ ctx }: { ctx: WalletCtx }) {
  const { wallet, state, refresh, pendingCount } = ctx;
  const { call } = useChainSend();
  const [reviewing, setReviewing] = useState(false);

  if (state.frozen) {
    return (
      <div className="rounded-2xl border border-danger/40 bg-danger/[0.07] p-4">
        <p className="flex items-center gap-2 text-sm font-semibold text-danger">
          <Snowflake aria-hidden className="size-4" />
          Agent is frozen
        </p>
        <p className="mt-1.5 text-xs leading-relaxed text-fg-muted">
          New payments are blocked. Requests that were waiting stay cancelled, even after you unfreeze. You can still withdraw.
        </p>
        <TxButton
          className="mt-3"
          label="Unfreeze agent"
          successText="Agent unfrozen."
          send={() => call({ address: wallet, abi: agentPayWalletAbi, functionName: 'unfreeze' })}
          onSuccess={refresh}
        />
      </div>
    );
  }

  if (!reviewing) {
    return (
      <div className="rounded-2xl border border-line-strong bg-ink-2 p-4">
        <p className="text-sm font-medium">Emergency freeze</p>
        <p className="mt-1 text-xs leading-relaxed text-fg-muted">Stop the agent right away. You review what changes before you sign.</p>
        <Button variant="danger" className="mt-3 w-full" onClick={() => setReviewing(true)}>
          <Snowflake aria-hidden className="size-4" />
          Freeze agent
        </Button>
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-danger/40 bg-danger/[0.07] p-4" role="group" aria-label="Review before freezing">
      <p className="text-sm font-semibold text-danger">Review before you sign</p>
      <ul className="mt-2 list-disc space-y-1 pl-5 text-xs leading-relaxed text-fg-muted">
        <li>The agent cannot send new payment requests.</li>
        <li>
          {pendingCount > 0
            ? `${pendingCount} ${pendingCount === 1 ? 'request' : 'requests'} waiting for approval will be cancelled for good.`
            : 'Any request still waiting is cancelled for good.'}
        </li>
        <li>You keep full access. You can still withdraw {fmtUsdc(state.balance)} USDC.</li>
        <li>Unfreezing later does not bring back cancelled requests.</li>
      </ul>
      <div className="mt-3 grid gap-2 sm:grid-cols-[auto_1fr]">
        <Button variant="secondary" onClick={() => setReviewing(false)}>
          Back
        </Button>
        <TxButton
          variant="danger"
          label="Freeze agent"
          successText="Agent frozen."
          send={() => call({ address: wallet, abi: agentPayWalletAbi, functionName: 'freeze' })}
          onSuccess={() => {
            setReviewing(false);
            refresh();
          }}
        />
      </div>
    </div>
  );
}

function LatestRequest({ ctx }: { ctx: WalletCtx }) {
  const { wallet, state, base } = ctx;
  const latest = useLatestRequest(wallet, state.requestCount);
  const r = latest.data;
  return (
    <Panel title="Latest request">
      {state.requestCount === 0n ? (
        <p className="text-sm text-fg-muted">No payment requests yet.</p>
      ) : latest.isLoading ? (
        <p className="text-sm text-fg-muted">Loading…</p>
      ) : latest.isError || !r ? (
        <p className="text-sm text-fg-muted">Could not load the latest request. Open History to see all requests.</p>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="num text-xl font-semibold">
              {fmtUsdc(r.amount)} <span className="text-sm font-normal text-fg-muted">USDC</span>
            </p>
            <p className="num mt-1 text-xs text-fg-muted">To {shortAddr(r.to)}</p>
          </div>
          <StatusBadge kind={statusInfo(r.status).kind}>{statusInfo(r.status).label}</StatusBadge>
        </div>
      )}
      <AppLink href={`${base}/history`} className="mt-4 inline-block text-sm text-mint underline-offset-4 hover:underline">
        Open history
      </AppLink>
    </Panel>
  );
}

function Metric({ label, value, unit, children }: { label: string; value: string; unit?: string; children?: ReactNode }) {
  return (
    <section className="card border-line-strong p-5 sm:p-6" aria-label={label}>
      <p className="text-sm text-fg-muted">{label}</p>
      <p className="num mt-2 text-3xl font-semibold leading-none sm:text-4xl">
        {value} {unit ? <span className="text-base font-normal text-fg-muted">{unit}</span> : null}
      </p>
      {children}
    </section>
  );
}

export function Overview({ ctx }: { ctx: WalletCtx }) {
  const { state, role, pendingCount, base } = ctx;
  const spent = state.spentToday;
  const ratio = state.dailyLimit > 0n ? Math.min(1, Number((spent * 10_000n) / state.dailyLimit) / 10_000) : 0;
  const auto = autoPayAvailable(state);

  return (
    <div className="space-y-5">
      {role === 'owner' && pendingCount > 0 ? (
        <div role="status" className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber/40 bg-amber/[0.08] px-5 py-4">
          <p className="flex items-center gap-2 text-sm font-medium text-amber">
            <Clock aria-hidden className="size-4 shrink-0" />
            {pendingCount} {pendingCount === 1 ? 'payment needs' : 'payments need'} your approval
          </p>
          <AppLink href={`${base}/approvals`} className={linkButtonClass('primary')}>
            Review {pendingCount === 1 ? 'payment' : 'payments'}
          </AppLink>
        </div>
      ) : null}

      {role === 'viewer' ? (
        <div className="rounded-2xl border border-line-strong bg-surface px-5 py-4 text-sm leading-relaxed text-fg-muted">
          <p className="font-medium text-fg">View only</p>
          <p className="mt-1">
            To manage this wallet, connect the owner <span className="num text-fg">{shortAddr(state.owner)}</span>. To send payments, connect the agent{' '}
            <span className="num text-fg">{shortAddr(state.agent)}</span>.
          </p>
        </div>
      ) : null}

      <div className="flex flex-col gap-4 rounded-[1.25rem] border border-line-strong bg-surface p-5 sm:flex-row sm:items-end sm:justify-between sm:p-7">
        <div>
          <p className="text-sm text-fg-muted">Wallet balance</p>
          <p className="num mt-2 text-5xl font-semibold leading-none sm:text-6xl">
            {fmtUsdc(state.balance)} <span className="text-xl font-normal text-fg-muted">USDC</span>
          </p>
        </div>
        {role === 'agent' ? (
          <AppLink href={`${base}/pay`} className={linkButtonClass('primary') + ' w-full sm:w-auto'}>
            <Send aria-hidden className="size-4" />
            Send payment
          </AppLink>
        ) : null}
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Metric label="Spent today" value={fmtUsdc(spent)} unit="USDC">
          <div
            role="progressbar"
            aria-label="Share of the daily limit spent"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(ratio * 100)}
            className="mt-4 h-2 overflow-hidden rounded-full bg-white/[0.08]"
          >
            <div className="h-full origin-left rounded-full bg-mint transition-transform duration-300 motion-reduce:transition-none" style={{ transform: `scaleX(${ratio})` }} />
          </div>
          <p className="mt-2 text-xs text-fg-muted">
            <span className="num">{fmtUsdc(spent)}</span> of <span className="num">{fmtUsdc(state.dailyLimit)}</span> USDC daily limit. Resets at 00:00 UTC.
          </p>
        </Metric>
        <Metric label="Auto-pay available now" value={fmtUsdc(auto.amount)} unit="USDC">
          <p className="mt-4 text-xs leading-relaxed text-fg-muted">{autoPayExplanation(auto.limitedBy)}</p>
          <p className="mt-1 text-xs text-fg-dim">
            Per payment <span className="num">{fmtUsdc(state.perTxLimit)}</span> · Daily <span className="num">{fmtUsdc(state.dailyLimit)}</span> USDC
          </p>
        </Metric>
      </div>

      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[1.15fr_0.85fr]">
        <div className="space-y-5">
          {role === 'owner' ? <OwnerActions ctx={ctx} /> : null}
          {role === 'agent' ? <LatestRequest ctx={ctx} /> : null}
        </div>

        <Panel title="Agent">
          <div className="flex items-center gap-3">
            <span className="grid size-11 shrink-0 place-items-center rounded-xl border border-line-strong bg-surface-2">
              {state.frozen ? <Snowflake aria-hidden className="size-5 text-danger" /> : <Bot aria-hidden className="size-5" />}
            </span>
            <div className="min-w-0">
              <p className={clsx('font-semibold', state.frozen && 'text-danger')}>{state.frozen ? 'Agent frozen' : 'Agent active'}</p>
              <p className="text-xs text-fg-muted">{state.frozen ? 'New payments are blocked.' : 'Pays approved recipients within limits.'}</p>
            </div>
          </div>
          <dl className="mt-5 space-y-3 text-sm">
            <div className="flex items-center justify-between gap-3">
              <dt className="text-fg-muted">Agent</dt>
              <dd className="num flex items-center">
                {shortAddr(state.agent)}
                <CopyButton value={state.agent} label="Copy agent address" />
              </dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt className="text-fg-muted">Owner</dt>
              <dd className="num flex items-center">
                {shortAddr(state.owner)}
                <CopyButton value={state.owner} label="Copy owner address" />
              </dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt className="text-fg-muted">Approved recipients</dt>
              <dd className="num">{state.recipients.length}</dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt className="text-fg-muted">Requests so far</dt>
              <dd className="num">{state.requestCount.toString()}</dd>
            </div>
          </dl>
          {role === 'owner' ? (
            <div className="mt-5">
              <FreezeControl ctx={ctx} />
            </div>
          ) : null}
        </Panel>
      </div>
    </div>
  );
}
