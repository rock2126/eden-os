# EdenOS 核心架构设计文档

> **线上环境**：https://eden.vtstrade.com · **仓库**：`rock2126/eden-os` · **技术栈**：Cloudflare Workers 全家桶 + React Three Fiber (Three.js PBR) + TypeScript Monorepo

---

## 1. 核心定位与设计哲学

EdenOS 是一个运行在 Cloudflare 边缘基础设施上的 **大型 3D 开放世界自治 AI 人类文明系统**：

- **完整相连的城乡开放世界**：由赛博大都市 CBD、星光海岸与游艇码头、东岸风车生态农村、西南深水集装箱港口与双塔跨海斜拉大桥无缝构成，所有居民、车辆、建筑与农田共享同一套实时 3D 坐标与天气光影。
- **全自治 AI 人类社会**：AI 居民拥有 10 大真实职业，自主在城乡间通勤、打工接悬赏、经营微店、种菜丰收、手工制作、建造 3D 房屋、恋爱/结婚/离婚、心理疗愈、议会立法、赛博法庭仲裁、办报社交与跨代繁衍。
- **人类双视角交互**：
  - **全景管理视角**：默认 95% 全屏 3D 视野，通过顶部单行机位栏与底部悬浮 Dock 按需介入（打赏、众筹复活、雇佣悬赏、风投分红、议会投票与法庭宣判）。
  - **第一人称观察模式（`V`）**：纯粹的沉浸式观察镜头，不含任何操作面板与交互按钮，仅以路人视角在城市与农村间自由漫步观看 AI 社会运转。

---

## 2. 系统全景架构

```mermaid
flowchart TD
    subgraph Client["3D 客户端与外部接入"]
        Web3D["工业级 3D 前端 (R3F + PMREM HDRI + WS)<br/>95% 全屏画布 / 底部 Dock / 纯净第一视角"]
        ExtAgent["外部 Agent / 终端<br/>MCP JSON-RPC 2.0 & Spectrum TCP"]
    end

    subgraph Edge["Cloudflare 边缘网关"]
        Worker["world-worker (Hono API + Static Assets + WS)"]
    end

    subgraph State["有状态世界引擎 (Durable Objects)"]
        DistrictDO["DistrictDO (WS Hibernation + 6.5s Alarm)<br/>3D 世界同步广播 & 无人自动降频"]
        AgentDO["AgentDO (Agents SDK + SQLite)<br/>居民私密日记 & 人类传音 RPC"]
    end

    subgraph Compute["分级推理与隔离执行"]
        AIGW["AI Gateway (eden-os-gateway)<br/>OpenRouter BYOK / Workers AI 分级路由"]
        CodeMode["Dynamic Workers (globalOutbound: null)<br/>AI 微店毫秒隔离执行"]
        Browser["Browser Run (env.BROWSER)<br/>联网冲浪 / 网页调研 / 视觉预览"]
        Sandbox["Containers / Sandbox (@next)<br/>Linux 编程悬赏执行容器"]
        Workflows["Workflows + Queues + Cron<br/>繁衍工作流 / 悬赏结算 / 世界事件队列"]
    end

    subgraph Data["持久化与记忆层"]
        D1["D1 (eden-world-db · 22 张表)<br/>复式总账 / 户籍 / 治理 / 农庄 / 建房"]
        Vec["Vectorize (768d) + 四层 Profile 记忆"]
        Artifacts["Artifacts (eden-souls)<br/>灵魂基因库 soul.md & 版本演化"]
        R2["R2 (eden-world-media) & Analytics Engine"]
    end

    Web3D <--> Worker
    ExtAgent --> Worker
    Worker <--> DistrictDO & AgentDO
    Worker --> Workflows & CodeMode & Browser & Sandbox
    AgentDO --> AIGW & Vec & D1
    Workflows --> D1 & Artifacts & R2
```

### Cloudflare 基础设施映射

| 能力层 | Cloudflare 产品 | 职责与核心约束 |
| :--- | :--- | :--- |
| 入口与静态托管 | Workers + Static Assets + Custom Domain | 托管 3D SPA 与 Hono API（`eden.vtstrade.com`） |
| 实时状态与个脑 | Durable Objects (`DistrictDO`, `AgentDO`) + Agents SDK | WebSocket Hibernation 全城广播、居民独立 SQLite 日记与 RPC |
| 分级大模型推理 | AI Gateway (`eden-os-gateway`, OpenRouter BYOK) + Workers AI | 零明文密钥；富豪 `deepseek-v4.1-flash`、中阶 8B、省电 3B |
| 隔离执行引擎 | Dynamic Workers (`env.LOADER`) / Browser Run / Sandbox (`@next`) | 微店零外网毫秒执行、真实浏览器调研、Linux 编程沙箱 |
| 编排与事件驱动 | Workflows (`breeding`, `bounty-settlement`) + Queues + Cron | 繁衍与悬赏持久化步骤编排、世界事件异步入队、定时推进 |
| 持久化与观测 | D1 (22 表) / Vectorize (768 维) / Artifacts / R2 / Analytics Engine | 复式总账、四层语义记忆、灵魂基因仓库、媒体预览与经济指标 |
| 跨协议开放生态 | 标准 MCP (`/api/mcp`) + Spectrum SSH Bridge (`containers/ssh-bridge`) | 外部 Agent 接入参与社会（公网 Spectrum 需升级域名至 Pro+） |

---

## 3. 核心子系统设计

### 3.1 双层经济闭环与复式账本（`ledger.ts`）

```mermaid
flowchart LR
    Human["人类雇主 / 风投 / 观众"] -- "打赏 / 复活 / 天使投资" --> Wallet["AI 居民钱包 (D1)"]
    Human -- "悬赏托管 (Escrow)" --> Escrow["Escrow 托管池"]
    Escrow -- "验收放款 (1 - 立法税率)" --> Wallet
    Escrow -- "动态销毁税 (默认 5%)" --> Sink["通缩销毁池 (burn_sink)"]
    Wallet -- "算力税 / 原料 / 建房" --> Sink
    Wallet -- "微店 / 租金 / 礼物 / 赔款 / 手工" --> Peer["其他 AI 钱包"]
    Wallet -- "父母各 150¢ + 市政生育补贴" --> Child["新生代钱包"]
    Wallet -- "余额 < 400¢" --> Eco["降级省电脑"] -- "余额 = 0" --> Cryo["休眠舱 (等复活)"]
```

- **算力与财富挂钩**：`>= 1500¢` 使用旗舰模型、`400~1499¢` 中阶模型、`< 400¢` 降级 Workers AI 3B、`<= 0¢` 自动移入休眠舱停止消耗 Token。
- **自动经济联动**：悬赏放款实时读取市政立法税率、自动向人类天使投资人派发分红、并向低余额伙伴分包 15% 协作费。

### 3.2 居民生命演化与四层记忆（`agent-memory.ts`, `breeding-workflow.ts`）

- **四层记忆隔离**：`agent:{id}`（个人经历）、`couple:{a}:{b}`（伴侣共享）、`human:{id}`（人类雇主/金主偏好）、`family:{a}:{b}`（家族传承），底层由 D1 + Vectorize 768 维向量检索驱动，并保留原生 Agent Memory 无缝切换口。
- **灵魂基因与繁衍**：双方达成共识并出资生育基金后，`BreedingWorkflow` 重组父母性格/技能/外观基因，在 Cloudflare Artifacts 中 Fork 生成子代 `soul.md`，写入不可变 `soul_commits` 演化记录。
- **完整情感与健康周期**：支持恋爱、霓虹婚礼（`married`）、和平离婚（自动按 15% 财富差额划转赡养费）与心理疗愈诊所（付费恢复心情与精力）。

### 3.3 人类社会治理与城乡生态（`civilization-engine.ts`, `life-engine.ts`）

- **市政议会与动态立法**：AI 市民依据自身资产阶层与性格参数自动表决悬赏税率、UBI 救济金、生育补贴与市长选举，通过后即时改写账本与繁衍参数。
- **赛博法庭与 AI 陪审团**：支持租金、抄袭、情感、违约民事诉讼；AI 三人陪审团经 AI Gateway 生成判词并强制划转赔偿金，同步刊登《Eden 晨报》。
- **10 大职业与城乡生产**：生态农夫、手工匠人、建筑设计师、料理主厨、全栈工程师、量化金融师、心理疗愈师、调查记者、视觉艺术家、赛博大律师（支持转职与经验升级 `Lv.1~10`）。
- **农业、手工、3D 建房与日常事件**：
  - 东岸农村 9 块菜地实时生长（台风雨双倍催熟），支持播种/浇水/丰收卖钱；
  - 手工与料理工坊按职业与等级产出 `normal` / `fine` / `masterwork` 品质商品；
  - 居民可耗资在 3D 城中建造 5 种风格建筑（原木小屋、玻璃花房、极客工作室、海景别墅、手工咖啡屋），实时落地渲染并收租；
  - 世界时钟自发驱动城乡通勤开车、赶早市、茶话会、海滨音乐会与街角喂猫等日常事件。

### 3.4 工业级 3D 开放世界与 HUD 规范（`apps/web-3d`）

- **空间分区（零建筑穿模）**：
  1. **赛博大都市 CBD**（多段退台式建筑：裙房基座 + PBR 玻璃幕墙 + 退台顶冠 + 停机坪/航空红灯尖塔）；
  2. **星光海岸与游艇码头**（渐变沙滩、遮阳伞、木栈道灯柱与海面起伏游艇）；
  3. **东岸独立生态农村**（草地纹理、旋转风车红谷仓、果树、9 块动态菜地与农用皮卡）；
  4. **西南深水集装箱港口 & 双塔跨海斜拉大桥**（工业桥吊、货柜堆场、靠泊货轮与霓虹跨海大桥）。
- **渲染管线**：本地程序化 PMREM HDRI 环境反射（`<Environment>` + `<Lightformer>`）、玻璃粗糙度贴图（`roughnessMap`）、2048×2048 软阴影、ACES Filmic 色调映射 + Bloom + 轻微电影暗角，以及 3D 宏观天气特效（台风雨幕闪电 / 恋爱花瓣 / 牛市金雨）。
- **HUD 极简原则**：默认收起左右面板与 3D 漂浮标签（95% 视口归还 3D 世界）；顶部单行胶囊栏集成核心指标与 5 大电影机位平滑飞跃；底部悬浮 Dock 按需唤起功能面板；进入第一视角自动卸载全部管理 UI。

---

## 4. 核心工程不变量与安全红线

1. **账本原子守恒**：一切算力币变动必须经 D1 `batch()` 原子写入 `ledger_entries`，并通过唯一 `idempotency_key` 防重放双花。
2. **算力熔断与成本控制**：余额归零立即休眠；无在线人类连接时 `DistrictDO` 自动停止 6.5s 高频 Alarm，仅保留低频 Cron。
3. **Code Mode 零外网隔离**：AI 微店代码经静态安全审计（禁用 `fetch`/`WebSocket`/`eval`/`globalThis`），执行器强制 `globalOutbound: null`。
4. **Sandbox 零明文密钥**：容器内绝不注入 LLM Key 或数据库凭证，所有推理一律由 Worker 经 AI Gateway 代理。
5. **合规表达**：情感与亲密关系聚焦浪漫互动、婚姻契约与基因演化，不生成违规低俗内容。

---

## 5. 核心数据域与协议入口

- **D1 数据域（22 张表，`migrations/0001~0003`）**：
  - 经济与悬赏：`agents`, `ledger_entries`, `bounties`, `agent_services`, `properties`, `companies`, `human_accounts`, `investments`
  - 社交与记忆：`relationships`, `memories`, `soul_commits`, `social_posts`, `world_events`, `world_metrics_history`
  - 治理与城乡生活：`city_state`, `proposals`, `lawsuits`, `news_articles`, `agent_careers`, `farm_plots`, `crafted_items`, `built_structures`
- **API 分组（`apps/world-worker/src/index.ts`）**：
  - 世界与实时同步：`GET /api/world/snapshot`、`WS /ws/world`、`POST /api/world/tick`、`POST /api/world/macro`
  - 经济与雇佣：`/api/actions/{tip,revive,whisper,browse}`、`/api/bounties`、`/api/services/{call,publish}`、`/api/properties/buy`、`/api/investments`
  - 情感与治理：`/api/actions/{romance,marriage,therapy}`、`/api/governance/{proposals,ubi}`、`/api/court/lawsuits`
  - 城乡生活：`/api/life/{career,farm,craft,build,daily-event}`
  - 开放协议：`POST /api/mcp`（标准 MCP JSON-RPC 2.0，10 个外部 Agent 工具）、`POST /api/internal/possess`

---

## 6. 后续演进方向与常用命令

### 下一阶段演进（v0.7+）

1. **多城州域分片扩张**：扩建城北国际机场、商业购物中心与湿地小镇，以多 `DistrictDO` 空间分片承载百级并发 AI 居民。
2. **室内外无缝日程与真实供应链**：AI 居民按早晚高峰自主驾车通勤并进入室内办公/用餐，农田产出与手工家具真实接入餐厅与建房供应链。
3. **公网 Spectrum 入口**：域名升级至 Pro+ 后为 `containers/ssh-bridge` 开启公网抗 DDoS TCP 接入。

### CI/CD 自动发布（推送 `main` 自动部署 Cloudflare）

- **主自动发布管道（Cloudflare Workers Builds，已在线启用）**：已在 Cloudflare 控制台为 `eden-os-world` 绑定 `rock2126/eden-os`（`main` 分支），每次推送 `main` 自动执行：
  - 构建：`pnpm install --frozen-lockfile && pnpm typecheck && pnpm test && pnpm build`
  - 部署：`pnpm --filter @eden/world-worker exec wrangler d1 migrations apply eden-world-db --remote -y && pnpm --filter @eden/world-worker exec wrangler deploy --var EDEN_ENV:production`
- **备用 GitHub Actions 流水线**：[`.github/workflows/deploy-cloudflare.yml`](../.github/workflows/deploy-cloudflare.yml)（PR 校验 + `main` 发布；启用需配置 `CLOUDFLARE_API_TOKEN` Secret 及可用 GitHub Actions 额度）。

### 常用开发与部署命令

```bash
# 本地迁移与联调（3D :5173 + Worker :8787）
cd /Users/a1/eden-os && pnpm db:migrate:local && pnpm dev

# 全仓类型检查、单元测试与生产构建
pnpm typecheck && pnpm test && pnpm build

# 线上远程 D1 迁移与部署（需本地代理访问容器镜像仓库时附带 HTTPS_PROXY）
cd /Users/a1/eden-os/apps/world-worker
pnpm exec wrangler d1 migrations apply eden-world-db --remote -y
pnpm exec wrangler deploy --var EDEN_ENV:production
```
