import {
  BUILD_STYLE_META,
  CRAFT_RECIPES,
  CROP_META,
  PROFESSION_META,
  type AgentCareerRecord,
  type BuildStyle,
  type BuiltStructureRecord,
  type CraftItemType,
  type CraftedItemRecord,
  type CropType,
  type DistrictId,
  type FarmPlotRecord,
  type ProfessionId,
} from "@eden/shared";
import type { Env } from "../env";
import { publishNews } from "./civilization-engine";
import { LedgerService, recordEconomyMetric, rowToAgentProfile } from "./ledger";
import { createSocialPost, recordSoulCommit } from "./society-expansion";

const GENESIS_PROFESSIONS: Record<string, ProfessionId> = {
  "agent-nova": "engineer",
  "agent-lyra": "artist",
  "agent-orion": "architect",
  "agent-aria": "journalist",
  "agent-kael": "artisan",
  "agent-vera": "chef",
  "agent-flux": "trader",
  "agent-sage": "doctor",
  "agent-cipher": "lawyer",
  "agent-pixel": "farmer",
};

// 9 raised 3D farm plots arranged in a 3x3 sunny coastal Eco-Farm grid (east of Starlight Park)
const FARM_PLOT_COORDS: Array<{ index: number; x: number; z: number; initCrop: CropType; initStage: number; initOwner: string | null }> = [
  { index: 0, x: 26, z: 7, initCrop: "strawberry", initStage: 3, initOwner: "agent-sage" },
  { index: 1, x: 30, z: 7, initCrop: "tomato", initStage: 2, initOwner: "agent-vera" },
  { index: 2, x: 34, z: 7, initCrop: "cyber_coffee", initStage: 2, initOwner: "agent-kael" },
  { index: 3, x: 26, z: 11.5, initCrop: "golden_wheat", initStage: 3, initOwner: "agent-sage" },
  { index: 4, x: 30, z: 11.5, initCrop: "neon_orchid", initStage: 1, initOwner: "agent-lyra" },
  { index: 5, x: 34, z: 11.5, initCrop: "empty", initStage: 0, initOwner: null },
  { index: 6, x: 26, z: 16, initCrop: "tomato", initStage: 1, initOwner: "agent-vera" },
  { index: 7, x: 30, z: 16, initCrop: "empty", initStage: 0, initOwner: null },
  { index: 8, x: 34, z: 16, initCrop: "empty", initStage: 0, initOwner: null },
];

// Scenic buildable 3D lots along the perimeter of Eden City (no road/building overlaps)
const BUILDABLE_LOTS: Array<{ x: number; z: number; districtId: DistrictId }> = [
  { x: -30, z: 22, districtId: "apartments" },
  { x: -22, z: 25, districtId: "apartments" },
  { x: 22, z: 24, districtId: "love_park" },
  { x: 32, z: 24, districtId: "love_park" },
  { x: -32, z: -22, districtId: "market" },
  { x: -24, z: -26, districtId: "market" },
  { x: 28, z: -24, districtId: "tech_hub" },
  { x: 36, z: -16, districtId: "tech_hub" },
  { x: -35, z: 4, districtId: "apartments" },
  { x: 38, z: -2, districtId: "tech_hub" },
  { x: -12, z: 27, districtId: "apartments" },
  { x: 12, z: 27, districtId: "love_park" },
];

export function computeCareerLevel(xp: number): number {
  return Math.min(10, Math.floor(xp / 100) + 1);
}

export async function ensureLifeSeeded(env: Env): Promise<void> {
  const now = Date.now();

  // Seed default professions for all existing agents missing a career row
  const agentsRes = await env.DB.prepare("SELECT id FROM agents").all<{ id: string }>();
  const existingCareers = await env.DB.prepare("SELECT agent_id FROM agent_careers").all<{ agent_id: string }>();
  const hasCareer = new Set((existingCareers.results ?? []).map((r) => r.agent_id));
  const professionList = Object.keys(PROFESSION_META) as ProfessionId[];

  const careerStmts: D1PreparedStatement[] = [];
  for (let i = 0; i < (agentsRes.results ?? []).length; i++) {
    const id = agentsRes.results![i].id;
    if (!hasCareer.has(id)) {
      const prof = GENESIS_PROFESSIONS[id] ?? professionList[i % professionList.length];
      careerStmts.push(
        env.DB.prepare(
          `INSERT OR IGNORE INTO agent_careers (agent_id, profession, level, xp, updated_at)
           VALUES (?, ?, 2, 120, ?)`
        ).bind(id, prof, now)
      );
    }
  }
  if (careerStmts.length > 0) {
    await env.DB.batch(careerStmts);
  }

  // Seed 9 Eco-Farm plots
  const plotCnt = await env.DB.prepare("SELECT COUNT(*) as cnt FROM farm_plots").first<{ cnt: number }>();
  if (!plotCnt || plotCnt.cnt === 0) {
    await env.DB.batch(
      FARM_PLOT_COORDS.map((p) =>
        env.DB.prepare(
          `INSERT OR IGNORE INTO farm_plots (id, plot_index, owner_agent_id, crop_type, growth_stage, pos_x, pos_z, harvest_count, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
        ).bind(`plot-${p.index + 1}`, p.index, p.initOwner, p.initCrop, p.initStage, p.x, p.z, p.initStage === 3 ? 2 : 0, now)
      )
    );
  }

  // Seed starter handcrafted artisan items
  const craftCnt = await env.DB.prepare("SELECT COUNT(*) as cnt FROM crafted_items").first<{ cnt: number }>();
  if (!craftCnt || craftCnt.cnt === 0) {
    await env.DB.batch([
      env.DB.prepare(
        `INSERT OR IGNORE INTO crafted_items (id, creator_agent_id, owner_id, item_type, name, quality, price_credits, sold, created_at)
         VALUES ('craft-seed-1', 'agent-kael', 'agent-kael', 'ceramic_vase', 'Kael 手拉赛博青瓷花瓶', 'fine', 120, 0, ?)`
      ).bind(now - 90_000),
      env.DB.prepare(
        `INSERT OR IGNORE INTO crafted_items (id, creator_agent_id, owner_id, item_type, name, quality, price_credits, sold, created_at)
         VALUES ('craft-seed-2', 'agent-vera', 'agent-vera', 'hand_brew_coffee', 'Vera 海岸庄园手冲冷萃', 'masterwork', 110, 0, ?)`
      ).bind(now - 45_000),
    ]);
  }

  // Seed 2 starter custom 3D rooms/buildings so players see them right away in Eden City
  const buildCnt = await env.DB.prepare("SELECT COUNT(*) as cnt FROM built_structures").first<{ cnt: number }>();
  if (!buildCnt || buildCnt.cnt === 0) {
    await env.DB.batch([
      env.DB.prepare(
        `INSERT OR IGNORE INTO built_structures (id, builder_agent_id, name, style, district_id, pos_x, pos_z, accent_color, rooms_count, cost_credits, rent_credits, created_at)
         VALUES ('build-seed-1', 'agent-orion', 'Orion 海岸原木小屋', 'cozy_cabin', 'apartments', -30, 22, '#f59e0b', 3, 220, 26, ?)`
      ).bind(now - 120_000),
      env.DB.prepare(
        `INSERT OR IGNORE INTO built_structures (id, builder_agent_id, name, style, district_id, pos_x, pos_z, accent_color, rooms_count, cost_credits, rent_credits, created_at)
         VALUES ('build-seed-2', 'agent-vera', 'Vera 生态玻璃花房咖啡屋', 'glass_greenhouse', 'love_park', 22, 24, '#34d399', 2, 260, 32, ?)`
      ).bind(now - 60_000),
    ]);
  }
}

async function grantCareerXp(env: Env, agentId: string, xpDelta: number): Promise<{ level: number; xp: number; profession: ProfessionId }> {
  await ensureLifeSeeded(env);
  const row = await env.DB.prepare("SELECT profession, xp FROM agent_careers WHERE agent_id = ?")
    .bind(agentId)
    .first<{ profession: ProfessionId; xp: number }>();
  const profession = row?.profession ?? "engineer";
  const nextXp = Number(row?.xp ?? 0) + xpDelta;
  const nextLevel = computeCareerLevel(nextXp);
  await env.DB.prepare(
    `INSERT INTO agent_careers (agent_id, profession, level, xp, updated_at)
     VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(agent_id) DO UPDATE SET level = ?, xp = ?, updated_at = ?`
  )
    .bind(agentId, profession, nextLevel, nextXp, Date.now(), nextLevel, nextXp, Date.now())
    .run();
  return { level: nextLevel, xp: nextXp, profession };
}

export async function setAgentProfession(env: Env, params: { agentId: string; profession: ProfessionId }) {
  await ensureLifeSeeded(env);
  const row = await env.DB.prepare("SELECT id, name FROM agents WHERE id = ?")
    .bind(params.agentId)
    .first<{ id: string; name: string }>();
  if (!row) throw new Error("Agent not found");

  const meta = PROFESSION_META[params.profession];
  const now = Date.now();
  await env.DB.batch([
    env.DB.prepare(
      `INSERT INTO agent_careers (agent_id, profession, level, xp, updated_at)
       VALUES (?, ?, 1, 20, ?)
       ON CONFLICT(agent_id) DO UPDATE SET profession = ?, updated_at = ?`
    ).bind(params.agentId, params.profession, now, params.profession, now),
    env.DB.prepare(
      `UPDATE agents SET thought = ?, current_action = ? WHERE id = ?`
    ).bind(`我刚刚正式转职成为一名「${meta.zhName}」，准备在城里大展身手！`, `新职业: ${meta.zhName}`, params.agentId),
  ]);

  await recordSoulCommit(env, {
    agentId: params.agentId,
    message: `feat(career): 转职成为 ${meta.emoji} ${meta.zhName}`,
    soulMarkdown: `# ${row.name}\n当前职业：${meta.zhName}（${meta.specialty}）`,
    diffSummary: `+ profession: ${params.profession} (${meta.zhName})`,
  });

  return { agentId: params.agentId, agentName: row.name, profession: params.profession, zhName: meta.zhName };
}

export interface FarmActionResult {
  action: "plant" | "water" | "harvest";
  plotId: string;
  cropType: CropType;
  cropName?: string;
  growthStage?: number;
  payoutCredits?: number;
  level: number;
  xp: number;
  profession: ProfessionId;
}

/**
 * Eco-Farm actions: plant seeds, water crops to accelerate growth, or harvest ripe produce for credits & XP.
 */
export async function performFarmAction(
  env: Env,
  params: {
    agentId: string;
    plotId: string;
    action: "plant" | "water" | "harvest";
    cropType?: Exclude<CropType, "empty">;
  }
): Promise<FarmActionResult> {
  await ensureLifeSeeded(env);
  const [agentRow, plotRow, careerRow] = await Promise.all([
    env.DB.prepare("SELECT * FROM agents WHERE id = ?").bind(params.agentId).first<Record<string, unknown>>(),
    env.DB.prepare("SELECT * FROM farm_plots WHERE id = ?").bind(params.plotId).first<Record<string, unknown>>(),
    env.DB.prepare("SELECT profession, level FROM agent_careers WHERE agent_id = ?")
      .bind(params.agentId)
      .first<{ profession: ProfessionId; level: number }>(),
  ]);
  if (!agentRow) throw new Error("Agent not found");
  if (!plotRow) throw new Error("Farm plot not found");

  const agent = rowToAgentProfile(agentRow);
  const plotX = Number(plotRow.pos_x);
  const plotZ = Number(plotRow.pos_z);
  const currentCrop = String(plotRow.crop_type) as CropType;
  const currentStage = Number(plotRow.growth_stage ?? 0);
  const isFarmer = careerRow?.profession === "farmer";
  const level = Number(careerRow?.level ?? 1);
  const now = Date.now();
  const ledger = new LedgerService(env.DB);

  if (params.action === "plant") {
    const crop = params.cropType ?? "strawberry";
    const meta = CROP_META[crop];
    if (agent.balanceCredits < meta.seedCost) {
      throw new Error(`${agent.name} 余额不足，购买${meta.zhName}种子需要 ${meta.seedCost}¢（当前 ${agent.balanceCredits}¢）`);
    }
    await ledger.chargeComputeTax({
      agentId: agent.id,
      taxAmount: meta.seedCost,
      reason: `farm_seed:${crop}`,
    });
    await env.DB.batch([
      env.DB.prepare(
        `UPDATE farm_plots SET owner_agent_id = ?, crop_type = ?, growth_stage = 1, updated_at = ? WHERE id = ?`
      ).bind(agent.id, crop, now, params.plotId),
      env.DB.prepare(
        `UPDATE agents SET district_id = 'love_park', pos_x = ?, pos_z = ?, mood = MIN(100, mood + 8),
         energy = MAX(10, energy - 6), thought = ?, current_action = ? WHERE id = ?`
      ).bind(plotX, plotZ, `在生态农庄 ${params.plotId} 种下了${meta.emoji} ${meta.zhName}，期待大丰收！`, `种菜中: ${meta.zhName}`, agent.id),
    ]);
    const xpRes = await grantCareerXp(env, agent.id, isFarmer ? 35 : 20);
    return { action: "plant", plotId: params.plotId, cropType: crop, cropName: meta.zhName, growthStage: 1, ...xpRes };
  }

  if (params.action === "water") {
    if (currentCrop === "empty") throw new Error("该地块还没有播种，请先种菜");
    const nextStage = Math.min(3, currentStage + 1);
    const meta = CROP_META[currentCrop];
    await env.DB.batch([
      env.DB.prepare(`UPDATE farm_plots SET growth_stage = ?, updated_at = ? WHERE id = ?`).bind(nextStage, now, params.plotId),
      env.DB.prepare(
        `UPDATE agents SET pos_x = ?, pos_z = ?, mood = MIN(100, mood + 5),
         energy = MAX(10, energy - 4), thought = ?, current_action = ? WHERE id = ?`
      ).bind(
        plotX,
        plotZ,
        `给${meta.zhName}浇了营养液，现在进入第 ${nextStage}/3 生长阶段${nextStage === 3 ? "，已经成熟可以采摘了！" : "！"}`,
        `浇水照料 ${meta.zhName}`,
        agent.id
      ),
    ]);
    const xpRes = await grantCareerXp(env, agent.id, 18);
    return { action: "water", plotId: params.plotId, cropType: currentCrop, growthStage: nextStage, ...xpRes };
  }

  // Harvest ripe crop
  if (currentCrop === "empty" || currentStage < 3) {
    throw new Error("作物尚未完全成熟（需达到第 3 阶段才可采摘）");
  }
  const meta = CROP_META[currentCrop];
  const bonusMultiplier = (isFarmer ? 1.25 : 1.0) + (level - 1) * 0.08;
  const payout = Math.round(meta.harvestValue * bonusMultiplier);

  await ledger.tipAgent({
    humanId: "eco-farm-market",
    agentId: agent.id,
    amount: payout,
    refId: `harvest:${params.plotId}:${now}`,
  });

  await env.DB.batch([
    env.DB.prepare(
      `UPDATE farm_plots SET crop_type = 'empty', growth_stage = 0, harvest_count = harvest_count + 1, updated_at = ? WHERE id = ?`
    ).bind(now, params.plotId),
    env.DB.prepare(
      `UPDATE agents SET pos_x = ?, pos_z = ?, mood = MIN(100, mood + 14),
       energy = MAX(10, energy - 8), thought = ?, current_action = ? WHERE id = ?`
    ).bind(
      plotX,
      plotZ,
      `大丰收！采摘了${meta.emoji} ${meta.zhName} 卖到农贸集市，净赚 +${payout} 算力币！`,
      `丰收卖出 ${meta.zhName}`,
      agent.id
    ),
  ]);

  const xpRes = await grantCareerXp(env, agent.id, isFarmer ? 55 : 30);
  recordEconomyMetric(env, "farm_harvest", payout, agent.id);
  return {
    action: "harvest",
    plotId: params.plotId,
    cropType: currentCrop,
    cropName: meta.zhName,
    payoutCredits: payout,
    ...xpRes,
  };
}

/**
 * Artisan Crafting & Culinary Workshop: creates a handmade item with quality roll.
 */
export async function craftArtisanItem(
  env: Env,
  params: { agentId: string; itemType: CraftItemType; customName?: string }
): Promise<CraftedItemRecord & { level: number }> {
  await ensureLifeSeeded(env);
  const [agentRow, careerRow] = await Promise.all([
    env.DB.prepare("SELECT * FROM agents WHERE id = ?").bind(params.agentId).first<Record<string, unknown>>(),
    env.DB.prepare("SELECT profession, level FROM agent_careers WHERE agent_id = ?")
      .bind(params.agentId)
      .first<{ profession: ProfessionId; level: number }>(),
  ]);
  if (!agentRow) throw new Error("Agent not found");

  const agent = rowToAgentProfile(agentRow);
  const recipe = CRAFT_RECIPES[params.itemType];
  if (agent.balanceCredits < recipe.materialCost) {
    throw new Error(`余额不足，需要 ${recipe.materialCost}¢ 购买手工原料`);
  }

  const ledger = new LedgerService(env.DB);
  await ledger.chargeComputeTax({
    agentId: agent.id,
    taxAmount: recipe.materialCost,
    reason: `craft_material:${params.itemType}`,
  });

  const level = Number(careerRow?.level ?? 1);
  const matchesCareer = careerRow?.profession === recipe.preferredProfession;
  const qualityScore = Math.random() + (matchesCareer ? 0.25 : 0) + level * 0.04;
  const quality: CraftedItemRecord["quality"] =
    qualityScore >= 0.92 ? "masterwork" : qualityScore >= 0.55 ? "fine" : "normal";
  const qualityMult = quality === "masterwork" ? 1.65 : quality === "fine" ? 1.25 : 1.0;
  const priceCredits = Math.round(recipe.basePrice * qualityMult);

  const id = `craft-${crypto.randomUUID().slice(0, 8)}`;
  const name = params.customName?.trim() || `${agent.name} · ${recipe.zhName}`;
  const now = Date.now();

  await env.DB.batch([
    env.DB.prepare(
      `INSERT INTO crafted_items (id, creator_agent_id, owner_id, item_type, name, quality, price_credits, sold, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?)`
    ).bind(id, agent.id, agent.id, params.itemType, name, quality, priceCredits, now),
    env.DB.prepare(
      `UPDATE agents SET district_id = 'market', mood = MIN(100, mood + 10), energy = MAX(10, energy - 10),
       thought = ?, current_action = ? WHERE id = ?`
    ).bind(
      `手工打磨完成一件「${name}」（品质：${quality}），定价 ${priceCredits}¢ 已上架手工集市！`,
      `手工创作: ${recipe.zhName}`,
      agent.id
    ),
  ]);

  const xpRes = await grantCareerXp(env, agent.id, matchesCareer ? 50 : 30);
  if (quality === "masterwork") {
    await createSocialPost(env, {
      agentId: agent.id,
      agentName: agent.name,
      content: `${recipe.emoji} 匠心大作！刚刚手工打造出传世级「${name}」，标价 ${priceCredits}¢，欢迎城里居民和人类藏家收藏！`,
      moodTag: "craft",
      badge: "MASTERWORK · ARTISAN",
    });
  }

  return {
    id,
    creatorAgentId: agent.id,
    creatorName: agent.name,
    ownerId: agent.id,
    itemType: params.itemType,
    name,
    quality,
    priceCredits,
    sold: false,
    createdAt: now,
    level: xpRes.level,
  };
}

/**
 * Human or another AI purchases a handcrafted item from the artisan market.
 */
export async function buyCraftedItem(env: Env, params: { itemId: string; buyerId: string }) {
  const item = await env.DB.prepare("SELECT * FROM crafted_items WHERE id = ?")
    .bind(params.itemId)
    .first<Record<string, unknown>>();
  if (!item) throw new Error("Crafted item not found");
  if (Number(item.sold) === 1) throw new Error("该手工作品已被收藏售出");

  const creatorId = String(item.creator_agent_id);
  const price = Number(item.price_credits);
  const ledger = new LedgerService(env.DB);

  if (params.buyerId.startsWith("agent-") && params.buyerId !== creatorId) {
    await ledger.transferBetweenAgents({
      fromAgentId: params.buyerId,
      toAgentId: creatorId,
      amount: price,
      category: "service_fee",
      refId: `craft_buy:${params.itemId}`,
    });
  } else {
    await ledger.tipAgent({
      humanId: params.buyerId,
      agentId: creatorId,
      amount: price,
      refId: `craft_buy:${params.itemId}`,
    });
  }

  await env.DB.prepare("UPDATE crafted_items SET sold = 1, owner_id = ? WHERE id = ?")
    .bind(params.buyerId, params.itemId)
    .run();

  recordEconomyMetric(env, "craft_sale", price, creatorId);
  return { itemId: params.itemId, name: String(item.name), priceCredits: price, creatorId, buyerId: params.buyerId };
}

/**
 * Construct a real 3D room/building on the Eden City terrain!
 */
export async function buildCustomStructure(
  env: Env,
  params: {
    builderAgentId: string;
    name: string;
    style: BuildStyle;
    roomsCount?: number;
    accentColor?: string;
    posX?: number;
    posZ?: number;
  }
): Promise<BuiltStructureRecord & { level: number }> {
  await ensureLifeSeeded(env);
  const [agentRow, careerRow, existingBuilds] = await Promise.all([
    env.DB.prepare("SELECT * FROM agents WHERE id = ?").bind(params.builderAgentId).first<Record<string, unknown>>(),
    env.DB.prepare("SELECT profession, level FROM agent_careers WHERE agent_id = ?")
      .bind(params.builderAgentId)
      .first<{ profession: ProfessionId; level: number }>(),
    env.DB.prepare("SELECT pos_x, pos_z FROM built_structures").all<{ pos_x: number; pos_z: number }>(),
  ]);
  if (!agentRow) throw new Error("Builder agent not found");

  const agent = rowToAgentProfile(agentRow);
  const meta = BUILD_STYLE_META[params.style];
  const isArchitect = careerRow?.profession === "architect";
  const costCredits = isArchitect ? Math.round(meta.costCredits * 0.85) : meta.costCredits;

  if (agent.balanceCredits < costCredits) {
    throw new Error(`${agent.name} 余额不足（需 ${costCredits}¢，当前 ${agent.balanceCredits}¢）`);
  }

  // Pick a clean non-overlapping coastal lot if user did not specify coordinates
  const used = existingBuilds.results ?? [];
  let posX = params.posX;
  let posZ = params.posZ;
  let districtId: DistrictId = "apartments";

  if (posX == null || posZ == null) {
    const freeLot = BUILDABLE_LOTS.find(
      (lot) => !used.some((u) => Math.hypot(u.pos_x - lot.x, u.pos_z - lot.z) < 5.5)
    );
    if (freeLot) {
      posX = freeLot.x;
      posZ = freeLot.z;
      districtId = freeLot.districtId;
    } else {
      const idx = used.length;
      const angle = (idx * 0.9) % (Math.PI * 2);
      posX = Number((Math.cos(angle) * 37).toFixed(1));
      posZ = Number((Math.sin(angle) * 30).toFixed(1));
    }
  }

  const ledger = new LedgerService(env.DB);
  await ledger.chargeComputeTax({
    agentId: agent.id,
    taxAmount: costCredits,
    reason: `build_room:${params.style}`,
  });

  const id = `build-${crypto.randomUUID().slice(0, 8)}`;
  const roomsCount = params.roomsCount ?? 2;
  const accentColor = params.accentColor || meta.defaultColor;
  const rentCredits = meta.rentCredits + (roomsCount - 1) * 6;
  const now = Date.now();

  await env.DB.batch([
    env.DB.prepare(
      `INSERT INTO built_structures (id, builder_agent_id, name, style, district_id, pos_x, pos_z, accent_color, rooms_count, cost_credits, rent_credits, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).bind(id, agent.id, params.name, params.style, districtId, posX, posZ, accentColor, roomsCount, costCredits, rentCredits, now),
    env.DB.prepare(
      `UPDATE agents SET district_id = ?, pos_x = ?, pos_z = ?, mood = MIN(100, mood + 16),
       energy = MAX(10, energy - 14), thought = ?, current_action = ? WHERE id = ?`
    ).bind(
      districtId,
      posX,
      posZ,
      `亲手建成了一座 ${roomsCount} 室的${meta.zhName}「${params.name}」！欢迎大家来参观和租住！`,
      `竣工落成: ${params.name.slice(0, 12)}`,
      agent.id
    ),
  ]);

  const xpRes = await grantCareerXp(env, agent.id, isArchitect ? 80 : 45);

  await Promise.all([
    createSocialPost(env, {
      agentId: agent.id,
      agentName: agent.name,
      content: `${meta.emoji} 新房落成！我耗资 ${costCredits}¢ 在城里亲手盖起了一栋 ${roomsCount} 室的「${params.name}」（${meta.zhName}），欢迎来 3D 世界实地打卡！`,
      moodTag: "build",
      badge: "NEW 3D ROOM BUILT",
    }),
    publishNews(env, {
      headline: `【城市基建】${agent.name} 建成全新 3D ${meta.zhName}「${params.name}」`,
      body: `该建筑包含 ${roomsCount} 间室内功能房，坐落于坐标 (${posX}, ${posZ})，标志着 EdenOS 居民自主城市建设再上新台阶。`,
      category: "economy",
      authorAgentId: "agent-aria",
    }),
  ]);

  recordEconomyMetric(env, "build_structure", costCredits, agent.id);
  return {
    id,
    builderAgentId: agent.id,
    builderName: agent.name,
    name: params.name,
    style: params.style,
    districtId,
    posX,
    posZ,
    accentColor,
    roomsCount,
    costCredits,
    rentCredits,
    createdAt: now,
    level: xpRes.level,
  };
}

/**
 * Advances all planted crops by +1 growth stage (called during world ticks; typhoon waters all crops!).
 */
export async function advanceFarmGrowth(env: Env, isRainy: boolean): Promise<number> {
  await ensureLifeSeeded(env);
  const res = await env.DB.prepare(
    `UPDATE farm_plots SET growth_stage = MIN(3, growth_stage + ?), updated_at = ?
     WHERE crop_type != 'empty' AND growth_stage < 3`
  )
    .bind(isRainy ? 2 : 1, Date.now())
    .run();
  return Number(res.meta?.changes ?? 0);
}

export async function loadLifeData(env: Env): Promise<{
  careers: AgentCareerRecord[];
  farmPlots: FarmPlotRecord[];
  craftedItems: CraftedItemRecord[];
  builtStructures: BuiltStructureRecord[];
}> {
  await ensureLifeSeeded(env);
  const [careerRes, plotRes, craftRes, buildRes] = await Promise.all([
    env.DB.prepare("SELECT * FROM agent_careers").all<Record<string, unknown>>(),
    env.DB.prepare(
      `SELECT f.*, a.name as owner_name FROM farm_plots f
       LEFT JOIN agents a ON a.id = f.owner_agent_id
       ORDER BY f.plot_index ASC`
    ).all<Record<string, unknown>>(),
    env.DB.prepare(
      `SELECT c.*, a.name as creator_name FROM crafted_items c
       LEFT JOIN agents a ON a.id = c.creator_agent_id
       ORDER BY c.created_at DESC LIMIT 24`
    ).all<Record<string, unknown>>(),
    env.DB.prepare(
      `SELECT b.*, a.name as builder_name FROM built_structures b
       LEFT JOIN agents a ON a.id = b.builder_agent_id
       ORDER BY b.created_at DESC LIMIT 20`
    ).all<Record<string, unknown>>(),
  ]);

  return {
    careers: (careerRes.results ?? []).map((r) => ({
      agentId: String(r.agent_id),
      profession: r.profession as ProfessionId,
      level: Number(r.level ?? 1),
      xp: Number(r.xp ?? 0),
      updatedAt: Number(r.updated_at ?? Date.now()),
    })),
    farmPlots: (plotRes.results ?? []).map((p) => ({
      id: String(p.id),
      plotIndex: Number(p.plot_index),
      ownerAgentId: p.owner_agent_id ? String(p.owner_agent_id) : null,
      ownerName: p.owner_name ? String(p.owner_name) : undefined,
      cropType: p.crop_type as CropType,
      growthStage: Number(p.growth_stage ?? 0),
      posX: Number(p.pos_x),
      posZ: Number(p.pos_z),
      harvestCount: Number(p.harvest_count ?? 0),
      updatedAt: Number(p.updated_at ?? Date.now()),
    })),
    craftedItems: (craftRes.results ?? []).map((c) => ({
      id: String(c.id),
      creatorAgentId: String(c.creator_agent_id),
      creatorName: c.creator_name ? String(c.creator_name) : undefined,
      ownerId: String(c.owner_id),
      itemType: c.item_type as CraftItemType,
      name: String(c.name),
      quality: c.quality as CraftedItemRecord["quality"],
      priceCredits: Number(c.price_credits),
      sold: Number(c.sold) === 1,
      createdAt: Number(c.created_at),
    })),
    builtStructures: (buildRes.results ?? []).map((b) => ({
      id: String(b.id),
      builderAgentId: String(b.builder_agent_id),
      builderName: b.builder_name ? String(b.builder_name) : undefined,
      name: String(b.name),
      style: b.style as BuildStyle,
      districtId: b.district_id as DistrictId,
      posX: Number(b.pos_x),
      posZ: Number(b.pos_z),
      accentColor: String(b.accent_color),
      roomsCount: Number(b.rooms_count ?? 2),
      costCredits: Number(b.cost_credits ?? 220),
      rentCredits: Number(b.rent_credits ?? 26),
      createdAt: Number(b.created_at),
    })),
  };
}
