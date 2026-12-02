import clsx from 'clsx';
import { Bot, Snowflake } from 'lucide-react';
import { useState } from 'react';
import { erc20Abi } from 'viem';
import { useAccount, useReadContract } from 'wagmi';
import { useChainSend } from '@/app/hooks';
import { arc, fmtUsdc, parseUsdc, shortAddr, USDC_ADDRESS } from '@/app/chain';
import type { WalletCtx } from '@/app/ctx';
import { AppLink, CopyButton, Field, Panel, TxButton, linkButtonClass } from '@/app/parts';
import { agentPayWalletAbi } from '@/contracts/agentPayWallet';

type Action = 'deposit' | 'withdraw' | 'freeze';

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
  const { call: writeContractAsync } = useChainSend();
  const [action, setAction] = useState<Action>('deposit');
  const [amount, setAmount] = useState('');

  const mine = useReadContract({
    address: USDC_ADDRESS,
    abi: erc20Abi,
    functionName: 'balanceOf',
    args: address ? [address] : undefined,
    chainId: arc.id,
    query: { enabled: !!address },
  });

  const parsed = parseUsdc(amount);
  const ownerBalance = mine.data;
  const max = action === 'deposit' ? ownerBalance : state.balance;
  const tooMuch = parsed !== null && max !== undefined && parsed > max;
  const error = amount && parsed === null ? 'Enter an amount, up to 6 decimals.' : tooMuch ? 'That is more than the available balance.' : null;
  const ready = parsed !== null && parsed > 0n && !tooMuch;

  const tabs: { id: Action; label: string }[] = [
    { id: 'deposit', label: 'Deposit USDC' },
    { id: 'withdraw', label: 'Withdraw USDC' },
    { id: 'freeze', label: state.frozen ? 'Unfreeze' : 'Freeze agent' },
  ];

  const done = () => {
    setAmount('');
    refresh();
    void mine.refetch();
  };

  return (
    <Panel title="Manage funds">
      <div role="tablist" aria-label="Wallet actions" className="grid grid-cols-3 gap-1.5 rounded-full border border-line bg-ink-2 p-1.5">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={action === t.id}
            onClick={() => setAction(t.id)}
            className={clsx(
              'min-h-10 rounded-full px-2 text-xs font-semibold transition-colors sm:text-sm',
              action === t.id ? (t.id === 'freeze' ? 'bg-danger text-ink' : 'bg-fg text-ink') : 'text-fg-muted hover:text-fg',
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="mt-5">
        {action === 'freeze' ? (
          <div>
            <p className="max-w-[56ch] text-sm leading-relaxed text-fg-muted">
              {state.frozen
                ? 'The agent is frozen. Unfreezing lets it send new payment requests. Requests cancelled by the freeze stay cancelled.'
                : 'Freezing stops the agent from sending new payments and cancels every request waiting for approval. You can still withdraw your USDC.'}
            </p>
            <TxButton
              className="mt-5 max-w-sm"
              variant={state.frozen ? 'primary' : 'danger'}
              label={state.frozen ? 'Unfreeze agent' : 'Freeze agent'}
              successText={state.frozen ? 'Agent unfrozen.' : 'Agent frozen.'}
              send={() =>
                writeContractAsync({
                  address: wallet,
                  abi: agentPayWalletAbi,
                  functionName: state.frozen ? 'unfreeze' : 'freeze',
                  chainId: arc.id,
                })
              }
              onSuccess={done}
            />
          </div>
        ) : (
          <div className="max-w-sm">
            <Field
              label="Amount"
              inputMode="decimal"
              placeholder="0.00"
              suffix="USDC"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              error={error}
              hint={
                action === 'deposit'
                  ? `Your balance: ${ownerBalance !== undefined ? fmtUsdc(ownerBalance) : '…'} USDC`
                  : `Available in wallet: ${fmtUsdc(state.balance)} USDC`
              }
            />
            {max !== undefined && max > 0n ? (
              <button
                type="button"
                className="mt-2 text-xs font-medium text-mint hover:underline"
                onClick={() => setAmount(fmtUsdc(max).replace(/,/g, ''))}
              >
                Use max
              </button>
            ) : null}
            <TxButton
              className="mt-4"
              label={action === 'deposit' ? 'Deposit' : 'Withdraw'}
              successText={action === 'deposit' ? 'Deposit confirmed.' : 'Withdrawal confirmed.'}
              disabled={!ready}
              send={() => {
                if (parsed === null) throw new Error('Invalid amount');
                return action === 'deposit'
                  ? writeContractAsync({ address: USDC_ADDRESS, abi: erc20Abi, functionName: 'transfer', args: [wallet, parsed], chainId: arc.id })
                  : writeContractAsync({ address: wallet, abi: agentPayWalletAbi, functionName: 'withdraw', args: [parsed], chainId: arc.id });
              }}
              onSuccess={done}
            />
          </div>
        )}
      </div>
    </Panel>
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
              <div
                className="h-full origin-left rounded-full bg-mint transition-transform duration-500 motion-reduce:transition-none"
                style={{ transform: `scaleX(${ratio})` }}
              />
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
              <p className="text-xs text-fg-muted">
                {state.frozen ? 'New payments are blocked.' : 'Pays approved recipients within limits.'}
              </p>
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
        </Panel>
      </div>

      {role === 'owner' ? <OwnerActions ctx={ctx} /> : null}
    </div>
  );
}
