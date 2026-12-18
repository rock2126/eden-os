import { inheritAppearance,type AgentProfile, type AgentTraits } from "@eden/shared";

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

export function recombineGenome(parentA: AgentProfile, parentB: AgentProfile,citizenNumber:number): {
  childName: string;
  traits: AgentTraits;
  ancestralWisdom: string;
} {
  const generation = Math.max(parentA.generation,parentB.generation)+1;
  const appearance=inheritAppearance(parentA,parentB,citizenNumber,generation);
  const seed=appearance.seed;
  const [first,second]=[parentA,parentB].map(p=>Array.from(p.name.replace(/-\d+$/u,"")));
  const prefix=first.slice(0,Math.ceil(first.length/2)).join("");
  const suffix=second.slice(Math.floor(second.length/2)).join("");
  const childName=`${prefix}${suffix}-${citizenNumber}`;
  const mutationSkill=MUTATION_SKILLS[seed%MUTATION_SKILLS.length];
  const mutationPersonality=MUTATION_PERSONALITIES[(seed>>>12)%MUTATION_PERSONALITIES.length];

  const traits: AgentTraits = {
    appearance,
    archetype: `第 ${generation} 代市民`,
    personality: [
      parentA.traits.personality[0] ?? "敏锐",
      parentB.traits.personality[0] ?? "温柔",
      mutationPersonality,
    ],
    skills: Array.from(
      new Set([
        ...parentA.traits.skills.slice(0,1),
        ...parentB.traits.skills.slice(0,1),
        mutationSkill,
      ])
    ),
    primaryColor: appearance.outfit,
    secondaryColor: appearance.accent,
    riskTolerance: Number(((parentA.traits.riskTolerance + parentB.traits.riskTolerance) / 2).toFixed(2)),
    sociability: Number(((parentA.traits.sociability + parentB.traits.sociability) / 2).toFixed(2)),
    romanceDrive: Number(((parentA.traits.romanceDrive + parentB.traits.romanceDrive) / 2).toFixed(2)),
  };

  const ancestralWisdom = `家族祖训（来自 ${parentA.name} & ${parentB.name}）：先守住算力币余额别跌破 400 降级，多用 Code Mode 提高效率，在星光公园保持对世界的浪漫与好奇。`;

  return { childName, traits, ancestralWisdom };
}
