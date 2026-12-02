import { ArrowRight, ChevronDown, ExternalLink, Plus, X } from 'lucide-react';
import { useState } from 'react';
import { isAddress, type Address } from 'viem';
import { useAccount } from 'wagmi';
import { addressUrl, FAUCET_URL, fmtUsdc, shortAddr } from '@/app/chain';
import { useWalletSummary } from '@/app/hooks';
import { PagesGuide } from '@/app/pages/PagesGuide';
import { AppLink, CopyButton, Field, linkButtonClass } from '@/app/parts';
import { forgetWallet, loadWallets } from '@/app/storage';
import { Button, StatusBadge } from '@/components/ui';
import { navigate } from '@/lib/nav';

/** One saved wallet. Role, agent state and balance appear only once they were read successfully. */
function RecentWallet({ wallet, onForget }: { wallet: Address; onForget: () => void }) {
  const { address } = useAccount();
  const info = useWalletSummary(wallet);
  const me = address?.toLowerCase();
  const role = info && me ? (info.owner.toLowerCase() === me ? 'Owner' : info.agent.toLowerCase() === me ? 'Agent' : null) : null;

  return (
    <li className="card flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
      <div className="min-w-0">
        <p className="flex items-center gap-1 text-sm">
          <span className="num font-medium" title={wallet}>
            {shortAddr(wallet)}
          </span>
          <CopyButton value={wallet} label="Copy wallet address" />
          <a
            href={addressUrl(wallet)}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`View ${shortAddr(wallet)} on the explorer`}
            className="inline-grid size-9 place-items-center rounded-lg text-fg-muted hover:bg-white/[0.07] hover:text-fg"
          >
            <ExternalLink aria-hidden className="size-4" />
          </a>
        </p>
        {info ? (
          <div className="mt-1.5 flex flex-wrap items-center gap-2">
            {role ? <StatusBadge kind="neutral">You are the {role.toLowerCase()}</StatusBadge> : null}
            {info.frozen ? <StatusBadge kind="frozen">Agent frozen</StatusBadge> : <StatusBadge kind="paid">Agent active</StatusBadge>}
            <span className="num text-xs text-fg-muted">{fmtUsdc(info.balance)} USDC</span>
          </div>
        ) : null}
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <AppLink href={`/app/w/${wallet}`} className={linkButtonClass('primary') + ' flex-1 sm:flex-none'}>
          Open wallet
          <ArrowRight aria-hidden className="size-4" />
        </AppLink>
        <button
          type="button"
          aria-label={`Remove ${shortAddr(wallet)} from recent wallets`}
          className="grid size-11 place-items-center rounded-xl text-fg-dim hover:bg-white/[0.07] hover:text-fg"
          onClick={onForget}
        >
          <X aria-hidden className="size-4" />
        </button>
      </div>
    </li>
  );
}

function OpenByAddress() {
  const [input, setInput] = useState('');
  const [touched, setTouched] = useState(false);
  const value = input.trim();
  const valid = isAddress(value);
  // Wrong characters or a full-length bad address are flagged as you type. A short, still-valid prefix waits until you leave the field.
  const stillTyping = /^0x[0-9a-fA-F]{0,39}$/.test(value);
  const error = value && !valid && (touched || !stillTyping) ? 'Enter a valid contract address (0x followed by 40 characters).' : null;

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        setTouched(true);
        if (valid) navigate(`/app/w/${value}`);
      }}
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
        <Field
          className="min-w-0 flex-1"
          label="Open by contract address"
          placeholder="0x…"
          mono
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onBlur={() => setTouched(true)}
          error={error}
        />
        <Button type="submit" variant="secondary" className="w-full sm:mt-[1.875rem] sm:w-auto sm:min-w-36" disabled={!valid}>
          Open wallet
        </Button>
      </div>
    </form>
  );
}

export function AppHome() {
  const [wallets, setWallets] = useState(loadWallets);
  const [guideOpen, setGuideOpen] = useState(false);
  const hasWallets = wallets.length > 0;

  const start = (
    <section className="card p-5 sm:p-7" aria-label="Start">
      <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="max-w-[46ch]">
          <h2 className="text-xl font-semibold tracking-normal">{hasWallets ? 'Add another wallet' : 'Create your first wallet'}</h2>
          <p className="mt-1.5 text-sm leading-relaxed text-fg-muted">Choose your agent, set a per-payment and a daily limit, then sign once to deploy.</p>
        </div>
        <AppLink href="/app/create" className={linkButtonClass(hasWallets ? 'secondary' : 'primary') + ' w-full shrink-0 sm:w-auto'}>
          <Plus aria-hidden className="size-4" />
          Create wallet
        </AppLink>
      </div>
      <div className="mt-6 border-t border-line pt-6">
        <OpenByAddress />
      </div>
    </section>
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-4xl font-semibold leading-[1.05] sm:text-5xl">Your agent wallets</h1>
        <p className="mt-3 max-w-[56ch] text-base leading-relaxed text-fg-muted">You set the limits. The contract enforces them.</p>
      </div>

      {hasWallets ? (
        <section aria-label="Recent wallets" className="space-y-3">
          <h2 className="text-lg font-semibold tracking-normal">Recent wallets</h2>
          <ul className="space-y-3">
            {wallets.map((w) => (
              <RecentWallet
                key={w}
                wallet={w}
                onForget={() => {
                  forgetWallet(w);
                  setWallets(loadWallets());
                }}
              />
            ))}
          </ul>
        </section>
      ) : null}

      {start}

      <section aria-label="App guide" className="card">
        <button
          type="button"
          aria-expanded={guideOpen}
          aria-controls="app-guide"
          onClick={() => setGuideOpen((v) => !v)}
          className="flex min-h-14 w-full items-center justify-between gap-3 rounded-[1.25rem] px-5 text-left sm:px-6"
        >
          <span>
            <span className="block font-semibold">App guide</span>
            <span className="block text-sm text-fg-muted">The seven pages and who uses them</span>
          </span>
          <ChevronDown aria-hidden className={'size-5 shrink-0 text-fg-muted transition-transform motion-reduce:transition-none ' + (guideOpen ? 'rotate-180' : '')} />
        </button>
        {guideOpen ? (
          <div id="app-guide" className="border-t border-line p-5 sm:p-6">
            <PagesGuide wallet={wallets[0]} />
          </div>
        ) : null}
      </section>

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
