import { useState } from 'react';
import { isAddress, parseEventLogs, type Address, type TransactionReceipt } from 'viem';
import { useChainSend } from '@/app/hooks';
import { arc, fmtUsdc, parseUsdc, reasonText, Reason, statusInfo } from '@/app/chain';
import type { WalletCtx } from '@/app/ctx';
import { CopyButton, Field, Panel, TxButton } from '@/app/parts';
import { StatusBadge, type BadgeKind } from '@/components/ui';
import { agentPayWalletAbi } from '@/contracts/agentPayWallet';

interface Prediction {
  kind: BadgeKind;
  title: string;
  detail: string;
}

/** Mirrors the contract's rules so the agent sees the likely result. The contract decides the real one. */
function predict(ctx: WalletCtx, to: Address, amount: bigint): Prediction {
  const { state } = ctx;
  if (state.frozen) return { kind: 'frozen', title: 'Blocked', detail: 'The agent is frozen. The contract will refuse new requests.' };
  if (!state.recipients.some((r) => r.toLowerCase() === to.toLowerCase())) {
    return { kind: 'rejected', title: 'Declined', detail: reasonText(Reason.RecipientNotAllowed) + '. No request is created.' };
  }
  if (state.balance < amount) return { kind: 'rejected', title: 'Declined', detail: reasonText(Reason.InsufficientBalance) + '.' };
  if (amount > state.perTxLimit) {
    return { kind: 'pending', title: 'Needs approval', detail: `Over the ${fmtUsdc(state.perTxLimit)} USDC per-payment limit.` };
  }
  if (state.spentToday + amount > state.dailyLimit) {
    return { kind: 'pending', title: 'Needs approval', detail: `This would pass the ${fmtUsdc(state.dailyLimit)} USDC daily limit.` };
  }
  return { kind: 'paid', title: 'Paid right away', detail: 'Within both limits, so no approval is needed.' };
}

export function Pay({ ctx }: { ctx: WalletCtx }) {
  const { wallet, state, role, refresh } = ctx;
  const { call: writeContractAsync } = useChainSend();
  const [to, setTo] = useState('');
  const [amount, setAmount] = useState('');
  const [result, setResult] = useState<{ id: bigint; status: number; reason: number; amount: bigint } | null>(null);

  const dest = to.trim();
  const parsed = parseUsdc(amount);
  const toError = dest && !isAddress(dest) ? 'Enter a valid address (0x…).' : null;
  const amountError = amount && (parsed === null || parsed === 0n) ? 'Enter an amount above 0, up to 6 decimals.' : null;
  const ready = isAddress(dest) && parsed !== null && parsed > 0n;
  const isAgent = role === 'agent';
  const preview = ready ? predict(ctx, dest as Address, parsed) : null;

  const onSuccess = (receipt: TransactionReceipt) => {
    const logs = parseEventLogs({ abi: agentPayWalletAbi, eventName: 'PaymentRequested', logs: receipt.logs });
    const log = logs.find((l) => l.address.toLowerCase() === wallet.toLowerCase());
    if (log) {
      setResult({ id: log.args.id, status: Number(log.args.status), reason: Number(log.args.reason), amount: log.args.amount });
    }
    refresh();
  };

  const final = result ? statusInfo(result.status) : null;

  return (
    <div className="grid items-start gap-5 lg:grid-cols-[1.1fr_0.9fr]">
      <Panel title="Send a payment" description="The agent asks the wallet to pay. The contract checks your rules and decides.">
        {!isAgent ? (
          <p className="mb-5 rounded-xl border border-line bg-white/[0.03] px-4 py-3 text-sm text-fg-muted">
            Only the agent wallet can send payments. Connect{' '}
            <span className="num text-fg">{state.agent.slice(0, 6)}…{state.agent.slice(-4)}</span> to use this form.
          </p>
        ) : null}
        <div className="space-y-5">
          <Field label="Recipient address" placeholder="0x…" mono value={to} onChange={(e) => setTo(e.target.value)} error={toError} />
          <Field
            label="Amount"
            inputMode="decimal"
            placeholder="0.00"
            suffix="USDC"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            error={amountError}
            hint={`Wallet balance: ${fmtUsdc(state.balance)} USDC`}
          />
        </div>

        {preview ? (
          <div className="mt-5 rounded-2xl border border-line bg-ink-2 p-4" aria-live="polite">
            <p className="text-xs uppercase tracking-[0.08em] text-fg-dim">Expected result</p>
            <div className="mt-2 flex flex-wrap items-center gap-3">
              <StatusBadge kind={preview.kind}>{preview.title}</StatusBadge>
              <p className="text-sm text-fg-muted">{preview.detail}</p>
            </div>
          </div>
        ) : null}

        <TxButton
          className="mt-5"
          label="Send payment request"
          successText="Request confirmed."
          disabled={!isAgent || !ready || state.frozen}
          send={() => {
            if (!isAddress(dest) || parsed === null) throw new Error('Invalid form');
            setResult(null);
            return writeContractAsync({ address: wallet, abi: agentPayWalletAbi, functionName: 'requestPayment', args: [dest, parsed], chainId: arc.id });
          }}
          onSuccess={onSuccess}
        />

        {result && final ? (
          <div className="mt-4 rounded-2xl border border-line-strong bg-surface-2 p-4" role="status">
            <p className="text-xs uppercase tracking-[0.08em] text-fg-dim">Final result from the contract</p>
            <div className="mt-2 flex flex-wrap items-center gap-3">
              <StatusBadge kind={final.kind === 'neutral' ? 'neutral' : final.kind}>{final.label}</StatusBadge>
              <span className="num text-sm text-fg-muted">
                Request #{result.id.toString()} · {fmtUsdc(result.amount)} USDC
              </span>
            </div>
            {result.reason !== Reason.None ? <p className="mt-2 text-sm text-fg-muted">{reasonText(result.reason)}.</p> : null}
          </div>
        ) : null}
      </Panel>

      <Panel title="For your agent" description="Your agent can skip this page and call the wallet contract from its own app.">
        <p className="text-sm text-fg-muted">Wallet contract</p>
        <p className="mt-1 flex items-center">
          <span className="num truncate text-sm">{wallet}</span>
          <CopyButton value={wallet} label="Copy wallet address" />
        </p>
        <pre className="num mt-4 overflow-x-auto rounded-xl border border-line bg-ink-2 p-4 text-xs leading-relaxed text-fg-muted">
          {`requestPayment(\n  to,      // approved recipient\n  amount   // USDC, 6 decimals\n)`}
        </pre>
        <p className="mt-3 text-xs leading-relaxed text-fg-dim">
          Sign with the agent wallet. Payments inside your limits settle in the same transaction. Larger ones wait for the owner.
        </p>
      </Panel>
    </div>
  );
}
