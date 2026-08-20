// Real onchain demo on X Layer Testnet: Create → Approve → Fund → Execute Buyback.
// Usage: PRIVATE_KEY=0x... node scripts-node/demo.mjs
// Reads contracts from ../deployments/xlayer-testnet.json; appends a "demo" record back to it.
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
const rpc = process.env.XLAYER_TESTNET_RPC || "https://testrpc.xlayer.tech";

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

async function main() {
  const provider = new ethers.JsonRpcProvider(rpc, 1952);
  const wallet = new ethers.Wallet(pk, provider);
  console.log("demo operator:", wallet.address);
  console.log("OKB balance:", ethers.formatEther(await provider.getBalance(wallet.address)));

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

  // 0. Mint demo USDT to the operator (MockERC20 open mint — demo only)
  const mintTx = await usdt.mint(wallet.address, spend);
  await mintTx.wait();
  console.log("\n[0] mint 100,000 MockUSDT tx:", mintTx.hash);

  // 1. Create commitment via registry
  const createTx = await registry.createBuyback(
    D.MockUSDT, D.MockABC, spend, deadline, D.MockSwapAdapter, sourceHash, termsHash, ""
  );
  const createReceipt = await createTx.wait();
  console.log("[1] createBuyback tx:", createTx.hash);

  const iface = registry.interface;
  let commitmentAddr;
  for (const log of createReceipt.logs) {
    try {
      const parsed = iface.parseLog({ data: log.data, topics: log.topics });
      if (parsed?.name === "CommitmentCreated") {
        commitmentAddr = parsed.args.commitmentContract;
        console.log("    commitment id:", parsed.args.id.toString());
      }
    } catch { /* not ours */ }
  }
  if (!commitmentAddr) throw new Error("CommitmentCreated event not found");
  console.log("    BuybackCommitment:", commitmentAddr);

  const commitment = new ethers.Contract(commitmentAddr, artifact("BuybackCommitment").abi, wallet);

  // 2. Approve exact amount
  const approveTx = await usdt.approve(commitmentAddr, spend);
  await approveTx.wait();
  console.log("[2] approve 100,000 USDT tx:", approveTx.hash);

  // 3. Fund the full committed amount
  const fundTx = await commitment.fund(spend);
  await fundTx.wait();
  console.log("[3] fund 100,000 USDT tx:", fundTx.hash);
  console.log("    status after fund:", await commitment.status());

  // 4. Execute a partial buyback: 25,000 USDT via the demo adapter
  const execSpend = ethers.parseUnits("25000", 6);
  const execTx = await commitment.executeBuyback(execSpend, 0n, "0x");
  await execTx.wait();
  console.log("[4] executeBuyback 25,000 USDT tx:", execTx.hash);

  // Final onchain state
  const [status, fundedAmount, spentAmount, receivedAmount, remaining] = await Promise.all([
    commitment.status(),
    commitment.fundedAmount(),
    commitment.spentAmount(),
    commitment.receivedAmount(),
    commitment.remainingToSpend(),
  ]);
  console.log("\n── onchain state ──");
  console.log("status:          ", status);
  console.log("fundedAmount:    ", ethers.formatUnits(fundedAmount, 6), "USDT");
  console.log("spentAmount:     ", ethers.formatUnits(spentAmount, 6), "USDT");
  console.log("remainingToSpend:", ethers.formatUnits(remaining, 6), "USDT");
  console.log("receivedAmount:  ", ethers.formatUnits(receivedAmount, 18), "ABC (locked in vault)");

  D.demo = {
    announcement: ANNOUNCEMENT,
    commitmentType: "BUYBACK",
    commitment: commitmentAddr,
    creator: wallet.address,
    deadline,
    sourceHash,
    termsHash,
    txs: {
      mint: mintTx.hash,
      create: createTx.hash,
      approve: approveTx.hash,
      fund: fundTx.hash,
      executeBuyback: execTx.hash,
    },
  };
  fs.writeFileSync(deploymentsPath, JSON.stringify(D, null, 2));
  console.log("\nwrote demo record →", deploymentsPath);
}

main().catch((e) => { console.error(e); process.exit(1); });
