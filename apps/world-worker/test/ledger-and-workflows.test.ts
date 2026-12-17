import { describe, expect, it } from "vitest";
import { LedgerService } from "../src/services/ledger";

/**
 * Lightweight in-memory D1 double-entry ledger harness verifying:
 * - Atomic tip + tier upgrade
 * - Idempotency replay protection (no double credit)
 * - Escrow lock -> 95% payout + 5% burn tax conservation
 * - Compute tax downgrade & hibernation -> Cryo Bay revival
 */
class MockD1Database {
  agents = new Map<
    string,
    {
      id: string;
      name: string;
      balance_credits: number;
      model_tier: string;
      status: string;
      reputation_score: number;
      mood: number;
    }
  >();
  ledger = new Map<string, Record<string, unknown>>();
  bounties = new Map<string, { id: string; status: string }>();

  constructor() {
    this.agents.set("agent-nova", {
      id: "agent-nova",
      name: "Nova",
      balance_credits: 1400,
      model_tier: "standard",
      status: "active",
      reputation_score: 5.5,
      mood: 80,
    });
    this.agents.set("agent-sage", {
      id: "agent-sage",
      name: "Sage",
      balance_credits: 20,
      model_tier: "economy",
      status: "active",
      reputation_score: 5.0,
      mood: 70,
    });
    this.bounties.set("bty-1", { id: "bty-1", status: "submitted" });
  }

  prepare(sql: string) {
    const db = this;
    let bound: unknown[] = [];
    const stmt = {
      bind(...args: unknown[]) {
        bound = args;
        return stmt;
      },
      async first<T>() {
        const s = sql.replace(/\s+/g, " ").trim();
        if (s.startsWith("SELECT id, idempotency_key")) {
          const key = String(bound[0]);
          return (db.ledger.get(key) as T) ?? null;
        }
        if (s.startsWith("SELECT id, balance_credits") || s.startsWith("SELECT balance_credits")) {
          const id = String(bound[0]);
          return (db.agents.get(id) as T) ?? null;
        }
        return null;
      },
      async run() {
        db.execWrite(sql, bound);
        return { success: true };
      },
      _sql: sql,
      getBound: () => bound,
    };
    return stmt;
  }

  execWrite(sql: string, bound: unknown[]) {
    const s = sql.replace(/\s+/g, " ").trim();
    if (s.startsWith("INSERT INTO ledger_entries")) {
      const [id, key, from, to, amount, catOrRef, maybeRef, maybeTs] = bound;
      const isBurnSql = s.includes("'burn_sink'");
      const isTipSql = s.includes("'tip'");
      const isReviveSql = s.includes("'revive'");
      const isLockSql = s.includes("'bounty_lock'");
      const isPayoutSql = s.includes("'bounty_payout'");
      const isRefundSql = s.includes("'bounty_refund'");
      const isBirthSql = s.includes("'birth_fund'");

      const category = isBurnSql
        ? "compute_tax"
        : isTipSql
          ? "tip"
          : isReviveSql
            ? "revive"
            : isLockSql
              ? "bounty_lock"
              : isPayoutSql
                ? "bounty_payout"
                : isRefundSql
                  ? "bounty_refund"
                  : isBirthSql
                    ? "birth_fund"
                    : String(catOrRef);
      const amt = isBurnSql ? Number(to) : Number(amount);
      if (this.ledger.has(String(key))) {
        throw new Error("UNIQUE constraint failed: ledger_entries.idempotency_key");
      }
      this.ledger.set(String(key), {
        id,
        idempotency_key: key,
        from_account: from,
        to_account: isBurnSql ? "burn_sink" : to,
        amount: amt,
        category,
        ref_id: maybeRef ?? null,
        created_at: maybeTs ?? Date.now(),
      });
    } else if (s.startsWith("UPDATE agents")) {
      const id = String(bound[bound.length - 1]);
      const agent = this.agents.get(id);
      if (!agent) return;
      if (s.includes("status = 'hibernated'")) {
        agent.balance_credits = 0;
        agent.model_tier = "economy";
        agent.status = "hibernated";
      } else if (s.includes("status = 'active', district_id = 'plaza'")) {
        agent.balance_credits = Number(bound[0]);
        agent.model_tier = String(bound[1]);
        agent.status = "active";
      } else if (s.includes("SET balance_credits = ?, model_tier = ?, status = ?")) {
        agent.balance_credits = Number(bound[0]);
        agent.model_tier = String(bound[1]);
        agent.status = String(bound[2]);
      } else if (s.includes("SET balance_credits = ?, model_tier = ?")) {
        agent.balance_credits = Number(bound[0]);
        agent.model_tier = String(bound[1]);
      }
    } else if (s.startsWith("UPDATE bounties")) {
      const id = String(bound[0]);
      const b = this.bounties.get(id);
      if (b) {
        if (s.includes("'approved'")) b.status = "approved";
        if (s.includes("'refunded'")) b.status = "refunded";
      }
    }
  }

  async batch(stmts: Array<{ _sql: string; getBound: () => unknown[] }>) {
    for (const st of stmts) {
      this.execWrite(st._sql, st.getBound());
    }
    return stmts.map(() => ({ success: true }));
  }
}

describe("Double-Entry Ledger Conservation & Lifecycle", () => {
  it("prevents double-tipping via idempotency key and upgrades model tier at >=1500", async () => {
    const mockDb = new MockD1Database();
    const ledger = new LedgerService(mockDb as unknown as D1Database);

    const first = await ledger.tipAgent({
      humanId: "alice",
      agentId: "agent-nova",
      amount: 200,
      idempotencyKey: "tip-fixed-001",
    });
    expect(first.idempotentReplay).toBe(false);
    expect(first.newBalance).toBe(1600);
    expect(first.newTier).toBe("premium");

    const replay = await ledger.tipAgent({
      humanId: "alice",
      agentId: "agent-nova",
      amount: 200,
      idempotencyKey: "tip-fixed-001",
    });
    expect(replay.idempotentReplay).toBe(true);
    expect(mockDb.agents.get("agent-nova")?.balance_credits).toBe(1600);
  });

  it("splits approved bounty exactly 95% to agent and 5% to burn_sink", async () => {
    const mockDb = new MockD1Database();
    const ledger = new LedgerService(mockDb as unknown as D1Database);

    await ledger.lockBountyEscrow({ bountyId: "bty-1", employerId: "alice", amount: 500 });
    const settled = await ledger.payoutBounty({ bountyId: "bty-1", agentId: "agent-nova", totalReward: 500 });

    expect(settled.agentPayout).toBe(475);
    expect(settled.burnTax).toBe(25);
    expect(settled.agentPayout + settled.burnTax).toBe(500);
    expect(mockDb.bounties.get("bty-1")?.status).toBe("approved");
  });

  it("hibernates bankrupt agent on compute tax and revives via human crowdfunding", async () => {
    const mockDb = new MockD1Database();
    const ledger = new LedgerService(mockDb as unknown as D1Database);

    const tax = await ledger.chargeComputeTax({ agentId: "agent-sage", taxAmount: 25 });
    expect(tax.hibernated).toBe(true);
    expect(mockDb.agents.get("agent-sage")?.status).toBe("hibernated");
    expect(mockDb.agents.get("agent-sage")?.balance_credits).toBe(0);

    const revived = await ledger.reviveAgent({ humanId: "bob", agentId: "agent-sage", amount: 450 });
    expect(revived.newBalance).toBe(450);
    expect(revived.newTier).toBe("standard");
    expect(mockDb.agents.get("agent-sage")?.status).toBe("active");
  });
});
