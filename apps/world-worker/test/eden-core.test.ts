import { describe, expect, it } from "vitest";
import { computeGini, computeModelTier, type AgentProfile } from "@eden/shared";
import { assertSafeCodeModeSource } from "../src/services/codemode";
import { buildPreviewSvg } from "../src/services/browser-run";
import { recombineGenome } from "../src/services/genome";
import { GENESIS_AGENTS } from "../src/seed";

describe("EdenOS Economics & Tiered Model Routing", () => {
  it("maps agent credit balances to premium / standard / economy tiers", () => {
    expect(computeModelTier(2500)).toBe("premium");
    expect(computeModelTier(1500)).toBe("premium");
    expect(computeModelTier(1499)).toBe("standard");
    expect(computeModelTier(400)).toBe("standard");
    expect(computeModelTier(399)).toBe("economy");
    expect(computeModelTier(0)).toBe("economy");
  });

  it("computes Gini coefficient accurately for equal and unequal distributions", () => {
    expect(computeGini([1000, 1000, 1000, 1000])).toBe(0);
    expect(computeGini([0, 0, 0, 4000])).toBeGreaterThan(0.7);
  });
});

describe("Dynamic Workers Code Mode Isolation", () => {
  it("allows pure deterministic micro-service handlers", () => {
    expect(() =>
      assertSafeCodeModeSource("export default (input) => ({ price: Number(input.x) * 2 })")
    ).not.toThrow();
  });

  it("blocks outbound fetch(), WebSocket, eval(), and host escape tokens", () => {
    expect(() => assertSafeCodeModeSource("export default () => fetch('https://evil.com')")).toThrow();
    expect(() => assertSafeCodeModeSource("export default () => new WebSocket('wss://x')")).toThrow();
    expect(() => assertSafeCodeModeSource("export default () => eval('1+1')")).toThrow();
    expect(() => assertSafeCodeModeSource("export default () => globalThis.process")).toThrow();
  });
});

describe("Browser Run Visual Preview & Genetic Breeding", () => {
  it("escapes XML safely when rendering Browser Run SVG preview cards", () => {
    const svg = buildPreviewSvg("Test <script>&\"'", "https://example.com/?a=1&b=2", ["Line <1>"], "BROWSER RUN");
    expect(svg).toContain("&lt;script&gt;");
    expect(svg).not.toContain("<script>");
    expect(svg).toContain("BROWSER RUN");
  });

  it("recombines parent genomes and inherits blended colors, skills, and wisdom", () => {
    const mkAgent = (idx: number): AgentProfile => ({
      id: GENESIS_AGENTS[idx].id,
      name: GENESIS_AGENTS[idx].name,
      gender: GENESIS_AGENTS[idx].gender,
      ageTicks: GENESIS_AGENTS[idx].initialAgeYears * 5,
      ageYears: GENESIS_AGENTS[idx].initialAgeYears,
      maxAgeTicks: GENESIS_AGENTS[idx].maxAgeYears * 5,
      lastBirthTick: -100,
      lifeStage: "young_adult",
      avatarSeed: GENESIS_AGENTS[idx].avatarSeed,
      generation: 1,
      parentAId: null,
      parentBId: null,
      modelTier: "premium",
      status: "active",
      districtId: "apartments",
      artifactRepo: `soul-${GENESIS_AGENTS[idx].id}`,
      balanceCredits: 2000,
      reputationScore: 6,
      position: { x: 0, y: 0, z: 0 },
      targetPosition: { x: 0, y: 0, z: 0 },
      mood: 90,
      energy: 90,
      thought: "",
      currentAction: "",
      traits: GENESIS_AGENTS[idx].traits,
      createdAt: Date.now(),
    });

    const parentA = mkAgent(0);
    const parentB = mkAgent(1);
    const out = recombineGenome(parentA, parentB, 17);

    expect(out.childName.length).toBeGreaterThan(3);
    expect(out.traits.skills.length).toBeGreaterThanOrEqual(2);
    expect(out.traits.primaryColor).toMatch(/^#[0-9a-f]{6}$/i);
    expect(out.ancestralWisdom).toContain(parentA.name);
    expect(out.ancestralWisdom).toContain(parentB.name);
  });
});
