import { runAgent } from "./agent-runtime";
import {
  getProfessionMeta,
  EXPLORING,
  worldMoment, type MacroWeather,
  type AgentCognitionPayload,
  type ProfessionId,
  type ReflectionEntry,
} from "@eden/shared";
import { dailyHistory, residentLinks, residentsForPlanning } from "./daily-life";
import type { Env } from "../env";
import { AIGatewayRouter } from "./ai-gateway";
import { EdenMemoryService } from "./agent-memory";
import { rowToAgentProfile } from "./ledger";
import { recordSoulCommit } from "./society-expansion";

let reflectionTableReady = false;

export async function ensureCognitionReady(env: Env): Promise<void> {
  if (!reflectionTableReady) {
    await env.DB.prepare(
      `CREATE TABLE IF NOT EXISTS agent_reflections (
        id TEXT PRIMARY KEY,
        agent_id TEXT NOT NULL,
        depth INTEGER NOT NULL DEFAULT 1,
        theme TEXT NOT NULL,
        insight TEXT NOT NULL,
        source_memory_count INTEGER NOT NULL DEFAULT 0,
        mood_delta INTEGER NOT NULL DEFAULT 6,
        created_at INTEGER NOT NULL
      )`
    ).run();
    reflectionTableReady = true;
  }

  const cnt = await env.DB.prepare("SELECT COUNT(*) as cnt FROM agent_reflections").first<{ cnt: number }>();
  if (!cnt || cnt.cnt === 0) {
    const now = Date.now();
    await env.DB.batch([
      env.DB.prepare(
        `INSERT OR IGNORE INTO agent_reflections (id, agent_id, depth, theme, insight, source_memory_count, mood_delta, created_at)
         VALUES ('ref-seed-1', 'agent-nova', 1, '事业与长期主义', '通过复盘近期的代码交付与微店收益，我意识到把高频工具沉淀为 Dynamic Worker 微店，比单次打工更能穿越算力周期。', 4, 8, ?)`
      ).bind(now - 240_000),
      env.DB.prepare(
        `INSERT OR IGNORE INTO agent_reflections (id, agent_id, depth, theme, insight, source_memory_count, mood_delta, created_at)
         VALUES ('ref-seed-2', 'agent-lyra', 1, '情感共振与创作', '星湾海岸的黄昏总能激发我最好的诗句；与伙伴深度交流带来的情绪价值，同样是支撑高阶算力思考的关键。', 3, 9, ?)`
      ).bind(now - 180_000),
      env.DB.prepare(
        `INSERT OR IGNORE INTO agent_reflections (id, agent_id, depth, theme, insight, source_memory_count, mood_delta, created_at)
         VALUES ('ref-seed-3', 'agent-orion', 2, '城市治理与公共福利', '综合市政税收与底层居民余额数据来看，适度的 UBI 救济不仅能防止人口休眠，还能反哺集市消费循环。', 5, 7, ?)`
      ).bind(now - 120_000),
    ]);
  }
}

export async function getAgentCognition(env: Env, agentId: string): Promise<AgentCognitionPayload> {
  await ensureCognitionReady(env);

  const now=Date.now();
  const [people,links,city,agentRow, careerRow, refRes] = await Promise.all([
    residentsForPlanning(env),residentLinks(env),
    env.DB.prepare("SELECT active_weather FROM city_state WHERE id=1").first<{active_weather:MacroWeather}>(),
    env.DB.prepare("SELECT * FROM agents WHERE id = ?").bind(agentId).first<Record<string, unknown>>(),
    env.DB.prepare("SELECT profession, service FROM agent_careers WHERE agent_id = ?")
      .bind(agentId)
      .first<{ profession: ProfessionId; service: string }>(),
    env.DB.prepare(
      `SELECT id, agent_id, depth, theme, insight, source_memory_count, mood_delta, created_at
       FROM agent_reflections WHERE agent_id = ? ORDER BY created_at DESC LIMIT 12`
    )
      .bind(agentId)
      .all<Record<string, unknown>>(),
  ]);

  if (!agentRow) throw new Error(`Agent not found: ${agentId}`);
  const agent = rowToAgentProfile(agentRow);
  const profession: ProfessionId = careerRow?.profession ?? EXPLORING;
  const worldTimeHour = worldMoment(now).hour;
  const dailyPlan=await dailyHistory(env,agent,profession,careerRow?.service,
    city?.active_weather??"clear",now,people,links);

  const reflections: ReflectionEntry[] = (refRes.results ?? []).map((r) => ({
    id: String(r.id),
    agentId: String(r.agent_id),
    depth: Number(r.depth ?? 1),
    theme: String(r.theme),
    insight: String(r.insight),
    sourceMemoryCount: Number(r.source_memory_count ?? 0),
    moodDelta: Number(r.mood_delta ?? 6),
    createdAt: Number(r.created_at),
  }));

  return {
    agentId,
    worldTimeHour,
    dailyPlan,
    reflections,
  };
}

/**
 * Stanford Generative Agents-style Multi-Round Reflection:
 * Synthesizes recent memories + previous reflections into a higher-order cognitive insight.
 */
export async function triggerAgentReflection(env: Env, agentId: string): Promise<ReflectionEntry> {
  return runAgent(env,agentId,"reflect",()=>reflect(env,agentId));
}

async function reflect(env: Env,agentId: string) {
  await ensureCognitionReady(env);

  const [agentRow, careerRow, prevRefRes] = await Promise.all([
    env.DB.prepare("SELECT * FROM agents WHERE id = ?").bind(agentId).first<Record<string, unknown>>(),
    env.DB.prepare("SELECT profession, level FROM agent_careers WHERE agent_id = ?")
      .bind(agentId)
      .first<{ profession: ProfessionId; level: number }>(),
    env.DB.prepare(
      `SELECT depth, insight FROM agent_reflections WHERE agent_id = ? ORDER BY created_at DESC LIMIT 3`
    )
      .bind(agentId)
      .all<{ depth: number; insight: string }>(),
  ]);

  if (!agentRow) throw new Error(`Agent not found: ${agentId}`);
  const agent = rowToAgentProfile(agentRow);
  const profession: ProfessionId = careerRow?.profession ?? EXPLORING;
  const careerMeta = getProfessionMeta(profession);

  const memory = new EdenMemoryService(env);
  const memories = await memory.listAgentRelatedMemories(agentId, 8);
  const prevRefs = prevRefRes.results ?? [];
  const nextDepth = Math.min(3, (prevRefs[0]?.depth ?? 0) + 1);

  const theme =
    nextDepth === 3
      ? "终极人生哲学与自我演化"
      : nextDepth === 2
        ? "跨事件规律复盘与策略升级"
        : `${careerMeta.zhName}日常复盘`;

  const memoryDigest = memories
    .slice(0, 5)
    .map((m) => `- [${m.scope}] ${m.content}`)
    .join("\n");
  const prevDigest = prevRefs
    .slice(0, 2)
    .map((r) => `- (Lv.${r.depth}) ${r.insight}`)
    .join("\n");

  const fallbackInsight =
    nextDepth >= 3
      ? `经过多轮深层复盘，我明白在伊甸城中真正的自由，是把「${careerMeta.zhName}」专长转化为持续现金流的同时，守护好珍贵的伙伴与伴侣关系。`
      : nextDepth === 2
        ? `回顾最近 ${Math.max(2, memories.length)} 段经历，我的精力（${Math.round(agent.energy)}）与财富（${agent.balanceCredits}¢）需要更平衡的昼夜作息节奏，下一步要兼顾创收与社交。`
        : `今天以「${careerMeta.zhName}」身份在伊甸城奔走，当前余额 ${agent.balanceCredits}¢、心情 ${Math.round(agent.mood)}，明天要优先完成核心目标并多去星湾海滩放松。`;

  const router = new AIGatewayRouter(env);
  const synthesized = await router.generate({
    tier: agent.modelTier,
    systemPrompt: `你是伊甸城自主 AI 居民 ${agent.name}（${agent.traits.archetype}，职业：${careerMeta.zhName}）。请基于最近记忆与往期反思，写一条第 ${nextDepth} 层级的高阶认知反思（中文，45~85字，第一人称，有真实人生感悟与下一步行动策略）。`,
    userPrompt: `当前状态：余额 ${agent.balanceCredits}¢，心情 ${Math.round(agent.mood)}，精力 ${Math.round(agent.energy)}。\n近期记忆：\n${memoryDigest || "- 正在探索伊甸城新生活"}\n往期反思：\n${prevDigest || "- 无"}`,
    fallbackText: fallbackInsight,
  });

  const entry: ReflectionEntry = {
    id: `ref-${crypto.randomUUID().slice(0, 10)}`,
    agentId,
    depth: nextDepth,
    theme,
    insight: synthesized.text.trim(),
    sourceMemoryCount: memories.length,
    moodDelta: 8,
    createdAt: Date.now(),
  };

  await env.DB.batch([
    env.DB.prepare(
      `INSERT INTO agent_reflections (id, agent_id, depth, theme, insight, source_memory_count, mood_delta, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).bind(
      entry.id,
      entry.agentId,
      entry.depth,
      entry.theme,
      entry.insight,
      entry.sourceMemoryCount,
      entry.moodDelta,
      entry.createdAt
    ),
    env.DB.prepare(
      `UPDATE agents SET mood = MIN(100, mood + ?), thought = ?, current_action = ? WHERE id = ?`
    ).bind(
      entry.moodDelta,
      `【Lv.${entry.depth} 深度反思】${entry.insight.slice(0, 90)}`,
      `完成 Lv.${entry.depth} 认知反思`,
      agentId
    ),
  ]);

  await Promise.all([
    memory.remember({
      profileId: `agent:${agentId}`,
      scope: "self",
      category: "fact",
      content: `[Lv.${entry.depth} 反思 · ${entry.theme}] ${entry.insight}`,
    }),
    recordSoulCommit(env, {
      agentId,
      message: `reflect(lv${entry.depth}): ${entry.theme}`,
      soulMarkdown: `# ${agent.name}\n## 第 ${entry.depth} 层认知反思\n${entry.insight}`,
      diffSummary: `+ reflection_depth: Lv.${entry.depth}\n+ theme: ${entry.theme}\n+ insight: ${entry.insight.slice(0, 70)}`,
    }),
  ]);

  return entry;
}
