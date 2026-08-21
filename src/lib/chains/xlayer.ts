import { defineChain } from "viem";

// X Layer Testnet (Terigon) — chain id 1952, gas token OKB.
// Official RPC endpoints per current OKX / X Layer docs (Aug 2026):
//   https://testrpc.xlayer.tech/terigon
//   https://xlayertestrpc.okx.com/terigon
// Legacy chain id 195 is the retired testnet. Always confirm against official
// OKX / X Layer docs before mainnet work.
const rpc =
  (import.meta.env.VITE_XLAYER_TESTNET_RPC as string | undefined) ||
  "https://testrpc.xlayer.tech/terigon";

export const XLAYER_TESTNET_RPC = rpc;
export const XLAYER_EXPLORER = "https://www.oklink.com/xlayer-test";

export const xLayerTestnet = defineChain({
  id: 1952,
  name: "X Layer Testnet",
  nativeCurrency: { name: "OKB", symbol: "OKB", decimals: 18 },
  rpcUrls: {
    default: {
      http: [
        rpc,
        "https://testrpc.xlayer.tech/terigon",
        "https://xlayertestrpc.okx.com/terigon",
        "https://xlayer-testnet.drpc.org",
      ],
    },
  },
  blockExplorers: {
    default: { name: "OKLink", url: XLAYER_EXPLORER },
  },
  testnet: true,
});

// X Layer Mainnet — reserved for the OKX DEX adapter roadmap. Not used in the MVP.
export const xLayerMainnet = defineChain({
  id: 196,
  name: "X Layer",
  nativeCurrency: { name: "OKB", symbol: "OKB", decimals: 18 },
  rpcUrls: { default: { http: ["https://rpc.xlayer.tech"] } },
  blockExplorers: { default: { name: "OKLink", url: "https://www.oklink.com/xlayer" } },
});

export const txUrl = (hash: string) => `${XLAYER_EXPLORER}/tx/${hash}`;
export const addressUrl = (addr: string) => `${XLAYER_EXPLORER}/address/${addr}`;
