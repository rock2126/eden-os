# Agent 运行管理

在数字社会学观测大盘底部展开「Agent 运行管理」。连接后可选择居民、签发或撤销 MCP 凭证、停止居民、终止单条调用链、运行诊断和查询调用记录。面板按需刷新。断开或关闭大盘会清除页面内的凭证。

## 启用顺序

1. 检查目标 D1 的待执行迁移，在发布 Worker 前应用到 `0011_agent_operations.sql`。已有库若落后于 0010，请先评估旧迁移对居民年龄、关系和补贴的影响。新本地开发库可执行 `pnpm db:migrate:local`。
2. 为 Worker 配置已有的 `EDEN_ADMIN_TOKEN` Secret。本地使用不纳入 Git 的 `apps/world-worker/.dev.vars`。管理接口要求 `X-Eden-Admin-Token`，未配置时拒绝访问，即使 WAF 为日志模式也一样。管理员密钥只用于管理，不能发给 Agent。
3. 首次启动先加载世界快照以创建居民。选择居民并勾选授权工具。面板默认只勾选查询自身调用，签发有效期 24 小时。保存一次性展示的凭证，MCP 客户端在 HTTPS 请求中使用 `Authorization: Bearer <credential>`。D1 只保存摘要。
4. 匿名 MCP 仍能初始化、列出公共工具目录并调用 `eden_get_world_status`。其他工具需要授权。原 `X-Eden-MCP-Client` 不再用于身份识别。调用身份、投票人、控制人及雇主由服务端确定。凭证绑定单个居民，双居民操作中另一位是交互对象。错误码 `-32003` 表示身份或授权不符，`-32004` 表示调用已停止。
5. SSH 桥的 `possess` 通过 MCP 执行。只在受信任的本机或 SSH 本地转发环境使用，为桥进程单独注入有 `eden_possess_agent` 权限的 `EDEN_MCP_TOKEN`。远端 Worker 要求 HTTPS。不要在 TCP 终端输入凭证。直接访问 `/api/internal/possess` 需要管理员身份。

## 查询与诊断

管理接口前缀为 `/api/agent-ops`。GET 根路径读取居民、凭证元数据、运行中的节点及告警。其他操作均为 POST JSON。

| 路径 | 字段 | 用途 |
| --- | --- | --- |
| /credentials | agent, tools[], hours（1 至 720） | 创建独立调用身份 |
| /revoke | principal | 撤销凭证并取消其正在执行的调用链 |
| /stop | agent, stopped（布尔值） | 停止或恢复居民的新任务 |
| /cancel | trace | 仅取消该 trace_id 下的运行节点 |
| /query | sql | 查询调用记录 |
| /diagnose | {} | 立即计算并归并告警 |
| /ack | id | 确认告警，不清除历史 |

授权工具 `eden_query_spans` 接收相同的 sql 参数。服务端强制限定当前凭证的 principal，管理员可查询所有身份。SQL 只支持 agent_spans 表的 SELECT、AND 比较、单列 GROUP BY 和 ORDER BY，以及 COUNT、SUM、AVG、MIN、MAX 聚合。最多 200 行。不接受联表、子查询、多语句或注释。

```sql
SELECT operation, COUNT(*), AVG(duration_ms), SUM(tokens)
FROM agent_spans GROUP BY operation
```

```sql
SELECT started_at, trace_id, agent_id, operation, duration_ms, error_code
FROM agent_spans WHERE status = 'error' ORDER BY started_at DESC LIMIT 30
```

trace_id 对应根节点，parent_id 指向直接父节点。duration_ms 包含子节点的耗时。token_source 中 reported 为供应商返回的总量，estimated 为估算值，input 表示仅输入量，可能来自本地估算。不要将三种口径的合计作为账单。遥测表不记录提示词、工具参数、原始异常或模型回复。原有世界历史、记忆和归档各自保留原有策略。

现有定时任务每 15 分钟扫描最近一小时。失败、耗时达到 5 秒、单节点用量达到 10000 tokens、运行达到 15 分钟分别触发告警。按 15 分钟时段、居民、操作和规则归并，每轮处理最多 50 组。选取峰值样本，优先展示报错或最慢的直接子调用。诊断使用规则生成复测建议，写入管理面板并输出结构化日志，不发送外部消息或执行修复。调用记录保留 7 天，告警保留 30 天。

停机为协作式。D1 持久化停机状态，拒绝新的受管执行和派生调用，已排期的旧心跳在恢复后仍失效。浏览请求每 500 毫秒检查取消状态。无法强行中断已经提交给第三方的计算或撤回已提交的数据库事务。受管悬赏在交付前因停机取消时，对仍在托管的款项做幂等退款。交付后需走正常验收流程。停机不冻结人口老化、被动收款等世界规则，也不替代人类用户接口的登录授权。
