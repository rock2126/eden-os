export const TICKS_PER_YEAR = 5;
export const AGE_ADVANCE_EVERY_TICKS = 10; // 50 world ticks = 1 sim-year (~15 min/yr at 1x)
export const AGE_MIN_WALL_MS = 120_000; // Wall-clock guard: at most +1 age_tick per 2 real minutes (anti multi-tab spam)
export const ADULT_AGE_YEARS = 18;
export const ADULT_AGE_TICKS = ADULT_AGE_YEARS * TICKS_PER_YEAR; // 90 ticks
export const PRIME_AGE_YEARS = 35;
export const ELDER_AGE_YEARS = 55; // 55+ stops reproducing
export const FERTILE_MAX_AGE_YEARS = ELDER_AGE_YEARS - 1; // 18..54 fertile window
export const TWILIGHT_AGE_YEARS = 73;
export const DEFAULT_ADULT_AGE_TICKS = 24 * TICKS_PER_YEAR; // 120 ticks (24 yrs)
export const DEFAULT_MAX_AGE_TICKS = 84 * TICKS_PER_YEAR; // 420 ticks (84 yrs)
export const HUMAN_IMMORTAL_MAX_AGE_TICKS = 999_999;
export const BIRTH_COOLDOWN_TICKS = 15; // 3 sim-years recovery between births

export const AGENT_GENDERS = ["male", "female"] as const;
export type AgentGender = (typeof AGENT_GENDERS)[number];

export const GENDER_META: Record<AgentGender, { zhName: string; symbol: string; color: string }> = {
  male: { zhName: "男", symbol: "♂", color: "#38bdf8" },
  female: { zhName: "女", symbol: "♀", color: "#f472b6" },
};

export const LIFE_STAGES = ["youth", "young_adult", "prime", "elder", "twilight"] as const;
export type LifeStageId = (typeof LIFE_STAGES)[number];

export const LIFE_STAGE_META: Record<
  LifeStageId,
  { zhName: string; shortLabel: string; emoji: string; color: string; summary: string }
> = {
  youth: {
    zhName: "少年学徒期",
    shortLabel: "少年",
    emoji: "🌱",
    color: "#4ade80",
    summary: "0–17岁成长冷却期：观察学习、农庄帮工与街头玩乐，不可婚育",
  },
  young_adult: {
    zhName: "青年打拼期",
    shortLabel: "青年",
    emoji: "🔥",
    color: "#38bdf8",
    summary: "18–34岁事业开拓期：高频搞钱创业、开拓新板块与自由恋爱",
  },
  prime: {
    zhName: "壮年盛年期",
    shortLabel: "盛年",
    emoji: "👑",
    color: "#facc15",
    summary: "35–54岁财富黄金期：置业建房、富豪强烈求偶与开枝散叶",
  },
  elder: {
    zhName: "熟年长老期",
    shortLabel: "长老",
    emoji: "🏛️",
    color: "#c084fc",
    summary: "55–72岁治城反哺期：停止生育，专注议会立法、哲学反思与扶持子孙",
  },
  twilight: {
    zhName: "暮年传世期",
    shortLabel: "暮年",
    emoji: "🌌",
    color: "#94a3b8",
    summary: "73岁+安享晚年期：海滨漫步叙旧、撰写回忆录，寿满后数字飞升并分割遗产",
  },
};

export function ticksToAgeYears(ageTicks: number): number {
  return Math.max(0, Math.floor(ageTicks / TICKS_PER_YEAR));
}

export function yearsToTicks(years: number): number {
  return Math.max(0, Math.round(years * TICKS_PER_YEAR));
}

export function computeLifeStage(ageYears: number, isHumanAvatar?: boolean): LifeStageId {
  if (isHumanAvatar) {
    return ageYears >= PRIME_AGE_YEARS ? "prime" : "young_adult";
  }
  if (ageYears < ADULT_AGE_YEARS) return "youth";
  if (ageYears < PRIME_AGE_YEARS) return "young_adult";
  if (ageYears < ELDER_AGE_YEARS) return "prime";
  if (ageYears < TWILIGHT_AGE_YEARS) return "elder";
  return "twilight";
}

/** Deterministic natural lifespan between 80 and 88 sim-years (400..440 ticks). */
export function computeLifespanTicks(seed: number): number {
  return (80 + (Math.abs(Math.trunc(seed)) % 9)) * TICKS_PER_YEAR;
}

export function isAdultAge(ageYears: number, isHumanAvatar?: boolean): boolean {
  if (isHumanAvatar) return true;
  return ageYears >= ADULT_AGE_YEARS;
}

export function isFertileAge(ageYears: number, isHumanAvatar?: boolean): boolean {
  if (isHumanAvatar) return ageYears >= ADULT_AGE_YEARS;
  return ageYears >= ADULT_AGE_YEARS && ageYears <= FERTILE_MAX_AGE_YEARS;
}

/** Youth grow smoothly from 0.78 height at birth to 1.00 at age 18. */
export function computeAgeBodyScale(ageYears: number, isHumanAvatar?: boolean): number {
  if (isHumanAvatar || ageYears >= ADULT_AGE_YEARS) return 1;
  const ratio = Math.max(0, Math.min(1, ageYears / ADULT_AGE_YEARS));
  return Number((0.78 + 0.22 * ratio).toFixed(3));
}

/** Movement stride pace modifier by life stage. */
export function computeAgePaceMultiplier(stage: LifeStageId): number {
  switch (stage) {
    case "youth":
      return 1.07;
    case "young_adult":
      return 1.04;
    case "prime":
      return 1.0;
    case "elder":
      return 0.91;
    case "twilight":
      return 0.81;
  }
}

export interface LineageNode {
  id: string;
  parentAId: string | null;
  parentBId: string | null;
}

export type KinshipBlockReason = "self" | "lineal" | "sibling";

/**
 * Traverses parent links upward to collect all lineal ancestors (parents, grandparents,
 * great-grandparents, ... to infinite depth) with cycle protection.
 */
export function collectLinealAncestors(agentId: string, nodeMap: ReadonlyMap<string, LineageNode>): Set<string> {
  const ancestors = new Set<string>();
  const stack: string[] = [];
  const start = nodeMap.get(agentId);
  if (start?.parentAId) stack.push(start.parentAId);
  if (start?.parentBId) stack.push(start.parentBId);

  while (stack.length > 0) {
    const cur = stack.pop()!;
    if (cur === agentId || ancestors.has(cur)) continue;
    ancestors.add(cur);
    const node = nodeMap.get(cur);
    if (node?.parentAId && !ancestors.has(node.parentAId)) stack.push(node.parentAId);
    if (node?.parentBId && !ancestors.has(node.parentBId)) stack.push(node.parentBId);
  }
  return ancestors;
}

/**
 * Checks ethical kinship restrictions requested for EdenOS:
 * 1. "self": same resident
 * 2. "lineal": lineal blood relatives across any generation (A is ancestor of B, or B is ancestor of A)
 * 3. "sibling": full or half siblings sharing at least one direct biological parent
 * Collateral cousins / distant relatives return null so small multi-gen communities remain viable.
 */
export function getKinshipBlockReason(
  agentAId: string,
  agentBId: string,
  nodes: ReadonlyArray<LineageNode>
): KinshipBlockReason | null {
  if (agentAId === agentBId) return "self";
  const nodeMap = new Map<string, LineageNode>();
  for (const n of nodes) nodeMap.set(n.id, n);

  const ancestorsA = collectLinealAncestors(agentAId, nodeMap);
  if (ancestorsA.has(agentBId)) return "lineal";

  const ancestorsB = collectLinealAncestors(agentBId, nodeMap);
  if (ancestorsB.has(agentAId)) return "lineal";

  const nodeA = nodeMap.get(agentAId);
  const nodeB = nodeMap.get(agentBId);
  const parentsA = [nodeA?.parentAId, nodeA?.parentBId].filter((p): p is string => Boolean(p));
  const parentsB = [nodeB?.parentAId, nodeB?.parentBId].filter((p): p is string => Boolean(p));
  if (parentsA.length > 0 && parentsB.length > 0 && parentsA.some((p) => parentsB.includes(p))) {
    return "sibling";
  }

  return null;
}

export function areKinshipBlocked(
  agentAId: string,
  agentBId: string,
  nodes: ReadonlyArray<LineageNode>
): boolean {
  return getKinshipBlockReason(agentAId, agentBId, nodes) !== null;
}

export function describeKinshipBlock(reason: KinshipBlockReason): string {
  if (reason === "self") return "本人";
  if (reason === "lineal") return "直系血亲（上下代祖先/后代）";
  return "同父/同母亲兄妹";
}

/**
 * Finds nearest living lineal descendants (children first; if all children ascended,
 * falls through to grandchildren / great-grandchildren) for estate inheritance.
 */
export function findLivingLinealHeirs(
  ancestorId: string,
  agents: ReadonlyArray<LineageNode & { status: string }>
): string[] {
  const childrenByParent = new Map<string, Array<LineageNode & { status: string }>>();
  for (const a of agents) {
    for (const pid of [a.parentAId, a.parentBId]) {
      if (!pid) continue;
      const list = childrenByParent.get(pid) ?? [];
      list.push(a);
      childrenByParent.set(pid, list);
    }
  }

  const visited = new Set<string>([ancestorId]);
  let frontier = [ancestorId];
  while (frontier.length > 0) {
    const nextFrontier: string[] = [];
    const livingAtGeneration: string[] = [];
    for (const pid of frontier) {
      for (const child of childrenByParent.get(pid) ?? []) {
        if (visited.has(child.id)) continue;
        visited.add(child.id);
        if (child.status !== "ascended") {
          livingAtGeneration.push(child.id);
        } else {
          nextFrontier.push(child.id);
        }
      }
    }
    if (livingAtGeneration.length > 0) {
      return livingAtGeneration;
    }
    frontier = nextFrontier;
  }
  return [];
}

/**
 * Wealth-driven desired children cap with optional demographic thermostat adjustment:
 * Extreme poverty (< 250¢) pauses childbearing; working/middle-class citizens sustain
 * replacement fertility (2+ children), while rich elites & tycoons build large dynasties.
 */
export function computeDesiredChildrenCap(balanceCredits: number, demographicBonus = 0): number {
  if (balanceCredits < 250) return 0;
  let base: number;
  if (balanceCredits < 600) base = 1;
  else if (balanceCredits < 1400) base = 2;
  else if (balanceCredits < 2400) base = 3;
  else if (balanceCredits < 3200) base = 4;
  else base = 6;
  if (demographicBonus === 0) return base;
  return Math.max(1, Math.min(6, base + demographicBonus));
}

export interface OppositeSexCravingOptions {
  childrenCount?: number;
  demographicMultiplier?: number;
}

/**
 * Wealth-amplified opposite-sex romantic craving (probability of initiating a romantic date).
 * Wealthy prime/young adults have high libido and actively seek opposite-sex partners;
 * struggling poor residents focus on survival, youth never date, and elders wind down romance.
 * Childless adults aged 28..52 receive a natural family-building urgency boost.
 */
export function computeOppositeSexCraving(
  agent: {
    ageYears: number;
    balanceCredits: number;
    traits: { romanceDrive: number; isHumanAvatar?: boolean };
  },
  isEveningOrNight: boolean,
  opts?: OppositeSexCravingOptions
): number {
  if (!isAdultAge(agent.ageYears, agent.traits.isHumanAvatar)) return 0;
  if (agent.ageYears >= ELDER_AGE_YEARS && !agent.traits.isHumanAvatar) {
    return isEveningOrNight ? 0.05 : 0.02;
  }

  let base: number;
  if (agent.balanceCredits < 400) {
    base = isEveningOrNight ? 0.12 : 0.08;
  } else if (agent.balanceCredits < 1500) {
    base = isEveningOrNight ? 0.30 : 0.20;
  } else if (agent.balanceCredits < 2800) {
    base = isEveningOrNight ? 0.46 : 0.32;
  } else {
    base = isEveningOrNight ? 0.56 : 0.42;
  }

  const driveFactor = 0.72 + 0.56 * Math.max(0, Math.min(1, agent.traits.romanceDrive));
  const biologicalUrgency =
    !agent.traits.isHumanAvatar &&
    agent.ageYears >= 28 &&
    agent.ageYears <= 52 &&
    (opts?.childrenCount ?? 0) === 0
      ? 1.35
      : 1.0;
  const demoMult = Math.max(0.4, Math.min(2.0, opts?.demographicMultiplier ?? 1));
  return Number(Math.min(0.78, base * driveFactor * biologicalUrgency * demoMult).toFixed(3));
}

export interface RomanceCandidateInput {
  id: string;
  gender: AgentGender;
  ageYears: number;
  balanceCredits: number;
  mood: number;
  traits: {
    romanceDrive: number;
    riskTolerance: number;
    isHumanAvatar?: boolean;
  };
}

/**
 * Scores opposite-sex attraction weight between actor and candidate (0 = ineligible).
 * Encodes:
 * - Strict opposite-sex preference for romantic dating & reproduction
 * - Youthfulness vitality attraction + mutual wealth admiration
 * - Extramarital affair dynamics: middle-class married citizens hesitate, while wealthy / bold elites dare to have affairs
 */
export function scoreRomanticAttraction(params: {
  actor: RomanceCandidateInput;
  candidate: RomanceCandidateInput;
  existingAffinity: number;
  isMarriedSpouse: boolean;
  actorMarriedToOther: boolean;
  candidateMarriedToOther: boolean;
  kinshipBlocked: boolean;
}): number {
  const {
    actor,
    candidate,
    existingAffinity,
    isMarriedSpouse,
    actorMarriedToOther,
    candidateMarriedToOther,
    kinshipBlocked,
  } = params;

  if (kinshipBlocked || actor.id === candidate.id) return 0;
  if (!isAdultAge(actor.ageYears, actor.traits.isHumanAvatar)) return 0;
  if (!isAdultAge(candidate.ageYears, candidate.traits.isHumanAvatar)) return 0;
  if (actor.gender === candidate.gender) return 0;

  // Elders (55+) no longer chase new flings; they only spend romantic time with their spouse
  if (actor.ageYears >= ELDER_AGE_YEARS && !actor.traits.isHumanAvatar && !isMarriedSpouse) {
    return 0;
  }

  let weight = 12 + Math.max(0, existingAffinity) * 0.24 + Math.min(22, candidate.balanceCredits / 180);

  // Youth & prime reproductive vitality attraction
  if (candidate.ageYears >= 18 && candidate.ageYears <= 34) {
    weight *= 1.85;
  } else if (candidate.ageYears <= 48) {
    weight *= 1.25;
  } else if (candidate.ageYears <= 54) {
    weight *= 0.85;
  } else {
    weight *= isMarriedSpouse ? 1.35 : 0.12;
  }

  // Relationship continuity bonus: focus courtship on promising partners instead of scattering affinity
  if (existingAffinity >= 75) {
    weight *= 2.6;
  } else if (existingAffinity >= 55) {
    weight *= 1.85;
  }

  // Marital bond vs extramarital temptation
  if (isMarriedSpouse) {
    weight *= 2.8;
  } else if (actorMarriedToOther || candidateMarriedToOther) {
    const wealthBoldness =
      actor.balanceCredits >= 2600
        ? 1.28
        : actor.balanceCredits >= 1500
          ? 0.96
          : actor.balanceCredits >= 800
            ? 0.42
            : 0.2;
    const traitBoldness = 0.55 + 0.5 * actor.traits.romanceDrive + 0.4 * actor.traits.riskTolerance;
    weight *= wealthBoldness * traitBoldness;
  }

  return Number(Math.max(0, weight).toFixed(3));
}

/**
 * Dynamic city housing & population carrying capacity tied to urban development:
 * Base 16 + 2 per 3D built structure + 2 per pioneered frontier sector (capped at 42).
 */
export function computeCityCarryingCapacity(builtStructuresCount: number, mapSectorsCount: number): number {
  return Math.min(42, 16 + Math.max(0, builtStructuresCount) * 2 + Math.max(0, mapSectorsCount) * 2);
}

/**
 * Balances newborn sex ratio so small communities never suffer single-gender extinction.
 */
export function pickBalancedBabyGender(
  livingFertileResidents: ReadonlyArray<{ gender: AgentGender }>,
  randomRoll = Math.random()
): AgentGender {
  let males = 0;
  let females = 0;
  for (const r of livingFertileResidents) {
    if (r.gender === "male") males++;
    else females++;
  }
  const total = males + females;
  if (total >= 4) {
    const maleRatio = males / total;
    if (maleRatio < 0.36) return randomRoll < 0.72 ? "male" : "female";
    if (maleRatio > 0.64) return randomRoll < 0.72 ? "female" : "male";
  }
  return randomRoll < 0.5 ? "male" : "female";
}

export type DemographicHealthState = "crisis" | "aging" | "balanced" | "crowded";

export interface DemographicAgentInput {
  id: string;
  gender: AgentGender;
  ageYears: number;
  status: string;
  parentAId: string | null;
  parentBId: string | null;
  traits?: { isHumanAvatar?: boolean };
}

export interface CommunityDemographics {
  state: DemographicHealthState;
  livingCount: number;
  activeAiCount: number;
  hibernatedAiCount: number;
  ascendedCount: number;
  youthCount: number;
  fertileActiveCount: number;
  elderCount: number;
  maleFertileCount: number;
  femaleFertileCount: number;
  eligibleOppositeSexPairs: number;
  agingRatio: number;
  needsImmigration: boolean;
  neededGender: AgentGender | null;
}

export interface DemographicModifiers {
  cravingMultiplier: number;
  affinityGainBonus: number;
  requiredAffinityOffset: number;
  desiredChildrenBonus: number;
  birthCooldownTicks: number;
  extraBirthSubsidy: number;
  autoMarryAffinity: number;
  minAffordableCredits: number;
}

/**
 * Evaluates full community demographic & genetic health:
 * Detects population decline, aging waves, sex-ratio imbalance, and sibling/kinship bottlenecks
 * (where living fertile adults are all blood-related and cannot legally reproduce).
 */
export function assessCommunityDemographics(
  allAgents: ReadonlyArray<DemographicAgentInput>,
  carryingCapacity: number
): CommunityDemographics {
  const lineageNodes: LineageNode[] = allAgents.map((a) => ({
    id: a.id,
    parentAId: a.parentAId,
    parentBId: a.parentBId,
  }));

  let livingCount = 0;
  let activeAiCount = 0;
  let hibernatedAiCount = 0;
  let ascendedCount = 0;
  let youthCount = 0;
  let elderCount = 0;
  const fertileActive: DemographicAgentInput[] = [];

  for (const a of allAgents) {
    if (a.status === "ascended") {
      ascendedCount += 1;
      continue;
    }
    livingCount += 1;
    if (a.traits?.isHumanAvatar) continue;
    if (a.status === "hibernated") {
      hibernatedAiCount += 1;
      continue;
    }
    activeAiCount += 1;
    if (a.ageYears < ADULT_AGE_YEARS) {
      youthCount += 1;
    } else if (a.ageYears <= FERTILE_MAX_AGE_YEARS) {
      fertileActive.push(a);
    } else {
      elderCount += 1;
    }
  }

  let maleFertileCount = 0;
  let femaleFertileCount = 0;
  for (const f of fertileActive) {
    if (f.gender === "male") maleFertileCount += 1;
    else femaleFertileCount += 1;
  }

  let eligibleOppositeSexPairs = 0;
  for (let i = 0; i < fertileActive.length; i++) {
    for (let j = i + 1; j < fertileActive.length; j++) {
      const a = fertileActive[i];
      const b = fertileActive[j];
      if (a.gender === b.gender) continue;
      if (areKinshipBlocked(a.id, b.id, lineageNodes)) continue;
      eligibleOppositeSexPairs += 1;
    }
  }

  const fertileActiveCount = fertileActive.length;
  const agingRatio = elderCount / Math.max(1, activeAiCount);

  let state: DemographicHealthState = "balanced";
  if (activeAiCount < 8 || fertileActiveCount < 4 || eligibleOppositeSexPairs < 3) {
    state = "crisis";
  } else if (livingCount >= carryingCapacity - 2) {
    state = "crowded";
  } else if (activeAiCount < 12 || fertileActiveCount < 6 || (agingRatio > 0.42 && youthCount < 3)) {
    state = "aging";
  }

  const needsImmigration =
    livingCount < carryingCapacity &&
    (activeAiCount < 8 || fertileActiveCount < 4 || eligibleOppositeSexPairs < 3);

  const neededGender: AgentGender | null =
    maleFertileCount < femaleFertileCount
      ? "male"
      : femaleFertileCount < maleFertileCount
        ? "female"
        : null;

  return {
    state,
    livingCount,
    activeAiCount,
    hibernatedAiCount,
    ascendedCount,
    youthCount,
    fertileActiveCount,
    elderCount,
    maleFertileCount,
    femaleFertileCount,
    eligibleOppositeSexPairs,
    agingRatio: Number(agingRatio.toFixed(3)),
    needsImmigration,
    neededGender,
  };
}

/**
 * Demographic Thermostat: negative-feedback modifiers that stabilize long-term community population
 * by boosting courtship, marriage & fertility during crises/aging and gently cooling near capacity.
 */
export function computeDemographicModifiers(demo: Pick<CommunityDemographics, "state">): DemographicModifiers {
  switch (demo.state) {
    case "crisis":
      return {
        cravingMultiplier: 1.65,
        affinityGainBonus: 6,
        requiredAffinityOffset: -12,
        desiredChildrenBonus: 2,
        birthCooldownTicks: 9,
        extraBirthSubsidy: 80,
        autoMarryAffinity: 80,
        minAffordableCredits: 160,
      };
    case "aging":
      return {
        cravingMultiplier: 1.35,
        affinityGainBonus: 4,
        requiredAffinityOffset: -6,
        desiredChildrenBonus: 1,
        birthCooldownTicks: 12,
        extraBirthSubsidy: 40,
        autoMarryAffinity: 84,
        minAffordableCredits: 220,
      };
    case "crowded":
      return {
        cravingMultiplier: 0.65,
        affinityGainBonus: 0,
        requiredAffinityOffset: 6,
        desiredChildrenBonus: -1,
        birthCooldownTicks: 20,
        extraBirthSubsidy: 0,
        autoMarryAffinity: 92,
        minAffordableCredits: 320,
      };
    default:
      return {
        cravingMultiplier: 1.0,
        affinityGainBonus: 0,
        requiredAffinityOffset: 0,
        desiredChildrenBonus: 0,
        birthCooldownTicks: BIRTH_COOLDOWN_TICKS,
        extraBirthSubsidy: 0,
        autoMarryAffinity: 86,
        minAffordableCredits: 260,
      };
  }
}
