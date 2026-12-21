import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import {
  AGE_ADVANCE_EVERY_TICKS,
  AGE_MIN_WALL_MS,
  TICKS_PER_YEAR,
  getKinshipBlockReason,
} from "@eden/shared";
import type { Env } from "../src/env";
import { rowToAgentProfile } from "../src/services/ledger";
import { ensureWorldSeeded, runWorldTick } from "../src/services/world-engine";

vi.mock("cloudflare:workers", () => ({
  WorkflowEntrypoint: class {},
}));

const sqlite = (process as unknown as { getBuiltinModule?: (m: string) => typeof import("node:sqlite") }).getBuiltinModule?.(
  "node:sqlite"
);
const migrationsDir = new URL("../migrations/", import.meta.url);
const migrationScripts = readdirSync(migrationsDir)
  .filter((f) => f.endsWith(".sql"))
  .sort()
  .map((f) => readFileSync(new URL(f, migrationsDir), "utf8"));

function createSimulationDb(onFinish: (cb: () => void) => void) {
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
        run() {
          return { meta: stmt.run(...(this.args as [string])) };
        },
      };
    },
    async batch(stmts: Array<{ run: () => unknown }>) {
      db.exec("BEGIN");
      try {
        const out = stmts.map((s) => s.run());
        db.exec("COMMIT");
        return out;
      } catch (err) {
        db.exec("ROLLBACK");
        throw err;
      }
    },
  };

  return { db, env: { DB: d1 } as unknown as Env };
}

describe.skipIf(!sqlite)("Long-Horizon Population Sustainability & Anti-Collapse Simulation", () => {
  it("throttles aging under rapid multi-tab tick bursts so citizens never turbo-age", async (t) => {
    const { db, env } = createSimulationDb((cb) => t.onTestFinished(cb));
    await ensureWorldSeeded(env);

    let fakeNow = 1_750_000_000_000;
    const clock = vi.spyOn(Date, "now").mockImplementation(() => fakeNow);
    t.onTestFinished(() => clock.mockRestore());

    const beforeAge = (db.prepare("SELECT age_ticks FROM agents WHERE id = 'agent-nova'").get() as { age_ticks: number }).age_ticks;

    // Simulate 30 rapid multi-tab ticks within 30 seconds (1s apart)
    for (let i = 0; i < AGE_ADVANCE_EVERY_TICKS * 3; i++) {
      fakeNow += 1_000;
      await runWorldTick(env);
    }

    const afterBurstAge = (db.prepare("SELECT age_ticks FROM agents WHERE id = 'agent-nova'").get() as { age_ticks: number }).age_ticks;
    // Wall-clock guard allows at most 1 age_tick inside 30s (< AGE_MIN_WALL_MS)
    expect(afterBurstAge - beforeAge).toBeLessThanOrEqual(1);

    // Once real time advances past AGE_MIN_WALL_MS, aging resumes smoothly
    fakeNow += AGE_MIN_WALL_MS + 10_000;
    for (let i = 0; i < AGE_ADVANCE_EVERY_TICKS; i++) {
      fakeNow += 18_000;
      await runWorldTick(env);
    }
    const afterNormalAge = (db.prepare("SELECT age_ticks FROM agents WHERE id = 'agent-nova'").get() as { age_ticks: number }).age_ticks;
    expect(afterNormalAge).toBeGreaterThan(afterBurstAge);
  });

  it("sustains multi-generation population across full lifespans without extinction or incest", async (t) => {
    const { db, env } = createSimulationDb((cb) => t.onTestFinished(cb));
    await ensureWorldSeeded(env);

    // Seed deterministic pseudo-randomness so this simulation is reproducible in CI
    let rngState = 0x5eed1234;
    const randSpy = vi.spyOn(Math, "random").mockImplementation(() => {
      rngState = (rngState + 0x6d2b79f5) >>> 0;
      let x = Math.imul(rngState ^ (rngState >>> 15), 1 | rngState);
      x ^= x + Math.imul(x ^ (x >>> 7), 61 | x);
      return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
    });
    t.onTestFinished(() => randSpy.mockRestore());

    let fakeNow = 1_750_100_000_000;
    const clock = vi.spyOn(Date, "now").mockImplementation(() => fakeNow);
    t.onTestFinished(() => clock.mockRestore());

    // Simulate 360 ticks (~36 age_ticks = ~7.2 sim-years of normal pacing, plus an accelerated aging phase
    // to force generational turnover across multiple lifespans)
    let minActiveAi = Infinity;
    let totalMarriages = 0;

    for (let step = 0; step < 260; step++) {
      fakeNow += 18_000;
      await runWorldTick(env);

      // Every 40 ticks, fast-forward biological clock by +6 sim-years (30 age_ticks) to stress-test
      // full generational aging, ascension, estate recycling, and multi-gen replacement!
      if (step > 0 && step % 40 === 0) {
        db.exec(
          `UPDATE agents SET age_ticks = age_ticks + ${6 * TICKS_PER_YEAR}
           WHERE status NOT IN ('hibernated', 'ascended')
             AND traits_json NOT LIKE '%"isHumanAvatar":true%'`
        );
      }

      const activeCnt = (
        db.prepare(
          `SELECT COUNT(*) AS cnt FROM agents
           WHERE status NOT IN ('hibernated', 'ascended')
             AND traits_json NOT LIKE '%"isHumanAvatar":true%'`
        ).get() as { cnt: number }
      ).cnt;
      if (step >= 15) {
        minActiveAi = Math.min(minActiveAi, activeCnt);
      }
    }

    const allRows = db.prepare("SELECT * FROM agents").all() as Array<Record<string, unknown>>;
    const allAgents = allRows.map(rowToAgentProfile);
    const activeAi = allAgents.filter(
      (a) => !a.traits.isHumanAvatar && a.status !== "hibernated" && a.status !== "ascended"
    );
    const ascended = allAgents.filter((a) => a.status === "ascended");
    const gen2Plus = allAgents.filter((a) => a.generation >= 2);
    const marriedOrWidowed = db.prepare("SELECT COUNT(*) AS cnt FROM relationships WHERE stage IN ('married', 'widowed')").get() as {
      cnt: number;
    };
    totalMarriages = marriedOrWidowed.cnt;

    // 1. Population never collapsed into extinction across generational turnover
    expect(minActiveAi).toBeGreaterThanOrEqual(6);
    expect(activeAi.length).toBeGreaterThanOrEqual(8);

    // 2. Real generational turnover occurred: elders ascended AND new Gen-2+ descendants were born naturally!
    expect(ascended.length).toBeGreaterThanOrEqual(1);
    expect(gen2Plus.length).toBeGreaterThanOrEqual(3);
    expect(totalMarriages).toBeGreaterThanOrEqual(1);

    // 3. Zero kinship ethics violations among all born children
    const lineage = allAgents.map((a) => ({ id: a.id, parentAId: a.parentAId, parentBId: a.parentBId }));
    for (const child of gen2Plus) {
      expect(child.parentAId).toBeTruthy();
      expect(child.parentBId).toBeTruthy();
      expect(getKinshipBlockReason(child.parentAId!, child.parentBId!, lineage)).toBeNull();
    }

    // 4. No surviving spouse remains stuck in 'married' to an ascended ancestor
    const zombieMarriages = (
      db
        .prepare(
          `SELECT COUNT(*) AS cnt FROM relationships r
           JOIN agents a ON a.id = r.agent_a_id
           JOIN agents b ON b.id = r.agent_b_id
           WHERE r.stage = 'married' AND (a.status = 'ascended' OR b.status = 'ascended')`
        )
        .get() as { cnt: number }
    ).cnt;
    expect(zombieMarriages).toBe(0);
  }, 30_000);
});
