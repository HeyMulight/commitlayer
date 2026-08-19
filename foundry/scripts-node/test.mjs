// Behavioral test suite — mirrors foundry/test/*.t.sol using ganache + ethers v6.
// Run: NODE_PATH=/tmp/cmtools/node_modules node scripts-node/test.mjs
// (ganache is a dev-only local EVM; in CI install ganache as a devDependency.)
import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
let ganache;
try {
  ganache = require("ganache");
} catch {
  ganache = require("/tmp/cmtools/node_modules/ganache");
}
const { ethers } = require("ethers");

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const artifact = (name) =>
  JSON.parse(fs.readFileSync(path.join(root, "out", `${name}.json`), "utf8"));

let passed = 0,
  failed = 0;
const failures = [];
function ok(cond, label) {
  if (cond) {
    passed++;
    console.log("  PASS", label);
  } else {
    failed++;
    failures.push(label);
    console.log("  FAIL", label);
  }
}
async function expectRevert(promise, label, errSig) {
  try {
    await promise;
    ok(false, label + " (did not revert)");
  } catch (e) {
    if (!errSig) return ok(true, label);
    const sel = ethers.id(errSig.includes("(") ? errSig : errSig + "()").slice(0, 10).toLowerCase();
    const blob = JSON.stringify([e.data, e.info?.error?.data, e.error?.data, e.reason]).toLowerCase();
    ok(blob.includes(sel.slice(2)) || blob.includes(errSig.toLowerCase()), label);
  }
}

const u = (n, d = 6) => ethers.parseUnits(n, d);
const a = (n) => ethers.parseUnits(n, 18);

async function main() {
  const server = ganache.server({ chain: { chainId: 1952 }, logging: { quiet: true } });
  await server.listen(8545);
  const provider = new ethers.JsonRpcProvider("http://127.0.0.1:8545");
  const [deployer, creator, beneficiary, stranger, claimer1, claimer2] = await Promise.all(
    [0, 1, 2, 3, 4, 5].map((i) => provider.getSigner(i))
  );

  async function deploy(name, signer, ...args) {
    const art = artifact(name);
    const f = new ethers.ContractFactory(art.abi, art.bytecode, signer);
    const c = await f.deploy(...args);
    await c.waitForDeployment();
    return c;
  }
  const now = async () => (await provider.getBlock("latest")).timestamp;
  const timeTravel = async (secs) => {
    // ganache: increaseTime is relative to real clock, not latest block — use big buffers
    // and pass explicit gasLimit on post-travel txs to bypass stale estimateGas timestamps.
    await provider.send("evm_increaseTime", [secs]);
    await provider.send("evm_mine", []);
  };

  // ── Setup ────────────────────────────────────────────────────────────────
  console.log("\n== Setup ==");
  const usdt = await deploy("MockERC20", deployer, "Mock USDT", "USDT", 6);
  const abc = await deploy("MockERC20", deployer, "Mock ABC", "ABC", 18);
  // 100 USDT -> 1000 ABC:  rate = 1000e18 / 100e6 = 1e13
  const adapter = await deploy("MockSwapAdapter", deployer, 10_000_000_000_000n, 1n);
  const registry = await deploy("CommitmentRegistry", deployer);
  await (await abc.mint(await adapter.getAddress(), a("100000000"))).wait();
  ok(true, "deployed mocks, adapter, registry; seeded adapter ABC inventory");

  // ── BuybackCommitment ────────────────────────────────────────────────────
  console.log("\n== BuybackCommitment ==");
  const deadline = (await now()) + 86400;
  const sourceHash = ethers.keccak256(ethers.toUtf8Bytes("announcement"));
  const termsHash = ethers.keccak256(ethers.toUtf8Bytes("terms"));

  const tx = await registry
    .connect(creator)
    .createBuyback(
      await usdt.getAddress(),
      await abc.getAddress(),
      u("100000"),
      deadline,
      await adapter.getAddress(),
      sourceHash,
      termsHash,
      "https://example.com/announcement"
    );
  const receipt = await tx.wait();
  const ev = receipt.logs
    .map((l) => {
      try {
        return registry.interface.parseLog(l);
      } catch {
        return null;
      }
    })
    .find((e) => e && e.name === "CommitmentCreated");
  ok(!!ev, "CommitmentCreated event emitted");
  ok(ev.args.commitmentType === 0n, "event type = BUYBACK");
  ok(ev.args.sourceHash === sourceHash && ev.args.termsHash === termsHash, "event hashes match");
  ok(ev.args.sourceUri === "https://example.com/announcement", "sourceUri in event, not storage");
  const buyback = new ethers.Contract(ev.args.commitmentContract, artifact("BuybackCommitment").abi, provider);
  ok((await registry.commitmentCount()) === 1n, "commitmentCount = 1");
  const rec = await registry.getCommitment(0);
  ok(rec.creator === (await creator.getAddress()), "record creator correct");
  ok((await buyback.status()) === 0n, "status CREATED before funding");

  await (await usdt.mint(await creator.getAddress(), u("120000"))).wait();
  await (await usdt.connect(creator).approve(await buyback.getAddress(), u("100000"))).wait();
  await expectRevert(buyback.connect(creator).fund(0), "fund(0) reverts");
  const fundTx = await buyback.connect(creator).fund(u("100000"));
  const fundRc = await fundTx.wait();
  const fundEv = fundRc.logs
    .map((l) => {
      try {
        return buyback.interface.parseLog(l);
      } catch {
        return null;
      }
    })
    .find((e) => e && e.name === "Funded");
  ok(fundEv && fundEv.args.amount === u("100000"), "Funded event amount = 100k");
  ok((await usdt.balanceOf(await buyback.getAddress())) === u("100000"), "vault holds 100k USDT");
  ok((await buyback.status()) === 1n, "status FUNDED");

  await expectRevert(
    buyback.connect(stranger).executeBuyback(u("1000"), 0, "0x"),
    "executeBuyback by non-creator reverts",
    "Unauthorized"
  );
  await expectRevert(
    buyback.connect(creator).executeBuyback(u("100001"), 0, "0x"),
    "cannot spend > funded",
    "ExceedsUnspent(uint256,uint256)"
  );

  const execTx = await buyback.connect(creator).executeBuyback(u("25000"), a("249000"), "0x");
  const execRc = await execTx.wait();
  const execEv = execRc.logs
    .map((l) => {
      try {
        return buyback.interface.parseLog(l);
      } catch {
        return null;
      }
    })
    .find((e) => e && e.name === "BuybackExecuted");
  ok(execEv && execEv.args.spendAmount === u("25000"), "BuybackExecuted event spend = 25k");
  ok(execEv.args.receivedAmount === a("250000"), "received 250k ABC for 25k USDT");
  ok((await buyback.spentAmount()) === u("25000"), "spentAmount from real balance deltas");
  ok((await buyback.receivedAmount()) === a("250000"), "target tokens received & locked in vault");
  ok((await abc.balanceOf(await buyback.getAddress())) === a("250000"), "vault ABC balance = 250k");
  ok((await buyback.remainingToSpend()) === u("75000"), "remainingToSpend = 75k");
  ok((await buyback.status()) === 2n, "status IN_PROGRESS (25%)");

  await buyback.connect(creator).executeBuyback(u("75000"), 0, "0x");
  ok((await buyback.status()) === 3n, "status FULFILLED at 100%");
  ok((await buyback.remainingToSpend()) === 0n, "progress complete");

  // Rogue adapter cannot pull vault funds (no allowance was ever granted to it).
  const rogue = await deploy("MockSwapAdapter", stranger, 999n, 1n);
  await expectRevert(
    rogue.connect(stranger).swap(await usdt.getAddress(), await abc.getAddress(), u("1"), 0, "0x"),
    "unauthorized adapter rejected (no allowance from vault)"
  );

  // Deadline enforcement: a fresh commitment that expires.
  const shortDeadline = (await now()) + 60;
  const tx2 = await registry
    .connect(creator)
    .createBuyback(await usdt.getAddress(), await abc.getAddress(), u("10"), shortDeadline, await adapter.getAddress(), sourceHash, termsHash, "");
  const rc2 = await tx2.wait();
  const ev2 = rc2.logs
    .map((l) => {
      try {
        return registry.interface.parseLog(l);
      } catch {
        return null;
      }
    })
    .find((e) => e && e.name === "CommitmentCreated");
  const bb2 = new ethers.Contract(ev2.args.commitmentContract, artifact("BuybackCommitment").abi, provider);
  await (await usdt.connect(creator).approve(await bb2.getAddress(), u("10"))).wait();
  await (await buyback.connect(creator)).getAddress; // noop
  await (await bb2.connect(creator).fund(u("10"))).wait();
  await timeTravel(120);
  ok((await bb2.status()) === 4n, "status EXPIRED after deadline");
  await expectRevert(
    bb2.connect(creator).executeBuyback(u("1"), 0, "0x"),
    "cannot execute after deadline",
    "AfterDeadline"
  );
  await expectRevert(bb2.connect(stranger).withdrawSpendAfterDeadline(), "stranger cannot withdraw", "Unauthorized");
  await (await bb2.connect(creator).withdrawSpendAfterDeadline({ gasLimit: 300000n })).wait();
  ok((await usdt.balanceOf(await bb2.getAddress())) === 0n, "creator recovered unspent after deadline");

  // ── TokenLockCommitment ─────────────────────────────────────────────────
  console.log("\n== TokenLockCommitment ==");
  const unlockAt = (await now()) + 90 * 86400;
  const lockTx = await registry
    .connect(creator)
    .createTokenLock(await beneficiary.getAddress(), await abc.getAddress(), a("20000000"), unlockAt, sourceHash, termsHash, "");
  const lockRc = await lockTx.wait();
  const lockEv = lockRc.logs
    .map((l) => {
      try {
        return registry.interface.parseLog(l);
      } catch {
        return null;
      }
    })
    .find((e) => e && e.name === "CommitmentCreated");
  ok(lockEv.args.commitmentType === 1n, "event type = TOKEN_LOCK");
  const lock = new ethers.Contract(lockEv.args.commitmentContract, artifact("TokenLockCommitment").abi, provider);

  await (await abc.mint(await creator.getAddress(), a("20000000"))).wait();
  await (await abc.connect(creator).approve(await lock.getAddress(), a("20000000"))).wait();
  await (await lock.connect(creator).fund(a("20000000"))).wait();
  ok(await lock.isFullyFunded(), "lock fully funded 20M ABC");
  await expectRevert(lock.connect(beneficiary).withdraw(), "premature withdraw reverts", "NotUnlocked(uint256)");
  await timeTravel(90 * 86400 + 7200);
  await expectRevert(lock.connect(stranger).withdraw(), "unauthorized withdraw reverts", "Unauthorized");
  const balBefore = await abc.balanceOf(await beneficiary.getAddress());
  await (await lock.connect(beneficiary).withdraw({ gasLimit: 300000n })).wait();
  const balAfter = await abc.balanceOf(await beneficiary.getAddress());
  ok(balAfter - balBefore === a("20000000"), "beneficiary withdrew 20M after unlock");

  // ── AirdropReserve ──────────────────────────────────────────────────────
  console.log("\n== AirdropReserve ==");
  const claimDeadline = (await now()) + 86400;
  const airTx = await registry
    .connect(creator)
    .createAirdropReserve(await abc.getAddress(), a("500000"), claimDeadline, sourceHash, termsHash, "");
  const airRc = await airTx.wait();
  const airEv = airRc.logs
    .map((l) => {
      try {
        return registry.interface.parseLog(l);
      } catch {
        return null;
      }
    })
    .find((e) => e && e.name === "CommitmentCreated");
  ok(airEv.args.commitmentType === 2n, "event type = AIRDROP_RESERVE");
  const air = new ethers.Contract(airEv.args.commitmentContract, artifact("AirdropReserve").abi, provider);

  await (await abc.mint(await creator.getAddress(), a("500000"))).wait();
  await (await abc.connect(creator).approve(await air.getAddress(), a("500000"))).wait();
  await (await air.connect(creator).fund(a("500000"))).wait();
  ok(await air.isFullyFunded(), "reserve fully funded");
  ok((await abc.balanceOf(await air.getAddress())) === a("500000"), "500k ABC verifiably in contract");

  // 2-leaf merkle tree, OZ-compatible (sorted pairs, double-hashed leaves)
  const leaf = (addr, amt) =>
    ethers.keccak256(
      ethers.concat([ethers.keccak256(ethers.AbiCoder.defaultAbiCoder().encode(["address", "uint256"], [addr, amt]))])
    );
  const c1 = await claimer1.getAddress();
  const c2 = await claimer2.getAddress();
  const l1 = leaf(c1, a("1000"));
  const l2 = leaf(c2, a("2000"));
  const [lo, hi] = l1 < l2 ? [l1, l2] : [l2, l1];
  const rootHash = ethers.keccak256(ethers.concat([lo, hi]));
  await (await air.connect(creator).setMerkleRoot(rootHash)).wait();

  await expectRevert(air.connect(claimer1).claim(a("1000"), [l1]), "invalid proof reverts", "InvalidProof");
  await (await air.connect(claimer1).claim(a("1000"), [l2])).wait();
  ok((await abc.balanceOf(c1)) === a("1000"), "valid claim transferred 1000 ABC");
  await expectRevert(air.connect(claimer1).claim(a("1000"), [l2]), "double claim reverts", "AlreadyClaimed");
  await timeTravel(86400 + 7200);
  await expectRevert(air.connect(claimer2).claim(a("2000"), [l1]), "post-deadline claim reverts", "ClaimDeadlinePassed");
  await (await air.connect(creator).withdrawUnclaimed({ gasLimit: 300000n })).wait();
  ok((await abc.balanceOf(await air.getAddress())) === 0n, "unclaimed withdrawn after deadline");

  // ── Summary ─────────────────────────────────────────────────────────────
  console.log(`\n${passed} passed, ${failed} failed`);
  if (failures.length) console.log("Failures:", failures);
  await server.close();
  process.exit(failed ? 1 : 0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
