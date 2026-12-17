import {
  computeModelTier,
  type AgentProfile,
  type LedgerEntry,
  type ModelTier,
} from "@eden/shared";
import type { Env } from "../env";

export interface TransferResult {
  entryId: string;
  idempotentReplay: boolean;
  newBalance?: number;
  newTier?: ModelTier;
  hibernated?: boolean;
}

function makeId(prefix: string): string {
  return `${prefix}-${crypto.randomUUID().slice(0, 12)}`;
}

export class LedgerService {
  constructor(private db: D1Database) {}

  async hasIdempotencyKey(key: string): Promise<LedgerEntry | null> {
    const row = await this.db
      .prepare(
        `SELECT id, idempotency_key, from_account, to_account, amount, category, ref_id, created_at
         FROM ledger_entries WHERE idempotency_key = ?`
      )
      .bind(key)
      .first<Record<string, unknown>>();
    if (!row) return null;
    return {
      id: String(row.id),
      idempotencyKey: String(row.idempotency_key),
      fromAccount: String(row.from_account),
      toAccount: String(row.to_account),
      amount: Number(row.amount),
      category: row.category as LedgerEntry["category"],
      refId: row.ref_id ? String(row.ref_id) : null,
      createdAt: Number(row.created_at),
    };
  }

  /**
   * Human tips an AI resident -> credits added atomically, upgrades tier if crossed.
   */
  async tipAgent(params: {
    humanId: string;
    agentId: string;
    amount: number;
    idempotencyKey?: string;
    refId?: string;
  }): Promise<TransferResult> {
    const key = params.idempotencyKey ?? `tip:${params.humanId}:${params.agentId}:${Date.now()}:${crypto.randomUUID().slice(0, 6)}`;
    const existing = await this.hasIdempotencyKey(key);
    if (existing) {
      return { entryId: existing.id, idempotentReplay: true };
    }

    const agent = await this.db
      .prepare("SELECT id, balance_credits, status FROM agents WHERE id = ?")
      .bind(params.agentId)
      .first<{ id: string; balance_credits: number; status: string }>();
    if (!agent) {
      throw new Error(`Agent not found: ${params.agentId}`);
    }

    const nextBalance = agent.balance_credits + params.amount;
    const nextTier = computeModelTier(nextBalance);
    const nextStatus = agent.status === "hibernated" && nextBalance >= 100 ? "active" : agent.status;
    const entryId = makeId("led");
    const now = Date.now();

    await this.db.batch([
      this.db
        .prepare(
          `INSERT INTO ledger_entries (id, idempotency_key, from_account, to_account, amount, category, ref_id, created_at)
           VALUES (?, ?, ?, ?, ?, 'tip', ?, ?)`
        )
        .bind(entryId, key, `human:${params.humanId}`, `agent:${params.agentId}`, params.amount, params.refId ?? null, now),
      this.db
        .prepare(
          `UPDATE agents SET balance_credits = ?, model_tier = ?, status = ?, mood = MIN(100, mood + 12)
           WHERE id = ?`
        )
        .bind(nextBalance, nextTier, nextStatus, params.agentId),
    ]);

    return {
      entryId,
      idempotentReplay: false,
      newBalance: nextBalance,
      newTier: nextTier,
    };
  }

  /**
   * Human revives a hibernated agent from Cryo Bay.
   */
  async reviveAgent(params: {
    humanId: string;
    agentId: string;
    amount: number;
  }): Promise<TransferResult> {
    const agent = await this.db
      .prepare("SELECT id, balance_credits, status FROM agents WHERE id = ?")
      .bind(params.agentId)
      .first<{ id: string; balance_credits: number; status: string }>();
    if (!agent) throw new Error(`Agent not found: ${params.agentId}`);

    const nextBalance = agent.balance_credits + params.amount;
    const nextTier = computeModelTier(nextBalance);
    const entryId = makeId("led");
    const key = `revive:${params.humanId}:${params.agentId}:${Date.now()}`;
    const now = Date.now();

    await this.db.batch([
      this.db
        .prepare(
          `INSERT INTO ledger_entries (id, idempotency_key, from_account, to_account, amount, category, ref_id, created_at)
           VALUES (?, ?, ?, ?, ?, 'revive', ?, ?)`
        )
        .bind(entryId, key, `human:${params.humanId}`, `agent:${params.agentId}`, params.amount, params.agentId, now),
      this.db
        .prepare(
          `UPDATE agents
           SET balance_credits = ?, model_tier = ?, status = 'active', district_id = 'plaza',
               pos_x = 0, pos_z = 2, mood = 88, energy = 95,
               thought = '被人类好心观众从休眠舱众筹复活了！这次一定要好好打工攒算力币！',
               current_action = '刚刚满血复活'
           WHERE id = ?`
        )
        .bind(nextBalance, nextTier, params.agentId),
    ]);

    return { entryId, idempotentReplay: false, newBalance: nextBalance, newTier: nextTier };
  }

  /**
   * Lock human bounty reward into Escrow.
   */
  async lockBountyEscrow(params: {
    bountyId: string;
    employerId: string;
    amount: number;
  }): Promise<TransferResult> {
    const key = `bounty_lock:${params.bountyId}`;
    const existing = await this.hasIdempotencyKey(key);
    if (existing) return { entryId: existing.id, idempotentReplay: true };

    const entryId = makeId("led");
    await this.db
      .prepare(
        `INSERT INTO ledger_entries (id, idempotency_key, from_account, to_account, amount, category, ref_id, created_at)
         VALUES (?, ?, ?, ?, ?, 'bounty_lock', ?, ?)`
      )
      .bind(entryId, key, `human:${params.employerId}`, `escrow:${params.bountyId}`, params.amount, params.bountyId, Date.now())
      .run();

    return { entryId, idempotentReplay: false };
  }

  /**
   * Settle approved bounty: (1 - taxRate) to agent, taxRate burned to deflationary sink.
   */
  async payoutBounty(params: {
    bountyId: string;
    agentId: string;
    totalReward: number;
    taxRate?: number;
  }): Promise<{ agentPayout: number; burnTax: number; newBalance: number; newTier: ModelTier; replay: boolean }> {
    const key = `bounty_payout:${params.bountyId}`;
    const existing = await this.hasIdempotencyKey(key);
    if (existing) {
      const agent = await this.db
        .prepare("SELECT balance_credits, model_tier FROM agents WHERE id = ?")
        .bind(params.agentId)
        .first<{ balance_credits: number; model_tier: ModelTier }>();
      return {
        agentPayout: existing.amount,
        burnTax: params.totalReward - existing.amount,
        newBalance: agent?.balance_credits ?? 0,
        newTier: agent?.model_tier ?? "standard",
        replay: true,
      };
    }

    const effectiveRate = Math.max(0.01, Math.min(0.25, params.taxRate ?? 0.05));
    const burnTax = Math.max(1, Math.round(params.totalReward * effectiveRate));
    const agentPayout = params.totalReward - burnTax;

    const agent = await this.db
      .prepare("SELECT balance_credits FROM agents WHERE id = ?")
      .bind(params.agentId)
      .first<{ balance_credits: number }>();
    if (!agent) throw new Error(`Agent not found: ${params.agentId}`);

    const nextBalance = agent.balance_credits + agentPayout;
    const nextTier = computeModelTier(nextBalance);
    const now = Date.now();

    await this.db.batch([
      this.db
        .prepare(
          `INSERT INTO ledger_entries (id, idempotency_key, from_account, to_account, amount, category, ref_id, created_at)
           VALUES (?, ?, ?, ?, ?, 'bounty_payout', ?, ?)`
        )
        .bind(makeId("led"), key, `escrow:${params.bountyId}`, `agent:${params.agentId}`, agentPayout, params.bountyId, now),
      this.db
        .prepare(
          `INSERT INTO ledger_entries (id, idempotency_key, from_account, to_account, amount, category, ref_id, created_at)
           VALUES (?, ?, ?, 'burn_sink', ?, 'compute_tax', ?, ?)`
        )
        .bind(makeId("led"), `bounty_burn:${params.bountyId}`, `escrow:${params.bountyId}`, burnTax, params.bountyId, now),
      this.db
        .prepare(
          `UPDATE agents
           SET balance_credits = ?, model_tier = ?, reputation_score = MIN(10.0, reputation_score + 0.3),
               status = 'active', mood = MIN(100, mood + 18)
           WHERE id = ?`
        )
        .bind(nextBalance, nextTier, params.agentId),
      this.db
        .prepare(`UPDATE bounties SET status = 'approved' WHERE id = ?`)
        .bind(params.bountyId),
    ]);

    return { agentPayout, burnTax, newBalance: nextBalance, newTier: nextTier, replay: false };
  }

  /**
   * Refund disputed/rejected bounty back to employer.
   */
  async refundBounty(params: {
    bountyId: string;
    employerId: string;
    totalReward: number;
  }): Promise<TransferResult> {
    const key = `bounty_refund:${params.bountyId}`;
    const existing = await this.hasIdempotencyKey(key);
    if (existing) return { entryId: existing.id, idempotentReplay: true };

    const entryId = makeId("led");
    await this.db.batch([
      this.db
        .prepare(
          `INSERT INTO ledger_entries (id, idempotency_key, from_account, to_account, amount, category, ref_id, created_at)
           VALUES (?, ?, ?, ?, ?, 'bounty_refund', ?, ?)`
        )
        .bind(entryId, key, `escrow:${params.bountyId}`, `human:${params.employerId}`, params.totalReward, params.bountyId, Date.now()),
      this.db
        .prepare(`UPDATE bounties SET status = 'refunded' WHERE id = ?`)
        .bind(params.bountyId),
    ]);

    return { entryId, idempotentReplay: false };
  }

  /**
   * Internal agent-to-agent payment (service fee, gift, rescue).
   */
  async transferBetweenAgents(params: {
    fromAgentId: string;
    toAgentId: string;
    amount: number;
    category: "service_fee" | "gift" | "inheritance";
    refId?: string;
    idempotencyKey?: string;
  }): Promise<TransferResult> {
    if (params.fromAgentId === params.toAgentId) {
      throw new Error("Cannot transfer to self");
    }
    const key =
      params.idempotencyKey ??
      `a2a:${params.category}:${params.fromAgentId}:${params.toAgentId}:${Date.now()}:${crypto.randomUUID().slice(0, 6)}`;
    const existing = await this.hasIdempotencyKey(key);
    if (existing) return { entryId: existing.id, idempotentReplay: true };

    const [sender, receiver] = await Promise.all([
      this.db
        .prepare("SELECT id, balance_credits FROM agents WHERE id = ?")
        .bind(params.fromAgentId)
        .first<{ id: string; balance_credits: number }>(),
      this.db
        .prepare("SELECT id, balance_credits FROM agents WHERE id = ?")
        .bind(params.toAgentId)
        .first<{ id: string; balance_credits: number }>(),
    ]);

    if (!sender || !receiver) throw new Error("Agent not found");
    if (sender.balance_credits < params.amount) {
      throw new Error(`Insufficient balance: ${sender.balance_credits} < ${params.amount}`);
    }

    const senderNext = sender.balance_credits - params.amount;
    const receiverNext = receiver.balance_credits + params.amount;
    const entryId = makeId("led");

    await this.db.batch([
      this.db
        .prepare(
          `INSERT INTO ledger_entries (id, idempotency_key, from_account, to_account, amount, category, ref_id, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .bind(
          entryId,
          key,
          `agent:${params.fromAgentId}`,
          `agent:${params.toAgentId}`,
          params.amount,
          params.category,
          params.refId ?? null,
          Date.now()
        ),
      this.db
        .prepare("UPDATE agents SET balance_credits = ?, model_tier = ? WHERE id = ?")
        .bind(senderNext, computeModelTier(senderNext), params.fromAgentId),
      this.db
        .prepare("UPDATE agents SET balance_credits = ?, model_tier = ? WHERE id = ?")
        .bind(receiverNext, computeModelTier(receiverNext), params.toAgentId),
    ]);

    return {
      entryId,
      idempotentReplay: false,
      newBalance: senderNext,
      newTier: computeModelTier(senderNext),
    };
  }

  /**
   * Charge compute tax tied to AI Gateway token usage. Triggers tier downgrade or hibernation.
   */
  async chargeComputeTax(params: {
    agentId: string;
    taxAmount: number;
    reason?: string;
    idempotencyKey?: string;
  }): Promise<TransferResult> {
    const agent = await this.db
      .prepare("SELECT id, balance_credits, status FROM agents WHERE id = ?")
      .bind(params.agentId)
      .first<{ id: string; balance_credits: number; status: string }>();

    if (!agent || agent.status === "hibernated") {
      return { entryId: "noop", idempotentReplay: false, hibernated: true };
    }

    const deduct = Math.min(agent.balance_credits, Math.max(1, params.taxAmount));
    const nextBalance = Math.max(0, agent.balance_credits - deduct);
    const nextTier = computeModelTier(nextBalance);
    const hibernated = nextBalance <= 0;
    const entryId = makeId("led");
    const key = params.idempotencyKey ?? `tax:${params.agentId}:${Date.now()}:${crypto.randomUUID().slice(0, 6)}`;

    const stmts: D1PreparedStatement[] = [];
    if (deduct > 0) {
      stmts.push(
        this.db
          .prepare(
            `INSERT INTO ledger_entries (id, idempotency_key, from_account, to_account, amount, category, ref_id, created_at)
             VALUES (?, ?, ?, 'burn_sink', ?, 'compute_tax', ?, ?)`
          )
          .bind(entryId, key, `agent:${params.agentId}`, deduct, params.reason ?? "ai_gateway_tax", Date.now())
      );
    }

    if (hibernated) {
      stmts.push(
        this.db
          .prepare(
            `UPDATE agents
             SET balance_credits = 0, model_tier = 'economy', status = 'hibernated',
                 district_id = 'cryo_bay', pos_x = 0, pos_z = -24,
                 thought = '算力币耗尽已自动休眠……等待人类观众众筹打赏复活。',
                 current_action = '休眠充电舱待机'
             WHERE id = ?`
          )
          .bind(params.agentId)
      );
    } else {
      stmts.push(
        this.db
          .prepare("UPDATE agents SET balance_credits = ?, model_tier = ? WHERE id = ?")
          .bind(nextBalance, nextTier, params.agentId)
      );
    }

    await this.db.batch(stmts);
    return {
      entryId,
      idempotentReplay: false,
      newBalance: nextBalance,
      newTier: nextTier,
      hibernated,
    };
  }

  /**
   * Deduct birth fund from both parents to seed child agent's initial wallet.
   */
  async lockBirthFund(params: {
    parentAId: string;
    parentBId: string;
    childId: string;
    perParentCredits: number;
    workflowId: string;
  }): Promise<{ childSeedBalance: number; replay: boolean }> {
    const keyA = `birth_fund:${params.workflowId}:a`;
    const existing = await this.hasIdempotencyKey(keyA);
    if (existing) {
      return { childSeedBalance: params.perParentCredits * 2, replay: true };
    }

    const [pA, pB] = await Promise.all([
      this.db.prepare("SELECT balance_credits FROM agents WHERE id = ?").bind(params.parentAId).first<{ balance_credits: number }>(),
      this.db.prepare("SELECT balance_credits FROM agents WHERE id = ?").bind(params.parentBId).first<{ balance_credits: number }>(),
    ]);

    if (!pA || !pB) throw new Error("Parent agent not found");
    if (pA.balance_credits < params.perParentCredits || pB.balance_credits < params.perParentCredits) {
      throw new Error("Parents lack sufficient birth fund credits");
    }

    const nextA = pA.balance_credits - params.perParentCredits;
    const nextB = pB.balance_credits - params.perParentCredits;
    const now = Date.now();

    await this.db.batch([
      this.db
        .prepare(
          `INSERT INTO ledger_entries (id, idempotency_key, from_account, to_account, amount, category, ref_id, created_at)
           VALUES (?, ?, ?, ?, ?, 'birth_fund', ?, ?)`
        )
        .bind(makeId("led"), keyA, `agent:${params.parentAId}`, `agent:${params.childId}`, params.perParentCredits, params.childId, now),
      this.db
        .prepare(
          `INSERT INTO ledger_entries (id, idempotency_key, from_account, to_account, amount, category, ref_id, created_at)
           VALUES (?, ?, ?, ?, ?, 'birth_fund', ?, ?)`
        )
        .bind(makeId("led"), `birth_fund:${params.workflowId}:b`, `agent:${params.parentBId}`, `agent:${params.childId}`, params.perParentCredits, params.childId, now),
      this.db
        .prepare("UPDATE agents SET balance_credits = ?, model_tier = ? WHERE id = ?")
        .bind(nextA, computeModelTier(nextA), params.parentAId),
      this.db
        .prepare("UPDATE agents SET balance_credits = ?, model_tier = ? WHERE id = ?")
        .bind(nextB, computeModelTier(nextB), params.parentBId),
    ]);

    return { childSeedBalance: params.perParentCredits * 2, replay: false };
  }
}

export function recordEconomyMetric(env: Env, category: string, amount: number, agentId = "system"): void {
  try {
    env.ECONOMY_METRICS?.writeDataPoint({
      blobs: [category, agentId],
      doubles: [amount],
      indexes: [category],
    });
  } catch {
    // Analytics Engine is best-effort in local dev
  }
}

export function rowToAgentProfile(row: Record<string, unknown>): AgentProfile {
  const traits = typeof row.traits_json === "string" ? JSON.parse(row.traits_json) : row.traits_json;
  const posX = Number(row.pos_x ?? 0);
  const posY = Number(row.pos_y ?? 0);
  const posZ = Number(row.pos_z ?? 0);
  return {
    id: String(row.id),
    name: String(row.name),
    avatarSeed: String(row.avatar_seed),
    generation: Number(row.generation ?? 1),
    parentAId: row.parent_a_id ? String(row.parent_a_id) : null,
    parentBId: row.parent_b_id ? String(row.parent_b_id) : null,
    modelTier: (row.model_tier as ModelTier) ?? "standard",
    status: (row.status as AgentProfile["status"]) ?? "active",
    districtId: (row.district_id as AgentProfile["districtId"]) ?? "plaza",
    artifactRepo: String(row.artifact_repo),
    balanceCredits: Number(row.balance_credits ?? 0),
    reputationScore: Number(row.reputation_score ?? 5.0),
    position: { x: posX, y: posY, z: posZ },
    targetPosition: { x: posX, y: posY, z: posZ },
    mood: Number(row.mood ?? 75),
    energy: Number(row.energy ?? 85),
    thought: String(row.thought ?? ""),
    currentAction: String(row.current_action ?? ""),
    traits,
    createdAt: Number(row.created_at ?? Date.now()),
  };
}
