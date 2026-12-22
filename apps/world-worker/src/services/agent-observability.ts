import type { Env } from "../env";

const columns = new Set([
  "agent_id",
  "principal",
  "trace_id",
  "span_id",
  "parent_id",
  "operation",
  "started_at",
  "duration_ms",
  "status",
  "model",
  "provider",
  "tokens",
  "token_source",
  "error_code",
]);
const day = 86_400_000;
export class InvalidQuery extends Error {
  constructor() {
    super("Unsupported telemetry SELECT");
  }
}

// Parse a small SELECT grammar. No user SQL fragment, table, alias, expression
// or literal is passed through to D1 without validation or parameter binding.
export async function selectSpans(env: Env, sql: string, principal?: string) {
  if (typeof sql !== "string" || sql.length > 1024) throw new InvalidQuery();
  const match = /^select\s+(.+?)\s+from\s+agent_spans\b(.*)$/i.exec(sql.trim().replace(/\s+/g, " "));
  if (!match) throw new InvalidQuery();
  const column = (value: string) => {
    const key = value.toLowerCase().trim();
    if (!columns.has(key)) throw new InvalidQuery();
    return key;
  };
  const fields =
    match[1] === "*"
      ? [...columns]
      : match[1].split(",").map((field) => {
          const agg = /^(count|avg|max|min|sum)\((\*|tokens|duration_ms)\)$/i.exec(field.trim());
          if (!agg) return column(field);
          const fn = agg[1].toLowerCase(),
            key = agg[2].toLowerCase();
          if (key === "*" && fn !== "count") throw new InvalidQuery();
          return fn + "(" + key + ")";
        });
  if (fields.length > columns.size) throw new InvalidQuery();
  let rest = match[2];
  const where = ["started_at>=?"];
  const args: (number | string)[] = [Date.now() - 7 * day];
  if (principal) {
    where.push("principal=?");
    args.push(principal);
  }
  let prefix = " where ";
  while (rest.toLowerCase().startsWith(prefix)) {
    const cond = /^(\w+)\s*(>=|<=|!=|=|<|>)\s*(?:'([\w.:@/-]{1,160})'|(\d{1,15}))(?= |$)/.exec(
      rest.slice(prefix.length),
    );
    if (!cond || args.length > 12) throw new InvalidQuery();
    where.push(column(cond[1]) + cond[2] + "?");
    args.push(cond[3] ?? Number(cond[4]));
    rest = rest.slice(prefix.length + cond[0].length);
    prefix = " and ";
  }
  const tail = /^(?: group by (\w+))?(?: order by (\w+)(?: (asc|desc))?)?(?: limit (\d{1,3}))?$/i.exec(rest);
  if (!tail) throw new InvalidQuery();
  const group = tail[1] && column(tail[1]);
  const order = tail[2] && column(tail[2]);
  if (group || fields.some((f) => f.includes("("))) {
    if (fields.some((f) => !f.includes("(") && f !== group) || (order && order !== group))
      throw new InvalidQuery();
  }
  const limit = Number(tail[4] ?? 100);
  if (limit < 1 || limit > 200) throw new InvalidQuery();
  const query =
    "SELECT " +
    fields.join(",") +
    " FROM agent_spans WHERE " +
    where.join(" AND ") +
    (group ? " GROUP BY " + group : "") +
    (order ? " ORDER BY " + order + (tail[3]?.toLowerCase() === "desc" ? " DESC" : " ASC") : "") +
    " LIMIT ?";
  return (
    await env.DB.prepare(query)
      .bind(...args, limit)
      .all()
  ).results;
}

const rules = {
  error: [
    "调用失败",
    "沿 trace_id 查看首个失败的子调用，核对该工具的绑定、配额和依赖可用性。修复后用只读请求验证。",
  ],
  slow: [
    "调用耗时达到 5000 ms",
    "比较同一链路的子调用耗时，检查最慢依赖的超时和重试，移出非必要的同步工作后复测。",
  ],
  tokens: ["单次模型用量达到 10000 tokens", "检查检索条数和上下文长度，压缩历史消息并核对模型用量。"],
  stalled: ["调用超过 15 分钟未结束", "核实远端执行状态，必要时终止调用链，确认幂等性后再重试。"],
} as const;

// Inspect the dominant child on the actual example trace, without sending
// prompts, raw errors or credentials to a diagnostic model.
function advice(operation: string, fallback: string) {
  if (operation.startsWith("llm.") || operation.startsWith("system-one."))
    return "按 provider 和 model 比较耗时与用量，检查网关配额、重试和回退。缩小上下文后用同一输入复测。";
  if (operation.includes("browser"))
    return "检查目标服务的响应时间与超时，限定抓取量。用相同目标验证预览是否按时生成。";
  if (operation.includes("sandbox"))
    return "核对容器冷启动与进程退出状态，对比热启动。确认交付状态后再决定是否重跑。";
  if (operation.includes("codemode")) return "在隔离环境复现服务输入，核对执行时限与输出格式，通过后再开放调用。";
  return fallback;
}

// Match each signal independently. Use a stable sample for the peak, then
// inspect its descendants. Never add nested durations together.
export async function diagnose(env: Env, now = Date.now()) {
  const window = 900_000;
  const candidates = await env.DB.prepare(
    `WITH recent AS (
      SELECT *, CAST(started_at / 900000 AS INTEGER) AS bucket FROM agent_spans
      WHERE started_at>=? AND status<>'cancelled'
    ), signals AS (
      SELECT *, 'error' rule,duration_ms value FROM recent WHERE status='error'
      UNION ALL SELECT *, 'stalled',?-started_at FROM recent WHERE status='running' AND started_at<=?
      UNION ALL SELECT *, 'tokens',tokens FROM recent WHERE tokens>=10000
      UNION ALL SELECT *, 'slow',duration_ms FROM recent WHERE duration_ms>=5000
    ), ranked AS (
      SELECT *,COUNT(*) OVER incident AS n,
        ROW_NUMBER() OVER (incident ORDER BY value DESC,span_id) AS rn
      FROM signals WINDOW incident AS (PARTITION BY bucket,agent_id,operation,rule)
    ), incidents AS (
      SELECT * FROM ranked WHERE rn=1 ORDER BY bucket DESC,n DESC LIMIT 50
    )
    SELECT i.agent_id,i.operation,i.rule,i.bucket,i.trace_id,i.n,i.value AS peak,
      i.provider,i.error_code,child.operation AS child,child.status AS child_status,child.duration_ms AS child_ms
    FROM incidents i LEFT JOIN agent_spans child ON child.span_id=(
      SELECT span_id FROM agent_spans s WHERE s.trace_id=i.trace_id AND s.parent_id=i.span_id
      ORDER BY (s.status='error') DESC,s.duration_ms DESC,s.span_id LIMIT 1
    )`,
  )
    .bind(now - 4 * window, now, now - window)
    .all<{
      agent_id: string;
      operation: string;
      rule: keyof typeof rules;
      bucket: number;
      trace_id: string;
      n: number;
      peak: number;
      provider: string | null;
      error_code: string | null;
      child: string | null;
      child_status: string | null;
      child_ms: number | null;
    }>();
  const writes = candidates.results.map((row) => {
    const [signal, plan] = rules[row.rule];
    const id = [row.bucket, row.agent_id, row.operation, row.rule].join("/");
    const cause = row.child
      ? "。重点子调用 " +
        row.child +
        "（" +
        row.child_status +
        "，" +
        (row.child_ms === null ? "仍在执行" : row.child_ms + " ms") +
        "）"
      : "";
    const detail = [row.provider, row.error_code].filter(Boolean).join(" · ");
    const unit = row.rule === "tokens" ? "tokens" : "ms";
    return env.DB.prepare(
      `INSERT INTO agent_alerts
      (id,rule,agent_id,operation,trace_id,detected_at,occurrences,peak,diagnosis,recommendation)
      VALUES (?,?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET occurrences=excluded.occurrences,
      peak=excluded.peak,trace_id=excluded.trace_id,diagnosis=excluded.diagnosis,recommendation=excluded.recommendation
      WHERE excluded.occurrences<>occurrences OR excluded.peak<>peak OR excluded.diagnosis<>diagnosis`,
    ).bind(
      id,
      row.rule,
      row.agent_id,
      row.operation,
      row.trace_id,
      now,
      row.n,
      row.peak,
      row.operation +
        " " +
        signal +
        "，共 " +
        row.n +
        " 次，峰值 " +
        row.peak +
        " " +
        unit +
        (detail ? " · " + detail : "") +
        cause,
      row.error_code === "NOT_FOUND"
        ? "核对目标居民或资源是否存在，修正引用后再发起任务。"
        : row.error_code === "QUOTA"
          ? "检查工具及模型配额，降低并发并在配额恢复后验证。"
          : row.rule === "tokens"
            ? plan
            : advice(row.child ?? row.operation, plan),
    );
  });
  writes.push(
    env.DB.prepare("DELETE FROM agent_spans WHERE started_at<?").bind(now - 7 * day),
    env.DB.prepare("DELETE FROM agent_alerts WHERE detected_at<?").bind(now - 30 * day),
  );
  const results = await env.DB.batch(writes);
  const changed = results.slice(0, -2).reduce((n, r) => n + r.meta.changes, 0);
  if (changed) console.warn(JSON.stringify({ event: "agent.alert", changed }));
  return { changed };
}
