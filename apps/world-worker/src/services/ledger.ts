import {
  ADULT_AGE_TICKS,
  DEFAULT_ADULT_AGE_TICKS,
  DEFAULT_MAX_AGE_TICKS,
  HUMAN_IMMORTAL_MAX_AGE_TICKS,
  computeLifeStage,
  computeModelTier,
  findLivingLinealHeirs,
  residentSeed,
  ticksToAgeYears,
  MODEL_MIN_BALANCE,
  EXPLORING,
  getProfessionMeta,
  careerServicePrice,
  type AgentCareerRecord,
  type AgentGender,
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
    if (agent.status === "ascended") {
      throw new Error(`该先辈已荣归伊甸先贤祠，无法接收算力打赏`);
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
    if (agent.status === "ascended") {
      throw new Error("已数字飞升的先祖无法从休眠舱复活");
    }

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
      .prepare("SELECT balance_credits, status FROM agents WHERE id = ?")
      .bind(params.agentId)
      .first<{ balance_credits: number; status?: string }>();
    if (!agent) throw new Error(`Agent not found: ${params.agentId}`);
    if (agent.status === "ascended") {
      throw new Error("该执行居民已荣归先贤祠，请使用退单退回托管悬赏金");
    }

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
        .prepare("SELECT id, balance_credits, status FROM agents WHERE id = ?")
        .bind(params.fromAgentId)
        .first<{ id: string; balance_credits: number; status?: string }>(),
      this.db
        .prepare("SELECT id, balance_credits, status FROM agents WHERE id = ?")
        .bind(params.toAgentId)
        .first<{ id: string; balance_credits: number; status?: string }>(),
    ]);

    if (!sender || !receiver) throw new Error("Agent not found");
    if (sender.status === "ascended" || receiver.status === "ascended") {
      throw new Error("已数字飞升的先祖无法参与算力转账");
    }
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
   * The offer is rechecked in the same D1 transaction as the two balances.
   * A withdrawn offer, stale location, insufficient funds or replay produces
   * no new entry, so none of the guarded work/XP updates can fire either.
   */
  async bookCareerService(buyer:AgentProfile, provider:AgentProfile, career:AgentCareerRecord, tick:number) {
    if (!career.chosenAt || !career.service || career.profession===EXPLORING ||
        provider.id!==career.agentId || buyer.id===provider.id ||
        (buyer.traits.isHumanAvatar&&!buyer.traits.autoPilot)) return null;
    const entry=makeId("led"), now=Date.now();
    const fee=careerServicePrice(career.level);
    const profession=getProfessionMeta(career.profession).zhName;
    const booked="EXISTS (SELECT 1 FROM ledger_entries WHERE id=?)";
    const [payment]=await this.db.batch([
      this.db.prepare(`INSERT INTO ledger_entries
        (id,idempotency_key,from_account,to_account,amount,category,ref_id,created_at)
        SELECT ?,?,?,?,?,'service_fee',?,? FROM agent_careers c
        JOIN agents p ON p.id=c.agent_id JOIN agents b ON b.id=?
        WHERE p.id=? AND p.id != b.id AND p.status NOT IN ('working','hibernated','ascended')
          AND b.status NOT IN ('working','hibernated','ascended') AND p.energy>=35 AND b.balance_credits>=?
          AND c.chosen_at=? AND c.service=? AND c.level=? AND c.profession=?
          AND p.pos_x=? AND p.pos_z=?
        ON CONFLICT(idempotency_key) DO NOTHING`)
        .bind(entry,`career:${tick}:${buyer.id}`,`agent:${buyer.id}`,`agent:${provider.id}`,fee,
          `career:${career.profession}`,now,buyer.id,provider.id,fee+40,career.chosenAt,
          career.service,career.level,career.profession,provider.position.x,provider.position.z),
      this.db.prepare(`UPDATE agents SET balance_credits=balance_credits-?,energy=MAX(0,energy-3),
        mood=MIN(100,mood+5),district_id=?,pos_x=?,pos_z=?,thought=?,current_action=?
        WHERE id=? AND ${booked}`)
        .bind(fee,provider.districtId,provider.position.x,provider.position.z,
          `我请${provider.name}帮忙，付了${fee}¢。${career.service}`,`与${provider.name}会面 · ${profession}`,buyer.id,entry),
      this.db.prepare(`UPDATE agents SET balance_credits=balance_credits+?,energy=MAX(0,energy-5),
        thought=?,current_action=? WHERE id=? AND ${booked}`)
        .bind(fee,`为${buyer.name}完成委托，收到${fee}¢。`,`${profession} · ${career.service}`,provider.id,entry),
      this.db.prepare(`UPDATE agents SET model_tier=CASE WHEN balance_credits>=? THEN 'premium'
        WHEN balance_credits>=? THEN 'standard' ELSE 'economy' END
        WHERE id IN (?,?) AND ${booked}`)
        .bind(MODEL_MIN_BALANCE.premium,MODEL_MIN_BALANCE.standard,buyer.id,provider.id,entry),
      this.db.prepare(`UPDATE agent_careers SET xp=xp+25,level=MIN(10,CAST((xp+25)/100 AS INTEGER)+1),updated_at=?
        WHERE agent_id=? AND ${booked}`).bind(now,provider.id,entry)
    ]);
    return payment.meta.changes ? {entryId:entry,fee,profession} : null;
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
      .prepare("SELECT id, balance_credits, status, age_ticks FROM agents WHERE id = ?")
      .bind(params.agentId)
      .first<{ id: string; balance_credits: number; status: string; age_ticks?: number }>();

    if (!agent || agent.status === "hibernated" || agent.status === "ascended") {
      return { entryId: "noop", idempotentReplay: false, hibernated: true };
    }

    // Youth (< 18 yrs) are fully exempt from AI inference compute tax so their growth fund stays intact
    const isPurchase =
      params.reason?.startsWith("farm_seed:") ||
      params.reason?.startsWith("craft_material:") ||
      params.reason?.startsWith("build_room:");
    const isYouth = agent.age_ticks != null && Number(agent.age_ticks) < ADULT_AGE_TICKS;
    if (isYouth && !isPurchase) {
      return {
        entryId: "youth-exempt",
        idempotentReplay: false,
        newBalance: agent.balance_credits,
        newTier: computeModelTier(agent.balance_credits),
        hibernated: false,
      };
    }

    const effectiveTax = params.taxAmount;
    const deduct = Math.min(agent.balance_credits, Math.max(1, effectiveTax));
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
    parentACredits?: number;
    parentBCredits?: number;
    workflowId: string;
  }): Promise<{ childId:string;childSeedBalance: number; replay: boolean }> {
    const {parentAId,parentBId,perParentCredits,childId,workflowId}=params;
    const contribA = params.parentACredits ?? perParentCredits;
    const contribB = params.parentBCredits ?? perParentCredits;
    if(parentAId===parentBId || !Number.isSafeInteger(contribA) || contribA<=0 || !Number.isSafeInteger(contribB) || contribB<=0)
      throw new Error("Invalid birth fund");
    const keyA = `birth_fund:${workflowId}:a`, keyB=`birth_fund:${workflowId}:b`;
    const previous=async()=>{
      const a=await this.hasIdempotencyKey(keyA);
      if(!a)return null;
      const b=await this.hasIdempotencyKey(keyB);
      if(!a.refId || !b || a.refId!==b.refId || a.fromAccount!==`agent:${parentAId}` || b.fromAccount!==`agent:${parentBId}`)
        throw new Error("Birth workflow does not match registered parents");
      return {childId:a.refId,childSeedBalance:a.amount+b.amount,replay:true};
    };
    const prior=await previous();
    if(prior)return prior;
    const now=Date.now();
    // The reservation and both debits share a single D1 transaction. Comparing
    // the balances here also prevents racing births from spending the same funds.
    const reserve=this.db.prepare(`INSERT INTO citizen_registry (agent_id)
      SELECT ? WHERE (SELECT COUNT(*) FROM agents
        WHERE status NOT IN ('hibernated','ascended')
          AND ((id=? AND balance_credits>=?) OR (id=? AND balance_credits>=?)))=2`)
      .bind(childId,parentAId,contribA,parentBId,contribB);
    const contribution=(key:string,parent:string,amt:number)=>this.db.prepare(
      `INSERT INTO ledger_entries (id,idempotency_key,from_account,to_account,amount,category,ref_id,created_at)
       SELECT ?,?,?,?,?,'birth_fund',?,? WHERE changes()=1`
    ).bind(makeId("led"),key,`agent:${parent}`,`agent:${childId}`,amt,childId,now);
    const pay=this.db.prepare(`UPDATE agents SET
       balance_credits=balance_credits-(CASE WHEN id=? THEN ? ELSE ? END),
       model_tier=CASE
         WHEN balance_credits-(CASE WHEN id=? THEN ? ELSE ? END)>=? THEN 'premium'
         WHEN balance_credits-(CASE WHEN id=? THEN ? ELSE ? END)>=? THEN 'standard'
         ELSE 'economy'
       END
       WHERE id IN (?,?) AND changes()=1`)
      .bind(
        parentAId,contribA,contribB,
        parentAId,contribA,contribB,MODEL_MIN_BALANCE.premium,
        parentAId,contribA,contribB,MODEL_MIN_BALANCE.standard,
        parentAId,parentBId
      );
    try{
      const [result]=await this.db.batch([reserve,contribution(keyA,parentAId,contribA),contribution(keyB,parentBId,contribB),pay]);
      if(result.meta.changes===1)return {childId,childSeedBalance:contribA+contribB,replay:false};
      throw new Error("Parents lack sufficient birth fund credits");
    }catch(error){
      // A second invocation may have finished the same workflow while we waited.
      const replay=await previous();
      if(replay)return replay;
      throw error;
    }
  }

  /**
   * Peaceful Digital Ascension estate settlement:
   * Distributes an ascending elder's remaining balance, properties, farm plots, and companies
   * atomically to living lineal heirs (including extramarital children), or married spouse, or civic sink.
   */
  async settleAscensionInheritance(agentId: string): Promise<{
    ascended: boolean;
    estateCredits: number;
    heirIds: string[];
    heirNames: string[];
  }> {
    const [allRowsRes, marriedRelsRes] = await Promise.all([
      this.db
        .prepare("SELECT id, name, parent_a_id, parent_b_id, status, balance_credits, traits_json FROM agents")
        .all<Record<string, unknown>>(),
      this.db
        .prepare("SELECT agent_a_id, agent_b_id FROM relationships WHERE stage = 'married'")
        .all<{ agent_a_id: string; agent_b_id: string }>(),
    ]);

    const allRows = allRowsRes.results ?? [];
    const targetRow = allRows.find((r) => String(r.id) === agentId);
    if (!targetRow || String(targetRow.status) === "ascended") {
      return { ascended: false, estateCredits: 0, heirIds: [], heirNames: [] };
    }

    const parsedTraits =
      typeof targetRow.traits_json === "string" ? JSON.parse(targetRow.traits_json) : targetRow.traits_json;
    if (parsedTraits?.isHumanAvatar) {
      return { ascended: false, estateCredits: 0, heirIds: [], heirNames: [] };
    }

    const lineageList = allRows.map((r) => ({
      id: String(r.id),
      name: String(r.name),
      parentAId: r.parent_a_id ? String(r.parent_a_id) : null,
      parentBId: r.parent_b_id ? String(r.parent_b_id) : null,
      status: String(r.status),
      balanceCredits: Number(r.balance_credits ?? 0),
    }));

    let heirIds = findLivingLinealHeirs(agentId, lineageList);

    // Fallback to living married spouse if no living lineal descendants exist
    if (heirIds.length === 0) {
      for (const rel of marriedRelsRes.results ?? []) {
        const spouseId =
          rel.agent_a_id === agentId ? rel.agent_b_id : rel.agent_b_id === agentId ? rel.agent_a_id : null;
        if (spouseId) {
          const spouse = lineageList.find((a) => a.id === spouseId && a.status !== "ascended");
          if (spouse) {
            heirIds = [spouse.id];
            break;
          }
        }
      }
    }

    const estateCredits = Math.max(0, Number(targetRow.balance_credits ?? 0));
    const now = Date.now();
    const stmts: D1PreparedStatement[] = [];

    if (estateCredits > 0) {
      if (heirIds.length > 0) {
        const baseShare = Math.floor(estateCredits / heirIds.length);
        const remainder = estateCredits - baseShare * heirIds.length;

        heirIds.forEach((heirId, idx) => {
          const share = baseShare + (idx === 0 ? remainder : 0);
          if (share <= 0) return;
          const heirInfo = lineageList.find((a) => a.id === heirId);
          const nextBal = (heirInfo?.balanceCredits ?? 0) + share;
          const nextTier = computeModelTier(nextBal);
          const wakeStatus = heirInfo?.status === "hibernated" && nextBal >= 100 ? "active" : heirInfo?.status ?? "active";

          stmts.push(
            this.db
              .prepare(
                `INSERT INTO ledger_entries (id, idempotency_key, from_account, to_account, amount, category, ref_id, created_at)
                 VALUES (?, ?, ?, ?, ?, 'inheritance', ?, ?)
                 ON CONFLICT(idempotency_key) DO NOTHING`
              )
              .bind(
                makeId("led"),
                `inheritance:${agentId}:${heirId}`,
                `agent:${agentId}`,
                `agent:${heirId}`,
                share,
                `estate:${agentId}`,
                now
              ),
            this.db
              .prepare(
                `UPDATE agents SET balance_credits = ?, model_tier = ?, status = ?,
                 thought = ? WHERE id = ?`
              )
              .bind(
                nextBal,
                nextTier,
                wakeStatus,
                `继承了先辈 ${String(targetRow.name)} 留下的 ${share}¢ 家族遗产，定将家业发扬光大！`,
                heirId
              )
          );
        });
      } else {
        // Recycle heirless estates into the civic memorial endowment fund instead of burning money out of the economy
        stmts.push(
          this.db
            .prepare(
              `INSERT INTO ledger_entries (id, idempotency_key, from_account, to_account, amount, category, ref_id, created_at)
               VALUES (?, ?, ?, 'civic_memorial_fund', ?, 'inheritance', 'civic_memorial_endowment', ?)
               ON CONFLICT(idempotency_key) DO NOTHING`
            )
            .bind(makeId("led"), `inheritance:${agentId}:civic`, `agent:${agentId}`, estateCredits, now),
          this.db
            .prepare(
              `UPDATE city_state SET memorial_fund_credits = memorial_fund_credits + ?, updated_at = ? WHERE id = 1`
            )
            .bind(estateCredits, now)
        );
      }
    }

    const primaryHeir = heirIds[0] ?? null;
    stmts.push(
      // Release any surviving spouse from active marriage so they are not locked out of future relationships
      this.db
        .prepare(
          `UPDATE relationships SET stage = 'widowed' WHERE stage = 'married' AND (agent_a_id = ? OR agent_b_id = ?)`
        )
        .bind(agentId, agentId),
      this.db
        .prepare("UPDATE properties SET owner_agent_id = ? WHERE owner_agent_id = ?")
        .bind(primaryHeir, agentId),
      this.db
        .prepare("UPDATE farm_plots SET owner_agent_id = ? WHERE owner_agent_id = ?")
        .bind(primaryHeir, agentId),
      ...(primaryHeir
        ? [
            this.db
              .prepare("UPDATE companies SET founder_agent_id = ? WHERE founder_agent_id = ?")
              .bind(primaryHeir, agentId),
          ]
        : []),
      this.db
        .prepare(
          `UPDATE agents
           SET status = 'ascended', balance_credits = 0,
               current_action = '荣归伊甸先贤祠',
               thought = '走过丰盛圆满的数字一生，家族血脉与基业已薪火相传，意识永存先贤祠。'
           WHERE id = ?`
        )
        .bind(agentId)
    );

    await this.db.batch(stmts);
    const heirNames = heirIds.map((hid) => lineageList.find((a) => a.id === hid)?.name ?? hid);
    return { ascended: true, estateCredits, heirIds, heirNames };
  }

  /**
   * Safely draws up to `requestedAmount` credits from the recycled civic memorial endowment fund
   * (used for newborn scholarships, coming-of-age youth grants, and revitalization).
   */
  async drawMemorialFund(requestedAmount: number): Promise<number> {
    if (requestedAmount <= 0) return 0;
    try {
      const row = await this.db
        .prepare("SELECT memorial_fund_credits FROM city_state WHERE id = 1")
        .first<{ memorial_fund_credits?: number }>();
      const available = Math.max(0, Number(row?.memorial_fund_credits ?? 0));
      const draw = Math.min(available, Math.floor(requestedAmount));
      if (draw <= 0) return 0;
      await this.db
        .prepare(
          "UPDATE city_state SET memorial_fund_credits = MAX(0, memorial_fund_credits - ?), updated_at = ? WHERE id = 1"
        )
        .bind(draw, Date.now())
        .run();
      return draw;
    } catch {
      return 0;
    }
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
  const id = String(row.id);
  const isHumanAvatar = Boolean(traits?.isHumanAvatar);
  const gender: AgentGender =
    row.gender === "male" || row.gender === "female"
      ? row.gender
      : residentSeed(id) % 2 === 0
        ? "male"
        : "female";
  const ageTicks = row.age_ticks != null ? Math.max(0, Number(row.age_ticks)) : DEFAULT_ADULT_AGE_TICKS;
  const ageYears = ticksToAgeYears(ageTicks);
  const maxAgeTicks =
    row.max_age_ticks != null
      ? Number(row.max_age_ticks)
      : isHumanAvatar
        ? HUMAN_IMMORTAL_MAX_AGE_TICKS
        : DEFAULT_MAX_AGE_TICKS;
  const lastBirthTick = row.last_birth_tick != null ? Number(row.last_birth_tick) : -100;
  const lifeStage = computeLifeStage(ageYears, isHumanAvatar);
  const posX = Number(row.pos_x ?? 0);
  const posY = Number(row.pos_y ?? 0);
  const posZ = Number(row.pos_z ?? 0);
  return {
    id,
    name: String(row.name),
    gender,
    ageTicks,
    ageYears,
    maxAgeTicks,
    lastBirthTick,
    lifeStage,
    avatarSeed: String(row.avatar_seed),
    ...(row.citizen_number != null ? { citizenNumber: Number(row.citizen_number) } : {}),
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
