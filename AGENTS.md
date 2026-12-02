# Agent Pay: project notes

- Product name: Agent Pay. Homepage at `/`, wallet app at `/app` (lazy loaded, wallet libraries only load there).
- Each owner deploys their own wallet contract from the browser (`contracts/AgentPayWallet.sol`). There is no shared deployment, so no address is recorded here. The platform deployer wallet is not used: it would make a shared wallet the owner.
- Chain: Arc Testnet (5042002). USDC ERC-20 view (6 decimals) is the only amount shown. Native gas is the same USDC pool; never show both.
- After editing the contract: `forge build`, then `bun run contracts:export` (writes `src/contracts/agentPayWallet.ts`).
- Wallet routes: `/app`, `/app/create`, `/app/w/<address>` plus `/rules`, `/approvals`, `/pay`, `/history`.
- Wallet stack is wagmi v2 + ConnectKit (injected wallets only, no WalletConnect project id).
- Contract review: balanced review found no issues. 73 Foundry tests pass (`forge test`, needs `lib/forge-std`).
