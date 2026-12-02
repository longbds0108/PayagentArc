import { useState } from 'react';
import { isAddress, parseEventLogs, type Address, type TransactionReceipt } from 'viem';
import { fmtUsdc, parseUsdc } from '@/app/chain';
import type { WalletCtx } from '@/app/ctx';
import { useChainSend } from '@/app/hooks';
import { blockReason, describeResult, predictOutcome, type Outcome } from '@/app/payment';
import { CopyButton, Field, Panel, TxButton } from '@/app/parts';
import { StatusBadge } from '@/components/ui';
import { agentPayWalletAbi } from '@/contracts/agentPayWallet';

interface Result {
  outcome: Outcome | null;
  id?: bigint;
  amount?: bigint;
}

export function Pay({ ctx }: { ctx: WalletCtx }) {
  const { wallet, state, role, refresh } = ctx;
  const { call } = useChainSend();
  const [to, setTo] = useState('');
  const [amount, setAmount] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Result | null>(null);

  const dest = to.trim();
  const parsed = parseUsdc(amount);
  const toError = dest && !isAddress(dest) ? 'Enter a valid address (0x…).' : null;
  const amountError = amount && (parsed === null || parsed === 0n) ? 'Enter an amount above 0, up to 6 decimals.' : null;
  const ready = isAddress(dest) && parsed !== null && parsed > 0n;
  const isAgent = role === 'agent';

  const payCtx = { isAgent, frozen: state.frozen, recipients: state.recipients, balance: state.balance, perTxLimit: state.perTxLimit, dailyLimit: state.dailyLimit, spentToday: state.spentToday };
  const blocked = ready ? blockReason(payCtx, dest, parsed) : isAgent && state.frozen ? blockReason(payCtx, '', 0n) : null;
  const preview = ready && !blocked ? predictOutcome(payCtx, parsed) : null;

  const onSuccess = (receipt: TransactionReceipt) => {
    // The result comes from the event this wallet emitted in the confirmed transaction, not from the form.
    const logs = parseEventLogs({ abi: agentPayWalletAbi, eventName: 'PaymentRequested', logs: receipt.logs });
    const log = logs.find((l) => l.address.toLowerCase() === wallet.toLowerCase());
    setResult(
      log
        ? { outcome: describeResult(Number(log.args.status), Number(log.args.reason)), id: log.args.id, amount: log.args.amount }
        : { outcome: null },
    );
    refresh();
  };

  return (
    <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[1.1fr_0.9fr]">
      <Panel title="Send a payment" description="The agent asks the wallet to pay. The contract checks the rules and decides.">
        {!isAgent ? (
          <p className="mb-5 rounded-xl border border-line bg-white/[0.03] px-4 py-3 text-sm text-fg-muted">
            Only the agent wallet can send payments. Connect{' '}
            <span className="num text-fg">
              {state.agent.slice(0, 6)}…{state.agent.slice(-4)}
            </span>{' '}
            to use this form.
          </p>
        ) : null}
        <div className="space-y-5">
          <Field label="Recipient address" placeholder="0x…" mono value={to} disabled={busy} onChange={(e) => setTo(e.target.value)} error={toError} />
          <Field
            label="Amount"
            inputMode="decimal"
            placeholder="0.00"
            suffix="USDC"
            value={amount}
            disabled={busy}
            onChange={(e) => setAmount(e.target.value)}
            error={amountError}
            hint={`Wallet balance: ${fmtUsdc(state.balance)} USDC`}
          />
        </div>

        {blocked ? (
          <p role="alert" className="mt-5 rounded-xl border border-amber/30 bg-amber/[0.07] px-4 py-3 text-sm text-amber">
            {blocked}
          </p>
        ) : null}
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
          successText="Transaction confirmed."
          disabled={!ready || !!blocked}
          send={() => {
            if (!isAddress(dest) || parsed === null) throw new Error('Invalid form');
            setResult(null);
            return call({ address: wallet, abi: agentPayWalletAbi, functionName: 'requestPayment', args: [dest as Address, parsed] });
          }}
          onSuccess={onSuccess}
          onBusyChange={setBusy}
        />

        {result ? (
          <div className="mt-4 rounded-2xl border border-line-strong bg-surface-2 p-4" role="status">
            <p className="text-xs uppercase tracking-[0.08em] text-fg-dim">Final result from the contract</p>
            {result.outcome ? (
              <>
                <div className="mt-2 flex flex-wrap items-center gap-3">
                  <StatusBadge kind={result.outcome.kind}>{result.outcome.title}</StatusBadge>
                  {result.id !== undefined && result.amount !== undefined ? (
                    <span className="num text-sm text-fg-muted">
                      Request #{result.id.toString()} · {fmtUsdc(result.amount)} USDC
                    </span>
                  ) : null}
                </div>
                <p className="mt-2 text-sm text-fg-muted">{result.outcome.detail}</p>
              </>
            ) : (
              <p className="mt-2 text-sm text-amber">The transaction confirmed, but this wallet recorded no request in it. Check the transaction on the explorer.</p>
            )}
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
          Sign with the agent wallet. Payments inside the limits settle in the same transaction. Larger ones wait for the owner. See the README for a ready-made script.
        </p>
      </Panel>
    </div>
  );
}
