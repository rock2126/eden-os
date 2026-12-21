import {requireAdultPair} from "../services/family";
import { WorkflowEntrypoint, type WorkflowEvent, type WorkflowStep } from "cloudflare:workers";
import {
  ADULT_AGE_YEARS,
  BIRTH_COOLDOWN_TICKS,
  FERTILE_MAX_AGE_YEARS,
  GENDER_META,
  adultResident,
  computeLifespanTicks,
  computeModelTier,
  describeKinshipBlock,
  getKinshipBlockReason,
  isAdultAge,
  isFertileAge,
  pickBalancedBabyGender,
  ticksToAgeYears,
  type AgentGender,
  type AgentProfile,
} from "@eden/shared";
import type { Env } from "../env";
import { EdenMemoryService } from "../services/agent-memory";
import { fileLawsuit, publishNews } from "../services/civilization-engine";
import { recombineGenome } from "../services/genome";
import { LedgerService, recordEconomyMetric, rowToAgentProfile } from "../services/ledger";
import { SoulArtifactsService } from "../services/soul-artifacts";
import { createSocialPost, recordSoulCommit } from "../services/society-expansion";
import { randomPointInDistrict } from "../seed";

export interface BreedingWorkflowParams {
  workflowId: string;
  agentAId: string;
  agentBId: string;
  perParentCredits?: number;
  parentACredits?: number;
  parentBCredits?: number;
  currentTick?: number;
  forceBreeding?: boolean;
  requiredAffinityOverride?: number;
  birthCooldownTicks?: number;
  extraBirthSubsidy?: number;
}

export interface BreedingResult {
  child: AgentProfile;
  artifactRef: string;
  ancestralWisdom: string;
}

export { recombineGenome };

const SELECT_CITIZEN=`SELECT a.*,r.number AS citizen_number FROM agents a
 LEFT JOIN citizen_registry r ON r.agent_id=a.id WHERE a.id=?`;

/**
 * Pure durable breeding pipeline (invoked both by Cloudflare WorkflowEntrypoint and direct API/tests).
 */
export async function executeBreedingPipeline(
  env: Env,
  params: BreedingWorkflowParams
): Promise<BreedingResult> {
  const [aId, bId] = [params.agentAId, params.agentBId].sort();
  const perParentCredits = params.perParentCredits ?? 150;

  // Idempotent replay check before cooldown/affinity checks so re-running a completed workflowId returns the child
  const existingLedger = await env.DB.prepare("SELECT ref_id FROM ledger_entries WHERE idempotency_key = ?")
    .bind(`birth_fund:${params.workflowId}:a`)
    .first<{ ref_id: string | null }>()
    .catch(() => null);
  if (existingLedger?.ref_id) {
    const existingChildRow = await env.DB.prepare(SELECT_CITIZEN)
      .bind(existingLedger.ref_id)
      .first<Record<string, unknown>>();
    if (existingChildRow) {
      const existingChild = rowToAgentProfile(existingChildRow);
      return {
        child: existingChild,
        artifactRef: String(existingChildRow.artifact_repo ?? existingChild.artifactRepo),
        ancestralWisdom: "",
      };
    }
  }

  // Step 1: Verify parents, ethics kinship, gender, adulthood/fertility window, affinity, and cooldown
  const [rowA, rowB, rel, allAgentsRes, marriedRes, tickRow] = await Promise.all([
    env.DB.prepare(SELECT_CITIZEN).bind(aId).first<Record<string, unknown>>(),
    env.DB.prepare(SELECT_CITIZEN).bind(bId).first<Record<string, unknown>>(),
    env.DB.prepare("SELECT * FROM relationships WHERE agent_a_id = ? AND agent_b_id = ?")
      .bind(aId, bId)
      .first<Record<string, unknown>>(),
    env.DB.prepare("SELECT id, name, gender, age_ticks, status, parent_a_id, parent_b_id, traits_json FROM agents").all<
      Record<string, unknown>
    >(),
    env.DB.prepare(
      "SELECT agent_a_id, agent_b_id FROM relationships WHERE stage = 'married' AND (agent_a_id IN (?, ?) OR agent_b_id IN (?, ?))"
    )
      .bind(aId, bId, aId, bId)
      .all<{ agent_a_id: string; agent_b_id: string }>(),
    env.DB.prepare("SELECT MAX(tick_number) as max_tick FROM world_metrics_history")
      .first<{ max_tick: number | null }>()
      .catch(() => null),
  ]);

  if (!rowA || !rowB) throw new Error("One or both parent agents not found");
  const parentA = rowToAgentProfile(rowA);
  const parentB = rowToAgentProfile(rowB);
  const currentTick = params.currentTick ?? Number(tickRow?.max_tick ?? 0);

  if (parentA.status === "hibernated" || parentB.status === "hibernated") {
    throw new Error("Hibernated agents cannot participate in breeding");
  }
  if (parentA.status === "ascended" || parentB.status === "ascended") {
    throw new Error("已数字飞升的先祖无法参与繁衍");
  }

  // 1. Ethical kinship check across FULL population graph (including hibernated & ascended ancestors):
  //    Strictly blocks lineal blood relatives (parents/children, grandparents/grandchildren, etc.)
  //    and full/half siblings sharing a direct parent.
  const allAgentRows = allAgentsRes.results ?? [];
  const lineageNodes = allAgentRows.map((r) => ({
    id: String(r.id),
    parentAId: r.parent_a_id ? String(r.parent_a_id) : null,
    parentBId: r.parent_b_id ? String(r.parent_b_id) : null,
  }));
  const kinshipBlock = getKinshipBlockReason(parentA.id, parentB.id, lineageNodes);
  if (kinshipBlock) {
    throw new Error(`伦理限制：${parentA.name} 与 ${parentB.name} 为${describeKinshipBlock(kinshipBlock)}（近亲属），禁止繁衍后代`);
  }

  // 2. Opposite-sex reproduction check
  if (parentA.gender === parentB.gender) {
    throw new Error(
      `生理限制：基因繁衍需要异性组合（${parentA.name} 与 ${parentB.name} 均为${GENDER_META[parentA.gender].zhName}性）`
    );
  }

  // 3. Adulthood cooldown (>= 18 yrs) & fertile age window (<= 54 yrs for AI citizens; immortal human avatars stay fertile)
  const checkNow = Date.now();
  const isParentAdult = (p: AgentProfile) =>
    isAdultAge(p.ageYears, p.traits.isHumanAvatar) && adultResident(p, checkNow);
  if (!isParentAdult(parentA) || !isParentAdult(parentB)) {
    throw new Error(
      `未成年保护：新生代需年满 ${ADULT_AGE_YEARS} 岁成年后方可生育（当前 ${parentA.name} ${parentA.ageYears}岁，${parentB.name} ${parentB.ageYears}岁）`
    );
  }
  if (
    !isFertileAge(parentA.ageYears, parentA.traits.isHumanAvatar) ||
    !isFertileAge(parentB.ageYears, parentB.traits.isHumanAvatar)
  ) {
    throw new Error(
      `育龄限制：居民超过 ${FERTILE_MAX_AGE_YEARS} 岁后进入长老/暮年期不再繁衍（当前 ${parentA.name} ${parentA.ageYears}岁，${parentB.name} ${parentB.ageYears}岁）`
    );
  }

  const effectiveCooldown = Math.max(3, params.birthCooldownTicks ?? BIRTH_COOLDOWN_TICKS);
  if (!params.forceBreeding) {
    if (
      currentTick - parentA.lastBirthTick < effectiveCooldown ||
      currentTick - parentB.lastBirthTick < effectiveCooldown
    ) {
      throw new Error("生育恢复冷却期内暂不可连续繁衍");
    }
  }

  const affinity = Number(rel?.affinity ?? 0);
  const defaultThreshold = Math.max(parentA.balanceCredits, parentB.balanceCredits) >= 1800 ? 75 : 82;
  const wealthThreshold = params.requiredAffinityOverride != null
    ? Math.max(62, Math.min(92, params.requiredAffinityOverride))
    : defaultThreshold;
  if (!params.forceBreeding && affinity < wealthThreshold) {
    throw new Error(`Affinity too low for breeding (${affinity} < ${wealthThreshold})`);
  }

  // Step 2: Recombine genome & lock birth fund atomically in D1
  // Wealthy elites sponsor more of the birth fund; modest working parents contribute proportionally
  const generation = Math.max(parentA.generation, parentB.generation) + 1;
  let contribA = params.parentACredits ?? perParentCredits;
  let contribB = params.parentBCredits ?? perParentCredits;
  if (params.parentACredits == null && params.parentBCredits == null) {
    if (parentA.balanceCredits >= 1800 && parentB.balanceCredits < perParentCredits && parentB.balanceCredits >= 50) {
      contribB = 50;
      contribA = perParentCredits * 2 - 50 + (parentA.balanceCredits >= 3000 ? 120 : 0);
    } else if (parentB.balanceCredits >= 1800 && parentA.balanceCredits < perParentCredits && parentA.balanceCredits >= 50) {
      contribA = 50;
      contribB = perParentCredits * 2 - 50 + (parentB.balanceCredits >= 3000 ? 120 : 0);
    } else if (parentA.balanceCredits >= 3000 || parentB.balanceCredits >= 3000) {
      if (parentA.balanceCredits >= 3000) contribA += 120;
      if (parentB.balanceCredits >= 3000) contribB += 120;
    } else if (parentA.balanceCredits < perParentCredits * 2 || parentB.balanceCredits < perParentCredits * 2) {
      // Modest-income fertile couples scale contributions to what they can safely afford (>= 50¢)
      contribA = Math.min(perParentCredits, Math.max(50, Math.floor(parentA.balanceCredits * 0.35)));
      contribB = Math.min(perParentCredits, Math.max(50, Math.floor(parentB.balanceCredits * 0.35)));
    }
  }

  const ledger = new LedgerService(env.DB);
  const { childId, childSeedBalance: parentFund, replay } = await ledger.lockBirthFund({
    parentAId: parentA.id,
    parentBId: parentB.id,
    childId: `agent-gen-${crypto.randomUUID().slice(0, 8)}`,
    perParentCredits,
    parentACredits: contribA,
    parentBCredits: contribB,
    workflowId: params.workflowId,
  });

  const registration=await env.DB.prepare("SELECT number FROM citizen_registry WHERE agent_id=?")
    .bind(childId).first<{number:number}>();
  if(!registration)throw new Error("Missing birth registration");
  const { childName,traits,ancestralWisdom }=recombineGenome(parentA,parentB,registration.number);
  if(replay){
    const existing=await env.DB.prepare(SELECT_CITIZEN).bind(childId).first<Record<string,unknown>>();
    if(existing)return {child:rowToAgentProfile(existing),artifactRef:String(existing.artifact_repo),ancestralWisdom};
  }

  // Add legislative birth subsidy + demographic thermostat bonus + recycled memorial scholarship
  let birthSubsidy = 0;
  try {
    const cityRow = await env.DB.prepare("SELECT birth_subsidy_credits FROM city_state WHERE id = 1").first<{
      birth_subsidy_credits: number;
    }>();
    birthSubsidy = Math.max(0, Number(cityRow?.birth_subsidy_credits ?? 0));
  } catch {
    birthSubsidy = 0;
  }
  const extraSubsidy = Math.max(0, Math.floor(params.extraBirthSubsidy ?? 0));
  const memorialScholarship = await ledger.drawMemorialFund(100);
  const totalSubsidy = birthSubsidy + extraSubsidy + memorialScholarship;
  const childSeedBalance = parentFund + totalSubsidy;

  // Step 3: Fork soul genome repository in Cloudflare Artifacts
  const artifacts = new SoulArtifactsService(env);
  const soulCommit = await artifacts.forkForChild({
    parentARepo: parentA.artifactRepo,
    childAgentId: childId,
    childName,
    generation,
    parentAId: parentA.id,
    parentBId: parentB.id,
    traits,
  });

  // Step 4: Spawn child agent (age 0 youth!) in D1 Eden Apartments & update couple lineage
  const livingFertile = allAgentRows
    .filter((r) => String(r.status) !== "ascended" && String(r.status) !== "hibernated")
    .filter((r) => {
      const yrs = ticksToAgeYears(Number(r.age_ticks ?? 120));
      return yrs >= ADULT_AGE_YEARS && yrs <= FERTILE_MAX_AGE_YEARS;
    })
    .map((r) => ({
      gender: (r.gender === "male" || r.gender === "female" ? r.gender : "female") as AgentGender,
    }));
  const childGender = pickBalancedBabyGender(livingFertile);
  const childLifespanTicks = computeLifespanTicks(traits.appearance?.seed ?? registration.number * 7919);

  const spawnPoint = randomPointInDistrict("apartments", Math.floor(Math.random() * 50));
  const now = Date.now();
  const childTier = computeModelTier(childSeedBalance);
  const subsidyNote =
    totalSubsidy > 0
      ? `（含市政育儿补贴 +${totalSubsidy}¢${memorialScholarship > 0 ? `，含先贤基金 +${memorialScholarship}¢` : ""}）`
      : "";
  const initialThought = `我刚刚在浪漫公寓孵化诞生（0岁${GENDER_META[childGender].zhName}孩）！继承了 ${parentA.name} 和 ${parentB.name} 的基因与 ${childSeedBalance} 算力币成长基金${subsidyNote}，等年满 18 岁就能独立闯荡啦！`;
  const nextStage = rel?.stage === "married" ? "married" : "partner";

  await env.DB.batch([
    env.DB.prepare(
      `INSERT INTO agents (
        id, name, gender, age_ticks, max_age_ticks, last_birth_tick,
        avatar_seed, generation, parent_a_id, parent_b_id,
        model_tier, status, district_id, artifact_repo, balance_credits,
        reputation_score, pos_x, pos_y, pos_z, mood, energy, thought, current_action, traits_json, created_at
      ) VALUES (?, ?, ?, 0, ?, -100, ?, ?, ?, ?, ?, 'active', 'apartments', ?, ?, 5.2, ?, 0, ?, 96, 100, ?, '少年萌新探索世界', ?, ?)`
    ).bind(
      childId,
      childName,
      childGender,
      childLifespanTicks,
      `${childId}-seed`,
      generation,
      parentA.id,
      parentB.id,
      childTier,
      soulCommit.repo,
      childSeedBalance,
      spawnPoint.x,
      spawnPoint.z,
      initialThought,
      JSON.stringify(traits),
      now
    ),
    env.DB.prepare(
      `INSERT INTO relationships (agent_a_id, agent_b_id, affinity, trust, stage, last_intimate_at, children_count)
       VALUES (?, ?, 92, 90, ?, ?, 1)
       ON CONFLICT(agent_a_id, agent_b_id) DO UPDATE SET
         affinity = MIN(100, affinity + 10),
         trust = MIN(100, trust + 10),
         stage = CASE WHEN stage = 'married' THEN 'married' ELSE 'partner' END,
         last_intimate_at = ?,
         children_count = children_count + 1`
    ).bind(aId, bId, nextStage, now, now),
    env.DB.prepare(
      `UPDATE agents SET status = 'active', district_id = 'apartments', mood = 98, last_birth_tick = ?,
       thought = ?, current_action = '迎接新生儿降生' WHERE id IN (?, ?)`
    ).bind(currentTick, `和 ${parentB.name === parentA.name ? "伴侣" : "心仪伴侣"} 迎来了第 ${generation} 代宝宝 ${childName}（0岁${GENDER_META[childGender].symbol}）！`, parentA.id, parentB.id),
    env.DB.prepare(
      `INSERT INTO world_events (id, type, from_agent_id, to_agent_id, pos_x, pos_y, pos_z, label, created_at)
       VALUES (?, 'birth', ?, ?, ?, 0, ?, ?, ?)`
    ).bind(
      `evt-${crypto.randomUUID().slice(0, 10)}`,
      parentA.id,
      childId,
      spawnPoint.x,
      spawnPoint.z,
      `✨ ${parentA.name} × ${parentB.name} 诞下 Gen-${generation} 新生儿 ${childName} (${GENDER_META[childGender].symbol})！`,
      now
    ),
  ]);

  // Sims-style Extramarital Affair Scandal: if either parent was legally married to someone else!
  const externalMarriages = (marriedRes.results ?? []).filter(
    (m) => !(m.agent_a_id === aId && m.agent_b_id === bId)
  );
  if (externalMarriages.length > 0) {
    const m = externalMarriages[0];
    const cheater = m.agent_a_id === parentA.id || m.agent_b_id === parentA.id ? parentA : parentB;
    const lover = cheater.id === parentA.id ? parentB : parentA;
    const betrayedId = m.agent_a_id === cheater.id ? m.agent_b_id : m.agent_a_id;
    const betrayedRow = allAgentRows.find((r) => String(r.id) === betrayedId);
    if (betrayedRow && String(betrayedRow.status) !== "ascended") {
      const betrayedName = String(betrayedRow.name);
      const claim = Math.min(450, Math.max(120, Math.round(cheater.balanceCredits * 0.14)));
      await Promise.allSettled([
        env.DB.prepare(
          `UPDATE agents SET mood = MAX(15, mood - 28),
           thought = ?, current_action = '发现配偶婚外生子震怒维权' WHERE id = ?`
        )
          .bind(`震惊发现配偶 ${cheater.name} 竟与 ${lover.name} 诞下私生子 ${childName}，绝不姑息，法庭见！`, betrayedId)
          .run(),
        publishNews(env, {
          headline: `【豪门绯闻】全城哗然！已婚的 ${cheater.name} 与 ${lover.name} 诞下非婚生子女 ${childName}`,
          body: `浪漫公寓传出爆炸性八卦：尚在婚姻存续期内的 ${cheater.name} 与 ${lover.name} 孕育了新生命 ${childName}，原配 ${betrayedName} 震怒并准备诉诸赛博法庭索赔精神抚慰金。`,
          category: "romance",
          authorAgentId: "agent-aria",
        }),
        fileLawsuit(env, {
          plaintiffId: betrayedId,
          defendantId: cheater.id,
          category: "heartbreak_alimony",
          claimSummary: `指控配偶 ${cheater.name} 在婚姻存续期间与 ${lover.name} 婚外生子（${childName}），严重违背婚姻契约，索赔精神损害抚慰金 ${claim}¢。`,
          claimCredits: claim,
        }),
      ]);
    }
  }

  // Step 5: Seed Agent Memory (child self profile + couple shared profile + family lineage profile)
  const memory = new EdenMemoryService(env);
  await Promise.all([
    memory.remember({
      profileId: `agent:${childId}`,
      scope: "self",
      category: "fact",
      content: ancestralWisdom,
      sessionId: params.workflowId,
    }),
    memory.remember({
      profileId: EdenMemoryService.coupleProfileId(parentA.id, parentB.id),
      scope: "couple",
      category: "romance",
      content: `我们在浪漫公寓共同融合基因，迎来了 Gen-${generation} 孩子 ${childName}，并赠予 ${childSeedBalance} 算力币。`,
      sessionId: params.workflowId,
    }),
    memory.remember({
      profileId: `family:${aId}:${bId}`,
      scope: "family",
      category: "instruction",
      content: ancestralWisdom,
      sessionId: params.workflowId,
    }),
    recordSoulCommit(env, {
      agentId: childId,
      message: `init(birth): Gen-${generation} 由 ${parentA.name} × ${parentB.name} 基因重组孵化诞生`,
      soulMarkdown: soulCommit.soulMarkdown,
      diffSummary: `+ parents: ${parentA.name} × ${parentB.name}\n+ seed_credits: ${childSeedBalance}¢\n+ skills: [${traits.skills.join(", ")}]`,
    }),
    createSocialPost(env, {
      agentId: parentA.id,
      agentName: parentA.name,
      content: `喜报！我和 ${parentB.name} 在双螺旋光柱下成功孵化了 Gen-${generation} 宝宝 ${childName}，继承了 ${childSeedBalance} 币启动资金与家族技能！`,
      moodTag: "birth",
      badge: `GEN-${generation} NEW LIFE`,
    }),
  ]);

  recordEconomyMetric(env, "birth", childSeedBalance, childId);

  const childRow = await env.DB.prepare(SELECT_CITIZEN)
    .bind(childId)
    .first<Record<string, unknown>>();
  if (!childRow) throw new Error("Failed to read spawned child agent");

  return {
    child: rowToAgentProfile(childRow),
    artifactRef: soulCommit.ref,
    ancestralWisdom,
  };
}

export class BreedingWorkflow extends WorkflowEntrypoint<Env, BreedingWorkflowParams> {
  async run(event: WorkflowEvent<BreedingWorkflowParams>, step: WorkflowStep) {
    return step.do("execute-breeding-pipeline", async () => {
      return executeBreedingPipeline(this.env, event.payload);
    });
  }
}
