import { useState } from "react";
import { useParams, Link } from "react-router";
import { useAccount, usePublicClient } from "wagmi";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { formatUnits, parseUnits, isAddress } from "viem";
import {
  listCommitments,
  fetchCommitmentState,
  fetchTimeline,
  fetchTokenMeta,
  loadLocalMeta,
  type BuybackState,
  type LockState,
  type AirdropState,
} from "@/lib/onchain";
import { BuybackCommitmentAbi, TokenLockCommitmentAbi } from "@/lib/contracts/abis";
import { useTx } from "@/hooks/useTx";
import { StatusBadge, ProgressBar, Row, ExplorerAddr, ExplorerTx, TxProgress, ActionButton } from "@/components/bits";
import { fmtFull, timeLeft, fmtDate, shortAddr } from "@/lib/format";
import { REGISTRY_DEPLOYED } from "@/config";
import { txUrl } from "@/lib/chains/xlayer";
import { useT, useLang, tTimeLeft } from "@/lib/i18n";

export default function CommitmentDetail() {
  const { address } = useParams<{ address: string }>();
  const addr = (address ?? "") as `0x${string}`;
  const publicClient = usePublicClient();
  const queryClient = useQueryClient();
  const t = useT();

  const { data: entries } = useQuery({
    queryKey: ["commitments"],
    queryFn: () => listCommitments(publicClient!),
    enabled: !!publicClient && REGISTRY_DEPLOYED,
    refetchInterval: 15_000,
  });

  const entry = entries?.find((e) => e.commitment.toLowerCase() === addr.toLowerCase());
  const meta = loadLocalMeta(addr);
  const inferredType = entry?.type ?? (meta ? (JSON.parse(meta.termsJson).type as "BUYBACK" | "TOKEN_LOCK" | "AIRDROP_RESERVE") : null);

  const { data: state } = useQuery({
    queryKey: ["commitment", addr, inferredType],
    queryFn: () => fetchCommitmentState(publicClient!, inferredType!, addr),
    enabled: !!publicClient && !!inferredType && isAddress(addr),
    refetchInterval: 10_000,
  });

  const { data: timeline } = useQuery({
    queryKey: ["timeline", addr, inferredType],
    queryFn: () => fetchTimeline(publicClient!, inferredType!, addr),
    enabled: !!publicClient && !!inferredType && isAddress(addr),
    refetchInterval: 15_000,
  });

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ["commitment", addr] });
    queryClient.invalidateQueries({ queryKey: ["timeline", addr] });
  };

  if (!isAddress(addr)) {
    return <Notice>{t("Invalid commitment address.")}</Notice>;
  }
  if (entries && !entry && !meta) {
    return (
      <Notice>
        {t("Commitment not found in the registry on X Layer Testnet.")}{" "}
        <Link to="/explore" className="underline underline-offset-4">{t("Browse all commitments")}</Link>
      </Notice>
    );
  }

  return (
    <div className="max-w-3xl mx-auto">
      {state?.kind === "BUYBACK" && <BuybackView state={state} meta={meta} refresh={refresh} />}
      {state?.kind === "TOKEN_LOCK" && <LockView state={state} meta={meta} refresh={refresh} />}
      {state?.kind === "AIRDROP_RESERVE" && <AirdropView state={state} meta={meta} refresh={refresh} />}
      {!state && <div className="py-20 text-center font-mono text-xs text-muted-foreground animate-pulse">{t("Loading onchain state…")}</div>}

      {state && (
        <>
          {meta && (
            <Section title={t("Original Promise")}>
              <p className="text-sm text-zinc-300 leading-relaxed">“{meta.announcement}”</p>
              {meta.sourceUrl && (
                <a href={meta.sourceUrl} target="_blank" rel="noreferrer" className="font-mono text-xs text-zinc-400 underline decoration-zinc-700 underline-offset-4 hover:text-white mt-2 inline-block">
                  {meta.sourceUrl} ↗
                </a>
              )}
              <div className="label-caps mt-4">
                {t(meta.engine === "server-llm" ? "Compiled by: server LLM" : "Compiled by: deterministic compiler")}
              </div>
            </Section>
          )}
          <Section title={t("Onchain Proof")}>
            <Row k={t("Commitment contract")}><ExplorerAddr addr={addr} label={shortAddr(addr)} /></Row>
            <Row k={t("Creator")}><ExplorerAddr addr={state.creator} label={shortAddr(state.creator)} /></Row>
            <Row k={t("Source hash")}><span className="break-all">{state.sourceHash}</span></Row>
            <Row k={t("Terms hash")}><span className="break-all">{state.termsHash}</span></Row>
            {entry?.blockNumber !== undefined && <Row k={t("Created block")}>{entry.blockNumber.toString()}</Row>}
            {entry?.txHash && <Row k={t("Created tx")}><ExplorerTx hash={entry.txHash} label={shortAddr(entry.txHash)} /></Row>}
          </Section>
          <Section title={t("Timeline")}>
            <ol className="font-mono text-xs">
              {meta && (
                <TimelineRow label={t("Announcement compiled + terms confirmed")} detail={new Date(meta.compiledAt).toLocaleString()} />
              )}
              {entry?.txHash && (
                <TimelineRow
                  label={t("Commitment created")}
                  detail={`${t("block")} ${entry.blockNumber?.toString()}`}
                  href={txUrl(entry.txHash)}
                />
              )}
              {(timeline ?? []).map((ev) => (
                <TimelineRow key={ev.txHash + ev.label} label={t(ev.label)} detail={tDetail(ev.detail, t)} href={txUrl(ev.txHash)} />
              ))}
              {!timeline?.length && !entry?.txHash && !meta && (
                <li className="py-3 text-muted-foreground">{t("No events yet.")}</li>
              )}
            </ol>
          </Section>
        </>
      )}
    </div>
  );
}

/** Translate known static detail strings and dynamic suffixes ("… spend token", "… spent"). */
function tDetail(detail: string | undefined, t: (s: string) => string): string | undefined {
  if (!detail) return detail;
  return t(detail).replace("spend token", t("spend token")).replace(/\bspent\b/, t("spent"));
}

function Notice({ children }: { children: React.ReactNode }) {
  return <div className="py-24 text-center font-mono text-sm text-zinc-400">{children}</div>;
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-10">
      <div className="label-caps mb-3">{title}</div>
      <div className="border border-border bg-card px-5 py-4">{children}</div>
    </section>
  );
}

function TimelineRow({ label, detail, href }: { label: string; detail?: string; href?: string }) {
  return (
    <li className="flex items-baseline justify-between gap-4 py-2.5 border-b border-border/60 last:border-0">
      <span className="uppercase tracking-wider">{label}</span>
      <span className="text-zinc-500 text-right">
        {detail}{" "}
        {href && (
          <a href={href} target="_blank" rel="noreferrer" className="underline decoration-zinc-700 underline-offset-4 hover:text-white">
            tx ↗
          </a>
        )}
      </span>
    </li>
  );
}

// ── BUYBACK ────────────────────────────────────────────────────────────────
function BuybackView({ state, refresh }: { state: BuybackState; meta: ReturnType<typeof loadLocalMeta>; refresh: () => void }) {
  const publicClient = usePublicClient();
  const { address, isConnected } = useAccount();
  const execTx = useTx();
  const fundTx = useTx();
  const [execAmount, setExecAmount] = useState("");
  const [fundAmount, setFundAmount] = useState("");
  const t = useT();
  const { lang } = useLang();
  const locale = lang === "zh" ? "zh-CN" : "en-US";

  const { data: spendMeta } = useQuery({
    queryKey: ["tokenMeta", state.spendToken],
    queryFn: () => fetchTokenMeta(publicClient!, state.spendToken),
    enabled: !!publicClient,
  });
  const { data: targetMeta } = useQuery({
    queryKey: ["tokenMeta", state.targetToken],
    queryFn: () => fetchTokenMeta(publicClient!, state.targetToken),
    enabled: !!publicClient,
  });

  const sd = spendMeta?.decimals ?? 6;
  const td = targetMeta?.decimals ?? 18;
  const funded = Number(formatUnits(state.fundedAmount, sd));
  const spent = Number(formatUnits(state.spentAmount, sd));
  const received = Number(formatUnits(state.receivedAmount, td));
  const min = Number(formatUnits(state.minimumSpend, sd));
  const remaining = Number(formatUnits(state.remaining, sd));
  const pct = min > 0 ? (spent / min) * 100 : 0;
  const dl = timeLeft(Number(state.deadline));
  const isCreator = isConnected && address?.toLowerCase() === state.creator.toLowerCase();
  const executable = isCreator && state.status !== "FULFILLED" && state.status !== "EXPIRED";

  async function onExecute() {
    const raw = parseUnits(execAmount || "0", sd);
    if (raw <= 0n) return;
    const h = await execTx.run({
      address: stateAddr(),
      abi: BuybackCommitmentAbi,
      functionName: "executeBuyback",
      args: [raw, 0n, "0x"],
    } as never);
    if (h) refresh();
  }
  async function onFundMore() {
    const raw = parseUnits(fundAmount || "0", sd);
    if (raw <= 0n) return;
    const h = await fundTx.run({
      address: stateAddr(),
      abi: BuybackCommitmentAbi,
      functionName: "fund",
      args: [raw],
    } as never);
    if (h) refresh();
  }
  function stateAddr(): `0x${string}` {
    return window.location.pathname.split("/").pop() as `0x${string}`;
  }

  return (
    <>
      <div className="mt-6 flex items-center gap-3 flex-wrap">
        <StatusBadge status="BUYBACK" />
        <ExplorerAddr addr={state.creator} label={`${t("creator")} ${shortAddr(state.creator)}`} />
        <StatusBadge status={state.status} />
      </div>
      <div className="mt-8">
        <div className="tnum text-6xl font-bold">${fmtFull(funded)}</div>
        <div className="font-mono text-xs uppercase tracking-wider text-muted-foreground mt-2">
          {spendMeta?.symbol ?? "…"} · {t("funded on X Layer")}
        </div>
      </div>

      <div className="mt-10 border border-border bg-card px-5 py-5">
        <div className="flex justify-between font-mono text-xs text-zinc-400 mb-2 flex-wrap gap-2">
          <span>{t("BUYBACK PROGRESS")}</span>
          <span className="tnum">
            ${fmtFull(spent)} / ${fmtFull(min)} · {pct.toFixed(1)}%
          </span>
        </div>
        <ProgressBar pct={pct} />
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mt-5 font-mono text-xs">
          <div><div className="label-caps mb-1">{t("Executed")}</div><div className="tnum">${fmtFull(spent)}</div></div>
          <div><div className="label-caps mb-1">{t("Remaining")}</div><div className="tnum">${fmtFull(remaining)}</div></div>
          <div><div className="label-caps mb-1">{t("Bought (locked)")}</div><div className="tnum">{fmtFull(received)} {targetMeta?.symbol ?? ""}</div></div>
          <div>
            <div className="label-caps mb-1">{t("Deadline")}</div>
            <div className={`tnum ${dl.expired ? "text-red-400" : ""}`}>{fmtDate(Number(state.deadline), locale)} · {tTimeLeft(dl.label, lang)}</div>
          </div>
        </div>
        <div className="mt-5 pt-4 border-t border-border/60 font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
          Router: <ExplorerAddr addr={state.swapAdapter} label={`${shortAddr(state.swapAdapter)}`} /> · {t("Demo Swap — X Layer Testnet (not OKX DEX)")}
        </div>
      </div>

      {executable && (
        <Section title={t("Execute demo buyback (creator)")}>
          <div className="flex gap-3 flex-wrap items-center">
            <input
              value={execAmount}
              onChange={(e) => setExecAmount(e.target.value)}
              placeholder={t("Amount in {symbol}", { symbol: spendMeta?.symbol ?? "token" })}
              className="bg-background border border-border px-3 py-2 tnum text-sm w-56 focus:outline-none focus:border-white/50 placeholder:text-zinc-600"
            />
            <ActionButton onClick={onExecute} disabled={execTx.state === "confirming" || execTx.state === "awaiting-wallet" || !execAmount}>
              {t("Execute Buyback")}
            </ActionButton>
          </div>
          <TxProgress state={execTx.state} error={execTx.error} />
          {execTx.hash && <div className="mt-2"><ExplorerTx hash={execTx.hash} /></div>}
          <div className="mt-3 font-mono text-[10px] text-muted-foreground uppercase tracking-wider">
            {t("Demo swap via MockSwapAdapter on X Layer Testnet. Progress updates from real onchain balance changes.")}
          </div>
        </Section>
      )}
      {isCreator && state.status !== "EXPIRED" && (
        <Section title={t("Fund more (creator)")}>
          <div className="flex gap-3 flex-wrap items-center">
            <input
              value={fundAmount}
              onChange={(e) => setFundAmount(e.target.value)}
              placeholder={t("Amount in {symbol}", { symbol: spendMeta?.symbol ?? "token" })}
              className="bg-background border border-border px-3 py-2 tnum text-sm w-56 focus:outline-none focus:border-white/50 placeholder:text-zinc-600"
            />
            <ActionButton onClick={onFundMore} disabled={fundTx.state === "confirming" || fundTx.state === "awaiting-wallet" || !fundAmount} variant="ghost">
              {t("Fund")}
            </ActionButton>
          </div>
          <TxProgress state={fundTx.state} error={fundTx.error} />
          {fundTx.hash && <div className="mt-2"><ExplorerTx hash={fundTx.hash} /></div>}
        </Section>
      )}
    </>
  );
}

// ── TOKEN LOCK ─────────────────────────────────────────────────────────────
function LockView({ state, refresh }: { state: LockState; meta: ReturnType<typeof loadLocalMeta>; refresh: () => void }) {
  const publicClient = usePublicClient();
  const { address, isConnected } = useAccount();
  const withdrawTx = useTx();
  const t = useT();
  const { lang } = useLang();
  const locale = lang === "zh" ? "zh-CN" : "en-US";
  const { data: meta } = useQuery({
    queryKey: ["tokenMeta", state.token],
    queryFn: () => fetchTokenMeta(publicClient!, state.token),
    enabled: !!publicClient,
  });
  const d = meta?.decimals ?? 18;
  const locked = Number(formatUnits(state.fundedAmount, d));
  const target = Number(formatUnits(state.amount, d));
  const tl = timeLeft(Number(state.unlockAt));
  const canWithdraw =
    isConnected &&
    address?.toLowerCase() === state.beneficiary.toLowerCase() &&
    tl.expired &&
    !state.withdrawn &&
    state.fundedAmount > 0n;

  async function onWithdraw() {
    const addr = window.location.pathname.split("/").pop() as `0x${string}`;
    const h = await withdrawTx.run({ address: addr, abi: TokenLockCommitmentAbi, functionName: "withdraw" } as never);
    if (h) refresh();
  }

  return (
    <>
      <div className="mt-6 flex items-center gap-3 flex-wrap">
        <StatusBadge status="TOKEN_LOCK" />
        <ExplorerAddr addr={state.creator} label={`${t("creator")} ${shortAddr(state.creator)}`} />
        <StatusBadge status={state.withdrawn ? "WITHDRAWN" : state.fundedAmount >= state.amount ? "LOCKED" : "FUNDING"} />
      </div>
      <div className="mt-8">
        <div className="tnum text-6xl font-bold">{fmtFull(locked)}</div>
        <div className="font-mono text-xs uppercase tracking-wider text-muted-foreground mt-2">
          {meta?.symbol ?? "…"} · {t("locked · target {target}", { target: fmtFull(target) })}
        </div>
      </div>
      <div className="mt-10 border border-border bg-card px-5 py-5 font-mono text-xs grid grid-cols-2 gap-4">
        <div>
          <div className="label-caps mb-1">{t("Unlock at")}</div>
          <div className="tnum">{fmtDate(Number(state.unlockAt), locale)}</div>
        </div>
        <div>
          <div className="label-caps mb-1">{t("Countdown")}</div>
          <div className={`tnum ${tl.expired ? "text-emerald-400" : ""}`}>{state.withdrawn ? t("WITHDRAWN") : tTimeLeft(tl.label, lang)}</div>
        </div>
        <div className="col-span-2">
          <div className="label-caps mb-1">{t("Beneficiary")}</div>
          <ExplorerAddr addr={state.beneficiary} label={state.beneficiary} />
        </div>
      </div>
      <div className="mt-4 font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
        {t("Withdrawal is reverted by the contract before unlockAt — the asset itself is locked, not just watched.")}
      </div>
      {canWithdraw && (
        <div className="mt-6">
          <ActionButton onClick={onWithdraw}>{t("Withdraw unlocked tokens")}</ActionButton>
          <TxProgress state={withdrawTx.state} error={withdrawTx.error} />
          {withdrawTx.hash && <div className="mt-2"><ExplorerTx hash={withdrawTx.hash} /></div>}
        </div>
      )}
    </>
  );
}

// ── AIRDROP RESERVE ────────────────────────────────────────────────────────
function AirdropView({ state }: { state: AirdropState; meta: ReturnType<typeof loadLocalMeta>; refresh: () => void }) {
  const publicClient = usePublicClient();
  const t = useT();
  const { data: meta } = useQuery({
    queryKey: ["tokenMeta", state.token],
    queryFn: () => fetchTokenMeta(publicClient!, state.token),
    enabled: !!publicClient,
  });
  const d = meta?.decimals ?? 18;
  const reserved = Number(formatUnits(state.reservedAmount, d));
  const target = Number(formatUnits(state.targetAmount, d));
  const pct = target > 0 ? (reserved / target) * 100 : 0;
  const funded = state.reservedAmount >= state.targetAmount;

  return (
    <>
      <div className="mt-6 flex items-center gap-3 flex-wrap">
        <StatusBadge status="AIRDROP_RESERVE" />
        <ExplorerAddr addr={state.creator} label={`${t("creator")} ${shortAddr(state.creator)}`} />
        <StatusBadge status={funded ? "RESERVED" : "FUNDING"} />
      </div>
      <div className="mt-8">
        <div className="tnum text-6xl font-bold">{fmtFull(reserved)}</div>
        <div className="font-mono text-xs uppercase tracking-wider text-muted-foreground mt-2">
          {meta?.symbol ?? "…"} · {t("reserved · target {target}", { target: fmtFull(target) })} ·{" "}
          {funded ? t("FUNDED ✅") : t("{pct}% funded", { pct: pct.toFixed(1) })}
        </div>
      </div>
      <div className="mt-10 border border-border bg-card px-5 py-5">
        <ProgressBar pct={pct} />
        <div className="mt-4 font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
          {t("Anyone can verify the reserve balance directly on X Layer. Merkle distribution: P1.")}
        </div>
      </div>
    </>
  );
}
