# CommitLayer — OKX Build X AI Season Hackathon

## 30-second pitch

“Crypto projects make promises every day — buybacks, token locks and airdrops. But an announcement is just text. CommitLayer uses AI to turn explicit public promises into structured commitments, then lets projects fund and execute them transparently on X Layer. AI understands the words. Smart contracts enforce the money.”

## One-line pitch

**Turn crypto promises into funded, executable commitments.**

## Demo pitch

They said they'd buy back $100K.

Instead of trusting the announcement, let's fund it.

AI extracts the promise.

The project confirms it.

$100K enters the commitment vault.

Every buyback is executed and tracked on X Layer.

No screenshots.

No trust.

Just funded commitments.

## What judges should see in 30 seconds

- **Problem** — crypto projects promise things.
- **AI** — AI converts promises into deterministic terms (and refuses to invent what isn't written).
- **X Layer** — money actually enters smart contracts.
- **Result** — anyone can verify whether a promise is actually funded.

## P0 / P1 / P2 status

**P0 (done):** Landing, wallet connect (injected EVM), AI compiler endpoint + deterministic fallback, AI draft confirmation with live termsHash, CommitmentRegistry, BuybackCommitment, MockSwapAdapter, Mock tokens, create → approve → fund → partial buyback → progress from chain, commitment detail, explorer links, testnet deploy scripts, README.

**P1 (done):** Token Lock (contract + UI + tests), Explore (registry events → cards), Airdrop Reserve (contract + UI + tests), Timeline (onchain events + compile metadata), demo seed script.

**P1 (partial):** Airdrop Merkle claim implemented in contract + tests; no list-builder UI.

**P2 (not started):** Mainnet OKX DEX adapter, market data, analytics, share cards, reputation, notifications.

## Explicitly not built (scope discipline)

Prediction markets, trading agent arena, KOL scores, sentiment dashboards, token scanners, wallet risk scanners, AI rug/honesty judgment, DAO governance, RWA, agent marketplaces, NFTs, cross-chain, account abstraction, custom oracles.

The AI never judges trustworthiness. It compiles. Contracts enforce.
