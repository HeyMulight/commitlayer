import { Link, NavLink, Outlet } from "react-router";
import { APP_NAME, DEMO_MODE } from "@/config";
import { LangToggle, useT } from "@/lib/i18n";
import WalletButton from "./WalletButton";

export default function Layout() {
  const t = useT();
  return (
    <div className="min-h-screen bg-background">
      <header className="fixed top-0 inset-x-0 z-40 border-b border-border bg-background/90 backdrop-blur">
        <div className="max-w-6xl mx-auto px-4 h-12 flex items-center gap-6">
          <Link to="/" className="flex items-center gap-2 group">
            <span className="flex items-end gap-[3px]" aria-hidden>
              <span className="w-[3px] h-[14px] bg-white group-hover:bg-emerald-400 transition-colors" />
              <span className="w-[3px] h-[10px] bg-white/60" />
              <span className="w-[3px] h-[6px] bg-white/30" />
            </span>
            <span className="font-mono text-sm uppercase tracking-[0.2em]">{APP_NAME}</span>
          </Link>
          <nav className="flex items-center gap-4 ml-4">
            <NavLink
              to="/create"
              className={({ isActive }) =>
                `font-mono text-xs uppercase tracking-wider ${isActive ? "text-white" : "text-muted-foreground hover:text-white"}`
              }
            >
              {t("Create")}
            </NavLink>
            <NavLink
              to="/explore"
              className={({ isActive }) =>
                `font-mono text-xs uppercase tracking-wider ${isActive ? "text-white" : "text-muted-foreground hover:text-white"}`
              }
            >
              {t("Explore")}
            </NavLink>
          </nav>
          <div className="ml-auto flex items-center gap-3">
            <span className="hidden sm:inline font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
              X Layer Testnet · 1952
            </span>
            <LangToggle />
            <WalletButton />
          </div>
        </div>
        {DEMO_MODE && (
          <div className="bg-emerald-950/40 border-t border-emerald-900/50">
            <div className="max-w-6xl mx-auto px-4 py-1 font-mono text-[10px] uppercase tracking-wider text-emerald-400/90">
              {t("Demo mode — X Layer Testnet. Demo assets have no real value.")}
            </div>
          </div>
        )}
      </header>
      <main className={`max-w-6xl mx-auto px-4 ${DEMO_MODE ? "pt-[76px]" : "pt-12"} pb-24`}>
        <Outlet />
      </main>
      <footer className="border-t border-border">
        <div className="max-w-6xl mx-auto px-4 py-6 flex items-center justify-between font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
          <span>{APP_NAME} — {t("AI commitment layer")}</span>
          <span>{t("Promises are cheap. Fund them.")}</span>
        </div>
      </footer>
    </div>
  );
}
