import { useState, useCallback } from "react";
import { useWriteContract, useWaitForTransactionReceipt, usePublicClient } from "wagmi";

export type TxState =
  | "idle"
  | "awaiting-wallet" // confirm in wallet
  | "submitted"
  | "confirming"
  | "success"
  | "failed";

export function humanizeError(e: unknown): string {
  const msg = (e as { shortMessage?: string; message?: string })?.shortMessage ||
    (e as { message?: string })?.message || "Unknown error";
  const m = msg.toLowerCase();
  if (m.includes("user rejected") || m.includes("user denied")) return "Transaction rejected in wallet.";
  if (m.includes("insufficient funds")) return "Insufficient OKB for gas, or insufficient token balance.";
  if (m.includes("chain") && m.includes("mismatch")) return "Wrong network — switch to X Layer Testnet.";
  if (m.includes("allowance") || m.includes("approval")) return "Approval missing or rejected.";
  if (m.includes("deadline")) return "Deadline invalid or already passed.";
  if (m.includes("fetch") || m.includes("network") || m.includes("timeout"))
    return "RPC unavailable — check your connection to X Layer Testnet.";
  return msg.slice(0, 160);
}

// Wraps one contract write with a full visible lifecycle:
// awaiting-wallet → submitted → confirming → success | failed
export function useTx() {
  const { writeContractAsync } = useWriteContract();
  const publicClient = usePublicClient();
  const [state, setState] = useState<TxState>("idle");
  const [hash, setHash] = useState<`0x${string}` | undefined>();
  const [error, setError] = useState<string | null>(null);

  const run = useCallback(
    async (req: Parameters<typeof writeContractAsync>[0]): Promise<`0x${string}` | null> => {
      setState("awaiting-wallet");
      setError(null);
      setHash(undefined);
      try {
        const h = await writeContractAsync(req);
        setHash(h);
        setState("submitted");
        setState("confirming");
        if (!publicClient) throw new Error("RPC unavailable — no public client.");
        const receipt = await publicClient.waitForTransactionReceipt({ hash: h });
        if (receipt.status === "reverted") {
          setState("failed");
          setError("Transaction reverted onchain.");
          return null;
        }
        setState("success");
        return h;
      } catch (e) {
        setState("failed");
        setError(humanizeError(e));
        return null;
      }
    },
    [writeContractAsync, publicClient]
  );

  const reset = useCallback(() => {
    setState("idle");
    setHash(undefined);
    setError(null);
  }, []);

  return { state, hash, error, run, reset };
}

export function useReceipt(hash?: `0x${string}`) {
  return useWaitForTransactionReceipt({ hash, query: { enabled: !!hash } });
}
