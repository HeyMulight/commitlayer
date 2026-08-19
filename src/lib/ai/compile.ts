import { commitmentDraftSchema, type CompileInput, type CompileResult } from "./schema";
import { compileLocally } from "./local-compiler";

// Compile an announcement into a CommitmentDraft.
//
// Priority:
//   1. POST /api/compile — server-side LLM (AI_API_KEY/AI_MODEL/AI_BASE_URL).
//      Keys never reach the browser.
//   2. Deterministic local compiler — conservative, rule-based, clearly labeled.
//
// Every result is validated against the zod schema; invalid LLM output falls
// back to the deterministic compiler.
export async function compileAnnouncement(input: CompileInput): Promise<CompileResult> {
  try {
    const res = await fetch("/api/compile", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
      signal: AbortSignal.timeout(30_000),
    });
    if (res.ok) {
      const json = await res.json();
      const parsed = commitmentDraftSchema.safeParse(json.draft);
      if (parsed.success) return { draft: parsed.data, engine: "server-llm" };
      console.warn("server draft failed schema validation, falling back to local compiler");
    }
  } catch {
    // no server (static deployment) — deterministic fallback below
  }
  return { draft: compileLocally(input), engine: "local-deterministic" };
}
