import { Link } from "react-router";
import { APP_NAME } from "@/config";
import { StatusBadge, ProgressBar } from "@/components/bits";
import { useT } from "@/lib/i18n";

export default function Home() {
  const t = useT();
  return (
    <div>
      {/* Hero */}
      <section className="pt-16 pb-14 border-b border-border">
        <div className="label-caps mb-6">{t("AI Commitment Layer · X Layer")}</div>
        <h1 className="font-mono font-bold leading-[0.95] tracking-tight text-[13vw] sm:text-[9vw] lg:text-[88px]">
          {t("Promises are cheap.")}
          <br />
          <span className="text-emerald-400">{t("Fund them.")}</span>
        </h1>
        <p className="mt-8 max-w-xl text-zinc-400 text-base leading-relaxed">
          {t("Turn public crypto promises into funded, executable commitments on X Layer. AI compiles the words. Smart contracts enforce the money.")}
        </p>
        <div className="mt-10 flex flex-wrap gap-3">
          <Link
            to="/create"
            className="font-mono text-xs uppercase tracking-[0.15em] bg-white text-black px-6 py-3.5 hover:bg-zinc-200 transition-colors"
          >
            {t("Create Commitment")}
          </Link>
          <Link
            to="/explore"
            className="font-mono text-xs uppercase tracking-[0.15em] border border-border px-6 py-3.5 hover:border-white/50 transition-colors"
          >
            {t("Explore Commitments")}
          </Link>
        </div>
      </section>

      {/* Product preview — the product speaks, not marketing copy */}
      <section className="py-14 border-b border-border">
        <div className="label-caps mb-4">{t("Live shape of a commitment")}</div>
        <div className="max-w-2xl border border-border bg-card">
          <div className="flex items-center justify-between px-5 py-3 border-b border-border">
            <div className="flex items-center gap-3">
              <StatusBadge status="BUYBACK" />
              <span className="font-mono text-xs text-zinc-400">ABC Protocol</span>
            </div>
            <StatusBadge status="FUNDED" />
          </div>
          <div className="px-5 py-6">
            <div className="tnum text-5xl font-bold">$100,000</div>
            <div className="font-mono text-xs text-muted-foreground mt-1 uppercase tracking-wider">
              {t("USDC committed · funded on X Layer")}
            </div>
            <div className="mt-8">
              <div className="flex justify-between font-mono text-xs text-zinc-400 mb-2">
                <span>{t("BUYBACK PROGRESS")}</span>
                <span className="tnum">$62,400 / $100,000 · 62.4%</span>
              </div>
              <ProgressBar pct={62.4} />
            </div>
          </div>
          <div className="px-5 py-3 border-t border-border flex justify-between font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
            <span>{t("Verified on X Layer")}</span>
            <span>{t("Demo preview")}</span>
          </div>
        </div>
      </section>

      {/* Flow */}
      <section className="py-14 border-b border-border">
        <div className="label-caps mb-6">{t("How it works")}</div>
        <ol className="font-mono text-sm">
          {[
            ["01", t("Announcement"), t("A project posts a public promise.")],
            ["02", t("AI Compiler"), t("Explicit terms extracted. Nothing invented. Missing fields flagged.")],
            ["03", t("Human confirmation"), t("The project confirms terms. AI never signs, never moves money.")],
            ["04", t("Funded vault"), t("Assets enter the commitment contract on X Layer.")],
            ["05", t("Onchain proof"), t("Execution, progress and status read from the chain. No screenshots.")],
          ].map(([n, title, d]) => (
            <li key={n} className="flex gap-6 py-3 border-b border-border/60 last:border-0">
              <span className="text-zinc-600 w-8 shrink-0">{n}</span>
              <div className="flex flex-col sm:flex-row sm:items-baseline sm:gap-6">
                <span className="uppercase tracking-wider w-56 shrink-0">{title}</span>
                <span className="text-zinc-500 text-xs tracking-normal font-sans">{d}</span>
              </div>
            </li>
          ))}
        </ol>
      </section>

      {/* Three commitment types */}
      <section className="py-14">
        <div className="label-caps mb-6">{t("Three commitment types")}</div>
        <div className="grid sm:grid-cols-3 gap-px bg-border border border-border">
          {[
            ["BUYBACK", t("“We will use $100,000 to buy back $ABC.”"), t("Spend token locked in a vault. Buybacks execute only through an approved swap adapter. Progress from real balance deltas.")],
            [t("TOKEN LOCK"), t("“20,000,000 team tokens locked for 90 days.”"), t("Tokens transferred into a lock vault. Withdrawal is impossible before unlockAt — enforced by the contract, not by watching wallets.")],
            [t("AIRDROP RESERVE"), t("“500,000 $ABC allocated for the community.”"), t("Tokens verifiably reserved onchain. Optional Merkle distribution with double-claim protection.")],
          ].map(([title, q, d]) => (
            <div key={title} className="bg-card p-6">
              <div className="font-mono text-xs uppercase tracking-[0.15em] mb-3">{title}</div>
              <div className="text-zinc-300 text-sm mb-3">{q}</div>
              <div className="text-zinc-500 text-xs leading-relaxed">{d}</div>
            </div>
          ))}
        </div>
        <div className="mt-10 font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
          {APP_NAME} · {t("Built for OKX Build X AI Season Hackathon")} · X Layer Testnet
        </div>
      </section>
    </div>
  );
}
