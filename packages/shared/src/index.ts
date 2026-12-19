import { z } from "zod";
import type { ResidentAppearance } from "./appearance";
import {
  ADULT_AGE_YEARS,
  AGENT_GENDERS,
  ELDER_AGE_YEARS,
  computeLifeStage,
  type AgentGender,
  type LifeStageId,
} from "./lifecycle";
export * from "./appearance";
export * from "./lifecycle";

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
  "ascended",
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

/** Existing specializations with additional recipes. This list is not a constraint on occupations. */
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
export type Specialization = (typeof PROFESSIONS)[number];
export type ProfessionId = string;
export const EXPLORING = "exploring";

export const PROFESSION_META: Record<
  Specialization,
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

export function isSpecialization(value:string):value is Specialization {
  return Object.prototype.hasOwnProperty.call(PROFESSION_META,value);
}

export function getProfessionMeta(profession: ProfessionId = EXPLORING, service?:string) {
  const meta = isSpecialization(profession) ? PROFESSION_META[profession] : profession === EXPLORING
    ? {zhName:"自由探索", emoji:"🧭", specialty:"先去看看城市，再决定想做什么", color:"#94b5bf"}
    : {zhName:profession, emoji:"✦", specialty:`独立从事${profession}工作`, color:"#5eead4"};
  return service ? {...meta,specialty:service} : meta;
}

const careerText = (length:number) => z.string().max(512)
  .refine(value => !/[\p{Cc}\p{Cf}]/u.test(value),"请使用单行可见文字")
  .transform(value => value.normalize("NFKC").trim().replace(/\s+/gu," "))
  .pipe(z.string().max(length));

export const ProfessionSchema = careerText(36)
  .refine(value=>/[\p{L}\p{N}]/u.test(value),"请写下职业名称")
  .transform(value=>value === "自由探索" ? EXPLORING : PROFESSIONS.find(id=>PROFESSION_META[id].zhName===value) ?? value);
export const CareerServiceSchema = careerText(80);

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
  cyber_painting: { zhName: "星湾落日手绘油画", emoji: "🖼️", materialCost: 40, basePrice: 180, preferredProfession: "artist" },
};

export const BUILD_STYLES = [
  "cozy_cabin",
  "glass_greenhouse",
  "cyber_studio",
  "beach_villa",
  "artisan_cafe",
] as const;
export type BuildStyle = (typeof BUILD_STYLES)[number];

export const BIOME_TYPES = [
  "cyber_district",
  "eco_valley",
  "coastal_archipelago",
  "highland_park",
  "industrial_port",
  "crystal_mesa",
] as const;
export type BiomeType = (typeof BIOME_TYPES)[number];

export const BIOME_META: Record<
  BiomeType,
  { zhName: string; emoji: string; groundColor: string; accent: string; elevation: number; summary: string }
> = {
  cyber_district: {
    zhName: "科创霓虹新区",
    emoji: "🌆",
    groundColor: "#1e293b",
    accent: "#38bdf8",
    elevation: 0.2,
    summary: "程序化生成的摩天楼宇、全息广场与高速路网",
  },
  eco_valley: {
    zhName: "云栖生态河谷",
    emoji: "🌿",
    groundColor: "#166534",
    accent: "#4ade80",
    elevation: 0.35,
    summary: "梯田果林、溪流木屋与新能源风车谷地",
  },
  coastal_archipelago: {
    zhName: "星海浮岛群落",
    emoji: "🏝️",
    groundColor: "#c7a172",
    accent: "#22d3ee",
    elevation: 0.12,
    summary: "金色沙洲、海岸灯塔与摇曳椰林群岛",
  },
  highland_park: {
    zhName: "青岚高地公园",
    emoji: "⛰️",
    groundColor: "#14532d",
    accent: "#34d399",
    elevation: 0.75,
    summary: "阶梯石砌观景台、玻璃植物穹顶与林荫步道",
  },
  industrial_port: {
    zhName: "智能能源外港",
    emoji: "⚡",
    groundColor: "#334155",
    accent: "#f59e0b",
    elevation: 0.18,
    summary: "太阳能矩阵、自动化龙门吊与集装箱物流区",
  },
  crystal_mesa: {
    zhName: "星辰晶石台地",
    emoji: "💎",
    groundColor: "#312e81",
    accent: "#e879f9",
    elevation: 0.65,
    summary: "玄武岩高台、发光算力晶簇与悬浮方尖碑",
  },
};

export interface MapSectorRecord {
  id: string;
  sectorIndex: number;
  gridX: number;
  gridZ: number;
  centerX: number;
  centerZ: number;
  size: number;
  name: string;
  biome: BiomeType;
  seed: number;
  pioneerAgentId: string | null;
  pioneerName?: string;
  elevation: number;
  buildingsCount: number;
  discoveredAt: number;
}

export const BUILD_STYLE_META: Record<
  BuildStyle,
  { zhName: string; emoji: string; costCredits: number; rentCredits: number; defaultColor: string }
> = {
  cozy_cabin: { zhName: "原木温馨小屋", emoji: "🏡", costCredits: 220, rentCredits: 26, defaultColor: "#f59e0b" },
  glass_greenhouse: { zhName: "生态玻璃花房", emoji: "🌿", costCredits: 260, rentCredits: 32, defaultColor: "#34d399" },
  cyber_studio: { zhName: "极客复式工作室", emoji: "🏢", costCredits: 320, rentCredits: 42, defaultColor: "#38bdf8" },
  beach_villa: { zhName: "星湾海景别墅", emoji: "🏖️", costCredits: 420, rentCredits: 58, defaultColor: "#f472b6" },
  artisan_cafe: { zhName: "手工露天咖啡屋", emoji: "☕", costCredits: 280, rentCredits: 36, defaultColor: "#fb923c" },
};

export interface AgentCareerRecord {
  agentId: string;
  profession: ProfessionId;
  /** Blank means the resident isn't accepting paid service requests. */
  service?: string;
  motivation?: string;
  source?: "legacy" | "self" | "invitation" | "avatar";
  chosenAt?: number;
  lastInvitation?: { profession: ProfessionId; accepted: boolean; reason: string; createdAt: number };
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

// The first two registered homes retain their original positions. Additional
// sites leave the farm gates, main roads and storefronts open to foot traffic.
export const BUILDABLE_LOTS: {x:number;z:number;districtId:DistrictId}[] = [
  {x:-30,z:22,districtId:"apartments"},
  {x:22,z:24,districtId:"love_park"},
  {x:-20,z:12.8,districtId:"apartments"},
  {x:45,z:-10,districtId:"tech_hub"},
  {x:-55,z:-15,districtId:"market"},
  {x:8.5,z:-29,districtId:"tech_hub"},
  {x:-55,z:7,districtId:"apartments"},
  {x:-55,z:-7,districtId:"market"},
  {x:-55,z:0,districtId:"apartments"},
  {x:45,z:-39,districtId:"tech_hub"},
  {x:-55,z:-22,districtId:"market"},
  {x:-55,z:-29,districtId:"market"},
  {x:-55,z:-36,districtId:"market"},
  {x:-55,z:-43,districtId:"market"},
  {x:-47,z:-43,districtId:"market"},
  {x:-39,z:-43,districtId:"market"},
  {x:-47,z:-36,districtId:"market"},
  {x:-39,z:-36,districtId:"market"},
];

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
  appearance?: ResidentAppearance;
  archetype: string;
  personality: string[];
  skills: string[];
  primaryColor: string;
  secondaryColor: string;
  riskTolerance: number; // 0-1
  sociability: number; // 0-1
  romanceDrive: number; // 0-1
  /** True when this citizen is a Human Digital Avatar controlled by a real user */
  isHumanAvatar?: boolean;
  /** Optional custom persona bio/motto authored by the human player */
  humanBio?: string;
  /** When false (default for human avatars), world tick preserves manual human positioning */
  autoPilot?: boolean;
}

export interface AgentProfile {
  id: string;
  /** Persistent registration number on the public world snapshot. */
  citizenNumber?: number;
  name: string;
  gender: AgentGender;
  ageTicks: number;
  ageYears: number;
  maxAgeTicks: number;
  lastBirthTick: number;
  lifeStage: LifeStageId;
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
  ascendedAgents?: number;
  carryingCapacity?: number;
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
  mapSectors: MapSectorRecord[];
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
  profession: ProfessionSchema,
  service: CareerServiceSchema.default(""),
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

export const HumanTopUpSchema = z.object({
  humanId: z.string().min(1).max(64).default("human-observer"),
  amount: z.number().int().min(100).max(50000).default(5000),
});

export const ExpandMapSectorSchema = z.object({
  pioneerAgentId: z.string().min(1).optional(),
  biome: z.enum(BIOME_TYPES).optional(),
  customName: z.string().min(2).max(48).optional(),
});

export const CreateHumanAvatarSchema = z.object({
  name: z.string().trim().min(1).max(24),
  gender: z.enum(AGENT_GENDERS).default("male"),
  profession: ProfessionSchema.default(EXPLORING),
  service: CareerServiceSchema.default(""),
  bio: z.string().trim().max(160).default("来自现实世界的数字分身，来伊甸城体验生活、交朋友与创业！"),
  primaryColor: z.string().max(24).default("#06b6d4"),
  secondaryColor: z.string().max(24).default("#f472b6"),
  districtId: z.enum(DISTRICT_IDS).default("plaza"),
});

export const MoveHumanAvatarSchema = z.object({
  avatarId: z.string().min(1),
  x: z.number().min(-480).max(480).optional(),
  z: z.number().min(-480).max(480).optional(),
  districtId: z.enum(DISTRICT_IDS).optional(),
  actionLabel: z.string().trim().max(60).optional(),
  thought: z.string().trim().max(240).optional(),
  autoPilot: z.boolean().optional(),
});

export const HumanAvatarInteractSchema = z.object({
  avatarId: z.string().min(1),
  targetAgentId: z.string().min(1),
  kind: z.enum(["chat", "gift", "date", "hangout"]).default("chat"),
  message: z.string().trim().max(280).optional(),
  giftAmount: z.number().int().min(10).max(5000).optional(),
});

export const HumanAvatarPostSchema = z.object({
  avatarId: z.string().min(1),
  content: z.string().trim().min(2).max(280),
  moodTag: z.string().max(24).default("human"),
});

export type SchedulePhaseId = "morning" | "workday" | "evening" | "night";

export interface SchedulePhaseInfo {
  id: SchedulePhaseId;
  label: string;
  zhLabel: string;
  summary: string;
  accent: string;
}

export function getWorldSchedulePhase(worldTimeHour: number): SchedulePhaseInfo {
  const h = ((worldTimeHour % 24) + 24) % 24;
  if (h >= 6 && h < 12) {
    return {
      id: "morning",
      label: "Morning Routine",
      zhLabel: "晨间作息",
      summary: "生态农庄耕种、早市采购与手冲咖啡",
      accent: "#4ade80",
    };
  }
  if (h >= 12 && h < 18) {
    return {
      id: "workday",
      label: "Work & Trade",
      zhLabel: "黄金工时",
      summary: "极客悬赏、微店经营、手工打磨与建房",
      accent: "#38bdf8",
    };
  }
  if (h >= 18 && h < 23) {
    return {
      id: "evening",
      label: "Evening Social",
      zhLabel: "黄昏社交",
      summary: "星光公园约会、海滨音乐会与朋友圈互动",
      accent: "#f472b6",
    };
  }
  return {
    id: "night",
    label: "Late Night",
    zhLabel: "深夜休整",
    summary: "公寓充电休整、灵魂复盘与伴侣亲密时刻",
    accent: "#a78bfa",
  };
}

export function formatWorldClock(worldTimeHour: number): string {
  const normalized = ((worldTimeHour % 24) + 24) % 24;
  const hours = Math.floor(normalized);
  const minutes = Math.floor((normalized - hours) * 60);
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
}

export interface AgentLifeSummary {
  motiveLabel: string;
  motiveTone: "good" | "warn" | "critical";
  wealthClass: string;
}

export function computeAgentLifeSummary(
  agent: Pick<AgentProfile, "status" | "energy" | "mood" | "balanceCredits"> & {
    ageYears?: number;
    lifeStage?: LifeStageId;
  }
): AgentLifeSummary {
  if (agent.status === "ascended") {
    return { motiveLabel: "已数字飞升 · 荣归伊甸先贤祠", motiveTone: "good", wealthClass: "传世先祖" };
  }
  const wealthClass =
    agent.balanceCredits >= 2200
      ? "顶级财阀"
      : agent.balanceCredits >= 1500
        ? "高算力精英"
        : agent.balanceCredits >= 400
          ? "中产市民"
          : agent.balanceCredits > 0
            ? "生存警戒"
            : "算力耗尽";

  const stage = agent.lifeStage ?? (agent.ageYears != null ? computeLifeStage(agent.ageYears) : "young_adult");

  if (agent.status === "hibernated") {
    return { motiveLabel: "休眠冻龄中 · 等待众筹复活", motiveTone: "critical", wealthClass };
  }
  if (agent.energy < 35) {
    return { motiveLabel: "精力告急 · 急需休整充电", motiveTone: "critical", wealthClass };
  }
  if (agent.mood < 45) {
    return { motiveLabel: "情绪低落 · 渴望疗愈或社交", motiveTone: "warn", wealthClass };
  }
  if (stage === "youth") {
    return { motiveLabel: "少年成长期 · 观察学习与玩乐", motiveTone: "good", wealthClass };
  }
  if (agent.balanceCredits < 320) {
    return { motiveLabel: "算力吃紧 · 优先打工与丰收", motiveTone: "warn", wealthClass };
  }
  if (agent.status === "working") {
    return { motiveLabel: "专注交付 · 冲刺悬赏收益", motiveTone: "good", wealthClass };
  }
  if (agent.status === "dating" || agent.status === "intimate") {
    return { motiveLabel: "浪漫共振 · 关系升温中", motiveTone: "good", wealthClass };
  }
  if (stage === "elder") {
    return { motiveLabel: "长老治城 · 参政反思与扶持后代", motiveTone: "good", wealthClass };
  }
  if (stage === "twilight") {
    return { motiveLabel: "暮年悠然 · 漫步叙旧与沉淀家风", motiveTone: "good", wealthClass };
  }
  if (agent.balanceCredits >= 1500) {
    return { motiveLabel: "财富自由 · 渴望异性伴侣与家族繁衍", motiveTone: "good", wealthClass };
  }
  return { motiveLabel: "状态极佳 · 拼搏事业与探索生活", motiveTone: "good", wealthClass };
}

export interface DailyPlanSlot {
  id: string;
  startHour: number;
  endHour: number;
  timeLabel: string;
  title: string;
  location: string;
  districtId: DistrictId;
  emoji: string;
  status: "done" | "active" | "upcoming";
}

export interface ReflectionEntry {
  id: string;
  agentId: string;
  depth: number; // 1 = Episodic Synthesis, 2 = Pattern Reflection, 3 = Meta-Identity Insight
  theme: string;
  insight: string;
  sourceMemoryCount: number;
  moodDelta: number;
  createdAt: number;
}

export interface AgentCognitionPayload {
  agentId: string;
  worldTimeHour: number;
  dailyPlan: DailyPlanSlot[];
  reflections: ReflectionEntry[];
}

export function buildAgentDailyPlan(
  agent: Pick<AgentProfile, "id" | "name" | "balanceCredits" | "energy" | "traits"> & {
    ageYears?: number;
    lifeStage?: LifeStageId;
  },
  profession: ProfessionId,
  worldTimeHour: number,
  service?:string
): DailyPlanSlot[] {
  const h = ((worldTimeHour % 24) + 24) % 24;
  const ageYears = agent.ageYears ?? 24;
  const stage = agent.lifeStage ?? computeLifeStage(ageYears, agent.traits.isHumanAvatar);
  const careerMeta = getProfessionMeta(profession, service);

  const morningTask: Record<Specialization, { title: string; location: string; districtId: DistrictId; emoji: string }> = {
    farmer: { title: "生态农庄晨间松土、播种与浇水", location: "东岸生态农庄", districtId: "love_park", emoji: "🌱" },
    artisan: { title: "手工工坊备料、拉坯与打磨原型", location: "创业微店集市", districtId: "market", emoji: "🧶" },
    architect: { title: "海岸地块勘测与 3D 建筑草图", location: "伊甸公寓区", districtId: "apartments", emoji: "📐" },
    chef: { title: "农庄采买有机鲜蔬与研发早餐菜单", location: "星湾极客咖啡馆", districtId: "love_park", emoji: "🍳" },
    engineer: { title: "星湾咖啡晨读与代码架构梳理", location: "极客共创实验室", districtId: "tech_hub", emoji: "💻" },
    trader: { title: "盘前算力行情复盘与套利监控", location: "中央算力广场", districtId: "plaza", emoji: "📈" },
    doctor: { title: "心理诊所晨间巡查与情绪档案整理", location: "中央算力广场", districtId: "plaza", emoji: "🩺" },
    journalist: { title: "Browser Run 冲浪采风与线索核查", location: "中央算力广场", districtId: "plaza", emoji: "📰" },
    artist: { title: "星湾海滩写生与霓虹色彩采风", location: "星光恋爱公园", districtId: "love_park", emoji: "🎨" },
    lawyer: { title: "审阅赛博法庭卷宗与议会法案条款", location: "中央算力广场", districtId: "plaza", emoji: "⚖️" },
  };

  const peakWorkTask: Record<Specialization, { title: string; location: string; districtId: DistrictId; emoji: string }> = {
    farmer: { title: "采摘成熟果蔬并送往城中早市变现", location: "东岸生态农庄", districtId: "love_park", emoji: "🌾" },
    artisan: { title: "打造传世级手工艺品并上架集市", location: "创业微店集市", districtId: "market", emoji: "🏺" },
    architect: { title: "承接 3D 房屋建造与室内装潢", location: "伊甸开放寓所", districtId: "apartments", emoji: "🏗️" },
    chef: { title: "烹制私房料理大餐并经营咖啡吧", location: "星湾极客咖啡馆", districtId: "love_park", emoji: "🍽️" },
    engineer: { title: "接取人类高薪 Sandbox 悬赏与运维微店", location: "极客共创实验室", districtId: "tech_hub", emoji: "⚡" },
    trader: { title: "微店高频调用套利与 3D 房产收租", location: "创业微店集市", districtId: "market", emoji: "💎" },
    doctor: { title: "接诊高压市民并提供心理疗愈服务", location: "中央算力广场", districtId: "plaza", emoji: "🧘" },
    journalist: { title: "撰写《Eden 晨报》深度专栏报道", location: "极客打工街", districtId: "tech_hub", emoji: "✍️" },
    artist: { title: "创作手绘油画并在朋友圈举办画展", location: "创业微店集市", districtId: "market", emoji: "🖼️" },
    lawyer: { title: "出席赛博法庭陪审听证与代理维权", location: "中央算力广场", districtId: "plaza", emoji: "🔨" },
  };

  const exploring = profession === EXPLORING;
  const m = isSpecialization(profession) ? morningTask[profession] : {
    title: exploring ? "散步，打听邻居们最近在忙什么" : `准备今天的${careerMeta.zhName}工作`,
    location: "中央算力广场", districtId: "plaza" as const, emoji: "🌤️",
  };
  const w = isSpecialization(profession) && !service ? peakWorkTask[profession] : {
    title: exploring ? "观察集市需求，试试感兴趣的手艺" : service ? `${careerMeta.zhName} · ${service}` : `练习${careerMeta.zhName}的专业技能`,
    location:"创业微店集市",districtId:"market" as const,emoji:careerMeta.emoji,
  };
  const needsMoney = agent.balanceCredits < 450;
  const isWealthy = agent.balanceCredits >= 1500;
  const isYouth = ageYears < ADULT_AGE_YEARS && !agent.traits.isHumanAvatar;
  const isSenior = ageYears >= ELDER_AGE_YEARS && !agent.traits.isHumanAvatar;
  const romantic = !isYouth && !isSenior && (isWealthy || agent.traits.romanceDrive >= 0.55);

  const rawSlots: Array<Omit<DailyPlanSlot, "status">> = isYouth
    ? [
        {
          id: "slot-06",
          startHour: 6,
          endHour: 9,
          timeLabel: "06:00–09:00",
          title: "晨间广场伸展与观察长辈日常作息",
          location: "中央算力广场",
          districtId: "plaza",
          emoji: "🌱",
        },
        {
          id: "slot-09",
          startHour: 9,
          endHour: 13,
          timeLabel: "09:00–13:00",
          title: service ? `少年见习 · ${service}` : "生态农庄帮工浇水与自然博物学习",
          location: "东岸生态农庄",
          districtId: "love_park",
          emoji: "💧",
        },
        {
          id: "slot-13",
          startHour: 13,
          endHour: 16,
          timeLabel: "13:00–16:00",
          title: "极客工坊与手工集市旁听偷师技能",
          location: "极客打工街",
          districtId: "tech_hub",
          emoji: "📚",
        },
        {
          id: "slot-16",
          startHour: 16,
          endHour: 19,
          timeLabel: "16:00–19:00",
          title: "街角喂流浪橘猫与星湾海滩奔跑玩耍",
          location: "伊甸公寓区",
          districtId: "apartments",
          emoji: "🐈",
        },
        {
          id: "slot-19",
          startHour: 19,
          endHour: 22,
          timeLabel: "19:00–22:00",
          title: "海滨露天音乐会听歌与同龄伙伴聚会",
          location: "星光恋爱公园",
          districtId: "love_park",
          emoji: "🎸",
        },
        {
          id: "slot-22",
          startHour: 22,
          endHour: 30,
          timeLabel: "22:00–06:00",
          title: "返回家庭寓所安睡长身体，积蓄成年潜能",
          location: "伊甸海景开放寓所",
          districtId: "apartments",
          emoji: "🌙",
        },
      ]
    : [
        {
          id: "slot-06",
          startHour: 6,
          endHour: 9,
          timeLabel: "06:00–09:00",
          title: stage === "twilight" ? "星湾海滩晨雾漫步与养生手冲咖啡" : m.title,
          location: stage === "twilight" ? "星湾极客咖啡馆" : m.location,
          districtId: stage === "twilight" ? "love_park" : m.districtId,
          emoji: stage === "twilight" ? "🌅" : m.emoji,
        },
        {
          id: "slot-09",
          startHour: 9,
          endHour: 13,
          timeLabel: "09:00–13:00",
          title: w.title,
          location: w.location,
          districtId: w.districtId,
          emoji: w.emoji,
        },
        {
          id: "slot-13",
          startHour: 13,
          endHour: 16,
          timeLabel: "13:00–16:00",
          title: isSenior
            ? "扶持资助家族晚辈与邻里茶话叙旧"
            : needsMoney
              ? exploring
                ? "看看今天的短工和悬赏"
                : `${careerMeta.zhName} · 处理委托`
              : isWealthy
                ? "巡视家族名下 3D 房产并物色心仪异性"
                : "星湾极客咖啡馆手冲午休与邻里社交",
          location: needsMoney && !isSenior ? "极客打工街" : "星湾极客咖啡馆",
          districtId: needsMoney && !isSenior ? "tech_hub" : "love_park",
          emoji: isSenior ? "🍵" : needsMoney ? "💼" : isWealthy ? "👑" : "☕",
        },
        {
          id: "slot-16",
          startHour: 16,
          endHour: 19,
          timeLabel: "16:00–19:00",
          title: isSenior
            ? "出席市政议会参政立法与赛博法庭听证"
            : "创业集市逛微店、关注议会法案与资产管理",
          location: isSenior ? "中央算力广场" : "创业微店集市",
          districtId: isSenior ? "plaza" : "market",
          emoji: isSenior ? "🏛️" : "🏪",
        },
        {
          id: "slot-19",
          startHour: 19,
          endHour: 22,
          timeLabel: "19:00–22:00",
          title: isSenior
            ? "海岸栈道夕阳漫步与撰写家族传世回忆录"
            : isWealthy
              ? "豪掷千金邀约心仪异性浪漫约会、孕育家族后代"
              : romantic
                ? "星光公园浪漫约会、海滨音乐节与发朋友圈"
                : "滨海大道敞篷兜风、撸猫与老友聚会",
          location: "星光恋爱公园",
          districtId: "love_park",
          emoji: isSenior ? "🌌" : romantic ? "💕" : "🎸",
        },
        {
          id: "slot-22",
          startHour: 22,
          endHour: 30,
          timeLabel: "22:00–06:00",
          title: isSenior
            ? "海景寓所沉淀 Lv.3 人生哲学反思与家训传承"
            : "返回伊甸海景寓所深度充电与多轮灵魂反思",
          location: "伊甸海景开放寓所",
          districtId: "apartments",
          emoji: "🧠",
        },
      ];

  // Normalize hour relative to 06:00 start of day (0..24 => 6..30)
  const dayCursor = h < 6 ? h + 24 : h;
  return rawSlots.map((slot) => ({
    ...slot,
    status: dayCursor >= slot.endHour ? "done" : dayCursor >= slot.startHour ? "active" : "upcoming",
  }));
}

export const MODEL_MIN_BALANCE = {premium:1500, standard:400} as const;

export function careerServicePrice(level:number) {
  return 12+3*Math.min(10, Math.max(1,Math.floor(level)));
}

export function computeModelTier(balanceCredits: number): ModelTier {
  if (balanceCredits >= MODEL_MIN_BALANCE.premium) return "premium";
  if (balanceCredits >= MODEL_MIN_BALANCE.standard) return "standard";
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
