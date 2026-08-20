import { useMemo, useState } from "react";
import { useNavigate } from "react-router";
import { useAccount, usePublicClient } from "wagmi";
import { useQuery } from "@tanstack/react-query";
import { parseUnits, decodeEventLog, isAddress } from "viem";
import {
  DEPLOYMENTS,
  DEMO_MODE,
  DEMO_TOKENS_DEPLOYED,
  REGISTRY_DEPLOYED,
  SAMPLE_ANNOUNCEMENT,
  ZERO_ADDRESS,
} from "@/config";
import { compileAnnouncement } from "@/lib/ai/compile";
import type { CommitmentDraft } from "@/lib/ai/schema";
import {
  sourceHashOf,
  termsHashOf,
  type CanonicalTerms,
} from "@/lib/terms";
import { fetchTokenMeta } from "@/lib/onchain";
import { saveLocalMeta } from "@/lib/onchain";
import {
  CommitmentRegistryAbi,
  BuybackCommitmentAbi,
  TokenLockCommitmentAbi,
  AirdropReserveAbi,
  MockERC20Abi,
} from "@/lib/contracts/abis";
import { useTx, humanizeError } from "@/hooks/useTx";
import { ActionButton, ExplorerTx, StatusBadge, TxProgress } from "@/components/bits";
import WalletButton from "@/components/WalletButton";
import { useT } from "@/lib/i18n";

type Step = 1 | 2 | 3 | 4;

const STEP_LABELS = ["Announcement", "AI Draft", "Fund", "Done"];

function toDatetimeLocal(iso?: string): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export default function Create() {
  const navigate = useNavigate();
  const { address, isConnected, chain } = useAccount();
  const publicClient = usePublicClient();
  const t = useT();

  const [step, setStep] = useState<Step>(1);

  // Step 1 — announcement
  const [announcement, setAnnouncement] = useState(DEMO_MODE ? SAMPLE_ANNOUNCEMENT : "");
  const [sourceUrl, setSourceUrl] = useState("");
  const [publishedAt, setPublishedAt] = useState("");
  const [compiling, setCompiling] = useState(false);
  const [compileError, setCompileError] = useState<string | null>(null);
  const [engine, setEngine] = useState<string | null>(null);
  const [draft, setDraft] = useState<CommitmentDraft | null>(null);

  // Step 2 — editable terms (strings; validated on confirm)
  const [spendToken, setSpendToken] = useState<string>("");
  const [targetToken, setTargetToken] = useState<string>("");
  const [lockToken, setLockToken] = useState<string>("");
  const [airdropToken, setAirdropToken] = useState<string>("");
  const [amount, setAmount] = useState<string>("");
  const [deadlineLocal, setDeadlineLocal] = useState<string>("");
  const [beneficiary, setBeneficiary] = useState<string>("");

  // Step 3 — onchain artifacts
  const [commitmentAddr, setCommitmentAddr] = useState<`0x${string}` | null>(null);
  const [createTxHash, setCreateTxHash] = useState<string | null>(null);
  const [fundTxHash, setFundTxHash] = useState<string | null>(null);
  const createTx = useTx();
  const approveTx = useTx();
  const fundTx = useTx();

  const activeToken =
    draft?.type === "BUYBACK" ? spendToken : draft?.type === "TOKEN_LOCK" ? lockToken : airdropToken;

  const { data: spendMeta } = useQuery({
    queryKey: ["tokenMeta", activeToken],
    queryFn: () => fetchTokenMeta(publicClient!, activeToken as `0x${string}`),
    enabled: !!publicClient && isAddress(activeToken || ""),
  });

  const decimals = spendMeta?.decimals ?? 6;

  const terms: CanonicalTerms | null = useMemo(() => {
    if (!draft || !address) return null;
    const src = sourceHashOf(announcement);
    const dl = deadlineLocal ? Math.floor(new Date(deadlineLocal).getTime() / 1000) : 0;
    try {
      if (draft.type === "BUYBACK") {
        if (!isAddress(spendToken) || !isAddress(targetToken) || !amount || !dl) return null;
        return {
          version: "1",
          type: "BUYBACK",
          creator: address,
          spendToken: spendToken as `0x${string}`,
          targetToken: targetToken as `0x${string}`,
          minimumSpend: parseUnits(amount, decimals).toString(),
          deadline: dl,
          sourceHash: src,
        };
      }
      if (draft.type === "TOKEN_LOCK") {
        const bene = beneficiary || address;
        if (!isAddress(lockToken) || !isAddress(bene) || !amount || !dl) return null;
        return {
          version: "1",
          type: "TOKEN_LOCK",
          creator: address,
          beneficiary: bene as `0x${string}`,
          token: lockToken as `0x${string}`,
          amount: parseUnits(amount, decimals).toString(),
          unlockAt: dl,
          sourceHash: src,
        };
      }
      if (draft.type === "AIRDROP_RESERVE") {
        if (!isAddress(airdropToken) || !amount) return null;
        return {
          version: "1",
          type: "AIRDROP_RESERVE",
          creator: address,
          token: airdropToken as `0x${string}`,
          amount: parseUnits(amount, decimals).toString(),
          claimDeadline: dl || 0,
          sourceHash: src,
        };
      }
    } catch {
      return null;
    }
    return null;
  }, [draft, address, announcement, spendToken, targetToken, lockToken, airdropToken, amount, deadlineLocal, beneficiary, decimals]);

  const termsHash = terms ? termsHashOf(terms) : null;
  const sourceHash = sourceHashOf(announcement);

  async function onCompile() {
    setCompiling(true);
    setCompileError(null);
    try {
      const res = await compileAnnouncement({
        announcement,
        sourceUrl: sourceUrl || undefined,
        publishedAt: publishedAt || undefined,
      });
      setDraft(res.draft);
      setEngine(res.engine);
      // prefill editable fields from the draft
      if (res.draft.type === "BUYBACK") {
        setAmount(res.draft.buyback?.minimumSpend ?? "");
        setDeadlineLocal(toDatetimeLocal(res.draft.buyback?.deadline));
        if (DEMO_TOKENS_DEPLOYED) {
          setSpendToken(DEPLOYMENTS.MockUSDT);
          setTargetToken(DEPLOYMENTS.MockABC);
        }
      } else if (res.draft.type === "TOKEN_LOCK") {
        setAmount(res.draft.tokenLock?.amount ?? "");
        setDeadlineLocal(toDatetimeLocal(res.draft.tokenLock?.unlockAt));
        if (DEMO_TOKENS_DEPLOYED) setLockToken(DEPLOYMENTS.MockABC);
      } else if (res.draft.type === "AIRDROP_RESERVE") {
        setAmount(res.draft.airdrop?.amount ?? "");
        setDeadlineLocal(toDatetimeLocal(res.draft.airdrop?.distributionDeadline));
        if (DEMO_TOKENS_DEPLOYED) setAirdropToken(DEPLOYMENTS.MockABC);
      }
      setStep(2);
    } catch (e) {
      setCompileError(humanizeError(e));
    } finally {
      setCompiling(false);
    }
  }

  async function onCreate() {
    if (!terms || !termsHash || !publicClient) return;
    let req;
    if (terms.type === "BUYBACK") {
      req = {
        address: DEPLOYMENTS.CommitmentRegistry,
        abi: CommitmentRegistryAbi,
        functionName: "createBuyback" as const,
        args: [
          terms.spendToken,
          terms.targetToken,
          BigInt(terms.minimumSpend),
          BigInt(terms.deadline),
          DEPLOYMENTS.MockSwapAdapter,
          sourceHash,
          termsHash,
          sourceUrl || "",
        ],
      };
    } else if (terms.type === "TOKEN_LOCK") {
      req = {
        address: DEPLOYMENTS.CommitmentRegistry,
        abi: CommitmentRegistryAbi,
        functionName: "createTokenLock" as const,
        args: [terms.beneficiary, terms.token, BigInt(terms.amount), BigInt(terms.unlockAt), sourceHash, termsHash, sourceUrl || ""],
      };
    } else {
      req = {
        address: DEPLOYMENTS.CommitmentRegistry,
        abi: CommitmentRegistryAbi,
        functionName: "createAirdropReserve" as const,
        args: [terms.token, BigInt(terms.amount), BigInt(terms.claimDeadline), sourceHash, termsHash, sourceUrl || ""],
      };
    }
    const hash = await createTx.run(req as never);
    if (!hash) return;
    setCreateTxHash(hash);
    const receipt = await publicClient.getTransactionReceipt({ hash });
    for (const log of receipt.logs) {
      try {
        const decoded = decodeEventLog({ abi: CommitmentRegistryAbi, data: log.data, topics: log.topics });
        if (decoded.eventName === "CommitmentCreated") {
          const addr = (decoded.args as { commitmentContract: `0x${string}` }).commitmentContract;
          setCommitmentAddr(addr);
          return;
        }
      } catch {
        /* not our event */
      }
    }
    createTx.reset();
  }

  function fundAmountRaw(): bigint {
    if (!terms) return 0n;
    return terms.type === "BUYBACK" ? BigInt(terms.minimumSpend) : BigInt(terms.amount);
  }

  function fundToken(): `0x${string}` {
    if (terms?.type === "BUYBACK") return terms.spendToken;
    if (terms?.type === "TOKEN_LOCK") return terms.token;
    return (terms as Extract<CanonicalTerms, { type: "AIRDROP_RESERVE" }>).token;
  }

  async function onApprove() {
    if (!terms || !commitmentAddr) return;
    await approveTx.run({
      address: fundToken(),
      abi: MockERC20Abi,
      functionName: "approve",
      args: [commitmentAddr, fundAmountRaw()],
    } as never);
  }

  async function onFund() {
    if (!terms || !commitmentAddr || !draft) return;
    const abi =
      terms.type === "BUYBACK"
        ? BuybackCommitmentAbi
        : terms.type === "TOKEN_LOCK"
          ? TokenLockCommitmentAbi
          : AirdropReserveAbi;
    const hash = await fundTx.run({
      address: commitmentAddr,
      abi,
      functionName: "fund",
      args: [fundAmountRaw()],
    } as never);
    if (hash) {
      setFundTxHash(hash);
      saveLocalMeta(commitmentAddr, {
        announcement,
        sourceUrl: sourceUrl || undefined,
        engine: engine ?? "unknown",
        termsJson: JSON.stringify(terms),
        compiledAt: Date.now(),
        confirmedAt: Date.now(),
        createTxHash: createTxHash ?? undefined,
      });
      setStep(4);
    }
  }

  const wrongChain = isConnected && chain?.id !== 1952;

  return (
    <div className="max-w-3xl mx-auto">
      {/* step header */}
      <div className="flex items-center gap-0 border border-border mb-10 mt-6">
        {STEP_LABELS.map((label, i) => {
          const n = (i + 1) as Step;
          const active = step === n;
          const done = step > n;
          return (
            <div
              key={label}
              className={`flex-1 px-3 py-2.5 font-mono text-[10px] uppercase tracking-[0.15em] border-r border-border last:border-r-0 ${
                active ? "bg-white text-black" : done ? "text-emerald-400" : "text-muted-foreground"
              }`}
            >
              {i + 1}. {t(label)}
            </div>
          );
        })}
      </div>

      {step === 1 && (
        <section>
          <h1 className="font-mono text-3xl sm:text-4xl font-bold tracking-tight">{t("What did you promise?")}</h1>
          <p className="mt-3 text-zinc-400 text-sm max-w-xl">
            {t("Paste a public announcement. AI will turn verifiable promises into an onchain commitment — nothing is deployed until you confirm.")}
          </p>
          <textarea
            value={announcement}
            onChange={(e) => setAnnouncement(e.target.value)}
            rows={5}
            placeholder="“We will use at least 100,000 USDC to repurchase ABC before August 31.”"
            className="mt-8 w-full bg-card border border-border p-4 font-mono text-sm focus:outline-none focus:border-white/50 placeholder:text-zinc-600"
          />
          <div className="grid sm:grid-cols-2 gap-3 mt-3">
            <input
              value={sourceUrl}
              onChange={(e) => setSourceUrl(e.target.value)}
              placeholder={t("Source URL (optional)")}
              className="bg-card border border-border px-4 py-3 font-mono text-xs focus:outline-none focus:border-white/50 placeholder:text-zinc-600"
            />
            <input
              type="datetime-local"
              value={publishedAt}
              onChange={(e) => setPublishedAt(e.target.value)}
              className="bg-card border border-border px-4 py-3 font-mono text-xs focus:outline-none focus:border-white/50 text-zinc-400"
            />
          </div>
          <div className="mt-6 flex items-center gap-4">
            <ActionButton onClick={onCompile} disabled={compiling || !announcement.trim()}>
              {compiling ? t("Compiling…") : t("Compile with AI")}
            </ActionButton>
            {DEMO_MODE && (
              <button
                onClick={() => setAnnouncement(SAMPLE_ANNOUNCEMENT)}
                className="font-mono text-xs text-muted-foreground underline decoration-zinc-700 underline-offset-4 hover:text-white"
              >
                {t("Fill sample announcement")}
              </button>
            )}
          </div>
          {compileError && <div className="mt-4 font-mono text-xs text-red-400">{t(compileError)}</div>}
        </section>
      )}

      {step === 2 && draft && (
        <section>
          <div className="flex items-center gap-3 mb-6 flex-wrap">
            <h1 className="font-mono text-2xl font-bold tracking-tight">{t("AI Commitment Draft")}</h1>
            <StatusBadge status={draft.type} />
            <span className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
              {t(engine === "server-llm" ? "engine: server LLM" : "engine: deterministic (no server AI key)")}
            </span>
          </div>

          {draft.type === "UNSUPPORTED" ? (
            <div className="border border-border bg-card p-6">
              <div className="font-mono text-sm text-zinc-300">{t(draft.explanation)}</div>
              <div className="mt-4 font-mono text-xs text-muted-foreground">
                {t("The compiler refuses vague statements. Edit the announcement and try again.")}
              </div>
              <div className="mt-6">
                <ActionButton variant="ghost" onClick={() => setStep(1)}>
                  {t("← Back to announcement")}
                </ActionButton>
              </div>
            </div>
          ) : (
            <div className="border border-border bg-card">
              <div className="grid sm:grid-cols-2 gap-x-8 px-6 py-4 border-b border-border">
                <div className="py-3 border-b border-border/60 sm:border-b-0">
                  <div className="label-caps mb-1">{t("Onchain verifiable")}</div>
                  <div className="font-mono text-sm">{draft.fullyVerifiableOnchain ? t("✅ Yes") : t("⚠ Partially")}</div>
                </div>
                <div className="py-3">
                  <div className="label-caps mb-1">{t("Confidence")}</div>
                  <div className="tnum text-sm">{Math.round(draft.confidence * 100)}%</div>
                </div>
              </div>
              <div className="px-6 py-4 border-b border-border">
                <div className="label-caps mb-2">{t("Compiler explanation")}</div>
                <p className="text-sm text-zinc-400 leading-relaxed">{t(draft.explanation)}</p>
              </div>

              {/* editable terms */}
              <div className="px-6 py-5 space-y-4">
                <div className="label-caps">{t("Confirm terms — any edit recomputes termsHash")}</div>

                {draft.type === "BUYBACK" && (
                  <>
                    <FieldRow label={`${t("Spend amount")} (${draft.buyback?.spendAssetSymbol ?? "token"})`}>
                      <input value={amount} onChange={(e) => setAmount(e.target.value)}
                        className="w-full bg-background border border-border px-3 py-2 tnum text-sm focus:outline-none focus:border-white/50" />
                    </FieldRow>
                    <FieldRow label={t("Spend token contract")}>
                      <TokenPicker value={spendToken} onChange={setSpendToken} prefer={DEPLOYMENTS.MockUSDT} />
                    </FieldRow>
                    <FieldRow label={`${t("Target token")} (${draft.buyback?.targetAssetSymbol ?? "?"})`}>
                      <TokenPicker value={targetToken} onChange={setTargetToken} prefer={DEPLOYMENTS.MockABC} />
                    </FieldRow>
                    <FieldRow label={t("Deadline")}>
                      <input type="datetime-local" value={deadlineLocal} onChange={(e) => setDeadlineLocal(e.target.value)}
                        className="w-full bg-background border border-border px-3 py-2 tnum text-sm focus:outline-none focus:border-white/50 text-zinc-300" />
                    </FieldRow>
                  </>
                )}
                {draft.type === "TOKEN_LOCK" && (
                  <>
                    <FieldRow label={`${t("Amount")} (${draft.tokenLock?.assetSymbol ?? "token"})`}>
                      <input value={amount} onChange={(e) => setAmount(e.target.value)}
                        className="w-full bg-background border border-border px-3 py-2 tnum text-sm focus:outline-none focus:border-white/50" />
                    </FieldRow>
                    <FieldRow label={t("Token contract")}>
                      <TokenPicker value={lockToken} onChange={setLockToken} prefer={DEPLOYMENTS.MockABC} />
                    </FieldRow>
                    <FieldRow label={t("Unlock at")}>
                      <input type="datetime-local" value={deadlineLocal} onChange={(e) => setDeadlineLocal(e.target.value)}
                        className="w-full bg-background border border-border px-3 py-2 tnum text-sm focus:outline-none focus:border-white/50 text-zinc-300" />
                    </FieldRow>
                    <FieldRow label={t("Beneficiary (default: you)")}>
                      <input value={beneficiary} onChange={(e) => setBeneficiary(e.target.value)} placeholder={address ?? "0x…"}
                        className="w-full bg-background border border-border px-3 py-2 tnum text-sm focus:outline-none focus:border-white/50 placeholder:text-zinc-600" />
                    </FieldRow>
                  </>
                )}
                {draft.type === "AIRDROP_RESERVE" && (
                  <>
                    <FieldRow label={`${t("Reserve amount")} (${draft.airdrop?.assetSymbol ?? "token"})`}>
                      <input value={amount} onChange={(e) => setAmount(e.target.value)}
                        className="w-full bg-background border border-border px-3 py-2 tnum text-sm focus:outline-none focus:border-white/50" />
                    </FieldRow>
                    <FieldRow label={t("Token contract")}>
                      <TokenPicker value={airdropToken} onChange={setAirdropToken} prefer={DEPLOYMENTS.MockABC} />
                    </FieldRow>
                    <FieldRow label={t("Distribution deadline (optional)")}>
                      <input type="datetime-local" value={deadlineLocal} onChange={(e) => setDeadlineLocal(e.target.value)}
                        className="w-full bg-background border border-border px-3 py-2 tnum text-sm focus:outline-none focus:border-white/50 text-zinc-300" />
                    </FieldRow>
                  </>
                )}

                {draft.clarificationQuestions.length > 0 && (
                  <div className="border border-amber-900/60 bg-amber-950/20 px-4 py-3">
                    <div className="label-caps text-amber-400/90 mb-1">{t("Missing information — the compiler did not invent these")}</div>
                    <ul className="font-mono text-xs text-amber-200/80 space-y-1">
                      {draft.clarificationQuestions.map((q) => (
                        <li key={q}>· {t(q)}</li>
                      ))}
                    </ul>
                  </div>
                )}

                <div className="font-mono text-[10px] text-muted-foreground break-all space-y-1 pt-2">
                  <div>sourceHash: {sourceHash}</div>
                  <div>termsHash: {termsHash ?? t("— (complete required fields)")}</div>
                </div>
              </div>

              <div className="px-6 py-5 border-t border-border flex items-center gap-4">
                <ActionButton onClick={() => setStep(3)} disabled={!terms}>
                  {t("Looks right — continue")}
                </ActionButton>
                <ActionButton variant="ghost" onClick={() => setStep(1)}>
                  {t("← Edit announcement")}
                </ActionButton>
              </div>
            </div>
          )}
        </section>
      )}

      {step === 3 && draft && terms && (
        <section>
          <h1 className="font-mono text-2xl font-bold tracking-tight mb-6">{t("Fund the commitment")}</h1>

          {!REGISTRY_DEPLOYED && (
            <div className="border border-amber-900/60 bg-amber-950/20 px-4 py-3 mb-6 font-mono text-xs text-amber-200/80">
              {t("Contracts are not deployed yet (deployments/xlayer-testnet.json is empty). Run foundry/scripts-node/deploy.mjs with a funded testnet key, then reload.")}
            </div>
          )}

          <div className="border border-border bg-card px-6 py-5 mb-6">
            <div className="label-caps mb-3">{t("You are about to commit")}</div>
            <div className="tnum text-3xl font-bold">
              {amount} {draft.type === "BUYBACK" ? draft.buyback?.spendAssetSymbol : draft.type === "TOKEN_LOCK" ? draft.tokenLock?.assetSymbol : draft.airdrop?.assetSymbol}
            </div>
            <div className="mt-4 font-mono text-xs text-zinc-400 space-y-1.5 break-all">
              <div>{t("TYPE")}&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;{t(draft.type)}</div>
              <div>{t("NETWORK")}&nbsp;&nbsp;X Layer Testnet (1952)</div>
              <div>{t("REGISTRY")}&nbsp;{DEPLOYMENTS.CommitmentRegistry}</div>
              {terms.type === "BUYBACK" && <div>{t("ROUTER")}&nbsp;&nbsp;&nbsp;{DEPLOYMENTS.MockSwapAdapter} ({t("Demo Swap — X Layer Testnet, NOT OKX DEX")})</div>}
              <div>{t("TERMS")}&nbsp;&nbsp;&nbsp;&nbsp;{termsHash}</div>
            </div>
          </div>

          {!isConnected ? (
            <div className="border border-border p-6 text-center">
              <div className="label-caps mb-4">{t("Connect your wallet to continue")}</div>
              <WalletButton />
            </div>
          ) : wrongChain ? (
            <div className="border border-border p-6 text-center">
              <div className="label-caps mb-4">{t("Wrong network")}</div>
              <WalletButton />
            </div>
          ) : (
            <div className="space-y-4">
              <StepRow
                n={1}
                title={t("Create commitment")}
                desc={t("Deploys the vault via CommitmentRegistry. Records sourceHash + termsHash onchain.")}
                done={!!commitmentAddr}
                action={
                  <ActionButton onClick={onCreate} disabled={!REGISTRY_DEPLOYED || !!commitmentAddr || createTx.state === "confirming" || createTx.state === "awaiting-wallet"}>
                    {commitmentAddr ? t("Created ✓") : t("Create Commitment")}
                  </ActionButton>
                }
                tx={<TxProgress state={createTx.state} error={createTx.error} />}
                link={createTx.hash ? <ExplorerTx hash={createTx.hash} /> : null}
              />
              <StepRow
                n={2}
                title={t("Approve token")}
                desc={t("Exact-amount approval: {amount} tokens to the commitment vault.", { amount })}
                done={approveTx.state === "success"}
                action={
                  <ActionButton onClick={onApprove} disabled={!commitmentAddr || approveTx.state === "success" || approveTx.state === "confirming" || approveTx.state === "awaiting-wallet"}>
                    {approveTx.state === "success" ? t("Approved ✓") : t("Approve")}
                  </ActionButton>
                }
                tx={<TxProgress state={approveTx.state} error={approveTx.error} />}
                link={approveTx.hash ? <ExplorerTx hash={approveTx.hash} /> : null}
              />
              <StepRow
                n={3}
                title={t("Fund")}
                desc={t("Transfers the committed amount into the vault. After this, the promise is funded onchain.")}
                done={fundTx.state === "success"}
                action={
                  <ActionButton onClick={onFund} disabled={approveTx.state !== "success" || fundTx.state === "success" || fundTx.state === "confirming" || fundTx.state === "awaiting-wallet"}>
                    {fundTx.state === "success" ? t("Funded ✓") : t("Fund Commitment")}
                  </ActionButton>
                }
                tx={<TxProgress state={fundTx.state} error={fundTx.error} />}
                link={fundTx.hash ? <ExplorerTx hash={fundTx.hash} /> : null}
              />
            </div>
          )}
        </section>
      )}

      {step === 4 && commitmentAddr && (
        <section className="text-center py-10">
          <div className="label-caps mb-4">
            <StatusBadge status={draft?.type ?? ""} />
          </div>
          <h1 className="font-mono text-4xl sm:text-5xl font-bold tracking-tight text-emerald-400">
            {t("COMMITMENT FUNDED")}
          </h1>
          <div className="mt-10 max-w-lg mx-auto border border-border bg-card px-6 py-5 text-left space-y-3 font-mono text-xs break-all">
            <div><span className="text-muted-foreground">{t("CONTRACT")}&nbsp;&nbsp;</span>{commitmentAddr}</div>
            {createTxHash && <div><span className="text-muted-foreground">{t("CREATE TX")}&nbsp;</span>{createTxHash}</div>}
            {fundTxHash && <div><span className="text-muted-foreground">{t("FUND TX")}&nbsp;&nbsp;&nbsp;</span>{fundTxHash}</div>}
            <div className="pt-2 flex flex-col gap-2">
              {fundTxHash && <ExplorerTx hash={fundTxHash} />}
              {createTxHash && <ExplorerTx hash={createTxHash} label="View creation on X Layer Explorer" />}
            </div>
          </div>
          <div className="mt-8">
            <ActionButton onClick={() => navigate(`/commitment/${commitmentAddr}`)}>
              {t("View Commitment")}
            </ActionButton>
          </div>
        </section>
      )}
    </div>
  );
}

function FieldRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid sm:grid-cols-[180px_1fr] gap-2 items-center">
      <span className="label-caps">{label}</span>
      {children}
    </div>
  );
}

function TokenPicker({ value, onChange, prefer }: { value: string; onChange: (v: string) => void; prefer: string }) {
  const t = useT();
  const demoOptions = DEMO_TOKENS_DEPLOYED
    ? [
        { label: "Demo MockUSDT", value: DEPLOYMENTS.MockUSDT },
        { label: "Demo MockABC", value: DEPLOYMENTS.MockABC },
      ]
    : [];
  return (
    <div className="space-y-2">
      {demoOptions.length > 0 && (
        <div className="flex gap-2">
          {demoOptions.map((o) => (
            <button
              key={o.value}
              onClick={() => onChange(o.value)}
              className={`font-mono text-[10px] uppercase tracking-wider border px-2 py-1 ${
                value === o.value ? "border-emerald-600 text-emerald-400" : "border-border text-muted-foreground hover:text-white"
              }`}
            >
              {o.label}
            </button>
          ))}
        </div>
      )}
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={prefer !== ZERO_ADDRESS ? prefer : t("0x… token contract address")}
        className="w-full bg-background border border-border px-3 py-2 tnum text-xs focus:outline-none focus:border-white/50 placeholder:text-zinc-600"
      />
      {value && !isAddress(value) && <div className="font-mono text-[10px] text-red-400">{t("invalid address")}</div>}
    </div>
  );
}

function StepRow({
  n,
  title,
  desc,
  done,
  action,
  tx,
  link,
}: {
  n: number;
  title: string;
  desc: string;
  done: boolean;
  action: React.ReactNode;
  tx?: React.ReactNode;
  link?: React.ReactNode;
}) {
  return (
    <div className={`border px-5 py-4 ${done ? "border-emerald-900 bg-emerald-950/10" : "border-border bg-card"}`}>
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div>
          <div className="font-mono text-sm uppercase tracking-wider">
            <span className="text-zinc-600 mr-2">{n}.</span>
            {title}
          </div>
          <div className="text-xs text-zinc-500 mt-1">{desc}</div>
        </div>
        {action}
      </div>
      {tx}
      {link && <div className="mt-2">{link}</div>}
    </div>
  );
}
