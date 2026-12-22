import type { Env } from "../env";

export interface Identity {
  principal: string;
  agent: string;
  tools: string[];
}

async function digest(secret: string) {
  return new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(secret)));
}
async function fingerprint(secret: string) {
  return Array.from(await digest(secret), (n) => n.toString(16).padStart(2, "0")).join("");
}
export async function isAdmin(env: Env, supplied?: string) {
  if (!env.EDEN_ADMIN_TOKEN || !supplied) return false;
  const [a, b] = await Promise.all([digest(env.EDEN_ADMIN_TOKEN), digest(supplied)]);
  let mismatch = 0;
  for (let i = 0; i < a.length; i++) mismatch |= a[i] ^ b[i];
  return mismatch === 0;
}

export async function issue(env: Env, agent: string, tools: string[], hours: number) {
  const token = crypto.randomUUID() + crypto.randomUUID();
  const principal = "mcp:" + crypto.randomUUID();
  const expiresAt = Date.now() + hours * 3600000;
  await env.DB.prepare("INSERT INTO agent_credentials VALUES (?,?,?,?,?,NULL)")
    .bind(principal, agent, await fingerprint(token), JSON.stringify(tools), expiresAt)
    .run();
  return { principal, agent, tools, expiresAt, token };
}

export async function resolveIdentity(env: Env, authorization?: string): Promise<Identity | null> {
  const token = /^Bearer ([a-f0-9-]{72})$/i.exec(authorization ?? "")?.[1];
  if (!token) return null;
  const row = await env.DB.prepare(
    `SELECT principal,agent_id,tools FROM agent_credentials
    WHERE token_hash=? AND revoked_at IS NULL AND expires_at>?`,
  )
    .bind(await fingerprint(token), Date.now())
    .first<{ principal: string; agent_id: string; tools: string }>();
  return row ? { principal: row.principal, agent: row.agent_id, tools: JSON.parse(row.tools) } : null;
}
