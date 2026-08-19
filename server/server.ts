// Optional standalone server: serves the built frontend (dist/) and exposes
// POST /api/compile — the server-side AI compiler endpoint.
//
//   npm run build
//   npx tsx server/server.ts
//
// Env:
//   AI_API_KEY   — OpenAI-compatible API key (never exposed to the browser)
//   AI_MODEL     — e.g. "gpt-4o-mini", "moonshot-v1-8k", …
//   AI_BASE_URL  — e.g. "https://api.openai.com/v1"
//   PORT         — default 3000
//
// Without AI_API_KEY the endpoint uses the same deterministic rule-based
// compiler that ships in the frontend, and says so in its response.
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { keccak256, toBytes } from "viem";
import { commitmentDraftSchema, type CompileInput } from "../src/lib/ai/schema";
import { COMMITMENT_COMPILER_SYSTEM_PROMPT } from "../src/lib/ai/commitment-compiler-prompt";
import { compileLocally } from "../src/lib/ai/local-compiler";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dist = path.join(root, "dist");
const PORT = Number(process.env.PORT || 3000);

const MIME: Record<string, string> = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".css": "text/css",
  ".json": "application/json",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
};

async function compileWithLLM(input: CompileInput) {
  const key = process.env.AI_API_KEY;
  const model = process.env.AI_MODEL;
  const baseUrl = process.env.AI_BASE_URL;
  if (!key || !model || !baseUrl) return null;

  const res = await fetch(`${baseUrl.replace(/\/$/, "")}/chat/completions`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
    body: JSON.stringify({
      model,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: COMMITMENT_COMPILER_SYSTEM_PROMPT },
        {
          role: "user",
          content: JSON.stringify({
            announcement: input.announcement,
            sourceUrl: input.sourceUrl ?? null,
            publishedAt: input.publishedAt ?? null,
          }),
        },
      ],
      temperature: 0,
    }),
    signal: AbortSignal.timeout(25_000),
  });
  if (!res.ok) throw new Error(`AI provider HTTP ${res.status}`);
  const data = (await res.json()) as { choices?: { message?: { content?: string } }[] };
  const content = data.choices?.[0]?.message?.content;
  if (!content) throw new Error("empty AI response");

  const parsed = JSON.parse(content) as Record<string, unknown>;
  parsed.sourceText = input.announcement;
  parsed.sourceHash = keccak256(toBytes(input.announcement));
  if (input.sourceUrl) parsed.sourceUrl = input.sourceUrl;

  const validated = commitmentDraftSchema.safeParse(parsed);
  if (!validated.success) throw new Error("AI output failed schema validation");
  return validated.data;
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url ?? "/", "http://localhost");

  if (url.pathname === "/api/compile" && req.method === "POST") {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", async () => {
      try {
        const input = JSON.parse(body) as CompileInput;
        if (!input.announcement || typeof input.announcement !== "string") {
          res.writeHead(400, { "Content-Type": "application/json" });
          res.end(JSON.stringify({ error: "announcement is required" }));
          return;
        }
        try {
          const draft = await compileWithLLM(input);
          if (draft) {
            res.writeHead(200, { "Content-Type": "application/json" });
            res.end(JSON.stringify({ draft, engine: "server-llm" }));
            return;
          }
        } catch (e) {
          console.error("[compile] LLM failed, using deterministic fallback:", (e as Error).message);
        }
        const draft = compileLocally(input);
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ draft, engine: "local-deterministic" }));
      } catch {
        res.writeHead(400, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ error: "invalid JSON body" }));
      }
    });
    return;
  }

  if (url.pathname === "/api/health") {
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ ok: true, ai: !!process.env.AI_API_KEY }));
    return;
  }

  // static
  let p = path.join(dist, url.pathname === "/" ? "index.html" : url.pathname);
  if (!p.startsWith(dist) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) {
    p = path.join(dist, "index.html"); // SPA fallback
  }
  if (!fs.existsSync(p)) {
    res.writeHead(404);
    res.end("not found — run npm run build first");
    return;
  }
  res.writeHead(200, { "Content-Type": MIME[path.extname(p)] ?? "application/octet-stream" });
  fs.createReadStream(p).pipe(res);
});

server.listen(PORT, () => {
  console.log(`CommitLayer server on http://localhost:${PORT}`);
  console.log(`AI provider: ${process.env.AI_API_KEY ? "configured (" + process.env.AI_MODEL + ")" : "NOT configured — deterministic compiler active"}`);
});
