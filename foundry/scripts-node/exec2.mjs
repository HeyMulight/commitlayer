// Second executeBuyback on commitment #1 + write demo record.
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

const VAULT = "0x5766685c5a883fA289B38284815C51C5332A40e9";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitMined(provider, hash, timeoutMs = 240_000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try { const rc = await provider.getTransactionReceipt(hash); if (rc && rc.status !== null) return rc; } catch {}
    await sleep(3000);
  }
  throw new Error("timeout waiting for " + hash);
}

const rpc = process.env.XLAYER_TESTNET_RPC || "https://testrpc.xlayer.tech/terigon";
const provider = new ethers.JsonRpcProvider(rpc, 1952, { staticNetwork: true });
const wallet = new ethers.Wallet(process.env.PRIVATE_KEY, provider);
const c = new ethers.Contract(VAULT, artifact("BuybackCommitment").abi, wallet);

console.log("rpc:", rpc);
const tx = await c.executeBuyback(ethers.parseUnits("25000", 6), 0n, "0x");
console.log("executeBuyback #2 tx sent:", tx.hash);
const rc = await waitMined(provider, tx.hash);
if (rc.status !== 1) throw new Error("reverted: " + tx.hash);
console.log("confirmed in block", rc.blockNumber, "(status=0x1)");
await sleep(4000);

const spent = await c.spentAmount(); await sleep(1000);
const received = await c.receivedAmount(); await sleep(1000);
const status = await c.status();
console.log("progress: spent", ethers.formatUnits(spent, 6), "/ 100,000 USDT  status:", status);
console.log("received:", ethers.formatUnits(received, 18), "ABC locked in vault");

D.demo = {
  announcement: "We will use at least 100,000 USDC to repurchase ABC before August 31.",
  commitmentType: "BUYBACK",
  commitmentId: "1",
  commitment: VAULT,
  creator: wallet.address,
  deadline: 1789873657,
  sourceHash: "0x9eb5ae275f9e02d6607778fcc1821cc08e3a61607a08d60ef775adba31a8c2e7",
  termsHash: "0x4479e4266938aaf5f1094ace1006b9930346d023c74e3f08c380524f14a7c333",
  txs: {
    mint: null,
    create: "0x903e42c47387fcc6a2e53439db3adb798aa7e98458a4c6ed8b60a4d373cf2416",
    approve: "0x88ce9056c6d25c97a3543c25446f103c3d03670895984dc0690a43b57fbd40fb",
    fund: "0x8305e74110ee41a77963d80b3b5d4d6bc101a8d75acfe77525543901abd7cc1c",
    executeBuyback: "0x281e8f324d8a3b209e386f1d4137b52c8a4ce0001ae3a893cbae7fbad6c01a99",
    executeBuyback2: rc.hash,
  },
};
fs.writeFileSync(deploymentsPath, JSON.stringify(D, null, 2));
console.log("wrote demo record →", deploymentsPath);
