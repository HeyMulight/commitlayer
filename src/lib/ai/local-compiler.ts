// Deterministic fallback commitment compiler.
//
// Used when no server-side AI provider is configured (AI_API_KEY unset) or the
// /api/compile endpoint is unreachable. It applies strict, conservative rules:
// it NEVER invents token addresses, amounts, or deadlines, and prefers
// UNSUPPORTED / needsClarification over guessing.
//
// The UI must label results from this engine as deterministic, not LLM output.
import { keccak256, toBytes } from "viem";
import type { CommitmentDraft, CompileInput } from "./schema";

const MONTHS: Record<string, number> = {
  january: 0, february: 1, march: 2, april: 3, may: 4, june: 5,
  july: 6, august: 7, september: 8, october: 9, november: 10, december: 11,
  jan: 0, feb: 1, mar: 2, apr: 3, jun: 5, jul: 6, aug: 7, sep: 8, sept: 8, oct: 9, nov: 10, dec: 11,
};

function parseHumanAmount(raw: string, suffix?: string): string | undefined {
  const n = parseFloat(raw.replace(/,/g, ""));
  if (!isFinite(n)) return undefined;
  const mul = suffix ? { k: 1e3, m: 1e6, b: 1e9 }[suffix.toLowerCase() as "k" | "m" | "b"] : 1;
  const v = n * mul;
  return String(Math.round(v));
}

function findAmountToken(text: string): { amount?: string; symbol?: string } {
  // "100,000 USDC" | "20M ABC" | "$100,000" | "500K $ABC"
  const m =
    text.match(/([\d][\d,]*(?:\.\d+)?)\s*([KMB])?\s*\$?([A-Za-z]{2,10})\b/) ||
    text.match(/\$\s*([\d][\d,]*(?:\.\d+)?)\s*([KMB])?\b/);
  if (!m) return {};
  return { amount: parseHumanAmount(m[1], m[2]), symbol: m[3]?.toUpperCase() };
}

function findDeadline(text: string, publishedAt?: string): { deadline?: string; relativeMissing: boolean } {
  const base = publishedAt ? new Date(publishedAt) : undefined;
  const baseValid = base && !isNaN(base.getTime());

  // ISO: 2026-08-31
  const iso = text.match(/\b(20\d{2})-(\d{2})-(\d{2})\b/);
  if (iso) return { deadline: new Date(Date.UTC(+iso[1], +iso[2] - 1, +iso[3], 23, 59, 59)).toISOString(), relativeMissing: false };

  // "before|by|until August 31(, 2026)?"
  const md = text.match(/(?:before|by|until|no later than)\s+([A-Za-z]+)\s+(\d{1,2})(?:st|nd|rd|th)?(?:,?\s*(20\d{2}))?/i);
  if (md) {
    const month = MONTHS[md[1].toLowerCase()];
    if (month !== undefined) {
      const day = parseInt(md[2], 10);
      let year = md[3] ? +md[3] : undefined;
      if (!year && baseValid) {
        year = base!.getUTCFullYear();
        if (new Date(Date.UTC(year, month, day)) < base!) year += 1; // upcoming occurrence
      }
      if (!year) year = new Date().getUTCFullYear();
      return { deadline: new Date(Date.UTC(year, month, day, 23, 59, 59)).toISOString(), relativeMissing: false };
    }
  }

  // relative dates need publishedAt
  if (/end of (the|this) month/i.test(text)) {
    if (!baseValid) return { relativeMissing: true };
    const d = new Date(Date.UTC(base!.getUTCFullYear(), base!.getUTCMonth() + 1, 0, 23, 59, 59));
    return { deadline: d.toISOString(), relativeMissing: false };
  }
  if (/next month/i.test(text)) {
    if (!baseValid) return { relativeMissing: true };
    const d = new Date(Date.UTC(base!.getUTCFullYear(), base!.getUTCMonth() + 2, 0, 23, 59, 59));
    return { deadline: d.toISOString(), relativeMissing: false };
  }
  if (/\b(soon|later|in the future|shortly)\b/i.test(text)) return { relativeMissing: true };
  return { relativeMissing: false };
}

function baseDraft(input: CompileInput): CommitmentDraft {
  return {
    schemaVersion: "1.0",
    sourceText: input.announcement,
    sourceUrl: input.sourceUrl || undefined,
    sourceHash: keccak256(toBytes(input.announcement)),
    type: "UNSUPPORTED",
    confidence: 0,
    fullyVerifiableOnchain: false,
    needsClarification: false,
    clarificationQuestions: [],
    explanation: "",
  };
}

export function compileLocally(input: CompileInput): CommitmentDraft {
  const text = input.announcement.trim();
  const lower = text.toLowerCase();
  const draft = baseDraft(input);

  if (!text) {
    draft.explanation = "Empty announcement.";
    return draft;
  }

  // Hedged / non-committal language — never compile.
  if (/\b(we\s+)?(may|might|could)\s+(consider|explore|look\s+into|evaluate)\b/i.test(text)) {
    draft.type = "UNSUPPORTED";
    draft.confidence = 0.15;
    draft.explanation =
      "Hedged language ('may consider') is not an explicit commitment. Nothing to compile.";
    return draft;
  }

  // ── BUYBACK ──────────────────────────────────────────────────────────────
  if (/buy[\s-]?back|repurchase/i.test(lower)) {
    draft.type = "BUYBACK";
    const { amount, symbol } = findAmountToken(text);
    // target token: symbol following "repurchase" / "buy back" / "buyback of"
    const SYMBOL_STOPLIST = new Set(["tokens", "token", "our", "the", "them", "it"]);
    const rawTarget = text.match(/(?:repurchase|buy[\s-]?back(?:\s+of)?)\s+\$?([A-Za-z]{2,10})\b/i)?.[1];
    const targetSymbol = rawTarget && !SYMBOL_STOPLIST.has(rawTarget.toLowerCase()) ? rawTarget.toUpperCase() : undefined;
    const { deadline, relativeMissing } = findDeadline(text, input.publishedAt);

    draft.buyback = {
      spendAssetSymbol: symbol,
      minimumSpend: amount,
      targetAssetSymbol: targetSymbol,
      deadline,
    };
    const missing: string[] = [];
    if (!amount) missing.push("Spend amount (e.g. 100,000 USDC)");
    if (!targetSymbol) missing.push("Target token symbol");
    if (!deadline) missing.push(relativeMissing ? "Deadline (relative date needs a publishedAt date)" : "Deadline");
    missing.push("Spend token contract address");
    missing.push("Target token contract address");

    draft.needsClarification = missing.length > 0;
    draft.clarificationQuestions = missing;
    draft.fullyVerifiableOnchain = !!amount && !!deadline && !!targetSymbol;
    draft.confidence = amount && deadline && targetSymbol ? 0.92 : 0.45;
    draft.explanation = amount && deadline && targetSymbol
      ? "Explicit buyback commitment found: spend a minimum amount of one asset to repurchase another before a deadline. Fully enforceable onchain."
      : "Buyback intent detected, but required execution fields are missing. Nothing was invented — please confirm the missing fields.";
    return draft;
  }

  // ── TOKEN LOCK ───────────────────────────────────────────────────────────
  if (/\block(?:ed|ing)?\b/i.test(lower) && /\b\d/.test(text)) {
    draft.type = "TOKEN_LOCK";
    const { amount, symbol } = findAmountToken(text);
    const durM = text.match(/(\d+)\s*days?\b/i);
    const durationSeconds = durM ? parseInt(durM[1], 10) * 86400 : undefined;
    const { deadline } = findDeadline(text, input.publishedAt);

    draft.tokenLock = {
      assetSymbol: symbol,
      amount,
      durationSeconds,
      unlockAt: deadline,
    };
    const missing: string[] = [];
    if (!amount) missing.push("Lock amount");
    if (!symbol) missing.push("Asset symbol");
    if (!durationSeconds && !deadline) missing.push("Lock duration or unlock date");
    missing.push("Token contract address");

    draft.needsClarification = missing.length > 0;
    draft.clarificationQuestions = missing;
    draft.fullyVerifiableOnchain = !!amount && !!(durationSeconds || deadline);
    draft.confidence = amount && (durationSeconds || deadline) ? 0.9 : 0.4;
    draft.explanation =
      "Token lock commitment found. Tokens are transferred into a vault contract and cannot be withdrawn before unlockAt — enforcement is purely onchain.";
    return draft;
  }

  // ── AIRDROP RESERVE ──────────────────────────────────────────────────────
  if (/airdrop|allocat(ed|ion)|distribut(e|ion)/i.test(lower) && /\d/.test(text)) {
    draft.type = "AIRDROP_RESERVE";
    const { amount, symbol } = findAmountToken(text);
    const { deadline } = findDeadline(text, input.publishedAt);

    draft.airdrop = {
      assetSymbol: symbol,
      amount,
      distributionDeadline: deadline,
    };
    const missing: string[] = [];
    if (!amount) missing.push("Reserve amount");
    if (!symbol) missing.push("Asset symbol");
    if (!deadline) missing.push("Distribution deadline");
    missing.push("Token contract address");

    draft.needsClarification = missing.length > 0;
    draft.clarificationQuestions = missing;
    draft.fullyVerifiableOnchain = !!amount;
    draft.confidence = amount ? 0.85 : 0.4;
    draft.explanation =
      "Airdrop reserve commitment found. Tokens are verifiably reserved in a vault contract; distribution can later be proven with a Merkle root.";
    return draft;
  }

  // ── UNSUPPORTED ──────────────────────────────────────────────────────────
  draft.type = "UNSUPPORTED";
  draft.confidence = 0.9;
  draft.explanation =
    "No explicit, onchain-enforceable commitment found (no buyback, token lock, or airdrop reserve with concrete terms). Vague statements are not compiled.";
  return draft;
}
