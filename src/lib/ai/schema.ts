import { z } from "zod";

export const commitmentDraftSchema = z.object({
  schemaVersion: z.literal("1.0"),
  sourceText: z.string(),
  sourceUrl: z.string().optional(),
  sourceHash: z.string(),
  type: z.enum(["BUYBACK", "TOKEN_LOCK", "AIRDROP_RESERVE", "UNSUPPORTED"]),
  confidence: z.number().min(0).max(1),
  fullyVerifiableOnchain: z.boolean(),
  needsClarification: z.boolean(),
  clarificationQuestions: z.array(z.string()),
  explanation: z.string(),
  buyback: z
    .object({
      spendAssetSymbol: z.string().optional(),
      spendAssetAddress: z.string().optional(),
      minimumSpend: z.string().optional(),
      targetAssetSymbol: z.string().optional(),
      targetAssetAddress: z.string().optional(),
      deadline: z.string().optional(),
    })
    .optional(),
  tokenLock: z
    .object({
      assetSymbol: z.string().optional(),
      assetAddress: z.string().optional(),
      amount: z.string().optional(),
      durationSeconds: z.number().optional(),
      unlockAt: z.string().optional(),
    })
    .optional(),
  airdrop: z
    .object({
      assetSymbol: z.string().optional(),
      assetAddress: z.string().optional(),
      amount: z.string().optional(),
      distributionDeadline: z.string().optional(),
    })
    .optional(),
});

export type CommitmentDraft = z.infer<typeof commitmentDraftSchema>;

export type CompileInput = {
  announcement: string;
  sourceUrl?: string;
  publishedAt?: string;
};

export type CompileResult = {
  draft: CommitmentDraft;
  engine: "server-llm" | "local-deterministic";
};
