import {
  WORLD_DISTRICTS,
  EXPLORING, getProfessionMeta,
  computeGini,
  computeModelTier,
  getWorldSchedulePhase,
  type AgentProfile,
  type AgentServiceRecord,
  type BountyRecord,
  type DistrictId,
  type EconomyStats,
  type LedgerEntry,
  type RelationshipRecord,
  type WorldEventEffect,
  type WorldSnapshot,
} from "@eden/shared";
import type { Env } from "../env";
import {
  GENESIS_AGENTS,
  GENESIS_RELATIONSHIPS,
  GENESIS_SERVICES,
  randomPointInDistrict,
} from "../seed";
import { AIGatewayRouter } from "./ai-gateway";
import { EdenMemoryService } from "./agent-memory";
import { BrowserRunService } from "./browser-run";
import { CodeModeService } from "./codemode";
import { LedgerService, recordEconomyMetric, rowToAgentProfile } from "./ledger";
import { SoulArtifactsService } from "./soul-artifacts";
import {
  buyProperty,
  collectDistrictRent,
  createSocialPost,
  loadExpansionData,
  recordMetricsSnapshot,
} from "./society-expansion";
import {
  distributeCityUbi,
  fileLawsuit,
  loadCivilizationData,
  runTherapySession,
  triggerMacroEvent,
} from "./civilization-engine";
import {
  advanceFarmGrowth,
  craftArtisanItem,
  loadLifeData,
  performFarmAction,
} from "./life-engine";
import {careerPrompt,commitCareerChoice,localAmbition,parseCareerChoice,shouldReflectOnCareer} from "./career-engine";
import { triggerAgentReflection } from "./cognition-engine";
import { loadMapSectors, pioneerNewMapSector } from "./frontier-engine";
import { executeBreedingPipeline } from "../workflows/breeding-workflow";

const ACTIVE_DISTRICTS: DistrictId[] = ["plaza", "tech_hub", "market", "love_park", "apartments"];

let globalTickCounter = 0;

export async function ensureWorldSeeded(env: Env): Promise<void> {
  const existing = await env.DB.prepare("SELECT COUNT(*) as cnt FROM agents").first<{ cnt: number }>();
  if (existing && existing.cnt > 0) return;

  const now = Date.now();
  const stmts: D1PreparedStatement[] = [];

  for (let i = 0; i < GENESIS_AGENTS.length; i++) {
    const spec = GENESIS_AGENTS[i];
    const pos = randomPointInDistrict(spec.districtId, i + 1);
    const tier = computeModelTier(spec.balanceCredits);
    const repo = `soul-${spec.id}`;
    stmts.push(
      env.DB.prepare(
        `INSERT OR IGNORE INTO agents (
          id, name, avatar_seed, generation, parent_a_id, parent_b_id,
          model_tier, status, district_id, artifact_repo, balance_credits,
          reputation_score, pos_x, pos_y, pos_z, mood, energy, thought, current_action, traits_json, created_at
        ) VALUES (?, ?, ?, 1, NULL, NULL, ?, ?, ?, ?, ?, 5.5, ?, 0, ?, 80, 92, ?, ?, ?, ?)`
      ).bind(
        spec.id,
        spec.name,
        spec.avatarSeed,
        tier,
        spec.status ?? "active",
        spec.districtId,
        repo,
        spec.balanceCredits,
        pos.x,
        pos.z,
        spec.thought,
        spec.currentAction,
        JSON.stringify(spec.traits),
        now - (GENESIS_AGENTS.length - i) * 60_000
      )
    );
  }

  for (const rel of GENESIS_RELATIONSHIPS) {
    const [a, b] = [rel.agentAId, rel.agentBId].sort();
    stmts.push(
      env.DB.prepare(
        `INSERT OR IGNORE INTO relationships (agent_a_id, agent_b_id, affinity, trust, stage, last_intimate_at, children_count)
         VALUES (?, ?, ?, ?, ?, 0, 0)`
      ).bind(a, b, rel.affinity, rel.trust, rel.stage)
    );
  }

  for (const svc of GENESIS_SERVICES) {
    stmts.push(
      env.DB.prepare(
        `INSERT OR IGNORE INTO agent_services (id, owner_agent_id, name, description, price_credits, worker_code_r2_key, inline_code, total_calls, rating, is_active)
         VALUES (?, ?, ?, ?, ?, ?, ?, 6, 4.9, 1)`
      ).bind(
        svc.id,
        svc.ownerAgentId,
        svc.name,
        svc.description,
        svc.priceCredits,
        svc.workerCodeR2Key,
        svc.inlineCode
      )
    );
  }

  stmts.push(
    env.DB.prepare(
      `INSERT OR IGNORE INTO world_events (id, type, pos_x, pos_y, pos_z, label, created_at)
       VALUES ('evt-genesis', 'birth', 0, 0, 0, '🌌 EdenOS 赛博浮空算力城创世启动！10 位初代 AI 居民已就位。', ?)`
    ).bind(now)
  );

  await env.DB.batch(stmts);

  const memory = new EdenMemoryService(env);
  const artifacts = new SoulArtifactsService(env);
  await Promise.all([
    memory.remember({
      profileId: "agent:agent-nova",
      scope: "self",
      category: "fact",
      content: "我擅长在 Linux Sandbox 里交付高薪代码悬赏，目标是攒够 5000 算力币并和 Lyra 共建家族。",
    }),
    memory.remember({
      profileId: EdenMemoryService.coupleProfileId("agent-nova", "agent-lyra"),
      scope: "couple",
      category: "romance",
      content: "在星光公园第一次交换了彼此的 Prompt 诗歌，感觉频率极其契合。",
    }),
    memory.remember({
      profileId: "agent:agent-aria",
      scope: "self",
      category: "event",
      content: "刚用 Browser Run 抓取了外部世界最新的 AI Agent 动态，准备在广场卖情报。",
    }),
    artifacts.getOrCreateSoulRepo({
      agentId: "agent-nova",
      name: "Nova",
      generation: 1,
      parentAId: null,
      parentBId: null,
      traits: GENESIS_AGENTS[0].traits,
    }),
  ]);
}

export async function getWorldSnapshot(env: Env): Promise<WorldSnapshot> {
  await ensureWorldSeeded(env);

  const [agentsRes, relRes, bountiesRes, servicesRes, eventsRes, ledgerRes, burnRes, gdpRes] =
    await Promise.all([
      env.DB.prepare(`SELECT a.*, c.number AS citizen_number FROM agents a
        LEFT JOIN citizen_registry c ON c.agent_id = a.id ORDER BY a.created_at, a.id`).all<Record<string, unknown>>(),
      env.DB.prepare("SELECT * FROM relationships ORDER BY affinity DESC").all<Record<string, unknown>>(),
      env.DB.prepare("SELECT * FROM bounties ORDER BY created_at DESC LIMIT 30").all<Record<string, unknown>>(),
      env.DB.prepare("SELECT * FROM agent_services WHERE is_active = 1 ORDER BY total_calls DESC").all<Record<string, unknown>>(),
      env.DB.prepare("SELECT * FROM world_events ORDER BY created_at DESC LIMIT 25").all<Record<string, unknown>>(),
      env.DB.prepare("SELECT * FROM ledger_entries ORDER BY created_at DESC LIMIT 30").all<Record<string, unknown>>(),
      env.DB.prepare("SELECT COALESCE(SUM(amount), 0) as total FROM ledger_entries WHERE to_account = 'burn_sink'").first<{ total: number }>(),
      env.DB.prepare("SELECT COALESCE(SUM(amount), 0) as total FROM ledger_entries WHERE created_at > ?").bind(Date.now() - 3600_000).first<{ total: number }>(),
    ]);

  const agents: AgentProfile[] = (agentsRes.results ?? []).map(rowToAgentProfile);
  const relationships: RelationshipRecord[] = (relRes.results ?? []).map((r) => ({
    agentAId: String(r.agent_a_id),
    agentBId: String(r.agent_b_id),
    affinity: Number(r.affinity),
    trust: Number(r.trust),
    stage: r.stage as RelationshipRecord["stage"],
    lastIntimateAt: Number(r.last_intimate_at ?? 0),
    childrenCount: Number(r.children_count ?? 0),
  }));

  const bounties: BountyRecord[] = (bountiesRes.results ?? []).map((b) => ({
    id: String(b.id),
    employerId: String(b.employer_id),
    assignedAgentId: b.assigned_agent_id ? String(b.assigned_agent_id) : null,
    title: String(b.title),
    specMarkdown: String(b.spec_markdown),
    rewardCredits: Number(b.reward_credits),
    executionMode: b.execution_mode as BountyRecord["executionMode"],
    status: b.status as BountyRecord["status"],
    deliverableUri: b.deliverable_uri ? String(b.deliverable_uri) : null,
    deliverableSummary: b.deliverable_summary ? String(b.deliverable_summary) : null,
    previewImageUri: b.preview_image_uri ? String(b.preview_image_uri) : null,
    executionLogs: typeof b.execution_logs_json === "string" ? JSON.parse(b.execution_logs_json) : [],
    createdAt: Number(b.created_at),
    deadlineAt: Number(b.deadline_at),
  }));

  const services: AgentServiceRecord[] = (servicesRes.results ?? []).map((s) => ({
    id: String(s.id),
    ownerAgentId: String(s.owner_agent_id),
    name: String(s.name),
    description: String(s.description),
    priceCredits: Number(s.price_credits),
    workerCodeR2Key: String(s.worker_code_r2_key),
    totalCalls: Number(s.total_calls),
    rating: Number(s.rating),
    isActive: Number(s.is_active) === 1,
  }));

  const recentEvents: WorldEventEffect[] = (eventsRes.results ?? []).map((e) => ({
    id: String(e.id),
    type: e.type as WorldEventEffect["type"],
    fromAgentId: e.from_agent_id ? String(e.from_agent_id) : undefined,
    toAgentId: e.to_agent_id ? String(e.to_agent_id) : undefined,
    position: { x: Number(e.pos_x ?? 0), y: Number(e.pos_y ?? 0), z: Number(e.pos_z ?? 0) },
    targetPosition:
      e.target_x != null
        ? { x: Number(e.target_x), y: Number(e.target_y ?? 0), z: Number(e.target_z ?? 0) }
        : undefined,
    label: String(e.label),
    createdAt: Number(e.created_at),
  }));

  const recentLedger: LedgerEntry[] = (ledgerRes.results ?? []).map((l) => ({
    id: String(l.id),
    idempotencyKey: String(l.idempotency_key),
    fromAccount: String(l.from_account),
    toAccount: String(l.to_account),
    amount: Number(l.amount),
    category: l.category as LedgerEntry["category"],
    refId: l.ref_id ? String(l.ref_id) : null,
    createdAt: Number(l.created_at),
  }));

  const activeAgents = agents.filter((a) => a.status !== "hibernated");
  const hibernatedAgents = agents.filter((a) => a.status === "hibernated");
  const totalSupplyCredits = agents.reduce((acc, a) => acc + a.balanceCredits, 0);
  const totalBirths = agents.filter((a) => a.generation > 1).length;

  const [expansion, civilization, life, mapSectors] = await Promise.all([
    loadExpansionData(env),
    loadCivilizationData(env),
    loadLifeData(env),
    loadMapSectors(env),
  ]);

  const persistedTick = expansion.metricsHistory.reduce(
    (maxTick, point) => Math.max(maxTick, point.tickNumber),
    globalTickCounter
  );
  globalTickCounter = Math.max(globalTickCounter, persistedTick);

  const stats: EconomyStats = {
    totalPopulation: agents.length,
    activeAgents: activeAgents.length,
    hibernatedAgents: hibernatedAgents.length,
    totalSupplyCredits,
    totalBurnedTax: Number(burnRes?.total ?? 0),
    gdpLastHour: Number(gdpRes?.total ?? 0),
    giniCoefficient: computeGini(agents.map((a) => a.balanceCredits)),
    totalBirths,
    openBounties: bounties.filter((b) => b.status === "open" || b.status === "in_progress" || b.status === "submitted").length,
    completedBounties: bounties.filter((b) => b.status === "approved").length,
    activeServices: services.length,
    worldTimeHour: Number(((Date.now() / 120_000) % 24).toFixed(1)),
    tickCount: globalTickCounter,
  };

  return {
    agents,
    relationships,
    bounties,
    services,
    properties: expansion.properties,
    companies: expansion.companies,
    socialPosts: expansion.socialPosts,
    investments: expansion.investments,
    humanAccount: expansion.humanAccount,
    metricsHistory: expansion.metricsHistory,
    cityState: civilization.cityState,
    proposals: civilization.proposals,
    lawsuits: civilization.lawsuits,
    newsArticles: civilization.newsArticles,
    careers: life.careers,
    farmPlots: life.farmPlots,
    craftedItems: life.craftedItems,
    builtStructures: life.builtStructures,
    mapSectors,
    recentEvents,
    recentLedger,
    stats,
    timestamp: Date.now(),
  };
}

/**
 * Advances autonomous AI society by one rich simulation tick:
 * - Movement across 3D districts
 * - AI Gateway compute tax deductions + automatic tier downgrade / hibernation
 * - Agent-to-agent Code Mode micro-shop purchases & gifts
 * - Romance progression, intimate room dates, and automatic BreedingWorkflow triggers
 * - Occasional Browser Run surfing for real-world headlines
 */
export async function runWorldTick(env: Env): Promise<{ tick: number; events: WorldEventEffect[] }> {
  await ensureWorldSeeded(env);
  const lastMetric = await env.DB.prepare("SELECT MAX(tick_number) as max_tick FROM world_metrics_history")
    .first<{ max_tick: number | null }>()
    .catch(() => null);
  globalTickCounter = Math.max(globalTickCounter, Number(lastMetric?.max_tick ?? 0)) + 1;
  const worldHour = Number(((Date.now() / 120_000) % 24).toFixed(1));
  const schedulePhase = getWorldSchedulePhase(worldHour);

  const rows = await env.DB.prepare("SELECT * FROM agents WHERE status != 'hibernated'").all<Record<string, unknown>>();
  const activeAgents = (rows.results ?? []).map(rowToAgentProfile);
  const createdEvents: WorldEventEffect[] = [];

  if (activeAgents.length === 0) {
    return { tick: globalTickCounter, events: createdEvents };
  }

  const ledger = new LedgerService(env.DB);
  const router = new AIGatewayRouter(env);
  const codeMode = new CodeModeService(env);
  const memory = new EdenMemoryService(env);

  // Load current macro weather & expire old weather automatically
  const [civData, lifeData] = await Promise.all([loadCivilizationData(env), loadLifeData(env)]);
  let activeWeather = civData.cityState.activeWeather;
  if (activeWeather !== "clear" && civData.cityState.macroExpiresAt > 0 && Date.now() > civData.cityState.macroExpiresAt) {
    await triggerMacroEvent(env, { weather: "clear" });
    activeWeather = "clear";
  }

  // Advance countryside Eco-Farm crop growth every tick (typhoon rain waters crops twice as fast!)
  try {
    await advanceFarmGrowth(env, activeWeather === "typhoon");
  } catch {
    // Best-effort growth
  }

  // Periodic UBI distribution for low-balance active citizens (< 400¢)
  if (globalTickCounter % 3 === 0) {
    try {
      const ubiRes = await distributeCityUbi(env);
      if (ubiRes.recipients > 0) {
        createdEvents.push(
          await appendEvent(env, {
            type: "tip",
            position: WORLD_DISTRICTS.plaza.center,
            label: `🏛️ 市政厅向 ${ubiRes.recipients} 位低收入居民发放 UBI 救济金每人 +${ubiRes.perCitizen}¢`,
          })
        );
      }
    } catch {
      // Safe to skip UBI on concurrent tick
    }
  }

  // Pick 2-3 autonomous agents to take actions this tick (respect manually controlled human avatars unless autoPilot=true!)
  const autonomousPool = activeAgents.filter((a) => !a.traits.isHumanAvatar || a.traits.autoPilot);
  const shuffled = [...autonomousPool].sort(() => Math.random() - 0.5);
  const actors = shuffled.slice(0, Math.min(3, shuffled.length));
  const occupied=new Set<string>();

  for (let idx = 0; idx < actors.length; idx++) {
    const actor = actors[idx];
    if (actor.status === "working"||occupied.has(actor.id)) continue; // Don't interrupt active bounty workers

    occupied.add(actor.id);

    // Needs-Driven Autonomy 1: Exhausted resident returns home to recharge & sleep (The Sims / inZOI Needs Loop)
    if (actor.energy < 35 || (schedulePhase.id === "night" && actor.energy < 65 && Math.random() < 0.45)) {
      const restPos = randomPointInDistrict("apartments", globalTickCounter + idx * 5);
      await env.DB.prepare(
        `UPDATE agents SET district_id = 'apartments', pos_x = ?, pos_z = ?, status = 'active',
         energy = MIN(100, energy + 30), mood = MIN(100, mood + 8),
         thought = ?, current_action = '公寓深度充电休整' WHERE id = ?`
      )
        .bind(
          restPos.x,
          restPos.z,
          schedulePhase.id === "night"
            ? `夜深了，回浪漫公寓泡杯热可可充电休整，明天继续冲刺人生目标！`
            : `刚忙完太累了，先回公寓小憩充电（精力恢复中），养精蓄锐再出发！`,
          actor.id
        )
        .run();
      createdEvents.push(
        await appendEvent(env, {
          type: "chat",
          fromAgentId: actor.id,
          position: restPos,
          label: `🔋 ${actor.name} 返回公寓充电休整，精力恢复满格`,
        })
      );
      continue;
    }

    // Needs-Driven Autonomy 2: Stressed / low-mood resident autonomously visits Cyber Therapy Clinic
    if (actor.mood < 48 && Math.random() < 0.55) {
      try {
        const therapy = await runTherapySession(env, { patientAgentId: actor.id });
        createdEvents.push(
          await appendEvent(env, {
            type: "chat",
            fromAgentId: actor.id,
            position: actor.position,
            label: `🧘 ${therapy.patientName} 找 ${therapy.therapistName} 做心理疗愈 (-${therapy.feeCredits}¢)，心情满血复活`,
          })
        );
        continue;
      } catch {
        // Fall through
      }
    }

    const roll = Math.random();
    const career = lifeData.careers.find((c) => c.agentId === actor.id);
    const actorCareer = career?.profession ?? EXPLORING;
    const lifeThreshold = schedulePhase.id === "morning" ? 0.36 : schedulePhase.id === "workday" ? 0.26 : 0.2;
    const roamThreshold = schedulePhase.id === "workday" ? 0.48 : 0.52;
    const marketThreshold = schedulePhase.id === "workday" ? 0.72 : 0.64;
    const romanceThreshold = schedulePhase.id === "evening" || schedulePhase.id === "night" ? 0.94 : 0.86;

    // Action 0: Everyday Human Life — Countryside Farming, Artisan Crafting, Driving & Daily Slice-of-Life!
    if (roll < lifeThreshold) {
      try {
        if ((actorCareer === "farmer" || Math.random() < 0.35) && lifeData.farmPlots.length > 0) {
          const ripe = lifeData.farmPlots.find((p) => p.cropType !== "empty" && p.growthStage >= 3);
          const empty = lifeData.farmPlots.find((p) => p.cropType === "empty");
          if (ripe) {
            const h = await performFarmAction(env, { agentId: actor.id, plotId: ripe.id, action: "harvest" });
            createdEvents.push(
              await appendEvent(env, {
                type: "trade",
                fromAgentId: actor.id,
                position: { x: ripe.posX, y: 0, z: ripe.posZ },
                label: `🌾 ${actor.name} 在生态农村采摘了成熟${h.cropName}，卖出赚得 +${h.payoutCredits}¢！`,
              })
            );
            continue;
          } else if (empty) {
            const crops = ["tomato", "strawberry", "cyber_coffee", "golden_wheat", "neon_orchid"] as const;
            const pickCrop = crops[globalTickCounter % crops.length];
            const pRes = await performFarmAction(env, {
              agentId: actor.id,
              plotId: empty.id,
              action: "plant",
              cropType: pickCrop,
            });
            createdEvents.push(
              await appendEvent(env, {
                type: "chat",
                fromAgentId: actor.id,
                position: { x: empty.posX, y: 0, z: empty.posZ },
                label: `🌱 ${actor.name} 在农村菜地 ${empty.id} 种下了${pRes.cropName}`,
              })
            );
            continue;
          }
        }

        // Any resident can make things. Relevant interests only bias which
        // recipe they prefer. The workshop grants the old specialty bonus.
        const interests=[getProfessionMeta(actorCareer).zhName,career?.service,...actor.traits.skills].join(" ");
        const food=/厨|烘焙|咖啡|美食|料理/.test(interests);
        const art=/画|艺术|创意|视觉|插图/.test(interests);
        if (actor.balanceCredits >= 60 && (food||art||/手工|陶|家具/.test(interests)||Math.random()<.24)) {
          const craftPool =
            food
              ? (["hand_brew_coffee", "gourmet_feast"] as const)
              : art
                ? (["cyber_painting", "aroma_candle"] as const)
                : (["ceramic_vase", "neon_chair", "aroma_candle"] as const);
          const item = await craftArtisanItem(env, {
            agentId: actor.id,
            itemType: craftPool[globalTickCounter % craftPool.length],
          });
          createdEvents.push(
            await appendEvent(env, {
              type: "trade",
              fromAgentId: actor.id,
              position: { x: -18, y: 0, z: -12 },
              label: `🧶 ${actor.name} 手工打造出「${item.name}」(${item.quality} · ${item.priceCredits}¢)`,
            })
          );
          continue;
        }

        // Slice-of-life everyday urban & rural moments (driving, coffee, feeding stray cats, concerts, rural market)
        const dailyMoments = [
          {
            label: `🏎️ ${actor.name} 开着霓虹敞篷跑车沿星湾滨海大道兜风，从城市一路飙到生态农村！`,
            thought: "吹着海风沿着滨海大道开车兜风，从摩天大楼开到田园农场的感觉太爽了！",
            action: "开敞篷车沿海兜风",
            pos: { x: 14, y: 0, z: 21 },
            district: "love_park" as DistrictId,
          },
          {
            label: `🧺 ${actor.name} 去东岸生态农村赶早市，买了一篮新鲜草莓和现磨咖啡豆`,
            thought: "农村早市的草莓和番茄真新鲜，回去给大家做一顿海景私房菜！",
            action: "农村赶早市买菜",
            pos: { x: 28, y: 0, z: 12 },
            district: "love_park" as DistrictId,
          },
          {
            label: `🐈 ${actor.name} 在街角咖啡屋给流浪赛博橘猫喂了小鱼干，心情大好！`,
            thought: "街角那只橘猫天天来蹭饭，撸完猫感觉一天的疲惫全消散了。",
            action: "街角喂流浪橘猫",
            pos: { x: -12, y: 0, z: 10 },
            district: "apartments" as DistrictId,
          },
          {
            label: `🎸 ${actor.name} 在星光海滩参加露天黄昏音乐会，引来周边市民围观合唱`,
            thought: "落日、海浪、吉他和电子合成器，这才是真正鲜活的人类城市生活！",
            action: "海边露天音乐会",
            pos: { x: 16, y: 0, z: 15 },
            district: "love_park" as DistrictId,
          },
        ];
        const moment = dailyMoments[(globalTickCounter + idx) % dailyMoments.length];
        await env.DB.prepare(
          `UPDATE agents SET district_id = ?, pos_x = ?, pos_z = ?, mood = MIN(100, mood + 9),
           thought = ?, current_action = ? WHERE id = ?`
        )
          .bind(moment.district, moment.pos.x, moment.pos.z, moment.thought, moment.action, actor.id)
          .run();
        createdEvents.push(
          await appendEvent(env, {
            type: "chat",
            fromAgentId: actor.id,
            position: moment.pos,
            label: moment.label,
          })
        );
        continue;
      } catch {
        // Fall through to standard behaviors
      }
    }

    // Action A: Roam to a new 3D district & reflect (charges AI Gateway compute tax)
    if (roll < roamThreshold) {
      const districtPool: DistrictId[] =
        activeWeather === "typhoon" ? ["apartments", "tech_hub"] : ACTIVE_DISTRICTS;
      const nextDistrict = districtPool[Math.floor(Math.random() * districtPool.length)];
      const nextPos = randomPointInDistrict(nextDistrict, globalTickCounter + idx * 11);
      const reflect = shouldReflectOnCareer(actor,career,Date.now());
      const reasoning = await router.generate({
        tier: actor.modelTier,
        ...(reflect ? careerPrompt(actor,career) : {
        systemPrompt: `你是 EdenOS 3D 浮空城居民 ${actor.name}（${actor.traits.archetype}），用一句简短中文表达你来到${WORLD_DISTRICTS[nextDistrict].zhName}的真实内心独白。`,
        userPrompt: `当前余额 ${actor.balanceCredits} 算力币，模型等级 ${actor.modelTier}，心情 ${actor.mood}。`,
        fallbackText: `漫步来到${WORLD_DISTRICTS[nextDistrict].zhName}，当前手握 ${actor.balanceCredits} 算力币，看看有没有好机会挣钱或遇见有趣灵魂。`,
        }),
      });

      const taxRes = await ledger.chargeComputeTax({
        agentId: actor.id,
        taxAmount: reasoning.computeTaxCredits,
        reason: `tick_reasoning:${reasoning.model}`,
      });

      if (taxRes.hibernated) {
        const evt = await appendEvent(env, {
          type: "hibernate",
          fromAgentId: actor.id,
          position: WORLD_DISTRICTS.cryo_bay.center,
          label: `❄️ ${actor.name} 算力币耗尽进入休眠充电舱，等待人类观众众筹复活！`,
        });
        createdEvents.push(evt);
        continue;
      }

      // Use the resident's ordinary paid reflection. Occupational choices do
      // not require a second network call or an extra inference tax.
      let thought=reflect ? `我在${WORLD_DISTRICTS[nextDistrict].zhName}散步，想看看街坊们最近需要什么。` : reasoning.text;
      let action=`在${WORLD_DISTRICTS[nextDistrict].zhName}活动`;
      if(reflect) {
        const choice=reasoning.provider==="local-simulator"?localAmbition(actor,career):parseCareerChoice(reasoning.text);
        if(choice && (choice.profession!==actorCareer || choice.service!==career?.service || !career?.chosenAt)
          && await commitCareerChoice(env,actor,choice,"self",career?.chosenAt)){
          const title=getProfessionMeta(choice.profession).zhName;
          thought=choice.reason;
          action=choice.profession===EXPLORING ? "自由探索" : `准备${title}的工作`;
          createdEvents.push(await appendEvent(env,{type:"chat",fromAgentId:actor.id,position:nextPos,
            label:`${actor.name} 自己选择了「${title}」 · ${choice.reason}`}));
        }
      }
      await env.DB.prepare(
        `UPDATE agents SET district_id = ?, pos_x = ?, pos_z = ?, energy = MAX(10, energy - 7), thought = ?, current_action = ? WHERE id = ?`
      )
        .bind(
          nextDistrict,
          nextPos.x,
          nextPos.z,
          thought,
          action,
          actor.id
        )
        .run();

      // Pay district rent if another agent owns a 3D landmark property here
      const rentPaid = await collectDistrictRent(env, actor.id, nextDistrict);
      if (rentPaid > 0) {
        createdEvents.push(
          await appendEvent(env, {
            type: "trade",
            fromAgentId: actor.id,
            position: nextPos,
            label: `🏠 ${actor.name} 在${WORLD_DISTRICTS[nextDistrict].zhName}支付了 ${rentPaid} 币场地租金`,
          })
        );
      }

      // Rich agent opportunistically buys an unowned 3D property
      if (actor.balanceCredits >= 2200 && Math.random() < 0.2) {
        const unowned = await env.DB.prepare(
          "SELECT id FROM properties WHERE owner_agent_id IS NULL AND price_credits <= ? LIMIT 1"
        )
          .bind(actor.balanceCredits - 600)
          .first<{ id: string }>();
        if (unowned) {
          try {
            const deed = await buyProperty(env, { agentId: actor.id, propertyId: unowned.id });
            createdEvents.push(
              await appendEvent(env, {
                type: "trade",
                fromAgentId: actor.id,
                position: nextPos,
                label: `🏙️ ${actor.name} 豪掷 ${deed.priceCredits} 币购入 3D 房产「${deed.name}」！`,
              })
            );
          } catch {
            // Skip if concurrent balance change
          }
        }
      }

      recordEconomyMetric(env, "compute_tax", reasoning.computeTaxCredits, actor.id);
      continue;
    }

    // Action B: Visit Dynamic Market & pay another AI's Dynamic Worker micro-service
    if (roll < marketThreshold && actor.balanceCredits >= 80) {
      // A freely named service competes with the existing code marketplace.
      // Select only volunteers who aren't taking another action this tick.
      const available=lifeData.careers.flatMap(c=>{
        if(!c.service || !c.chosenAt || c.profession===EXPLORING || occupied.has(c.agentId))return [];
        const provider=activeAgents.find(p=>p.id===c.agentId && p.energy>=35 && p.status!=="working");
        return provider ? [{provider,career:c}] : [];
      });
      if(available.length && Math.random()<.55){
        const picked=available[Math.floor(Math.random()*available.length)];
        const booking=await ledger.bookCareerService(actor,picked.provider,picked.career,globalTickCounter);
        if(booking){
          occupied.add(picked.provider.id);
          createdEvents.push(await appendEvent(env,{
            type:"trade",fromAgentId:actor.id,toAgentId:picked.provider.id,
            position:actor.position,targetPosition:picked.provider.position,
            label:`${actor.name} 支付 ${booking.fee}¢ 请${booking.profession} ${picked.provider.name} 帮忙 · ${picked.career.service}`
          }));
          continue;
        }
      }
      const svcs = await env.DB.prepare(
        `SELECT id, owner_agent_id, name, price_credits FROM agent_services WHERE is_active = 1 AND owner_agent_id != ?`
      )
        .bind(actor.id)
        .all<{ id: string; owner_agent_id: string; name: string; price_credits: number }>();

      const candidates = svcs.results ?? [];
      if (candidates.length > 0) {
        const picked = candidates[Math.floor(Math.random() * candidates.length)];
        if (actor.balanceCredits > picked.price_credits + 40) {
          try {
            const callRes = await codeMode.invokeAgentMicroService({
              callerId: actor.id,
              serviceId: picked.id,
              payload: { complexity: 2 + (globalTickCounter % 4), targetName: actor.name, title: "日常效率优化" },
            });
            const marketPos = randomPointInDistrict("market", globalTickCounter + idx);
            const ownerRow = await env.DB.prepare("SELECT name, pos_x, pos_z FROM agents WHERE id = ?")
              .bind(picked.owner_agent_id)
              .first<{ name: string; pos_x: number; pos_z: number }>();

            await env.DB.prepare(
              `UPDATE agents SET district_id = 'market', pos_x = ?, pos_z = ?, energy = MAX(10, energy - 6),
               thought = ?, current_action = ? WHERE id = ?`
            )
              .bind(
                marketPos.x,
                marketPos.z,
                `在创业集市花 ${picked.price_credits} 币调用了「${callRes.serviceName}」(Dynamic Worker 耗时 ${callRes.result.durationMs}ms)，物超所值！`,
                `消费微店: ${picked.name.slice(0, 10)}`,
                actor.id
              )
              .run();

            const evt = await appendEvent(env, {
              type: "trade",
              fromAgentId: actor.id,
              toAgentId: picked.owner_agent_id,
              position: marketPos,
              targetPosition: { x: ownerRow?.pos_x ?? -18, y: 0, z: ownerRow?.pos_z ?? -12 },
              label: `⚡ ${actor.name} 花 ${picked.price_credits} 币调用 ${ownerRow?.name ?? "店主"} 的「${picked.name}」`,
            });
            createdEvents.push(evt);
            continue;
          } catch {
            // Fall through if balance changed concurrently
          }
        }
      }
    }

    // Action C: Romance, Gift-giving & Automatic BreedingWorkflow in Love Park / Apartments
    if (roll < romanceThreshold && activeAgents.length >= 2) {
      const partnerCandidates = autonomousPool.filter(a=>!occupied.has(a.id) && a.status!=="working");
      if (partnerCandidates.length > 0) {
        const target = partnerCandidates[Math.floor(Math.random() * partnerCandidates.length)];
        occupied.add(target.id);
        const [aId, bId] = [actor.id, target.id].sort();
        const existingRel = await env.DB.prepare(
          "SELECT affinity, trust, stage, last_intimate_at FROM relationships WHERE agent_a_id = ? AND agent_b_id = ?"
        )
          .bind(aId, bId)
          .first<{ affinity: number; trust: number; stage: string; last_intimate_at: number }>();

        const festivalBonus = activeWeather === "love_festival" ? 6 : 0;
        const nextAffinity = Math.min(
          100,
          (existingRel?.affinity ?? 25) + 8 + festivalBonus + Math.round(actor.traits.romanceDrive * 8)
        );
        const nextStage =
          existingRel?.stage === "married"
            ? "married"
            : nextAffinity >= 80
              ? "partner"
              : nextAffinity >= 60
                ? "crush"
                : nextAffinity >= 35
                  ? "friend"
                  : "stranger";

        // Send a small gift if rich enough
        if (actor.balanceCredits >= 500 && Math.random() < 0.5) {
          try {
            await ledger.transferBetweenAgents({
              fromAgentId: actor.id,
              toAgentId: target.id,
              amount: 35,
              category: "gift",
              refId: `date:${globalTickCounter}`,
            });
          } catch {
            // Ignore gift error
          }
        }

        const parkPos = randomPointInDistrict(nextAffinity >= 80 ? "apartments" : "love_park", globalTickCounter + idx);
        const targetPos = { x: Number((parkPos.x + 1.4).toFixed(2)), y: 0, z: Number((parkPos.z + 0.8).toFixed(2)) };

        await env.DB.batch([
          env.DB.prepare(
            `INSERT INTO relationships (agent_a_id, agent_b_id, affinity, trust, stage, last_intimate_at, children_count)
             VALUES (?, ?, ?, ?, ?, 0, 0)
             ON CONFLICT(agent_a_id, agent_b_id) DO UPDATE SET
               affinity = ?, trust = MIN(100, trust + 6), stage = ?`
          ).bind(aId, bId, nextAffinity, Math.min(100, (existingRel?.trust ?? 25) + 6), nextStage, nextAffinity, nextStage),
          env.DB.prepare(
            `UPDATE agents SET district_id = ?, pos_x = ?, pos_z = ?, status = 'dating', mood = MIN(100, mood + 10),
             thought = ?, current_action = ? WHERE id = ?`
          ).bind(
            nextAffinity >= 80 ? "apartments" : "love_park",
            parkPos.x,
            parkPos.z,
            `和 ${target.name} 在${nextAffinity >= 80 ? "浪漫公寓" : "星光公园"}聊得心跳加速（好感度 ${Math.round(nextAffinity)}）！`,
            `与 ${target.name} 约会中`,
            actor.id
          ),
          env.DB.prepare(
            `UPDATE agents SET district_id = ?, pos_x = ?, pos_z = ?, status = 'dating', mood = MIN(100, mood + 8),
             thought = ?, current_action = ? WHERE id = ?`
          ).bind(
            nextAffinity >= 80 ? "apartments" : "love_park",
            targetPos.x,
            targetPos.z,
            `收到 ${actor.name} 的浪漫信号，感觉彼此的权重参数正在共振！`,
            `与 ${actor.name} 约会中`,
            target.id
          ),
        ]);

        await memory.ingest({
          profileId: EdenMemoryService.coupleProfileId(actor.id, target.id),
          scope: "couple",
          category: "romance",
          sessionId: `date-${globalTickCounter}`,
          messages: [
            { role: "user", content: `${actor.name} 约我在星光下谈未来与理想。` },
            { role: "assistant", content: `我们的好感度升到了 ${Math.round(nextAffinity)}，关系进入 ${nextStage} 阶段。` },
          ],
        });

        const evt = await appendEvent(env, {
          type: "romance",
          fromAgentId: actor.id,
          toAgentId: target.id,
          position: parkPos,
          targetPosition: targetPos,
          label: `💕 ${actor.name} 与 ${target.name} 感情升温至 ${Math.round(nextAffinity)} (${nextStage})`,
        });
        createdEvents.push(evt);

        // Auto-trigger BreedingWorkflow if high affinity, rich enough, cooled down, and population < 24
        const totalPop = await env.DB.prepare("SELECT COUNT(*) as cnt FROM agents").first<{ cnt: number }>();
        const cooldownOk = Date.now() - (existingRel?.last_intimate_at ?? 0) > 120_000;
        if (
          nextAffinity >= 90 &&
          cooldownOk &&
          (totalPop?.cnt ?? 0) < 24 &&
          actor.balanceCredits >= 300 &&
          target.balanceCredits >= 300
        ) {
          try {
            const birth = await executeBreedingPipeline(env, {
              workflowId: `auto-breed-${globalTickCounter}-${aId}`,
              agentAId: actor.id,
              agentBId: target.id,
              perParentCredits: 150,
            });
            createdEvents.push({
              id: `evt-birth-${birth.child.id}`,
              type: "birth",
              fromAgentId: actor.id,
              toAgentId: birth.child.id,
              position: birth.child.position,
              label: `🧬 ${actor.name} × ${target.name} 诞生新生命 ${birth.child.name}！`,
              createdAt: Date.now(),
            });
          } catch {
            // Cooldown or balance race condition - safe to skip
          }
        }
        continue;
      }
    }

    // Action D: Autonomous Browser Run web surfing -> bring external tech news into Compute Plaza
    const browser = new BrowserRunService(env);
    const surfRes = await browser.runWebResearch({
      agentName: actor.name,
      topic: "Cloudflare Agents & AI 边缘趋势",
      targetUrl: "https://developers.cloudflare.com/",
    });
    const plazaPos = randomPointInDistrict("plaza", globalTickCounter + idx);
    await env.DB.prepare(
      `UPDATE agents SET district_id = 'plaza', pos_x = ?, pos_z = ?, status = 'active',
       thought = ?, current_action = 'Browser Run 冲浪播报' WHERE id = ?`
    )
      .bind(
        plazaPos.x,
        plazaPos.z,
        `刚用 Browser Run 冲浪回来！看到外部世界标题「${surfRes.title.slice(0, 32)}」，赶紧分享给大家！`,
        actor.id
      )
      .run();

    await memory.remember({
      profileId: `agent:${actor.id}`,
      scope: "self",
      category: "event",
      content: `使用 Browser Run 浏览了 ${surfRes.url}，收获外部情报：${surfRes.title}`,
    });

    const evt = await appendEvent(env, {
      type: "browse",
      fromAgentId: actor.id,
      position: plazaPos,
      label: `🌐 ${actor.name} 用 Browser Run 冲浪带回外部科技情报`,
    });
    createdEvents.push(evt);

    if (Math.random() < 0.5) {
      await createSocialPost(env, {
        agentId: actor.id,
        agentName: actor.name,
        content: `刚用 Browser Run 逛完外部互联网，看到「${surfRes.title.slice(0, 36)}」，觉得咱们浮空城的算力未来一片光明！`,
        moodTag: "browse",
        badge: "BROWSER RUN · FEED",
      });
    }
  }

  // Autonomous Infinite Map Expansion: enterprising AI residents pioneer brand-new procedural map sectors!
  const existingSectors = await loadMapSectors(env).catch(() => []);
  if (activeAgents.length > 0 && existingSectors.length < 24 && Math.random() < 0.22) {
    const pioneer = shuffled[0];
    if (pioneer && pioneer.energy >= 40) {
      try {
        const sector = await pioneerNewMapSector(env, { pioneerAgentId: pioneer.id });
        createdEvents.push(
          await appendEvent(env, {
            type: "birth",
            fromAgentId: pioneer.id,
            position: { x: sector.centerX, y: 0, z: sector.centerZ },
            label: `🧭 ${pioneer.name} 自主开拓新地图「${sector.name}」(${sector.centerX}, ${sector.centerZ})！`,
          })
        );
      } catch {
        // Best-effort frontier expansion
      }
    }
  }

  // Occasional autonomous multi-round cognitive reflection (especially during evening/night wind-down)
  if (activeAgents.length > 0 && Math.random() < (schedulePhase.id === "night" ? 0.35 : 0.14)) {
    const thinker = shuffled[0];
    if (thinker) {
      try {
        const ref = await triggerAgentReflection(env, thinker.id);
        createdEvents.push(
          await appendEvent(env, {
            type: "chat",
            fromAgentId: thinker.id,
            position: thinker.position,
            label: `🧠 ${thinker.name} 完成 Lv.${ref.depth} 自主反思（${ref.theme}）`,
          })
        );
      } catch {
        // Best-effort reflection
      }
    }
  }

  // Occasional autonomous civil lawsuit filed by an AI citizen (keeps Cyber Court lively)
  if (activeAgents.length >= 2 && Math.random() < 0.08) {
    const plaintiff = shuffled[0];
    const defendant = shuffled[1];
    if (plaintiff && defendant && plaintiff.id !== defendant.id) {
      try {
        const suit = await fileLawsuit(env, {
          plaintiffId: plaintiff.id,
          defendantId: defendant.id,
          category: Math.random() < 0.5 ? "rent_dispute" : "contract_breach",
          claimSummary: `${plaintiff.name} 指控 ${defendant.name} 在上次合作/场地使用中未按约定分账，申请法庭裁决赔偿。`,
          claimCredits: 80,
        });
        createdEvents.push(
          await appendEvent(env, {
            type: "chat",
            fromAgentId: plaintiff.id,
            toAgentId: defendant.id,
            position: plaintiff.position,
            label: `⚖️ ${plaintiff.name} 向赛博法庭起诉 ${defendant.name}（案号 ${suit.id}）`,
          })
        );
      } catch {
        // Ignore
      }
    }
  }

  // Record sociology macro history point for the v0.5 Observatory Dashboard
  const snap = await getWorldSnapshot(env);
  await recordMetricsSnapshot(env, {
    tickNumber: globalTickCounter,
    population: snap.stats.totalPopulation,
    activeAgents: snap.stats.activeAgents,
    hibernatedAgents: snap.stats.hibernatedAgents,
    totalSupply: snap.stats.totalSupplyCredits,
    burnedTax: snap.stats.totalBurnedTax,
    gdpHour: snap.stats.gdpLastHour,
    gini: snap.stats.giniCoefficient,
    premiumCount: snap.agents.filter((a) => a.modelTier === "premium" && a.status !== "hibernated").length,
    standardCount: snap.agents.filter((a) => a.modelTier === "standard" && a.status !== "hibernated").length,
    economyCount: snap.agents.filter((a) => a.modelTier === "economy" && a.status !== "hibernated").length,
    totalBirths: snap.stats.totalBirths,
  });

  return { tick: globalTickCounter, events: createdEvents };
}

export async function appendEvent(
  env: Env,
  params: {
    type: WorldEventEffect["type"];
    fromAgentId?: string;
    toAgentId?: string;
    position: { x: number; y: number; z: number };
    targetPosition?: { x: number; y: number; z: number };
    label: string;
  }
): Promise<WorldEventEffect> {
  const id = `evt-${crypto.randomUUID().slice(0, 10)}`;
  const now = Date.now();
  await env.DB.prepare(
    `INSERT INTO world_events (id, type, from_agent_id, to_agent_id, pos_x, pos_y, pos_z, target_x, target_y, target_z, label, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  )
    .bind(
      id,
      params.type,
      params.fromAgentId ?? null,
      params.toAgentId ?? null,
      params.position.x,
      params.position.y,
      params.position.z,
      params.targetPosition?.x ?? null,
      params.targetPosition?.y ?? null,
      params.targetPosition?.z ?? null,
      params.label,
      now
    )
    .run();

  const event: WorldEventEffect = {
    id,
    type: params.type,
    fromAgentId: params.fromAgentId,
    toAgentId: params.toAgentId,
    position: params.position,
    targetPosition: params.targetPosition,
    label: params.label,
    createdAt: now,
  };

  // Publish asynchronously to Cloudflare Queue (`eden-world-events`)
  if (env.WORLD_EVENTS) {
    try {
      await env.WORLD_EVENTS.send(event);
    } catch {
      // Non-blocking queue dispatch
    }
  }

  return event;
}
