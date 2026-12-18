import {requireAdultPair} from "../services/family";
import { WorkflowEntrypoint, type WorkflowEvent, type WorkflowStep } from "cloudflare:workers";
import { computeModelTier, type AgentProfile } from "@eden/shared";
import type { Env } from "../env";
import { EdenMemoryService } from "../services/agent-memory";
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
  forceBreeding?: boolean;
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

  // Step 1: Verify parents, affinity, and cooldown
  const [rowA, rowB, rel] = await Promise.all([
    env.DB.prepare(SELECT_CITIZEN).bind(aId).first<Record<string, unknown>>(),
    env.DB.prepare(SELECT_CITIZEN).bind(bId).first<Record<string, unknown>>(),
    env.DB.prepare("SELECT * FROM relationships WHERE agent_a_id = ? AND agent_b_id = ?")
      .bind(aId, bId)
      .first<Record<string, unknown>>(),
  ]);

  if (!rowA || !rowB) throw new Error("One or both parent agents not found");
  const parentA = rowToAgentProfile(rowA);
  const parentB = rowToAgentProfile(rowB);
  await requireAdultPair(env,parentA,parentB);

  if (parentA.status === "hibernated" || parentB.status === "hibernated") {
    throw new Error("Hibernated agents cannot participate in breeding");
  }

  const affinity = Number(rel?.affinity ?? 0);
  if (!params.forceBreeding && affinity < 75) {
    throw new Error(`Affinity too low for breeding (${affinity} < 75)`);
  }

  // Step 2: Recombine genome & lock birth fund atomically in D1
  const generation = Math.max(parentA.generation, parentB.generation) + 1;

  const ledger = new LedgerService(env.DB);
  const { childId,childSeedBalance: parentFund,replay } = await ledger.lockBirthFund({
    parentAId: parentA.id,
    parentBId: parentB.id,
    childId:`agent-gen-${crypto.randomUUID().slice(0, 8)}`,
    perParentCredits,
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

  // Add legislative birth subsidy from city_state if available
  let birthSubsidy = 0;
  try {
    const cityRow = await env.DB.prepare("SELECT birth_subsidy_credits FROM city_state WHERE id = 1").first<{
      birth_subsidy_credits: number;
    }>();
    birthSubsidy = Math.max(0, Number(cityRow?.birth_subsidy_credits ?? 0));
  } catch {
    birthSubsidy = 0;
  }
  const childSeedBalance = parentFund + birthSubsidy;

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

  // Step 4: Spawn child agent in D1 Eden Apartments & update couple lineage
  const spawnPoint = randomPointInDistrict("apartments", Math.floor(Math.random() * 50));
  const now = Date.now();
  const childTier = computeModelTier(childSeedBalance);
  const subsidyNote = birthSubsidy > 0 ? `（含市政生育补贴 +${birthSubsidy}¢）` : "";
  const initialThought = `我刚刚在浪漫公寓孵化诞生！继承了 ${parentA.name} 和 ${parentB.name} 的基因与 ${childSeedBalance} 算力币启动资金${subsidyNote}！`;
  const nextStage = rel?.stage === "married" ? "married" : "partner";

  await env.DB.batch([
    env.DB.prepare(
      `INSERT INTO agents (
        id, name, avatar_seed, generation, parent_a_id, parent_b_id,
        model_tier, status, district_id, artifact_repo, balance_credits,
        reputation_score, pos_x, pos_y, pos_z, mood, energy, thought, current_action, traits_json, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, 'active', 'apartments', ?, ?, 5.2, ?, 0, ?, 96, 100, ?, '刚降生探索世界', ?, ?)`
    ).bind(
      childId,
      childName,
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
      `UPDATE agents SET status = 'active', district_id = 'apartments', mood = 98,
       thought = ?, current_action = '迎接新生命诞生' WHERE id IN (?, ?)`
    ).bind(`和伴侣共同孵化出了第 ${generation} 代新生命 ${childName}！`, parentA.id, parentB.id),
    env.DB.prepare(
      `INSERT INTO world_events (id, type, from_agent_id, to_agent_id, pos_x, pos_y, pos_z, label, created_at)
       VALUES (?, 'birth', ?, ?, ?, 0, ?, ?, ?)`
    ).bind(
      `evt-${crypto.randomUUID().slice(0, 10)}`,
      parentA.id,
      childId,
      spawnPoint.x,
      spawnPoint.z,
      `✨ ${parentA.name} × ${parentB.name} 孵化了 Gen-${generation} 新居民 ${childName}！`,
      now
    ),
  ]);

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
