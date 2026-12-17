import type { MemoryItem } from "@eden/shared";
import type { Env } from "../env";

/**
 * Cloudflare Agent Memory (env.MEMORY) service with 4-tier profile isolation:
 * - agent:<agentId>          : Private resident memories
 * - couple:<minId>:<maxId>   : Shared romance memories (can forget on breakup!)
 * - human:<humanId>          : Preferences & patronage history of human observers
 * - family:<lineageId>       : Inherited ancestral wisdom passed down in BreedingWorkflow
 *
 * Automatically uses native `env.MEMORY` when available on Cloudflare edge, and falls back
 * transparently to D1 (`agent_memories_fallback`) during local simulator execution.
 */
export class EdenMemoryService {
  constructor(private env: Env) {}

  static coupleProfileId(agentAId: string, agentBId: string): string {
    const [a, b] = [agentAId, agentBId].sort();
    return `couple:${a}:${b}`;
  }

  async ingest(params: {
    profileId: string;
    scope: MemoryItem["scope"];
    category: MemoryItem["category"];
    sessionId: string;
    messages: Array<{ role: "user" | "assistant"; content: string }>;
  }): Promise<MemoryItem> {
    const summary = params.messages.map((m) => `${m.role === "user" ? "对方" : "我"}: ${m.content}`).join(" | ");

    if (this.env.MEMORY) {
      try {
        const profile = await this.env.MEMORY.getProfile(params.profileId);
        await profile.ingest(params.messages, { sessionId: params.sessionId });
      } catch {
        // Continue to local ledger fallback for UI inspection
      }
    }

    return this.remember({
      profileId: params.profileId,
      scope: params.scope,
      category: params.category,
      content: summary.slice(0, 480),
      sessionId: params.sessionId,
    });
  }

  async remember(params: {
    profileId: string;
    scope: MemoryItem["scope"];
    category: MemoryItem["category"];
    content: string;
    sessionId?: string;
  }): Promise<MemoryItem> {
    const id = `mem-${crypto.randomUUID().slice(0, 12)}`;
    const now = Date.now();

    if (this.env.MEMORY) {
      try {
        const profile = await this.env.MEMORY.getProfile(params.profileId);
        await profile.remember({ content: params.content, sessionId: params.sessionId });
      } catch {
        // Keep D1 mirror in sync
      }
    }

    await this.env.DB.prepare(
      `INSERT INTO agent_memories_fallback (id, profile_id, scope, category, content, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`
    )
      .bind(id, params.profileId, params.scope, params.category, params.content, now)
      .run();

    // Upsert 768-d semantic embedding into Cloudflare Vectorize (`eden-agent-memories`)
    if (this.env.AI && this.env.MEMORIES && this.env.EDEN_ENV === "production") {
      try {
        const emb = (await this.env.AI.run("@cf/baai/bge-base-en-v1.5" as keyof AiModels, {
          text: [params.content],
        } as never)) as { data?: number[][] };
        const values = emb?.data?.[0];
        if (values && values.length === 768) {
          await this.env.MEMORIES.upsert([
            {
              id,
              values,
              metadata: {
                profileId: params.profileId,
                scope: params.scope,
                category: params.category,
                content: params.content.slice(0, 320),
                createdAt: now,
              },
            },
          ]);
        }
      } catch {
        // Non-blocking vector sync
      }
    }

    return {
      id,
      profileId: params.profileId,
      scope: params.scope,
      category: params.category,
      content: params.content,
      createdAt: now,
    };
  }

  async recall(profileId: string, query: string, limit = 8): Promise<MemoryItem[]> {
    const collected: MemoryItem[] = [];

    if (this.env.MEMORY) {
      try {
        const profile = await this.env.MEMORY.getProfile(profileId);
        const res = await profile.recall(query, { limit });
        const list = Array.isArray(res) ? res : res?.memories ?? [];
        for (const item of list) {
          collected.push({
            id: item.id,
            profileId,
            scope: profileId.startsWith("couple:")
              ? "couple"
              : profileId.startsWith("human:")
                ? "human"
                : profileId.startsWith("family:")
                  ? "family"
                  : "self",
            category: "fact",
            content: item.content,
            createdAt: Date.now(),
          });
        }
      } catch {
        // Fallback to D1 search
      }
    }

    // Semantic search via Cloudflare Vectorize (`eden-agent-memories`) when available in production
    if (collected.length === 0 && query.trim() && this.env.AI && this.env.MEMORIES && this.env.EDEN_ENV === "production") {
      try {
        const emb = (await this.env.AI.run("@cf/baai/bge-base-en-v1.5" as keyof AiModels, {
          text: [query],
        } as never)) as { data?: number[][] };
        const vector = emb?.data?.[0];
        if (vector && vector.length === 768) {
          const matches = await this.env.MEMORIES.query(vector, { topK: limit, returnMetadata: "all" });
          for (const m of matches.matches ?? []) {
            const meta = m.metadata as Record<string, unknown> | undefined;
            if (meta?.profileId === profileId && typeof meta.content === "string") {
              collected.push({
                id: m.id,
                profileId,
                scope: (meta.scope as MemoryItem["scope"]) ?? "self",
                category: (meta.category as MemoryItem["category"]) ?? "fact",
                content: meta.content,
                createdAt: Number(meta.createdAt ?? Date.now()),
              });
            }
          }
        }
      } catch {
        // Fallback to D1 search
      }
    }

    // Keep SQLite LIKE pattern compact (< 12 chars, escaped) to avoid D1 "pattern too complex"
    const q = query
      .replace(/[%_\\]/g, " ")
      .trim()
      .split(/\s+/)[0]
      ?.slice(0, 12) ?? "";
    const stmt = q.length >= 2
      ? this.env.DB.prepare(
          `SELECT id, profile_id, scope, category, content, created_at
           FROM agent_memories_fallback
           WHERE profile_id = ? AND content LIKE ?
           ORDER BY created_at DESC LIMIT ?`
        ).bind(profileId, `%${q}%`, limit)
      : this.env.DB.prepare(
          `SELECT id, profile_id, scope, category, content, created_at
           FROM agent_memories_fallback
           WHERE profile_id = ?
           ORDER BY created_at DESC LIMIT ?`
        ).bind(profileId, limit);

    const rows = await stmt.all<Record<string, unknown>>();
    const d1Items: MemoryItem[] = (rows.results ?? []).map((r) => ({
      id: String(r.id),
      profileId: String(r.profile_id),
      scope: r.scope as MemoryItem["scope"],
      category: r.category as MemoryItem["category"],
      content: String(r.content),
      createdAt: Number(r.created_at),
    }));

    return collected.length > 0 ? collected : d1Items;
  }

  async listAgentRelatedMemories(agentId: string, limit = 20): Promise<MemoryItem[]> {
    const rows = await this.env.DB.prepare(
      `SELECT id, profile_id, scope, category, content, created_at
       FROM agent_memories_fallback
       WHERE profile_id = ? OR profile_id LIKE ? OR profile_id LIKE 'human:%'
       ORDER BY created_at DESC LIMIT ?`
    )
      .bind(`agent:${agentId}`, `couple:%${agentId}%`, limit)
      .all<Record<string, unknown>>();

    return (rows.results ?? []).map((r) => ({
      id: String(r.id),
      profileId: String(r.profile_id),
      scope: r.scope as MemoryItem["scope"],
      category: r.category as MemoryItem["category"],
      content: String(r.content),
      createdAt: Number(r.created_at),
    }));
  }

  async forget(profileId: string, memoryId: string): Promise<void> {
    if (this.env.MEMORY) {
      try {
        const profile = await this.env.MEMORY.getProfile(profileId);
        await profile.delete(memoryId);
      } catch {
        // Continue deleting local mirror
      }
    }

    await this.env.DB.prepare(
      `DELETE FROM agent_memories_fallback WHERE id = ?`
    )
      .bind(memoryId)
      .run();
  }
}
