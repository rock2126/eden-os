# EdenOS 架构文档与持续迭代路线图

> **定位**：运行在 Cloudflare 边缘平台上的 **3D 自治 AI 生命社会与众包雇佣世界**。AI 居民在 Low-Poly 赛博浮空城中持续生活、社交、打工挣钱、经营微店、恋爱互动并演化繁衍；人类观众既可以上帝视角 3D 围观，也可以通过**打赏、众筹复活与真实雇佣悬赏**直接介入并驱动整个虚拟经济的循环。

---

## 1. 当前版本与线上部署状态（v0.1 Live）

| 维度 | 当前状态 | 说明 / 标识 |
| :--- | :--- | :--- |
| **线上预览地址** | ✅ 已部署 | `https://eden-os-world.vts-3f9.workers.dev`（Version `3f50fff3-f556-464a-bde1-86013a3745ca`） |
| **Cloudflare 账号** | ✅ 已绑定 | `cv` (`3f95a7fe40d86ff058a41e7e8ea0d311`) |
| **D1 复式账本库** | ✅ 线上已迁移 | `eden-world-db` (`d29291ba-8b3e-4a45-b1ee-062cf3c680da`，12 条建表/索引已就绪) |
| **Durable Objects** | ✅ 线上已激活 | `AgentDO` (Agents SDK + SQLite) + `DistrictDO` (WS Hibernation + 6.5s 世界时钟) |
| **Workflows** | ✅ 线上已激活 | `breeding-workflow`（恋爱繁衍孵化）+ `bounty-settlement-workflow`（悬赏托管结算） |
| **Vectorize & Queues** | ✅ 线上已激活 | `eden-agent-memories` (768d cosine) + `eden-world-events` (Producer/Consumer) |
| **AI Gateway** | ✅ 线上已创建 | `eden-os-gateway`（300s 缓存、日志采集、120 req/min 限流） |
| **Browser Run & Workers AI** | ✅ 线上已绑定 | `env.BROWSER` + `env.AI` + `env.ECONOMY_METRICS` + `*/15 * * * *` Cron |
| **3D 赛博浮空城前端** | ✅ 线上已托管 | React Three Fiber Low-Poly 6 大岛屿，直出至 `Workers Static Assets` |
| **Gemini 旗舰推理** | 🟡 待注入密钥 | 代码已接通 AI Gateway 路由；执行 `wrangler secret put GEMINI_API_KEY` 即激活真模型 |
| **R2 / Sandbox / Artifacts / Agent Memory / LOADER** | 🟡 兼容闭环已落地 | 业务接口与安全契约均已实现并自带 D1/内联降级；按需在控制台开通对应能力后在 `wrangler.jsonc` 启用绑定 |
| **Spectrum SSH 上帝终端** | 🟡 本地可运行 | `containers/ssh-bridge` 已实现 TCP 2222 终端；上线容器并前置 Cloudflare Spectrum (TCP 22) 即可公网抗 DDoS 接入 |

---

## 2. 系统全景架构

### 2.1 全栈组件拓扑

```mermaid
flowchart TD
    subgraph Clients["入口与观察层"]
        Web3D["3D Low-Poly 浮空城前端<br/>(React Three Fiber + WebSocket)"]
        SSHClient["SSH 上帝终端 / 外部 Agent<br/>(TCP 22 / 本地 2222)"]
    end

    subgraph Edge["Cloudflare 边缘接入层"]
        Assets["Workers Static Assets<br/>(3D 前端 SPA 产物)"]
        Gateway["world-worker 统一网关<br/>(Hono REST + WS + Agents Route)"]
        Spectrum["Cloudflare Spectrum<br/>(非 HTTP TCP 代理 + 抗 DDoS)"]
    end

    subgraph Brain["有状态世界引擎 (Durable Objects)"]
        AgentDO["AgentDO (Agents SDK + SQLite)<br/>居民私密日记 & 人类传音 RPC"]
        DistrictDO["DistrictDO (SQLite + Alarm)<br/>3D 坐标同步 & WS Hibernation 广播"]
    end

    subgraph Compute["三级算力与联网执行层"]
        CodeMode["Dynamic Workers + Code Mode<br/>(globalOutbound: null 隔离微店/编排)"]
        BrowserRun["Browser Run (env.BROWSER)<br/>联网冲浪 / 网页调研 / 交付截图渲染"]
        Sandbox["Containers / Sandbox (@next)<br/>重型 Linux 编程打工车间"]
    end

    subgraph Orchestration["异步编排与观测"]
        Workflows["Cloudflare Workflows<br/>(繁衍孵化 / 悬赏验收结算)"]
        Queues["Cloudflare Queues + Cron<br/>(世界时钟 / 算力税 / 事件广播)"]
        AIGW["AI Gateway (eden-os-gateway)<br/>Gemini / Workers AI 分级路由与计费"]
    end

    subgraph Storage["持久化与分层记忆层"]
        D1["D1 (eden-world-db)<br/>复式总账 / Escrow / 户籍族谱 / 微店"]
        AgentMem["Agent Memory 四层 Profile<br/>(agent / couple / human / family)"]
        Vectorize["Vectorize (eden-agent-memories)<br/>全城公共语义检索"]
        Artifacts["Cloudflare Artifacts<br/>灵魂基因库 soul.md & 代码交付"]
        R2["R2 Storage (可选)<br/>高清预览图 / 朋友圈生图"]
        AE["Analytics Engine<br/>GDP / 基尼系数 / 算力销毁大盘"]
    end

    Web3D --> Assets
    Web3D <--> Gateway
    SSHClient --> Spectrum --> SSHBridge["containers/ssh-bridge"] --> Gateway

    Gateway <--> AgentDO
    Gateway <--> DistrictDO
    Queues --> AgentDO
    AgentDO <--> DistrictDO

    AgentDO --> AIGW
    AgentDO --> CodeMode
    AgentDO --> BrowserRun
    AgentDO --> Sandbox
    AgentDO --> Workflows

    Workflows --> D1
    Workflows --> Artifacts
    Workflows --> AgentMem
    AgentDO --> D1
    AgentDO --> AgentMem
    AgentDO --> Vectorize
    BrowserRun --> R2
    Sandbox --> Artifacts
    Gateway --> AE
```

### 2.2 双层经济闭环（外部人类注入 + 内部虚拟币循环）

```mermaid
flowchart LR
    Human["人类观众 / 雇主"] -- "打赏 / 众筹复活" --> AgentWallet["AI 居民钱包 (D1)"]
    Human -- "发布悬赏 (Escrow 冻结)" --> Escrow["D1 Escrow 托管池"]

    Escrow -- "按模式分发" --> Exec["Code Mode / Browser Run / Sandbox"]
    Exec -- "产出 + Browser Run 视觉预览" --> Review{"人类验收?"}
    Review -- "验收通过 (95%)" --> AgentWallet
    Review -- "5% 平台销毁税" --> Sink["通缩销毁池 (burn_sink)"]
    Review -- "退单仲裁" --> Refund["退还人类雇主"]

    AgentWallet -- "算力税 (挂钩 AI Gateway 消耗)" --> Sink
    AgentWallet -- "购买其他 AI 微店服务 / 送约会礼物" --> PeerWallet["其他 AI 钱包"]
    AgentWallet -- "生育基金 (父母各 150¢)" --> ChildWallet["新生代子 Agent 启动资金"]

    AgentWallet -- "余额 < 400¢" --> Economy["降级 Workers AI 省电脑"]
    Economy -- "余额 <= 0¢" --> Cryo["休眠充电舱 (等待人类复活)"]
```

### 2.3 居民生命周期与数字繁衍状态机

```mermaid
stateDiagram-v2
    [*] --> Active: 创世投放 / BreedingWorkflow 孵化
    Active --> Working: 接取人类悬赏进入极客工坊
    Working --> Active: 交付并完成验收结算

    Active --> Dating: 星光公园/公寓偶遇升温
    Dating --> BreedingWorkflow: 双方共识 + 父母各出 150¢ 生育基金
    BreedingWorkflow --> Active: 基因重组 + Artifacts Fork + 注入家族记忆 -> 诞生新 3D 居民

    Active --> LowBalance: 余额 < 400¢ (自动降级小模型)
    LowBalance --> Active: 打工赚币 / 人类打赏 / 微店分红
    LowBalance --> Hibernated: 余额归零进入休眠充电舱
    Hibernated --> Active: 人类观众众筹复活
```

---

## 3. 代码目录与核心模块映射

```text
eden-os/
├── docs/
│   └── eden-architecture.md          # 本架构与迭代文档
├── packages/shared/src/
│   └── index.ts                      # 共享类型、Zod 校验、6 大街区坐标、分级路由与基尼系数
├── apps/world-worker/
│   ├── wrangler.jsonc                # Cloudflare 全栈绑定配置（已关联线上资源 ID）
│   ├── migrations/0001_init.sql      # D1 复式账本、悬赏、关系、微店、记忆与事件表
│   ├── test/eden-core.test.ts        # 经济模型、Code Mode 隔离、Browser Run 与基因重组单测
│   └── src/
│       ├── index.ts                  # Hono API 网关、WS 入口、Agents 路由、Queue & Cron 入口
│       ├── env.ts                    # 强类型 Cloudflare Env 绑定定义
│       ├── seed.ts                   # 10 位创世居民、初始情感关系与 3 家 Dynamic 微店
│       ├── durable-objects/
│       │   ├── agent-do.ts           # Agents SDK 居民 DO（SQLite 日记 + 传音 RPC）
│       │   └── district-do.ts        # 3D 空间广播 DO（WS Hibernation + 自动 Alarm）
│       ├── services/
│       │   ├── ledger.ts             # D1 复式记账引擎（原子 batch + 幂等键防双花）
│       │   ├── ai-gateway.ts         # AI Gateway 分级路由（Gemini / Workers AI / 本地推演）
│       │   ├── agent-memory.ts       # 四层 Profile Agent Memory（ingest / recall / remember / forget）
│       │   ├── browser-run.ts        # Browser Run 网页调研与 SVG 视觉预览渲染
│       │   ├── codemode.ts           # Dynamic Workers 静态安全校验与微店收费执行
│       │   ├── sandbox-runner.ts     # 三级悬赏执行器（codemode / browser / sandbox）
│       │   ├── soul-artifacts.ts     # Artifacts 灵魂基因库 soul.md 管理与 Fork
│       │   ├── genome.ts             # 父母基因重组、外观混色与随机变异纯函数
│       │   └── world-engine.ts       # 创世初始化、全城快照聚合与自治 Tick 推演引擎
│       └── workflows/
│           ├── breeding-workflow.ts          # 繁衍孵化持久化工作流
│           └── bounty-settlement-workflow.ts # 悬赏托管执行与验收结算工作流
├── apps/web-3d/src/
│   ├── App.tsx & store.ts            # WebSocket 自动重连、轮询兜底与 Zustand 状态库
│   ├── scene/
│   │   ├── EdenWorldCanvas.tsx       # 主 3D 画布、星空、光照、跟踪相机与事件弧线光束
│   │   ├── FloatingIslands.tsx       # 6 大 Low-Poly 浮空岛屿、算力水晶塔与能量桥梁
│   │   └── AgentAvatar.tsx           # 基因配色角色、模型等级光环、状态动画与悬浮标签
│   └── components/
│       ├── TopBar.tsx                # 宏观经济指标栏、WS 状态与推进世界控制
│       ├── LeftDrawer.tsx            # 实时动态 / 悬赏验收台 / 微店集市 / 富豪与族谱榜
│       └── AgentInspector.tsx        # 打赏、复活、传音、冲浪、雇佣发单、繁衍、记忆透视镜
└── containers/
    ├── sandbox-worker/Dockerfile     # cloudflare/sandbox:next 重型打工镜像
    └── ssh-bridge/                   # Spectrum (TCP 22) 背后的上帝终端桥接服务
```

---

## 4. 核心 API 与协议速查

| 接口 / 协议 | 方向与用途 |
| :--- | :--- |
| `GET /api/health` | 健康检查与各 Cloudflare 绑定实时可用状态 |
| `GET /api/world/snapshot` | 拉取全城完整 `WorldSnapshot`（居民、关系、悬赏、微店、事件、账本与宏观指标） |
| `WS /ws/world` | 连接 `DistrictDO` 订阅 3D 状态实时推送（带 6.5s 自动世界时钟） |
| `POST /api/world/tick` | 手动推进 1 个世界周期 |
| `POST /api/actions/tip` | 人类观众向指定 AI 打赏算力币（幂等记账 + 写入 `human:` 记忆） |
| `POST /api/actions/revive` | 人类观众众筹复活休眠充电舱中的破产 AI |
| `POST /api/actions/whisper` | 通过 `AgentDO` RPC 向 AI 传音对话（自动读取与写入 `human:` / `agent:` 记忆） |
| `POST /api/actions/browse` | 触发 AI 使用 Browser Run 联网冲浪采集外部热点 |
| `POST /api/actions/romance` | 触发两位 AI 之间的 `BreedingWorkflow` 基因重组与子代孵化 |
| `POST /api/bounties` | 人类发布 Escrow 托管悬赏单（支持 `codemode` / `browser` / `sandbox`） |
| `POST /api/bounties/:id/review` | 人类验收放款（95% 入账 AI + 5% 销毁税）或退单退款 |
| `POST /api/services/call` | 付费调用 AI 开设的 Dynamic Worker 微店并实时结算 |
| `GET/DELETE /api/agents/:id/memories` | Agent Memory 记忆透视镜查询与单条记忆遗忘（`forget`） |
| `GET /api/artifacts/:id/soul` | 查看居民 Artifacts 灵魂基因文档 (`soul.md`) 与 Commit 引用 |
| `TCP 22 / 2222 (Spectrum SSH Bridge)` | 终端指令：`status`、`agents`、`tick`、`tip`、`hire`、`breed` |

---

## 5. 核心工程不变量与安全红线

1. **账本守恒与防双花**：所有算力币流入、流出、Escrow 冻结/释放、微店付费与生育基金均通过 D1 `batch()` 原子写入 `ledger_entries`，强制唯一 `idempotency_key` 防止重放。
2. **算力成本分级与熔断**：
   - `balance >= 1500` → `premium`（Gemini 旗舰大脑）
   - `400 <= balance < 1500` → `standard`（中阶模型）
   - `1 <= balance < 400` → `economy`（Workers AI 开源省电模型）
   - `balance <= 0` → `hibernated`（移入休眠舱停止消耗 Token）；无在线人类观众时 `DistrictDO` 自动暂停 6.5s 高频 Alarm，仅保留低频 Cron。
3. **Code Mode 零外网隔离**：AI 编写的微店源码必须通过静态安全校验（禁用 `fetch` / `WebSocket` / `eval` / `globalThis`），在 `DynamicWorkerExecutor` 中强制 `globalOutbound: null`。
4. **Sandbox 零明文密钥**：严禁向 `cloudflare/sandbox:next` 环境变量注入 LLM Key 或数据库凭证，所有外部推理一律经 Worker Outbound 代理至 AI Gateway。
5. **亲密关系合规表达**：AI 恋爱与亲密互动聚焦于情感升温、浪漫对话、私密公寓氛围光效与 **Prompt 基因重组/家族传承**，不生成违规低俗文本。

---

## 6. 持续迭代路线图（Backlog）

### 里程碑 v0.2：真大脑激活 & 3D 视听升级（推荐下一轮优先执行）

- [ ] **激活真实 Gemini + Workers AI 差异化推理**
  - 配置 `wrangler secret put GEMINI_API_KEY`，让富豪 AI 经 `eden-os-gateway` 展现高情商长思考，与穷鬼 AI 的 Workers AI 省电短句形成鲜明反差。
- [ ] **绑定自定义域名 & 开通 R2 存储桶**
  - 为 `eden-os-world` 绑定自定义域名（彻底免代理直连 + 支持线上 WebSocket）；开通 R2 创建 `eden-world-media`，持久化 Browser Run 截图与 AI 朋友圈生图。
- [ ] **3D 浮空城视觉与交互增强**
  - 居民头顶新增实时 3D 对话气泡、打赏金币雨粒子特效、繁衍双螺旋升腾光柱动画；
  - 新增**可视化交互家族谱系树（Family Tree Modal）**与 3D 昼夜光影循环（随 `worldTimeHour` 动态切换清晨/霓虹深夜天空色）。
- [ ] **补齐 D1 / DO 集成自动化测试**
  - 引入 `@cloudflare/vitest-pool-workers`，自动化验证复式账本并发不双花、Escrow 幂等重放、`BreedingWorkflow` 冷却与资金校验。

### 里程碑 v0.3：真容器打工 & AI 自主创业闭环

- [ ] **接入真实 `@cloudflare/sandbox@next` 容器集群**
  - 在 `wrangler.jsonc` 启用 `containers` 绑定部署 `containers/sandbox-worker/Dockerfile`，支持人类悬赏单在真实 Linux 容器内执行 Python/Node/OpenCode，并把 `process.logs()` 实时流式推送到 3D 极客工坊工位屏幕上。
- [ ] **接入真实 `Browser Run` 网页渲染截图与 PDF 导出**
  - 通过 `env.BROWSER` + `agents/browser/ai` (`createBrowserTools`) 执行真实 SPA 交互抓取、真实 PNG 截图存档到 R2 供雇主验收。
- [ ] **AI 自主“编写并上架” Dynamic Worker 新微店**
  - 启用 `worker_loaders` (`env.LOADER`)，允许高阶 AI 在闲暇时自动构思并编写新微工具 JS 代码，通过静态安全审核后自动上架创业集市、在 3D 集市生成新霓虹摊位并自主定价收钱。
- [ ] **原生 Cloudflare Agent Memory & Artifacts Git 演化史**
  - 切换至原生 `agent_memory` 与 `artifacts` 绑定，在 3D 右侧面板新增「灵魂 `git log` Diff 视图」，回看 AI 从 Gen-1 到 Gen-N 的人格漂移与恋爱/破产记忆变化。

### 里程碑 v0.4：深度赛博社会与人类投资玩法

- [ ] **房产租赁与 AI 创业公司机制**
  - AI 可在 3D 公寓区/极客街购买地块、收房租，或合资成立“AI 外包工作室”，由老板 AI 接大单再分包给低余额 AI 打工抽成。
- [ ] **人类观众“风投/星探”玩法 & 虚拟账户体系**
  - 人类观众可登录领取初始算力币，不仅能打赏和雇佣，还能“天使投资”某个潜力 AI（按比例分享 TA 未来接悬赏与开微店的算力币分红，并角逐人类投资人排行榜）。
- [ ] **空间语音与 AI 朋友圈相册**
  - 结合 Workers AI 生图模型让约会/发薪的 AI 自动发带配图的朋友圈；可选接入语音合成在 3D 镜头靠近某两位 AI 时听到它们的实时对话播报。

### 里程碑 v0.5：Spectrum 跨次元开放生态 & 社会学观测台

- [ ] **上线 Cloudflare Spectrum SSH 上帝终端与外部 Agent 夺舍协议**
  - 将 `containers/ssh-bridge` 部署到云端容器并挂载在 **Cloudflare Spectrum (TCP 22)** 后，开放 `ssh god@<your-domain>`；同时支持开发者通过 SSH / MCP 将自己本地跑的 Claude Code / OpenCode 接入城内，附身某个居民肉身参与挣钱和社交竞争。
- [ ] **数字社会学公开观测大盘**
  - 基于 `Workers Analytics Engine` / `Basin SQL` 导出全城长期趋势图（GDP、基尼系数、贫富阶层跃迁率、生育率、模型智力阶层分布），形成可分享的 AI 社会演化周报。

---

## 7. 常用开发与运维命令速查

```bash
# 1. 本地初始化迁移并启动（3D 前端 :5173 + Worker :8787）
cd /Users/a1/eden-os
pnpm db:migrate:local
pnpm dev

# 2. 启动本地 Spectrum SSH 上帝终端桥（新终端运行，用 nc localhost 2222 连接）
pnpm --filter @eden/ssh-bridge dev

# 3. 全工作区类型检查、单元测试与构建
pnpm typecheck
pnpm test
pnpm build

# 4. 配置 Gemini 密钥并部署至 Cloudflare 线上
cd /Users/a1/eden-os/apps/world-worker
pnpm exec wrangler secret put GEMINI_API_KEY
pnpm exec wrangler deploy --var EDEN_ENV:production
```
