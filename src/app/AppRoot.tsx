import { useQuery } from '@tanstack/react-query';
import { erc20Abi, isAddress, type Address } from 'viem';
import { usePublicClient } from 'wagmi';
import { arc, USDC_ADDRESS, USDC_DECIMALS } from '@/app/chain';
import { arcConfig } from '@/app/config';
import { AppShell } from '@/app/AppShell';
import { Web3Provider } from '@/app/providers';
import { AppHome } from '@/app/pages/AppHome';
import { CreateWallet } from '@/app/pages/CreateWallet';
import { WalletPage } from '@/app/pages/WalletPage';
import { EmptyState, AppLink, linkButtonClass } from '@/app/parts';
import { usePathname } from '@/lib/nav';

/** Confirms the RPC is Arc Testnet and the USDC address is a 6-decimals token there. */
function useConfigCheck() {
  const client = usePublicClient({ chainId: arc.id });
  return useQuery({
    queryKey: ['agentpay', 'config-check', USDC_ADDRESS],
    enabled: !!client && arcConfig.errors.length === 0,
    staleTime: Infinity,
    retry: 1,
    queryFn: async () => {
      if (!client) return [] as string[];
      const problems: string[] = [];
      const chainId = await client.getChainId();
      if (chainId !== arc.id) problems.push(`The RPC answers for chain ${chainId}, not ${arc.name} (${arc.id}).`);
      const code = await client.getCode({ address: USDC_ADDRESS });
      if (!code || code === '0x') problems.push('The USDC address has no contract on this network.');
      else {
        const decimals = await client.readContract({ address: USDC_ADDRESS, abi: erc20Abi, functionName: 'decimals' }).catch(() => null);
        if (decimals !== USDC_DECIMALS) problems.push(`The USDC address does not look like a ${USDC_DECIMALS}-decimals token.`);
      }
      return problems;
    },
  });
}

function Routes() {
  const path = usePathname();
  const parts = path.replace(/^\/app\/?/, '').split('/').filter(Boolean);
  const check = useConfigCheck();

  if (arcConfig.errors.length > 0 || (check.data && check.data.length > 0)) {
    const list = [...arcConfig.errors, ...(check.data ?? [])];
    return (
      <div role="alert" className="rounded-2xl border border-danger/40 bg-danger/[0.07] p-6">
        <h1 className="text-xl font-semibold text-danger">Agent Pay is not configured correctly</h1>
        <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-fg-muted">
          {list.map((m) => (
            <li key={m}>{m}</li>
          ))}
        </ul>
        <p className="mt-4 text-sm text-fg-dim">Fix the settings (see .env.example), rebuild, and reload. No transaction was sent.</p>
      </div>
    );
  }

  if (check.isError) {
    return (
      <EmptyState
        title="Cannot reach the Arc Testnet RPC"
        body="The network did not answer, so the app cannot read your wallets. Check your connection and try again."
        action={
          <button type="button" onClick={() => void check.refetch()} className={linkButtonClass('secondary')}>
            Try again
          </button>
        }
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
