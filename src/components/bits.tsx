import type { ReactNode } from "react";
import { txUrl, addressUrl } from "@/lib/chains/xlayer";
import type { TxState } from "@/hooks/useTx";
import { useT } from "@/lib/i18n";

export function StatusDot({ tone }: { tone: "green" | "red" | "gray" | "white" }) {
  const c =
    tone === "green"
      ? "bg-emerald-500"
      : tone === "red"
        ? "bg-red-500"
        : tone === "white"
          ? "bg-white"
          : "bg-zinc-500";
  return <span className={`inline-block w-1.5 h-1.5 rounded-full ${c}`} />;
}

export function StatusBadge({ status }: { status: string }) {
  const t = useT();
  const tone =
    status === "FUNDED" || status === "FULFILLED" || status === "LOCKED" || status === "RESERVED"
      ? "text-emerald-400 border-emerald-800"
      : status === "EXPIRED" || status === "FAILED"
        ? "text-red-400 border-red-900"
        : "text-zinc-300 border-border";
  return (
    <span className={`font-mono text-[10px] uppercase tracking-[0.15em] border px-2 py-0.5 ${tone}`}>
      {t(status)}
    </span>
  );
}

export function ExplorerTx({ hash, label }: { hash: string; label?: string }) {
  const t = useT();
  return (
    <a
      href={txUrl(hash)}
      target="_blank"
      rel="noreferrer"
      className="font-mono text-xs text-zinc-300 underline decoration-zinc-600 underline-offset-4 hover:text-white hover:decoration-white break-all"
    >
      {label ? t(label) : t("View on X Layer Explorer")} ↗
    </a>
  );
}

export function ExplorerAddr({ addr, label }: { addr: string; label?: string }) {
  return (
    <a
      href={addressUrl(addr)}
      target="_blank"
      rel="noreferrer"
      className="font-mono text-xs text-zinc-300 underline decoration-zinc-600 underline-offset-4 hover:text-white hover:decoration-white break-all"
    >
      {label ?? addr} ↗
    </a>
  );
}

export function TxProgress({ state, error }: { state: TxState; error: string | null }) {
  const t = useT();
  if (state === "idle") return null;
  const steps: Record<TxState, string> = {
    idle: "",
    "awaiting-wallet": t("Confirm in wallet…"),
    submitted: t("Submitted"),
    confirming: t("Confirming on X Layer…"),
    success: t("Success"),
    failed: t("Failed"),
  };
  const busy = state === "awaiting-wallet" || state === "submitted" || state === "confirming";
  return (
    <div className="font-mono text-xs mt-2">
      <span className={state === "failed" ? "text-red-400" : state === "success" ? "text-emerald-400" : "text-zinc-400"}>
        {busy && <span className="inline-block animate-pulse mr-1">●</span>}
        {steps[state]}
      </span>
      {state === "failed" && error && <div className="text-red-400/80 mt-1">{t(error)}</div>}
    </div>
  );
}

export function ActionButton({
  onClick,
  disabled,
  children,
  variant = "primary",
}: {
  onClick: () => void;
  disabled?: boolean;
  children: ReactNode;
  variant?: "primary" | "ghost" | "danger";
}) {
  const cls =
    variant === "primary"
      ? "bg-white text-black hover:bg-zinc-200"
      : variant === "danger"
        ? "border border-red-800 text-red-400 hover:bg-red-950/40"
        : "border border-border hover:border-white/50";
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className={`font-mono text-xs uppercase tracking-[0.15em] px-4 py-2.5 transition-colors disabled:opacity-30 disabled:cursor-not-allowed ${cls}`}
    >
      {children}
    </button>
  );
}

export function Row({ k, children }: { k: string; children: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-6 py-2 border-b border-border/60 last:border-0">
      <span className="label-caps shrink-0">{k}</span>
      <span className="text-right tnum text-sm">{children}</span>
    </div>
  );
}

export function ProgressBar({ pct }: { pct: number }) {
  const clamped = Math.max(0, Math.min(100, pct));
  return (
    <div className="h-2 bg-zinc-800 w-full">
      <div
        className="h-full bg-emerald-500 transition-all duration-500"
        style={{ width: `${clamped}%` }}
      />
    </div>
  );
}
