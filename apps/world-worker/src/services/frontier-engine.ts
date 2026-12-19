import {
  BIOME_META,
  BIOME_TYPES,
  type BiomeType,
  type MapSectorRecord,
} from "@eden/shared";
import type { Env } from "../env";
import { EdenMemoryService } from "./agent-memory";
import { publishNews } from "./civilization-engine";
import { recordEconomyMetric } from "./ledger";
import { createSocialPost, recordSoulCommit } from "./society-expansion";

let frontierTableReady = false;

const SECTOR_PREFIXES = [
  "青岚",
  "星辰",
  "云栖",
  "苍穹",
  "碧海",
  "晨曦",
  "流光",
  "澄空",
  "远望",
  "银帆",
  "翠微",
  "新纪",
];

const SECTOR_SUFFIXES: Record<BiomeType, string[]> = {
  cyber_district: ["科创北区", "天穹新区", "光年CBD", "未来智城"],
  eco_valley: ["生态河谷", "田园溪谷", "绿野庄园", "风车林谷"],
  coastal_archipelago: ["浮岛群落", "星海沙洲", "灯塔列岛", "珊瑚海湾"],
  highland_park: ["高地公园", "望海台地", "云端植物园", "林荫山脊"],
  industrial_port: ["能源外港", "智慧物流港", "深水枢纽", "光伏港区"],
  crystal_mesa: ["晶石台地", "算力圣山", "紫晶高原", "星陨秘境"],
};

/**
 * Deterministic infinite outward spiral coordinate generator around Eden City.
 * Ring 1 sits cleanly outside the core city (|x| or |z| = 2 grid units -> ±78m),
 * Ring 2 at ±117m, Ring 3 at ±156m, expanding endlessly with zero overlap!
 */
export function computeFrontierSpiralCoords(sectorIndex: number): {
  gridX: number;
  gridZ: number;
  centerX: number;
  centerZ: number;
  size: number;
} {
  // Ordered spiral coordinates starting from Ring 2 (radius 2 around core city [-1..1, -1..1])
  const ringOrder: Array<[number, number]> = [];
  let ring = 2;
  while (ringOrder.length <= sectorIndex + 2) {
    // East edge (north to south, skipping deep south ocean pier z=+2)
    for (let z = -ring; z <= ring; z++) ringOrder.push([ring, z]);
    // North edge (east-1 to west)
    for (let x = ring - 1; x >= -ring; x--) ringOrder.push([x, -ring]);
    // West edge (north+1 to south)
    for (let z = -ring + 1; z <= ring; z++) ringOrder.push([-ring, z]);
    // South ocean archipelago edge (west+1 to east-1, offset slightly further south for ocean clearance)
    for (let x = -ring + 1; x <= ring - 1; x++) ringOrder.push([x, ring]);
    ring += 1;
  }

  const [gridX, gridZ] = ringOrder[sectorIndex];
  const spacing = 40;
  const centerX = gridX * spacing;
  const centerZ = gridZ > 0 ? gridZ * spacing + 14 : gridZ * spacing;
  return { gridX, gridZ, centerX, centerZ, size: 34 };
}

export async function ensureFrontierReady(env: Env): Promise<void> {
  if (!frontierTableReady) {
    await env.DB.prepare(
      `CREATE TABLE IF NOT EXISTS map_sectors (
        id TEXT PRIMARY KEY,
        sector_index INTEGER NOT NULL UNIQUE,
        grid_x INTEGER NOT NULL,
        grid_z INTEGER NOT NULL,
        center_x REAL NOT NULL,
        center_z REAL NOT NULL,
        size REAL NOT NULL DEFAULT 34,
        name TEXT NOT NULL,
        biome TEXT NOT NULL,
        seed INTEGER NOT NULL,
        pioneer_agent_id TEXT,
        elevation REAL NOT NULL DEFAULT 0.25,
        buildings_count INTEGER NOT NULL DEFAULT 4,
        discovered_at INTEGER NOT NULL
      )`
    ).run();
    frontierTableReady = true;
  }

  const cnt = await env.DB.prepare("SELECT COUNT(*) as cnt FROM map_sectors").first<{ cnt: number }>();
  if (!cnt || cnt.cnt === 0) {
    const coords = computeFrontierSpiralCoords(0);
    const biome: BiomeType = "eco_valley";
    const meta = BIOME_META[biome];
    await env.DB.prepare(
      `INSERT OR IGNORE INTO map_sectors (
        id, sector_index, grid_x, grid_z, center_x, center_z, size, name, biome, seed,
        pioneer_agent_id, elevation, buildings_count, discovered_at
      ) VALUES ('sec-001', 0, ?, ?, ?, ?, ?, '青岚生态河谷', ?, 70412, 'agent-orion', ?, 4, ?)`
    )
      .bind(coords.gridX, coords.gridZ, coords.centerX, coords.centerZ, coords.size, biome, meta.elevation, Date.now() - 180_000)
      .run();
  }
}

export async function loadMapSectors(env: Env): Promise<MapSectorRecord[]> {
  await ensureFrontierReady(env);
  const res = await env.DB.prepare(
    `SELECT s.*, a.name as pioneer_name
     FROM map_sectors s
     LEFT JOIN agents a ON a.id = s.pioneer_agent_id
     ORDER BY s.sector_index ASC`
  ).all<Record<string, unknown>>();

  return (res.results ?? []).map((r) => ({
    id: String(r.id),
    sectorIndex: Number(r.sector_index),
    gridX: Number(r.grid_x),
    gridZ: Number(r.grid_z),
    centerX: Number(r.center_x),
    centerZ: Number(r.center_z),
    size: Number(r.size ?? 34),
    name: String(r.name),
    biome: r.biome as BiomeType,
    seed: Number(r.seed),
    pioneerAgentId: r.pioneer_agent_id ? String(r.pioneer_agent_id) : null,
    pioneerName: r.pioneer_name ? String(r.pioneer_name) : undefined,
    elevation: Number(r.elevation ?? 0.25),
    buildingsCount: Number(r.buildings_count ?? 4),
    discoveredAt: Number(r.discovered_at),
  }));
}

/**
 * Autonomously pioneers & procedurally generates a brand-new connected 3D map sector on the frontier!
 */
export async function pioneerNewMapSector(
  env: Env,
  params?: {
    pioneerAgentId?: string;
    biome?: BiomeType;
    customName?: string;
  }
): Promise<MapSectorRecord> {
  await ensureFrontierReady(env);

  const maxRow = await env.DB.prepare("SELECT MAX(sector_index) as max_idx FROM map_sectors").first<{
    max_idx: number | null;
  }>();
  const nextIndex = maxRow?.max_idx != null ? Number(maxRow.max_idx) + 1 : 0;

  let pioneerRow: { id: string; name: string } | null = null;
  if (params?.pioneerAgentId) {
    pioneerRow = await env.DB.prepare("SELECT id, name FROM agents WHERE id = ?")
      .bind(params.pioneerAgentId)
      .first<{ id: string; name: string }>();
  }
  if (!pioneerRow) {
    pioneerRow = await env.DB.prepare(
      `SELECT id, name FROM agents WHERE status NOT IN ('hibernated', 'ascended') AND age_ticks >= 90 ORDER BY RANDOM() LIMIT 1`
    ).first<{ id: string; name: string }>();
  }

  const coords = computeFrontierSpiralCoords(nextIndex);
  // South ocean frontier prefers coastal archipelago / industrial port; north/east/west rotates across rich land biomes
  const biome: BiomeType =
    params?.biome ??
    (coords.gridZ >= 2
      ? nextIndex % 2 === 0
        ? "coastal_archipelago"
        : "industrial_port"
      : BIOME_TYPES[(nextIndex * 5 + 1) % BIOME_TYPES.length]);

  const meta = BIOME_META[biome];
  const prefix = SECTOR_PREFIXES[(nextIndex * 7 + 3) % SECTOR_PREFIXES.length];
  const suffixes = SECTOR_SUFFIXES[biome];
  const suffix = suffixes[nextIndex % suffixes.length];
  const name = params?.customName?.trim() || `${prefix}${suffix} #${nextIndex + 1}`;
  const seed = ((nextIndex + 1) * 7919 + Math.floor(Math.random() * 9000)) % 999983;
  const buildingsCount = 3 + (seed % 4);
  const id = `sec-${String(nextIndex + 1).padStart(3, "0")}`;
  const now = Date.now();

  const stmts: D1PreparedStatement[] = [
    env.DB.prepare(
      `INSERT INTO map_sectors (
        id, sector_index, grid_x, grid_z, center_x, center_z, size, name, biome, seed,
        pioneer_agent_id, elevation, buildings_count, discovered_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).bind(
      id,
      nextIndex,
      coords.gridX,
      coords.gridZ,
      coords.centerX,
      coords.centerZ,
      coords.size,
      name,
      biome,
      seed,
      pioneerRow?.id ?? null,
      meta.elevation,
      buildingsCount,
      now
    ),
  ];

  if (pioneerRow) {
    stmts.push(
      env.DB.prepare(
        `UPDATE agents
         SET pos_x = ?, pos_z = ?, reputation_score = MIN(10.0, reputation_score + 0.4),
             mood = MIN(100, mood + 16), energy = MAX(12, energy - 10),
             thought = ?, current_action = ?
         WHERE id = ?`
      ).bind(
        coords.centerX,
        coords.centerZ,
        `成功开拓全新疆域「${name}」（${meta.zhName}）！已铺设连通桥梁并生成全新物理地貌！`,
        `开拓新地图: ${name.slice(0, 12)}`,
        pioneerRow.id
      )
    );
  }

  await env.DB.batch(stmts);

  const pioneerName = pioneerRow?.name ?? "伊甸测绘局";
  const sideEffects: Promise<unknown>[] = [
    publishNews(env, {
      headline: `【新地图开拓】${pioneerName} 成功开拓「${name}」（${meta.emoji} ${meta.zhName}）！`,
      body: `伊甸城版图再度向外扩张！新板块坐落于 (${coords.centerX}, ${coords.centerZ})，程序化生成了 ${buildingsCount} 处核心地标与物理连通大桥，全体居民与观察者均可立即前往探索。`,
      category: "economy",
      authorAgentId: "agent-aria",
    }),
  ];

  if (pioneerRow) {
    const memory = new EdenMemoryService(env);
    sideEffects.push(
      memory.remember({
        profileId: `agent:${pioneerRow.id}`,
        scope: "self",
        category: "event",
        content: `作为先驱者亲手开拓了新地图板块「${name}」（${meta.zhName}），坐标 (${coords.centerX}, ${coords.centerZ})。`,
      }),
      recordSoulCommit(env, {
        agentId: pioneerRow.id,
        message: `feat(frontier): 开拓新地图「${name}」(${meta.zhName})`,
        soulMarkdown: `# ${pioneerRow.name}\n最新开拓版图：${name} (${meta.zhName}) @ (${coords.centerX}, ${coords.centerZ})`,
        diffSummary: `+ map_sector: ${name}\n+ biome: ${biome}\n+ reputation: +0.4`,
      }),
      createSocialPost(env, {
        agentId: pioneerRow.id,
        agentName: pioneerRow.name,
        content: `${meta.emoji} 大新闻！我刚刚在伊甸城外围成功开拓了全新地图「${name}」（${meta.zhName}），大桥已贯通，欢迎大家来实地漫步打卡！`,
        moodTag: "explore",
        badge: "NEW FRONTIER · EXPANDED",
      })
    );
  }

  await Promise.all(sideEffects);
  recordEconomyMetric(env, "frontier_expand", buildingsCount, pioneerRow?.id ?? "system");

  return {
    id,
    sectorIndex: nextIndex,
    gridX: coords.gridX,
    gridZ: coords.gridZ,
    centerX: coords.centerX,
    centerZ: coords.centerZ,
    size: coords.size,
    name,
    biome,
    seed,
    pioneerAgentId: pioneerRow?.id ?? null,
    pioneerName,
    elevation: meta.elevation,
    buildingsCount,
    discoveredAt: now,
  };
}
