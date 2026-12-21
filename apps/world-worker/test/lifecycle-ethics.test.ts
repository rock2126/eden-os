import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import {
  ADULT_AGE_TICKS,
  TICKS_PER_YEAR,
  adultResident,
  assessCommunityDemographics,
  buildAgentDailyPlan,
  computeAgeBodyScale,
  computeCityCarryingCapacity,
  computeDemographicModifiers,
  computeDesiredChildrenCap,
  computeLifeStage,
  computeOppositeSexCraving,
  getKinshipBlockReason,
  pickBalancedBabyGender,
  scoreRomanticAttraction,
  type LineageNode,
} from "@eden/shared";
import { GENESIS_AGENTS } from "../src/seed";
import type { Env } from "../src/env";
import { marryOrDivorce } from "../src/services/civilization-engine";
import { createHumanAvatar, interactAsHumanAvatar } from "../src/services/human-avatar-engine";
import { LedgerService, rowToAgentProfile } from "../src/services/ledger";
import { executeBreedingPipeline } from "../src/workflows/breeding-workflow";

vi.mock("cloudflare:workers", () => ({
  WorkflowEntrypoint: class {},
}));
vi.mock("../src/services/world-engine", () => ({ appendEvent: vi.fn() }));

describe("Kinship Ethics (Lineal Blood & Full/Half Siblings Only)", () => {
  const familyTree: LineageNode[] = [
    { id: "nova", parentAId: null, parentBId: null },
    { id: "lyra", parentAId: null, parentBId: null },
    { id: "aria", parentAId: null, parentBId: null },
    { id: "kael", parentAId: null, parentBId: null },
    // Gen-2: Nova x Lyra -> childB1, childB2 (full siblings)
    { id: "childB1", parentAId: "nova", parentBId: "lyra" },
    { id: "childB2", parentAId: "lyra", parentBId: "nova" },
    // Gen-2 extramarital half-sibling: Nova x Aria -> halfSiblingB3
    { id: "halfSiblingB3", parentAId: "nova", parentBId: "aria" },
    // Gen-2 unrelated family: Kael x Aria -> kaelAriaChild
    { id: "kaelAriaChild", parentAId: "kael", parentBId: "aria" },
    // Gen-3: childB1 x kael -> grandChildC
    { id: "grandChildC", parentAId: "childB1", parentBId: "kael" },
    // Gen-4: grandChildC x aria -> greatGrandChildD
    { id: "greatGrandChildD", parentAId: "grandChildC", parentBId: "aria" },
  ];

  it("blocks parent-child, grandparent-grandchild, and great-grandparent lineal pairings", () => {
    // Exact reported bug: Nova + A -> B, then Nova + B -> C MUST be blocked
    expect(getKinshipBlockReason("nova", "childB1", familyTree)).toBe("lineal");
    expect(getKinshipBlockReason("childB1", "nova", familyTree)).toBe("lineal");
    // Multi-generational lineal ancestors/descendants
    expect(getKinshipBlockReason("nova", "grandChildC", familyTree)).toBe("lineal");
    expect(getKinshipBlockReason("nova", "greatGrandChildD", familyTree)).toBe("lineal");
    expect(getKinshipBlockReason("lyra", "grandChildC", familyTree)).toBe("lineal");
  });

  it("blocks full siblings and half siblings sharing one biological parent", () => {
    expect(getKinshipBlockReason("childB1", "childB2", familyTree)).toBe("sibling");
    expect(getKinshipBlockReason("childB1", "halfSiblingB3", familyTree)).toBe("sibling");
    expect(getKinshipBlockReason("halfSiblingB3", "kaelAriaChild", familyTree)).toBe("sibling");
  });

  it("allows unrelated pairs and non-sibling collateral descendants to preserve small-community viability", () => {
    expect(getKinshipBlockReason("nova", "aria", familyTree)).toBeNull();
    expect(getKinshipBlockReason("childB1", "kaelAriaChild", familyTree)).toBeNull();
    // grandChildC (Nova->childB1->grandChildC) and halfSiblingB3 (Nova->halfSiblingB3) are aunt/nephew (collateral, not lineal or sibling)
    expect(getKinshipBlockReason("grandChildC", "halfSiblingB3", familyTree)).toBeNull();
  });
});

describe("Sims-Style Age Stages, Wealth-Driven Opposite-Sex Craving & Fertility", () => {
  it("maps age years to 5 life stages, youth growth body scale, and human avatar immortality", () => {
    expect(computeLifeStage(0)).toBe("youth");
    expect(computeLifeStage(17)).toBe("youth");
    expect(computeLifeStage(18)).toBe("young_adult");
    expect(computeLifeStage(34)).toBe("young_adult");
    expect(computeLifeStage(35)).toBe("prime");
    expect(computeLifeStage(54)).toBe("prime");
    expect(computeLifeStage(55)).toBe("elder");
    expect(computeLifeStage(72)).toBe("elder");
    expect(computeLifeStage(78)).toBe("twilight");
    expect(computeLifeStage(99, true)).toBe("prime");

    expect(computeAgeBodyScale(0)).toBeCloseTo(0.78, 2);
    expect(computeAgeBodyScale(9)).toBeCloseTo(0.89, 2);
    expect(computeAgeBodyScale(18)).toBe(1);
  });

  it("scales opposite-sex romantic craving and desired children strongly with wealth", () => {
    const baseTraits = { romanceDrive: 0.7 };
    const youth = { ageYears: 14, balanceCredits: 2500, traits: baseTraits };
    const poorAdult = { ageYears: 26, balanceCredits: 220, traits: baseTraits };
    const middleAdult = { ageYears: 26, balanceCredits: 900, traits: baseTraits };
    const richAdult = { ageYears: 38, balanceCredits: 2200, traits: baseTraits };
    const tycoonAdult = { ageYears: 40, balanceCredits: 3600, traits: baseTraits };
    const elder = { ageYears: 62, balanceCredits: 3600, traits: baseTraits };

    expect(computeOppositeSexCraving(youth, true)).toBe(0);
    expect(computeOppositeSexCraving(poorAdult, true)).toBeLessThan(computeOppositeSexCraving(middleAdult, true));
    expect(computeOppositeSexCraving(middleAdult, true)).toBeLessThan(computeOppositeSexCraving(richAdult, true));
    expect(computeOppositeSexCraving(richAdult, true)).toBeLessThan(computeOppositeSexCraving(tycoonAdult, true));
    expect(computeOppositeSexCraving(elder, true)).toBeLessThan(0.08);

    expect(computeDesiredChildrenCap(200)).toBe(0);
    expect(computeDesiredChildrenCap(450)).toBe(1);
    expect(computeDesiredChildrenCap(800)).toBe(2);
    expect(computeDesiredChildrenCap(1600)).toBe(3);
    expect(computeDesiredChildrenCap(2500)).toBe(4);
    expect(computeDesiredChildrenCap(4000)).toBe(6);
    expect(computeDesiredChildrenCap(800, 1)).toBe(3);
    expect(computeDesiredChildrenCap(200, 2)).toBe(0);
  });

  it("enforces opposite-sex attraction and lets wealthy elites pursue extramarital affairs far more boldly than poor citizens", () => {
    const richMarriedMan = {
      id: "orion",
      gender: "male" as const,
      ageYears: 38,
      balanceCredits: 3200,
      mood: 90,
      traits: { romanceDrive: 0.8, riskTolerance: 0.85 },
    };
    const poorMarriedMan = {
      ...richMarriedMan,
      id: "poor",
      balanceCredits: 480,
    };
    const youngWoman = {
      id: "vera",
      gender: "female" as const,
      ageYears: 22,
      balanceCredits: 900,
      mood: 88,
      traits: { romanceDrive: 0.8, riskTolerance: 0.5 },
    };
    const sameSexMan = { ...youngWoman, id: "kael", gender: "male" as const };
    const underageGirl = { ...youngWoman, id: "kid", ageYears: 12 };

    // Same-sex, underage, and kinship-blocked candidates score 0 romantic weight
    expect(
      scoreRomanticAttraction({
        actor: richMarriedMan,
        candidate: sameSexMan,
        existingAffinity: 80,
        isMarriedSpouse: false,
        actorMarriedToOther: false,
        candidateMarriedToOther: false,
        kinshipBlocked: false,
      })
    ).toBe(0);
    expect(
      scoreRomanticAttraction({
        actor: richMarriedMan,
        candidate: underageGirl,
        existingAffinity: 80,
        isMarriedSpouse: false,
        actorMarriedToOther: false,
        candidateMarriedToOther: false,
        kinshipBlocked: false,
      })
    ).toBe(0);
    expect(
      scoreRomanticAttraction({
        actor: richMarriedMan,
        candidate: youngWoman,
        existingAffinity: 80,
        isMarriedSpouse: false,
        actorMarriedToOther: false,
        candidateMarriedToOther: false,
        kinshipBlocked: true,
      })
    ).toBe(0);

    // Rich married tycoon has much stronger extramarital temptation weight than low-balance married citizen
    const richAffairScore = scoreRomanticAttraction({
      actor: richMarriedMan,
      candidate: youngWoman,
      existingAffinity: 60,
      isMarriedSpouse: false,
      actorMarriedToOther: true,
      candidateMarriedToOther: false,
      kinshipBlocked: false,
    });
    const poorAffairScore = scoreRomanticAttraction({
      actor: poorMarriedMan,
      candidate: youngWoman,
      existingAffinity: 60,
      isMarriedSpouse: false,
      actorMarriedToOther: true,
      candidateMarriedToOther: false,
      kinshipBlocked: false,
    });
    expect(richAffairScore).toBeGreaterThan(poorAffairScore * 3);
  });

  it("adapts 24h daily plans to youth, wealthy prime adults, and seniors, and balances baby gender & city capacity", () => {
    const base = { id: "a", name: "Test", balanceCredits: 2400, energy: 90, traits: GENESIS_AGENTS[0].traits };
    const youthPlan = buildAgentDailyPlan({ ...base, ageYears: 10 }, "engineer", 20);
    const primePlan = buildAgentDailyPlan({ ...base, ageYears: 38 }, "engineer", 20);
    const elderPlan = buildAgentDailyPlan({ ...base, ageYears: 66 }, "engineer", 20);

    expect(youthPlan.find((s) => s.id === "visit")?.title).not.toContain("约会");
    expect(primePlan.find((s) => s.id === "visit")?.title).toContain("异性");
    expect(elderPlan.find((s) => s.id === "errand")?.title).toContain("议会");

    expect(computeCityCarryingCapacity(2, 1)).toBe(22);
    // Skewed male-heavy city biases newborn toward female
    const mostlyMen = Array.from({ length: 8 }, () => ({ gender: "male" as const }));
    expect(pickBalancedBabyGender(mostlyMen, 0.55)).toBe("female");
  });
});

const sqlite = (process as unknown as { getBuiltinModule?: (m: string) => typeof import("node:sqlite") }).getBuiltinModule?.(
  "node:sqlite"
);
const migrationsDir = new URL("../migrations/", import.meta.url);
const migrationScripts = readdirSync(migrationsDir)
  .filter((f) => f.endsWith(".sql"))
  .sort()
  .map((f) => readFileSync(new URL(f, migrationsDir), "utf8"));

describe.skipIf(!sqlite)("End-to-End D1 Breeding Ethics, Extramarital Drama & Ascension Inheritance", () => {
  function createWorldDb(onFinish: (cb: () => void) => void) {
    const db = new sqlite!.DatabaseSync(":memory:");
    onFinish(() => db.close());
    db.exec("PRAGMA foreign_keys=ON");
    for (const sql of migrationScripts) db.exec(sql);

    const d1 = {
      prepare(query: string) {
        const stmt = db.prepare(query);
        return {
          args: [] as unknown[],
          bind(...values: unknown[]) {
            this.args = values;
            return this;
          },
          async first() {
            return stmt.get(...(this.args as [string])) ?? null;
          },
          async all() {
            return { results: stmt.all(...(this.args as [string])) };
          },
          async run() {
            return { meta: stmt.run(...(this.args as [string])) };
          },
        };
      },
      async batch(stmts: Array<{ run: () => Promise<unknown> }>) {
        db.exec("BEGIN");
        try {
          const out = [];
          for (const s of stmts) out.push(await s.run());
          db.exec("COMMIT");
          return out;
        } catch (err) {
          db.exec("ROLLBACK");
          throw err;
        }
      },
    };

    const env = { DB: d1 } as unknown as Env;
    const now = Date.now();
    for (const spec of GENESIS_AGENTS) {
      db.prepare(
        `INSERT INTO agents (
          id, name, gender, age_ticks, max_age_ticks, last_birth_tick,
          avatar_seed, generation, model_tier, status, district_id, artifact_repo,
          balance_credits, traits_json, created_at
        ) VALUES (?, ?, ?, ?, ?, -100, ?, 1, 'premium', 'active', ?, ?, ?, ?, ?)`
      ).run(
        spec.id,
        spec.name,
        spec.gender,
        spec.initialAgeYears * TICKS_PER_YEAR,
        spec.maxAgeYears * TICKS_PER_YEAR,
        spec.avatarSeed,
        spec.districtId,
        `soul-${spec.id}`,
        spec.balanceCredits,
        JSON.stringify(spec.traits),
        now
      );
    }

    return { db, env, ledger: new LedgerService(d1 as unknown as D1Database) };
  }

  it("spawns 0-yr newborn, blocks underage & parent-child/sibling incest, allows extramarital child + lawsuit, and settles ascension inheritance", async (t) => {
    const { db, env, ledger } = createWorldDb((cb) => t.onTestFinished(cb));

    // 1. Nova (male, 28) marries Lyra (female, 23) and breeds Gen-2 child B
    await marryOrDivorce(env, { agentAId: "agent-nova", agentBId: "agent-lyra", action: "marry" });
    const birthB = await executeBreedingPipeline(env, {
      workflowId: "wf-gen2-b",
      agentAId: "agent-nova",
      agentBId: "agent-lyra",
      forceBreeding: true,
      currentTick: 10,
    });
    expect(birthB.child.generation).toBe(2);
    expect(birthB.child.ageYears).toBe(0);
    expect(birthB.child.lifeStage).toBe("youth");

    // 2. Underage newborn B (0 yrs) CANNOT breed or marry during 0~17 adulthood cooldown
    await expect(
      executeBreedingPipeline(env, {
        workflowId: "wf-underage",
        agentAId: birthB.child.id,
        agentBId: birthB.child.gender === "female" ? "agent-kael" : "agent-aria",
        forceBreeding: true,
      })
    ).rejects.toThrow("未成年保护");

    // 3. Even after child B grows up to 22 yrs (110 ticks) and is opposite sex to Nova, Nova x B is STRICTLY BLOCKED as lineal incest!
    db.prepare("UPDATE agents SET age_ticks = ?, gender = 'female', balance_credits = 1200 WHERE id = ?").run(
      22 * TICKS_PER_YEAR,
      birthB.child.id
    );
    await expect(
      executeBreedingPipeline(env, {
        workflowId: "wf-incest-nova-b",
        agentAId: "agent-nova",
        agentBId: birthB.child.id,
        forceBreeding: true,
      })
    ).rejects.toThrow("直系血亲");
    await expect(
      marryOrDivorce(env, { agentAId: "agent-nova", agentBId: birthB.child.id, action: "marry" })
    ).rejects.toThrow("直系血亲");

    // 4. Same-sex breeding (Nova male x Kael male) is blocked
    await expect(
      executeBreedingPipeline(env, {
        workflowId: "wf-samesex",
        agentAId: "agent-nova",
        agentBId: "agent-kael",
        forceBreeding: true,
      })
    ).rejects.toThrow("异性");

    // 5. Extramarital affair child IS allowed: married Nova (male) has an affair baby B2 with Aria (female)!
    //    This also automatically triggers heartbreak_alimony lawsuit from betrayed wife Lyra!
    const affairBirth = await executeBreedingPipeline(env, {
      workflowId: "wf-affair-nova-aria",
      agentAId: "agent-nova",
      agentBId: "agent-aria",
      forceBreeding: true,
      currentTick: 30,
    });
    expect(affairBirth.child.generation).toBe(2);
    const suits = db.prepare("SELECT * FROM lawsuits WHERE category = 'heartbreak_alimony'").all() as Array<
      Record<string, unknown>
    >;
    expect(suits.length).toBe(1);
    expect(suits[0].plaintiff_id).toBe("agent-lyra");
    expect(suits[0].defendant_id).toBe("agent-nova");

    // 6. Half-siblings B (Nova x Lyra, female) and affairChild (Nova x Aria, set male & adult) CANNOT breed or marry!
    db.prepare("UPDATE agents SET age_ticks = ?, gender = 'male', balance_credits = 1200 WHERE id = ?").run(
      20 * TICKS_PER_YEAR,
      affairBirth.child.id
    );
    await expect(
      executeBreedingPipeline(env, {
        workflowId: "wf-half-siblings",
        agentAId: birthB.child.id,
        agentBId: affairBirth.child.id,
        forceBreeding: true,
      })
    ).rejects.toThrow("兄妹");

    // 7. Elder sterility: when Kael reaches 58 yrs (>= 55), breeding is blocked
    db.prepare("UPDATE agents SET age_ticks = ? WHERE id = 'agent-kael'").run(58 * TICKS_PER_YEAR);
    await expect(
      executeBreedingPipeline(env, {
        workflowId: "wf-elder-sterile",
        agentAId: "agent-kael",
        agentBId: birthB.child.id,
        forceBreeding: true,
      })
    ).rejects.toThrow("育龄限制");

    // 8. Human Digital Avatar is created as immortal prime adult and blocks underage date
    const avatar = await createHumanAvatar(env, {
      name: "永生旅人",
      gender: "male",
      profession: "architect",
      bio: "永生测试",
      primaryColor: "#06b6d4",
      secondaryColor: "#f472b6",
      districtId: "plaza",
    });
    expect(avatar.maxAgeTicks).toBeGreaterThan(900_000);
    db.prepare("UPDATE agents SET age_ticks = 20 WHERE id = ?").run(birthB.child.id); // 4 yrs old
    await expect(
      interactAsHumanAvatar(env, { avatarId: avatar.id, targetAgentId: birthB.child.id, kind: "date" })
    ).rejects.toThrow("未成年保护");

    // 9. Digital Ascension & Estate Inheritance: Nova reaches end of life and leaves estate equally to both marital child B & extramarital child B2!
    db.prepare("INSERT INTO properties (id, district_id, name, price_credits, rent_credits, owner_agent_id, pos_x, pos_z) VALUES ('prop-1', 'plaza', 'Nova大厦', 1500, 20, 'agent-nova', 0, 0)").run();
    const novaBefore = rowToAgentProfile(db.prepare("SELECT * FROM agents WHERE id = 'agent-nova'").get() as Record<string, unknown>);
    const b1Before = rowToAgentProfile(db.prepare("SELECT * FROM agents WHERE id = ?").get(birthB.child.id) as Record<string, unknown>);
    const b2Before = rowToAgentProfile(db.prepare("SELECT * FROM agents WHERE id = ?").get(affairBirth.child.id) as Record<string, unknown>);

    const estate = await ledger.settleAscensionInheritance("agent-nova");
    expect(estate.ascended).toBe(true);
    expect(estate.heirIds.sort()).toEqual([birthB.child.id, affairBirth.child.id].sort());

    const novaAfter = rowToAgentProfile(db.prepare("SELECT * FROM agents WHERE id = 'agent-nova'").get() as Record<string, unknown>);
    const b1After = rowToAgentProfile(db.prepare("SELECT * FROM agents WHERE id = ?").get(birthB.child.id) as Record<string, unknown>);
    const b2After = rowToAgentProfile(db.prepare("SELECT * FROM agents WHERE id = ?").get(affairBirth.child.id) as Record<string, unknown>);

    expect(novaAfter.status).toBe("ascended");
    expect(novaAfter.balanceCredits).toBe(0);
    // Exact credit conservation across heirs!
    expect((b1After.balanceCredits - b1Before.balanceCredits) + (b2After.balanceCredits - b2Before.balanceCredits)).toBe(
      novaBefore.balanceCredits
    );
    const propOwner = (db.prepare("SELECT owner_agent_id FROM properties WHERE id = 'prop-1'").get() as { owner_agent_id: string }).owner_agent_id;
    expect([birthB.child.id, affairBirth.child.id]).toContain(propOwner);

    // 10. Ascended ancestors cannot be revived, tipped, or receive credit transfers,
    //     and surviving spouse marriage is automatically released to 'widowed'
    const novaLyraStage = (
      db.prepare("SELECT stage FROM relationships WHERE agent_a_id = 'agent-lyra' AND agent_b_id = 'agent-nova'").get() as {
        stage: string;
      }
    ).stage;
    expect(novaLyraStage).toBe("widowed");
    await expect(ledger.reviveAgent({ humanId: "obs", agentId: "agent-nova", amount: 300 })).rejects.toThrow("飞升");
    await expect(ledger.tipAgent({ humanId: "obs", agentId: "agent-nova", amount: 100 })).rejects.toThrow("先贤祠");

    // 11. Youth (< 18 yrs) are exempt from AI inference compute tax, preserving their startup fund
    const youthBeforeTax = rowToAgentProfile(
      db.prepare("SELECT * FROM agents WHERE id = ?").get(birthB.child.id) as Record<string, unknown>
    );
    const youthTaxRes = await ledger.chargeComputeTax({
      agentId: birthB.child.id,
      taxAmount: 25,
      reason: "tick_reasoning:test",
    });
    expect(youthTaxRes.entryId).toBe("youth-exempt");
    expect(youthTaxRes.newBalance).toBe(youthBeforeTax.balanceCredits);

    // 12. Heirless elder ascension recycles estate into city_state.memorial_fund_credits instead of burning it
    db.prepare(
      `INSERT OR IGNORE INTO city_state (id, mayor_agent_id, bounty_tax_rate, ubi_payout_credits, birth_subsidy_credits, memorial_fund_credits, active_weather, active_macro_title, macro_expires_at, updated_at)
       VALUES (1, 'agent-orion', 0.05, 40, 120, 0, 'clear', '测试', 0, 1000)`
    ).run();
    const fluxBefore = rowToAgentProfile(
      db.prepare("SELECT * FROM agents WHERE id = 'agent-flux'").get() as Record<string, unknown>
    );
    const fluxEstate = await ledger.settleAscensionInheritance("agent-flux");
    expect(fluxEstate.ascended).toBe(true);
    expect(fluxEstate.heirIds).toHaveLength(0);
    const memorialAfter = (
      db.prepare("SELECT memorial_fund_credits AS n FROM city_state WHERE id = 1").get() as { n: number }
    ).n;
    expect(memorialAfter).toBe(fluxBefore.balanceCredits);
    const drawn = await ledger.drawMemorialFund(100);
    expect(drawn).toBe(100);

    // 13. Born Gen-2 resident becomes adult immediately at age 18 via lifecycle ticks (not blocked by 18 real world days)
    db.prepare("UPDATE agents SET age_ticks = ? WHERE id = ?").run(ADULT_AGE_TICKS, birthB.child.id);
    const grownGen2 = rowToAgentProfile(
      db.prepare("SELECT * FROM agents WHERE id = ?").get(birthB.child.id) as Record<string, unknown>
    );
    expect(adultResident(grownGen2, Date.now())).toBe(true);

    // 14. Demographic assessment detects sibling/kinship bottleneck as crisis and escalates thermostat
    const siblingsOnly = [
      { id: "s1", gender: "male" as const, ageYears: 22, status: "active", parentAId: "p1", parentBId: "p2" },
      { id: "s2", gender: "female" as const, ageYears: 21, status: "active", parentAId: "p1", parentBId: "p2" },
      { id: "s3", gender: "male" as const, ageYears: 20, status: "active", parentAId: "p1", parentBId: "p2" },
      { id: "s4", gender: "female" as const, ageYears: 19, status: "active", parentAId: "p1", parentBId: "p2" },
      { id: "e1", gender: "male" as const, ageYears: 65, status: "active", parentAId: null, parentBId: null },
      { id: "e2", gender: "female" as const, ageYears: 64, status: "active", parentAId: null, parentBId: null },
      { id: "e3", gender: "male" as const, ageYears: 62, status: "active", parentAId: null, parentBId: null },
      { id: "e4", gender: "female" as const, ageYears: 61, status: "active", parentAId: null, parentBId: null },
    ];
    const demo = assessCommunityDemographics(siblingsOnly, 20);
    expect(demo.eligibleOppositeSexPairs).toBe(0);
    expect(demo.state).toBe("crisis");
    expect(demo.needsImmigration).toBe(true);
    const mods = computeDemographicModifiers(demo);
    expect(mods.cravingMultiplier).toBeGreaterThan(1.5);
    expect(mods.desiredChildrenBonus).toBeGreaterThan(0);
  });
});
