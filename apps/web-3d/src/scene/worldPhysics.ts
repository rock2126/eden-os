import type { BuiltStructureRecord, FarmPlotRecord, MacroWeather, MapSectorRecord } from "@eden/shared";

export interface BuildingSpec {
  x: number;
  z: number;
  w: number;
  h: number;
  d: number;
  theme: "cyan" | "pink" | "amber";
  neon: string;
  hasHelipad?: boolean;
}

export interface AabbCollider {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

/**
 * Single source of truth for Eden City skyline buildings (visuals + solid physics colliders).
 */
export const SKYLINE_BUILDINGS: BuildingSpec[] = [
  // Tech Hub Northeast Towers
  { x: 28, z: -22, w: 6.8, h: 26, d: 6.8, theme: "cyan", neon: "#22d3ee" },
  { x: 36, z: -15, w: 7.4, h: 34, d: 7.4, theme: "cyan", neon: "#38bdf8", hasHelipad: true },
  { x: 17, z: -28, w: 6.4, h: 24, d: 6.0, theme: "cyan", neon: "#0ea5e9" },
  { x: 38, z: -28, w: 8.4, h: 42, d: 8.0, theme: "cyan", neon: "#38bdf8", hasHelipad: true },

  // Dynamic Market Northwest Towers
  { x: -29, z: -21, w: 7.0, h: 28, d: 7.0, theme: "amber", neon: "#f59e0b" },
  { x: -35, z: -10, w: 7.4, h: 36, d: 7.2, theme: "amber", neon: "#fbbf24", hasHelipad: true },
  { x: -28, z: -2, w: 6.0, h: 21, d: 6.0, theme: "pink", neon: "#f59e0b" },
  { x: -16, z: -28, w: 6.6, h: 23, d: 6.2, theme: "amber", neon: "#34d399" },
  { x: -39, z: -26, w: 8.8, h: 44, d: 8.2, theme: "amber", neon: "#f59e0b" },

  // Starlight Beachfront Southwest Art Deco Hotels
  { x: -29, z: 12, w: 6.8, h: 24, d: 6.8, theme: "pink", neon: "#f472b6" },
  { x: -31, z: 22, w: 7.2, h: 30, d: 6.6, theme: "cyan", neon: "#ec4899" },
  { x: -20, z: 24, w: 5.8, h: 17, d: 5.6, theme: "pink", neon: "#f472b6" },

  // South Central Oceanfront Boutique Tower
  { x: 12, z: 24, w: 6.2, h: 19, d: 5.8, theme: "pink", neon: "#e879f9" },

  // Far North Downtown Financial Skyline Backdrop
  { x: -12, z: -39, w: 8.4, h: 46, d: 8.2, theme: "cyan", neon: "#38bdf8", hasHelipad: true },
  { x: 0, z: -43, w: 9.6, h: 58, d: 9.2, theme: "pink", neon: "#a855f7", hasHelipad: true },
  { x: 13, z: -39, w: 8.2, h: 48, d: 8.0, theme: "amber", neon: "#22d3ee" },
  { x: -25, z: -37, w: 7.8, h: 38, d: 7.6, theme: "amber", neon: "#f59e0b" },
  { x: 25, z: -37, w: 7.8, h: 40, d: 7.6, theme: "cyan", neon: "#38bdf8" },
];

export interface EnterableInteriorSpec {
  id: string;
  name: string;
  zhName: string;
  accent: string;
  cx: number;
  cz: number;
  w: number;
  d: number;
  h: number;
  doorWidth: number;
  doorPos: [number, number];
}

/**
 * 3 Furnished Open-Door Walkable Interiors in Eden City:
 * Front south walls have a 2.5m wide open doorway so players can walk seamlessly indoors!
 */
export const ENTERABLE_INTERIORS: EnterableInteriorSpec[] = [
  {
    id: "interior-cafe",
    name: "Starlight Cyber Cafe",
    zhName: "星湾极客咖啡馆",
    accent: "#fb923c",
    cx: -11,
    cz: 13.5,
    w: 7.4,
    d: 6.2,
    h: 3.6,
    doorWidth: 2.6,
    doorPos: [-11, 17.8],
  },
  {
    id: "interior-residence",
    name: "Eden Coastal Residence",
    zhName: "伊甸海景开放寓所",
    accent: "#f472b6",
    cx: 10.5,
    cz: 13.5,
    w: 7.6,
    d: 6.4,
    h: 3.8,
    doorWidth: 2.6,
    doorPos: [10.5, 17.9],
  },
  {
    id: "interior-lab",
    name: "Geek Co-Working Lab",
    zhName: "极客共创实验室",
    accent: "#38bdf8",
    cx: 12,
    cz: -12,
    w: 7.6,
    d: 6.4,
    h: 3.9,
    doorWidth: 2.6,
    doorPos: [12, -7.6],
  },
];

function buildHollowWallColliders(spec: EnterableInteriorSpec): AabbCollider[] {
  const t = 0.28;
  const hw = spec.w / 2;
  const hd = spec.d / 2;
  const wingW = (spec.w - spec.doorWidth) / 2;
  return [
    // North (back) wall
    { minX: spec.cx - hw, maxX: spec.cx + hw, minZ: spec.cz - hd - t / 2, maxZ: spec.cz - hd + t / 2 },
    // West (left) wall
    { minX: spec.cx - hw - t / 2, maxX: spec.cx - hw + t / 2, minZ: spec.cz - hd, maxZ: spec.cz + hd },
    // East (right) wall
    { minX: spec.cx + hw - t / 2, maxX: spec.cx + hw + t / 2, minZ: spec.cz - hd, maxZ: spec.cz + hd },
    // South front-left door wing
    { minX: spec.cx - hw, maxX: spec.cx - hw + wingW, minZ: spec.cz + hd - t / 2, maxZ: spec.cz + hd + t / 2 },
    // South front-right door wing
    { minX: spec.cx + hw - wingW, maxX: spec.cx + hw, minZ: spec.cz + hd - t / 2, maxZ: spec.cz + hd + t / 2 },
  ];
}

export function getActiveInterior(x: number, z: number): EnterableInteriorSpec | null {
  for (const b of ENTERABLE_INTERIORS) {
    if (Math.abs(x - b.cx) <= b.w / 2 - 0.15 && Math.abs(z - b.cz) <= b.d / 2 - 0.15) {
      return b;
    }
  }
  return null;
}

/**
 * Static world solid AABB colliders (skyscraper podiums, countryside barn, pickup truck, harbor containers, hollow interior walls).
 */
export const STATIC_COLLIDERS: AabbCollider[] = [
  ...SKYLINE_BUILDINGS.map((b) => ({
    minX: b.x - (b.w + 1.1) / 2,
    maxX: b.x + (b.w + 1.1) / 2,
    minZ: b.z - (b.d + 1.1) / 2,
    maxZ: b.z + (b.d + 1.1) / 2,
  })),
  ...ENTERABLE_INTERIORS.flatMap(buildHollowWallColliders),
  // East Countryside Red Barn + Windmill Silo
  { minX: 41.5 - 2.35, maxX: 41.5 + 2.35, minZ: 11.5 - 2.65, maxZ: 11.5 + 2.65 },
  { minX: 44.7 - 1.1, maxX: 44.7 + 1.1, minZ: 10.3 - 1.1, maxZ: 10.3 + 1.1 },
  // Parked Rural Harvest Pickup Truck
  { minX: 35.0, maxX: 37.6, minZ: 17.0, maxZ: 20.6 },
  // Harbor Container Stacks
  { minX: -49.5, maxX: -43.0, minZ: 23.2, maxZ: 34.8 },
];

export const GRAVITY = -24.0; // m/s^2 tuned for crisp responsive human jump feel
export const JUMP_VELOCITY = 8.8; // m/s (~1.61m jump apex)
export const WORLD_BOUNDS = { minX: -375, maxX: 375, minZ: -325, maxZ: 275 };

const SOUTHERN_ISLAND_LAND = [
  { x: 6, z: 185, r: 32, h: 1.65 },
  { x: -92, z: 165, r: 26, h: 1.5 },
  { x: 112, z: 155, r: 28, h: 1.55 },
  { x: -165, z: 235, r: 34, h: 1.8 },
  { x: 170, z: 245, r: 32, h: 1.75 },
];

export function isOnOpenWorldLand(x: number, z: number): { land: boolean; height: number } {
  // Western Cable-Stayed Suspension Bridge Deck (x: -235..-52, z: 13.4..22.6)
  if (x >= -235 && x <= -52 && z >= 13.4 && z <= 22.6) {
    return { land: true, height: 2.95 };
  }
  // Western Deep-Sea Industrial Archipelago
  if (x >= -382 && x <= -228 && z >= -70 && z <= 94) {
    return { land: true, height: 0.8 };
  }
  // South Ocean Causeway connecting Starlight Pier to Lighthouse Island
  if (x >= 3.2 && x <= 8.8 && z >= 42.6 && z <= 185) {
    return { land: true, height: z <= 63 ? 0.58 : 0.88 };
  }
  // Southern Tropical Coral Atolls
  for (const isl of SOUTHERN_ISLAND_LAND) {
    if (Math.hypot(x - isl.x, z - isl.z) <= isl.r) {
      return { land: true, height: isl.h };
    }
  }
  // Vast Northern Continental Foothills & Alpine Expressway
  if (z <= -48 && x >= -360 && x <= 360 && z >= -340) {
    return { land: true, height: 0.14 };
  }
  // Vast Eastern Sunlit Meadowlands & Windmill Plains
  if (x >= 48 && x <= 380 && z >= -128 && z <= 92) {
    return { land: true, height: 0.14 };
  }
  return { land: false, height: 0 };
}

/**
 * Physical ground surface elevation at (x, z):
 * - Ocean Wooden Pier Deck (x in [3.8, 8.2], z in [42.6, 63.0]): 0.58m
 * - Central Plaza Raised Crystal Dais (r < 6.4 around 0,0): 0.30m
 * - Eco-Farm Raised Wooden Beds: 0.36m
 * - Sandy Starlight Beach Slope (z > 34): gently slopes down toward the shoreline
 */
export function getActiveMapSector(x: number, z: number, mapSectors?: MapSectorRecord[]): MapSectorRecord | null {
  if (!mapSectors || mapSectors.length === 0) return null;
  for (const s of mapSectors) {
    const half = s.size / 2;
    if (Math.abs(x - s.centerX) <= half && Math.abs(z - s.centerZ) <= half) {
      return s;
    }
  }
  return null;
}

/**
 * Computes the straight physical connector bridge linking a newly pioneered MapSector back toward Eden City core.
 */
export function getSectorBridgeGeometry(sector: MapSectorRecord): {
  midX: number;
  midZ: number;
  length: number;
  angleY: number;
  elevation: number;
  startX: number;
  startZ: number;
  endX: number;
  endZ: number;
} {
  // Clamp anchor point on core city perimeter ([-46..48], [-37..44])
  const anchorX = Math.max(-44, Math.min(46, sector.centerX));
  const anchorZ = Math.max(-35, Math.min(42, sector.centerZ));
  const dx = sector.centerX - anchorX;
  const dz = sector.centerZ - anchorZ;
  const fullDist = Math.hypot(dx, dz);
  const ux = fullDist > 0.01 ? dx / fullDist : 1;
  const uz = fullDist > 0.01 ? dz / fullDist : 0;
  const endX = sector.centerX - ux * (sector.size * 0.44);
  const endZ = sector.centerZ - uz * (sector.size * 0.44);
  const segDx = endX - anchorX;
  const segDz = endZ - anchorZ;
  const length = Math.max(6, Math.hypot(segDx, segDz) + 4);
  return {
    midX: (anchorX + endX) / 2,
    midZ: (anchorZ + endZ) / 2,
    length,
    angleY: Math.atan2(segDx, segDz),
    elevation: Math.max(0.18, sector.elevation * 0.85),
    startX: anchorX,
    startZ: anchorZ,
    endX,
    endZ,
  };
}

function isPointOnBridge(x: number, z: number, sector: MapSectorRecord): { on: boolean; height: number } {
  const b = getSectorBridgeGeometry(sector);
  const vx = b.endX - b.startX;
  const vz = b.endZ - b.startZ;
  const lenSq = vx * vx + vz * vz;
  if (lenSq < 1) return { on: false, height: 0 };
  const t = ((x - b.startX) * vx + (z - b.startZ) * vz) / lenSq;
  if (t < -0.05 || t > 1.05) return { on: false, height: 0 };
  const projX = b.startX + t * vx;
  const projZ = b.startZ + t * vz;
  const lateral = Math.hypot(x - projX, z - projZ);
  if (lateral <= 3.1) {
    return { on: true, height: Math.max(0.12, b.elevation * Math.min(1, Math.max(0, t))) };
  }
  return { on: false, height: 0 };
}

export function getGroundHeight(
  x: number,
  z: number,
  farmPlots?: FarmPlotRecord[],
  mapSectors?: MapSectorRecord[]
): number {
  // Inside one of the 3 walkable furnished interiors: raised hardwood/tile slab
  if (getActiveInterior(x, z)) {
    return 0.14;
  }

  // Newly pioneered procedural map sectors & connecting highway bridges
  if (mapSectors && mapSectors.length > 0) {
    const sector = getActiveMapSector(x, z, mapSectors);
    if (sector) return sector.elevation;
    for (const s of mapSectors) {
      const bridge = isPointOnBridge(x, z, s);
      if (bridge.on) return bridge.height;
    }
  }

  // Open-World Continents, Cable-Stayed Bridge, Ocean Causeway & Tropical Islands
  const openLand = isOnOpenWorldLand(x, z);
  if (openLand.land) {
    return openLand.height;
  }

  // Starlight Wooden Pier extending over the ocean
  if (x >= 3.8 && x <= 8.2 && z >= 42.6 && z <= 63.0) {
    return 0.58;
  }

  // Central Compute Plaza stepped circular platform
  const rPlaza = Math.hypot(x, z);
  if (rPlaza <= 6.35) {
    return 0.3;
  }

  // Raised wooden farm beds in East Countryside
  if (farmPlots && x > 23 && x < 37 && z > 4 && z < 19) {
    for (const p of farmPlots) {
      if (Math.abs(x - p.posX) <= 1.55 && Math.abs(z - p.posZ) <= 1.55) {
        return 0.36;
      }
    }
  }

  // Gentle coastal sandy beach descent toward shoreline
  if (z > 33 && z <= 47) {
    const t = Math.min(1, (z - 33) / 14);
    return -0.05 - t * 0.22;
  }

  return 0.0;
}

/**
 * Smooth circle-vs-AABB sliding collision solver + shoreline buoyancy boundary.
 * Ensures players and AI residents smoothly slide along walls instead of ghosting through solid structures.
 */
export function resolveHorizontalCollision(
  x: number,
  z: number,
  radius: number,
  builtStructures?: BuiltStructureRecord[],
  mapSectors?: MapSectorRecord[]
): { x: number; z: number; collided: boolean } {
  // Dynamically expand outer walkable bounds as AI pioneers unlock new frontier sectors!
  let minX = WORLD_BOUNDS.minX;
  let maxX = WORLD_BOUNDS.maxX;
  let minZ = WORLD_BOUNDS.minZ;
  let maxZ = WORLD_BOUNDS.maxZ;
  if (mapSectors) {
    for (const s of mapSectors) {
      const half = s.size / 2 + 2;
      minX = Math.min(minX, s.centerX - half);
      maxX = Math.max(maxX, s.centerX + half);
      minZ = Math.min(minZ, s.centerZ - half);
      maxZ = Math.max(maxZ, s.centerZ + half);
    }
  }

  let rx = Math.max(minX, Math.min(maxX, x));
  let rz = Math.max(minZ, Math.min(maxZ, z));
  let collided = false;

  // Keep pedestrians out of deep ocean water EXCEPT on bridges, causeways, islands, continents or frontier sectors
  const onOpenLand = isOnOpenWorldLand(rx, rz).land;
  const onCoreCity = rx >= -52 && rx <= 52 && rz >= -48 && rz <= 46.2;
  const onFrontierLand =
    Boolean(getActiveMapSector(rx, rz, mapSectors)) ||
    Boolean(mapSectors?.some((s) => isPointOnBridge(rx, rz, s).on));

  if (!onOpenLand && !onCoreCity && !onFrontierLand && rz > 46.2 && Math.abs(rx - 6) > 3.2) {
    rz = 46.2;
    collided = true;
  }

  // Resolve against static building podiums
  for (const box of STATIC_COLLIDERS) {
    const res = pushCircleOutOfAabb(rx, rz, radius, box);
    if (res.hit) {
      rx = res.x;
      rz = res.z;
      collided = true;
    }
  }

  // Resolve against dynamically constructed 3D player/AI houses
  if (builtStructures) {
    for (const b of builtStructures) {
      const box: AabbCollider = {
        minX: b.posX - 2.65,
        maxX: b.posX + 2.65,
        minZ: b.posZ - 2.35,
        maxZ: b.posZ + 2.35,
      };
      const res = pushCircleOutOfAabb(rx, rz, radius, box);
      if (res.hit) {
        rx = res.x;
        rz = res.z;
        collided = true;
      }
    }
  }

  return { x: rx, z: rz, collided };
}

function pushCircleOutOfAabb(
  cx: number,
  cz: number,
  radius: number,
  box: AabbCollider
): { x: number; z: number; hit: boolean } {
  const closestX = Math.max(box.minX, Math.min(cx, box.maxX));
  const closestZ = Math.max(box.minZ, Math.min(cz, box.maxZ));
  const dx = cx - closestX;
  const dz = cz - closestZ;
  const distSq = dx * dx + dz * dz;

  if (distSq >= radius * radius) {
    return { x: cx, z: cz, hit: false };
  }

  // Circle center is strictly inside the box: push out along shortest axis
  if (distSq < 1e-6) {
    const leftPen = Math.abs(cx - box.minX);
    const rightPen = Math.abs(box.maxX - cx);
    const topPen = Math.abs(cz - box.minZ);
    const bottomPen = Math.abs(box.maxZ - cz);
    const minPen = Math.min(leftPen, rightPen, topPen, bottomPen);
    if (minPen === leftPen) return { x: box.minX - radius, z: cz, hit: true };
    if (minPen === rightPen) return { x: box.maxX + radius, z: cz, hit: true };
    if (minPen === topPen) return { x: cx, z: box.minZ - radius, hit: true };
    return { x: cx, z: box.maxZ + radius, hit: true };
  }

  const dist = Math.sqrt(distSq);
  const overlap = radius - dist;
  return {
    x: cx + (dx / dist) * overlap,
    z: cz + (dz / dist) * overlap,
    hit: true,
  };
}

/**
 * Real-time Atmospheric Wind Vector Field (m/s).
 * Drives palm tree bending, rain slant, ocean wave chop, and HUD wind telemetry.
 */
export function getWindForce(elapsedTime: number, weather: MacroWeather): {
  vx: number;
  vz: number;
  speedMs: number;
  gustFactor: number;
} {
  const baseSpeed = weather === "typhoon" ? 15.2 : weather === "clear" ? 2.8 : 4.6;
  const gust =
    weather === "typhoon"
      ? Math.sin(elapsedTime * 1.45) * 3.8 + Math.sin(elapsedTime * 3.7) * 1.6
      : Math.sin(elapsedTime * 0.65) * 0.7;
  const speedMs = Math.max(0.8, baseSpeed + gust);
  const angle = weather === "typhoon" ? 0.35 + Math.sin(elapsedTime * 0.4) * 0.25 : 0.65 + Math.sin(elapsedTime * 0.2) * 0.15;
  return {
    vx: Math.cos(angle) * speedMs,
    vz: Math.sin(angle) * speedMs,
    speedMs,
    gustFactor: speedMs / 16,
  };
}

/**
 * Multi-directional Ocean Wave Height & Buoyancy Physics (meters).
 * Shared by the Ocean Mesh and floating Yachts so vessels physically pitch & roll on real waves.
 */
export function getOceanWaveHeight(x: number, z: number, elapsedTime: number, weather: MacroWeather): number {
  const amp = weather === "typhoon" ? 0.56 : 0.22;
  const freq = weather === "typhoon" ? 1.85 : 1.15;
  const w1 = Math.sin(x * 0.085 + z * 0.03 + elapsedTime * freq) * amp;
  const w2 = Math.cos(z * 0.105 - x * 0.025 + elapsedTime * (freq * 0.82)) * (amp * 0.75);
  const w3 = Math.sin((x - z) * 0.16 + elapsedTime * (freq * 1.4)) * (amp * 0.28);
  return w1 + w2 + w3;
}

/**
 * Real-world meteorological telemetry derived from world solar hour & active weather.
 */
export function getWeatherTelemetry(weather: MacroWeather, worldHour: number): {
  tempC: number;
  windMs: number;
  humidityPct: number;
  pressureHpa: number;
  wetness: number;
} {
  // Diurnal temperature wave peaking around 15:00
  const solarCurve = Math.sin(((worldHour - 9) / 24) * Math.PI * 2);
  const baseTemp = weather === "typhoon" ? 23.5 : weather === "love_festival" ? 27.2 : 26.4;
  const tempC = Number((baseTemp + solarCurve * 3.6).toFixed(1));
  const windMs = weather === "typhoon" ? 15.8 : weather === "clear" ? 2.9 : 4.5;
  const humidityPct = weather === "typhoon" ? 94 : weather === "clear" ? 64 : 72;
  const pressureHpa = weather === "typhoon" ? 986 : 1014;
  const wetness = weather === "typhoon" ? 1.0 : 0.0;
  return { tempC, windMs, humidityPct, pressureHpa, wetness };
}

/**
 * Live vehicle registry updated every frame by TrafficSystem for intersection yielding & pedestrian safety.
 */
export interface LiveVehicleState {
  id: string;
  x: number;
  z: number;
  vx: number;
  vz: number;
  speed: number;
}

export const LIVE_VEHICLES = new Map<string, LiveVehicleState>();
