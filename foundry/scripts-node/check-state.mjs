import { JsonRpcProvider, Contract, formatUnits } from "ethers";

const RPCS = [process.env.XLAYER_TESTNET_RPC, "https://xlayer-testnet.drpc.org", "https://testrpc.xlayer.tech/terigon"].filter(Boolean);
const REGISTRY = "0xb527F961c24A73b7deb11aa397b83dC0541da410";
const USDT = "0x19b13Fb665c2740616B19badeaA951438F3973A9";
const DEPLOYER = "0xdc885E8f49B8F12a9bEd10df03942bEe05eEAF70";

const REGISTRY_ABI = [
  "function commitmentCount() view returns (uint256)",
  "function getCommitment(uint256) view returns (tuple(uint256 id, uint8 commitmentType, address creator, address commitmentContract, bytes32 sourceHash, bytes32 termsHash, uint256 createdAt))",
];
const USDT_ABI = ["function balanceOf(address) view returns (uint256)"];
const VAULT_ABI = [
  "function minimumSpend() view returns (uint256)",
  "function fundedAmount() view returns (uint256)",
  "function spentAmount() view returns (uint256)",
  "function status() view returns (uint8)",
];

const sleep = (ms) => new Promise(r => setTimeout(r, ms));

for (const rpc of RPCS) {
  try {
    const p = new JsonRpcProvider(rpc, 1952, { staticNetwork: true });
    p.pollingInterval = 4000;
    const net = await p.getNetwork();
    const reg = new Contract(REGISTRY, REGISTRY_ABI, p);
    const usdt = new Contract(USDT, USDT_ABI, p);
    const count = await reg.commitmentCount();
    await sleep(500);
    const bal = await usdt.balanceOf(DEPLOYER);
    console.log(`RPC ${rpc} OK | chainId=${net.chainId} | commitmentCount=${count} | deployer USDT=${formatUnits(bal, 6)}`);
    for (let i = 0n; i < count; i++) {
      const rec = await reg.getCommitment(i); await sleep(400);
      const addr = rec.commitmentContract;
      const v = new Contract(addr, VAULT_ABI, p);
      const total = await v.minimumSpend(); await sleep(400);
      const funded = await v.fundedAmount(); await sleep(400);
      const spent = await v.spentAmount(); await sleep(400);
      const status = await v.status();
      console.log(`  #${i} type=${rec.commitmentType} ${addr}`);
      console.log(`     total=${formatUnits(total, 6)} funded=${formatUnits(funded, 6)} spent=${formatUnits(spent, 6)} status=${status}`);
    }
    process.exit(0);
  } catch (e) {
    console.log(`RPC ${rpc} failed: ${e.message}`);
  }
}
process.exit(1);
