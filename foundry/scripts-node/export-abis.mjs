// Export contract ABIs from foundry/out/ into the frontend as a typed module.
// Usage: node scripts-node/export-abis.mjs   (run after compile.mjs)
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const names = [
  "CommitmentRegistry",
  "BuybackCommitment",
  "TokenLockCommitment",
  "AirdropReserve",
  "MockERC20",
  "MockSwapAdapter",
];
let out = "// Auto-generated from foundry/out — regenerate with: node scripts-node/export-abis.mjs\n";
for (const n of names) {
  const a = JSON.parse(fs.readFileSync(path.join(root, "out", `${n}.json`), "utf8"));
  out += `export const ${n}Abi = ${JSON.stringify(a.abi)} as const;\n\n`;
}
const target = path.join(root, "..", "src", "lib", "contracts", "abis.ts");
fs.writeFileSync(target, out);
console.log("wrote", target);
