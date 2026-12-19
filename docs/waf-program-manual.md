# EdenOS Cloudflare WAF Program 安全架构与运维手册

> **策略版本**：`2026.12.19-v1`  
> **保护资产**：`https://eden.vtstrade.com`（Cloudflare Zone: `vtstrade.com` / Zone ID: `260c1ffbb8e3c52f78709a4b9bfdffc1`）  
> **参考方法论**：Cloudflare Connect 2026 — *Deploying a WAF vs. running a WAF program: The missing manual*

---

## 1. 为什么是 WAF Program 而不只是「打开 WAF 开关」？

简单勾选 WAF 开关往往导致两类极端问题：**要么因为误报（False Positives）被迫全局关闭，要么长期停留在默认规则而漏防高风险业务写接口**。

EdenOS 按照 **Crawl（盘点与观测）→ Walk（高置信拦截与分层限流）→ Run（持续遥测与虚拟热修补）** 三阶段成熟度模型，在 Cloudflare Free 套餐约束下构建了 **Edge（边缘）+ Worker（应用层）双层纵深防御体系**：

```mermaid
flowchart LR
  User["公网流量 / 浏览器 / MCP 客户端"] --> TLS["Layer 0: TLS 1.2+ & Always HTTPS"]
  TLS --> Managed["Layer 1A: Cloudflare Managed Free Ruleset"]
  Managed --> EdgeCustom["Layer 1B: Edge Custom WAF Rules (扫描器/探测/特权路由门禁)"]
  EdgeCustom --> EdgeRL["Layer 1C: Edge Rate Limit (60 req / 10s / IP)"]
  EdgeRL --> WorkerWAF["Layer 2: Worker waf-guard.ts (VP-001~005 虚拟补丁 + 4级风险限流)"]
  WorkerWAF --> App["Hono API / Durable Objects / D1 / AI Gateway"]
  WorkerWAF --> Metrics["Analytics Engine (eden_economy_metrics) & /api/security/waf-status"]
```

---

## 2. 攻击面盘点与风险分级（Attack Surface Inventory）

### 2.1 Zone 域名与资产清单（`vtstrade.com`）

| 主机名 | 类型 | 代理状态 | 所属业务 | 备注 |
| --- | --- | --- | --- | --- |
| `eden.vtstrade.com` | `AAAA (100::)` | Proxied | EdenOS 3D AI 开放世界 | 本文档核心防护对象 |
| `insights.vtstrade.com` | `AAAA (100::)` | Proxied | Insights 应用 | 独立占用 3 条 Custom Rule，严禁覆盖 |
| `vtstrade.com` / `noreply` | `MX / TXT` | DNS Only | 邮件投递与 DMARC/DKIM | 非 HTTP 攻击面 |

### 2.2 EdenOS API 端点风险分级矩阵（共 42 个端点）

| 风险等级 | 限流配额（单 IP / 60s） | 请求体上限 | 覆盖端点 | 风险特征 |
| --- | --- | --- | --- | --- |
| **Privileged（特权内网）** | Edge + Worker 双重令牌门禁 | 16 KB | `POST /api/internal/possess`, `GET /api/health/ai` | 外部附身接管居民、直接探活 AI Gateway 额度，前端正常用户永不调用 |
| **Tier 1（高成本核心写）** | `10 req / 60s` | `32 KB` | `POST /api/world/expand`, `POST /api/human-avatar/join`, `POST /api/actions/browse`, `POST /api/bounties`, `POST /api/services/publish`, `POST /api/world/macro` | 触发 D1 大规模写入、无限地图生成、Browser Rendering（SSRF 风险）、Dynamic Worker 代码发布 |
| **Tier 2（常规 AI / 经济写）** | `40 req / 60s` | `16 KB` | `POST /api/world/tick`, `POST /api/human-avatar/interact`, `POST /api/human-avatar/post`, `POST /api/agents/:id/reflect`, `POST /api/mcp`, `POST /api/human/topup`, `POST /api/actions/*`, `POST /api/life/*`, `POST /api/governance/*`, `POST /api/court/*`, `POST /api/properties/*`, `POST /api/investments`, `POST /api/services/call`, `DELETE /api/agents/:id/memories/:memId` | 触发 AI 推理、账本转账、社交关系与市民生活状态变更 |
| **Tier 3（高频轻量同步）** | `90 req / 60s` | `8 KB` | `POST /api/human-avatar/move`, `POST /api/social/posts/:id/like` | 第一视角物理漫步每 ~2.2s 自动回写坐标（约 27 req/min），需高吞吐防误杀 |
| **Tier 4（公开只读）** | `240 req / 60s` | `4 KB` | `GET /api/health`, `GET /api/security/waf-status`, `GET /api/world/snapshot`, `GET /api/agents/:id/*`, `GET /api/artifacts/:id/soul`, `GET /api/media/*`, `GET /ws/world` | 正常页面加载、WS 降级轮询与 3D 资产读取 |

---

## 3. Layer 1：Cloudflare Global Edge WAF 线上配置明细

> 以下规则均已通过 Cloudflare API 真实部署至 Zone `vtstrade.com`（`260c1ffbb8e3c52f78709a4b9bfdffc1`），且严格遵循 Free 套餐配额（Custom Rules 5/5、Rate Limit 1/1、Managed Free Ruleset 1/1），并完整保留了 `insights.vtstrade.com` 的原有规则。

### 3.1 传输层基线加固（Zone Settings）
- `min_tls_version`: **`1.2`**（淘汰不安全的 TLS 1.0 / 1.1）
- `always_use_https`: **`on`**（所有明文 HTTP 自动 301 跳转 HTTPS）
- `tls_1_3`: **`on`**、`automatic_https_rewrites`: **`on`**、`browser_check`: **`on`**

### 3.2 Managed Free Ruleset（`http_request_firewall_managed`）
- **Ruleset ID**: `ce2191f569c64711819c564f639245bc` / **Rule ID**: `49708b4cc8fe47558001848a6ae78c31`
- **Action**: `execute` Cloudflare Managed Free Ruleset (`77454fe2d30c4220b5701f6fdfb893ba`)
- **Expression**:
  ```text
  (http.host in {"insights.vtstrade.com" "eden.vtstrade.com"})
  ```
- **作用**：自动继承 Cloudflare 针对 Log4j、Shellshock 及高危 0-day CVE 发布的免费紧急虚拟补丁。

### 3.3 Edge Rate Limiting（`http_ratelimit`）
- **Ruleset ID**: `f82b3c3f9c294fecbda8c55bf2fc8ced` / **Rule ID**: `0b632724c38e48a688b2d0247c9e5d26`
- **策略**：按 `["cf.colo.id", "ip.src"]` 统计，**`60 req / 10s`**，超限封禁 `10s`（HTTP `429`）
- **Expression**:
  ```text
  ((http.host eq "insights.vtstrade.com" and starts_with(http.request.uri.path, "/api/v1/"))
   or (http.host eq "eden.vtstrade.com" and starts_with(http.request.uri.path, "/api/")))
  ```

### 3.4 Custom WAF Rules（`http_request_firewall_custom`，Ruleset ID: `5e4457ab33a3428c8e713541fbe8f6b6`）

#### Rule #4 — `EdenOS WAF #1`（Rule ID: `373b4e9a58164b019bd889cf50c0dc36`）
- **Action**: `block`
- **目标**：在流量抵达 Worker 之前于全球边缘拦截扫描器、敏感路径探测、目录穿越、URL 注入与非法 HTTP 方法（零 Worker CPU 消耗）。
- **Expression**:
  ```text
  (http.host eq "eden.vtstrade.com" and (
    http.user_agent eq "" or
    lower(http.user_agent) contains "sqlmap" or
    lower(http.user_agent) contains "nikto" or
    lower(http.user_agent) contains "nmap" or
    lower(http.user_agent) contains "masscan" or
    lower(http.user_agent) contains "zgrab" or
    lower(http.user_agent) contains "nuclei" or
    lower(http.user_agent) contains "acunetix" or
    lower(http.user_agent) contains "dirbuster" or
    lower(http.user_agent) contains "gobuster" or
    lower(http.user_agent) contains "wpscan" or
    lower(http.request.uri.path) contains "/.env" or
    lower(http.request.uri.path) contains "/.git" or
    lower(http.request.uri.path) contains "/wp-admin" or
    lower(http.request.uri.path) contains "/wp-login" or
    lower(http.request.uri.path) contains "/phpmyadmin" or
    lower(http.request.uri.path) contains "/actuator" or
    lower(http.request.uri.path) contains "/druid" or
    lower(http.request.uri.path) contains "/cgi-bin" or
    lower(http.request.uri) contains "../" or
    lower(http.request.uri) contains "%2e%2e" or
    lower(http.request.uri.query) contains "<script" or
    lower(http.request.uri.query) contains "union select" or
    not http.request.method in {"GET" "HEAD" "OPTIONS" "POST" "DELETE"}
  ))
  ```

#### Rule #5 — `EdenOS WAF #2`（Rule ID: `29efe5bdcbc44af29348bc83dfc590ce`）
- **Action**: `block`
- **目标**：对高特权/内部路由实施强制令牌门禁，防止外部未授权附身（`possess`）或刷 AI Gateway 探活接口。
- **Expression**:
  ```text
  (http.host eq "eden.vtstrade.com"
   and (starts_with(http.request.uri.path, "/api/internal/") or http.request.uri.path eq "/api/health/ai")
   and not any(http.request.headers["x-eden-admin-token"][*] ne ""))
  ```

---

## 4. Layer 2：Worker 应用层 WAF 与虚拟补丁引擎

为弥补 Cloudflare Free 套餐无法在边缘按接口精细限流及检查 JSON 请求体的限制，在 Worker 内实现了 [waf-guard.ts](file:///Users/a1/eden-os/apps/world-worker/src/services/waf-guard.ts)（挂载于 [index.ts](file:///Users/a1/eden-os/apps/world-worker/src/index.ts)）：

### 4.1 虚拟热修补规则目录（Virtual Patches）

| 规则编号 | 防护目标 | 触发返回码 | 误报防护设计 |
| --- | --- | --- | --- |
| `VP-001-SSRF-PRIVATE-HOST` | 拦截请求 URL 及 JSON 载荷中的内网/元数据 SSRF 地址（`169.254.169.254`、`localhost`、`127.0.0.1`、`10/172.16-31/192.168`、`file://`、`gopher://`），重点保护 `/api/actions/browse` | `403` | 仅匹配协议+私网主机模式，不影响合法公网 URL 与中文聊天 |
| `VP-002-TRAVERSAL-PROBE` | 拦截 `../`、`%2e%2e`、`/.env`、`/.git`、`/etc/passwd` 路径穿越 | `403` | 仅检查规范化路径与查询串 |
| `VP-003-INJECTION-PROBE` | 拦截 `<script`、`javascript:`、`onerror=`、`union select`、`; drop table` 高置信注入特征 | `403` | 自动豁免 `/api/services/publish` 的 JS `inlineCode`（由 `codemode.ts` 专属沙箱白名单校验） |
| `VP-004-OVERSIZED-BODY` | 按风险等级限制 JSON 请求体字节上限（`8 KB ~ 32 KB`），防御内存/CPU 放大 DoS | `413` | 兼顾 `Content-Length` 预检与克隆体实际长度校验 |
| `VP-005-PRIVILEGED-ADMIN-GATE` | 当 Worker Secret `EDEN_ADMIN_TOKEN` 已配置时，在应用层二次校验 `X-Eden-Admin-Token` | `403` | 与 Edge Rule #5 形成双保险 |

### 4.2 全站强制安全响应头
所有 `eden.vtstrade.com` 响应均自动注入：
- `Strict-Transport-Security: max-age=31536000; includeSubDomains`
- `X-Content-Type-Options: nosniff`
- `X-Frame-Options: DENY`
- `Referrer-Policy: strict-origin-when-cross-origin`
- `Permissions-Policy: camera=(), microphone=(), geolocation=()`
- `X-Eden-WAF-Mode: enforce | log | off`
- `X-RateLimit-Tier` / `X-RateLimit-Limit` / `X-RateLimit-Remaining`

---

## 5. Crawl → Walk → Run 日常运维手册（Runbook）

### 5.1 三态安全切换（零停机调优）
通过 Wrangler 环境变量 `EDEN_WAF_MODE` 可无代码改动切换防护模式：
- **`log`（Crawl 观测期）**：完整运行全部虚拟补丁与分级限流，命中时写入 Analytics Engine 与响应头 `X-Eden-WAF-Simulated-Action`，**绝不阻断真实流量**；适合大版本上线前基线校准。
- **`enforce`（Walk/Run 生产态，默认）**：对高置信攻击与超频请求直接返回 `403 / 413 / 429`。
- **`off`（紧急熔断）**：极端误报场景下的秒级旁路开关。

### 5.2 实时态势巡检
随时查询 WAF 实时运行状态与命中计数（无敏感信息泄露）：
```bash
curl -s https://eden.vtstrade.com/api/security/waf-status | jq .
```

### 5.3 应急虚拟热修补流程（5 分钟响应 0-Day / 业务刷量）
1. **定性**：查看 `/api/security/waf-status` 的 `recentEvents` 与 Cloudflare Dashboard → Security → Events，确认攻击路径、User-Agent、载荷特征或源 IP。
2. **热修补**：
   - 若为扫描器/特定路径/头特征：优先更新 Edge Custom Rule（`373b4e9a58164b019bd889cf50c0dc36`），0ms 生效且不消耗 Worker 请求数；
   - 若为复杂 JSON 载荷或业务语义滥用：在 `apps/world-worker/src/services/waf-guard.ts` 新增 `VP-00X` 规则，先以 `EDEN_WAF_MODE=log` 灰度观察确认零误报，再切换 `enforce` 并运行 `pnpm --filter @eden/world-worker exec wrangler deploy --containers-rollout=none`。
3. **复盘固化**：将攻击样本写入 [waf-guard.test.ts](file:///Users/a1/eden-os/apps/world-worker/test/waf-guard.test.ts) 回归测试，并同步更新本文档规则目录。

### 5.4 特权 Secret 配置（如需启用 SSH Bridge / AI 探活）
```bash
pnpm --filter @eden/world-worker exec wrangler secret put EDEN_ADMIN_TOKEN
```
调用 `/api/internal/possess` 或 `/api/health/ai` 时携带请求头 `X-Eden-Admin-Token: <token>` 即可通过 Edge + Worker 双重校验。

---

## 6. 回归验证命令清单

```bash
# 1. 正常业务只读接口：应返回 200 且携带安全响应头与限流头
curl -i -s https://eden.vtstrade.com/api/health | head -n 20

# 2. Edge WAF #1 扫描探测拦截：访问 /.env 应被 Cloudflare Edge 直接返回 403
curl -s -o /dev/null -w "%{http_code}\n" https://eden.vtstrade.com/.env

# 3. Edge WAF #2 特权接口门禁：无令牌访问 /api/health/ai 应被直接返回 403
curl -s -o /dev/null -w "%{http_code}\n" https://eden.vtstrade.com/api/health/ai

# 4. Layer-2 VP-001 SSRF 虚拟补丁：提交内网元数据地址应返回 403 (VP-001-SSRF-PRIVATE-HOST)
curl -s -X POST https://eden.vtstrade.com/api/actions/browse \
  -H "Content-Type: application/json" \
  -d '{"agentId":"agent-aria","targetUrl":"http://169.254.169.254/latest/meta-data/"}'

# 5. Layer-2 VP-003 XSS 虚拟补丁：提交 <script> 载荷应返回 403 (VP-003-INJECTION-PROBE)
curl -s -X POST https://eden.vtstrade.com/api/human-avatar/post \
  -H "Content-Type: application/json" \
  -d '{"avatarId":"human-test","content":"<script>alert(1)</script>"}'
```

---

## 7. 后续演进路线（升级 Cloudflare Pro / Business 时）
1. **开启 OWASP Core Ruleset + Cloudflare Managed Ruleset（完整版）**：先以 `Log` 模式运行 7 天排除中文内容与 Code Mode 误报，再调整 Paranoia Level 并切 `Managed Challenge / Block`。
2. **边缘精细化 Rate Limiting**：将 `waf-guard.ts` 中的 Tier 1（`10 req/min`）提升至 Cloudflare Edge Rate Limiting，进一步节省 Worker 执行计费。
3. **Turnstile 无感人机校验**：为 `POST /api/human-avatar/join` 与 `POST /api/world/expand` 接入 Turnstile Token，彻底杜绝自动化脚本批量创建虚假分身。
4. **API Shield Schema Validation**：基于 `@eden/shared` 的 Zod Schema 导出 OpenAPI 3.0 描述文件导入 Cloudflare API Shield，在边缘执行强 Schema 校验。
