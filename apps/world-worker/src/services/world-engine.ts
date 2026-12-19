import {
  WORLD_DISTRICTS,
  EXPLORING, getProfessionMeta,
  computeGini,
  computeModelTier,
  getWorldSchedulePhase, worldMoment, adultResident, kinship, planFamily,
  type AgentProfile,
  type AgentServiceRecord,
  type BountyRecord,
  type DistrictId,
  type EconomyStats,
  type LedgerEntry,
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
import { SystemOnePipeline } from "./system-one-pipeline";
import { executeBreedingPipeline } from "../workflows/breeding-workflow";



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

  assignVisits({agents,relationships,bookings,careers:life.careers,farmPlots:life.farmPlots,
    now,weather:civilization.cityState.activeWeather},visits);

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
export async function runWorldTick(env: Env): Promise<{ tick: number; events: WorldEventEffect[] }> {
  await ensureWorldSeeded(env);
  const lastMetric = await env.DB.prepare("SELECT MAX(tick_number) as max_tick FROM world_metrics_history")
    .first<{ max_tick: number | null }>()
    .catch(() => null);
  globalTickCounter = Math.max(globalTickCounter, Number(lastMetric?.max_tick ?? 0)) + 1;
  const now=Date.now();
  const worldHour = worldMoment(now).hour;
  const schedulePhase = getWorldSchedulePhase(worldHour);

  const [people,relationships]=await Promise.all([residentsForPlanning(env),residentLinks(env)]);
  const activeAgents=people.filter(p=>p.status!=="hibernated");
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

  const {present,actors}=await advanceDailyLife(env,{agents:people,relationships,
    careers:lifeData.careers,farmPlots:lifeData.farmPlots,now,weather:activeWeather});
  const shuffled=present.filter(a=>["work","read","walk","shop"].includes(a.visit.kind))
    .sort(()=>Math.random()-.5);
  const occupied=new Set<string>();
  const familyOf=kinship(people);

  for(const actor of actors){
    if(occupied.has(actor.id))continue;
    occupied.add(actor.id);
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
        continue;
      } catch {
        // Fall through
      }
    }

    const career = lifeData.careers.find((c) => c.agentId === actor.id);
    const actorCareer = career?.profession ?? EXPLORING;

    if(kind==="tend" || kind==="craft"){
      try{
        if(kind==="tend"){
          const plot=lifeData.farmPlots.find(p=>stop==="plot/"+p.id);
          if(!plot)continue;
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
          await performFarmAction(env,{agentId:actor.id,plotId:plot.id,action:"water"});
          continue;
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
          continue;
        }

      }catch {
        // Another transaction may have used this plot or spent the balance.
      }
      continue;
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
          } catch {
            // Skip if concurrent balance change
          }
        }
      }

      recordEconomyMetric(env, "compute_tax", reasoning.computeTaxCredits, actor.id);
      continue;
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
            continue;
          } catch {
            // Fall through if balance changed concurrently
          }
        }
      }
    }

    // Reaching a hotel or going on a date is not a request for a child.
    // A settled overnight stay is claimed once, only after both have arrived.
    if(kind==="sleep"&&actor.visit.venue==="hotel"){
      const target=present.find(a=>a.id===actor.visit.companionId);
      if(!target||occupied.has(target.id)||!actor.visit.date||!target.visit.date)continue;
      occupied.add(target.id);
      const [aId,bId]=[actor.id,target.id].sort();
      const link=relationships.find(l=>l.agentAId===aId&&l.agentBId===bId);
      const family=familyOf(aId,bId);
      if(!link||family||!adultResident(actor,now)||!adultResident(target,now)||
        !["partner","married"].includes(link.stage))continue;
      createdEvents.push(await appendEvent(env,{type:"romance",fromAgentId:aId,toAgentId:bId,
        position:actor.position,targetPosition:target.position,
        label:`${actor.name} 和 ${target.name} 在${actor.visit.location}相伴入睡`}));
      const population=await env.DB.prepare("SELECT COUNT(*) as cnt FROM agents").first<{cnt:number}>();
      if(planFamily(actor,target,link,family,now,actor.visit.day,population?.cnt??24)){
        try{
          const birth=await executeBreedingPipeline(env,{
            workflowId:`auto-breed-${actor.visit.day}-${aId}-${bId}`,
            agentAId:aId,agentBId:bId,perParentCredits:150
          });
          createdEvents.push({id:`evt-birth-${birth.child.id}`,type:"birth",fromAgentId:aId,
            toAgentId:birth.child.id,position:birth.child.position,createdAt:Date.now(),
            label:`${actor.name} 和 ${target.name} 迎来新居民 ${birth.child.name}`});
        }catch{
          // A concurrent job or purchase may have changed the available funds.
        }
      }
      continue;
    }

    // Keep friends and family visits at their reserved seats. A shared
    // appointment is processed by one member after both have arrived.
    if(kind==="meet"){
      const target=present.find(a=>a.id===actor.visit.companionId);
      if(target && !occupied.has(target.id)){
        const romantic=actor.visit.date&&target.visit.date&&!familyOf(actor.id,target.id)&&
          adultResident(actor,now)&&adultResident(target,now);
        if(romantic&&actor.visit.venue==="hotel"){
          occupied.add(target.id);
          createdEvents.push(await appendEvent(env,{type:"romance",fromAgentId:actor.id,toAgentId:target.id,
            position:actor.position,targetPosition:target.position,
            label:`${actor.name} 和 ${target.name} 一起入住${actor.visit.location}，坐下来喝晚茶`}));
          continue;
        }
        if(!romantic){
          await env.DB.prepare(`UPDATE relationships SET affinity=MIN(100,affinity+3),trust=MIN(100,trust+2)
            WHERE agent_a_id=? AND agent_b_id=?`).bind(...[actor.id,target.id].sort()).run();
          createdEvents.push(await appendEvent(env,{type:"chat",fromAgentId:actor.id,toAgentId:target.id,
            position:actor.position,targetPosition:target.position,
            label:`${actor.name} 和 ${target.name} 在${actor.visit.location}聊了聊近况`}));
          continue;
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

        const parkPos=actor.position;
        const targetPos=target.position;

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

        const evt = await appendEvent(env, {
          type: "romance",
          fromAgentId: actor.id,
          toAgentId: target.id,
          position: parkPos,
          targetPosition: targetPos,
          label: `💕 ${actor.name} 与 ${target.name} 感情升温至 ${Math.round(nextAffinity)} (${nextStage})`,
        });
        createdEvents.push(evt);

        continue;
      }
    }

    if(kind!=="read" || actor.visit.id!=="morning")continue;
    // The independent morning reader can bring back a headline.
    const browser = new BrowserRunService(env);
    const surfRes = await browser.runWebResearch({
      agentName: actor.name,
      topic: "Cloudflare Agents & AI 边缘趋势",
      targetUrl: "https://developers.cloudflare.com/",
    });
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
