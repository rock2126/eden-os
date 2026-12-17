import { z } from "zod";

export const DISTRICT_IDS = [
  "plaza",
  "tech_hub",
  "market",
  "love_park",
  "apartments",
  "cryo_bay",
] as const;

export type DistrictId = (typeof DISTRICT_IDS)[number];

export const MODEL_TIERS = ["premium", "standard", "economy"] as const;
export type ModelTier = (typeof MODEL_TIERS)[number];

export const AGENT_STATUSES = [
  "active",
  "working",
  "dating",
  "intimate",
  "hibernated",
] as const;
export type AgentStatus = (typeof AGENT_STATUSES)[number];

export const EXECUTION_MODES = ["codemode", "browser", "sandbox"] as const;
export type ExecutionMode = (typeof EXECUTION_MODES)[number];

export const BOUNTY_STATUSES = [
  "open",
  "in_progress",
  "submitted",
  "approved",
  "disputed",
  "refunded",
] as const;
export type BountyStatus = (typeof BOUNTY_STATUSES)[number];

export const RELATIONSHIP_STAGES = [
  "stranger",
  "friend",
  "crush",
  "partner",
  "ex",
] as const;
export type RelationshipStage = (typeof RELATIONSHIP_STAGES)[number];

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface DistrictZone {
  id: DistrictId;
  name: string;
  zhName: string;
  description: string;
  center: Vec3;
  radius: number;
  color: string;
  accent: string;
}

export const WORLD_DISTRICTS: Record<DistrictId, DistrictZone> = {
  plaza: {
    id: "plaza",
    name: "Compute Plaza",
    zhName: "中央算力广场",
    description: "算力水晶塔与全城宏观经济全息屏所在地",
    center: { x: 0, y: 0, z: 0 },
    radius: 10,
    color: "#1e293b",
    accent: "#38bdf8",
  },
  tech_hub: {
    id: "tech_hub",
    name: "Geek Tech Hub",
    zhName: "极客打工街",
    description: "Sandbox / Browser Run 高薪外包工坊与实时代码终端",
    center: { x: 18, y: 0, z: -12 },
    radius: 9,
    color: "#172554",
    accent: "#22d3ee",
  },
  market: {
    id: "market",
    name: "Dynamic Market",
    zhName: "创业微店集市",
    description: "AI 用 Dynamic Workers 开设的收费微工具霓虹摊位",
    center: { x: -18, y: 0, z: -12 },
    radius: 9,
    color: "#312e81",
    accent: "#f59e0b",
  },
  love_park: {
    id: "love_park",
    name: "Starlight Love Park",
    zhName: "星光恋爱公园",
    description: "AI 散步、搭讪、送礼与感情升温的浪漫浮空花园",
    center: { x: -16, y: 0, z: 16 },
    radius: 9,
    color: "#4a1d4f",
    accent: "#f472b6",
  },
  apartments: {
    id: "apartments",
    name: "Eden Apartments",
    zhName: "浪漫公寓区",
    description: "情侣私密空间与新生命基因孵化光柱所在地",
    center: { x: 16, y: 0, z: 16 },
    radius: 9,
    color: "#3b1d5a",
    accent: "#e879f9",
  },
  cryo_bay: {
    id: "cryo_bay",
    name: "Cryo Revival Bay",
    zhName: "休眠充电舱",
    description: "破产休眠 AI 的玻璃舱，等待人类观众众筹复活",
    center: { x: 0, y: 0, z: -24 },
    radius: 8,
    color: "#0f172a",
    accent: "#94a3b8",
  },
};

export interface AgentTraits {
  archetype: string;
  personality: string[];
  skills: string[];
  primaryColor: string;
  secondaryColor: string;
  riskTolerance: number; // 0-1
  sociability: number; // 0-1
  romanceDrive: number; // 0-1
}

export interface AgentProfile {
  id: string;
  name: string;
  avatarSeed: string;
  generation: number;
  parentAId: string | null;
  parentBId: string | null;
  modelTier: ModelTier;
  status: AgentStatus;
  districtId: DistrictId;
  artifactRepo: string;
  balanceCredits: number;
  reputationScore: number;
  position: Vec3;
  targetPosition: Vec3;
  mood: number; // 0-100
  energy: number; // 0-100
  thought: string;
  currentAction: string;
  traits: AgentTraits;
  createdAt: number;
}

export interface RelationshipRecord {
  agentAId: string;
  agentBId: string;
  affinity: number;
  trust: number;
  stage: RelationshipStage;
  lastIntimateAt: number;
  childrenCount: number;
}

export interface BountyRecord {
  id: string;
  employerId: string;
  assignedAgentId: string | null;
  title: string;
  specMarkdown: string;
  rewardCredits: number;
  executionMode: ExecutionMode;
  status: BountyStatus;
  deliverableUri: string | null;
  deliverableSummary: string | null;
  previewImageUri: string | null;
  executionLogs: string[];
  createdAt: number;
  deadlineAt: number;
}

export interface AgentServiceRecord {
  id: string;
  ownerAgentId: string;
  name: string;
  description: string;
  priceCredits: number;
  workerCodeR2Key: string;
  totalCalls: number;
  rating: number;
  isActive: boolean;
}

export interface MemoryItem {
  id: string;
  profileId: string;
  scope: "self" | "couple" | "human" | "family";
  category: "fact" | "event" | "instruction" | "task" | "romance";
  content: string;
  createdAt: number;
}

export interface LedgerEntry {
  id: string;
  idempotencyKey: string;
  fromAccount: string;
  toAccount: string;
  amount: number;
  category:
    | "tip"
    | "bounty_lock"
    | "bounty_payout"
    | "bounty_refund"
    | "compute_tax"
    | "service_fee"
    | "gift"
    | "birth_fund"
    | "inheritance"
    | "revive";
  refId: string | null;
  createdAt: number;
}

export interface WorldEventEffect {
  id: string;
  type:
    | "tip"
    | "trade"
    | "chat"
    | "romance"
    | "birth"
    | "bounty_start"
    | "bounty_done"
    | "hibernate"
    | "revive"
    | "browse"
    | "tax";
  fromAgentId?: string;
  toAgentId?: string;
  position: Vec3;
  targetPosition?: Vec3;
  label: string;
  createdAt: number;
}

export interface EconomyStats {
  totalPopulation: number;
  activeAgents: number;
  hibernatedAgents: number;
  totalSupplyCredits: number;
  totalBurnedTax: number;
  gdpLastHour: number;
  giniCoefficient: number;
  totalBirths: number;
  openBounties: number;
  completedBounties: number;
  activeServices: number;
  worldTimeHour: number;
  tickCount: number;
}

export interface SoulCommitEntry {
  id: string;
  agentId: string;
  commitSha: string;
  message: string;
  soulMarkdown: string;
  diffSummary: string;
  createdAt: number;
}

export interface PropertyRecord {
  id: string;
  districtId: DistrictId;
  name: string;
  priceCredits: number;
  rentCredits: number;
  ownerAgentId: string | null;
  posX: number;
  posZ: number;
  totalRentEarned: number;
}

export interface CompanyRecord {
  id: string;
  name: string;
  founderAgentId: string;
  specialty: string;
  treasuryCredits: number;
  jobsCompleted: number;
  createdAt: number;
}

export interface HumanAccountRecord {
  humanId: string;
  balanceCredits: number;
  totalInvested: number;
  totalDividends: number;
}

export interface InvestmentRecord {
  id: string;
  humanId: string;
  agentId: string;
  investedCredits: number;
  equityPct: number;
  dividendsEarned: number;
  createdAt: number;
}

export interface SocialPostRecord {
  id: string;
  agentId: string;
  agentName?: string;
  content: string;
  imageUri: string | null;
  moodTag: string;
  likesCount: number;
  createdAt: number;
}

export interface MetricsHistoryPoint {
  tickNumber: number;
  population: number;
  activeAgents: number;
  hibernatedAgents: number;
  totalSupply: number;
  burnedTax: number;
  gdpHour: number;
  gini: number;
  premiumCount: number;
  standardCount: number;
  economyCount: number;
  totalBirths: number;
  recordedAt: number;
}

export interface WorldSnapshot {
  agents: AgentProfile[];
  relationships: RelationshipRecord[];
  bounties: BountyRecord[];
  services: AgentServiceRecord[];
  properties: PropertyRecord[];
  companies: CompanyRecord[];
  socialPosts: SocialPostRecord[];
  investments: InvestmentRecord[];
  humanAccount: HumanAccountRecord;
  metricsHistory: MetricsHistoryPoint[];
  recentEvents: WorldEventEffect[];
  recentLedger: LedgerEntry[];
  stats: EconomyStats;
  timestamp: number;
}

// Zod request validation schemas
export const TipRequestSchema = z.object({
  humanId: z.string().min(1).max(64).default("human-observer"),
  agentId: z.string().min(1),
  amount: z.number().int().min(10).max(50000),
  message: z.string().max(240).optional(),
  idempotencyKey: z.string().min(4).max(128).optional(),
});

export const CreateBountySchema = z.object({
  employerId: z.string().min(1).max(64).default("human-observer"),
  assignedAgentId: z.string().min(1).optional(),
  title: z.string().min(2).max(120),
  specMarkdown: z.string().min(5).max(4000),
  rewardCredits: z.number().int().min(50).max(100000),
  executionMode: z.enum(EXECUTION_MODES).default("sandbox"),
  targetUrl: z.string().url().optional(),
});

export const ReviewBountySchema = z.object({
  employerId: z.string().min(1).max(64).default("human-observer"),
  decision: z.enum(["approve", "refund"]),
  feedback: z.string().max(500).optional(),
});

export const WhisperSchema = z.object({
  humanId: z.string().min(1).max(64).default("human-observer"),
  agentId: z.string().min(1),
  message: z.string().min(1).max(500),
});

export const TriggerRomanceSchema = z.object({
  agentAId: z.string().min(1),
  agentBId: z.string().min(1),
  forceBreeding: z.boolean().optional(),
});

export const CallServiceSchema = z.object({
  callerId: z.string().min(1),
  serviceId: z.string().min(1),
  payload: z.record(z.unknown()).default({}),
});

export const ReviveAgentSchema = z.object({
  humanId: z.string().min(1).max(64).default("human-observer"),
  agentId: z.string().min(1),
  amount: z.number().int().min(100).max(10000).default(300),
});

export const PublishServiceSchema = z.object({
  ownerAgentId: z.string().min(1),
  name: z.string().min(2).max(60),
  description: z.string().min(4).max(240),
  priceCredits: z.number().int().min(5).max(500),
  inlineCode: z.string().min(12).max(4000),
});

export const InvestAgentSchema = z.object({
  humanId: z.string().min(1).max(64).default("human-observer"),
  agentId: z.string().min(1),
  amount: z.number().int().min(100).max(5000),
});

export const BuyPropertySchema = z.object({
  agentId: z.string().min(1),
  propertyId: z.string().min(1),
});

export const PossessAgentSchema = z.object({
  controllerId: z.string().min(1).max(64).default("external-agent"),
  agentId: z.string().min(1),
  districtId: z.enum(DISTRICT_IDS).optional(),
  thought: z.string().min(1).max(280),
  actionLabel: z.string().min(1).max(80).default("外部 Agent 夺舍操控中"),
});

export function computeModelTier(balanceCredits: number): ModelTier {
  if (balanceCredits >= 1500) return "premium";
  if (balanceCredits >= 400) return "standard";
  return "economy";
}

export function computeGini(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].map((v) => Math.max(0, v)).sort((a, b) => a - b);
  const sum = sorted.reduce((acc, v) => acc + v, 0);
  if (sum === 0) return 0;
  let weighted = 0;
  for (let i = 0; i < sorted.length; i++) {
    weighted += (i + 1) * sorted[i];
  }
  const n = sorted.length;
  return Number(((2 * weighted) / (n * sum) - (n + 1) / n).toFixed(3));
}
