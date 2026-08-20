export function fmtCompact(n: number): string {
  if (n >= 1e9) return (n / 1e9).toFixed(1).replace(/\.0$/, "") + "B";
  if (n >= 1e6) return (n / 1e6).toFixed(1).replace(/\.0$/, "") + "M";
  if (n >= 1e3) return (n / 1e3).toFixed(1).replace(/\.0$/, "") + "K";
  return String(n);
}

export function fmtFull(n: number): string {
  return n.toLocaleString("en-US", { maximumFractionDigits: 2 });
}

export function shortAddr(addr: string): string {
  return addr.slice(0, 6) + "…" + addr.slice(-4);
}

export function timeLeft(deadlineSec: number): { label: string; expired: boolean } {
  const now = Math.floor(Date.now() / 1000);
  const diff = deadlineSec - now;
  if (diff <= 0) return { label: "EXPIRED", expired: true };
  const d = Math.floor(diff / 86400);
  const h = Math.floor((diff % 86400) / 3600);
  const m = Math.floor((diff % 3600) / 60);
  if (d > 0) return { label: `${d}D ${h}H ${m}M LEFT`, expired: false };
  if (h > 0) return { label: `${h}H ${m}M LEFT`, expired: false };
  return { label: `${m}M LEFT`, expired: false };
}

export function fmtDate(sec: number, locale = "en-US"): string {
  return new Date(sec * 1000).toLocaleDateString(locale, {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
}
