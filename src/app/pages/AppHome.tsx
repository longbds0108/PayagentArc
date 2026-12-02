import { ArrowRight, FolderOpen, Plus, X } from 'lucide-react';
import { useState } from 'react';
import { isAddress } from 'viem';
import { useAccount } from 'wagmi';
import { arc, FAUCET_URL, shortAddr } from '@/app/chain';
import { AppLink, Field, Panel, linkButtonClass } from '@/app/parts';
import { forgetWallet, loadWallets } from '@/app/storage';
import { PagesGuide } from '@/app/pages/PagesGuide';
import { Button } from '@/components/ui';
import { navigate } from '@/lib/nav';

export function AppHome() {
  const { isConnected, address, chainId } = useAccount();
  const [input, setInput] = useState('');
  const [touched, setTouched] = useState(false);
  const [wallets, setWallets] = useState(loadWallets);

  const valid = isAddress(input.trim());
  const error = touched && input.trim() && !valid ? 'Enter a valid contract address (0x…).' : null;

  const open = () => {
    setTouched(true);
    if (valid) navigate(`/app/w/${input.trim()}`);
  };

  return (
    <div className="space-y-8">
      <div>
        <p className="eyebrow">Agent Pay</p>
        <h1 className="mt-3 text-4xl font-semibold leading-[1.05] sm:text-5xl">Your agent wallets</h1>
        <p className="mt-4 max-w-[56ch] text-base leading-relaxed text-fg-muted">
          Create a spending wallet for your AI agent, or open one you already deployed. You set the limits. The contract enforces them.
        </p>
      </div>

      <dl className="grid gap-3 sm:grid-cols-2">
        <div className="card flex items-center justify-between gap-3 px-5 py-4">
          <dt className="text-sm text-fg-muted">Network</dt>
          <dd className="flex items-center gap-2 text-sm font-medium">
            <span aria-hidden className="size-1.5 rounded-full bg-mint" />
            {arc.name}
          </dd>
        </div>
        <div className="card flex items-center justify-between gap-3 px-5 py-4">
          <dt className="text-sm text-fg-muted">Wallet</dt>
          <dd className="text-sm font-medium">
            {isConnected && address ? (
              <span className="num">
                {shortAddr(address)}
                {chainId !== arc.id ? <span className="ml-2 text-amber">wrong network</span> : null}
              </span>
            ) : (
              <span className="text-fg-muted">Not connected</span>
            )}
          </dd>
        </div>
      </dl>

      <div className="grid gap-4 md:grid-cols-2">
        <Panel>
          <span className="grid size-11 place-items-center rounded-xl border border-line-strong bg-surface-2">
            <Plus aria-hidden className="size-5 text-mint" />
          </span>
          <h2 className="mt-5 text-xl font-semibold tracking-normal">Create a wallet</h2>
          <p className="mt-2 text-sm leading-relaxed text-fg-muted">
            Name your agent, set a per-payment and a daily limit, then sign once to deploy.
          </p>
          <AppLink href="/app/create" className={linkButtonClass('primary') + ' mt-6 w-full'}>
            Create wallet
            <ArrowRight aria-hidden className="size-4" />
          </AppLink>
        </Panel>

        <Panel>
          <span className="grid size-11 place-items-center rounded-xl border border-line-strong bg-surface-2">
            <FolderOpen aria-hidden className="size-5 text-fg" />
          </span>
          <h2 className="mt-5 text-xl font-semibold tracking-normal">Open by contract address</h2>
          <form
            className="mt-3"
            onSubmit={(e) => {
              e.preventDefault();
              open();
            }}
          >
            <Field
              label="Wallet contract address"
              placeholder="0x…"
              mono
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onBlur={() => setTouched(true)}
              error={error}
            />
            <Button type="submit" variant="secondary" className="mt-4 w-full" disabled={!valid}>
              Open wallet
            </Button>
          </form>
        </Panel>
      </div>

      {wallets.length > 0 ? (
        <Panel title="Recent wallets">
          <ul className="divide-y divide-line">
            {wallets.map((w) => (
              <li key={w} className="flex items-center justify-between gap-3 py-2.5">
                <AppLink href={`/app/w/${w}`} className="num flex min-h-11 min-w-0 flex-1 items-center truncate text-sm hover:text-mint">
                  {w}
                </AppLink>
                <button
                  type="button"
                  aria-label={`Remove ${shortAddr(w)} from the list`}
                  className="grid size-9 place-items-center rounded-lg text-fg-dim hover:bg-white/[0.07] hover:text-fg"
                  onClick={() => {
                    forgetWallet(w);
                    setWallets(loadWallets());
                  }}
                >
                  <X aria-hidden className="size-4" />
                </button>
              </li>
            ))}
          </ul>
        </Panel>
      ) : null}

      <PagesGuide wallet={wallets[0]} />

      <p className="text-sm text-fg-muted">
        Need test USDC for gas and funding?{' '}
        <a href={FAUCET_URL} target="_blank" rel="noopener noreferrer" className="text-mint underline-offset-4 hover:underline">
          Open the Circle faucet
        </a>
        .
      </p>
    </div>
  );
}
