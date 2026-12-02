import { ArrowLeft } from 'lucide-react';
import { useMemo, useState } from 'react';
import { isAddress, type Address } from 'viem';
import { encodeDeployData, erc20Abi, type Hex } from 'viem';
import { useAccount, useReadContract } from 'wagmi';
import { useChainSend } from '@/app/hooks';
import { arc, FAUCET_URL, fmtUsdc, parseUsdc, shortAddr, USDC_ADDRESS } from '@/app/chain';
import { AppLink, Field, Panel, TxButton } from '@/app/parts';
import { rememberWallet } from '@/app/storage';
import { agentPayWalletAbi, agentPayWalletBytecode } from '@/contracts/agentPayWallet';
import { navigate } from '@/lib/nav';

export function CreateWallet() {
  const { address: owner } = useAccount();
  const { send } = useChainSend();
  const [agent, setAgent] = useState('');
  const [perTx, setPerTx] = useState('5');
  const [daily, setDaily] = useState('10');
  const [seen, setSeen] = useState({ agent: false, perTx: false, daily: false });
  const [busy, setBusy] = useState(false);
  const mark = (k: 'agent' | 'perTx' | 'daily') => () => setSeen((v) => ({ ...v, [k]: true }));
  const [note, setNote] = useState<string | null>(null);

  // Deploying costs a network fee, paid in USDC on Arc (about 0.05 USDC). Show the one USDC balance, never two.
  const FEE_HINT = 50_000n;
  const balance = useReadContract({
    address: USDC_ADDRESS,
    abi: erc20Abi,
    functionName: 'balanceOf',
    args: owner ? [owner] : undefined,
    chainId: arc.id,
    query: { enabled: !!owner, refetchInterval: 10_000 },
  });
  const lowFunds = balance.data !== undefined && balance.data < FEE_HINT;

  const form = useMemo(() => {
    const errors: { agent?: string; perTx?: string; daily?: string } = {};
    const a = agent.trim();
    if (!isAddress(a)) errors.agent = 'Enter the agent\u2019s wallet address (0x…).';
    else if (/^0x0{40}$/i.test(a)) errors.agent = 'The zero address cannot be an agent.';
    else if (owner && a.toLowerCase() === owner.toLowerCase()) errors.agent = 'Use a different address from your own wallet.';
    const p = parseUsdc(perTx);
    const d = parseUsdc(daily);
    if (p === null || p === 0n) errors.perTx = 'Enter an amount above 0, up to 6 decimals.';
    if (d === null || d === 0n) errors.daily = 'Enter an amount above 0, up to 6 decimals.';
    if (p !== null && d !== null && p > d) errors.daily = 'The daily limit must be at least the per-payment limit.';
    return { errors, a, p, d, ok: Object.keys(errors).length === 0 };
  }, [agent, perTx, daily, owner]);

  // Errors appear as soon as a field is left, or at once for a full-length address and for the daily-vs-payment rule.
  const show = (k: 'agent' | 'perTx' | 'daily') => {
    const visible = k === 'agent' ? seen.agent || agent.trim().length >= 42 : k === 'daily' ? seen.daily || seen.perTx : seen.perTx;
    return visible ? form.errors[k] : null;
  };

  return (
    <div className="space-y-8">
      <div>
        <AppLink href="/app" className="inline-flex items-center gap-1.5 text-sm text-fg-muted hover:text-fg">
          <ArrowLeft aria-hidden className="size-4" />
          Back
        </AppLink>
        <h1 className="mt-5 text-4xl font-semibold leading-[1.05] sm:text-5xl">Create a wallet</h1>
        <p className="mt-4 max-w-[56ch] text-base leading-relaxed text-fg-muted">
          One wallet holds one USDC budget for one agent. You will fund it and add approved recipients next.
        </p>
      </div>

      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[1.1fr_0.9fr]">
        <Panel title="Agent and limits" description="You can change limits and recipients later.">
          <div className="space-y-5">
            <Field
              label="Agent address"
              placeholder="0x…"
              mono
              value={agent}
              onChange={(e) => setAgent(e.target.value)}
              onBlur={mark('agent')}
              disabled={busy}
              error={show('agent')}
              hint="The wallet your agent signs payment requests with."
            />
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
              <Field
                label="Per-payment limit"
                inputMode="decimal"
                suffix="USDC"
                value={perTx}
                onChange={(e) => setPerTx(e.target.value)}
                onBlur={mark('perTx')}
                disabled={busy}
                error={show('perTx')}
                hint="Payments above this wait for you."
              />
              <Field
                label="Daily limit"
                inputMode="decimal"
                suffix="USDC"
                value={daily}
                onChange={(e) => setDaily(e.target.value)}
                onBlur={mark('daily')}
                disabled={busy}
                error={show('daily')}
                hint="Resets every day at 00:00 UTC."
              />
            </div>
          </div>
        </Panel>

        <Panel title="Review">
          <dl className="space-y-3.5 text-sm">
            {[
              ['Network', arc.name],
              ['Owner (you)', owner ? shortAddr(owner) : 'Connect your wallet'],
              ['Agent', isAddress(agent.trim()) ? shortAddr(agent.trim()) : '—'],
              ['Per payment', form.p ? `${fmtUsdc(form.p)} USDC` : '—'],
              ['Per day', form.d ? `${fmtUsdc(form.d)} USDC` : '—'],
              ['Token', 'USDC'],
            ].map(([k, v]) => (
              <div key={k} className="flex items-baseline justify-between gap-4">
                <dt className="text-fg-muted">{k}</dt>
                <dd className="num text-right font-medium">{v}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-5 border-t border-line pt-4 text-xs leading-relaxed text-fg-dim">
            You sign one transaction to deploy. The network fee is paid in USDC. Payments above your limits always wait for your approval.
          </p>
          {owner ? (
            <p className="mt-4 text-xs text-fg-muted">
              Your balance: <span className="num text-fg">{balance.data !== undefined ? fmtUsdc(balance.data) : '…'} USDC</span>
            </p>
          ) : null}
          {lowFunds ? (
            <p role="alert" className="mt-3 rounded-xl border border-amber/30 bg-amber/[0.07] px-3.5 py-2.5 text-xs leading-relaxed text-amber">
              You need about 0.05 USDC to pay the network fee. Get test USDC from the{' '}
              <a href={FAUCET_URL} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">
                Circle faucet
              </a>
              , then try again.
            </p>
          ) : null}
          {!form.ok ? <p className="mt-4 text-xs text-fg-muted">Fix the highlighted fields to continue.</p> : null}
          <TxButton
            className="mt-3"
            label="Deploy wallet"
            successText="Wallet deployed."
            disabled={!form.ok}
            onBusyChange={setBusy}
            send={async () => {
              setSeen({ agent: true, perTx: true, daily: true });
              if (!form.ok || !owner || form.p === null || form.d === null) throw new Error('Check the form');
              const data = encodeDeployData({
                abi: agentPayWalletAbi,
                bytecode: agentPayWalletBytecode as Hex,
                args: [owner, form.a as Address, USDC_ADDRESS, form.p, form.d],
              });
              return send(undefined, data);
            }}
            onSuccess={(receipt) => {
              setNote(null);
              const created = receipt.contractAddress;
              if (created) {
                rememberWallet(created);
                sessionStorage.setItem('agentpay:new', created);
                navigate(`/app/w/${created}`);
              } else {
                setNote('The transaction confirmed but returned no wallet address. Check it on the explorer.');
              }
            }}
          />
          {note ? (
            <p role="alert" className="mt-3 text-xs text-amber">
              {note}
            </p>
          ) : null}
        </Panel>
      </div>
    </div>
  );
}
