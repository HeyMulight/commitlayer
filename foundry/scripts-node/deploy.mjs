// Deploy CommitLayer contracts to X Layer Testnet without Foundry.
// Usage:
//   PRIVATE_KEY=0x... XLAYER_TESTNET_RPC=https://testrpc.xlayer.tech/terigon node scripts-node/deploy.mjs
// Requires: compiled artifacts in foundry/out/ (node scripts-node/compile.mjs first)
// Writes: ../deployments/xlayer-testnet.json
import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const { ethers } = require("ethers");

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const artifact = (n) => JSON.parse(fs.readFileSync(path.join(root, "out", `${n}.json`), "utf8"));

const pk = process.env.PRIVATE_KEY;
if (!pk) {
  console.error("PRIVATE_KEY env required (testnet key with test OKB for gas).");
  process.exit(1);
}
const rpc = process.env.XLAYER_TESTNET_RPC || "https://testrpc.xlayer.tech/terigon";

async function main() {
  const provider = new ethers.JsonRpcProvider(rpc, 1952);
  const wallet = new ethers.Wallet(pk, provider);
  console.log("deployer:", wallet.address);
  const net = await provider.getNetwork();
  if (Number(net.chainId) !== 1952) {
    console.error("RPC chain id is", net.chainId, "— expected X Layer Testnet 1952. Aborting.");
    process.exit(1);
  }
  const bal = await provider.getBalance(wallet.address);
  console.log("OKB balance:", ethers.formatEther(bal));

  async function deploy(name, ...args) {
    const art = artifact(name);
    const f = new ethers.ContractFactory(art.abi, art.bytecode, wallet);
    const c = await f.deploy(...args);
    const tx = c.deploymentTransaction();
    console.log(`deploy ${name} tx: ${tx.hash}`);
    await c.waitForDeployment();
    const addr = await c.getAddress();
    const receipt = await provider.getTransactionReceipt(tx.hash);
    console.log(`${name}: ${addr}`);
    return { contract: c, addr, txHash: tx.hash, block: receipt?.blockNumber ?? null };
  }

  const registry = await deploy("CommitmentRegistry");
  const usdt = await deploy("MockERC20", "Mock USDT", "USDT", 6);
  const abc = await deploy("MockERC20", "Mock ABC", "ABC", 18);
  const adapter = await deploy("MockSwapAdapter", 10_000_000_000_000n, 1n);
  const seedTx = await abc.contract.mint(adapter.addr, ethers.parseUnits("100000000", 18));
  await seedTx.wait();
  console.log("adapter ABC inventory seeded:", seedTx.hash);

  const out = {
    network: "xlayer-testnet",
    chainId: 1952,
    explorer: "https://www.oklink.com/xlayer-test",
    deployedAt: new Date().toISOString(),
    deployer: wallet.address,
    deployBlock: registry.block,
    CommitmentRegistry: registry.addr,
    MockUSDT: usdt.addr,
    MockABC: abc.addr,
    MockSwapAdapter: adapter.addr,
    deployTxs: {
      CommitmentRegistry: registry.txHash,
      MockUSDT: usdt.txHash,
      MockABC: abc.txHash,
      MockSwapAdapter: adapter.txHash,
      seedAdapterInventory: seedTx.hash,
    },
    note: "X Layer Testnet demo assets — no real value. MockSwapAdapter is a demo router, NOT OKX DEX.",
  };
  const outPath = path.join(root, "..", "deployments", "xlayer-testnet.json");
  fs.writeFileSync(outPath, JSON.stringify(out, null, 2));
  console.log("wrote", outPath);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
