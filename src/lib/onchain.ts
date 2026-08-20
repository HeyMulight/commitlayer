import type { PublicClient } from "viem";
import { parseAbiItem, formatUnits } from "viem";
import { DEPLOYMENTS, REGISTRY_DEPLOYED, ZERO_ADDRESS } from "@/config";
import {
  BuybackCommitmentAbi,
  TokenLockCommitmentAbi,
  AirdropReserveAbi,
  MockERC20Abi,
} from "@/lib/contracts/abis";

export const COMMITMENT_TYPES = ["BUYBACK", "TOKEN_LOCK", "AIRDROP_RESERVE"] as const;
export type CommitmentType = (typeof COMMITMENT_TYPES)[number];

export const BUYBACK_STATUS = ["CREATED", "FUNDED", "IN_PROGRESS", "FULFILLED", "EXPIRED"] as const;

const createdEvent = parseAbiItem(
  "event CommitmentCreated(uint256 indexed id, uint8 indexed commitmentType, address indexed creator, address commitmentContract, bytes32 sourceHash, bytes32 termsHash, string sourceUri)"
);

// X Layer testnet RPCs cap eth_getLogs range (official: 100 blocks, drpc: 10k).
// Scan forward from the deploy block in adaptive windows so event reads always work.
const LOG_WINDOW = 9_000n;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function getLogsChunked(client: PublicClient, params: Record<string, unknown>): Promise<any[]> {
  const latest = await client.getBlockNumber();
  const startBlock = BigInt(DEPLOYMENTS.deployBlock ?? 0);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const out: any[] = [];
  let window = LOG_WINDOW;
  let from = startBlock;
  while (from <= latest) {
    const to = from + window - 1n > latest ? latest : from + window - 1n;
    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const logs = await client.getLogs({ ...(params as any), fromBlock: from, toBlock: to });
      out.push(...logs);
      from = to + 1n;
    } catch (e) {
      const msg = String((e as Error)?.message ?? e);
      if (window > 50n && /range|limit|exceed|max|block/i.test(msg)) {
        window = window / 4n;
        continue; // retry same range with a smaller window
      }
      throw e;
    }
  }
  return out;
}

export type RegistryEntry = {
  id: bigint;
  type: CommitmentType;
  creator: `0x${string}`;
  commitment: `0x${string}`;
  sourceHash: `0x${string}`;
  termsHash: `0x${string}`;
  sourceUri: string;
  txHash: `0x${string}`;
  blockNumber: bigint;
};

export async function listCommitments(client: PublicClient): Promise<RegistryEntry[]> {
  if (!REGISTRY_DEPLOYED) return [];
  try {
    const logs = await getLogsChunked(client, {
      address: DEPLOYMENTS.CommitmentRegistry,
      event: createdEvent,
    });
    return logs.map((l) => ({
      id: l.args.id!,
      type: COMMITMENT_TYPES[Number(l.args.commitmentType)],
      creator: l.args.creator!,
      commitment: l.args.commitmentContract!,
      sourceHash: l.args.sourceHash!,
      termsHash: l.args.termsHash!,
      sourceUri: l.args.sourceUri ?? "",
      txHash: l.transactionHash,
      blockNumber: l.blockNumber,
    }));
  } catch {
    return [];
  }
}

export type TokenMeta = { address: `0x${string}`; symbol: string; decimals: number };

export async function fetchTokenMeta(client: PublicClient, address: `0x${string}`): Promise<TokenMeta> {
  if (address === ZERO_ADDRESS) return { address, symbol: "???", decimals: 18 };
  try {
    const [symbol, decimals] = await Promise.all([
      client.readContract({ address, abi: MockERC20Abi, functionName: "symbol" }) as Promise<string>,
      client.readContract({ address, abi: MockERC20Abi, functionName: "decimals" }) as Promise<number>,
    ]);
    return { address, symbol, decimals: Number(decimals) };
  } catch {
    return { address, symbol: "ERC20", decimals: 18 };
  }
}

export type BuybackState = {
  kind: "BUYBACK";
  creator: `0x${string}`;
  spendToken: `0x${string}`;
  targetToken: `0x${string}`;
  minimumSpend: bigint;
  deadline: bigint;
  swapAdapter: `0x${string}`;
  fundedAmount: bigint;
  spentAmount: bigint;
  receivedAmount: bigint;
  remaining: bigint;
  status: (typeof BUYBACK_STATUS)[number];
  sourceHash: `0x${string}`;
  termsHash: `0x${string}`;
};

export async function fetchBuyback(client: PublicClient, addr: `0x${string}`): Promise<BuybackState> {
  const abi = BuybackCommitmentAbi;
  const read = (functionName: string) =>
    client.readContract({ address: addr, abi, functionName: functionName as never });
  const [creator, spendToken, targetToken, minimumSpend, deadline, swapAdapter, fundedAmount, spentAmount, receivedAmount, remaining, status, sourceHash, termsHash] =
    await Promise.all([
      read("creator"), read("spendToken"), read("targetToken"), read("minimumSpend"),
      read("deadline"), read("swapAdapter"), read("fundedAmount"), read("spentAmount"),
      read("receivedAmount"), read("remainingToSpend"), read("status"), read("sourceHash"), read("termsHash"),
    ]);
  return {
    kind: "BUYBACK",
    creator: creator as `0x${string}`,
    spendToken: spendToken as `0x${string}`,
    targetToken: targetToken as `0x${string}`,
    minimumSpend: minimumSpend as bigint,
    deadline: deadline as bigint,
    swapAdapter: swapAdapter as `0x${string}`,
    fundedAmount: fundedAmount as bigint,
    spentAmount: spentAmount as bigint,
    receivedAmount: receivedAmount as bigint,
    remaining: remaining as bigint,
    status: BUYBACK_STATUS[Number(status)],
    sourceHash: sourceHash as `0x${string}`,
    termsHash: termsHash as `0x${string}`,
  };
}

export type LockState = {
  kind: "TOKEN_LOCK";
  creator: `0x${string}`;
  beneficiary: `0x${string}`;
  token: `0x${string}`;
  amount: bigint;
  unlockAt: bigint;
  fundedAmount: bigint;
  withdrawn: boolean;
  sourceHash: `0x${string}`;
  termsHash: `0x${string}`;
};

export async function fetchLock(client: PublicClient, addr: `0x${string}`): Promise<LockState> {
  const abi = TokenLockCommitmentAbi;
  const read = (functionName: string) =>
    client.readContract({ address: addr, abi, functionName: functionName as never });
  const [creator, beneficiary, token, amount, unlockAt, fundedAmount, withdrawn, sourceHash, termsHash] =
    await Promise.all([
      read("creator"), read("beneficiary"), read("token"), read("amount"),
      read("unlockAt"), read("fundedAmount"), read("withdrawn"), read("sourceHash"), read("termsHash"),
    ]);
  return {
    kind: "TOKEN_LOCK",
    creator: creator as `0x${string}`,
    beneficiary: beneficiary as `0x${string}`,
    token: token as `0x${string}`,
    amount: amount as bigint,
    unlockAt: unlockAt as bigint,
    fundedAmount: fundedAmount as bigint,
    withdrawn: withdrawn as boolean,
    sourceHash: sourceHash as `0x${string}`,
    termsHash: termsHash as `0x${string}`,
  };
}

export type AirdropState = {
  kind: "AIRDROP_RESERVE";
  creator: `0x${string}`;
  token: `0x${string}`;
  targetAmount: bigint;
  claimDeadline: bigint;
  reservedAmount: bigint;
  sourceHash: `0x${string}`;
  termsHash: `0x${string}`;
};

export async function fetchAirdrop(client: PublicClient, addr: `0x${string}`): Promise<AirdropState> {
  const abi = AirdropReserveAbi;
  const read = (functionName: string) =>
    client.readContract({ address: addr, abi, functionName: functionName as never });
  const [creator, token, targetAmount, claimDeadline, reservedAmount, sourceHash, termsHash] =
    await Promise.all([
      read("creator"), read("token"), read("targetAmount"), read("claimDeadline"),
      read("reservedAmount"), read("sourceHash"), read("termsHash"),
    ]);
  return {
    kind: "AIRDROP_RESERVE",
    creator: creator as `0x${string}`,
    token: token as `0x${string}`,
    targetAmount: targetAmount as bigint,
    claimDeadline: claimDeadline as bigint,
    reservedAmount: reservedAmount as bigint,
    sourceHash: sourceHash as `0x${string}`,
    termsHash: termsHash as `0x${string}`,
  };
}

export type AnyState = BuybackState | LockState | AirdropState;

export async function fetchCommitmentState(client: PublicClient, type: CommitmentType, addr: `0x${string}`): Promise<AnyState> {
  if (type === "BUYBACK") return fetchBuyback(client, addr);
  if (type === "TOKEN_LOCK") return fetchLock(client, addr);
  return fetchAirdrop(client, addr);
}

// ── Timeline events ────────────────────────────────────────────────────────
export type TimelineItem = {
  label: string;
  detail: string;
  txHash: `0x${string}`;
  blockNumber: bigint;
};

export async function fetchTimeline(client: PublicClient, type: CommitmentType, addr: `0x${string}`): Promise<TimelineItem[]> {
  const items: TimelineItem[] = [];
  try {
    if (type === "BUYBACK") {
      const funded = await getLogsChunked(client, {
        address: addr,
        event: parseAbiItem("event Funded(address indexed funder, uint256 amount, uint256 fundedAmount)"),
      });
      for (const l of funded)
        items.push({ label: "Funded", detail: `${formatUnits(l.args.amount!, 6)} spend token`, txHash: l.transactionHash, blockNumber: l.blockNumber });
      const exec = await getLogsChunked(client, {
        address: addr,
        event: parseAbiItem("event BuybackExecuted(uint256 spendAmount, uint256 receivedAmount, uint256 spentAmount, uint256 remainingToSpend)"),
      });
      for (const l of exec)
        items.push({ label: "Buyback executed", detail: `${formatUnits(l.args.spendAmount!, 6)} spent`, txHash: l.transactionHash, blockNumber: l.blockNumber });
    } else if (type === "TOKEN_LOCK") {
      const funded = await getLogsChunked(client, {
        address: addr,
        event: parseAbiItem("event Funded(address indexed funder, uint256 amount, uint256 fundedAmount)"),
      });
      for (const l of funded)
        items.push({ label: "Locked", detail: "tokens transferred to vault", txHash: l.transactionHash, blockNumber: l.blockNumber });
      const wd = await getLogsChunked(client, {
        address: addr,
        event: parseAbiItem("event Withdrawn(address indexed beneficiary, uint256 amount)"),
      });
      for (const l of wd)
        items.push({ label: "Withdrawn", detail: "beneficiary withdrew after unlock", txHash: l.transactionHash, blockNumber: l.blockNumber });
    } else {
      const funded = await getLogsChunked(client, {
        address: addr,
        event: parseAbiItem("event Funded(address indexed funder, uint256 amount, uint256 reservedAmount)"),
      });
      for (const l of funded)
        items.push({ label: "Reserved", detail: "airdrop reserve funded", txHash: l.transactionHash, blockNumber: l.blockNumber });
      const claimed = await getLogsChunked(client, {
        address: addr,
        event: parseAbiItem("event Claimed(address indexed account, uint256 amount)"),
      });
      for (const l of claimed)
        items.push({ label: "Claimed", detail: `${l.args.account}`, txHash: l.transactionHash, blockNumber: l.blockNumber });
    }
  } catch {
    // RPC may rate-limit log queries — return what we have
  }
  return items.sort((x, y) => Number(x.blockNumber - y.blockNumber));
}

// ── Local draft metadata (browser-only, per spec: drafts live client-side) ──
export type LocalMeta = {
  announcement: string;
  sourceUrl?: string;
  engine: string;
  termsJson: string;
  compiledAt: number;
  confirmedAt?: number;
  createTxHash?: string;
};

export function saveLocalMeta(addr: string, meta: LocalMeta) {
  try {
    localStorage.setItem(`commitlayer:meta:${addr.toLowerCase()}`, JSON.stringify(meta));
  } catch { /* ignore */ }
}

export function loadLocalMeta(addr: string): LocalMeta | null {
  try {
    const s = localStorage.getItem(`commitlayer:meta:${addr.toLowerCase()}`);
    return s ? (JSON.parse(s) as LocalMeta) : null;
  } catch {
    return null;
  }
}
