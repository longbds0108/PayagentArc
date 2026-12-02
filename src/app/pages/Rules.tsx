import { useState } from 'react';
import { formatUnits, isAddress, type Address } from 'viem';
import { useChainSend } from '@/app/hooks';
import { arc, fmtUsdc, parseUsdc, shortAddr, USDC_DECIMALS } from '@/app/chain';
import type { WalletCtx } from '@/app/ctx';
import { CopyButton, EmptyState, Field, Panel, TxButton } from '@/app/parts';
import { agentPayWalletAbi } from '@/contracts/agentPayWallet';

export function Rules({ ctx }: { ctx: WalletCtx }) {
  const { wallet, state, role, refresh } = ctx;
  const owner = role === 'owner';
  const { call: writeContractAsync } = useChainSend();

  const [perTx, setPerTx] = useState(() => formatUnits(state.perTxLimit, USDC_DECIMALS));
  const [daily, setDaily] = useState(() => formatUnits(state.dailyLimit, USDC_DECIMALS));
  const [recipient, setRecipient] = useState('');
  const [nextAgent, setNextAgent] = useState('');

  const p = parseUsdc(perTx);
  const d = parseUsdc(daily);
  const limitsError =
    p === null || d === null ? 'Enter amounts with up to 6 decimals.' : p > d ? 'The daily limit must be at least the per-payment limit.' : null;
  const limitsChanged = p !== null && d !== null && (p !== state.perTxLimit || d !== state.dailyLimit);

  const newRecipient = recipient.trim();
  const recipientError =
    newRecipient && !isAddress(newRecipient)
      ? 'Enter a valid address (0x…).'
      : isAddress(newRecipient) && state.recipients.some((r) => r.toLowerCase() === newRecipient.toLowerCase())
        ? 'This address is already approved.'
        : null;

  const agentValue = nextAgent.trim();
  const agentError =
    agentValue && !isAddress(agentValue)
      ? 'Enter a valid address (0x…).'
      : isAddress(agentValue) && agentValue.toLowerCase() === state.agent.toLowerCase()
        ? 'This is already the active agent.'
        : isAddress(agentValue) && agentValue.toLowerCase() === state.owner.toLowerCase()
          ? 'Use a different address from the owner.'
          : null;

  return (
    <div className="space-y-5">
      {!owner ? (
        <p className="rounded-2xl border border-line bg-white/[0.03] px-5 py-4 text-sm text-fg-muted">
          Only the owner can change these rules. You are viewing them read-only.
        </p>
      ) : null}

      <Panel title="Spending limits" description="Payments inside both limits go through on their own. Anything above waits for your approval.">
        {owner ? (
          <div className="grid grid-cols-1 items-start gap-5 sm:grid-cols-[1fr_1fr_auto]">
            <Field label="Per payment" suffix="USDC" inputMode="decimal" value={perTx} onChange={(e) => setPerTx(e.target.value)} />
            <Field label="Per day" suffix="USDC" inputMode="decimal" value={daily} onChange={(e) => setDaily(e.target.value)} error={limitsError} />
            <TxButton
              className="sm:mt-8 sm:w-40"
              label="Save limits"
              successText="Limits updated."
              disabled={!limitsChanged || !!limitsError}
              send={() => {
                if (p === null || d === null) throw new Error('Invalid limits');
                return writeContractAsync({ address: wallet, abi: agentPayWalletAbi, functionName: 'setLimits', args: [p, d], chainId: arc.id });
              }}
              onSuccess={refresh}
            />
          </div>
        ) : (
          <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <dt className="text-sm text-fg-muted">Per payment</dt>
              <dd className="num mt-1 text-xl font-semibold">{fmtUsdc(state.perTxLimit)} USDC</dd>
            </div>
            <div>
              <dt className="text-sm text-fg-muted">Per day</dt>
              <dd className="num mt-1 text-xl font-semibold">{fmtUsdc(state.dailyLimit)} USDC</dd>
            </div>
          </dl>
        )}
      </Panel>

      <Panel title="Approved recipients" description="The agent can only pay these addresses. A request to anyone else is declined.">
        {state.recipients.length === 0 ? (
          <EmptyState title="No recipients yet" body="Add the first address your agent is allowed to pay." />
        ) : (
          <ul className="divide-y divide-line rounded-2xl border border-line">
            {state.recipients.map((r: Address) => (
              <li key={r} className="flex flex-wrap items-start justify-between gap-3 px-4 py-3">
                <div className="flex min-w-0 items-center">
                  <span className="num truncate text-sm">{shortAddr(r)}</span>
                  <CopyButton value={r} label="Copy recipient address" />
                </div>
                {owner ? (
                  <TxButton
                    className="w-28"
                    variant="secondary"
                    label="Remove"
                    successText="Removed."
                    send={() => writeContractAsync({ address: wallet, abi: agentPayWalletAbi, functionName: 'setRecipient', args: [r, false], chainId: arc.id })}
                    onSuccess={refresh}
                  />
                ) : null}
              </li>
            ))}
          </ul>
        )}
        {owner ? (
          <div className="mt-5 grid items-start gap-4 sm:grid-cols-[1fr_auto]">
            <Field label="Add recipient" placeholder="0x…" mono value={recipient} onChange={(e) => setRecipient(e.target.value)} error={recipientError} />
            <TxButton
              className="sm:mt-8 sm:w-40"
              label="Add recipient"
              successText="Recipient added."
              disabled={!isAddress(newRecipient) || !!recipientError}
              send={() => writeContractAsync({ address: wallet, abi: agentPayWalletAbi, functionName: 'setRecipient', args: [newRecipient as Address, true], chainId: arc.id })}
              onSuccess={() => {
                setRecipient('');
                refresh();
              }}
            />
          </div>
        ) : null}
      </Panel>

      <Panel
        title="Agent address"
        description="Replacing the agent keeps your balance and history. Requests waiting for approval are cancelled, and only new requests are processed."
      >
        <div className="flex items-center gap-1 text-sm">
          <span className="text-fg-muted">Active agent</span>
          <span className="num ml-2">{shortAddr(state.agent)}</span>
          <CopyButton value={state.agent} label="Copy agent address" />
        </div>
        {owner ? (
          <div className="mt-4 grid items-start gap-4 sm:grid-cols-[1fr_auto]">
            <Field label="New agent address" placeholder="0x…" mono value={nextAgent} onChange={(e) => setNextAgent(e.target.value)} error={agentError} />
            <TxButton
              className="sm:mt-8 sm:w-40"
              variant="secondary"
              label="Replace agent"
              successText="Agent replaced."
              disabled={!isAddress(agentValue) || !!agentError}
              send={() => writeContractAsync({ address: wallet, abi: agentPayWalletAbi, functionName: 'setAgent', args: [agentValue as Address], chainId: arc.id })}
              onSuccess={() => {
                setNextAgent('');
                refresh();
              }}
            />
          </div>
        ) : null}
      </Panel>
    </div>
  );
}
