import { keccak256, toBytes } from "viem";
import type { CommitmentDraft } from "./ai/schema";

// Canonical terms: stable field order, keccak256 of the serialized form.
// Any user edit in the confirmation step must recompute termsHash.

export type BuybackTerms = {
  version: "1";
  type: "BUYBACK";
  creator: `0x${string}`;
  spendToken: `0x${string}`;
  targetToken: `0x${string}`;
  minimumSpend: string; // raw units (uint256)
  deadline: number; // unix seconds
  sourceHash: `0x${string}`;
};

export type TokenLockTerms = {
  version: "1";
  type: "TOKEN_LOCK";
  creator: `0x${string}`;
  beneficiary: `0x${string}`;
  token: `0x${string}`;
  amount: string;
  unlockAt: number;
  sourceHash: `0x${string}`;
};

export type AirdropTerms = {
  version: "1";
  type: "AIRDROP_RESERVE";
  creator: `0x${string}`;
  token: `0x${string}`;
  amount: string;
  claimDeadline: number;
  sourceHash: `0x${string}`;
};

export type CanonicalTerms = BuybackTerms | TokenLockTerms | AirdropTerms;

function stableStringify(v: unknown): string {
  if (v === null || typeof v !== "object") return JSON.stringify(v);
  if (Array.isArray(v)) return "[" + v.map(stableStringify).join(",") + "]";
  const o = v as Record<string, unknown>;
  return (
    "{" +
    Object.keys(o)
      .sort()
      .map((k) => JSON.stringify(k) + ":" + stableStringify(o[k]))
      .join(",") +
    "}"
  );
}

export function sourceHashOf(text: string): `0x${string}` {
  return keccak256(toBytes(text));
}

export function termsHashOf(terms: CanonicalTerms): `0x${string}` {
  return keccak256(toBytes(stableStringify(terms)));
}

export { stableStringify };

export function draftSummary(d: CommitmentDraft): string {
  if (d.type === "BUYBACK" && d.buyback)
    return `${d.buyback.minimumSpend ?? "?"} ${d.buyback.spendAssetSymbol ?? "?"} → buy ${d.buyback.targetAssetSymbol ?? "?"}`;
  if (d.type === "TOKEN_LOCK" && d.tokenLock)
    return `lock ${d.tokenLock.amount ?? "?"} ${d.tokenLock.assetSymbol ?? "?"}`;
  if (d.type === "AIRDROP_RESERVE" && d.airdrop)
    return `reserve ${d.airdrop.amount ?? "?"} ${d.airdrop.assetSymbol ?? "?"}`;
  return "unsupported";
}
