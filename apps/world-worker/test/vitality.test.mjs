import { describe, it, expect, vi } from "vitest";
import { GENESIS_AGENTS } from "../src/seed";
import { ensureCivilizationVitality, getWorldSnapshot } from "../src/services/world-engine";
import { fixture, sqlite } from "./life-fixture.mjs";

vi.mock("cloudflare:workers", () => ({ WorkflowEntrypoint: class {} }));

describe.skipIf(!sqlite)("civilization vitality & mayor succession", () => {
  it("recovers an extinct AI city with gender-balanced young pioneers, elects an active mayor, and settles lawsuit backlog", async (t) => {
    const { env, db, insert } = fixture(t);
    for (const founder of GENESIS_AGENTS) insert(founder.id, 5);

    // Simulate live production extinction: all existing AI residents ascended or hibernated past lifespan,
    // sitting Mayor Orion is hibernated, and 6 open lawsuits are backlogged.
    db.exec("UPDATE agents SET status = 'ascended', balance_credits = 0 WHERE id NOT IN ('agent-orion')");
    db.exec("UPDATE agents SET status = 'hibernated', balance_credits = 0, age_ticks = 450, max_age_ticks = 420 WHERE id = 'agent-orion'");
    db.exec(
      `INSERT OR REPLACE INTO city_state (id, mayor_agent_id, bounty_tax_rate, ubi_payout_credits, birth_subsidy_credits, active_weather, active_macro_title, macro_expires_at, updated_at)
       VALUES (1, 'agent-orion', 0.05, 65, 110, 'clear', '测试城市', 0, 1000)`
    );
    for (let i = 1; i <= 6; i++) {
      db.exec(
        `INSERT INTO lawsuits (id, plaintiff_id, defendant_id, category, claim_summary, claim_credits, status, created_at)
         VALUES ('suit-backlog-${i}', 'a', 'agent-orion', 'rent_dispute', '积案 ${i}', 60, 'open', ${1000 + i})`
      );
    }

    const res = await ensureCivilizationVitality(env, {
      targetActiveAi: 10,
      maxAddPerTick: 10,
      settleBacklog: true,
    });

    expect(res.immigrated).toBe(10);
    expect(res.mayorSuccessionName).toBeTruthy();
    expect(res.settledLawsuits).toBe(4);

    const snap = await getWorldSnapshot(env);
    const activeAi = snap.agents.filter(
      (a) => !a.traits.isHumanAvatar && a.status !== "hibernated" && a.status !== "ascended"
    );
    expect(activeAi.length).toBe(10);
    const males = activeAi.filter((a) => a.gender === "male").length;
    const females = activeAi.filter((a) => a.gender === "female").length;
    expect(males).toBe(5);
    expect(females).toBe(5);

    const mayor = snap.agents.find((a) => a.id === snap.cityState?.mayorAgentId);
    expect(mayor).toBeDefined();
    expect(mayor?.status).toBe("active");

    const openLawsuits = (snap.lawsuits ?? []).filter((s) => s.status === "open");
    expect(openLawsuits.length).toBeLessThanOrEqual(2);
  });
});
