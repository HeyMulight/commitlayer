import { WagmiProvider, createConfig, http, fallback } from "wagmi";
import { injected } from "wagmi/connectors";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { xLayerTestnet } from "@/lib/chains/xlayer";

// Read RPCs: drpc allows wide eth_getLogs ranges (10k blocks); the official
// endpoints cap at 100 blocks, so they serve as fallback. Env override wins.
// Official endpoints per current OKX / X Layer docs:
//   https://testrpc.xlayer.tech/terigon
//   https://xlayertestrpc.okx.com/terigon
const envRpc = import.meta.env.VITE_XLAYER_TESTNET_RPC as string | undefined;
const readRpcs = Array.from(
  new Set(
    [
      envRpc,
      "https://xlayer-testnet.drpc.org",
      "https://testrpc.xlayer.tech/terigon",
      "https://xlayertestrpc.okx.com/terigon",
      "https://testrpc.xlayer.tech",
    ].filter(Boolean) as string[]
  )
);

// Standard EVM wallet connection (injected: OKX Wallet extension, MetaMask, …).
// We never custody keys; every funding action requires wallet confirmation.
export const wagmiConfig = createConfig({
  chains: [xLayerTestnet],
  connectors: [injected()],
  transports: {
    [xLayerTestnet.id]: fallback(readRpcs.map((u) => http(u))),
  },
  ssr: false,
});

const queryClient = new QueryClient();

export function Web3Provider({ children }: { children: ReactNode }) {
  return (
    <WagmiProvider config={wagmiConfig}>
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    </WagmiProvider>
  );
}
