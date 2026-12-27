# CommitLayer

**Promises are cheap. Fund them.**

Turn crypto announcements into funded, executable commitments on X Layer.

> CommitLayer is a working title — the product name lives in exactly one place: `src/config.ts` (`APP_NAME`).

![Commit Layer · X Layer / terms and evidence](.github/overview.svg)

**Try this**　Compare the sample announcement with its amount, deadline and missing fields. Reading needs no wallet. Demo transactions still use a real testnet.

[Open the interface](https://heymulight.com/commitlayer/) · [简体中文](README.zh-CN.md)

---

## What is CommitLayer?

Crypto projects publish promises every day — buybacks, token locks, airdrop allocations. An announcement is just text. CommitLayer compiles explicit public promises into structured terms with AI, lets the project confirm them, and then locks real assets into smart contracts on X Layer. Progress, status and proof are read from the chain — never from a database row someone edited.

## Problem

Crypto announcements are cheap and unverifiable. “We will buy back $100K” costs nothing to write and nothing to break.

## Solution

AI compiles explicit commitments into structured terms, and X Layer turns those terms into funded execution:

- **AI = Compiler.** It extracts only what was explicitly promised. It never invents amounts, addresses, or deadlines. It never signs transactions and never moves money.
- **Smart contracts = Enforcement.** Funds sit in vaults. Buybacks execute only through an approved swap adapter. Locks cannot be opened early. Reserves are publicly verifiable.

## Why AI?

Natural-language announcements are unstructured. AI extracts only explicit, verifiable terms and flags everything missing (`needsClarification` + exact missing fields) instead of guessing. Vague statements compile to `UNSUPPORTED`.

## Why X Layer?

Funds, locks and distributions need transparent, programmable execution. X Layer gives EVM equivalence, ~2s blocks and sub-cent gas, with OKB as the gas token — and a direct path to OKX DEX liquidity for mainnet buybacks later.

## Architecture

```mermaid
flowchart LR
    A[Announcement] --> B[AI Compiler<br/>POST /api/compile]
    B --> C[Human Confirmation<br/>edit + confirm terms]
    C --> D[CommitmentRegistry<br/>sourceHash + termsHash + event]
    D --> E[Commitment Vault<br/>Buyback / Lock / Airdrop]
    E --> F[X Layer Testnet<br/>public onchain proof]
```

- Only **hashes** go into storage; the source URL travels in the `CommitmentCreated` event.
- The Explore page is rebuilt purely from registry events + contract reads. No database.
- The AI draft lives in the browser until confirmed (spec: no DB for MVP).

## Three Commitment Types

| Type | What’s enforced onchain |
|---|---|
| **BUYBACK** | Spend token locked in vault; buybacks only via the approved `ISwapAdapter`; `spentAmount` from real ERC20 balance deltas; bought target token locked in vault (no resale before deadline). |
| **TOKEN_LOCK** | Tokens transferred into the vault; `withdraw()` reverts before `unlockAt`; beneficiary-only withdrawal. |
| **AIRDROP_RESERVE** | Tokens verifiably reserved (anyone can check the balance); optional Merkle distribution with double-claim protection and claim deadline. |

## Demo

3-minute script (all transactions are real, on X Layer Testnet):

1. Landing → **Create Commitment**
2. Paste: *“We will use at least 100,000 USDC to repurchase ABC before August 31.”*
3. AI compiles → BUYBACK / 100,000 USDC / ABC / Aug 31 — flags the missing token contracts (it does not invent them)
4. Pick the demo tokens, **Looks right — continue**
5. Connect wallet → Create → Approve (exact amount) → Fund
6. **COMMITMENT FUNDED** — real tx hashes, explorer links
7. Detail page → **Execute Demo Buyback** (25,000 USDT) → progress bar moves to 25%, read from chain
8. Click any **View on X Layer Explorer ↗**
9. Explore page shows the commitment

Demo mode (`VITE_DEMO_MODE=true`) auto-fills samples and shows a banner. **It never simulates transactions** — mint/approve/fund/execute are all real testnet transactions. Demo assets have no real value.

## X Layer Testnet

| | |
|---|---|
| Chain ID | **1952** (0x7a0) |
| Gas | OKB |
| RPC (official) | `https://testrpc.xlayer.tech/terigon` · `https://xlayertestrpc.okx.com/terigon` (override via `VITE_XLAYER_TESTNET_RPC`; the app also falls back to `https://xlayer-testnet.drpc.org` for wide `eth_getLogs` ranges) |
| Explorer | `https://www.oklink.com/xlayer-test` |
| Faucet | OKX official faucet (account required) |

> Chain parameters and RPC endpoints verified against the official OKX / X Layer docs (Aug 2026). Legacy testnet chain id 195 is retired. **Always re-check official OKX / X Layer docs before mainnet work.**

## Contract Addresses

Addresses live in `deployments/xlayer-testnet.json` and are read by the frontend automatically (no manual copying). Deploy them yourself:

```bash
cd foundry
npm install
npm run compile          # solc-js → foundry/out/ + frontend ABIs
PRIVATE_KEY=0x... npm run deploy   # needs testnet OKB; writes deployments/xlayer-testnet.json
```

Or with Foundry (forge):

```bash
cd foundry
forge install foundry-rs/forge-std   # once
forge test -vvv
forge script script/DeployCore.s.sol --rpc-url $XLAYER_TESTNET_RPC --broadcast
forge script script/DeployDemoTokens.s.sol --rpc-url $XLAYER_TESTNET_RPC --broadcast
forge script script/SeedDemo.s.sol --rpc-url $XLAYER_TESTNET_RPC --broadcast
```

## Run Locally

```bash
npm install
npm run dev        # frontend with HMR
```

Optional full server (serves the built app + `POST /api/compile` with a server-side LLM):

```bash
cp .env.example .env   # fill AI_API_KEY / AI_MODEL / AI_BASE_URL
npm run serve
```

Without an AI key, both the server and the static frontend use the built-in **deterministic rule-based compiler** — conservative, schema-validated, and clearly labeled in the UI. It never pretends to be an LLM.

## Tests

```bash
cd foundry
npm run compile
npm run test       # 41 behavioral assertions on a local EVM (ganache) — mirrors the forge tests
npm run test:forge # canonical Foundry tests (requires forge + forge-std)
```

Covered: create/fund/partial & full buyback, overspend rejection, deadline enforcement, unauthorized adapter rejection, target-token custody, event correctness, premature/unauthorized lock withdrawal, airdrop reserve balance, merkle claim / invalid proof / double claim / post-deadline recovery.

## Environment Variables

See `.env.example`. Summary:

| Var | Scope | Purpose |
|---|---|---|
| `VITE_XLAYER_TESTNET_RPC` | frontend | RPC override |
| `VITE_DEMO_MODE` | frontend | demo banner + sample autofill |
| `AI_API_KEY` / `AI_MODEL` / `AI_BASE_URL` | server only | LLM provider (OpenAI-compatible) |
| `PRIVATE_KEY` | deploy only | **testnet-only** key with test OKB |
| `XLAYER_TESTNET_RPC` | deploy only | RPC for deploy scripts |

Private keys and API keys never enter git (see `.gitignore`).

## Security

- SafeERC20 everywhere, checks-effects-interactions, `ReentrancyGuard` on all fund/execute/withdraw paths, custom errors, explicit access control.
- No `tx.origin`, no unprotected delegatecall, no arbitrary target+calldata execution.
- Approvals are exact-amount; the buyback resets its adapter allowance to 0 after each swap.
- `MockSwapAdapter` and `MockERC20` are **testnet demo only** — open mint, fixed rate. A mainnet deployment needs a separate audit.

## Current Limitations

- Testnet only. Demo swap adapter is not OKX DEX and the UI says so wherever it appears.
- AI drafts are stored in `localStorage` (browser-local); clearing browser data loses the off-chain announcement text (the hashes stay onchain).
- Merkle airdrop claim is implemented in the contract; a distribution-list UI is P2.
- No analytics, no reputation, no notifications (P2).

## Mainnet Roadmap

1. **OKX DEX adapter**: implement `ISwapAdapter` against the latest official OKX Onchain OS / Trade API docs (quote → approval tx → swap tx). No router addresses will be guessed or hardcoded from stale sources.
2. Mainnet X Layer (chain id 196) deployment after an independent audit.
3. P2 features per `docs/HACKATHON.md`.

Never send real funds during the hackathon phase.
