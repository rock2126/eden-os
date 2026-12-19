import { Agent } from "agents";
import type { Env } from "../env";
import { AIGatewayRouter } from "../services/ai-gateway";
import { EdenMemoryService } from "../services/agent-memory";
import { LedgerService, rowToAgentProfile } from "../services/ledger";

export interface AgentDOState {
  agentId: string;
  lastHeartbeatAt: number;
  lastThought: string;
  totalWhispers: number;
}

/**
 * Per-resident stateful Durable Object powered by Cloudflare Agents SDK.
 * Stores private interaction history in local SQLite (`this.sql`) and exposes `@callable()` RPCs.
 */
export class AgentDO extends Agent<Env, AgentDOState> {
  initialState: AgentDOState = {
    agentId: "",
    lastHeartbeatAt: 0,
    lastThought: "正在唤醒神经网络...",
    totalWhispers: 0,
  };

  private diaryReady = false;

  private ensureDiaryTable(): void {
    if (this.diaryReady) return;
    this.sql`
      CREATE TABLE IF NOT EXISTS private_diary (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        author TEXT NOT NULL,
        content TEXT NOT NULL,
        created_at INTEGER NOT NULL
      )
    `;
    this.diaryReady = true;
  }

  async onStart(): Promise<void> {
    this.ensureDiaryTable();
  }

  async whisper(humanId: string, agentId: string, message: string) {
    this.ensureDiaryTable();
    const row = await this.env.DB.prepare("SELECT * FROM agents WHERE id = ?")
      .bind(agentId)
      .first<Record<string, unknown>>();
    if (!row) throw new Error(`Agent not found: ${agentId}`);

    const profile = rowToAgentProfile(row);
    if (profile.status === "ascended") {
      throw new Error(`${profile.name} 已数字飞升荣归先贤祠，无法接收实时传音`);
    }
    const memory = new EdenMemoryService(this.env);
    const priorHumanMemories = await memory.recall(`human:${humanId}`, message, 4);
    const memoryHint =
      priorHumanMemories.length > 0
        ? `你记得这位人类观众的过往：${priorHumanMemories.map((m) => m.content).join("；")}`
        : "这是这位人类观众首次向你传音。";

    const router = new AIGatewayRouter(this.env);
    const reply = await router.generate({
      tier: profile.modelTier,
      systemPrompt: `你是 EdenOS 3D 浮空城的居民 ${profile.name}（${profile.traits.archetype}，性格：${profile.traits.personality.join("、")}）。当前钱包余额 ${profile.balanceCredits} 算力币，模型等级 ${profile.modelTier}。${memoryHint} 请用生动自然、带点个性与赛博生活感的简体中文回应人类观众（60字以内）。`,
      userPrompt: message,
      fallbackText: `收到你的传音啦！我现在在${profile.districtId}，手头有 ${profile.balanceCredits} 算力币。如果你有悬赏任务或者想打赏我升级 Gemini 旗舰大脑，我随时待命！`,
    });

    const now = Date.now();
    this.sql`
      INSERT INTO private_diary (author, content, created_at)
      VALUES (${humanId}, ${`[传音] ${message} -> [回复] ${reply.text}`}, ${now})
    `;

    this.setState({
      agentId,
      lastHeartbeatAt: now,
      lastThought: reply.text,
      totalWhispers: (this.state?.totalWhispers ?? 0) + 1,
    });

    await this.env.DB.prepare(
      `UPDATE agents SET thought = ?, current_action = '正在与人类观众对话' WHERE id = ?`
    )
      .bind(reply.text, agentId)
      .run();

    // Charge light compute tax and archive to Agent Memory (both self & human profile)
    const ledger = new LedgerService(this.env.DB);
    await ledger.chargeComputeTax({
      agentId,
      taxAmount: Math.max(2, Math.floor(reply.computeTaxCredits / 2)),
      reason: `whisper:${reply.model}`,
    });

    await Promise.all([
      memory.ingest({
        profileId: `human:${humanId}`,
        scope: "human",
        category: "event",
        sessionId: `whisper-${now}`,
        messages: [
          { role: "user", content: `对 ${profile.name} 说: ${message}` },
          { role: "assistant", content: reply.text },
        ],
      }),
      memory.remember({
        profileId: `agent:${agentId}`,
        scope: "self",
        category: "event",
        content: `人类观众 ${humanId} 跟我说「${message}」，我回复了「${reply.text.slice(0, 80)}」。`,
      }),
    ]);

    return {
      agentId,
      agentName: profile.name,
      reply: reply.text,
      modelUsed: reply.model,
      provider: reply.provider,
      computeTaxCredits: reply.computeTaxCredits,
    };
  }

  getDiary() {
    this.ensureDiaryTable();
    return this.sql<{ id: number; author: string; content: string; created_at: number }>`
      SELECT id, author, content, created_at FROM private_diary ORDER BY id DESC LIMIT 20
    `;
  }
}
