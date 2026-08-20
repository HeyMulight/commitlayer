import { createContext, useContext, useState, useCallback, type ReactNode } from "react";

export type Lang = "en" | "zh";

/**
 * gettext-style i18n: the English source string is the key.
 * t("Fund them.") → "给它注资。" when lang === "zh", else the English string.
 * Missing zh entries fall back to English.
 */
const zh: Record<string, string> = {
  // ── Layout / chrome ─────────────────────────────────────────────
  "Create": "创建",
  "Explore": "浏览",
  "Demo mode — X Layer Testnet. Demo assets have no real value.":
    "演示模式 — X Layer 测试网。演示资产无真实价值。",
  "AI commitment layer": "AI 承诺层",
  "Promises are cheap. Fund them.": "承诺是廉价的。给它注资。",

  // ── Wallet ──────────────────────────────────────────────────────
  "No EVM wallet detected (OKX Wallet / MetaMask)": "未检测到 EVM 钱包（OKX Wallet / MetaMask）",
  "No wallet found": "未找到钱包",
  "Connect wallet": "连接钱包",
  "Switch to X Layer Testnet": "切换到 X Layer 测试网",
  "Disconnect": "断开连接",

  // ── Tx lifecycle ────────────────────────────────────────────────
  "Confirm in wallet…": "请在钱包中确认…",
  "Submitted": "已提交",
  "Confirming on X Layer…": "链上确认中…",
  "Success": "成功",
  "Failed": "失败",
  "Transaction rejected in wallet.": "已在钱包中拒绝交易。",
  "Insufficient OKB for gas, or insufficient token balance.": "OKB gas 不足，或代币余额不足。",
  "Wrong network — switch to X Layer Testnet.": "网络错误——请切换到 X Layer 测试网。",
  "Approval missing or rejected.": "授权缺失或被拒绝。",
  "Deadline invalid or already passed.": "截止日期无效或已过。",
  "RPC unavailable — check your connection to X Layer Testnet.": "RPC 不可用——请检查与 X Layer 测试网的连接。",
  "Transaction reverted onchain.": "交易在链上被回滚。",
  "Unknown error": "未知错误",

  // ── Statuses / types ────────────────────────────────────────────
  "FUNDED": "已注资",
  "FULFILLED": "已完成",
  "LOCKED": "已锁定",
  "RESERVED": "已储备",
  "EXPIRED": "已到期",
  "FAILED": "失败",
  "CREATED": "已创建",
  "IN_PROGRESS": "执行中",
  "WITHDRAWN": "已提取",
  "FUNDING": "注资中",
  "BUYBACK": "回购",
  "TOKEN_LOCK": "锁仓",
  "AIRDROP_RESERVE": "空投储备",
  "UNSUPPORTED": "不支持",
  "View on X Layer Explorer": "在 X Layer 浏览器查看",

  // ── Timeline events ─────────────────────────────────────────────
  "Funded": "已注资",
  "Buyback executed": "回购已执行",
  "Locked": "已锁定",
  "Withdrawn": "已提取",
  "Reserved": "已储备",
  "Claimed": "已领取",
  "spend token": "支付代币",
  "spent": "已花费",
  "tokens transferred to vault": "代币已转入金库",
  "beneficiary withdrew after unlock": "受益人已在解锁后提取",
  "airdrop reserve funded": "空投储备已注资",

  // ── Deterministic compiler output ───────────────────────────────
  "Empty announcement.": "公告为空。",
  "Hedged language ('may consider') is not an explicit commitment. Nothing to compile.":
    "含糊措辞（“可能会考虑”）不是明确承诺，无法编译。",
  "Spend amount (e.g. 100,000 USDC)": "支付金额（例如 100,000 USDC）",
  "Target token symbol": "目标代币符号",
  "Deadline (relative date needs a publishedAt date)": "截止日期（相对日期需要提供公告发布时间）",
  "Spend token contract address": "支付代币合约地址",
  "Target token contract address": "目标代币合约地址",
  "Lock amount": "锁仓金额",
  "Asset symbol": "资产符号",
  "Lock duration or unlock date": "锁仓时长或解锁日期",
  "Token contract address": "代币合约地址",
  "Distribution deadline": "分发截止日期",
  "Explicit buyback commitment found: spend a minimum amount of one asset to repurchase another before a deadline. Fully enforceable onchain.":
    "检测到明确的回购承诺：在截止日期前以最低金额的一种资产回购另一种资产。完全可在链上强制执行。",
  "Buyback intent detected, but required execution fields are missing. Nothing was invented — please confirm the missing fields.":
    "检测到回购意向，但缺少必要的执行字段。未编造任何内容——请补全缺失字段。",
  "Token lock commitment found. Tokens are transferred into a vault contract and cannot be withdrawn before unlockAt — enforcement is purely onchain.":
    "检测到锁仓承诺。代币将转入金库合约，unlockAt 之前无法提取——完全由链上强制执行。",
  "Airdrop reserve commitment found. Tokens are verifiably reserved in a vault contract; distribution can later be proven with a Merkle root.":
    "检测到空投储备承诺。代币将在金库合约中可验证地储备；之后可用 Merkle root 证明分发。",
  "No explicit, onchain-enforceable commitment found (no buyback, token lock, or airdrop reserve with concrete terms). Vague statements are not compiled.":
    "未检测到明确、可在链上强制执行的承诺（没有含具体条款的回购、锁仓或空投储备）。含糊表述不会被编译。",

  // ── Home ────────────────────────────────────────────────────────
  "AI Commitment Layer · X Layer": "AI 承诺层 · X Layer",
  "Promises are cheap.": "承诺是廉价的。",
  "Fund them.": "给它注资。",
  "Turn public crypto promises into funded, executable commitments on X Layer. AI compiles the words. Smart contracts enforce the money.":
    "把公开的加密承诺变成 X Layer 上已注资、可执行的链上承诺。AI 负责编译文字，智能合约负责管住钱。",
  "Create Commitment": "创建承诺",
  "Explore Commitments": "浏览承诺",
  "Live shape of a commitment": "承诺的真实形态",
  "USDC committed · funded on X Layer": "USDC 承诺额 · 已在 X Layer 注资",
  "BUYBACK PROGRESS": "回购进度",
  "Verified on X Layer": "已在 X Layer 验证",
  "Demo preview": "演示预览",
  "How it works": "工作流程",
  "Announcement": "公告",
  "A project posts a public promise.": "项目方发布一条公开承诺。",
  "AI Compiler": "AI 编译器",
  "Explicit terms extracted. Nothing invented. Missing fields flagged.":
    "只提取明确条款，绝不编造，缺失字段如实标记。",
  "Human confirmation": "人工确认",
  "The project confirms terms. AI never signs, never moves money.":
    "项目方确认条款。AI 绝不签名，绝不动钱。",
  "Funded vault": "注资金库",
  "Assets enter the commitment contract on X Layer.": "资产进入 X Layer 上的承诺合约。",
  "Onchain proof": "链上证明",
  "Execution, progress and status read from the chain. No screenshots.":
    "执行、进度与状态全部从链上读取。不看截图。",
  "Three commitment types": "三种承诺类型",
  "“We will use $100,000 to buy back $ABC.”": "「我们将用 100,000 美元回购 $ABC。」",
  "Spend token locked in a vault. Buybacks execute only through an approved swap adapter. Progress from real balance deltas.":
    "支付代币锁入金库。回购只能通过被授权的兑换适配器执行。进度来自真实余额差额。",
  "TOKEN LOCK": "代币锁仓",
  "“20,000,000 team tokens locked for 90 days.”": "「20,000,000 枚团队代币锁定 90 天。」",
  "Tokens transferred into a lock vault. Withdrawal is impossible before unlockAt — enforced by the contract, not by watching wallets.":
    "代币真实转入锁仓金库。unlockAt 之前无法提取——由合约强制执行，而不是靠盯钱包。",
  "AIRDROP RESERVE": "空投储备",
  "“500,000 $ABC allocated for the community.”": "「为社区预留 500,000 枚 $ABC。」",
  "Tokens verifiably reserved onchain. Optional Merkle distribution with double-claim protection.":
    "代币在链上可验证地储备。可选 Merkle 分发，带防重复领取保护。",
  "Built for OKX Build X AI Season Hackathon": "为 OKX Build X AI Season Hackathon 构建",

  // ── Create ──────────────────────────────────────────────────────
  "AI Draft": "AI 草稿",
  "Fund": "注资",
  "Done": "完成",
  "What did you promise?": "你承诺了什么？",
  "Paste a public announcement. AI will turn verifiable promises into an onchain commitment — nothing is deployed until you confirm.":
    "粘贴一条公开公告。AI 会把可验证的承诺变成链上承诺——在你确认之前不会部署任何内容。",
  "Source URL (optional)": "来源 URL（可选）",
  "Compiling…": "编译中…",
  "Compile with AI": "用 AI 编译",
  "Fill sample announcement": "填充示例公告",
  "AI Commitment Draft": "AI 承诺草稿",
  "engine: server LLM": "引擎：服务端 LLM",
  "engine: deterministic (no server AI key)": "引擎：确定性编译器（未配置服务端 AI key）",
  "The compiler refuses vague statements. Edit the announcement and try again.":
    "编译器拒绝含糊表述。请修改公告后重试。",
  "← Back to announcement": "← 返回公告",
  "Onchain verifiable": "链上可验证",
  "✅ Yes": "✅ 是",
  "⚠ Partially": "⚠ 部分",
  "Confidence": "置信度",
  "Compiler explanation": "编译器说明",
  "Confirm terms — any edit recomputes termsHash": "确认条款——任何修改都会重算 termsHash",
  "Spend amount": "支付金额",
  "Spend token contract": "支付代币合约",
  "Target token": "目标代币",
  "Deadline": "截止日期",
  "Amount": "金额",
  "Token contract": "代币合约",
  "Unlock at": "解锁时间",
  "Beneficiary (default: you)": "受益人（默认：你）",
  "Reserve amount": "储备金额",
  "Distribution deadline (optional)": "分发截止（可选）",
  "Missing information — the compiler did not invent these": "缺失信息——编译器没有编造这些内容",
  "— (complete required fields)": "—（请补全必填字段）",
  "Looks right — continue": "确认无误——继续",
  "← Edit announcement": "← 修改公告",
  "Fund the commitment": "为承诺注资",
  "Contracts are not deployed yet (deployments/xlayer-testnet.json is empty). Run foundry/scripts-node/deploy.mjs with a funded testnet key, then reload.":
    "合约尚未部署（deployments/xlayer-testnet.json 为空）。请用已充值测试网的私钥运行 foundry/scripts-node/deploy.mjs，然后刷新页面。",
  "You are about to commit": "你即将承诺",
  "Connect your wallet to continue": "连接钱包以继续",
  "Wrong network": "网络错误",
  "Create commitment": "创建承诺",
  "Deploys the vault via CommitmentRegistry. Records sourceHash + termsHash onchain.":
    "通过 CommitmentRegistry 部署金库，并在链上记录 sourceHash + termsHash。",
  "Created ✓": "已创建 ✓",
  "Approve token": "授权代币",
  "Exact-amount approval: {amount} tokens to the commitment vault.":
    "精确金额授权：{amount} 个代币给承诺金库。",
  "Approved ✓": "已授权 ✓",
  "Approve": "授权",
  "Transfers the committed amount into the vault. After this, the promise is funded onchain.":
    "把承诺金额转入金库。完成后，该承诺即在链上完成注资。",
  "Funded ✓": "已注资 ✓",
  "Fund Commitment": "注资承诺",
  "COMMITMENT FUNDED": "承诺已注资",
  "CONTRACT": "合约",
  "CREATE TX": "创建交易",
  "FUND TX": "注资交易",
  "View Commitment": "查看承诺",
  "View creation on X Layer Explorer": "在 X Layer 浏览器查看创建交易",
  "invalid address": "无效地址",
  "0x… token contract address": "0x… 代币合约地址",
  "Demo Swap — X Layer Testnet, NOT OKX DEX": "演示兑换 — X Layer 测试网，非 OKX DEX",
  "TYPE": "类型",
  "NETWORK": "网络",
  "REGISTRY": "注册表",
  "ROUTER": "路由",
  "TERMS": "条款哈希",

  // ── Explore ─────────────────────────────────────────────────────
  "Every commitment below is read from CommitmentRegistry events and live contract state on X Layer Testnet.":
    "以下每个承诺都读取自 X Layer 测试网上的 CommitmentRegistry 事件与实时合约状态。",
  "No registry deployed yet. Deploy with foundry/scripts-node/deploy.mjs (or the forge scripts), then this page fills itself from chain events.":
    "注册表尚未部署。使用 foundry/scripts-node/deploy.mjs（或 forge 脚本）部署后，本页会自动从链上事件填充数据。",
  "Demo mode is on — the deploy script also seeds demo tokens.":
    "演示模式已开启——部署脚本同时会铸造演示代币。",
  "Total Funded": "累计承诺",
  "Active": "进行中",
  "Completed": "已完成",
  "All": "全部",
  "Buybacks": "回购",
  "Token Locks": "锁仓",
  "Airdrops": "空投",
  "Reading chain events…": "读取链上事件…",
  "No commitments yet.": "暂无承诺。",
  "Create the first one →": "创建第一个 →",
  "reading…": "读取中…",
  "100% FUNDED": "100% 已注资",
  "PARTIALLY FUNDED": "部分注资",
  "{pct}% EXECUTED": "已执行 {pct}%",
  "RESERVED ✅": "已储备 ✅",

  // ── Commitment detail ───────────────────────────────────────────
  "Invalid commitment address.": "无效的承诺地址。",
  "Commitment not found in the registry on X Layer Testnet.":
    "在 X Layer 测试网的注册表中未找到该承诺。",
  "Browse all commitments": "浏览所有承诺",
  "Loading onchain state…": "加载链上状态…",
  "Original Promise": "原始承诺",
  "Onchain Proof": "链上证明",
  "Commitment contract": "承诺合约",
  "Creator": "创建者",
  "Source hash": "来源哈希",
  "Terms hash": "条款哈希",
  "Created block": "创建区块",
  "Created tx": "创建交易",
  "Timeline": "时间线",
  "Announcement compiled + terms confirmed": "公告已编译 + 条款已确认",
  "Commitment created": "承诺已创建",
  "No events yet.": "暂无事件。",
  "Compiled by: server LLM": "编译方式：服务端 LLM",
  "Compiled by: deterministic compiler": "编译方式：确定性编译器",
  "creator": "创建者",
  "block": "区块",
  "funded on X Layer": "已在 X Layer 注资",
  "Executed": "已执行",
  "Remaining": "剩余",
  "Bought (locked)": "已回购（锁定）",
  "Demo Swap — X Layer Testnet (not OKX DEX)": "演示兑换 — X Layer 测试网（非 OKX DEX）",
  "Execute demo buyback (creator)": "执行演示回购（创建者）",
  "Execute Buyback": "执行回购",
  "Amount in {symbol}": "金额（{symbol}）",
  "Demo swap via MockSwapAdapter on X Layer Testnet. Progress updates from real onchain balance changes.":
    "通过 X Layer 测试网上的 MockSwapAdapter 进行演示兑换。进度来自真实链上余额变化。",
  "Fund more (creator)": "追加注资（创建者）",
  "locked · target {target}": "已锁定 · 目标 {target}",
  "Countdown": "倒计时",
  "Beneficiary": "受益人",
  "Withdrawal is reverted by the contract before unlockAt — the asset itself is locked, not just watched.":
    "在 unlockAt 之前，合约会直接回滚提取操作——锁定的是资产本身，而不只是监控。",
  "Withdraw unlocked tokens": "提取已解锁代币",
  "reserved · target {target}": "已储备 · 目标 {target}",
  "FUNDED ✅": "已注资 ✅",
  "{pct}% funded": "已注资 {pct}%",
  "Anyone can verify the reserve balance directly on X Layer. Merkle distribution: P1.":
    "任何人都可以在 X Layer 上直接验证储备余额。Merkle 分发：P1。",
};

const LangContext = createContext<{ lang: Lang; setLang: (l: Lang) => void }>({
  lang: "en",
  setLang: () => {},
});

const STORAGE_KEY = "commitlayer:lang";

function initialLang(): Lang {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === "en" || saved === "zh") return saved;
  } catch {
    /* ignore */
  }
  return typeof navigator !== "undefined" && navigator.language?.toLowerCase().startsWith("zh")
    ? "zh"
    : "en";
}

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(initialLang);
  const setLang = useCallback((l: Lang) => {
    setLangState(l);
    try {
      localStorage.setItem(STORAGE_KEY, l);
    } catch {
      /* ignore */
    }
  }, []);
  return <LangContext.Provider value={{ lang, setLang }}>{children}</LangContext.Provider>;
}

export function useLang() {
  return useContext(LangContext);
}

/** Translate a UI string; {placeholders} are filled from vars after translation. */
export function useT() {
  const { lang } = useLang();
  return useCallback(
    (s: string, vars?: Record<string, string | number>) => {
      let out = lang === "zh" ? (zh[s] ?? s) : s;
      if (vars) for (const [k, v] of Object.entries(vars)) out = out.replaceAll(`{${k}}`, String(v));
      return out;
    },
    [lang]
  );
}

/** Translate timeLeft() labels like "2D 3H 5M LEFT" / "EXPIRED". */
export function tTimeLeft(label: string, lang: Lang): string {
  if (lang === "en") return label;
  if (label === "EXPIRED") return "已到期";
  const m = label.match(/^(?:(\d+)D )?(?:(\d+)H )?(\d+)M LEFT$/);
  if (!m) return label;
  const [, d, h, mm] = m;
  return "剩 " + (d ? `${d} 天 ` : "") + (h ? `${h} 时 ` : "") + `${mm} 分`;
}

/** Small EN / 中文 segmented toggle for the header. */
export function LangToggle() {
  const { lang, setLang } = useLang();
  return (
    <div className="flex border border-border font-mono text-[10px] uppercase tracking-wider">
      {(["en", "zh"] as const).map((l) => (
        <button
          key={l}
          onClick={() => setLang(l)}
          className={`px-2 py-1 ${lang === l ? "bg-white text-black" : "text-muted-foreground hover:text-white"}`}
        >
          {l === "en" ? "EN" : "中文"}
        </button>
      ))}
    </div>
  );
}
