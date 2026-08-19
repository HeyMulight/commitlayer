// Compile all contracts with solc-js and emit forge-style artifacts to foundry/out/.
// Usage: node scripts-node/compile.mjs
import solc from "solc";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const outDir = path.join(root, "out");

const sources = {};
function walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p);
    else if (e.name.endsWith(".sol")) {
      const rel = path.relative(root, p).split(path.sep).join("/");
      sources[rel] = { content: fs.readFileSync(p, "utf8") };
    }
  }
}
walk(path.join(root, "src"));

function findImports(importPath) {
  const candidates = [
    path.join(root, importPath),
    path.join(root, "node_modules", importPath),
    path.join(root, "node_modules", "@openzeppelin", "contracts", importPath.replace(/^@openzeppelin\/contracts\//, "")),
  ];
  // normalize @openzeppelin/contracts/... -> node_modules/@openzeppelin/contracts/...
  const oz = path.join(root, "node_modules", importPath);
  if (importPath.startsWith("@openzeppelin/")) candidates.unshift(oz);
  for (const c of candidates) {
    if (fs.existsSync(c)) return { contents: fs.readFileSync(c, "utf8") };
  }
  return { error: "File not found: " + importPath };
}

const input = {
  language: "Solidity",
  sources,
  settings: {
    optimizer: { enabled: true, runs: 200 },
    viaIR: true,
    // X Layer (Polygon CDK lineage) does not support Cancun opcodes — target Shanghai.
    evmVersion: "shanghai",
    outputSelection: { "*": { "*": ["abi", "evm.bytecode.object"] } },
  },
};

const output = JSON.parse(solc.compile(JSON.stringify(input), { import: findImports }));
let failed = false;
for (const e of output.errors || []) {
  console.error(e.severity.toUpperCase(), e.formattedMessage);
  if (e.severity === "error") failed = true;
}
if (failed) process.exit(1);

fs.mkdirSync(outDir, { recursive: true });
const written = [];
for (const [src, contracts] of Object.entries(output.contracts)) {
  for (const [name, c] of Object.entries(contracts)) {
    const artifact = {
      contractName: name,
      sourceName: src,
      abi: c.abi,
      bytecode: "0x" + c.evm.bytecode.object,
    };
    fs.writeFileSync(path.join(outDir, `${name}.json`), JSON.stringify(artifact, null, 2));
    written.push(name);
  }
}
console.log("Compiled OK:", written.join(", "));
