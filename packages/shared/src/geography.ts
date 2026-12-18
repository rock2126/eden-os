// Metres in the world coordinate system. The western bridge lands on the
// eastern edge of this district. Two smaller bridges cross its marina.
export const WEST_BAY={
  minX:-544,maxX:-227.5,minZ:-70.5,maxZ:94.5,
  canalLeft:-428,canalRight:-397,canalStart:-8.5,level:.8,
  boulevard:18,bridges:[18,50],
} as const;

export function inWestBay(x:number,z:number){
  const m=WEST_BAY;
  return x>=m.minX&&x<=m.maxX&&z>=m.minZ&&z<=m.maxZ;
}

export function inMarina(x:number,z:number){
  const m=WEST_BAY;
  return inWestBay(x,z)&&x>m.canalLeft&&x<m.canalRight&&z>m.canalStart;
}

export function onMarinaBridge(x:number,z:number){
  return inMarina(x,z)&&WEST_BAY.bridges.some(c=>Math.abs(z-c)<=5.8);
}

export interface SectorFootprint {
  gridX:number;gridZ:number;centerX:number;centerZ:number;size:number;
}

// Keep the original deeds and their indices. From the following ring on,
// leave water under the freighters, fishing harbour and offshore whale route.
// A whole 34 m square must fit, including its corners, before we assign it.
function reserved(x:number,z:number,r:number){
  if(x+r>=WEST_BAY.minX&&x-r<=-103&&z+r>=WEST_BAY.minZ&&z-r<=WEST_BAY.maxZ)return true;
  if(x+r>=-410&&x-r<=333&&z+r>=109&&z-r<=453)return true;
  if(x+r>=-225&&x-r<=67&&z+r>=-144&&z-r<=-102)return true;
  if(x+r>=142&&x-r<=337&&z+r>=-51&&z-r<=97)return true;
  return false;
}

const sites:SectorFootprint[]=[];
let ring=2;

export function computeFrontierSpiralCoords(sectorIndex:number):SectorFootprint{
  if(!Number.isSafeInteger(sectorIndex)||sectorIndex<0)throw new RangeError("invalid sector index");
  const add=(gridX:number,gridZ:number)=>{
    const centerX=gridX*40,centerZ=gridZ*40+(gridZ>0?14:0);
    if(sites.length>=24&&reserved(centerX,centerZ,17))return;
    sites.push({gridX,gridZ,centerX,centerZ,size:34});
  };
  while(sites.length<=sectorIndex){
    for(let z=-ring;z<=ring;z++)add(ring,z);
    for(let x=ring-1;x>=-ring;x--)add(x,-ring);
    for(let z=-ring+1;z<=ring;z++)add(-ring,z);
    for(let x=-ring+1;x<ring;x++)add(x,ring);
    ring++;
  }
  return {...sites[sectorIndex]};
}
