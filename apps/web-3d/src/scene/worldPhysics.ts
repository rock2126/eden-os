import {slideTrees} from "./treeCollision";
import {sill} from "./anime/wildPlaces";
import {parcel} from "./parcels";
import {tables} from "./station";
import {bayHeight,westNear} from "./westBay";
import {beachFurniture} from "./coastLayout";
import { COMMUNITY_COURT, APARTMENTS, FISH_PIER, benches, hotels, hotelBed, hotelSeat } from "@eden/shared";
import { inStreet,streets,farmRails } from "./streetLayout";
import { ISLANDS, beachHeight, eastHeight, islandHeight, northHeight, westDeckHeight, pierHeight, smooth } from "./terrain";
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
  openLobby?: boolean;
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
  { x: 28, z: -28, w: 6.8, h: 26, d: 6.8, theme: "cyan", neon: "#22d3ee" },
  { x: 36, z: -11, w: 7.4, h: 34, d: 7.4, theme: "cyan", neon: "#38bdf8", hasHelipad: true },
  { x: 17, z: -28, w: 6.4, h: 24, d: 6.0, theme: "cyan", neon: "#0ea5e9" },
  { x: 38, z: -28, w: 8.4, h: 42, d: 8.0, theme: "cyan", neon: "#38bdf8", hasHelipad: true },

  // Dynamic Market Northwest Towers
  { x: -29, z: -28, w: 7.0, h: 28, d: 7.0, theme: "amber", neon: "#f59e0b" },
  { x: -35, z: -10, w: 7.4, h: 36, d: 7.2, theme: "amber", neon: "#fbbf24", hasHelipad: true },
  { x: -28, z: -3.62, w: 6.0, h: 21, d: 6.0, theme: "pink", neon: "#f59e0b" },
  { x: -16, z: -28, w: 6.6, h: 23, d: 6.2, theme: "amber", neon: "#34d399" },
  { x: -39, z: -27.9, w: 8.8, h: 44, d: 8.2, theme: "amber", neon: "#f59e0b" },

  // Starlight Beachfront Southwest Art Deco Hotels
  { x: -39, z: 11.86, w: 7.2, h: 30, d: 6.6, theme: "cyan", neon: "#ec4899" },
  { ...hotels[0], openLobby:true, h:17, theme: "pink", neon: "#f472b6" },

  // South Central Oceanfront Boutique Tower
  { ...hotels[1], openLobby:true, h:19, theme: "pink", neon: "#e879f9" },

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
 * Furnished Open-Door Walkable Interiors in Eden City:
 * Front south walls have a 2.5m wide open doorway so players can walk seamlessly indoors!
 */
export const ENTERABLE_INTERIORS: EnterableInteriorSpec[] = [
  ...hotels.map((h):EnterableInteriorSpec=>({
    id:"hotel-"+h.id,name:h.sign,zhName:h.name,accent:h.accent,cx:h.x,cz:h.z,w:h.w,d:h.d,h:3.7,
    doorWidth:2.62,doorPos:[h.x,h.z+h.d/2+.39]
  })),
  {
    id:"interior-lobby",name:"Bay House",zhName:"海湾公馆大厅",accent:"#d8aa6b",
    cx:APARTMENTS.x,cz:APARTMENTS.z,w:APARTMENTS.width,d:APARTMENTS.depth,h:APARTMENTS.lobbyHeight,
    doorWidth:2.8,doorPos:[APARTMENTS.x,APARTMENTS.z+APARTMENTS.depth/2+1.2],
  },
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

// Leave the same aisle between table and bed in both hotel rooms.
export const hotelTable={x:2.318,z:.777,radius:.245,height:.543};

/**
 * Static world solid AABB colliders (skyscraper podiums, countryside barn, tractor, harbor containers, hollow interior walls).
 */
export const roomFurniture=[
  ...beachFurniture,
  [sill.x,sill.z,sill.width,sill.depth,sill.top],
  // Inset the thin lip of the worktop so a person can stand against it.
  ...tables.map(p=>[p.x,p.z-(p.venue==="cafe"?.489:.59),.915,p.venue==="cafe"?.25:.452,.97]),
  [-56.7,37.107,1.895,2.116,2],
  [-35.617,37.69,2.47,1.706,1.43],
  [FISH_PIER.x+.63,46.849,.711,.878,.862],
  [FISH_PIER.x+.616,47.539,.193,.193,3.01],
  ...[[-52.174,35.14],[-50.415,38.944],[-47.36,36.927],[-59.976,37.87]].map(([x,z])=>[x,z,.721,.876,1.194]),
  ...hotels.flatMap(h=>[
    [h.x,h.z+hotelBed.z,hotelBed.width,hotelBed.depth,.67],
    ...[-1,1].flatMap(side=>[
      [h.x+side*(hotelSeat.x+.1),h.z+hotelSeat.z,.887,.981,1.04],
      [h.x+side*1.64,h.z-1.874,.688,.607,.644],
      [h.x+side*hotelTable.x,h.z+hotelTable.z,2*hotelTable.radius,2*hotelTable.radius,hotelTable.height],
      [h.x+side*2.53,h.z-.274,.43,1.22,1.711]
    ])
  ]),
  ...benches.map(b=>Math.abs(Math.sin(b.yaw))>.5?[b.x,b.z,.63,2.24,1.01]:[b.x,b.z,2.24,.63,1.01]),
  [-30.12,9.42,.16,1.92,2.92],[-27.88,9.42,.16,1.92,2.92],
  [-31.99,9.53,1.15,.85,1.42],[-26.05,9.53,1.15,.85,1.42],
  [-11,11.5,5.73,1.11,1.27],[-13.15,14.2,1.16,1.98,.96],[-8.85,14.2,1.16,1.98,.96],
  [8.9,11.86,3.2,1.33,1.28],[8.9,13.71,1.7,.68,.64],[12.5,14.3,1.95,1.18,.85],
  [12,-12.3,5.32,1.89,1.79],[9.3,-14.2,.88,.94,1.36],
  // Leaf clusters reach eye level next to the front glazing.
  ...ENTERABLE_INTERIORS.filter(r=>!r.id.startsWith("hotel-")).flatMap(room=>[-1,1].map(side=>[
    room.cx+side*(room.w/2-.57),room.cz+room.d/2-.78,.82,.82,1.52,
  ])),
  // Full-height bookcases behind the desks and sofas.
  ...ENTERABLE_INTERIORS.filter(r=>!r.id.startsWith("hotel-")).flatMap(room=>[-1,1].map(side=>[
    room.cx+side*2.55,room.cz-room.d/2+.35,1.49,.55,2.6,
  ])),
];
export const furnitureColliders=roomFurniture.map(([x,z,w,d])=>({minX:x-w*.5,maxX:x+w*.5,minZ:z-d*.5,maxZ:z+d*.5}));

const courtBlocks:AabbCollider[]=[];
{
  const {x,z,side,baseline}=COMMUNITY_COURT;
  const stop=(cx:number,cz:number,w:number,d:number)=>
    courtBlocks.push({minX:cx-w*.5,maxX:cx+w*.5,minZ:cz-d*.5,maxZ:cz+d*.5});
  stop(x,z,.096,12.92);
  for(const sign of [-1,1]){
    stop(x+sign*baseline,z,.073,2*side);
    for(const k of [-1,1]){
      stop(x+sign*(baseline+1)*.5,z+k*side,baseline-1,.081);
      stop(x+sign*3.61,z+k*8.142,2.9,.657);
    }
  }
}

export const STATIC_COLLIDERS: AabbCollider[] = [
  ...courtBlocks,
  ...SKYLINE_BUILDINGS.filter(b=>!b.openLobby).map((b) => ({
    minX: b.x - (b.w + 1.1) / 2,
    maxX: b.x + (b.w + 1.1) / 2,
    minZ: b.z - (b.d + 1.1) / 2,
    maxZ: b.z + (b.d + 1.1) / 2,
  })),
  ...ENTERABLE_INTERIORS.flatMap(buildHollowWallColliders),
  // East Countryside Red Barn + Windmill Silo
  { minX: 41.5 - 2.35, maxX: 41.5 + 2.35, minZ: 11.5 - 2.65, maxZ: 11.5 + 2.65 },
  { minX: 44.84 - 1.1, maxX: 44.84 + 1.1, minZ: 11.01 - 1.1, maxZ: 11.01 + 1.1 },
  // Parked tractor and the farm fence
  { minX: 35.32, maxX: 37.98, minZ: 17.3, maxZ: 21.3 },
  ...farmRails.map(([x,z,w,d])=>({minX:x-w/2,maxX:x+w/2,minZ:z-d/2,maxZ:z+d/2})),
  // Stack footprints and leg bases on the quay leave the access lane open.
  { minX: -59.52, maxX: -52.96, minZ: 23.33, maxZ: 33.51 },
  { minX: -50.37, maxX: -43.81, minZ: 23.33, maxZ: 33.51 },
  ...[-56.7,-44.9].flatMap(x=>[-1,1].flatMap(a=>[-1,1].map(b=>({
    minX:x+2.32*a-1.36,maxX:x+2.32*a+1.36,minZ:37.08+b*2.44-.6,maxZ:37.08+b*2.44+.6,
  })))) ,
];

const fixedWalkObstacles=[...STATIC_COLLIDERS,...furnitureColliders];

export const GRAVITY = -9.81;
export const JUMP_VELOCITY = 3.41; // ~0.59 m above take-off
export const WORLD_BOUNDS = { minX: -543.5, maxX: 375, minZ: -325, maxZ: 275 };



// Main bridges and highway decks may run above a newly registered district.
export const onFishingPier=(x:number,z:number)=>Math.abs(x-FISH_PIER.x)<=FISH_PIER.width/2&&z>=40.71&&z<=FISH_PIER.end;
function roadElevation(x:number,z:number):number|undefined{
  if(Math.abs(x-COMMUNITY_COURT.x)<=COMMUNITY_COURT.baseline&&Math.abs(z-COMMUNITY_COURT.z)<=COMMUNITY_COURT.side)
    return COMMUNITY_COURT.y;
  if(onFishingPier(x,z))return FISH_PIER.deck;
  if(x>=-235&&x<=-55&&Math.abs(z-18)<=4.54)return westDeckHeight(x);
  if(Math.abs(x-6)<=(z<63?2.2:2.8)&&z>=40.93&&z<=163)return pierHeight(z);
  if(Math.abs(x)<=5.25&&z>=-332.5&&z<=-47.5)return .2;
  if(x>=50&&x<=330&&Math.abs(z-12)<=4.8)return .2;
}

// A road reserves its full right of way, including a little drainage shoulder.
export function distanceToHighway(x:number,z:number){
  const north = z< -45 ? Math.abs(x)-5.25:Infinity;
  const east = x>=49 && x<332 ? Math.abs(z-12)-4.8:Infinity;
  const south = z>=63 && z<=163 ? Math.abs(x-6)-2.8:Infinity;
  const west = x< -55 && x>=-235 ? Math.abs(z-18)-4.6:Infinity;
  return Math.min(north,east,south,west);
}

export function frontierHeight(x:number,z:number,sector:MapSectorRecord){
  const {elevation:h,biome,centerX,centerZ,size}=sector;
  const blend=smooth(.58,2.52,distanceToHighway(x,z));
  const natural=biome==="coastal_archipelago"||biome==="highland_park"||biome==="eco_valley";
  const corner=natural?Math.max(0,Math.hypot(x-centerX,z-centerZ)/size-.562):0;
  return Math.max(-.27,h-(1-blend)*Math.max(0,h-.16)-corner*corner*48);
}

export function isOnOpenWorldLand(x: number, z: number): { land: boolean; height: number } {
  const road=roadElevation(x,z);
  if(road!==undefined)return {land:true,height:road};
  const bay=bayHeight(x,z);
  if(bay!==undefined)return {land:true,height:bay};
  // Southern Tropical Coral Atolls
  for (const isl of ISLANDS) {
    if (Math.hypot(x - isl.x, z - isl.z) < isl.r * 1.3) {
      const height = islandHeight(isl,x,z);
      if (height >= -.35) return { land: true, height };
    }
  }
  // Vast Northern Continental Foothills & Alpine Expressway
  if (z <= -48 && x >= -360 && x <= 360 && z >= -340) {
    return { land: true, height: Math.max(-.2,northHeight(x,z)) };
  }
  // Vast Eastern Sunlit Meadowlands & Windmill Plains
  if (x >= 48 && x <= 380 && z >= -48 && z <= 95) {
    const height=Math.max(eastHeight(x,z),x<=68?beachHeight(x,z):-2);
    return { land: height>=-.35, height };
  }
  return { land: false, height: 0 };
}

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

/** Use the nearest older shore, so new islands extend the road network without
 * fanning a separate bridge across the beach for every sector. */
function planCrossing(sector: MapSectorRecord, sectors: MapSectorRecord[]) {
  const { centerX: x, centerZ: z } = sector;
  if (isOnOpenWorldLand(x, z).land) return null;

  let sx = Math.max(-60, Math.min(46,x));
  let sz = Math.max(-47, Math.min(sx < -38 ? 40 : 43,z));
  let sy = sx < -38 && sz > 16 ? -.032 : 0;
  let inset = 0;
  let distance = Math.hypot(x-sx,z-sz);
  for (const prior of sectors) {
    if (prior.sectorIndex >= sector.sectorIndex) continue;
    const d = Math.hypot(x-prior.centerX, z-prior.centerZ);
    if (d >= distance) continue;
    sx=prior.centerX;
    sz=prior.centerZ;
    sy=prior.elevation;
    inset=prior.size/2-.3;
    distance=d;
  }
  const dominant = Math.max(Math.abs(x-sx), Math.abs(z-sz));
  if (dominant <= inset+sector.size/2-1) return null;
  const dx=(x-sx)/dominant, dz=(z-sz)/dominant;
  const startX=sx+dx*inset, startZ=sz+dz*inset;
  const endX=x-dx*(sector.size/2-.3), endZ=z-dz*(sector.size/2-.3);
  const run = Math.hypot(endX-startX,endZ-startZ);
  if (run < .1) return null;
  const rise = sector.elevation-sy;
  return {
    startX, startZ, startY:sy, endX, endZ, rise,
    midX:(startX+endX)/2, midZ:(startZ+endZ)/2, midY:sy+rise/2,
    length:Math.hypot(run,rise), angleY:Math.atan2(dx,dz), pitch:-Math.atan2(rise,run),
  };
}

type Crossing = ReturnType<typeof planCrossing>;
const crossings = new WeakMap<MapSectorRecord[], Map<string, Crossing>>();

export function getSectorBridgeGeometry(sector: MapSectorRecord, sectors: MapSectorRecord[]) {
  let routes = crossings.get(sectors);
  if (!routes) {
    routes = new Map(sectors.map(s => [s.id,planCrossing(s,sectors)]));
    crossings.set(sectors,routes);
  }
  return routes.get(sector.id);
}

function isPointOnBridge(x: number, z: number, sector: MapSectorRecord, sectors: MapSectorRecord[]): { on: boolean; height: number } {
  const b = getSectorBridgeGeometry(sector,sectors);
  if (!b) return {on:false,height:0};
  const vx = b.endX - b.startX;
  const vz = b.endZ - b.startZ;
  const lenSq = vx * vx + vz * vz;
  if (lenSq < 1) return { on: false, height: 0 };
  const t = ((x - b.startX) * vx + (z - b.startZ) * vz) / lenSq;
  if (t < -0.05 || t > 1.05) return { on: false, height: 0 };
  const projX = b.startX + t * vx;
  const projZ = b.startZ + t * vz;
  const lateral = Math.hypot(x - projX, z - projZ);
  if (lateral <= 2.7) {
    return { on: true, height: b.startY + b.rise * Math.min(1, Math.max(0,t)) };
  }
  return { on: false, height: 0 };
}

export function getGroundHeight(
  x: number,
  z: number,
  farmPlots?: FarmPlotRecord[],
  mapSectors?: MapSectorRecord[]
): number {
  // Inside one of the walkable furnished interiors: raised hardwood/tile slab
  if (getActiveInterior(x, z)) {
    return 0.14;
  }

  const road=roadElevation(x,z);
  if(road!==undefined)return road;

  // Newly pioneered procedural map sectors & connecting highway bridges
  if (mapSectors && mapSectors.length > 0 && (Math.abs(x)>47 || Math.abs(z)>43)) {
    const sector = getActiveMapSector(x, z, mapSectors);
    if (sector) return frontierHeight(x,z,sector);
    for (const s of mapSectors) {
      const bridge = isPointOnBridge(x, z, s, mapSectors);
      if (bridge.on) return bridge.height;
    }
  }

  // Open-World Continents, Cable-Stayed Bridge, Ocean Causeway & Tropical Islands
  const openLand = isOnOpenWorldLand(x, z);
  if (openLand.land) {
    return openLand.height;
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

  if(x>=23&&x<=47&&z>=.5&&z<=22.5)return .034;

  // Gentle coastal sandy beach descent toward shoreline
  if(x>=-62&&x<=-34&&z>=33&&z<=41)return -.053;
  if(x>=-62&&x<=-38&&z>=22.33&&z<33&&!inStreet(x,z))return -.053;
  if (z > 33 && z <= 53) {
    return beachHeight(x,z);
  }

  if(Math.hypot(x,z)<10.15)return .052;
  if(inStreet(x,z))return streets.some(([axis,c,w,from,to])=>axis==="x"&&x>from&&x<to&&Math.abs(z-c)<w*.5)?.041:.023;
  return -.032;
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
  mapSectors?: MapSectorRecord[],
  previous?:{x:number;z:number},feet?:number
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

  // Slide along the local shoreline. A step off a distant island must
  // never teleport the walker back to the city's beach.
  const dry = (px:number,pz:number) =>
    (px>=-62&&px<=53&&pz>=-48&&pz<=(px<=-33.41?40.913:46.2)) ||
    isOnOpenWorldLand(px,pz).land ||
    !!getActiveMapSector(px,pz,mapSectors) ||
    !!mapSectors?.some(s=>isPointOnBridge(px,pz,s,mapSectors).on);

  if(!dry(rx,rz)){
    if(previous){
      if(dry(previous.x,rz))rx=previous.x;
      else if(dry(rx,previous.z))rz=previous.z;
      else {rx=previous.x; rz=previous.z;}
    }else{
      rx=Math.max(-62,Math.min(53,rx));
      rz=Math.max(-48,Math.min(rx<=-33.41?40.913:46.2,rz));
    }
    collided=true;
  }

  if(rx < -225){
    for(const box of westNear(rx,rz)){
      const hit=pushCircleOutOfAabb(rx,rz,radius,box);
      if(hit.hit){
        rx=hit.x;rz=hit.z;collided=true;
      }
    }
  }

  // Resolve against static building podiums
  for (const box of fixedWalkObstacles) {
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
      const {x,z,width,depth}=parcel(b.posX,b.posZ);
      const box: AabbCollider = {minX:x-width/2,maxX:x+width/2,minZ:z-depth/2,maxZ:z+depth/2};
      const res = pushCircleOutOfAabb(rx, rz, radius, box);
      if (res.hit) {
        rx = res.x;
        rz = res.z;
        collided = true;
      }
    }
  }

  const trees=slideTrees(previous??{x:rx,z:rz},{x:rx,z:rz},radius,feet);
  if(trees.hit)return {x:trees.x,z:trees.z,collided:true};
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
export function waveParameters(weather: MacroWeather) {
  return weather === "typhoon" ? { amp: 0.56, freq: 1.85 } : { amp: 0.22, freq: 1.15 };
}

export function getOceanWaveHeight(x: number, z: number, elapsedTime: number, weather: MacroWeather): number {
  const { amp, freq } = waveParameters(weather);
  const w1 = Math.sin(x * 0.085 + z * 0.03 + elapsedTime * freq) * amp;
  const w2 = Math.cos(z * 0.105 - x * 0.025 + elapsedTime * (freq * 0.82)) * (amp * 0.75);
  const w3 = Math.sin((x - z) * 0.16 + elapsedTime * (freq * 1.4)) * (amp * 0.28);
  return Math.min(0.58, w1 + w2 + w3);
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
  length?: number;
  yaw?: number;
  lane?:number;
  distance?:number;
  parked?:boolean;
  crossingId?:string;
}

export const LIVE_VEHICLES = new Map<string, LiveVehicleState>();
