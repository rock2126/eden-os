export const ISLANDS = [
  { name: "星湾灯塔主岛", x: 6, z: 185, r: 34, h: 1.8 },
  { name: "珊瑚西岛", x: -92, z: 165, r: 28, h: 2.0 },
  { name: "碧浪东屿", x: 112, z: 155, r: 30, h: 2.1 },
  { name: "远洋风帆群岛", x: -165, z: 235, r: 36, h: 2.5 },
  { name: "蔚蓝秘境沙洲", x: 170, z: 245, r: 34, h: 2.4 },
];
export type Island = typeof ISLANDS[number];

export function smooth(a: number, b: number, x: number) {
  const t = Math.min(1,Math.max(0,(x-a)/(b-a)));
  return t*t*(3-2*t);
}

function sample(x: number, y: number) {
  let n = Math.imul(x, 9231691) ^ Math.imul(y, 8561797);
  n = Math.imul(n^(n>>>16),0x45d9f3b);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

export function noise(x: number, z: number) {
  const ix = Math.floor(x), iz = Math.floor(z);
  const a = smooth(0,1,x-ix), b = smooth(0,1,z-iz);
  return (sample(ix,iz)*(1-a)+sample(ix+1,iz)*a)*(1-b)
    + (sample(ix,iz+1)*(1-a)+sample(ix+1,iz+1)*a)*b;
}

function ridges(x: number, z: number) {
  let height = 0, amp = .54;
  for (let i=0; i<6; i++) {
    const n = 1 - Math.abs(noise(x,z)*2 - 1);
    height += n*n*amp;
    [x,z] = [1.81*x+.94*z, 1.81*z-.94*x];
    amp *= .49;
  }
  return height;
}

/** The walk controller and the visual terrain sample the same continuous elevation field. */
export function northHeight(x: number,z: number) {
  const snowLine = -z + 29*noise(x*.022,z*.03);
  const highlands = smooth(172,332,snowLine) * smooth(462,354,-z);
  const hills = smooth(137,200,-z) * (8+13*noise(x*.024,z*.029));
  const crest = highlands * (18+93*ridges(x*.010,z*.011)) + hills;
  const highway = smooth(8,64,Math.abs(x)) + smooth(328,365,-z);
  const observatory = smooth(14,36,Math.hypot(x+28,z+172));
  const lake = smooth(0,12,Math.hypot(x-48,z+162)-25 + 5*(noise(x*.07,z*.09)-.5));
  return .1 + crest*Math.min(1,highway)*observatory*lake - (1-lake)*2.3;
}

export function eastHeight(x: number,z: number) {
  const mask = smooth(147,230,x)*smooth(6,22,Math.abs(z-12))*smooth(-50,-30,z);
  const hills = .125 + mask*(.5 + noise(x*.029,z*.026)*16 + smooth(244,361,x)*ridges(x*.01,z*.019)*80);
  const edge = 51+5*noise(x*.04,z*.071)+1.8*Math.sin(.17*z);
  const apron = smooth(edge-4,edge+8,x);
  const shore = beachHeight(x,z)-.026;
  const land = hills*(1-smooth(81,95,z))-1.82*smooth(81,95,z);
  return shore*(1-apron)+land*apron;

}

export function islandHeight(island: Island,x: number,z: number) {
  const dx = x-island.x, dz = z-island.z;
  const d = Math.hypot(dx,dz)/island.r;
  const beach = d + (noise(x*.12,z*.12)-.5)*.135 + .065*Math.sin(5*Math.atan2(dz,dx));
  const interior = smooth(.15,.45,d)*(.7*noise(x*.12,z*.15)+2.5*noise(x*.06,z*.095));
  const height = (island.h + interior)*(1-smooth(.56,.97,beach)) - 1.45*smooth(.87,1.15,beach);
  // Level just the landing of the causeway. The surrounding sand remains undisturbed.
  if (island.x!==6) return height;
  const landing=1-smooth(3.5,9.5,Math.hypot(dx,z-163));
  return height*(1-landing)+.86*landing;

}

export function beachHeight(x:number,z:number) {
  const sea = z + .78*Math.sin(x*.15)+1.15*(noise(x*.08,z*.08)-.5)-4*smooth(38,63,x);
  // The quay has a vertical wall. Its seaward side needs a dredged basin
  // under the full hull, not a continuation of the neighbouring beach.
  const basin=smooth(-32.72,-34.1,x)*smooth(37.2,40.81,z);
  return -.05-.22*smooth(33,46,z)-1.15*smooth(46,54,sea)-4.78*basin-3.891*smooth(50,58,sea);
}

/** Metres above the tidal datum, shared by bridge meshes and walking bodies. */
export function westDeckHeight(x:number) {
  if(x < -145) return .815 + (2.95-.815)*smooth(-228,-191,x);
  return .041 + (2.95-.041)*smooth(-55,-99,x);
}

export function pierHeight(z:number) {
  if (z < 43.06) return .575 + (z-43.06)*Math.tan(.338);
  return .575 + .305*Math.min(1,Math.max(0,z-62));
}
