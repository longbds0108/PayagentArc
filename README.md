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
bun install --frozen-lockfile
bun run dev              # http://localhost:5173
bun run build            # type-check and production build
bun run check            # lint and type-check
bun run test             # unit tests for the app logic
bun run contracts:build  # compile contracts/AgentPayWallet.sol
bun run contracts:export # copy the ABI and bytecode into src/contracts
forge test               # contract tests (needs lib/forge-std)
bun run contracts:smoke  # full scenario on a throwaway local node, including the agent script
```

If you change the contract, run `contracts:build` then `contracts:export` so the app deploys the new version. Wallets already deployed keep the code they were deployed with.

### Environment variables

All optional. Copy `.env.example` to `.env` to change them. Frontend variables are public, so never put a key or token in them. A value that is set but invalid is reported on the page instead of being replaced.

- `VITE_ARC_TESTNET_RPC_URL`: Arc Testnet RPC endpoint. Defaults to the public Arc Testnet RPC.
- `VITE_ARC_USDC_ADDRESS`: USDC token address on Arc. Defaults to the Arc USDC address.
- `ARC_RPC_URL`, `ARC_CHAIN_ID`, `AGENT_PRIVATE_KEY`: read only by `scripts/agent-pay.ts`, at run time. See below.
- `RPC_PROXY_BASE_URL`, `RPC_PROXY_TOKEN`, `RPC_PROXY_CHAINS`: provisioned by Arc Studio for backend code. Optional outside Arc Studio. The app does not read them.

You need testnet USDC for gas and funding. Get it from the [Circle faucet](https://faucet.circle.com).

### Deploying

The app is a static single-page build.

- **Netlify:** `netlify.toml` sets the build command, the `dist` folder and the fallback to `index.html`.
- **Vercel:** `public/vercel.json` rewrites every path to `index.html`.

Both make `/app`, `/app/create` and `/app/w/<address>/rules` open directly and survive a reload.

## Connect an AI agent

`scripts/agent-pay.ts` sends a payment request from the agent's own signer and reports what the wallet decided. The signer is given when you run it. Nothing is stored, and the key is never printed.

```bash
# Ask the wallet to pay 4 USDC. Prints JSON with txHash, requestId and status.
AGENT_PRIVATE_KEY=0x... bun scripts/agent-pay.ts pay \
  --wallet 0xYourAgentPayWallet --to 0xApprovedRecipient --amount 4

# Same, but read the key from standard input instead of the environment.
your-secret-tool | bun scripts/agent-pay.ts pay --key-stdin --wallet 0x... --to 0x... --amount 4

# Check a request. A request over the limits stays "Pending" until the owner approves it.
bun scripts/agent-pay.ts status --wallet 0xYourAgentPayWallet --request-id 3
bun scripts/agent-pay.ts status --wallet 0x... --request-id 3 --watch   # wait for the owner
```

The `status` field is one of `PaidAuto`, `PaidApproved`, `Pending`, `Declined`, `Rejected`, `Expired` or `Cancelled`. Treat the money as sent only when `paid` is `true`. `waiting` is `true` while the owner can still approve.

The script checks the network and that the signer is the wallet's agent before it sends anything, and refuses while the agent is frozen. Exit codes: `0` ok or paid, `1` error, `2` finished but not paid, `3` still waiting after `--timeout` seconds.
