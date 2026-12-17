import { describe, expect, it } from "vitest";
import {
  BUILD_STYLE_META,
  BuildStructureSchema,
  CRAFT_RECIPES,
  CROP_META,
  FarmActionSchema,
  PROFESSION_META,
  PROFESSIONS,
  type AgentProfile,
} from "@eden/shared";
import { evaluateAgentPolicyVote } from "../src/services/civilization-engine";
import { computeCareerLevel } from "../src/services/life-engine";
import { GENESIS_AGENTS } from "../src/seed";

function makeProfile(idx: number, balanceCredits: number): AgentProfile {
  return {
    id: GENESIS_AGENTS[idx].id,
    name: GENESIS_AGENTS[idx].name,
    avatarSeed: GENESIS_AGENTS[idx].avatarSeed,
    generation: 1,
    parentAId: null,
    parentBId: null,
    modelTier: balanceCredits >= 1500 ? "premium" : balanceCredits >= 400 ? "standard" : "economy",
    status: "active",
    districtId: "plaza",
    artifactRepo: `soul-${GENESIS_AGENTS[idx].id}`,
    balanceCredits,
    reputationScore: 5.5,
    position: { x: 0, y: 0, z: 0 },
    targetPosition: { x: 0, y: 0, z: 0 },
    mood: 80,
    energy: 80,
    thought: "",
    currentAction: "",
    traits: GENESIS_AGENTS[idx].traits,
    createdAt: Date.now(),
  };
}

describe("Human Society Civilization Voting Heuristics", () => {
  it("reflects realistic economic class interests on UBI and tax cut bills", () => {
    const lowBalanceSage = makeProfile(8, 250);
    const richFlux = makeProfile(2, 3200);

    // Low balance resident supports UBI welfare; rich trader supports tax cut (< 5%)
    expect(evaluateAgentPolicyVote(lowBalanceSage, "ubi_payout_credits", "80")).toBe(true);
    expect(evaluateAgentPolicyVote(richFlux, "bounty_tax_rate", "0.03")).toBe(true);
    expect(evaluateAgentPolicyVote(lowBalanceSage, "bounty_tax_rate", "0.08")).toBe(true);
  });

  it("reflects romance drive on birth subsidy bills", () => {
    const romanticLyra = makeProfile(1, 1600);
    expect(evaluateAgentPolicyVote(romanticLyra, "birth_subsidy_credits", "100")).toBe(true);
  });

  it("validates career leveling, farming, crafting & 3D room construction catalogs", () => {
    expect(PROFESSIONS.length).toBeGreaterThanOrEqual(10);
    expect(Object.keys(PROFESSION_META).length).toBe(PROFESSIONS.length);
    expect(Object.keys(CROP_META).length).toBe(5);
    expect(Object.keys(CRAFT_RECIPES).length).toBe(6);
    expect(Object.keys(BUILD_STYLE_META).length).toBe(5);

    expect(computeCareerLevel(0)).toBe(1);
    expect(computeCareerLevel(240)).toBe(3);
    expect(computeCareerLevel(9999)).toBe(10);

    expect(
      FarmActionSchema.safeParse({ agentId: "agent-echo", plotId: "plot-6", action: "plant", cropType: "strawberry" })
        .success
    ).toBe(true);
    expect(
      BuildStructureSchema.safeParse({
        builderAgentId: "agent-orion",
        name: "海景木屋",
        style: "cozy_cabin",
        roomsCount: 3,
      }).success
    ).toBe(true);
  });
});
