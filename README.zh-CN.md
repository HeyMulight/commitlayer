# CommitLayer

[English](README.md) | **简体中文**

**承诺是廉价的。给它注资。**

把加密货币公告变成已注资、可执行的链上承诺，运行在 X Layer 之上。

> CommitLayer 是暂定名——产品名称只存在于一个地方：`src/config.ts`（`APP_NAME`）。

![Commit Layer · X Layer / terms and evidence](.github/overview.svg)

**先试一次**　先看中英文示例，标出承诺中的金额、期限与缺失条件。只阅读即可完成核对。演示模式下的签名仍可能发出测试网交易。

[打开演示](https://heymulight.com/commitlayer/)

---

## CommitLayer 是什么？

加密项目每天都在发布承诺——回购、锁仓、空投预留。但公告只是一段文字。CommitLayer 用 AI 把明确的公开承诺编译成结构化条款，由项目方确认后，把真实资产锁进 X Layer 上的智能合约。进度、状态与证明全部从链上读取——绝不来自某条被人编辑过的数据库记录。

## 问题

加密公告廉价且无法验证。「我们会回购 10 万美元」写下来零成本，违背也零成本。

## 方案

AI 把明确的承诺编译成结构化条款，X Layer 把这些条款变成已注资的执行：

- **AI = 编译器。** 只提取被明确承诺的内容。绝不编造金额、地址或截止日期。绝不签名交易，绝不动钱。
- **智能合约 = 强制执行。** 资金锁在金库里。回购只能通过被授权的 swap adapter 执行。锁仓无法提前打开。储备金公开可验证。

## 为什么需要 AI？

自然语言公告是非结构化的。AI 只提取明确、可验证的条款，对缺失信息打标（`needsClarification` + 具体缺失字段）而不是猜测。含糊的表述会被编译为 `UNSUPPORTED`。

## 为什么是 X Layer？

注资、锁仓和分发需要透明、可编程的执行环境。X Layer 提供 EVM 等价、约 2 秒出块和低于一美分的 gas，gas 代币为 OKB——并且为未来主网回购直连 OKX DEX 流动性提供了路径。

## 架构

```mermaid
flowchart LR
    A[公告 Announcement] --> B[AI 编译器<br/>POST /api/compile]
    B --> C[人工确认<br/>编辑 + 确认条款]
    C --> D[CommitmentRegistry<br/>sourceHash + termsHash + 事件]
    D --> E[承诺金库<br/>Buyback / Lock / Airdrop]
    E --> F[X Layer 测试网<br/>公开链上证明]
```

- 只有**哈希**进入合约存储；公告原文 URL 通过 `CommitmentCreated` 事件传递。
- Explore 页面完全由 registry 事件 + 合约读取重建。没有数据库。
- AI 草稿在确认前只存在浏览器里（spec：MVP 不用 DB）。

## 三种承诺类型

| 类型 | 链上强制的内容 |
|---|---|
| **BUYBACK（回购）** | 支付代币锁入金库；回购只能通过被授权的 `ISwapAdapter` 执行；`spentAmount` 来自真实 ERC20 余额差额；买回的代币锁在金库中（到期前不可转卖）。 |
| **TOKEN_LOCK（锁仓）** | 代币真实转入金库；`unlockAt` 之前 `withdraw()` 必然 revert；仅受益人可提取。 |
| **AIRDROP_RESERVE（空投储备）** | 代币可验证地储备（任何人可查余额）；可选 Merkle 分发，带防重复领取与领取截止日期。 |

## 演示

3 分钟脚本（所有交易都是 X Layer 测试网上的真实交易）：

1. Landing → **Create Commitment**
2. 粘贴：*“We will use at least 100,000 USDC to repurchase ABC before August 31.”*
3. AI 编译 → BUYBACK / 100,000 USDC / ABC / Aug 31——并标记缺失的代币合约地址（它不会编造）
4. 选择演示代币，点击 **Looks right — continue**
5. 连接钱包 → Create → Approve（精确金额）→ Fund
6. **COMMITMENT FUNDED**——真实交易哈希 + 浏览器链接
7. 详情页 → **Execute Demo Buyback**（25,000 USDT）→ 进度条移动到 25%，从链上读取
8. 点击任意 **View on X Layer Explorer ↗**
9. Explore 页面展示该承诺

Demo 模式（`VITE_DEMO_MODE=true`）自动填充示例并显示横幅。**它绝不模拟交易**——mint/approve/fund/execute 全部是真实测试网交易。演示资产没有任何真实价值。

## X Layer 测试网

| | |
|---|---|
| Chain ID | **1952**（0x7a0） |
| Gas | OKB |
| RPC（官方） | `https://testrpc.xlayer.tech/terigon` · `https://xlayertestrpc.okx.com/terigon`（可用 `VITE_XLAYER_TESTNET_RPC` 覆盖；应用还会回退到 `https://xlayer-testnet.drpc.org` 以支持大范围 `eth_getLogs`） |
| 浏览器 | `https://www.oklink.com/xlayer-test` |
| 水龙头 | OKX 官方 faucet（需要账号） |

> 链参数与 RPC 端点已对照 OKX / X Layer 官方文档核实（2026 年 8 月）。旧测试网 chain id 195 已退役。**做任何主网工作前，务必重新核对 OKX / X Layer 官方文档。**

## 合约地址

地址存放在 `deployments/xlayer-testnet.json`，前端自动读取（无需手动复制）。自行部署：

```bash
cd foundry
npm install
npm run compile          # solc-js → foundry/out/ + 前端 ABI
PRIVATE_KEY=0x... npm run deploy   # 需要测试网 OKB；写入 deployments/xlayer-testnet.json
```

或使用 Foundry（forge）：

```bash
cd foundry
forge install foundry-rs/forge-std   # 一次
forge test -vvv
forge script script/DeployCore.s.sol --rpc-url $XLAYER_TESTNET_RPC --broadcast
forge script script/DeployDemoTokens.s.sol --rpc-url $XLAYER_TESTNET_RPC --broadcast
forge script script/SeedDemo.s.sol --rpc-url $XLAYER_TESTNET_RPC --broadcast
```

## 本地运行

```bash
npm install
npm run dev        # 前端 HMR
```

可选完整服务端（托管构建产物 + `POST /api/compile` 服务端 LLM）：

```bash
cp .env.example .env   # 填写 AI_API_KEY / AI_MODEL / AI_BASE_URL
npm run serve
```

没有 AI key 时，服务端和静态前端都使用内置的**确定性规则编译器**——保守、经过 schema 校验、在 UI 中明确标注。它绝不假装自己是 LLM。

## 测试

```bash
cd foundry
npm run compile
npm run test       # 本地 EVM（ganache）上 41 项行为断言——与 forge 测试镜像对应
npm run test:forge # 规范 Foundry 测试（需要 forge + forge-std）
```

覆盖：创建/注资/部分与全额回购、超支拒绝、截止日期强制、未授权 adapter 拒绝、目标代币托管、事件正确性、锁仓提前/越权提取、空投储备余额、merkle 领取 / 无效证明 / 重复领取 / 到期后回收。

## 环境变量

见 `.env.example`。摘要：

| 变量 | 作用域 | 用途 |
|---|---|---|
| `VITE_XLAYER_TESTNET_RPC` | 前端 | RPC 覆盖 |
| `VITE_DEMO_MODE` | 前端 | demo 横幅 + 示例自动填充 |
| `AI_API_KEY` / `AI_MODEL` / `AI_BASE_URL` | 仅服务端 | LLM 提供方（OpenAI 兼容） |
| `PRIVATE_KEY` | 仅部署 | **仅测试网**的、含测试 OKB 的私钥 |
| `XLAYER_TESTNET_RPC` | 仅部署 | 部署脚本用 RPC |

私钥和 API key 绝不进入 git（见 `.gitignore`）。

## 安全

- 全量使用 SafeERC20、checks-effects-interactions，所有 fund/execute/withdraw 路径加 `ReentrancyGuard`，自定义错误，显式访问控制。
- 无 `tx.origin`，无未受保护的 delegatecall，无任意 target+calldata 执行。
- 授权均为精确金额；回购合约在每次 swap 后把 adapter 额度重置为 0。
- `MockSwapAdapter` 与 `MockERC20` **仅用于测试网演示**——开放 mint、固定汇率。主网部署需要独立审计。

## 当前限制

- 仅测试网。Demo swap adapter 不是 OKX DEX，且 UI 在所有出现处都如实标注。
- AI 草稿存储在 `localStorage`（浏览器本地）；清除浏览器数据会丢失链下公告原文（哈希仍在链上）。
- Merkle 空投领取已在合约实现；分发列表 UI 属 P2。
- 无数据分析、无信誉系统、无通知（P2）。

## 主网路线

1. **OKX DEX adapter**：对照最新的 OKX Onchain OS / Trade API 官方文档实现 `ISwapAdapter`（quote → approve 交易 → swap 交易）。绝不猜测或从过时来源硬编码 router 地址。
2. 独立审计后部署 X Layer 主网（chain id 196）。
3. P2 功能见 `docs/HACKATHON.md`。

Hackathon 阶段绝不发送真实资金。
