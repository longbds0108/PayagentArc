import { useQuery } from '@tanstack/react-query';
import clsx from 'clsx';
import { Bot, Snowflake } from 'lucide-react';
import { useState } from 'react';
import { encodeFunctionData, erc20Abi, formatUnits } from 'viem';
import { useAccount, usePublicClient, useReadContract } from 'wagmi';
import { arc, FAUCET_URL, fmtUsdc, parseUsdc, shortAddr, USDC_ADDRESS, USDC_DECIMALS } from '@/app/chain';
import type { WalletCtx } from '@/app/ctx';
import { quoteTx, useChainSend } from '@/app/hooks';
import { canAfford, maxDeposit, nativeToUsdcCeil, withFeeMargin } from '@/app/money';
import { AppLink, CopyButton, Field, Panel, TxButton, linkButtonClass } from '@/app/parts';
import { agentPayWalletAbi } from '@/contracts/agentPayWallet';

type Action = 'deposit' | 'withdraw';

function Stat({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="rounded-2xl border border-line bg-ink-2 p-4">
      <dt className="text-xs uppercase tracking-[0.08em] text-fg-dim">{label}</dt>
      <dd className="num mt-1.5 text-xl font-semibold">{value}</dd>
      {sub ? <p className="mt-1 text-xs text-fg-muted">{sub}</p> : null}
    </div>
  );
}

function OwnerActions({ ctx }: { ctx: WalletCtx }) {
  const { wallet, state, refresh } = ctx;
  const { address } = useAccount();
  const client = usePublicClient({ chainId: arc.id });
  const { call } = useChainSend();
  const [action, setAction] = useState<Action>('deposit');
  const [amount, setAmount] = useState('');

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
    <Panel title="Manage funds">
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
            onClick={() => {
              setAction(t.id);
              setAmount('');
            }}
            className={clsx('min-h-10 rounded-full px-2 text-xs font-semibold transition-colors sm:text-sm', action === t.id ? 'bg-fg text-ink' : 'text-fg-muted hover:text-fg')}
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
        />
        {action === 'withdraw' && state.frozen ? <p className="mt-2 text-xs text-fg-dim">The agent is frozen. You can still withdraw.</p> : null}
      </div>
    </Panel>
  );
}

function FreezeControl({ ctx }: { ctx: WalletCtx }) {
  const { wallet, state, refresh } = ctx;
  const { call } = useChainSend();
  return (
    <div className={clsx('mt-5 rounded-2xl border p-4', state.frozen ? 'border-danger/40 bg-danger/[0.07]' : 'border-line bg-ink-2')}>
      <p className="text-sm font-medium">{state.frozen ? 'Agent is frozen' : 'Emergency freeze'}</p>
      <p className="mt-1 text-xs leading-relaxed text-fg-muted">
        {state.frozen
          ? 'New payments are blocked and earlier requests stay cancelled. You can still withdraw.'
          : 'Stops new payments and cancels every request waiting for approval. You can still withdraw.'}
      </p>
      <TxButton
        className="mt-3"
        variant={state.frozen ? 'primary' : 'danger'}
        label={state.frozen ? 'Unfreeze agent' : 'Freeze agent'}
        successText={state.frozen ? 'Agent unfrozen.' : 'Agent frozen.'}
        send={() => call({ address: wallet, abi: agentPayWalletAbi, functionName: state.frozen ? 'unfreeze' : 'freeze' })}
        onSuccess={refresh}
      />
    </div>
  );
}

export function Overview({ ctx }: { ctx: WalletCtx }) {
  const { state, role, pendingCount, base } = ctx;
  const spent = state.spentToday;
  const dailyLeft = state.dailyLimit > spent ? state.dailyLimit - spent : 0n;
  const autoLeft = dailyLeft < state.perTxLimit ? dailyLeft : state.perTxLimit;
  const ratio = state.dailyLimit > 0n ? Math.min(1, Number((spent * 10_000n) / state.dailyLimit) / 10_000) : 0;

  return (
    <div className="space-y-5">
      {role === 'owner' && pendingCount > 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber/30 bg-amber/[0.07] px-5 py-4">
          <p className="text-sm text-amber">
            {pendingCount} {pendingCount === 1 ? 'payment is' : 'payments are'} waiting for your approval.
          </p>
          <AppLink href={`${base}/approvals`} className={linkButtonClass('secondary')}>
            Review
          </AppLink>
        </div>
      ) : null}

      <div className="grid gap-5 lg:grid-cols-[1.15fr_0.85fr]">
        <section className="card relative overflow-hidden p-5 sm:p-7" aria-label="Budget">
          <div aria-hidden className="pointer-events-none absolute -right-20 -top-20 size-64 rounded-full bg-mint/10 blur-3xl" />
          <p className="text-sm text-fg-muted">USDC in wallet</p>
          <p className="num mt-2 text-5xl font-semibold leading-none sm:text-6xl">
            {fmtUsdc(state.balance)} <span className="text-xl font-normal text-fg-muted">USDC</span>
          </p>

          <div className="mt-8">
            <div className="flex items-baseline justify-between gap-3 text-sm">
              <span className="text-fg-muted">Spent today</span>
              <span className="num font-medium">
                {fmtUsdc(spent)} <span className="text-fg-dim">/ {fmtUsdc(state.dailyLimit)} USDC</span>
              </span>
            </div>
            <div
              role="progressbar"
              aria-label="Daily spending used"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(ratio * 100)}
              className="mt-3 h-2.5 overflow-hidden rounded-full bg-white/[0.07]"
            >
              <div className="h-full origin-left rounded-full bg-mint transition-transform duration-500 motion-reduce:transition-none" style={{ transform: `scaleX(${ratio})` }} />
            </div>
            <p className="mt-2 text-xs text-fg-dim">Resets every day at 00:00 UTC.</p>
          </div>

          <dl className="mt-6 grid gap-3 sm:grid-cols-3">
            <Stat label="Auto-pay left" value={`${fmtUsdc(autoLeft)}`} sub="USDC the agent can send now" />
            <Stat label="Per payment" value={fmtUsdc(state.perTxLimit)} sub="USDC auto-approval limit" />
            <Stat label="Daily limit" value={fmtUsdc(state.dailyLimit)} sub="USDC per day" />
          </dl>
        </section>

        <Panel title="Agent">
          <div className="flex items-center gap-3">
            <span className="grid size-11 place-items-center rounded-xl border border-line-strong bg-surface-2">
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
          {role === 'agent' ? (
            <AppLink href={`${base}/pay`} className={linkButtonClass('primary') + ' mt-5 w-full'}>
              Make a payment
            </AppLink>
          ) : null}
          {role === 'owner' ? <FreezeControl ctx={ctx} /> : null}
        </Panel>
      </div>

      {role === 'owner' ? <OwnerActions ctx={ctx} /> : null}
    </div>
  );
}
