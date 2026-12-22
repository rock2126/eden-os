import { useState } from "react";
import { Activity, KeyRound, ShieldCheck } from "lucide-react";
import "./agent-operations.css";

interface Overview {
  agents: { id: string; name: string; stopped: number }[];
  tools: string[];
  credentials: {
    principal: string;
    agent_id: string;
    tools: string;
    expires_at: number;
    revoked_at: number | null;
  }[];
  running: { agent_id: string; operation: string; trace_id: string; started_at: number }[];
  alerts: {
    id: string;
    agent_id: string;
    diagnosis: string;
    recommendation: string;
    trace_id: string;
    acknowledged_at: number | null;
    detected_at: number;
  }[];
}
type Row = Record<string, string | number | null>;
const recent =
  "SELECT started_at, agent_id, operation, status, duration_ms, tokens, trace_id FROM agent_spans ORDER BY started_at DESC LIMIT 30";
const clock = (ms: number) => new Date(ms).toLocaleString("zh-CN", { hour12: false });

export function AgentOperations() {
  const [secret, key] = useState("");
  const [overview, load] = useState<Overview>();
  const [selected, choose] = useState("");
  const [tools, scope] = useState<string[]>(["eden_query_spans"]);
  const [issued, show] = useState("");
  const [sql, edit] = useState(recent);
  const [rows, result] = useState<Row[]>();
  const [busy, lock] = useState(false);
  const [error, warn] = useState("");
  const agent = overview?.agents.find((a) => a.id === selected) ?? overview?.agents[0];
  async function call(path = "", body?: object) {
    const res = await fetch("/api/agent-ops" + path, {
      method: body ? "POST" : "GET",
      headers: { "Content-Type": "application/json", "X-Eden-Admin-Token": secret },
      cache: "no-store",
      body: JSON.stringify(body),
    });
    if (!res.ok)
      throw Error(
        res.status === 403
          ? "管理员凭证无效或未配置"
          : res.status === 400
            ? "请检查查询语法和参数"
            : "请求失败，状态码 " + res.status,
      );
    return res.json();
  }
  async function execute(path = "", body?: object) {
    lock(true);
    warn("");
    try {
      if (path === "/query") {
        result((await call(path, body)).rows);
        return;
      }
      if (path) {
        const out = await call(path, body);
        if (path === "/credentials") show(out.token);
        if (path === "/revoke") show("");
      }
      load(await call());
    } catch (e) {
      warn(e instanceof Error ? e.message : "请求失败");
    } finally {
      lock(false);
    }
  }
  function query(q: string) {
    edit(q);
    result(undefined);
    void execute("/query", { sql: q });
  }
  const visible = overview?.credentials.filter(
    (c) => c.agent_id === agent?.id && !c.revoked_at && c.expires_at > Date.now(),
  );
  const alerts = overview?.alerts.filter((a) => !a.acknowledged_at);
  const fields = Object.keys(rows?.[0] ?? {});
  return (
    <details className="ops hud-card">
      <summary>
        <ShieldCheck size={16} /> Agent 运行管理 <small>管理员</small>
      </summary>
      <fieldset disabled={busy}>
        {!overview ? (
          <form
            className="ops-line"
            onSubmit={(e) => {
              e.preventDefault();
              void execute();
            }}
          >
            <input
              aria-label="管理员凭证"
              type="password"
              autoComplete="off"
              placeholder="输入管理员凭证"
              value={secret}
              onChange={(e) => key(e.target.value)}
            />
            <button className="btn-soft" disabled={!secret}>
              连接
            </button>
          </form>
        ) : (
          <>
            <div className="ops-line">
              <strong>
                <Activity size={14} /> {overview.running.length} 个运行节点 · {alerts?.length} 条待确认告警
              </strong>
              <button onClick={() => execute()}>刷新</button>
              <button onClick={() => execute("/diagnose", {})}>运行诊断</button>
              <button
                onClick={() => {
                  key("");
                  load(undefined);
                  show("");
                  result(undefined);
                  warn("");
                  edit(recent);
                  scope(["eden_query_spans"]);
                  choose("");
                }}
              >
                断开
              </button>
            </div>
            {agent && (
              <div className="ops-line">
                <select
                  aria-label="管理居民"
                  value={agent.id}
                  onChange={(e) => {
                    choose(e.target.value);
                    show("");
                    scope(["eden_query_spans"]);
                  }}
                >
                  {overview.agents.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name} · {a.id}
                      {a.stopped ? " · 已停机" : ""}
                    </option>
                  ))}
                </select>
                <button
                  className={agent.stopped ? "" : "ops-stop"}
                  onClick={() => execute("/stop", { agent: agent.id, stopped: !agent.stopped })}
                >
                  {agent.stopped ? "恢复新任务" : "停止该居民及调用链"}
                </button>
              </div>
            )}
            {agent && (
              <details>
                <summary>
                  <KeyRound size={14} /> MCP 身份与权限 · {visible?.length} 个有效凭证
                </summary>
                <div className="ops-tools">
                  {overview.tools.map((tool) => (
                    <label key={tool}>
                      <input
                        type="checkbox"
                        checked={tools.includes(tool)}
                        onChange={(e) =>
                          scope(e.target.checked ? [...tools, tool] : tools.filter((t) => t !== tool))
                        }
                      />
                      {tool}
                    </label>
                  ))}
                </div>
                <button
                  disabled={!tools.length}
                  onClick={() => execute("/credentials", { agent: agent.id, tools })}
                >
                  签发 24 小时凭证
                </button>
                {issued && (
                  <div className="ops-line">
                    仅本次显示
                    <input
                      type="text"
                      autoComplete="off"
                      aria-label="新签发的 MCP 凭证"
                      value={issued}
                      readOnly
                      onFocus={(e) => e.target.select()}
                    />
                    <button onClick={() => show("")}>隐藏并清除</button>
                  </div>
                )}
                {visible?.map((c) => (
                  <div className="ops-line" key={c.principal}>
                    <code>{c.principal}</code>
                    <span>
                      {JSON.parse(c.tools).join(" · ")} · {clock(c.expires_at)} 到期
                    </span>
                    <button onClick={() => execute("/revoke", { principal: c.principal })}>撤销</button>
                  </div>
                ))}
              </details>
            )}
            {overview.running.map((s, i) => (
              <div key={i} className="ops-line">
                {s.agent_id} · {s.operation} · {clock(s.started_at)}
                <button onClick={() => execute("/cancel", { trace: s.trace_id })}>终止整条调用链</button>
              </div>
            ))}
            {alerts?.map((a) => (
              <article key={a.id}>
                <b>
                  {a.agent_id} · {clock(a.detected_at)}
                </b>
                <div>{a.diagnosis}</div>
                <div>{a.recommendation}</div>
                <button
                  onClick={() =>
                    query("SELECT * FROM agent_spans WHERE trace_id = '" + a.trace_id + "' ORDER BY started_at")
                  }
                >
                  查看调用链
                </button>
                <button onClick={() => execute("/ack", { id: a.id })}>确认告警</button>
              </article>
            ))}
            <h4>SQL 调用追踪 · 最近 7 天</h4>
            <textarea aria-label="遥测 SQL" rows={3} value={sql} onChange={(e) => edit(e.target.value)} />
            <div className="ops-line">
              <button onClick={() => query(sql)}>执行查询</button>
              <button onClick={() => query(recent)}>最近调用</button>
              <button
                onClick={() =>
                  query(
                    "SELECT operation, COUNT(*), AVG(duration_ms), SUM(tokens) FROM agent_spans GROUP BY operation",
                  )
                }
              >
                按操作汇总
              </button>
            </div>
            {rows && (
              <div className="ops-table">
                {rows.length ? (
                  <table>
                    <thead>
                      <tr>
                        {fields.map((f) => (
                          <th key={f}>{f}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map((row, i) => (
                        <tr key={i}>
                          {fields.map((f) => (
                            <td key={f}>
                              {f === "trace_id" ? (
                                <button
                                  onClick={() =>
                                    query(
                                      "SELECT * FROM agent_spans WHERE trace_id = '" +
                                        row[f] +
                                        "' ORDER BY started_at",
                                    )
                                  }
                                >
                                  {row[f]}
                                </button>
                              ) : f === "started_at" ? (
                                clock(Number(row[f]))
                              ) : (
                                (row[f] ?? "—")
                              )}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ) : (
                  "暂无匹配记录"
                )}
              </div>
            )}
          </>
        )}
        {error && <p role="alert">{error}</p>}
      </fieldset>
    </details>
  );
}
