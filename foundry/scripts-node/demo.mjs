// Real onchain demo on X Layer Testnet: Create → Approve → Fund → Execute Buyback (x2, shows progress update).
// Usage: PRIVATE_KEY=0x... node scripts-node/demo.mjs
// Reads contracts from ../deployments/xlayer-testnet.json; appends a "demo" record back to it.
// RPC-hardened: sequential calls, retry with backoff, manual receipt polling.
import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const { ethers } = require("ethers");

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const artifact = (n) => JSON.parse(fs.readFileSync(path.join(root, "out", `${n}.json`), "utf8"));
const deploymentsPath = path.join(root, "..", "deployments", "xlayer-testnet.json");
const D = JSON.parse(fs.readFileSync(deploymentsPath, "utf8"));

const pk = process.env.PRIVATE_KEY;
if (!pk) { console.error("PRIVATE_KEY env required."); process.exit(1); }
const rpc = process.env.XLAYER_TESTNET_RPC || "https://testrpc.xlayer.tech/terigon";

const ANNOUNCEMENT =
  "We will use at least 100,000 USDC to repurchase ABC before August 31.";

// Must match src/lib/terms.ts exactly (stable key order).
function stableStringify(v) {
  if (v === null || typeof v !== "object") return JSON.stringify(v);
  if (Array.isArray(v)) return "[" + v.map(stableStringify).join(",") + "]";
  return (
    "{" +
    Object.keys(v).sort().map((k) => JSON.stringify(k) + ":" + stableStringify(v[k])).join(",") +
    "}"
  );
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function withRetry(label, fn, tries = 8) {
  let lastErr;
  for (let i = 0; i < tries; i++) {
    try {
      return await fn();
    } catch (e) {
      lastErr = e;
      const wait = 1500 * (i + 1);
      console.log(`    (retry ${i + 1}/${tries} after "${String(e?.message ?? e).slice(0, 80)}" — waiting ${wait}ms)`);
      await sleep(wait);
    }
  }
  throw lastErr;
}

// Manual receipt wait: poll eth_getTransactionReceipt with retries instead of ethers' default waiter.
async function waitMined(provider, hash, timeoutMs = 240_000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const rc = await provider.getTransactionReceipt(hash);
      if (rc && rc.status !== null) return rc;
    } catch { /* transient RPC error — keep polling */ }
    await sleep(3000);
  }
  throw new Error(`timeout waiting for tx ${hash}`);
}

async function send(label, txPromise) {
  const tx = await withRetry(`${label} send`, () => txPromise);
  console.log(`    ${label} tx sent:`, tx.hash);
  const rc = await waitMined(tx.provider, tx.hash);
  if (rc.status !== 1) throw new Error(`${label} reverted onchain: ${tx.hash}`);
  console.log(`    ${label} confirmed in block ${rc.blockNumber} (status=0x1)`);
  return rc;
}

async function main() {
  const provider = new ethers.JsonRpcProvider(rpc, 1952, { staticNetwork: true });
  const wallet = new ethers.Wallet(pk, provider);
  console.log("rpc:", rpc);
  console.log("demo operator:", wallet.address);
  console.log("OKB balance:", ethers.formatEther(await withRetry("balance", () => provider.getBalance(wallet.address))));

  const registry = new ethers.Contract(D.CommitmentRegistry, artifact("CommitmentRegistry").abi, wallet);
  const usdt = new ethers.Contract(D.MockUSDT, artifact("MockERC20").abi, wallet);

  const spend = ethers.parseUnits("100000", 6); // 100,000 USDT
  const deadline = Math.floor(Date.now() / 1000) + 30 * 86400;

  const sourceHash = ethers.keccak256(ethers.toUtf8Bytes(ANNOUNCEMENT));
  const terms = {
    version: "1",
    type: "BUYBACK",
    creator: wallet.address,
    spendToken: D.MockUSDT,
    targetToken: D.MockABC,
    minimumSpend: spend.toString(),
    deadline,
    sourceHash,
  };
  const termsHash = ethers.keccak256(ethers.toUtf8Bytes(stableStringify(terms)));
  console.log("announcement:", ANNOUNCEMENT);
  console.log("sourceHash:", sourceHash);
  console.log("termsHash:", termsHash);

  // 0. Mint demo USDT only if the operator is short (MockERC20 open mint — demo only)
  let mintHash = null;
  const bal = await withRetry("usdt balance", () => usdt.balanceOf(wallet.address));
  console.log("\n[0] current MockUSDT balance:", ethers.formatUnits(bal, 6));
  if (bal < spend) {
    const rc = await send("mint 100,000 MockUSDT", usdt.mint(wallet.address, spend));
    mintHash = rc.hash;
  } else {
    console.log("    balance sufficient — mint skipped (no extra tx)");
  }

  // 1. Create commitment via registry
  const createRc = await send(
    "createBuyback",
    registry.createBuyback(D.MockUSDT, D.MockABC, spend, deadline, D.MockSwapAdapter, sourceHash, termsHash, "")
  );

  const iface = registry.interface;
  let commitmentAddr, commitmentId;
  for (const log of createRc.logs) {
    try {
      const parsed = iface.parseLog({ data: log.data, topics: log.topics });
      if (parsed?.name === "CommitmentCreated") {
        commitmentAddr = parsed.args.commitmentContract;
        commitmentId = parsed.args.id.toString();
      }
    } catch { /* not ours */ }
  }
  if (!commitmentAddr) throw new Error("CommitmentCreated event not found");
  console.log(`    commitment id: ${commitmentId}  BuybackCommitment: ${commitmentAddr}`);

  const commitment = new ethers.Contract(commitmentAddr, artifact("BuybackCommitment").abi, wallet);

  // 2. Approve exact amount
  const approveRc = await send("approve 100,000 USDT", usdt.approve(commitmentAddr, spend));

  // 3. Fund the full committed amount
  const fundRc = await send("fund 100,000 USDT", commitment.fund(spend));
  await sleep(2000);
  console.log("    status after fund:", await withRetry("status", () => commitment.status()));

  // 4. Execute a partial buyback: 25,000 USDT via the demo adapter
  const execSpend = ethers.parseUnits("25000", 6);
  const exec1Rc = await send("executeBuyback #1 (25,000 USDT)", commitment.executeBuyback(execSpend, 0n, "0x"));
  await sleep(3000);
  const spent1 = await withRetry("spentAmount #1", () => commitment.spentAmount());
  console.log("    progress after exec #1: spent", ethers.formatUnits(spent1, 6), "/ 100,000 USDT (25%)");

  // 5. Execute a second partial buyback — demonstrates onchain Progress update 25% → 50%
  const exec2Rc = await send("executeBuyback #2 (25,000 USDT)", commitment.executeBuyback(execSpend, 0n, "0x"));
  await sleep(3000);
  const spent2 = await withRetry("spentAmount #2", () => commitment.spentAmount());
  console.log("    progress after exec #2: spent", ethers.formatUnits(spent2, 6), "/ 100,000 USDT (50%)");

  // Final onchain state (sequential reads — free RPC batch limits)
  const status = await withRetry("status", () => commitment.status()); await sleep(800);
  const fundedAmount = await withRetry("fundedAmount", () => commitment.fundedAmount()); await sleep(800);
  const spentAmount = await withRetry("spentAmount", () => commitment.spentAmount()); await sleep(800);
  const receivedAmount = await withRetry("receivedAmount", () => commitment.receivedAmount()); await sleep(800);
  const remaining = await withRetry("remainingToSpend", () => commitment.remainingToSpend());
  console.log("\n── onchain state ──");
  console.log("status:          ", status);
  console.log("fundedAmount:    ", ethers.formatUnits(fundedAmount, 6), "USDT");
  console.log("spentAmount:     ", ethers.formatUnits(spentAmount, 6), "USDT");
  console.log("remainingToSpend:", ethers.formatUnits(remaining, 6), "USDT");
  console.log("receivedAmount:  ", ethers.formatUnits(receivedAmount, 18), "ABC (locked in vault)");

  D.demo = {
    announcement: ANNOUNCEMENT,
    commitmentType: "BUYBACK",
    commitmentId,
    commitment: commitmentAddr,
    creator: wallet.address,
    deadline,
    sourceHash,
    termsHash,
    txs: {
      mint: mintHash,
      create: createRc.hash,
      approve: approveRc.hash,
      fund: fundRc.hash,
      executeBuyback: exec1Rc.hash,
      executeBuyback2: exec2Rc.hash,
    },
  };
  fs.writeFileSync(deploymentsPath, JSON.stringify(D, null, 2));
  console.log("\nwrote demo record →", deploymentsPath);
}

main().catch((e) => { console.error(e); process.exit(1); });
