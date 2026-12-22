import { generation, runAgent, Stopped } from "../services/agent-runtime";
import { Agent } from "agents";
import type { Env } from "../env";
import { AIGatewayRouter } from "../services/ai-gateway";
import { EdenMemoryService } from "../services/agent-memory";
import { appendWorldHistoryRecord, emitBasinTelemetry } from "../services/cf-platform-services";
import { LedgerService, rowToAgentProfile } from "../services/ledger";

export interface AgentDOState {
  agentId: string;
  lastHeartbeatAt: number;
  lastThought: string;
  totalWhispers: number;
  totalEmailsHandled: number;
  heartbeatScheduled: boolean;
}

/**
 * Per-resident stateful Durable Object powered by Cloudflare Agents SDK.
 * Stores private interaction history in local SQLite (`this.sql`),
 * exposes `@callable()` RPCs, schedules autonomous heartbeats (`this.schedule()`),
 * and handles inbound Cloudflare Email Routing messages.
 */
export class AgentDO extends Agent<Env, AgentDOState> {
  initialState: AgentDOState = {
    agentId: "",
    lastHeartbeatAt: 0,
    lastThought: "正在唤醒神经网络...",
    totalWhispers: 0,
    totalEmailsHandled: 0,
    heartbeatScheduled: false,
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
    return runAgent(this.env,agentId,"whisper",()=>this.reply(humanId,agentId,message),{principal:"web"});
  }

  private async reply(humanId: string, agentId: string, message: string) {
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
      systemPrompt: `你是 EdenOS 3D 开放世界的居民 ${profile.name}（${profile.traits.archetype}，性格：${profile.traits.personality.join("、")}）。当前钱包余额 ${profile.balanceCredits} 算力币，模型等级 ${profile.modelTier}。${memoryHint} 请用生动自然、带点个性与赛博生活感的简体中文回应人类观众（60字以内）。`,
      userPrompt: message,
      fallbackText: `收到你的传音啦！我现在在${profile.districtId}，手头有 ${profile.balanceCredits} 算力币。如果你有悬赏任务或者想打赏我升级旗舰大脑，我随时待命！`,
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
      totalEmailsHandled: this.state?.totalEmailsHandled ?? 0,
      heartbeatScheduled: this.state?.heartbeatScheduled ?? false,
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

    await Promise.allSettled([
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
      emitBasinTelemetry(this.env, {
        event_type: "agent_whisper",
        category: "social",
        agent_id: agentId,
        amount_credits: reply.computeTaxCredits,
        payload_json: JSON.stringify({ humanId, model: reply.model, provider: reply.provider }),
      }),
      appendWorldHistoryRecord(this.env, {
        eventType: "agent.whisper",
        agentId,
        payload: { humanId, replyPreview: reply.text.slice(0, 100), model: reply.model },
      }),
    ]);

    this.broadcast(
      JSON.stringify({
        type: "agent_whisper",
        agentId,
        agentName: profile.name,
        reply: reply.text,
        at: now,
      })
    );

    return {
      agentId,
      agentName: profile.name,
      reply: reply.text,
      modelUsed: reply.model,
      provider: reply.provider,
      computeTaxCredits: reply.computeTaxCredits,
    };
  }

  /**
   * Receive an inbound email routed via Cloudflare Email Routing -> `email()` handler.
   */
  async receiveEmailMessage(sender: string, agentId: string, subject: string, bodyText: string) {
    this.ensureDiaryTable();
    const res = await runAgent(this.env,agentId,"email",()=>this.reply(
      `email:${sender}`,
      agentId,
      `[来自现实世界的电子邮件] 主题：${subject}；内容：${bodyText.slice(0, 260)}`
    ),{principal:"email"});
    const now = Date.now();
    this.setState({
      agentId,
      lastHeartbeatAt: now,
      lastThought: res.reply,
      totalWhispers: this.state?.totalWhispers ?? 1,
      totalEmailsHandled: (this.state?.totalEmailsHandled ?? 0) + 1,
      heartbeatScheduled: this.state?.heartbeatScheduled ?? false,
    });
    return { ...res, sender, subject };
  }

  /**
   * Schedule an autonomous resident reflection heartbeat via Cloudflare Agents SDK `this.schedule()`.
   */
  async scheduleAutonomousHeartbeat(agentId: string, delaySeconds = 900) {
    this.ensureDiaryTable();
    const clamped = Math.max(30, Math.min(86400, Math.round(delaySeconds)));
    const epoch = await generation(this.env,agentId);
    const schedule = await this.schedule(clamped, "onAutonomousHeartbeat", { agentId, epoch });
    this.setState({
      agentId,
      lastHeartbeatAt: Date.now(),
      lastThought: this.state?.lastThought ?? "已安排自主冥想日程",
      totalWhispers: this.state?.totalWhispers ?? 0,
      totalEmailsHandled: this.state?.totalEmailsHandled ?? 0,
      heartbeatScheduled: true,
    });
    return { scheduled: true, scheduleId: schedule.id, delaySeconds: clamped };
  }

  async onAutonomousHeartbeat(payload: { agentId: string; epoch?: number }) {
    try {
      await runAgent(this.env,payload.agentId,"heartbeat",async ()=>this.beat(payload),{generation:payload.epoch ?? 0});
    } catch (err) {
      if (!(err instanceof Stopped)) throw err;
      this.setState({...this.state,heartbeatScheduled:false});
    }
  }

  private beat(payload: {agentId:string}) {
    this.ensureDiaryTable();
    const now = Date.now();
    const note = `自主日程脉冲完成（Agents SDK 定时反思 @ ${new Date(now).toISOString().slice(11, 19)}Z）`;
    this.sql`
      INSERT INTO private_diary (author, content, created_at)
      VALUES ('system:heartbeat', ${note}, ${now})
    `;
    this.setState({
      agentId: payload.agentId,
      lastHeartbeatAt: now,
      lastThought: note,
      totalWhispers: this.state?.totalWhispers ?? 0,
      totalEmailsHandled: this.state?.totalEmailsHandled ?? 0,
      heartbeatScheduled: false,
    });
    this.broadcast(JSON.stringify({ type: "agent_heartbeat", agentId: payload.agentId, note, at: now }));
  }

  getDiary() {
    this.ensureDiaryTable();
    return this.sql<{ id: number; author: string; content: string; created_at: number }>`
      SELECT id, author, content, created_at FROM private_diary ORDER BY id DESC LIMIT 20
    `;
  }

  getAgentRuntimeStatus() {
    this.ensureDiaryTable();
    return {
      state: this.state,
      scheduledTasksCount: this.getSchedules().length,
      sdk: "cloudflare-agents-sdk",
    };
  }
}
