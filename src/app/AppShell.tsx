import { ConnectKitButton } from 'connectkit';
import { AlertTriangle, ArrowLeft, Wallet } from 'lucide-react';
import type { ReactNode } from 'react';
import { useAccount, useSwitchChain } from 'wagmi';
import { arc, shortAddr } from '@/app/chain';
import { AppLink } from '@/app/parts';
import { BuiltWithBadge } from '@/components/BuiltWithBadge';
import { Logo } from '@/components/Logo';
import { Button } from '@/components/ui';

function ConnectControl() {
  return (
    <ConnectKitButton.Custom>
      {({ isConnected, isConnecting, show, address }) => (
        <Button variant={isConnected ? 'secondary' : 'primary'} onClick={show} disabled={isConnecting} aria-label={isConnected ? undefined : 'Connect wallet'}>
          <Wallet aria-hidden className="size-4" />
          {isConnected && address ? (
            <span className="num">{shortAddr(address)}</span>
          ) : isConnecting ? (
            'Connecting…'
          ) : (
            <>
              <span className="hidden min-[420px]:inline">Connect wallet</span>
              <span className="min-[420px]:hidden">Connect</span>
            </>
          )}
        </Button>
      )}
    </ConnectKitButton.Custom>
  );
}

function NetworkBadge() {
  const { isConnected, chainId } = useAccount();
  const wrong = isConnected && chainId !== arc.id;
  return (
    <span
      className={
        'inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1.5 text-xs font-medium ' +
        (wrong ? 'border-amber/40 bg-amber/10 text-amber' : 'border-line bg-white/[0.03] text-fg-muted')
      }
    >
      <span aria-hidden className={'size-1.5 rounded-full ' + (wrong ? 'bg-amber' : isConnected ? 'bg-mint' : 'bg-fg-dim')} />
      {wrong ? 'Wrong network' : arc.name}
    </span>
  );
}

function NetworkBanner() {
  const { isConnected, chainId } = useAccount();
  const { switchChain, isPending } = useSwitchChain();
  if (!isConnected || chainId === arc.id) return null;
  return (
    <div role="alert" className="border-b border-amber/30 bg-amber/10">
      <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm text-amber sm:px-6">
        <span className="flex items-center gap-2">
          <AlertTriangle aria-hidden className="size-4 shrink-0" />
          Your wallet is on another network. Switch to {arc.name} to continue.
        </span>
        <Button variant="secondary" disabled={isPending} onClick={() => switchChain({ chainId: arc.id })}>
          {isPending ? 'Switching…' : `Switch to ${arc.name}`}
        </Button>
      </div>
    </div>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-dvh">
      <header className="sticky top-0 z-40 border-b border-line bg-ink/85 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between gap-3 px-4 sm:px-6">
          <AppLink href="/app" aria-label="Agent Pay app home" className="min-w-0">
            <Logo wordmarkClassName="max-[479px]:hidden" />
          </AppLink>
          <div className="flex min-w-0 items-center gap-2">
            <NetworkBadge />
            <ConnectControl />
          </div>
        </div>
      </header>
      <NetworkBanner />
      <main className="mx-auto max-w-5xl px-4 pb-24 pt-8 sm:px-6 sm:pt-12">{children}</main>
      <footer className="border-t border-line">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-x-3 gap-y-2 px-4 py-6 text-xs text-fg-dim sm:px-6">
          <AppLink href="/" className="inline-flex items-center gap-1.5 hover:text-fg">
            <ArrowLeft aria-hidden className="size-3.5" />
            Back to homepage
          </AppLink>
          <span>Runs on {arc.name}. Testnet USDC only.</span>
        </div>
        <div className="mx-auto flex max-w-5xl justify-end px-4 pb-6 sm:px-6">
          <BuiltWithBadge inline />
        </div>
      </footer>
    </div>
  );
}
