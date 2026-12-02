# Agent Pay: project notes

- Product name: Agent Pay. Homepage at `/`, wallet app at `/app` (lazy loaded, wallet libraries only load there).
- Each owner deploys their own wallet contract from the browser (`contracts/AgentPayWallet.sol`). There is no shared deployment, so no address is recorded here. The platform deployer wallet is not used: it would make a shared wallet the owner.
- Chain: Arc Testnet (5042002). USDC ERC-20 view (6 decimals) is the only amount shown. Native gas is the same USDC pool; never show both.
- After editing the contract: `forge build`, then `bun run contracts:export` (writes `src/contracts/agentPayWallet.ts`).
- Wallet routes: `/app`, `/app/create`, `/app/w/<address>` plus `/rules`, `/approvals`, `/pay`, `/history`.
- Wallet stack is wagmi v2 + ConnectKit (injected wallets only, no WalletConnect project id).
- Contract review: balanced review found no issues. 73 Foundry tests pass (`forge test`, needs `lib/forge-std`).
- Arc Testnet RPC rejects `eth_getLogs` ranges of about 10,000 blocks or more ("requested range too large"). History link scans use 9,000-block steps.
- A test deployment of `AgentPayWallet` exists on Arc Testnet at 0x34d17e752b164bb6f3f099ed83ab95c30378e941 (owner and agent are the shared platform wallet, no funds). It only proves deployment and reads work. The app deploys each user's own wallet from the browser.
- Release rule: the owner's earlier standing rule was to push and redeploy after every change. The completion brief of Dec 2 asked to withhold push and redeploy until allowed for that turn, so this round is committed locally only.
- Config defaults live in `src/app/config.ts` (Arc public RPC, Arc USDC address). Env values are validated; nothing secret may be put in a `VITE_` variable.
- `.gitignore` ignores `/lib/` (Foundry deps at the repo root only). A bare `lib` rule once hid `src/lib/` and broke clean builds.
- Pure logic with unit tests (`bun run test`): `money.ts` (native 18 vs ERC-20 6 decimals, Use max), `probe.ts` (open-wallet states), `requests.ts` (pending scan, paging, tx links), `payment.ts`, `errors.ts`, `config.ts`.
- Agent integration script: `scripts/agent-pay.ts` (signer from `AGENT_PRIVATE_KEY` or stdin, never stored or printed).
- UI rules (Dec 2 design pass): the homepage is Hero + demo, 3 steps, 4 controls, FAQ, final CTA. `/app` leads with Create wallet and Open by address, recent wallets first, the 7-page guide collapsed. Wallet tabs: all five on desktop, role-based primary tabs plus "More" on mobile. The dashboard avoids glow and blur, the Arc Studio badge is inline in the app footer, `--color-fg-dim` is #8294ae for AA contrast.
