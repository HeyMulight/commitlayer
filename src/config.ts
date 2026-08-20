// Single place for product-level configuration.
// The project name is a working title — change it here only.
import deployments from "../deployments/xlayer-testnet.json";

export const APP_NAME = "CommitLayer";
export const APP_TAGLINE = "Promises are cheap. Fund them.";

export const DEMO_MODE = (import.meta.env.VITE_DEMO_MODE ?? "true") !== "false";

export const ZERO_ADDRESS = "0x0000000000000000000000000000000000000000" as const;

export const DEPLOYMENTS = deployments as {
  network: string;
  chainId: number;
  explorer: string;
  deployedAt: string | null;
  deployer: string | null;
  deployBlock?: number;
  CommitmentRegistry: `0x${string}`;
  MockUSDT: `0x${string}`;
  MockABC: `0x${string}`;
  MockSwapAdapter: `0x${string}`;
};

export const REGISTRY_DEPLOYED = DEPLOYMENTS.CommitmentRegistry !== ZERO_ADDRESS;
export const DEMO_TOKENS_DEPLOYED =
  DEPLOYMENTS.MockUSDT !== ZERO_ADDRESS && DEPLOYMENTS.MockABC !== ZERO_ADDRESS;

export const SAMPLE_ANNOUNCEMENT =
  "We will use at least 100,000 USDC to repurchase ABC before August 31.";
