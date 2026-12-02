# Agent Pay

Agent Pay is a dApp on Arc where a wallet owner gives an AI agent a USDC budget, chooses who it can pay, sets spending limits, and reviews larger payments. The homepage has an interactive demo with simulated data. The app lets you create a spending wallet, fund it, set rules, approve or reject payments, freeze the agent, and see the full history.

Built with [Arc Studio](https://studio.arc.io)

## What you can do

- **Create a wallet:** pick your agent's address and set a per-payment and a daily limit. You sign one transaction.
- **Fund and manage it:** deposit and withdraw USDC, freeze or unfreeze the agent.
- **Set rules:** change limits, add or remove approved recipients, replace the agent.
- **Approve payments:** review requests above your limits, then approve and pay or reject.
- **Let the agent pay:** the agent sends a payment request and sees the result from the contract.
- **Check history:** paid (auto or owner approved), waiting, declined, rejected and expired requests, with explorer links.

## Tech stack

- React, TypeScript and Vite
- Tailwind CSS v4, Framer Motion, Lucide icons
- wagmi, viem and ConnectKit for the wallet
- Solidity 0.8.28 with OpenZeppelin, built and tested with Foundry
- Arc Testnet, USDC

## Development

Prerequisites: [Bun](https://bun.sh) and [Foundry](https://book.getfoundry.sh).

```bash
bun install
bun run dev              # http://localhost:5173
bun run build            # type-check and production build
bun run check            # lint and type-check
bun run contracts:build  # compile contracts/AgentPayWallet.sol
bun run contracts:export # copy the ABI and bytecode into src/contracts
forge test               # contract tests (needs lib/forge-std)
bun run contracts:smoke  # deploy and exercise the wallet on a local anvil node
```

If you change the contract, run `contracts:build` then `contracts:export` so the app deploys the new version.

### Environment variables

Copy `.env.example` to `.env` first.

- `VITE_ARC_TESTNET_RPC_URL`: Arc Testnet RPC endpoint used by the app.
- `VITE_ARC_USDC_ADDRESS`: USDC token address on Arc Testnet.
- `RPC_PROXY_BASE_URL`, `RPC_PROXY_TOKEN`, `RPC_PROXY_CHAINS`: provisioned by Arc Studio for backend code. Optional outside Arc Studio. The app does not read them.

You need testnet USDC for gas and funding. Get it from the [Circle faucet](https://faucet.circle.com).
