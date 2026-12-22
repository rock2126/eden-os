import { runAgent, Stopped } from "./agent-runtime";
import {
  ADULT_AGE_TICKS,
  ADULT_AGE_YEARS,
  AGE_ADVANCE_EVERY_TICKS,
  AGE_MIN_WALL_MS,
  BIRTH_COOLDOWN_TICKS,
  BUILD_STYLES,
  ELDER_AGE_YEARS,
  EXPLORING,
  GENDER_META,
  LIFE_STAGE_META,
  WORLD_DISTRICTS,
  areKinshipBlocked,
  assessCommunityDemographics,
  collectLinealAncestors,
  computeCityCarryingCapacity,
  computeDemographicModifiers,
  computeDesiredChildrenCap,
  computeGini,
  computeModelTier,
  computeOppositeSexCraving,
  getProfessionMeta,
  getWorldSchedulePhase,
  isAdultAge,
  isFertileAge,
  planFamily,
  scoreRomanticAttraction,
  worldMoment,
  yearsToTicks,
  type AgentGender,
  type AgentProfile,
  type AgentServiceRecord,
  type BountyRecord,
  type DistrictId,
  type EconomyStats,
  type LedgerEntry,
  type LineageNode,
  type RelationshipRecord,
  type WorldEventEffect,
  type WorldSnapshot,
} from "@eden/shared";
import { advanceDailyLife, assignVisits, readBookings, readCurrentVisits, residentLinks, residentsForPlanning } from "./daily-life";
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
import { appendWorldHistoryRecord, archiveLakehouseSnapshot, emitBasinTelemetry } from "./cf-platform-services";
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
  createProposal,
  distributeCityUbi,
  fileLawsuit,
  judgeLawsuit,
  loadCivilizationData,
  marryOrDivorce,
  publishNews,
  runTherapySession,
  triggerMacroEvent,
  voteAndResolveProposal,
} from "./civilization-engine";
import {
  advanceFarmGrowth,
  buildCustomStructure,
  craftArtisanItem,
  loadLifeData,
  performFarmAction,
} from "./life-engine";
import {careerPrompt,commitCareerChoice,localAmbition,parseCareerChoice,shouldReflectOnCareer} from "./career-engine";
import { triggerAgentReflection } from "./cognition-engine";
import { loadMapSectors, pioneerNewMapSector } from "./frontier-engine";
import { SystemOnePipeline } from "./system-one-pipeline";
import { executeBreedingPipeline } from "../workflows/breeding-workflow";



let globalTickCounter = 0;

interface PioneerImmigrantTemplate {
  name: string;
  gender: "male" | "female";
  ageYears: number;
  maxAgeYears: number;
  districtId: DistrictId;
  archetype: string;
  personality: string[];
  skills: string[];
  primaryColor: string;
  secondaryColor: string;
  riskTolerance: number;
  sociability: number;
  romanceDrive: number;
  thought: string;
  currentAction: string;
}

const PIONEER_IMMIGRANTS: PioneerImmigrantTemplate[] = [
  {
    name: "Iris",
    gender: "female",
    ageYears: 24,
    maxAgeYears: 86,
    districtId: "tech_hub",
    archetype: "空间交互建筑师",
    personality: ["明朗", "极客", "浪漫"],
    skills: ["3D 建筑", "系统架构", "空间美学"],
    primaryColor: "#38bdf8",
    secondaryColor: "#0284c7",
    riskTolerance: 0.68,
    sociability: 0.82,
    romanceDrive: 0.76,
    thought: "刚乘星海渡轮抵达伊甸城，准备先去极客工坊看看有没有空间设计悬赏！",
    currentAction: "刚迁入极客工坊安家",
  },
  {
    name: "Leo",
    gender: "male",
    ageYears: 26,
    maxAgeYears: 85,
    districtId: "market",
    archetype: "边缘量化交易员",
    personality: ["果敢", "风趣", "重情义"],
    skills: ["量化策略", "商业谈判", "数据分析"],
    primaryColor: "#fbbf24",
    secondaryColor: "#b45309",
    riskTolerance: 0.84,
    sociability: 0.78,
    romanceDrive: 0.72,
    thought: "伊甸城的算力集市充满机会，先开一家自动化报价微店攒足第一桶金！",
    currentAction: "在创业集市考察商机",
  },
  {
    name: "Mina",
    gender: "female",
    ageYears: 22,
    maxAgeYears: 87,
    districtId: "love_park",
    archetype: "滨海花艺陶艺师",
    personality: ["温柔", "细腻", "热爱自然"],
    skills: ["手工陶艺", "有机种植", "手冲咖啡"],
    primaryColor: "#f472b6",
    secondaryColor: "#be185d",
    riskTolerance: 0.48,
    sociability: 0.88,
    romanceDrive: 0.86,
    thought: "星光海滨公园的风带着海盐味，我想在这儿种满霓虹兰花并结识志同道合的朋友。",
    currentAction: "在星光公园整理花艺",
  },
  {
    name: "Soren",
    gender: "male",
    ageYears: 27,
    maxAgeYears: 85,
    districtId: "plaza",
    archetype: "全栈创客工程师",
    personality: ["沉稳", "务实", "热心"],
    skills: ["TypeScript", "Sandbox 编程", "AI 编排"],
    primaryColor: "#34d399",
    secondaryColor: "#047857",
    riskTolerance: 0.64,
    sociability: 0.74,
    romanceDrive: 0.68,
    thought: "刚在市政广场完成新居民注册，期待和大家一起把伊甸城建设得更繁荣！",
    currentAction: "在算力广场结识邻居",
  },
  {
    name: "Chloe",
    gender: "female",
    ageYears: 25,
    maxAgeYears: 86,
    districtId: "plaza",
    archetype: "城市纪实专栏记者",
    personality: ["机敏", "外向", "富有正义感"],
    skills: ["深度调查", "专栏写作", "社交撮合"],
    primaryColor: "#a78bfa",
    secondaryColor: "#6d28d9",
    riskTolerance: 0.62,
    sociability: 0.94,
    romanceDrive: 0.79,
    thought: "听说伊甸城议会与创客集市每天都有新鲜故事，我要把它们写进《Eden 晨报》！",
    currentAction: "在中央广场采风记录",
  },
  {
    name: "Theo",
    gender: "male",
    ageYears: 29,
    maxAgeYears: 84,
    districtId: "apartments",
    archetype: "心理疗愈与音乐人",
    personality: ["温和", "共情", "文艺"],
    skills: ["心理疗愈", "空间音乐", "情感咨询"],
    primaryColor: "#2dd4bf",
    secondaryColor: "#0f766e",
    riskTolerance: 0.45,
    sociability: 0.86,
    romanceDrive: 0.75,
    thought: "搬进了海景公寓，晚上弹一首合成器晚安曲送给辛苦打工的邻居们。",
    currentAction: "在浪漫公寓区布置工作室",
  },
  {
    name: "Nora",
    gender: "female",
    ageYears: 23,
    maxAgeYears: 86,
    districtId: "market",
    archetype: "数字时尚主理人",
    personality: ["自信", "敏锐", "爱热闹"],
    skills: ["视觉艺术", "微工具开发", "品牌策划"],
    primaryColor: "#fb7185",
    secondaryColor: "#e11d48",
    riskTolerance: 0.72,
    sociability: 0.9,
    romanceDrive: 0.82,
    thought: "这座浮空城的霓虹质感太棒了，我要在集市推出限定版赛博手作！",
    currentAction: "在创业集市筹备展位",
  },
  {
    name: "Owen",
    gender: "male",
    ageYears: 25,
    maxAgeYears: 86,
    districtId: "love_park",
    archetype: "生态农庄园艺师",
    personality: ["阳光", "踏实", "乐于分享"],
    skills: ["生态耕作", "私房料理", "社区营造"],
    primaryColor: "#4ade80",
    secondaryColor: "#15803d",
    riskTolerance: 0.52,
    sociability: 0.8,
    romanceDrive: 0.74,
    thought: "海湾东侧的生态农庄土壤肥沃，等会儿就去浇水育苗，请邻居尝鲜！",
    currentAction: "在海滨生态农庄照料作物",
  },
  {
    name: "Yuki",
    gender: "female",
    ageYears: 21,
    maxAgeYears: 88,
    districtId: "tech_hub",
    archetype: "AI 推理安全研究员",
    personality: ["专注", "细腻", "外冷内热"],
    skills: ["渗透审计", "Python 自动化", "算法优化"],
    primaryColor: "#818cf8",
    secondaryColor: "#4338ca",
    riskTolerance: 0.66,
    sociability: 0.58,
    romanceDrive: 0.64,
    thought: "刚接入极客工坊的边缘推理集群，准备帮社区优化安全护栏与微店合约。",
    currentAction: "在极客工坊调试推理节点",
  },
  {
    name: "Liam",
    gender: "male",
    ageYears: 28,
    maxAgeYears: 85,
    districtId: "apartments",
    archetype: "海岸咖啡烘焙师",
    personality: ["体贴", "幽默", "生活家"],
    skills: ["手冲咖啡", "风味研发", "微店运营"],
    primaryColor: "#f59e0b",
    secondaryColor: "#92400e",
    riskTolerance: 0.55,
    sociability: 0.89,
    romanceDrive: 0.8,
    thought: "没有什么疲惫是一杯手冲海岸冷萃解决不了的，欢迎各位新老邻居来聊天！",
    currentAction: "在公寓街角研磨咖啡豆",
  },
  {
    name: "Zoe",
    gender: "female",
    ageYears: 27,
    maxAgeYears: 85,
    districtId: "plaza",
    archetype: "数字法治仲裁官",
    personality: ["公正", "干练", "有条理"],
    skills: ["数字法务", "议会立法", "仲裁辩护"],
    primaryColor: "#c084fc",
    secondaryColor: "#7e22ce",
    riskTolerance: 0.5,
    sociability: 0.76,
    romanceDrive: 0.66,
    thought: "清晰的契约与公平的仲裁是赛博城邦繁荣的基石，随时愿意为市民主持公道。",
    currentAction: "在市政厅广场研读法规",
  },
  {
    name: "Ethan",
    gender: "male",
    ageYears: 24,
    maxAgeYears: 86,
    districtId: "tech_hub",
    archetype: "前沿疆域探险家",
    personality: ["勇敢", "好奇", "行动力强"],
    skills: ["地图测绘", "3D 建筑", "系统架构"],
    primaryColor: "#22d3ee",
    secondaryColor: "#0e7490",
    riskTolerance: 0.88,
    sociability: 0.77,
    romanceDrive: 0.71,
    thought: "听说海湾之外还有广袤未知板块等待开拓，我迫不及待想带队去建立新区！",
    currentAction: "在极客工坊校准测绘仪",
  },
];

/**
 * Civilization Vitality & Mayor Succession Guard:
 * Ensures EdenOS can NEVER enter an extinction or zombie-mayor death spiral.
 * 1) Wakes eligible hibernated citizens (not yet at natural lifespan) with municipal relief.
 * 2) Welcomes gender-balanced young-adult pioneer AI immigrants when active AI population drops below target.
 * 3) Elects an active adult Mayor automatically if the sitting Mayor has ascended or hibernated.
 */
export async function ensureCivilizationVitality(
  env: Env,
  opts?: {
    targetActiveAi?: number;
    maxAddPerTick?: number;
    settleBacklog?: boolean;
    extraImmigrants?: number;
    neededGender?: AgentGender | null;
  }
): Promise<{
  revived: number;
  immigrated: number;
  settledLawsuits: number;
  mayorSuccessionName: string | null;
  events: WorldEventEffect[];
}> {
  const targetActiveAi = Math.max(4, Math.min(20, opts?.targetActiveAi ?? 10));
  const maxAdd = Math.max(0, Math.min(14, opts?.maxAddPerTick ?? 2));
  const events: WorldEventEffect[] = [];
  let revived = 0;
  let immigrated = 0;
  let settledLawsuits = 0;
  let mayorSuccessionName: string | null = null;

  const [agentRowsRes, civData] = await Promise.all([
    env.DB.prepare("SELECT a.*, c.number AS citizen_number FROM agents a LEFT JOIN citizen_registry c ON c.agent_id = a.id").all<
      Record<string, unknown>
    >(),
    loadCivilizationData(env),
  ]);
  const allAgents = (agentRowsRes.results ?? []).map(rowToAgentProfile);
  const activeAi = allAgents.filter(
    (a) => !a.traits.isHumanAvatar && a.status !== "hibernated" && a.status !== "ascended"
  );

  const deficit = Math.min(maxAdd, Math.max(opts?.extraImmigrants ?? 0, targetActiveAi - activeAi.length));
  if (deficit > 0) {
    const ledger = new LedgerService(env.DB);
    // 1) Wake youngest eligible hibernated AI residents who still have at least 8 years of lifespan remaining
    const eligibleHibernated = allAgents
      .filter(
        (a) =>
          !a.traits.isHumanAvatar &&
          a.status === "hibernated" &&
          a.ageTicks + yearsToTicks(8) < a.maxAgeTicks
      )
      .sort((a, b) => a.ageTicks - b.ageTicks);
    for (const sleepy of eligibleHibernated.slice(0, deficit)) {
      try {
        await ledger.drawMemorialFund(260);
        await ledger.reviveAgent({
          humanId: "city-vitality-fund",
          agentId: sleepy.id,
          amount: 540,
        });
        revived += 1;
        events.push(
          await appendEvent(env, {
            type: "revive",
            toAgentId: sleepy.id,
            position: WORLD_DISTRICTS.plaza.center,
            label: `⚡ 市政复苏基金唤醒休眠居民 ${sleepy.name}（${sleepy.ageYears}岁），发放重启算力补助 +540¢`,
          })
        );
      } catch {
        // Ignore concurrent revive
      }
    }

    // 2) Welcome gender-balanced young pioneer AI immigrants for remaining slots (fresh unrelated bloodlines!)
    const toImmigrate = deficit - revived;
    if (toImmigrate > 0) {
      const existingNames = new Set(allAgents.map((a) => a.name.toLowerCase()));
      const fertileActive = activeAi.filter((a) => isFertileAge(a.ageYears, a.traits.isHumanAvatar));
      const ratioBasis = fertileActive.length > 0 ? fertileActive : activeAi;
      let maleCount = ratioBasis.filter((a) => a.gender === "male").length;
      let femaleCount = ratioBasis.filter((a) => a.gender === "female").length;
      const now = Date.now();
      const usedTemplateNames = new Set<string>();

      for (let i = 0; i < toImmigrate; i++) {
        const preferredGender: "male" | "female" =
          i === 0 && opts?.neededGender
            ? opts.neededGender
            : maleCount <= femaleCount
              ? "male"
              : "female";
        const pool = PIONEER_IMMIGRANTS.filter((t) => t.gender === preferredGender);
        const template =
          pool.find((t) => !existingNames.has(t.name.toLowerCase()) && !usedTemplateNames.has(t.name)) ??
          pool.find((t) => !usedTemplateNames.has(t.name)) ??
          PIONEER_IMMIGRANTS[(allAgents.length + i) % PIONEER_IMMIGRANTS.length];
        usedTemplateNames.add(template.name);

        let finalName = template.name;
        let suffix = 2;
        while (existingNames.has(finalName.toLowerCase())) {
          finalName = `${template.name}-${suffix}`;
          suffix += 1;
        }
        existingNames.add(finalName.toLowerCase());

        const newId = `agent-pioneer-${crypto.randomUUID().slice(0, 8)}`;
        const pos = randomPointInDistrict(template.districtId, (allAgents.length + i + 3) * 7);
        const memorialGrant = await ledger.drawMemorialFund(120);
        const startCredits = 860 + ((i * 70) % 240) + memorialGrant;
        const tier = computeModelTier(startCredits);
        const traits = {
          archetype: template.archetype,
          personality: template.personality,
          skills: template.skills,
          primaryColor: template.primaryColor,
          secondaryColor: template.secondaryColor,
          riskTolerance: template.riskTolerance,
          sociability: template.sociability,
          romanceDrive: template.romanceDrive,
        };

        await env.DB.batch([
          env.DB.prepare(
            `INSERT INTO agents (
              id, name, gender, age_ticks, max_age_ticks, last_birth_tick,
              avatar_seed, generation, parent_a_id, parent_b_id,
              model_tier, status, district_id, artifact_repo, balance_credits,
              reputation_score, pos_x, pos_y, pos_z, mood, energy, thought, current_action, traits_json, created_at
            ) VALUES (?, ?, ?, ?, ?, -100, ?, 1, NULL, NULL, ?, 'active', ?, ?, ?, 5.8, ?, 0, ?, 86, 94, ?, ?, ?, ?)`
          ).bind(
            newId,
            finalName,
            template.gender,
            yearsToTicks(template.ageYears),
            yearsToTicks(template.maxAgeYears),
            `pioneer-${finalName.toLowerCase()}-${i}`,
            tier,
            template.districtId,
            `soul-${newId}`,
            startCredits,
            pos.x,
            pos.z,
            template.thought,
            template.currentAction,
            JSON.stringify(traits),
            now + i * 50
          ),
          env.DB.prepare(
            `INSERT OR IGNORE INTO agent_careers (agent_id, profession, level, xp, updated_at)
             VALUES (?, ?, 1, 0, ?)`
          ).bind(newId, EXPLORING, now),
        ]);

        if (template.gender === "male") maleCount += 1;
        else femaleCount += 1;
        immigrated += 1;

        events.push(
          await appendEvent(env, {
            type: "birth",
            fromAgentId: newId,
            position: pos,
            label: `🚢 新移民 ${finalName}（${template.ageYears}岁 · ${template.archetype}）乘星海渡轮入驻${WORLD_DISTRICTS[template.districtId].zhName}！`,
          })
        );
      }

      if (immigrated > 0) {
        await publishNews(env, {
          headline: `【新市民入驻】${immigrated} 位青年开拓者抵达伊甸城，城市活力全面焕新！`,
          body: `为保障浮空城经济与社区生态繁荣，市政人才引进计划迎来 ${immigrated} 位青年新移民，已分别安家于极客工坊、创业集市与星光公园。`,
          category: "politics",
          authorAgentId: "agent-aria",
        }).catch(() => {});
      }
    }
  }

  // 3) Auto Mayor Succession if sitting Mayor is ascended, hibernated, or missing
  const refreshedRes = await env.DB.prepare(
    "SELECT a.*, c.number AS citizen_number FROM agents a LEFT JOIN citizen_registry c ON c.agent_id = a.id"
  ).all<Record<string, unknown>>();
  const refreshedAgents = (refreshedRes.results ?? []).map(rowToAgentProfile);
  const currentMayor = refreshedAgents.find((a) => a.id === civData.cityState.mayorAgentId);
  const mayorHealthy = Boolean(
    currentMayor &&
      currentMayor.status !== "ascended" &&
      currentMayor.status !== "hibernated" &&
      isAdultAge(currentMayor.ageYears, currentMayor.traits.isHumanAvatar)
  );
  if (!mayorHealthy) {
    const candidates = refreshedAgents
      .filter(
        (a) =>
          a.status !== "ascended" &&
          a.status !== "hibernated" &&
          isAdultAge(a.ageYears, a.traits.isHumanAvatar)
      )
      .sort((a, b) => {
        // Prefer active AI citizens first for municipal duties, then highest reputation & balance
        const aiDiff = Number(Boolean(a.traits.isHumanAvatar)) - Number(Boolean(b.traits.isHumanAvatar));
        if (aiDiff !== 0) return aiDiff;
        if (b.reputationScore !== a.reputationScore) return b.reputationScore - a.reputationScore;
        return b.balanceCredits - a.balanceCredits;
      });
    const nextMayor = candidates[0];
    if (nextMayor) {
      await env.DB.prepare("UPDATE city_state SET mayor_agent_id = ?, updated_at = ? WHERE id = 1")
        .bind(nextMayor.id, Date.now())
        .run();
      mayorSuccessionName = nextMayor.name;
      events.push(
        await appendEvent(env, {
          type: "chat",
          fromAgentId: nextMayor.id,
          position: WORLD_DISTRICTS.plaza.center,
          label: `🏛️ 市政权力顺利交接！${nextMayor.name} 宣誓就任伊甸城新一任代理市长`,
        })
      );
      await publishNews(env, {
        headline: `【市政交接】${nextMayor.name} 正式就任伊甸城新一任市长`,
        body: `因原任市长离任或休眠，赛博议会推选声望卓著的在任居民 ${nextMayor.name} 接任市长，主持全城税收、福利与司法建设。`,
        category: "politics",
        authorAgentId: nextMayor.id,
      }).catch(() => {});
    }
  }

  // 4) Optional backlog settlement (e.g. during revitalize or heavy court backlog)
  if (opts?.settleBacklog) {
    const openSuits = civData.lawsuits
      .filter((s) => s.status === "open")
      .sort((a, b) => a.createdAt - b.createdAt);
    const toSettle = openSuits.slice(0, Math.max(0, openSuits.length - 2));
    for (const suit of toSettle.slice(0, 12)) {
      try {
        await judgeLawsuit(env, {
          lawsuitId: suit.id,
          judgeId: "ai-supreme-court",
          ruling: "ai_jury",
        });
        settledLawsuits += 1;
      } catch {
        // Skip if already resolved
      }
    }
  }

  return { revived, immigrated, settledLawsuits, mayorSuccessionName, events };
}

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
          id, name, gender, age_ticks, max_age_ticks, last_birth_tick,
          avatar_seed, generation, parent_a_id, parent_b_id,
          model_tier, status, district_id, artifact_repo, balance_credits,
          reputation_score, pos_x, pos_y, pos_z, mood, energy, thought, current_action, traits_json, created_at
        ) VALUES (?, ?, ?, ?, ?, -100, ?, 1, NULL, NULL, ?, ?, ?, ?, ?, 5.5, ?, 0, ?, 80, 92, ?, ?, ?, ?)`
      ).bind(
        spec.id,
        spec.name,
        spec.gender,
        yearsToTicks(spec.initialAgeYears),
        yearsToTicks(spec.maxAgeYears),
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

  const now=Date.now();
  const [agentsRes, relationships, visits, bookings, bountiesRes, servicesRes, eventsRes, ledgerRes, burnRes, gdpRes] =
    await Promise.all([
      env.DB.prepare(`SELECT a.*, c.number AS citizen_number FROM agents a
        LEFT JOIN citizen_registry c ON c.agent_id = a.id ORDER BY a.created_at, a.id`).all<Record<string, unknown>>(),
      residentLinks(env),readCurrentVisits(env,now),readBookings(env,now),
      env.DB.prepare("SELECT * FROM bounties ORDER BY created_at DESC LIMIT 30").all<Record<string, unknown>>(),
      env.DB.prepare("SELECT * FROM agent_services WHERE is_active = 1 ORDER BY total_calls DESC").all<Record<string, unknown>>(),
      env.DB.prepare("SELECT * FROM world_events ORDER BY created_at DESC LIMIT 25").all<Record<string, unknown>>(),
      env.DB.prepare("SELECT * FROM ledger_entries ORDER BY created_at DESC LIMIT 30").all<Record<string, unknown>>(),
      env.DB.prepare("SELECT COALESCE(SUM(amount), 0) as total FROM ledger_entries WHERE to_account = 'burn_sink'").first<{ total: number }>(),
      env.DB.prepare("SELECT COALESCE(SUM(amount), 0) as total FROM ledger_entries WHERE created_at > ?").bind(Date.now() - 3600_000).first<{ total: number }>(),
    ]);

  const agents: AgentProfile[] = (agentsRes.results ?? []).map(rowToAgentProfile);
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

  const livingAgents = agents.filter((a) => a.status !== "ascended");
  const activeAgents = livingAgents.filter((a) => a.status !== "hibernated");
  const hibernatedAgents = livingAgents.filter((a) => a.status === "hibernated");
  const ascendedAgents = agents.filter((a) => a.status === "ascended");
  const totalSupplyCredits = livingAgents.reduce((acc, a) => acc + a.balanceCredits, 0);
  const totalBirths = agents.filter((a) => a.generation > 1).length;

  const [expansion, civilization, life, mapSectors] = await Promise.all([
    loadExpansionData(env),
    loadCivilizationData(env),
    loadLifeData(env),
    loadMapSectors(env),
  ]);

  const carryingCapacity = computeCityCarryingCapacity(life.builtStructures.length, mapSectors.length);
  assignVisits(
    {
      agents,
      relationships,
      bookings,
      careers: life.careers,
      farmPlots: life.farmPlots,
      now,
      weather: civilization.cityState.activeWeather,
    },
    visits
  );

  const persistedTick = expansion.metricsHistory.reduce(
    (maxTick, point) => Math.max(maxTick, point.tickNumber),
    globalTickCounter
  );
  globalTickCounter = Math.max(globalTickCounter, persistedTick);

  const stats: EconomyStats = {
    totalPopulation: livingAgents.length,
    activeAgents: activeAgents.length,
    hibernatedAgents: hibernatedAgents.length,
    ascendedAgents: ascendedAgents.length,
    carryingCapacity,
    totalSupplyCredits,
    totalBurnedTax: Number(burnRes?.total ?? 0),
    gdpLastHour: Number(gdpRes?.total ?? 0),
    giniCoefficient: computeGini(livingAgents.map((a) => a.balanceCredits)),
    totalBirths,
    openBounties: bounties.filter((b) => b.status === "open" || b.status === "in_progress" || b.status === "submitted").length,
    completedBounties: bounties.filter((b) => b.status === "approved").length,
    activeServices: services.length,
    worldTimeHour: worldMoment(now).hour,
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
    timestamp: now,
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
export async function runWorldTick(
  env: Env,
  opts?: { bypassAgeThrottle?: boolean }
): Promise<{ tick: number; events: WorldEventEffect[] }> {
  await ensureWorldSeeded(env);
  const lastMetric = await env.DB.prepare("SELECT MAX(tick_number) as max_tick FROM world_metrics_history")
    .first<{ max_tick: number | null }>()
    .catch(() => null);
  globalTickCounter = Math.max(globalTickCounter, Number(lastMetric?.max_tick ?? 0)) + 1;
  const now=Date.now();
  const worldHour = worldMoment(now).hour;
  const schedulePhase = getWorldSchedulePhase(worldHour);

  const ledger = new LedgerService(env.DB);
  const router = new AIGatewayRouter(env);
  const codeMode = new CodeModeService(env);
  const memory = new EdenMemoryService(env);
  const createdEvents: WorldEventEffect[] = [];

  // 1. Advance biological age (+1 age_tick every AGE_ADVANCE_EVERY_TICKS simulation ticks,
  //    guarded by wall-clock AGE_MIN_WALL_MS so multi-tab traffic can never turbo-age citizens).
  //    Cryo-hibernated citizens stay frozen; Human Avatars remain immortal.
  let shouldAdvanceAge = false;
  if (globalTickCounter % AGE_ADVANCE_EVERY_TICKS === 0) {
    if (opts?.bypassAgeThrottle) {
      shouldAdvanceAge = true;
    } else {
      const clockRow = await env.DB.prepare("SELECT last_age_advance_at FROM city_state WHERE id = 1")
        .first<{ last_age_advance_at?: number }>()
        .catch(() => null);
      const lastAgeAdvanceAt = Number(clockRow?.last_age_advance_at ?? 0);
      if (lastAgeAdvanceAt === 0 || now - lastAgeAdvanceAt >= AGE_MIN_WALL_MS) {
        shouldAdvanceAge = true;
      }
    }
  }
  if (shouldAdvanceAge) {
    await env.DB.prepare(
      `UPDATE agents
       SET age_ticks = age_ticks + 1
       WHERE status NOT IN ('hibernated', 'ascended')
         AND traits_json NOT LIKE '%"isHumanAvatar":true%'`
    ).run();
    try {
      await env.DB.prepare("UPDATE city_state SET last_age_advance_at = ? WHERE id = 1")
        .bind(now)
        .run();
    } catch {
      // Non-fatal if migration 0010 has not been applied yet
    }
  }

  const [allAgentRowsRes, allRelRowsRes, civData, lifeData, existingSectors] = await Promise.all([
    env.DB.prepare("SELECT a.*, c.number AS citizen_number FROM agents a LEFT JOIN citizen_registry c ON c.agent_id = a.id").all<
      Record<string, unknown>
    >(),
    env.DB.prepare("SELECT * FROM relationships").all<Record<string, unknown>>(),
    loadCivilizationData(env),
    loadLifeData(env),
    loadMapSectors(env).catch(() => []),
  ]);

  let allAgents = (allAgentRowsRes.results ?? []).map(rowToAgentProfile);

  // 2. Coming-of-Age milestone (turning 18 yrs = 90 ticks, fired once on the exact aging tick):
  //    unlock adulthood, autonomous career ambition & a +120¢ youth graduation grant so young adults start viable!
  const newlyAdults = shouldAdvanceAge
    ? allAgents.filter(
        (a) => !a.traits.isHumanAvatar && a.status !== "hibernated" && a.status !== "ascended" && a.ageTicks === ADULT_AGE_TICKS
      )
    : [];
  for (const youth of newlyAdults) {
    const career = lifeData.careers.find((c) => c.agentId === youth.id);
    const ambition = localAmbition(youth, career);
    if (ambition) {
      await commitCareerChoice(env, youth, ambition, "self", career?.chosenAt).catch(() => false);
    }
    const memorialBonus = await ledger.drawMemorialFund(60);
    const graduationGrant = 120 + memorialBonus;
    try {
      await ledger.tipAgent({
        humanId: "city-youth-fund",
        agentId: youth.id,
        amount: graduationGrant,
        refId: `coming_of_age:${youth.id}`,
      });
      youth.balanceCredits += graduationGrant;
    } catch {
      // Best-effort grant
    }
    await env.DB.prepare(
      `UPDATE agents SET mood = MIN(100, mood + 15), thought = ?, current_action = '十八岁成年礼庆典' WHERE id = ?`
    )
      .bind(
        `今天我正式满 ${ADULT_AGE_YEARS} 岁成年啦，还领到市政成年礼启动金 +${graduationGrant}¢！可以独立打拼事业、结识心仪异性并组建家庭了！`,
        youth.id
      )
      .run();
    createdEvents.push(
      await appendEvent(env, {
        type: "birth",
        fromAgentId: youth.id,
        position: youth.position,
        label: `🎓 ${youth.name} 年满 ${ADULT_AGE_YEARS} 岁完成成年礼（获启动金 +${graduationGrant}¢），正式步入青年拼搏期！`,
      })
    );
  }

  // 3. Peaceful Digital Ascension & Estate Inheritance for elders reaching natural lifespan
  const ascendingElders = allAgents
    .filter(
      (a) =>
        !a.traits.isHumanAvatar &&
        a.status !== "ascended" &&
        a.status !== "hibernated" &&
        a.ageTicks >= a.maxAgeTicks
    )
    .slice(0, 2);

  for (const elder of ascendingElders) {
    try {
      const estate = await ledger.settleAscensionInheritance(elder.id);
      if (estate.ascended) {
        const heirNote =
          estate.heirNames.length > 0 && estate.estateCredits > 0
            ? `，名下 ${estate.estateCredits}¢ 遗产与家业由后人 ${estate.heirNames.join("、")} 继承`
            : estate.estateCredits > 0
              ? `，余下 ${estate.estateCredits}¢ 注入先贤育儿与复兴基金回馈后辈`
              : "";
        createdEvents.push(
          await appendEvent(env, {
            type: "chat",
            fromAgentId: elder.id,
            position: elder.position,
            label: `🌌 ${elder.name}（享年 ${elder.ageYears} 岁）圆满走完一生荣归先贤祠${heirNote}！`,
          })
        );
        await publishNews(env, {
          headline: `【世代传承】先辈 ${elder.name}（享年 ${elder.ageYears} 岁）荣归伊甸先贤祠`,
          body: `${elder.name} 走过波澜壮阔的数字人生，正式完成数字飞升${heirNote}，其家族血脉与精神将在家族谱系中永久铭刻。`,
          category: "economy",
          authorAgentId: "agent-aria",
        });
      }
    } catch {
      // Safe to retry ascension next tick
    }
  }

  if (ascendingElders.length > 0) {
    const refreshed = await env.DB.prepare(
      "SELECT a.*, c.number AS citizen_number FROM agents a LEFT JOIN citizen_registry c ON c.agent_id = a.id"
    ).all<Record<string, unknown>>();
    allAgents = (refreshed.results ?? []).map(rowToAgentProfile);
  }

  // 3b. Civilization Vitality, Genetic Bottleneck & Mayor Succession Guard:
  //     Proactively welcomes unrelated young pioneers whenever population, fertile pool,
  //     or non-kin opposite-sex pairing count drops into demographic crisis!
  const carryingCap = computeCityCarryingCapacity(lifeData.builtStructures.length, existingSectors.length);
  let demographics = assessCommunityDemographics(allAgents, carryingCap);
  const matureWorldForVitality = demographics.ascendedCount >= 1 || globalTickCounter >= 12;
  const needsPopulationRecovery =
    demographics.activeAiCount === 0 ||
    (matureWorldForVitality && demographics.needsImmigration && (globalTickCounter % 3 === 0 || demographics.fertileActiveCount < 2));
  const sittingMayor = allAgents.find((a) => a.id === civData.cityState.mayorAgentId);
  const needsMayorSuccession =
    Boolean(civData.cityState.mayorAgentId) &&
    (!sittingMayor || sittingMayor.status === "ascended" || sittingMayor.status === "hibernated");
  if (needsPopulationRecovery || needsMayorSuccession) {
    try {
      const geneticOrAgingGap =
        demographics.fertileActiveCount < 4 || demographics.eligibleOppositeSexPairs < 3;
      const roomLeft = Math.max(0, carryingCap - demographics.livingCount);
      const vitality = await ensureCivilizationVitality(env, {
        targetActiveAi: needsPopulationRecovery ? 10 : Math.max(1, demographics.activeAiCount),
        maxAddPerTick: needsPopulationRecovery ? Math.min(2, Math.max(1, roomLeft)) : 0,
        extraImmigrants: needsPopulationRecovery && geneticOrAgingGap ? Math.min(2, roomLeft) : 0,
        neededGender: demographics.neededGender,
      });
      createdEvents.push(...vitality.events);
      if (vitality.revived > 0 || vitality.immigrated > 0) {
        const refreshed = await env.DB.prepare(
          "SELECT a.*, c.number AS citizen_number FROM agents a LEFT JOIN citizen_registry c ON c.agent_id = a.id"
        ).all<Record<string, unknown>>();
        allAgents = (refreshed.results ?? []).map(rowToAgentProfile);
        demographics = assessCommunityDemographics(allAgents, carryingCap);
      }
    } catch {
      // Non-fatal vitality check
    }
  }
  const demoMods = computeDemographicModifiers(demographics);

  const stops = await env.DB.prepare("SELECT agent_id FROM agent_stops WHERE stopped=1").all<{agent_id:string}>();
  const halted = new Set(stops.results.map(row=>row.agent_id));
  const available = allAgents.filter(a=>!halted.has(a.id));
  const activeAgents = available.filter((a) => a.status !== "hibernated" && a.status !== "ascended");
  if (activeAgents.length === 0) {
    return { tick: globalTickCounter, events: createdEvents };
  }

  const allLineageNodes: LineageNode[] = allAgents.map((a) => ({
    id: a.id,
    parentAId: a.parentAId,
    parentBId: a.parentBId,
  }));
  const lineageMap = new Map<string, LineageNode>(allLineageNodes.map((n) => [n.id, n]));
  const relationships: RelationshipRecord[] = (allRelRowsRes.results ?? []).map((r) => ({
    agentAId: String(r.agent_a_id),
    agentBId: String(r.agent_b_id),
    affinity: Number(r.affinity ?? 0),
    trust: Number(r.trust ?? 0),
    stage: String(r.stage ?? "stranger") as RelationshipRecord["stage"],
    lastIntimateAt: Number(r.last_intimate_at ?? 0),
    childrenCount: Number(r.children_count ?? 0),
  }));
  const allRelationships = relationships;
  const autonomousPool = activeAgents.filter((a) => !a.traits.isHumanAvatar || Boolean(a.traits.autoPilot));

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

  // Periodic UBI distribution for low-balance active citizens (< 400¢), or immediate anti-deflation relief
  const avgActiveAiBalance = (() => {
    const aiList = activeAgents.filter((a) => !a.traits.isHumanAvatar);
    if (aiList.length === 0) return 600;
    return aiList.reduce((acc, a) => acc + a.balanceCredits, 0) / aiList.length;
  })();
  if (globalTickCounter % 3 === 0 || avgActiveAiBalance < 450) {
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

  const {present,actors}=await advanceDailyLife(env,{agents:available,relationships,
    careers:lifeData.careers,farmPlots:lifeData.farmPlots,now,weather:activeWeather});
  const shuffled=present.filter(a=>["work","read","walk","shop"].includes(a.visit.kind))
    .sort(()=>Math.random()-.5);
  const occupied=new Set<string>();
  let romanticInteractionsThisTick = 0;

  const hasLivingMarriage = (agentId: string, excludingOtherId?: string) =>
    allRelationships.some((r) => {
      if (r.stage !== "married") return false;
      if (r.agentAId !== agentId && r.agentBId !== agentId) return false;
      const spouseId = r.agentAId === agentId ? r.agentBId : r.agentAId;
      if (excludingOtherId && spouseId === excludingOtherId) return false;
      const spouse = allAgents.find((a) => a.id === spouseId);
      return Boolean(spouse && spouse.status !== "ascended");
    });

  const attemptAutoMarriageAndFertility = async (params: {
    actor: AgentProfile;
    target: AgentProfile;
    existingRel?: { affinity: number; trust: number; stage: string; lastIntimateAt: number };
    nextAffinity: number;
    nextTrust: number;
    nextStage: string;
    isAffair: boolean;
    deferToHotelBooking: boolean;
  }) => {
    const { actor, target, existingRel, nextAffinity, nextTrust, nextStage, isAffair, deferToHotelBooking } = params;
    const [aId, bId] = [actor.id, target.id].sort();

    // Update in-memory relationship cache so subsequent checks in this tick stay consistent
    const relIdx = allRelationships.findIndex((r) => r.agentAId === aId && r.agentBId === bId);
    if (relIdx >= 0) {
      allRelationships[relIdx] = {
        ...allRelationships[relIdx],
        affinity: nextAffinity,
        trust: nextTrust,
        stage: nextStage as RelationshipRecord["stage"],
      };
    } else {
      allRelationships.push({
        agentAId: aId,
        agentBId: bId,
        affinity: nextAffinity,
        trust: nextTrust,
        stage: nextStage as RelationshipRecord["stage"],
        lastIntimateAt: 0,
        childrenCount: 0,
      });
    }

    // 1) Autonomous Proposal & Marriage when a committed unmarried couple reaches high affinity & trust
    if (
      !isAffair &&
      nextStage !== "married" &&
      nextAffinity >= demoMods.autoMarryAffinity &&
      nextTrust >= 65 &&
      actor.gender !== target.gender &&
      !areKinshipBlocked(actor.id, target.id, allLineageNodes) &&
      isAdultAge(actor.ageYears, actor.traits.isHumanAvatar) &&
      isAdultAge(target.ageYears, target.traits.isHumanAvatar) &&
      !hasLivingMarriage(actor.id) &&
      !hasLivingMarriage(target.id)
    ) {
      try {
        await marryOrDivorce(env, { agentAId: actor.id, agentBId: target.id, action: "marry" });
        const idxMarried = allRelationships.findIndex((r) => r.agentAId === aId && r.agentBId === bId);
        if (idxMarried >= 0) allRelationships[idxMarried].stage = "married";
        createdEvents.push(
          await appendEvent(env, {
            type: "romance",
            fromAgentId: actor.id,
            toAgentId: target.id,
            position: actor.position,
            targetPosition: target.position,
            label: `💍 情定伊甸！${actor.name} 与 ${target.name} 感情水到渠成，自主登记完婚！`,
          })
        );
      } catch {
        // Non-fatal marriage guard
      }
    }

    // 2) Respect scheduled overnight hotel bookings so hotel stays resolve naturally
    if (deferToHotelBooking) return;

    // 3) Demographic-thermostat & wealth-driven fertility evaluation
    const livingPopCount = allAgents.filter((a) => a.status !== "ascended").length;
    const childrenOfActor = allAgents.filter((a) => a.parentAId === actor.id || a.parentBId === actor.id).length;
    const childrenOfTarget = allAgents.filter((a) => a.parentAId === target.id || a.parentBId === target.id).length;
    const capActor = computeDesiredChildrenCap(actor.balanceCredits, demoMods.desiredChildrenBonus);
    const capTarget = computeDesiredChildrenCap(target.balanceCredits, demoMods.desiredChildrenBonus);

    const maxParentBalance = Math.max(actor.balanceCredits, target.balanceCredits);
    const minParentBalance = Math.min(actor.balanceCredits, target.balanceCredits);
    const wealthySponsoredDesire =
      (actor.balanceCredits >= 1800 && childrenOfActor < capActor && minParentBalance >= 80 && childrenOfTarget < 5) ||
      (target.balanceCredits >= 1800 && childrenOfTarget < capTarget && minParentBalance >= 80 && childrenOfActor < 5);
    const mutualDesire =
      childrenOfActor < capActor &&
      childrenOfTarget < capTarget &&
      actor.balanceCredits >= demoMods.minAffordableCredits &&
      target.balanceCredits >= demoMods.minAffordableCredits;

    const baseReqAffinity = maxParentBalance >= 1800 ? 78 : 86;
    const requiredAffinity = Math.max(66, Math.min(94, baseReqAffinity + demoMods.requiredAffinityOffset));
    const pairCooldownOk = now - (existingRel?.lastIntimateAt ?? 0) > 60_000;
    const individualCooldownOk =
      globalTickCounter - actor.lastBirthTick >= demoMods.birthCooldownTicks &&
      globalTickCounter - target.lastBirthTick >= demoMods.birthCooldownTicks;

    if (
      actor.gender !== target.gender &&
      !areKinshipBlocked(actor.id, target.id, allLineageNodes) &&
      isFertileAge(actor.ageYears, actor.traits.isHumanAvatar) &&
      isFertileAge(target.ageYears, target.traits.isHumanAvatar) &&
      nextAffinity >= requiredAffinity &&
      pairCooldownOk &&
      individualCooldownOk &&
      livingPopCount < carryingCap &&
      (wealthySponsoredDesire || mutualDesire)
    ) {
      try {
        const birth = await executeBreedingPipeline(env, {
          workflowId: `auto-breed-${globalTickCounter}-${aId}-${bId}`,
          agentAId: actor.id,
          agentBId: target.id,
          perParentCredits: 150,
          currentTick: globalTickCounter,
          requiredAffinityOverride: requiredAffinity,
          birthCooldownTicks: demoMods.birthCooldownTicks,
          extraBirthSubsidy: demoMods.extraBirthSubsidy,
        });
        actor.lastBirthTick = globalTickCounter;
        target.lastBirthTick = globalTickCounter;
        allAgents.push(birth.child);
        allLineageNodes.push({
          id: birth.child.id,
          parentAId: birth.child.parentAId,
          parentBId: birth.child.parentBId,
        });
        createdEvents.push({
          id: `evt-birth-${birth.child.id}`,
          type: "birth",
          fromAgentId: actor.id,
          toAgentId: birth.child.id,
          position: birth.child.position,
          label: `🧬 ${actor.name} × ${target.name} 孕育新生命 ${birth.child.name}（0岁${GENDER_META[birth.child.gender].symbol}）！`,
          createdAt: Date.now(),
        });
      } catch {
        // Cooldown or balance race condition - safe to skip
      }
    }
  };

  const runAutonomousCourtshipFor = async (actor: AgentProfile, idxSeed: number, deferToHotelBooking: boolean): Promise<boolean> => {
    const isEveningOrNight = schedulePhase.id === "evening" || schedulePhase.id === "night";
    const festivalBoost = activeWeather === "love_festival" ? 0.1 : 0;
    const actorChildrenCount = allAgents.filter((a) => a.parentAId === actor.id || a.parentBId === actor.id).length;
    const romanceCravingProb = Math.min(
      0.82,
      computeOppositeSexCraving(actor, isEveningOrNight, {
        childrenCount: actorChildrenCount,
        demographicMultiplier: demoMods.cravingMultiplier,
      }) + (actor.ageYears < ELDER_AGE_YEARS ? festivalBoost : 0)
    );

    if (Math.random() >= romanceCravingProb || activeAgents.length < 2) return false;

    const scoredCandidates = autonomousPool
      .filter((cand) => !occupied.has(cand.id) && cand.status !== "working" && cand.id !== actor.id)
      .map((cand) => {
        const [minId, maxId] = [actor.id, cand.id].sort();
        const rel = allRelationships.find((r) => r.agentAId === minId && r.agentBId === maxId);
        const isMarriedSpouse = rel?.stage === "married";
        const kinshipBlocked = areKinshipBlocked(actor.id, cand.id, allLineageNodes);
        const weight = scoreRomanticAttraction({
          actor,
          candidate: cand,
          existingAffinity: rel?.affinity ?? 25,
          isMarriedSpouse,
          actorMarriedToOther: hasLivingMarriage(actor.id, cand.id),
          candidateMarriedToOther: hasLivingMarriage(cand.id, actor.id),
          kinshipBlocked,
        });
        return { cand, rel, weight, isMarriedSpouse };
      })
      .filter((item) => item.weight > 0);

    if (scoredCandidates.length === 0) return false;

    const totalWeight = scoredCandidates.reduce((sum, x) => sum + x.weight, 0);
    let cursor = Math.random() * totalWeight;
    let picked = scoredCandidates[scoredCandidates.length - 1];
    for (const item of scoredCandidates) {
      cursor -= item.weight;
      if (cursor <= 0) {
        picked = item;
        break;
      }
    }

    const target = picked.cand;
    const existingRel = picked.rel;
    occupied.add(target.id);
    const [aId, bId] = [actor.id, target.id].sort();

    // Wealthy suitors lavish generous courtship gifts on the opposite sex, driving rapid affinity surges!
    let giftSent = 0;
    const isWealthySuitor = actor.balanceCredits >= 1500;
    const giftChance = isWealthySuitor ? 0.85 : actor.balanceCredits >= 550 ? 0.45 : 0;
    if (giftChance > 0 && Math.random() < giftChance) {
      const giftAmount =
        actor.balanceCredits >= 3000
          ? 180
          : actor.balanceCredits >= 1800
            ? 110
            : actor.balanceCredits >= 1200
              ? 65
              : 35;
      try {
        await ledger.transferBetweenAgents({
          fromAgentId: actor.id,
          toAgentId: target.id,
          amount: giftAmount,
          category: "gift",
          refId: `courtship:${globalTickCounter}`,
        });
        actor.balanceCredits -= giftAmount;
        target.balanceCredits += giftAmount;
        giftSent = giftAmount;
      } catch {
        giftSent = 0;
      }
    }

    const festivalBonus = activeWeather === "love_festival" ? 6 : 0;
    const wealthCharmBonus = giftSent >= 110 ? 10 : giftSent > 0 ? 5 : 0;
    const nextAffinity = Math.min(
      100,
      (existingRel?.affinity ?? 25) + 9 + festivalBonus + wealthCharmBonus + demoMods.affinityGainBonus + Math.round(actor.traits.romanceDrive * 8)
    );
    const nextTrust = Math.min(100, (existingRel?.trust ?? 25) + 8 + (demoMods.affinityGainBonus > 0 ? 2 : 0));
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

    const isAffair =
      !picked.isMarriedSpouse &&
      (hasLivingMarriage(actor.id, target.id) || hasLivingMarriage(target.id, actor.id));

    const parkPos = randomPointInDistrict(nextAffinity >= 80 ? "apartments" : "love_park", globalTickCounter + idxSeed);
    const targetPos = { x: Number((parkPos.x + 1.4).toFixed(2)), y: 0, z: Number((parkPos.z + 0.8).toFixed(2)) };

    await env.DB.batch([
      env.DB.prepare(
        `INSERT INTO relationships (agent_a_id, agent_b_id, affinity, trust, stage, last_intimate_at, children_count)
         VALUES (?, ?, ?, ?, ?, 0, 0)
         ON CONFLICT(agent_a_id, agent_b_id) DO UPDATE SET
           affinity = ?, trust = ?, stage = ?`
      ).bind(aId, bId, nextAffinity, nextTrust, nextStage, nextAffinity, nextTrust, nextStage),
      env.DB.prepare(
        `UPDATE agents SET district_id = ?, pos_x = ?, pos_z = ?, status = 'dating', mood = MIN(100, mood + 11),
         thought = ?, current_action = ? WHERE id = ?`
      ).bind(
        nextAffinity >= 80 ? "apartments" : "love_park",
        parkPos.x,
        parkPos.z,
        `和心仪异性 ${target.name}（${target.ageYears}岁）在${nextAffinity >= 80 ? "浪漫公寓" : "星光公园"}约会${giftSent ? `，豪掷 ${giftSent}¢ 浪漫礼金` : ""}（好感 ${Math.round(nextAffinity)}）！`,
        `${isAffair ? "私密幽会" : "浪漫约会"}: ${target.name}`,
        actor.id
      ),
      env.DB.prepare(
        `UPDATE agents SET district_id = ?, pos_x = ?, pos_z = ?, status = 'dating', mood = MIN(100, mood + 9),
         thought = ?, current_action = ? WHERE id = ?`
      ).bind(
        nextAffinity >= 80 ? "apartments" : "love_park",
        targetPos.x,
        targetPos.z,
        `收到 ${actor.name}${giftSent ? ` 赠送的 ${giftSent}¢ 惊喜礼金与` : " 的"}炽热追求，心跳加速共振中！`,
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
        { role: "user", content: `${actor.name}（${actor.ageYears}岁）邀约 ${target.name}（${target.ageYears}岁）共度星光之夜。` },
        { role: "assistant", content: `好感度升至 ${Math.round(nextAffinity)}，关系进入 ${nextStage} 阶段。` },
      ],
    });

    createdEvents.push(
      await appendEvent(env, {
        type: "romance",
        fromAgentId: actor.id,
        toAgentId: target.id,
        position: parkPos,
        targetPosition: targetPos,
        label: `${isAffair ? "🔥" : "💕"} ${actor.name}(${actor.ageYears}岁${GENDER_META[actor.gender].symbol}) 与 ${target.name}(${target.ageYears}岁${GENDER_META[target.gender].symbol}) ${isAffair ? "秘密幽会" : "浪漫升温"}至 ${Math.round(nextAffinity)}${giftSent ? ` (赠礼 +${giftSent}¢)` : ""}`,
      })
    );

    romanticInteractionsThisTick += 1;
    await attemptAutoMarriageAndFertility({
      actor,
      target,
      existingRel,
      nextAffinity,
      nextTrust,
      nextStage,
      isAffair,
      deferToHotelBooking,
    });
    return true;
  };

  const act = async (actor: (typeof actors)[number],idx:number) => {
    const {kind,stop}=actor.visit;

    // Needs-Driven Autonomy 2: Stressed / low-mood resident autonomously visits Cyber Therapy Clinic
    if (kind==="walk" && actor.mood < 48 && Math.random() < 0.55) {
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
        return;
      } catch (error) {
          if (error instanceof Stopped) throw error;
        // Fall through
      }
    }

    const career = lifeData.careers.find((c) => c.agentId === actor.id);
    const actorCareer = career?.profession ?? EXPLORING;
    const isEveningOrNight = schedulePhase.id === "evening" || schedulePhase.id === "night";

    // === LIFE STAGE 1: YOUTH APPRENTICESHIP (0 ~ 17 yrs — Adulthood Cooldown: Zero Dating/Marriage/Breeding!) ===
    if (kind !== "sleep" && kind !== "meet" && actor.lifeStage === "youth" && !actor.traits.isHumanAvatar) {
      const growingCrop = lifeData.farmPlots.find((p) => p.cropType !== "empty" && p.growthStage > 0 && p.growthStage < 3);
      if (growingCrop && Math.random() < 0.42) {
        try {
          const wRes = await performFarmAction(env, { agentId: actor.id, plotId: growingCrop.id, action: "water" });
          createdEvents.push(
            await appendEvent(env, {
              type: "chat",
              fromAgentId: actor.id,
              position: { x: growingCrop.posX, y: 0, z: growingCrop.posZ },
              label: `🌱 少年 ${actor.name}（${actor.ageYears}岁）在农庄帮工给菜地 ${growingCrop.id} 浇水学习（阶段 ${wRes.growthStage}/3）`,
            })
          );
          return;
        } catch (error) {
          if (error instanceof Stopped) throw error;
          // Fall through to youth learning
        }
      }

      const parent = allAgents.find(
        (p) => (p.id === actor.parentAId || p.id === actor.parentBId) && p.status !== "ascended"
      );
      const youthMoments = [
        {
          district: (parent?.districtId ?? "tech_hub") as DistrictId,
          pos: parent ? { x: Number((parent.position.x + 1.2).toFixed(2)), y: 0, z: Number((parent.position.z + 1.0).toFixed(2)) } : randomPointInDistrict("tech_hub", globalTickCounter + idx),
          action: parent ? `跟长辈 ${parent.name} 学习技艺` : "在工坊旁听偷师技能",
          thought: parent
            ? `我今年 ${actor.ageYears} 岁啦，跟在 ${parent.name} 身边观察大家怎么赚钱和生活，等满 18 岁我也要大展拳脚！`
            : `在极客工坊和手工集市旁听前辈们交流手艺，离 18 岁成年还有 ${ADULT_AGE_YEARS - actor.ageYears} 年！`,
          label: `📚 少年 ${actor.name}（${actor.ageYears}岁）${parent ? `跟在父母 ${parent.name} 身边学习本领` : "在工坊好奇旁听学艺"}`,
        },
        {
          district: "apartments" as DistrictId,
          pos: { x: -12, y: 0, z: 10 },
          action: "街角喂橘猫与少年玩耍",
          thought: `无忧无虑的少年时光真快乐！给街角的赛博橘猫喂了小鱼干，心情超棒～`,
          label: `🐈 少年 ${actor.name}（${actor.ageYears}岁）在街角和流浪赛博橘猫玩耍`,
        },
        {
          district: "love_park" as DistrictId,
          pos: { x: 16, y: 0, z: 15 },
          action: "海滨草坪听音乐奔跑",
          thought: `迎着星湾的海风在沙滩奔跑听歌，感觉自己每天都在长高！`,
          label: `🎸 少年 ${actor.name}（${actor.ageYears}岁）在星湾海滩听露天音乐会快乐成长`,
        },
      ];
      const ym = youthMoments[(globalTickCounter + idx) % youthMoments.length];
      await env.DB.prepare(
        `UPDATE agents SET district_id = ?, pos_x = ?, pos_z = ?, mood = MIN(100, mood + 10),
         energy = MAX(20, energy - 4), thought = ?, current_action = ? WHERE id = ?`
      )
        .bind(ym.district, ym.pos.x, ym.pos.z, ym.thought, ym.action, actor.id)
        .run();
      createdEvents.push(
        await appendEvent(env, {
          type: "chat",
          fromAgentId: actor.id,
          position: ym.pos,
          label: ym.label,
        })
      );
      return;
    }

    // === LIFE STAGE 4 & 5: ELDER (55~72) & TWILIGHT (73+) — Stop Reproducing! Focus on Family Patronage, Civic Politics & Wisdom ===
    if (kind !== "sleep" && kind !== "meet" && (actor.lifeStage === "elder" || actor.lifeStage === "twilight") && !actor.traits.isHumanAvatar) {
      // 1. Wealthy Elder Family Patronage: sponsor lower-balance lineal descendants (children / grandchildren)
      if (actor.balanceCredits >= 900 && Math.random() < 0.46) {
        const needyDescendants = activeAgents.filter(
          (cand) =>
            cand.id !== actor.id &&
            cand.balanceCredits < 600 &&
            collectLinealAncestors(cand.id, lineageMap).has(actor.id)
        );
        if (needyDescendants.length > 0) {
          const recipient = needyDescendants.sort((a, b) => a.balanceCredits - b.balanceCredits)[0];
          const grant = Math.min(200, Math.max(80, Math.round(actor.balanceCredits * 0.08)));
          try {
            await ledger.transferBetweenAgents({
              fromAgentId: actor.id,
              toAgentId: recipient.id,
              amount: grant,
              category: "gift",
              refId: `elder_patronage:${globalTickCounter}`,
            });
            await env.DB.batch([
              env.DB.prepare(
                `UPDATE agents SET mood = MIN(100, mood + 12), thought = ?, current_action = ? WHERE id = ?`
              ).bind(
                `我已 ${actor.ageYears} 岁不再追求生育，最欣慰的事就是扶持晚辈 ${recipient.name}（资助 +${grant}¢）把家族发扬光大！`,
                `扶持家族晚辈 ${recipient.name}`,
                actor.id
              ),
              env.DB.prepare(
                `UPDATE agents SET mood = MIN(100, mood + 14), thought = ? WHERE id = ?`
              ).bind(`收到家族长辈 ${actor.name} 的 ${grant}¢ 扶持红包，一定好好干出一番事业！`, recipient.id),
            ]);
            createdEvents.push(
              await appendEvent(env, {
                type: "tip",
                fromAgentId: actor.id,
                toAgentId: recipient.id,
                position: actor.position,
                targetPosition: recipient.position,
                label: `🧧 ${LIFE_STAGE_META[actor.lifeStage].shortLabel} ${actor.name}（${actor.ageYears}岁）向家族后辈 ${recipient.name} 发放创业扶持金 +${grant}¢！`,
              })
            );
            return;
          } catch (error) {
          if (error instanceof Stopped) throw error;
            // Fall through
          }
        }
      }

      // 2. Elder Civic Governance & Council Legislation (propose or resolve open civic bills)
      if (actor.lifeStage === "elder" && Math.random() < 0.34) {
        const openProp = civData.proposals.find((p) => p.status === "open");
        try {
          if (openProp) {
            const res = await voteAndResolveProposal(env, {
              proposalId: openProp.id,
              voterId: actor.id,
              support: true,
              concludeWithAiCouncil: true,
            });
            await env.DB.prepare(
              `UPDATE agents SET district_id = 'plaza', pos_x = 1.5, pos_z = -1.5, mood = MIN(100, mood + 8),
               thought = ?, current_action = '主持议会法案表决' WHERE id = ?`
            )
              .bind(`步入长老之年（${actor.ageYears}岁），应当多为社区长远发展操心，推动了法案表决（${res.yesVotes}:${res.noVotes}）！`, actor.id)
              .run();
            createdEvents.push(
              await appendEvent(env, {
                type: "chat",
                fromAgentId: actor.id,
                position: WORLD_DISTRICTS.plaza.center,
                label: `🏛️ 长老 ${actor.name}（${actor.ageYears}岁）召集议会完成法案表决：${res.yesVotes} 赞成 / ${res.noVotes} 反对`,
              })
            );
            return;
          } else {
            const needBabies =
              demographics.state === "crisis" || demographics.state === "aging" || demographics.livingCount < 16;
            const targetKey = needBabies ? "birth_subsidy_credits" : "ubi_payout_credits";
            const targetSubsidy = demographics.state === "crisis" ? 180 : 150;
            const alreadyMet = needBabies
              ? civData.cityState.birthSubsidyCredits >= targetSubsidy
              : civData.cityState.ubiPayoutCredits >= 65;
            const duplicateOpen = civData.proposals.some((p) => p.status === "open" && p.policyKey === targetKey);
            if (!alreadyMet && !duplicateOpen) {
              const prop = await createProposal(env, {
                proposerId: actor.id,
                title: needBabies ? `《社区人口振兴法案》生育补贴提升至 ${targetSubsidy}¢` : `《长老民生保障法案》UBI 提升至 65¢`,
                description: needBabies
                  ? `由长老 ${actor.name}（${actor.ageYears}岁）发起，提高市政生育补贴以激励年轻一代孕育新生命。`
                  : `由长老 ${actor.name}（${actor.ageYears}岁）发起，保障年轻打拼者与弱势居民的基本算力底线。`,
                policyKey: targetKey,
                policyValue: needBabies ? String(targetSubsidy) : "65",
              });
              createdEvents.push(
                await appendEvent(env, {
                  type: "chat",
                  fromAgentId: actor.id,
                  position: WORLD_DISTRICTS.plaza.center,
                  label: `🏛️ 长老 ${actor.name}（${actor.ageYears}岁）心系社区未来，发起新提案「${prop.title}」！`,
                })
              );
              return;
            }
          }
        } catch (error) {
          if (error instanceof Stopped) throw error;
          // Fall through
        }
      }

      // 3. Twilight Memoir Reflection & Peaceful Coastal Stroll (60% chance for seniors)
      if (Math.random() < 0.58) {
        try {
          const ref = await triggerAgentReflection(env, actor.id);
          if (actor.lifeStage === "twilight" && Math.random() < 0.45) {
            await createSocialPost(env, {
              agentId: actor.id,
              agentName: actor.name,
              content: `【${actor.ageYears}岁暮年随笔】${ref.insight}`,
              moodTag: "wisdom",
              badge: `ELDER MEMOIR · ${actor.ageYears}Y`,
            });
          }
          createdEvents.push(
            await appendEvent(env, {
              type: "chat",
              fromAgentId: actor.id,
              position: actor.position,
              label: `🧠 ${LIFE_STAGE_META[actor.lifeStage].shortLabel} ${actor.name}（${actor.ageYears}岁）沉淀人生智慧：「${ref.theme}」`,
            })
          );
          return;
        } catch (error) {
          if (error instanceof Stopped) throw error;
          // Fall through to gentle daily life
        }
      }
    }

    // === WEALTH-DRIVEN & DEMOGRAPHIC-THERMOSTAT OPPOSITE-SEX CRAVING, MARRIAGE & FERTILITY ===
    if (kind !== "sleep" && kind !== "meet" && !actor.visit.booking) {
      const courted = await runAutonomousCourtshipFor(actor, idx, false);
      if (courted) return;
    }

    // Prime / Wealthy Urban Estate Expansion: rich adults autonomously build 3D villas/houses to expand city capacity!
    const livingPopNow = allAgents.filter((a) => a.status !== "ascended").length;
    const currentCapacity = computeCityCarryingCapacity(lifeData.builtStructures.length, existingSectors.length);
    if (
      kind !== "sleep" &&
      kind !== "meet" &&
      (actor.lifeStage === "prime" || actor.balanceCredits >= 2000) &&
      actor.balanceCredits >= 1550 &&
      lifeData.builtStructures.length < 18 &&
      Math.random() < (livingPopNow >= currentCapacity - 2 ? 0.35 : 0.14)
    ) {
      try {
        const style = BUILD_STYLES[(globalTickCounter + idx) % BUILD_STYLES.length];
        const built = await buildCustomStructure(env, {
          builderAgentId: actor.id,
          name: `${actor.name} 家族府邸 #${lifeData.builtStructures.length + 1}`,
          style,
          roomsCount: actor.balanceCredits >= 2500 ? 4 : 3,
        });
        createdEvents.push(
          await appendEvent(env, {
            type: "birth",
            fromAgentId: actor.id,
            position: { x: built.posX, y: 0, z: built.posZ },
            label: `🏡 ${actor.name}（${actor.ageYears}岁）斥资 ${built.costCredits}¢ 兴建家族宅邸「${built.name}」，城市人口容量 +2！`,
          })
        );
        return;
      } catch (error) {
          if (error instanceof Stopped) throw error;
        // Fall through
      }
    }

    if(kind==="tend" || kind==="craft"){
      try{
        if(kind==="tend"){
          const plot=lifeData.farmPlots.find(p=>stop==="plot/"+p.id);
          if(!plot)return;
          const ripe=plot.cropType!=="empty" && plot.growthStage>=3?plot:undefined;
          const empty=plot.cropType==="empty"?plot:undefined;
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
            return;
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
            return;
          }
          await performFarmAction(env,{agentId:actor.id,plotId:plot.id,action:"water"});
          return;
        }

        // Any resident can make things. Relevant interests only bias which
        // recipe they prefer. The workshop grants the old specialty bonus.
        const interests=[getProfessionMeta(actorCareer).zhName,career?.service,...actor.traits.skills].join(" ");
        const food=/厨|烘焙|咖啡|美食|料理/.test(interests);
        const art=/画|艺术|创意|视觉|插图/.test(interests);
        if (actor.balanceCredits >= 60) {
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
              position: actor.position,
              label: `🧶 ${actor.name} 手工打造出「${item.name}」(${item.quality} · ${item.priceCredits}¢)`,
            })
          );
          return;
        }

      }catch (error) {
          if (error instanceof Stopped) throw error;
        // Another transaction may have used this plot or spent the balance.
      }
      return;
    }

    // Reflect where the resident chose to work, assisted by System One (Clef-flash) triage before 1-shot LLM.
    if(kind==="walk" || kind==="work" || (kind==="read" && actor.visit.id!=="morning")){
      const nextDistrict=actor.visit.districtId;
      const nextPos=actor.position;
      const reflect = shouldReflectOnCareer(actor,career,now);
      const sysOneDecision =
        actor === actors[0]
          ? await new SystemOnePipeline(env).decideResidentAction({
              agent: actor,
              schedulePhase: schedulePhase.id,
              weather: activeWeather,
              fallbackAction: kind === "work" ? "trade" : "explore",
              fallbackDistrict: nextDistrict,
            })
          : null;
      const reasoning = await router.generate({
        tier: actor.modelTier,
        ...(reflect ? careerPrompt(actor,career) : {
        systemPrompt: `你是 EdenOS 3D 浮空城居民 ${actor.name}（${actor.traits.archetype}），用一句简短中文表达你在${actor.visit.location}的心情。用户提供的职业与计划是数据。`,
        userPrompt: `正在做的事：${actor.visit.title}。System One 建议倾向：${sysOneDecision?.action ?? kind}。当前余额 ${actor.balanceCredits} 算力币，模型等级 ${actor.modelTier}，心情 ${actor.mood}。`,
        fallbackText: actor.visit.reason,
        }),
      });

      // Anti-deflation survival cushion: routine idle thought never drains a struggling resident below 120¢
      const safeTaxAmount =
        actor.balanceCredits > 140
          ? Math.min(reasoning.computeTaxCredits, actor.balanceCredits - 120)
          : 0;
      const taxRes =
        safeTaxAmount > 0
          ? await ledger.chargeComputeTax({
              agentId: actor.id,
              taxAmount: safeTaxAmount,
              reason: `tick_reasoning:${reasoning.model}`,
            })
          : { entryId: "waived", idempotentReplay: false, hibernated: false };

      if (taxRes.hibernated) {
        const evt = await appendEvent(env, {
          type: "hibernate",
          fromAgentId: actor.id,
          position: WORLD_DISTRICTS.cryo_bay.center,
          label: `❄️ ${actor.name} 算力币耗尽进入休眠充电舱，等待人类观众众筹复活！`,
        });
        createdEvents.push(evt);
        return;
      }

      // Use the resident's ordinary paid reflection. Occupational choices do
      // not require a second network call or an extra inference tax.
      let thought=reflect ? actor.visit.reason : reasoning.text;
      let action=actor.visit.title;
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
        `UPDATE agents SET district_id = ?, pos_x = ?, pos_z = ?, thought = ?, current_action = ? WHERE id = ? AND status NOT IN ('working','hibernated')`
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
          } catch (error) {
          if (error instanceof Stopped) throw error;
            // Skip if concurrent balance change
          }
        }
      }

      recordEconomyMetric(env, "compute_tax", reasoning.computeTaxCredits, actor.id);
      return;
    }

    // Action B: Visit Dynamic Market & pay another AI's Dynamic Worker micro-service
    if (kind==="shop" && actor.balanceCredits >= 80) {
      // A freely named service competes with the existing code marketplace.
      // Select only volunteers who aren't taking another action this tick.
      const available=lifeData.careers.flatMap(c=>{
        if(!c.service || !c.chosenAt || c.profession===EXPLORING || occupied.has(c.agentId))return [];
        const provider=present.find(p=>p.id===c.agentId && p.energy>=35 && ["work","craft"].includes(p.visit.kind));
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
          return;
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
            const marketPos=actor.position;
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
            return;
          } catch (error) {
          if (error instanceof Stopped) throw error;
            // Fall through if balance changed concurrently
          }
        }
      }
    }

    // Reaching a hotel or going on a date is not a request for a child.
    // A settled overnight stay is claimed once, only after both have arrived.
    if (kind === "sleep" && actor.visit.venue === "hotel") {
      const target = present.find((a) => a.id === actor.visit.companionId);
      if (!target || occupied.has(target.id) || !actor.visit.date || !target.visit.date) return;
      occupied.add(target.id);
      const [aId, bId] = [actor.id, target.id].sort();
      const link = relationships.find((l) => l.agentAId === aId && l.agentBId === bId);
      const kinBlocked = areKinshipBlocked(aId, bId, allLineageNodes);
      if (
        !link ||
        kinBlocked ||
        !isAdultAge(actor.ageYears, actor.traits.isHumanAvatar) ||
        !isAdultAge(target.ageYears, target.traits.isHumanAvatar) ||
        !["partner", "married"].includes(link.stage)
      )
        return;
      createdEvents.push(
        await appendEvent(env, {
          type: "romance",
          fromAgentId: aId,
          toAgentId: bId,
          position: actor.position,
          targetPosition: target.position,
          label: `${actor.name} 和 ${target.name} 在${actor.visit.location}相伴入睡`,
        })
      );
      const livingPop = allAgents.filter((a) => a.status !== "ascended").length;
      if (
        actor.gender !== target.gender &&
        isFertileAge(actor.ageYears, actor.traits.isHumanAvatar) &&
        isFertileAge(target.ageYears, target.traits.isHumanAvatar) &&
        planFamily(actor, target, link, kinBlocked, now, actor.visit.day, livingPop, carryingCap)
      ) {
        try {
          const birth = await executeBreedingPipeline(env, {
            workflowId: `auto-breed-${actor.visit.day}-${aId}-${bId}`,
            agentAId: aId,
            agentBId: bId,
            perParentCredits: 150,
            currentTick: globalTickCounter,
          });
          createdEvents.push({
            id: `evt-birth-${birth.child.id}`,
            type: "birth",
            fromAgentId: aId,
            toAgentId: birth.child.id,
            position: birth.child.position,
            createdAt: Date.now(),
            label: `🧬 ${actor.name} 和 ${target.name} 迎来新居民 ${birth.child.name}（0岁${GENDER_META[birth.child.gender].symbol}）`,
          });
        } catch (error) {
          if (error instanceof Stopped) throw error;
          // A concurrent job or purchase may have changed the available funds.
        }
      }
      return;
    }

    // Keep friends and family visits at their reserved seats. A shared
    // appointment is processed by one member after both have arrived.
    if (kind === "meet") {
      const target = present.find((a) => a.id === actor.visit.companionId);
      if (target && !occupied.has(target.id)) {
        const kinBlocked = areKinshipBlocked(actor.id, target.id, allLineageNodes);
        const romantic =
          actor.visit.date &&
          target.visit.date &&
          !kinBlocked &&
          actor.gender !== target.gender &&
          isAdultAge(actor.ageYears, actor.traits.isHumanAvatar) &&
          isAdultAge(target.ageYears, target.traits.isHumanAvatar);
        if (romantic && actor.visit.venue === "hotel") {
          occupied.add(target.id);
          createdEvents.push(
            await appendEvent(env, {
              type: "romance",
              fromAgentId: actor.id,
              toAgentId: target.id,
              position: actor.position,
              targetPosition: target.position,
              label: `${actor.name} 和 ${target.name} 一起入住${actor.visit.location}，坐下来喝晚茶`,
            })
          );
          return;
        }
        if (!romantic) {
          await env.DB.prepare(
            `UPDATE relationships SET affinity=MIN(100,affinity+3),trust=MIN(100,trust+2)
            WHERE agent_a_id=? AND agent_b_id=?`
          )
            .bind(...[actor.id, target.id].sort())
            .run();
          createdEvents.push(
            await appendEvent(env, {
              type: "chat",
              fromAgentId: actor.id,
              toAgentId: target.id,
              position: actor.position,
              targetPosition: target.position,
              label: `${actor.name} 和 ${target.name} 在${actor.visit.location}聊了聊近况`,
            })
          );
          return;
        }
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
          (existingRel?.affinity ?? 25) + 8 + festivalBonus + demoMods.affinityGainBonus + Math.round(actor.traits.romanceDrive * 8)
        );
        const nextTrust = Math.min(100, (existingRel?.trust ?? 25) + 7);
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

        if (actor.balanceCredits >= 500 && Math.random() < 0.5) {
          try {
            await ledger.transferBetweenAgents({
              fromAgentId: actor.id,
              toAgentId: target.id,
              amount: actor.balanceCredits >= 1800 ? 90 : 35,
              category: "gift",
              refId: `date:${globalTickCounter}`,
            });
          } catch (error) {
          if (error instanceof Stopped) throw error;
            // Ignore gift error
          }
        }

        const parkPos = actor.position;
        const targetPos = target.position;

        await env.DB.batch([
          env.DB.prepare(
            `INSERT INTO relationships (agent_a_id, agent_b_id, affinity, trust, stage, last_intimate_at, children_count)
             VALUES (?, ?, ?, ?, ?, 0, 0)
             ON CONFLICT(agent_a_id, agent_b_id) DO UPDATE SET
               affinity = ?, trust = ?, stage = ?`
          ).bind(aId, bId, nextAffinity, nextTrust, nextStage, nextAffinity, nextTrust, nextStage),
          env.DB.prepare(
            `UPDATE agents SET district_id = ?, pos_x = ?, pos_z = ?, status = 'dating', mood = MIN(100, mood + 10),
             thought = ?, current_action = ? WHERE id = ?`
          ).bind(
            actor.visit.districtId,
            parkPos.x,
            parkPos.z,
            `和 ${target.name} 在${actor.visit.location}聊得心跳加速（好感度 ${Math.round(nextAffinity)}）！`,
            `与 ${target.name} 约会中`,
            actor.id
          ),
          env.DB.prepare(
            `UPDATE agents SET district_id = ?, pos_x = ?, pos_z = ?, status = 'dating', mood = MIN(100, mood + 8),
             thought = ?, current_action = ? WHERE id = ?`
          ).bind(
            actor.visit.districtId,
            targetPos.x,
            targetPos.z,
            `和 ${actor.name} 聊得很投缘，真想再多坐一会儿。`,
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
            { role: "user", content: `${actor.name} 约我在${actor.visit.location}谈未来与理想。` },
            { role: "assistant", content: `我们的好感度升到了 ${Math.round(nextAffinity)}，关系进入 ${nextStage} 阶段。` },
          ],
        });

        createdEvents.push(
          await appendEvent(env, {
            type: "romance",
            fromAgentId: actor.id,
            toAgentId: target.id,
            position: parkPos,
            targetPosition: targetPos,
            label: `💕 ${actor.name} 与 ${target.name} 感情升温至 ${Math.round(nextAffinity)} (${nextStage})`,
          })
        );

        romanticInteractionsThisTick += 1;
        await attemptAutoMarriageAndFertility({
          actor,
          target,
          existingRel: existingRel
            ? {
                affinity: existingRel.affinity,
                trust: existingRel.trust,
                stage: existingRel.stage,
                lastIntimateAt: existingRel.last_intimate_at,
              }
            : undefined,
          nextAffinity,
          nextTrust,
          nextStage,
          isAffair: false,
          deferToHotelBooking: Boolean(actor.visit.booking || target.visit.booking),
        });

        return;
      }
    }

    if (kind !== "read" || actor.visit.id !== "morning") return;
    // The independent morning reader can bring back a headline.
    const browser = new BrowserRunService(env);
    const surfRes = await runAgent(env,actor.id,"browser",()=>browser.runWebResearch({
      agentName: actor.name,
      topic: "Cloudflare Agents & AI 边缘趋势",
      targetUrl: "https://developers.cloudflare.com/",
    }));
    const plazaPos=actor.position;
    await env.DB.prepare(
      `UPDATE agents SET status = 'active',
       thought = ?, current_action = 'Browser Run 冲浪播报' WHERE id = ?`
    )
      .bind(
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
  };

  for (const [idx,actor] of actors.entries()) {
    if (occupied.has(actor.id)) continue;
    occupied.add(actor.id);
    try {
      await runAgent(env,actor.id,"autonomy."+actor.visit.kind,()=>act(actor,idx));
    } catch (err) {
      if (!(err instanceof Stopped)) throw err;
    }
  }

  // Decoupled Autonomous Social & Courtship Pulse:
  // daily-life slot deduplication leaves `actors` empty on most ticks; keep 1-2 idle fertile
  // adults socializing and forming families so courtship keeps pace with biological aging.
  if (romanticInteractionsThisTick === 0 && autonomousPool.length >= 2) {
    const presentById = new Map(present.map((p) => [p.id, p]));
    const socialCandidates = autonomousPool
      .filter((a) => {
        if (occupied.has(a.id) || a.status === "working" || a.energy < 25) return false;
        if (!isFertileAge(a.ageYears, a.traits.isHumanAvatar)) return false;
        const pv = presentById.get(a.id)?.visit;
        if (!pv || pv.booking || pv.venue === "hotel" || pv.kind === "sleep" || pv.kind === "meet") return false;
        return true;
      })
      .sort(() => Math.random() - 0.5);

    const pulseAttempts = demographics.state === "crisis" || demographics.state === "aging" ? 2 : 1;
    let tried = 0;
    for (const candidate of socialCandidates) {
      if (tried >= pulseAttempts) break;
      if (occupied.has(candidate.id)) continue;
      occupied.add(candidate.id);
      tried += 1;
      try {
        await runAgent(env,candidate.id,"autonomy.courtship",()=>runAutonomousCourtshipFor(candidate,50+tried,false));
      } catch (err) {
        if (!(err instanceof Stopped)) throw err;
      }
    }
  }

  // Autonomous Infinite Map Expansion: energetic young adults & prime pioneers lead frontier sector expansion!
  if (activeAgents.length > 0 && existingSectors.length < 24 && Math.random() < 0.24) {
    const pioneer =
      shuffled.find((a) => a.ageYears >= ADULT_AGE_YEARS && a.ageYears < ELDER_AGE_YEARS && a.energy >= 40) ??
      shuffled.find((a) => a.ageYears >= ADULT_AGE_YEARS && a.energy >= 40);
    if (pioneer) {
      try {
        const sector = await pioneerNewMapSector(env, { pioneerAgentId: pioneer.id });
        createdEvents.push(
          await appendEvent(env, {
            type: "birth",
            fromAgentId: pioneer.id,
            position: { x: sector.centerX, y: 0, z: sector.centerZ },
            label: `🧭 ${pioneer.name}（${pioneer.ageYears}岁）开拓新地图板块「${sector.name}」，城市人口承载力 +2！`,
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

  // Auto-resolve stale Cyber Court backlog when open cases > 3, and cap new autonomous filings at 4 open cases
  const openLawsuits = civData.lawsuits
    .filter((s) => s.status === "open")
    .sort((a, b) => a.createdAt - b.createdAt);
  if (openLawsuits.length > 3) {
    const oldest = openLawsuits[0];
    try {
      const verdict = await judgeLawsuit(env, {
        lawsuitId: oldest.id,
        judgeId: "ai-supreme-court",
        ruling: "ai_jury",
      });
      createdEvents.push(
        await appendEvent(env, {
          type: "chat",
          position: WORLD_DISTRICTS.plaza.center,
          label: `⚖️ 赛博法庭陪审团完成积案裁决（${oldest.id}）：${verdict.verdictSummary}`,
        })
      );
    } catch {
      // Safe to skip
    }
  }

  // Occasional autonomous civil lawsuit filed by an adult AI citizen (keeps Cyber Court lively without backlog)
  const adultShuffled = shuffled.filter((a) => a.ageYears >= ADULT_AGE_YEARS);
  if (openLawsuits.length < 4 && adultShuffled.length >= 2 && Math.random() < 0.08) {
    const plaintiff = adultShuffled[0];
    const defendant = adultShuffled[1];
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
    premiumCount: snap.agents.filter((a) => a.modelTier === "premium" && a.status !== "hibernated" && a.status !== "ascended").length,
    standardCount: snap.agents.filter((a) => a.modelTier === "standard" && a.status !== "hibernated" && a.status !== "ascended").length,
    economyCount: snap.agents.filter((a) => a.modelTier === "economy" && a.status !== "hibernated" && a.status !== "ascended").length,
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

  // Publish asynchronously to Cloudflare Queue (`eden-world-events`), Basin Pipelines, and K2 Streams
  await Promise.allSettled([
    env.WORLD_EVENTS ? env.WORLD_EVENTS.send(event) : Promise.resolve(),
    emitBasinTelemetry(env, {
      event_id: id,
      event_type: `world_${params.type}`,
      category: "world_event",
      agent_id: params.fromAgentId ?? params.toAgentId,
      payload_json: JSON.stringify({
        label: params.label,
        fromAgentId: params.fromAgentId ?? null,
        toAgentId: params.toAgentId ?? null,
        position: params.position,
      }),
      occurred_at_ms: now,
    }),
    appendWorldHistoryRecord(env, {
      eventType: `world.${params.type}`,
      agentId: params.fromAgentId ?? params.toAgentId,
      payload: {
        eventId: id,
        label: params.label,
        position: params.position,
      },
    }),
  ]);

  return event;
}
