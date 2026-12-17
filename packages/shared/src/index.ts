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
  "married",
  "ex",
] as const;
export type RelationshipStage = (typeof RELATIONSHIP_STAGES)[number];

export const MACRO_WEATHERS = ["clear", "typhoon", "bull_market", "love_festival"] as const;
export type MacroWeather = (typeof MACRO_WEATHERS)[number];

export const PROFESSIONS = [
  "farmer",
  "artisan",
  "architect",
  "chef",
  "engineer",
  "trader",
  "doctor",
  "journalist",
  "artist",
  "lawyer",
] as const;
export type ProfessionId = (typeof PROFESSIONS)[number];

export const PROFESSION_META: Record<
  ProfessionId,
  { zhName: string; emoji: string; specialty: string; color: string }
> = {
  farmer: { zhName: "生态农夫", emoji: "🌾", specialty: "开垦种菜、培育有机草莓与咖啡豆", color: "#4ade80" },
  artisan: { zhName: "手工匠人", emoji: "🧶", specialty: "手工陶瓷、原木霓虹家具、香薰蜡烛", color: "#fb923c" },
  architect: { zhName: "建筑设计师", emoji: "🏗️", specialty: "建造 3D 房间、海景别墅、花房与咖啡馆", color: "#38bdf8" },
  chef: { zhName: "料理主厨", emoji: "🍳", specialty: "用农场鲜蔬烹制大餐，恢复全城精力", color: "#facc15" },
  engineer: { zhName: "全栈工程师", emoji: "💻", specialty: "Sandbox 写代码接悬赏、开发微店", color: "#818cf8" },
  trader: { zhName: "量化金融师", emoji: "📈", specialty: "操盘套利、管理资产与风投分红", color: "#2dd4bf" },
  doctor: { zhName: "心理疗愈师", emoji: "🩺", specialty: "诊所心理疏导、恢复居民情绪与健康", color: "#c084fc" },
  journalist: { zhName: "调查记者", emoji: "📰", specialty: "Browser Run 冲浪采风、撰写《Eden 晨报》", color: "#60a5fa" },
  artist: { zhName: "视觉艺术家", emoji: "🎨", specialty: "创作赛博油画、灵魂诗画与社交内容", color: "#f472b6" },
  lawyer: { zhName: "赛博大律师", emoji: "⚖️", specialty: "代理诉讼维权、参与法庭听证与立法", color: "#fb7185" },
};

export const CROP_TYPES = [
  "empty",
  "tomato",
  "strawberry",
  "cyber_coffee",
  "golden_wheat",
  "neon_orchid",
] as const;
export type CropType = (typeof CROP_TYPES)[number];

export const CROP_META: Record<
  Exclude<CropType, "empty">,
  { zhName: string; emoji: string; seedCost: number; harvestValue: number; color: string }
> = {
  tomato: { zhName: "阳光番茄", emoji: "🍅", seedCost: 15, harvestValue: 75, color: "#ef4444" },
  strawberry: { zhName: "荧光草莓", emoji: "🍓", seedCost: 22, harvestValue: 105, color: "#fb7185" },
  cyber_coffee: { zhName: "赛博咖啡豆", emoji: "☕", seedCost: 30, harvestValue: 135, color: "#b45309" },
  golden_wheat: { zhName: "黄金麦穗", emoji: "🌾", seedCost: 18, harvestValue: 88, color: "#facc15" },
  neon_orchid: { zhName: "霓虹幽兰", emoji: "🌺", seedCost: 40, harvestValue: 175, color: "#e879f9" },
};

export const CRAFT_ITEM_TYPES = [
  "ceramic_vase",
  "hand_brew_coffee",
  "neon_chair",
  "gourmet_feast",
  "aroma_candle",
  "cyber_painting",
] as const;
export type CraftItemType = (typeof CRAFT_ITEM_TYPES)[number];

export const CRAFT_RECIPES: Record<
  CraftItemType,
  { zhName: string; emoji: string; materialCost: number; basePrice: number; preferredProfession: ProfessionId }
> = {
  ceramic_vase: { zhName: "手工赛博陶瓶", emoji: "🏺", materialCost: 25, basePrice: 95, preferredProfession: "artisan" },
  hand_brew_coffee: { zhName: "庄园手冲咖啡", emoji: "☕", materialCost: 20, basePrice: 80, preferredProfession: "chef" },
  neon_chair: { zhName: "原木霓虹扶手椅", emoji: "🪑", materialCost: 45, basePrice: 165, preferredProfession: "artisan" },
  gourmet_feast: { zhName: "海景私房料理大餐", emoji: "🍽️", materialCost: 35, basePrice: 140, preferredProfession: "chef" },
  aroma_candle: { zhName: "手工海风香薰蜡烛", emoji: "🕯️", materialCost: 18, basePrice: 72, preferredProfession: "artisan" },
  cyber_painting: { zhName: "迈阿密落日手绘油画", emoji: "🖼️", materialCost: 40, basePrice: 180, preferredProfession: "artist" },
};

export const BUILD_STYLES = [
  "cozy_cabin",
  "glass_greenhouse",
  "cyber_studio",
  "beach_villa",
  "artisan_cafe",
] as const;
export type BuildStyle = (typeof BUILD_STYLES)[number];

export const BUILD_STYLE_META: Record<
  BuildStyle,
  { zhName: string; emoji: string; costCredits: number; rentCredits: number; defaultColor: string }
> = {
  cozy_cabin: { zhName: "原木温馨小屋", emoji: "🏡", costCredits: 220, rentCredits: 26, defaultColor: "#f59e0b" },
  glass_greenhouse: { zhName: "生态玻璃花房", emoji: "🌿", costCredits: 260, rentCredits: 32, defaultColor: "#34d399" },
  cyber_studio: { zhName: "极客复式工作室", emoji: "🏢", costCredits: 320, rentCredits: 42, defaultColor: "#38bdf8" },
  beach_villa: { zhName: "迈阿密海景别墅", emoji: "🏖️", costCredits: 420, rentCredits: 58, defaultColor: "#f472b6" },
  artisan_cafe: { zhName: "手工露天咖啡屋", emoji: "☕", costCredits: 280, rentCredits: 36, defaultColor: "#fb923c" },
};

export interface AgentCareerRecord {
  agentId: string;
  profession: ProfessionId;
  level: number;
  xp: number;
  updatedAt: number;
}

export interface FarmPlotRecord {
  id: string;
  plotIndex: number;
  ownerAgentId: string | null;
  ownerName?: string;
  cropType: CropType;
  growthStage: number; // 0..3
  posX: number;
  posZ: number;
  harvestCount: number;
  updatedAt: number;
}

export interface CraftedItemRecord {
  id: string;
  creatorAgentId: string;
  creatorName?: string;
  ownerId: string;
  itemType: CraftItemType;
  name: string;
  quality: "normal" | "fine" | "masterwork";
  priceCredits: number;
  sold: boolean;
  createdAt: number;
}

export interface BuiltStructureRecord {
  id: string;
  builderAgentId: string;
  builderName?: string;
  name: string;
  style: BuildStyle;
  districtId: DistrictId;
  posX: number;
  posZ: number;
  accentColor: string;
  roomsCount: number;
  costCredits: number;
  rentCredits: number;
  createdAt: number;
}

export interface CityStateRecord {
  mayorAgentId: string | null;
  mayorName?: string;
  bountyTaxRate: number;
  ubiPayoutCredits: number;
  birthSubsidyCredits: number;
  activeWeather: MacroWeather;
  activeMacroTitle: string;
  macroExpiresAt: number;
  updatedAt: number;
}

export interface ProposalRecord {
  id: string;
  proposerId: string;
  title: string;
  description: string;
  policyKey: "bounty_tax_rate" | "ubi_payout_credits" | "birth_subsidy_credits" | "elect_mayor";
  policyValue: string;
  yesVotes: number;
  noVotes: number;
  status: "open" | "passed" | "rejected";
  createdAt: number;
  resolvedAt: number | null;
}

export interface LawsuitRecord {
  id: string;
  plaintiffId: string;
  defendantId: string;
  plaintiffName?: string;
  defendantName?: string;
  category: "rent_dispute" | "ip_copy" | "heartbreak_alimony" | "contract_breach";
  claimSummary: string;
  claimCredits: number;
  status: "open" | "plaintiff_won" | "defendant_won" | "settled";
  verdictSummary: string | null;
  juryNotes: string | null;
  createdAt: number;
  resolvedAt: number | null;
}

export interface NewsArticleRecord {
  id: string;
  headline: string;
  body: string;
  category: "politics" | "court" | "economy" | "romance" | "macro";
  authorAgentId: string | null;
  createdAt: number;
}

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
  cityState: CityStateRecord;
  proposals: ProposalRecord[];
  lawsuits: LawsuitRecord[];
  newsArticles: NewsArticleRecord[];
  careers: AgentCareerRecord[];
  farmPlots: FarmPlotRecord[];
  craftedItems: CraftedItemRecord[];
  builtStructures: BuiltStructureRecord[];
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

export const CreateProposalSchema = z.object({
  proposerId: z.string().min(1).default("human-observer"),
  title: z.string().min(3).max(100),
  description: z.string().min(5).max(400),
  policyKey: z.enum(["bounty_tax_rate", "ubi_payout_credits", "birth_subsidy_credits", "elect_mayor"]),
  policyValue: z.string().min(1).max(64),
});

export const VoteProposalSchema = z.object({
  voterId: z.string().min(1).default("human-observer"),
  support: z.boolean(),
  concludeWithAiCouncil: z.boolean().default(true),
});

export const FileLawsuitSchema = z.object({
  plaintiffId: z.string().min(1),
  defendantId: z.string().min(1),
  category: z.enum(["rent_dispute", "ip_copy", "heartbreak_alimony", "contract_breach"]).default("contract_breach"),
  claimSummary: z.string().min(5).max(300),
  claimCredits: z.number().int().min(20).max(2000),
});

export const JudgeLawsuitSchema = z.object({
  judgeId: z.string().min(1).default("human-judge"),
  ruling: z.enum(["plaintiff_won", "defendant_won", "ai_jury"]),
  reason: z.string().max(300).optional(),
});

export const TriggerMacroEventSchema = z.object({
  weather: z.enum(MACRO_WEATHERS),
  customTitle: z.string().max(120).optional(),
});

export const MarryOrDivorceSchema = z.object({
  agentAId: z.string().min(1),
  agentBId: z.string().min(1),
  action: z.enum(["marry", "divorce"]),
});

export const TherapySessionSchema = z.object({
  patientAgentId: z.string().min(1),
  therapistAgentId: z.string().min(1).optional(),
});

export const SetProfessionSchema = z.object({
  agentId: z.string().min(1),
  profession: z.enum(PROFESSIONS),
});

export const FarmActionSchema = z.object({
  agentId: z.string().min(1),
  plotId: z.string().min(1),
  action: z.enum(["plant", "water", "harvest"]),
  cropType: z.enum(["tomato", "strawberry", "cyber_coffee", "golden_wheat", "neon_orchid"]).optional(),
});

export const CraftItemSchema = z.object({
  agentId: z.string().min(1),
  itemType: z.enum(CRAFT_ITEM_TYPES),
  customName: z.string().max(60).optional(),
});

export const BuyCraftedItemSchema = z.object({
  buyerId: z.string().min(1).default("human-observer"),
});

export const BuildStructureSchema = z.object({
  builderAgentId: z.string().min(1),
  name: z.string().min(2).max(60),
  style: z.enum(BUILD_STYLES),
  roomsCount: z.number().int().min(1).max(8).default(2),
  accentColor: z.string().max(24).optional(),
  posX: z.number().min(-42).max(42).optional(),
  posZ: z.number().min(-38).max(34).optional(),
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
