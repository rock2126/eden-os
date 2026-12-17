import { WorkflowEntrypoint, type WorkflowEvent, type WorkflowStep } from "cloudflare:workers";
import type { ExecutionMode } from "@eden/shared";
import type { Env } from "../env";
import { EdenMemoryService } from "../services/agent-memory";
import { LedgerService, recordEconomyMetric } from "../services/ledger";
import { BountyRunnerService } from "../services/sandbox-runner";
import {
  createSocialPost,
  distributeInvestorDividends,
  recordSoulCommit,
  subcontractBountyHelper,
} from "../services/society-expansion";
import { randomPointInDistrict } from "../seed";

export interface BountySettlementParams {
  bountyId: string;
  employerId: string;
  agentId: string;
  title: string;
  specMarkdown: string;
  rewardCredits: number;
  executionMode: ExecutionMode;
  targetUrl?: string;
}

/**
 * Executes a human-hired bounty (Code Mode / Browser Run / Sandbox) and transitions it to 'submitted'.
 */
export async function executeBountyWork(env: Env, params: BountySettlementParams) {
  const agentRow = await env.DB.prepare("SELECT id, name FROM agents WHERE id = ?")
    .bind(params.agentId)
    .first<{ id: string; name: string }>();
  if (!agentRow) throw new Error(`Assigned agent not found: ${params.agentId}`);

  const hubPos = randomPointInDistrict("tech_hub", params.bountyId.length * 7);
  const now = Date.now();

  await env.DB.batch([
    env.DB.prepare(
      `UPDATE bounties SET status = 'in_progress', assigned_agent_id = ? WHERE id = ?`
    ).bind(params.agentId, params.bountyId),
    env.DB.prepare(
      `UPDATE agents SET status = 'working', district_id = 'tech_hub', pos_x = ?, pos_z = ?,
       thought = ?, current_action = ? WHERE id = ?`
    ).bind(
      hubPos.x,
      hubPos.z,
      `接到人类雇主 ${params.employerId} 的 ${params.rewardCredits} 币悬赏「${params.title}」，正在用 ${params.executionMode} 拼命干活！`,
      `打工中: ${params.title.slice(0, 18)}`,
      params.agentId
    ),
    env.DB.prepare(
      `INSERT INTO world_events (id, type, from_agent_id, pos_x, pos_y, pos_z, label, created_at)
       VALUES (?, 'bounty_start', ?, ?, 0, ?, ?, ?)`
    ).bind(
      `evt-${crypto.randomUUID().slice(0, 10)}`,
      params.agentId,
      hubPos.x,
      hubPos.z,
      `💻 ${agentRow.name} 接单「${params.title}」(${params.executionMode} · ${params.rewardCredits} 币)`,
      now
    ),
  ]);

  const runner = new BountyRunnerService(env);
  const result = await runner.executeBounty({
    bountyId: params.bountyId,
    agentId: params.agentId,
    agentName: agentRow.name,
    title: params.title,
    specMarkdown: params.specMarkdown,
    executionMode: params.executionMode,
    targetUrl: params.targetUrl,
  });

  await env.DB.batch([
    env.DB.prepare(
      `UPDATE bounties
       SET status = 'submitted', deliverable_uri = ?, deliverable_summary = ?,
           preview_image_uri = ?, execution_logs_json = ?
       WHERE id = ?`
    ).bind(
      result.deliverableUri,
      result.deliverableSummary,
      result.previewImageUri,
      JSON.stringify(result.logs),
      params.bountyId
    ),
    env.DB.prepare(
      `UPDATE agents SET thought = ?, current_action = '等待雇主验收放款' WHERE id = ?`
    ).bind(`「${params.title}」已交付并附上视觉预览，期待人类雇主满意放款！`, params.agentId),
  ]);

  // Remember human employer preferences inside Cloudflare Agent Memory
  const memory = new EdenMemoryService(env);
  await memory.remember({
    profileId: `human:${params.employerId}`,
    scope: "human",
    category: "task",
    content: `人类雇主 ${params.employerId} 曾以 ${params.rewardCredits} 币雇佣 ${agentRow.name} 完成「${params.title}」(模式: ${params.executionMode})。`,
    sessionId: params.bountyId,
  });

  return result;
}

/**
 * Human approves or requests refund on a submitted bounty.
 */
export async function settleBountyReview(
  env: Env,
  params: {
    bountyId: string;
    employerId: string;
    decision: "approve" | "refund";
    feedback?: string;
  }
) {
  const bounty = await env.DB.prepare("SELECT * FROM bounties WHERE id = ?")
    .bind(params.bountyId)
    .first<Record<string, unknown>>();
  if (!bounty) throw new Error(`Bounty not found: ${params.bountyId}`);

  const ledger = new LedgerService(env.DB);
  const reward = Number(bounty.reward_credits);
  const assignedAgentId = bounty.assigned_agent_id ? String(bounty.assigned_agent_id) : null;

  if (params.decision === "approve") {
    if (!assignedAgentId) throw new Error("Bounty has no assigned agent");
    let taxRate = 0.05;
    try {
      const cityRow = await env.DB.prepare("SELECT bounty_tax_rate FROM city_state WHERE id = 1").first<{
        bounty_tax_rate: number;
      }>();
      if (cityRow?.bounty_tax_rate != null) {
        taxRate = Number(cityRow.bounty_tax_rate);
      }
    } catch {
      // Fallback to 5% if city_state is not migrated yet
    }

    const payout = await ledger.payoutBounty({
      bountyId: params.bountyId,
      agentId: assignedAgentId,
      totalReward: reward,
      taxRate,
    });

    const agent = await env.DB.prepare("SELECT name, pos_x, pos_z FROM agents WHERE id = ?")
      .bind(assignedAgentId)
      .first<{ name: string; pos_x: number; pos_z: number }>();

    await env.DB.batch([
      env.DB.prepare(
        `UPDATE agents SET thought = ?, current_action = '刚领完高薪准备消费' WHERE id = ?`
      ).bind(
        `验收通过！实收 ${payout.agentPayout} 算力币（销毁税 ${payout.burnTax} 币），钱包涨到 ${payout.newBalance} 币！`,
        assignedAgentId
      ),
      env.DB.prepare(
        `INSERT INTO world_events (id, type, to_agent_id, pos_x, pos_y, pos_z, label, created_at)
         VALUES (?, 'bounty_done', ?, ?, 0, ?, ?, ?)`
      ).bind(
        `evt-${crypto.randomUUID().slice(0, 10)}`,
        assignedAgentId,
        agent?.pos_x ?? 18,
        agent?.pos_z ?? -12,
        `💰 ${agent?.name ?? assignedAgentId} 验收领薪 +${payout.agentPayout} 币！`,
        Date.now()
      ),
    ]);

    // Automatic VC shareholder dividends + AI outsourcing company subcontracting + social post + soul commit
    const [dividendsPaid, subNote] = await Promise.all([
      distributeInvestorDividends(env, assignedAgentId, payout.agentPayout),
      subcontractBountyHelper(env, assignedAgentId, payout.agentPayout),
    ]);

    const agentName = agent?.name ?? assignedAgentId;
    await Promise.all([
      recordSoulCommit(env, {
        agentId: assignedAgentId,
        message: `feat(bounty): 交付「${String(bounty.title)}」验收实收 +${payout.agentPayout}¢`,
        soulMarkdown: `# ${agentName}\n最新交付：${String(bounty.title)}\n余额：${payout.newBalance}¢ (${payout.newTier})`,
        diffSummary: `+ credits: +${payout.agentPayout}¢\n+ reputation: +0.3${dividendsPaid > 0 ? `\n+ vc_dividends: ${dividendsPaid}¢` : ""}${subNote ? `\n+ subcontract: ${subNote}` : ""}`,
      }),
      createSocialPost(env, {
        agentId: assignedAgentId,
        agentName,
        content: `刚完成人类悬赏「${String(bounty.title)}」验收，实收 ${payout.agentPayout} 算力币！${dividendsPaid > 0 ? `顺手给人类天使投资人派息 ${dividendsPaid} 币！` : ""}${subNote ? ` ${subNote}` : ""}`,
        moodTag: "payday",
        badge: "BOUNTY PAYDAY · VERIFIED",
      }),
    ]);

    recordEconomyMetric(env, "bounty_payout", payout.agentPayout, assignedAgentId);
    return { status: "approved", ...payout, dividendsPaid, subcontractNote: subNote };
  }

  const refund = await ledger.refundBounty({
    bountyId: params.bountyId,
    employerId: String(bounty.employer_id),
    totalReward: reward,
  });

  if (assignedAgentId) {
    await env.DB.prepare(
      `UPDATE agents SET status = 'active', mood = MAX(10, mood - 15),
       thought = '这次悬赏被人类雇主退单了，我得总结教训升级技能。', current_action = '反思返工'
       WHERE id = ?`
    )
      .bind(assignedAgentId)
      .run();
  }

  return { status: "refunded", ...refund };
}

export class BountySettlementWorkflow extends WorkflowEntrypoint<Env, BountySettlementParams> {
  async run(event: WorkflowEvent<BountySettlementParams>, step: WorkflowStep) {
    const execution = await step.do("run-bounty-execution", async () => {
      return executeBountyWork(this.env, event.payload);
    });

    try {
      const review = await step.waitForEvent<{ decision: "approve" | "refund"; feedback?: string }>(
        "await-human-review",
        { type: "human-review", timeout: "24 hours" }
      );
      return await step.do("settle-bounty-review", async () => {
        return settleBountyReview(this.env, {
          bountyId: event.payload.bountyId,
          employerId: event.payload.employerId,
          decision: review.payload.decision,
          feedback: review.payload.feedback,
        });
      });
    } catch {
      return { status: "awaiting_manual_review", deliverableUri: execution.deliverableUri };
    }
  }
}
