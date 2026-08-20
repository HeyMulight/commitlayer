import { useState } from "react";
import { Link } from "react-router";
import { usePublicClient } from "wagmi";
import { useQuery } from "@tanstack/react-query";
import { formatUnits } from "viem";
import {
  listCommitments,
  fetchCommitmentState,
  fetchTokenMeta,
  type RegistryEntry,
  type AnyState,
} from "@/lib/onchain";
import { StatusBadge, ProgressBar } from "@/components/bits";
import { fmtCompact, timeLeft, shortAddr } from "@/lib/format";
import { REGISTRY_DEPLOYED, DEMO_MODE } from "@/config";
import { useT, useLang, tTimeLeft } from "@/lib/i18n";

const TABS = ["All", "Buybacks", "Token Locks", "Airdrops"] as const;
const TAB_MAP: Record<(typeof TABS)[number], string | null> = {
  All: null,
  Buybacks: "BUYBACK",
  "Token Locks": "TOKEN_LOCK",
  Airdrops: "AIRDROP_RESERVE",
};

export default function Explore() {
  const publicClient = usePublicClient();
  const [tab, setTab] = useState<(typeof TABS)[number]>("All");
  const t = useT();

  const { data: entries, isLoading } = useQuery({
    queryKey: ["commitments"],
    queryFn: () => listCommitments(publicClient!),
    enabled: !!publicClient && REGISTRY_DEPLOYED,
    refetchInterval: 20_000,
  });

  const filtered = (entries ?? []).filter((e) => !TAB_MAP[tab] || e.type === TAB_MAP[tab]);

  return (
    <div>
      <div className="mt-6 mb-8">
        <h1 className="font-mono text-3xl font-bold tracking-tight">{t("Explore Commitments")}</h1>
        <p className="mt-2 text-zinc-500 text-sm">
          {t("Every commitment below is read from CommitmentRegistry events and live contract state on X Layer Testnet.")}
        </p>
      </div>

      {!REGISTRY_DEPLOYED && (
        <div className="border border-amber-900/60 bg-amber-950/20 px-5 py-4 font-mono text-xs text-amber-200/80 mb-8">
          {t("No registry deployed yet. Deploy with foundry/scripts-node/deploy.mjs (or the forge scripts), then this page fills itself from chain events.")}{" "}
          {DEMO_MODE && t("Demo mode is on — the deploy script also seeds demo tokens.")}
        </div>
      )}

      <div className="grid grid-cols-3 gap-px bg-border border border-border mb-8">
        <Stat label={t("Total Funded")} value={String((entries ?? []).length)} />
        <Stat label={t("Active")} value={String((entries ?? []).length)} />
        <Stat label={t("Completed")} value="—" muted />
      </div>

      <div className="flex gap-0 border border-border mb-6 w-fit">
        {TABS.map((tabKey) => (
          <button
            key={tabKey}
            onClick={() => setTab(tabKey)}
            className={`font-mono text-[11px] uppercase tracking-[0.15em] px-4 py-2 border-r border-border last:border-r-0 ${
              tab === tabKey ? "bg-white text-black" : "text-muted-foreground hover:text-white"
            }`}
          >
            {t(tabKey)}
          </button>
        ))}
      </div>

      {isLoading && REGISTRY_DEPLOYED && (
        <div className="py-16 text-center font-mono text-xs text-muted-foreground animate-pulse">{t("Reading chain events…")}</div>
      )}

      {!isLoading && filtered.length === 0 && (
        <div className="py-16 text-center border border-dashed border-border">
          <div className="font-mono text-sm text-zinc-400">{t("No commitments yet.")}</div>
          <Link to="/create" className="font-mono text-xs uppercase tracking-wider text-emerald-400 underline underline-offset-4 mt-2 inline-block">
            {t("Create the first one →")}
          </Link>
        </div>
      )}

      <div className="space-y-px">
        {filtered.map((e) => (
          <CommitmentRow key={e.commitment} entry={e} />
        ))}
      </div>
    </div>
  );
}

function Stat({ label, value, muted }: { label: string; value: string; muted?: boolean }) {
  return (
    <div className="bg-card px-5 py-4">
      <div className="label-caps mb-1">{label}</div>
      <div className={`tnum text-3xl font-bold ${muted ? "text-zinc-600" : ""}`}>{value}</div>
    </div>
  );
}

function CommitmentRow({ entry }: { entry: RegistryEntry }) {
  const publicClient = usePublicClient();
  const t = useT();
  const { data: state } = useQuery({
    queryKey: ["commitment", entry.commitment, entry.type],
    queryFn: () => fetchCommitmentState(publicClient!, entry.type, entry.commitment),
    enabled: !!publicClient,
    refetchInterval: 20_000,
  });

  return (
    <Link
      to={`/commitment/${entry.commitment}`}
      className="block border border-border bg-card px-5 py-4 hover:border-white/40 transition-colors"
    >
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div className="flex items-center gap-3">
          <StatusBadge status={entry.type} />
          <span className="font-mono text-xs text-muted-foreground">#{entry.id.toString()}</span>
          <span className="font-mono text-xs text-zinc-400">{shortAddr(entry.commitment)}</span>
        </div>
        {state ? <StateSummary state={state} /> : <span className="font-mono text-[10px] text-muted-foreground animate-pulse">{t("reading…")}</span>}
      </div>
    </Link>
  );
}

function StateSummary({ state }: { state: AnyState }) {
  const publicClient = usePublicClient();
  const t = useT();
  const { lang } = useLang();
  const tokenAddr = state.kind === "BUYBACK" ? state.spendToken : state.kind === "TOKEN_LOCK" ? state.token : state.token;
  const { data: meta } = useQuery({
    queryKey: ["tokenMeta", tokenAddr],
    queryFn: () => fetchTokenMeta(publicClient!, tokenAddr),
    enabled: !!publicClient,
  });
  const d = meta?.decimals ?? 18;
  const sym = meta?.symbol ?? "";

  if (state.kind === "BUYBACK") {
    const min = Number(formatUnits(state.minimumSpend, d));
    const spent = Number(formatUnits(state.spentAmount, d));
    const funded = Number(formatUnits(state.fundedAmount, d));
    const pct = min > 0 ? Math.round((spent / min) * 100) : 0;
    const tl = timeLeft(Number(state.deadline));
    return (
      <div className="flex items-center gap-6 font-mono text-xs">
        <span className="tnum text-base font-bold">${fmtCompact(min)}</span>
        <span className={funded >= min ? "text-emerald-400" : "text-zinc-400"}>
          {funded >= min ? t("100% FUNDED") : t("PARTIALLY FUNDED")}
        </span>
        <span className="tnum text-zinc-300">{t("{pct}% EXECUTED", { pct })}</span>
        <span className={`tnum ${tl.expired ? "text-red-400" : "text-muted-foreground"}`}>{tTimeLeft(tl.label, lang)}</span>
        <div className="w-24 hidden sm:block"><ProgressBar pct={pct} /></div>
      </div>
    );
  }
  if (state.kind === "TOKEN_LOCK") {
    const amt = Number(formatUnits(state.amount, d));
    const tl = timeLeft(Number(state.unlockAt));
    return (
      <div className="flex items-center gap-6 font-mono text-xs">
        <span className="tnum text-base font-bold">{fmtCompact(amt)} {sym}</span>
        <span className={state.fundedAmount >= state.amount ? "text-emerald-400" : "text-zinc-400"}>
          {state.withdrawn ? t("WITHDRAWN") : state.fundedAmount >= state.amount ? t("LOCKED") : t("FUNDING")}
        </span>
        <span className={`tnum ${tl.expired ? "text-emerald-400" : "text-muted-foreground"}`}>{state.withdrawn ? "—" : tTimeLeft(tl.label, lang)}</span>
      </div>
    );
  }
  const amt = Number(formatUnits(state.targetAmount, d));
  const res = Number(formatUnits(state.reservedAmount, d));
  return (
    <div className="flex items-center gap-6 font-mono text-xs">
      <span className="tnum text-base font-bold">{fmtCompact(amt)} {sym}</span>
      <span className={res >= amt ? "text-emerald-400" : "text-zinc-400"}>{res >= amt ? t("RESERVED ✅") : t("FUNDING")}</span>
    </div>
  );
}
