import { describe, expect, it } from "vitest";
import {
  BIOME_META,
  BIOME_TYPES,
  BUILD_STYLE_META,
  BuildStructureSchema,
  CRAFT_RECIPES,
  CROP_META,
  CreateHumanAvatarSchema,
  FarmActionSchema,
  HumanAvatarInteractSchema,
  HumanAvatarPostSchema,
  MoveHumanAvatarSchema,
  PROFESSION_META,
  PROFESSIONS,
  buildAgentDailyPlan,
  computeAgentLifeSummary,
  computeLifeStage,
  formatWorldClock,
  getWorldSchedulePhase,
  type AgentProfile,
} from "@eden/shared";
import { evaluateAgentPolicyVote } from "../src/services/civilization-engine";
import { computeCareerLevel } from "../src/services/life-engine";
import { computeFrontierSpiralCoords } from "../src/services/frontier-engine";
import { GENESIS_AGENTS } from "../src/seed";

function makeProfile(idx: number, balanceCredits: number): AgentProfile {
  const ageYears = GENESIS_AGENTS[idx].initialAgeYears;
  return {
    id: GENESIS_AGENTS[idx].id,
    name: GENESIS_AGENTS[idx].name,
    gender: GENESIS_AGENTS[idx].gender,
    ageTicks: ageYears * 5,
    ageYears,
    maxAgeTicks: GENESIS_AGENTS[idx].maxAgeYears * 5,
    lastBirthTick: -100,
    lifeStage: computeLifeStage(ageYears),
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

  it("computes circadian schedule phases, clock formatting, and Sims life motives accurately", () => {
    expect(getWorldSchedulePhase(8.5).id).toBe("morning");
    expect(getWorldSchedulePhase(14.0).id).toBe("workday");
    expect(getWorldSchedulePhase(20.0).id).toBe("evening");
    expect(getWorldSchedulePhase(2.0).id).toBe("night");
    expect(formatWorldClock(18.5)).toBe("18:30");

    const tired = computeAgentLifeSummary({ status: "active", energy: 22, mood: 80, balanceCredits: 900 });
    expect(tired.motiveTone).toBe("critical");
    const thriving = computeAgentLifeSummary({ status: "active", energy: 88, mood: 92, balanceCredits: 2500 });
    expect(thriving.motiveTone).toBe("good");
    expect(thriving.wealthClass).toBe("顶级财阀");

    const farmer = makeProfile(9, 600);
    const plan = buildAgentDailyPlan(farmer, "farmer", 10.5);
    expect(plan[0]).toMatchObject({startHour:0,status:"elapsed",kind:"sleep"});
    expect(plan.filter(slot=>slot.status==="active")).toHaveLength(1);
    expect(plan.find(slot=>slot.status==="active")).toMatchObject({kind:"tend",venue:"farm"});
    expect(plan.find(slot=>slot.id==="lunch")).toMatchObject({kind:"meal",status:"upcoming"});
    expect(plan[plan.length-1].endHour).toBe(24);
    for(let i=1;i<plan.length;i++)expect(plan[i-1].endHour).toBe(plan[i].startHour);
  });

  it("generates non-overlapping outward frontier map sectors across infinite spiral rings", () => {
    expect(Object.keys(BIOME_META).length).toBe(BIOME_TYPES.length);
    const seen = new Set<string>();
    for (let i = 0; i < 24; i++) {
      const c = computeFrontierSpiralCoords(i);
      const key = `${c.gridX},${c.gridZ}`;
      expect(seen.has(key)).toBe(false);
      seen.add(key);
      // Every frontier sector sits strictly outside the core city grid [-1..1, -1..1]
      expect(Math.max(Math.abs(c.gridX), Math.abs(c.gridZ))).toBeGreaterThanOrEqual(2);
    }
  });

  it("validates Human Digital Avatar join, move, social interaction & Moments schemas", () => {
    expect(
      CreateHumanAvatarSchema.safeParse({
        name: "星野旅人",
        profession: "architect",
        bio: "来伊甸城建海景房和交朋友！",
        primaryColor: "#06b6d4",
        secondaryColor: "#f472b6",
        districtId: "plaza",
      }).success
    ).toBe(true);
    expect(
      MoveHumanAvatarSchema.safeParse({
        avatarId: "human-12345678",
        x: 12.5,
        z: 24.0,
        autoPilot: false,
      }).success
    ).toBe(true);
    expect(
      HumanAvatarInteractSchema.safeParse({
        avatarId: "human-12345678",
        targetAgentId: "agent-nova",
        kind: "gift",
        giftAmount: 80,
        message: "一起去喝咖啡！",
      }).success
    ).toBe(true);
    expect(
      HumanAvatarPostSchema.safeParse({
        avatarId: "human-12345678",
        content: "刚降临伊甸城，星湾落日太美了！",
      }).success
    ).toBe(true);
  });
});
