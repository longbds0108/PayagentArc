import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ConnectKitProvider } from 'connectkit';
import type { ReactNode } from 'react';
import { createConfig, http, WagmiProvider } from 'wagmi';
import { injected } from 'wagmi/connectors';
import { arc, ARC_RPC_URL } from '@/app/chain';

export const wagmiConfig = createConfig({
  chains: [arc],
  connectors: [injected()],
  transports: { [arc.id]: http(ARC_RPC_URL) },
});

declare module 'wagmi' {
  interface Register {
    config: typeof wagmiConfig;
  }
}

const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: 4_000, retry: 1, refetchOnWindowFocus: false } },
});

export function Web3Provider({ children }: { children: ReactNode }) {
  return (
    <WagmiProvider config={wagmiConfig}>
      <QueryClientProvider client={queryClient}>
        <ConnectKitProvider
          mode="dark"
          customTheme={{
            '--ck-font-family': "'Instrument Sans Variable', sans-serif",
            '--ck-body-background': '#111c2e',
            '--ck-body-color': '#f2f6fc',
            '--ck-primary-button-background': '#16243a',
            '--ck-primary-button-hover-background': '#1d2f4a',
            '--ck-accent-color': '#68e5bf',
            '--ck-accent-text-color': '#05261d',
          }}
        >
          {children}
        </ConnectKitProvider>
      </QueryClientProvider>
    </WagmiProvider>
  );
}
