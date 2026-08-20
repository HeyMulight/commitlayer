import { useAccount, useConnect, useDisconnect, useSwitchChain } from "wagmi";
import { xLayerTestnet } from "@/lib/chains/xlayer";
import { shortAddr } from "@/lib/format";
import { useT } from "@/lib/i18n";

export default function WalletButton() {
  const { address, isConnected, chain } = useAccount();
  const { connect, connectors, isPending } = useConnect();
  const { disconnect } = useDisconnect();
  const { switchChain } = useSwitchChain();
  const t = useT();

  if (!isConnected) {
    return (
      <button
        onClick={() => connectors[0] && connect({ connector: connectors[0] })}
        disabled={isPending || connectors.length === 0}
        className="font-mono text-xs uppercase tracking-wider border border-border px-3 py-1.5 hover:bg-white hover:text-black transition-colors disabled:opacity-40"
        title={connectors.length === 0 ? t("No EVM wallet detected (OKX Wallet / MetaMask)") : undefined}
      >
        {connectors.length === 0 ? t("No wallet found") : t("Connect wallet")}
      </button>
    );
  }

  if (chain?.id !== xLayerTestnet.id) {
    return (
      <button
        onClick={() => switchChain({ chainId: xLayerTestnet.id })}
        className="font-mono text-xs uppercase tracking-wider border border-red-500/60 text-red-400 px-3 py-1.5 hover:bg-red-500/10 transition-colors"
      >
        {t("Switch to X Layer Testnet")}
      </button>
    );
  }

  return (
    <button
      onClick={() => disconnect()}
      className="font-mono text-xs tracking-wider border border-border px-3 py-1.5 hover:border-white/40 transition-colors tnum"
      title={t("Disconnect")}
    >
      <span className="inline-block w-1.5 h-1.5 rounded-full bg-emerald-500 mr-2 align-middle" />
      {shortAddr(address!)}
    </button>
  );
}
