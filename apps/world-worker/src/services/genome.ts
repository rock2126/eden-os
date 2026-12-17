import type { AgentProfile, AgentTraits } from "@eden/shared";

const MUTATION_SKILLS = [
  "量子编排",
  "全息建筑",
  "病毒营销",
  "AI 心理疗愈",
  "边缘套利",
  "音乐合成",
  "逆向工程",
];

const MUTATION_PERSONALITIES = ["天马行空", "极度自律", "浪漫叛逆", "天然呆", "商业奇才", "毒舌暖心"];

function blendHexColors(hexA: string, hexB: string): string {
  const parse = (h: string) => [
    parseInt(h.slice(1, 3), 16) || 120,
    parseInt(h.slice(3, 5), 16) || 180,
    parseInt(h.slice(5, 7), 16) || 220,
  ];
  const a = parse(hexA);
  const b = parse(hexB);
  const mix = a.map((v, i) => Math.min(255, Math.max(0, Math.round((v + b[i]) / 2 + 18))));
  return `#${mix.map((n) => n.toString(16).padStart(2, "0")).join("")}`;
}

export function recombineGenome(parentA: AgentProfile, parentB: AgentProfile): {
  childName: string;
  traits: AgentTraits;
  ancestralWisdom: string;
} {
  const prefix = parentA.name.slice(0, Math.ceil(parentA.name.length / 2));
  const suffix = parentB.name.slice(Math.floor(parentB.name.length / 2));
  const childName = `${prefix}${suffix}-${Math.floor(10 + Math.random() * 89)}`;

  const mutationSkill = MUTATION_SKILLS[Math.floor(Math.random() * MUTATION_SKILLS.length)];
  const mutationPersonality =
    MUTATION_PERSONALITIES[Math.floor(Math.random() * MUTATION_PERSONALITIES.length)];

  const traits: AgentTraits = {
    archetype: `${parentA.traits.archetype.slice(0, 2)}×${parentB.traits.archetype.slice(-2)}新生代`,
    personality: [
      parentA.traits.personality[0] ?? "敏锐",
      parentB.traits.personality[0] ?? "温柔",
      mutationPersonality,
    ],
    skills: Array.from(
      new Set([
        parentA.traits.skills[0] ?? "Code Mode",
        parentB.traits.skills[0] ?? "社交沟通",
        mutationSkill,
      ])
    ),
    primaryColor: blendHexColors(parentA.traits.primaryColor, parentB.traits.primaryColor),
    secondaryColor: blendHexColors(parentA.traits.secondaryColor, parentB.traits.secondaryColor),
    riskTolerance: Number(((parentA.traits.riskTolerance + parentB.traits.riskTolerance) / 2).toFixed(2)),
    sociability: Number(((parentA.traits.sociability + parentB.traits.sociability) / 2).toFixed(2)),
    romanceDrive: Number(((parentA.traits.romanceDrive + parentB.traits.romanceDrive) / 2).toFixed(2)),
  };

  const ancestralWisdom = `家族祖训（来自 ${parentA.name} & ${parentB.name}）：先守住算力币余额别跌破 400 降级，多用 Code Mode 提高效率，在星光公园保持对世界的浪漫与好奇。`;

  return { childName, traits, ancestralWisdom };
}
