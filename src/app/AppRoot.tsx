import { isAddress, type Address } from 'viem';
import { USDC_ADDRESS } from '@/app/chain';
import { AppShell } from '@/app/AppShell';
import { Web3Provider } from '@/app/providers';
import { AppHome } from '@/app/pages/AppHome';
import { CreateWallet } from '@/app/pages/CreateWallet';
import { WalletPage } from '@/app/pages/WalletPage';
import { EmptyState, AppLink, linkButtonClass } from '@/app/parts';
import { usePathname } from '@/lib/nav';

function Routes() {
  const path = usePathname();
  const parts = path.replace(/^\/app\/?/, '').split('/').filter(Boolean);

  if (!isAddress(USDC_ADDRESS)) {
    return (
      <EmptyState
        title="App is not configured"
        body="The USDC token address is missing. Set VITE_ARC_USDC_ADDRESS in .env and restart the dev server."
      />
    );
  }

  if (parts.length === 0) return <AppHome />;
  if (parts[0] === 'create') return <CreateWallet />;
  if (parts[0] === 'w' && parts[1] && isAddress(parts[1])) {
    return <WalletPage wallet={parts[1] as Address} tab={parts[2] ?? 'overview'} />;
  }
  return (
    <EmptyState
      title="Page not found"
      body="That link does not match a page or a valid wallet address."
      action={
        <AppLink href="/app" className={linkButtonClass('secondary')}>
          Back to Agent Pay
        </AppLink>
      }
    />
  );
}

export default function AppRoot() {
  return (
    <Web3Provider>
      <AppShell>
        <Routes />
      </AppShell>
    </Web3Provider>
  );
}
