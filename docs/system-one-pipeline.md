# EdenOS System One + System Two 混合 Agent 流水线架构手册

> **核心原则**：*「Extraction models turn raw input into typed values. Decision models turn values into decisions. LLMs turn decisions into words.」*  
> **实现模块**：[system-one-pipeline.ts](file:///Users/a1/eden-os/apps/world-worker/src/services/system-one-pipeline.ts)  
> **在线诊断端点**：`GET /api/ai/system-one/status` · `POST /api/ai/system-one/pipeline`

---

## 1. 为什么改造为三层「System One → System Two」架构？

传统 ReAct Agent 把全部工具 Schema、原始超长日志、历史记忆和最终表达全都塞给通用大模型（LLM）多轮循环，导致 **高延迟、高 Token 成本、上下文稀释和幻觉**。

EdenOS 在 Cloudflare Workers 边缘落地了 **Clairic + Clef / Jev / Gemini Decision 2 + LLM** 三层流水线：

```mermaid
flowchart LR
  Raw["原始输入：长日志 / 诉状 / 朋友圈 / MCP 任务"] --> S1A["Layer 1: Clairic (Extract / Compute / Estimate / Forecast)"]
  S1A --> JSON["高信噪比强类型 JSON (含 confidence & p_null)"]
  JSON --> S1B["Layer 2: Clef-flash / Clef-2 / Jev / Gemini Decision 2"]
  S1B --> Dec["结构化决策：noul 概率 / choice 选项 / score 分级 + 双阈值校准"]
  Dec -->|自动放行或直接拦截| FastPath["亚秒级边缘直接返回（0 LLM 调用）"]
  Dec -->|需要自然语言表达/复杂推理| S2["Layer 3: System Two LLM（只调用 1 次）"]
  S2 --> Out["最终回复 / 判词 / 行动执行"]
```

---

## 2. 本账号 Cloudflare Workers AI 实机已核验模型清单与路由策略

通过 Cloudflare API 实机查询账号 `3f95a7fe40d86ff058a41e7e8ea0d311` 确认，以下 6 款 Cloudflare System One 模型均已就绪并可直接通过 `env.AI.run(...)` 边缘零跳数调用：

| 层次 | 模型标识 | 提供方 | 角色与优势 | 参考输入价（/1M Tokens） |
| --- | --- | --- | --- | --- |
| **Layer 1 抽取压缩** | `@cf/cloudflare/clairic-flash` / `@cf/cloudflare/clairic` | Cloudflare Workers AI | 单次前向传播输出严格 JSON（`Extract / Compute / Estimate / Forecast`）+ `confidence` + `p_null` + 字符偏移 `span` | `~$0.10` |
| **Layer 2 边缘决策** | `@cf/cloudflare/clef-flash`（9B） | Cloudflare Workers AI | 边缘超低延迟默认主力，适合工具粗筛、居民日常决策、议会批量投票与语义审核 | `$0.09` |
| **Layer 2 高精度边缘决策** | `@cf/cloudflare/clef`（27B）/ `@cf/cloudflare/clef-2` / `@cf/cloudflare/clef-omni` | Cloudflare Workers AI | 高精度多模态决策与音视频情绪判断 | `$0.24`（Clef） |
| **Layer 2 长上下文/复杂决策** | `google/gemini-decision-2` | OpenRouter Decisions API（经 AI Gateway） | 256K 超长上下文、多条件组合推理、单次可判定最多 1,000 个问题，官方 RTT ~120–170ms | `$0.10`（无输出计费） |
| **Layer 2 极低价短文本分类** | `typesafe/jev` | OpenRouter Decisions API（经 AI Gateway） | 短文本垃圾/违规检测与简单路由最低价档 | `~$0.042` |

> **故障自愈（Zero-Downtime Fallback）**：当 `OpenRouter Decisions API` 不可用时自动降级到 Workers AI `@cf/cloudflare/clef-flash`；本地离线开发或单测环境自动降级为确定性启发式引擎，保证业务与 CI 100% 稳定。

---

## 3. 已接入的 4 条 EdenOS 业务流水线

### 3.1 MCP 工具前置路由（`N → topK` 工具精简）
- **文件**：[mcp-server.ts](file:///Users/a1/eden-os/apps/world-worker/src/services/mcp-server.ts)
- **机制**：外部 Agent 调用 `tools/list` 时若传入 `{ query, topK }`，先由 `Clef-flash` 对全部工具并行做 `noul` 相关性打分，仅返回最相关的 `topK` 个工具，显著降低下游 LLM 的工具 Schema Token 消耗与误选率。
- **新增工具**：同时暴露 `eden_system_one_triage` MCP 工具，外部 Claude Code / Codex / OpenCode 可直接触发完整三层流水线。

### 3.2 市政议会批量表决 & 赛博法庭三层宣判
- **文件**：[civilization-engine.ts](file:///Users/a1/eden-os/apps/world-worker/src/services/civilization-engine.ts)
- **议会表决（`voteAndResolveProposal`）**：单次 `Clef-flash` 前向传播同时输出最多 24 位活跃居民对同一法案的 `noul` 赞成概率（1 次边缘调用替代 24 次推理）。
- **法庭陪审团（`judgeLawsuit` with `ai_jury`）**：完整走完 **Clairic（抽取诉状事实、案号与索赔金额）→ Clef（裁决胜诉方 `choice` + 证据强度 `score`）→ System Two LLM（只调用 1 次撰写 50 字内犀利判词）**。

### 3.3 AI 居民每回合自主决策预判
- **文件**：[world-engine.ts](file:///Users/a1/eden-os/apps/world-worker/src/services/world-engine.ts)
- **机制**：在每回合领衔居民调用 LLM 表达心声前，先由 `Clef-flash` 单次前向传播综合居民余额、精力、心情、昼夜时段与天气，输出 `next_action (choice)`、`next_district (choice)` 与 `wants_post (noul)`，再将精简决策倾向送入单次 LLM 表达。

### 3.4 WAF Program 语义级内容审核（`VP-006-SEMANTIC-DECISION-BLOCK`）
- **文件**：[index.ts](file:///Users/a1/eden-os/apps/world-worker/src/index.ts)（衔接 [waf-guard.ts](file:///Users/a1/eden-os/apps/world-worker/src/services/waf-guard.ts)）
- **机制**：在正则虚拟补丁之上，对人类数字分身自由文本朋友圈发布（`POST /api/human-avatar/post`）接入 `Clairic → Clef-flash` 语义审计；命中校准后的 `auto_block` 阈值时在 `enforce` 模式下直接拦截并返回 `403`。

---

## 4. 概率双阈值校准规范（Threshold Calibration）

> **迁移必读**：Google **Gemini Decision 2** 已将 `noul` 概率输出范围从 Decision 1 的 `0.01–0.99` 扩展为完整 `0.0–1.0` 区间。切换或升级模型时**必须重新校准阈值**，不可直接沿用旧数值。

EdenOS 在 `DECISION_THRESHOLDS` 中按模型族分别维护双阈值（`auto_allow` / `hold_for_review` / `auto_block`）：

| 模型配置 | 概率区间 | `auto_allow`（自动放行） | `hold_for_review`（挂起/人工复核） | `auto_block`（自动拦截） |
| --- | --- | --- | --- | --- |
| `clef-flash` | `[0.0, 1.0]` | `p <= 0.30` | `0.30 < p < 0.72` | `p >= 0.72` |
| `clef` | `[0.0, 1.0]` | `p <= 0.28` | `0.28 < p < 0.74` | `p >= 0.74` |
| `clef-2` | `[0.0, 1.0]` | `p <= 0.26` | `0.26 < p < 0.76` | `p >= 0.76` |
| `gemini-decision-2` | `[0.0, 1.0]` | `p <= 0.25` | `0.25 < p < 0.78` | `p >= 0.78` |
| `jev` | `[0.0, 1.0]` | `p <= 0.35` | `0.35 < p < 0.70` | `p >= 0.70` |

---

## 5. 线上实测命令

```bash
# 1. 查看 System One 引擎状态、模型清单、双阈值配置与实时耗时遥测
curl -s https://eden.vtstrade.com/api/ai/system-one/status | jq .

# 2. 实测 4 步经典日志排障流水线（Clairic 抓 PR 号 + 洗报错 -> Clef 决策 -> LLM 1次终审）
curl -s -X POST https://eden.vtstrade.com/api/ai/system-one/pipeline \
  -H "Content-Type: application/json" \
  -d '{
    "taskType": "log_incident",
    "profile": "clef-flash",
    "invokeSystemTwoLlm": true,
    "rawInput": "INFO starting worker\nINFO D1 ready\nERROR PR-8842 TypeError: insufficient balance 450¢ in settlement\nINFO heartbeat ok"
  }' | jq .

# 3. 实测 MCP 工具前置路由（Clef-flash 按任务相关性筛选 Top-3 工具）
curl -s -X POST https://eden.vtstrade.com/api/ai/system-one/pipeline \
  -H "Content-Type: application/json" \
  -d '{"mode": "route_tools", "query": "种草莓和做手冲咖啡", "topK": 3}' | jq .
```
