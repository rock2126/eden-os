import { Hono } from "hono";
import { z } from "zod";
import type { Env } from "../env";
import { cancelTrace, revoke, setStopped } from "./agent-runtime";
import { diagnose, InvalidQuery, selectSpans } from "./agent-observability";
import { issue, isAdmin } from "./agent-identity";
import { toolNames } from "./mcp-server";

const api = new Hono<{ Bindings: Env }>();
export default api;

api.use("*", async (c, next) => {
  c.header("Cache-Control", "no-store");
  if (!(await isAdmin(c.env, c.req.header("X-Eden-Admin-Token")))) return c.json({ error: "Forbidden" }, 403);
  await next();
});
api.onError((err, c) =>
  err instanceof InvalidQuery || err instanceof z.ZodError || err instanceof SyntaxError
    ? c.json({ error: "Invalid query or parameters" }, 400)
    : c.json({ error: "Agent operations unavailable" }, 503),
);

api.get("/", async (c) => {
  const db = c.env.DB;
  const [agents, credentials, running, alerts] = await Promise.all([
    db
      .prepare(
        `SELECT a.id,a.name,COALESCE(s.stopped,0) AS stopped FROM agents a
      LEFT JOIN agent_stops s ON s.agent_id=a.id ORDER BY a.id`,
      )
      .all(),
    db
      .prepare(
        "SELECT principal,agent_id,tools,expires_at,revoked_at FROM agent_credentials WHERE revoked_at IS NULL AND expires_at>? ORDER BY rowid DESC",
      )
      .bind(Date.now())
      .all(),
    db.prepare("SELECT * FROM agent_spans WHERE status='running' ORDER BY started_at LIMIT 100").all(),
    db
      .prepare("SELECT * FROM agent_alerts ORDER BY acknowledged_at IS NULL DESC,detected_at DESC LIMIT 100")
      .all(),
  ]);
  return c.json({
    agents: agents.results,
    credentials: credentials.results,
    tools: toolNames,
    running: running.results,
    alerts: alerts.results,
  });
});

const agentId = z.string().min(1).max(128);
api.post("/credentials", async (c) => {
  const { agent, tools, hours } = z
    .object({
      agent: agentId,
      tools: z
        .array(z.string().refine((t) => toolNames.includes(t)))
        .min(1)
        .max(toolNames.length),
      hours: z.number().int().min(1).max(720).default(24),
    })
    .parse(await c.req.json());
  if (!(await c.env.DB.prepare("SELECT 1 FROM agents WHERE id=?").bind(agent).first()))
    return c.json({ error: "Unknown agent" }, 404);
  return c.json(await issue(c.env, agent, [...new Set(tools)], hours), 201);
});
api.post("/revoke", async (c) => {
  const { principal } = z.object({ principal: z.string().regex(/^mcp:[0-9a-f-]{36}$/) }).parse(await c.req.json());
  await revoke(c.env, principal);
  return c.json({ ok: true });
});
api.post("/stop", async (c) => {
  const { agent, stopped } = z.object({ agent: agentId, stopped: z.boolean() }).parse(await c.req.json());
  if (!(await c.env.DB.prepare("SELECT 1 FROM agents WHERE id=?").bind(agent).first()))
    return c.json({ error: "Unknown agent" }, 404);
  await setStopped(c.env, agent, stopped);
  return c.json({ agent, stopped });
});
api.post("/cancel", async (c) => {
  const { trace } = z.object({ trace: z.string().uuid() }).parse(await c.req.json());
  return c.json({ cancelled: await cancelTrace(c.env, trace) });
});
api.post("/query", async (c) => {
  const { sql } = z.object({ sql: z.string() }).parse(await c.req.json());
  return c.json({ rows: await selectSpans(c.env, sql) });
});
api.post("/diagnose", async (c) => c.json(await diagnose(c.env)));
api.post("/ack", async (c) => {
  const { id } = z.object({ id: z.string().max(300) }).parse(await c.req.json());
  const result = await c.env.DB.prepare(
    "UPDATE agent_alerts SET acknowledged_at=? WHERE id=? AND acknowledged_at IS NULL",
  )
    .bind(Date.now(), id)
    .run();
  return c.json({ acknowledged: result.meta.changes });
});
