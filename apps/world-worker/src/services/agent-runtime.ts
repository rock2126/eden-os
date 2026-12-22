import { AsyncLocalStorage } from "node:async_hooks";
import type { Env } from "../env";

interface Span {
  trace: string;
  id: string;
  agent: string;
  principal: string;
}
interface Usage {
  model?: string;
  provider?: string;
  tokens?: number;
  source?: "reported" | "estimated" | "input";
}

// Only the AsyncLocalStorage handle is shared. A concurrent request never
// inherits the caller, trace or cancellation state of another request.
const active = new AsyncLocalStorage<Span>();
export const currentSpan = () => active.getStore();

export class Stopped extends Error {
  constructor() {
    super("AGENT_STOPPED");
  }
}

export async function generation(env: Env, agent: string) {
  const policy = await env.DB.prepare("SELECT stopped,generation FROM agent_stops WHERE agent_id=?")
    .bind(agent)
    .first<{ stopped: number; generation: number }>();
  if (policy?.stopped) throw new Stopped();
  return policy?.generation ?? 0;
}

export async function checkpoint(env: Env) {
  const ctx = currentSpan();
  if (!ctx) return;
  const root = await env.DB.prepare("SELECT status FROM agent_spans WHERE span_id=?")
    .bind(ctx.trace)
    .first<{ status: string }>();
  if (root?.status !== "running") throw new Stopped();
}

const stopSql = `UPDATE agent_spans SET status='cancelled',error_code='AGENT_STOPPED',
  duration_ms=MAX(0,?-started_at) WHERE status='running' AND trace_id`;

export async function setStopped(env: Env, agent: string, stop: boolean) {
  const now = Date.now();
  const changes = [
    env.DB.prepare(
      `INSERT INTO agent_stops VALUES (?,1,?,?)
    ON CONFLICT(agent_id) DO UPDATE SET stopped=excluded.stopped,
    generation=generation+1,changed_at=excluded.changed_at WHERE stopped<>excluded.stopped`,
    ).bind(agent, Number(stop), now),
  ];
  if (stop)
    changes.push(
      env.DB.prepare(
        `${stopSql} IN
    (SELECT trace_id FROM agent_spans WHERE agent_id=? AND status='running')`,
      ).bind(now, agent),
    );
  await env.DB.batch(changes);
}

export async function cancelTrace(env: Env, trace: string) {
  return (
    await env.DB.prepare(stopSql + "=?")
      .bind(Date.now(), trace)
      .run()
  ).meta.changes;
}

export async function revoke(env: Env, principal: string) {
  const now = Date.now();
  await env.DB.batch([
    env.DB.prepare("UPDATE agent_credentials SET revoked_at=? WHERE principal=?").bind(now, principal),
    env.DB.prepare(stopSql + " IN (SELECT trace_id FROM agent_spans WHERE principal=? AND status='running')").bind(
      now,
      principal,
    ),
  ]);
}

export async function runAgent<T>(
  env: Env,
  agent: string,
  operation: string,
  work: () => Promise<T>,
  options: { principal?: string; usage?: (out: T) => Usage; generation?: number } = {},
): Promise<T> {
  const parent = currentSpan();
  const id = crypto.randomUUID();
  const principal = parent?.principal ?? options.principal ?? "system";
  const trace = parent?.trace ?? id;
  const started = Date.now();
  // Acquire the lease and check the parent in one statement. Only a running
  // root may spawn children, including after a quick stop/resume.
  const acquired = await env.DB.prepare(
    `INSERT INTO agent_spans
    (span_id,trace_id,parent_id,agent_id,principal,operation,started_at,status)
    SELECT ?,?,?,?,?,?,?,'running'
    WHERE NOT EXISTS (SELECT 1 FROM agent_stops WHERE agent_id=? AND stopped=1)
      AND (? IS NULL OR COALESCE((SELECT generation FROM agent_stops WHERE agent_id=?),0)=?)
      AND (? IS NULL OR EXISTS (SELECT 1 FROM agent_spans WHERE span_id=? AND status='running'))
      AND (? NOT LIKE 'mcp:%' OR EXISTS (SELECT 1 FROM agent_credentials
        WHERE principal=? AND revoked_at IS NULL AND expires_at>?))`,
  )
    .bind(
      id,
      trace,
      parent?.id ?? null,
      agent,
      principal,
      operation,
      started,
      agent,
      options.generation ?? null,
      agent,
      options.generation ?? null,
      parent?.id ?? null,
      trace,
      principal,
      principal,
      started,
    )
    .run();
  if (!acquired.meta.changes) throw new Stopped();
  const finish = async (status: string, error: string | null, usage: Usage = {}) => {
    const result = await env.DB.prepare(
      `UPDATE agent_spans SET duration_ms=?,status=?,error_code=?,
      model=?,provider=?,tokens=?,token_source=? WHERE span_id=? AND status='running'`,
    )
      .bind(
        Math.max(0, Date.now() - started),
        status,
        error,
        usage.model?.slice(0, 128) ?? null,
        usage.provider ?? null,
        usage.tokens ?? null,
        usage.source ?? null,
        id,
      )
      .run();
    if (!result.meta.changes) throw new Stopped();
  };
  return active.run({ trace, id, agent, principal }, async () => {
    let out: T;
    try {
      out = await work();
    } catch (err) {
      const stopped = err instanceof Stopped;
      const code =
        err instanceof Error && /not found/i.test(err.message)
          ? "NOT_FOUND"
          : err instanceof Error && /timeout|timed out/i.test(err.message)
            ? "TIMEOUT"
            : err instanceof Error && /quota|rate limit/i.test(err.message)
              ? "QUOTA"
              : "EXECUTION_FAILED";
      await finish(stopped ? "cancelled" : "error", stopped ? "AGENT_STOPPED" : code);
      throw err;
    }
    await finish("ok", null, options.usage?.(out));
    return out;
  });
}

// Abort fetches across isolates. For bindings without AbortSignal support,
// discard late results at the next checkpoint and do not start more work.
export async function controlledFetch(env: Env, url: string, init: RequestInit, timeout = 15000) {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = setTimeout(() => controller.abort(), timeout);
  let done = false;
  async function poll() {
    try {
      await checkpoint(env);
    } catch {
      controller.abort();
    }
    if (!done && !controller.signal.aborted) timer = setTimeout(poll, 500);
  }
  timer = setTimeout(poll, 500);
  try {
    const response = await fetch(url, { ...init, signal: controller.signal });
    const reader = response.body?.getReader();
    const decoder = new TextDecoder();
    let text = "";
    if (reader) {
      let remaining = 512 * 1024;
      try {
        while (response.ok && remaining > 0) {
          const { value, done } = await reader.read();
          if (done) break;
          text += decoder.decode(value.subarray(0, remaining), { stream: true });
          remaining -= value.byteLength;
        }
        text += decoder.decode();
      } finally {
        await reader.cancel();
      }
    }
    return { ok: response.ok, text };
  } finally {
    done = true;
    clearTimeout(timer);
    clearTimeout(deadline);
  }
}
