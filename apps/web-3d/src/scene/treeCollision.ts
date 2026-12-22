export type Trunk={x:number;z:number;y:number;height:number;radius:number;species?:number};
export const plantedTrunks=new Set<Trunk[]>();
type Point={x:number;z:number};
const cells=new Map<number,Set<Trunk>>();
const key=(x:number,z:number)=>Math.floor(x/4)*65536+Math.floor(z/4);

// Only mounted drawings participate. Bucket by ground position, independent
// of the camera-facing crown and its wind animation.
export function mountTrunks(trees:Trunk[]){
  plantedTrunks.add(trees);
  for(const t of trees){
    if(t.radius<=0)continue;
    const k=key(t.x,t.z);
    if(!cells.has(k))cells.set(k,new Set());
    cells.get(k)!.add(t);
  }
  return ()=>{
    plantedTrunks.delete(trees);
    for(const t of trees){
      if(t.radius<=0)continue;
      const k=key(t.x,t.z),bucket=cells.get(k);
      bucket?.delete(t);
      if(!bucket?.size)cells.delete(k);
    }
  };
}

export function slideTrees(from:Point,to:Point,radius:number,feet?:number,steer=false){
  let x=to.x,z=to.z,hit=false;
  const dx=x-from.x,dz=z-from.z,len=Math.hypot(dx,dz);
  const span=Math.ceil((len+radius+.45)/4);
  const base=key(from.x,from.z);
  for(let i=-span;i<=span;i++)for(let j=-span;j<=span;j++){
    const batch=cells.get(base+i*65536+j);
    if(!batch)continue;
    for(const t of batch){
      if(feet!==undefined&&(feet>t.y+t.height||feet+1.7<t.y))continue;
      const r=radius+t.radius;
      const a=from.x-t.x,b=from.z-t.z;
      const vx=x-from.x,vz=z-from.z;
      const u=Math.max(0,Math.min(1,-(a*vx+b*vz)/(vx*vx+vz*vz||1)));
      if((a+u*vx)**2+(b+u*vz)**2>=r*r)continue;
      const dist=Math.hypot(a,b);
      if(dist<r&&Math.hypot(x-t.x,z-t.z)>=r)continue;
      // Tangent plane at first contact, including a step across the diameter.
      const s=Math.max(0,u-Math.sqrt(Math.max(0,r*r-(a+u*vx)**2-(b+u*vz)**2)/(vx*vx+vz*vz||1)));
      const m=Math.hypot(a+s*vx,b+s*vz);
      const nx=m?(a+s*vx)/m:1,nz=m?(b+s*vz)/m:0;
      let along=vz*nx-vx*nz;
      if(steer&&len>0)along=(Math.sign(along)||1)*Math.max(Math.abs(along),.72*len);
      x=t.x+nx*r-nz*along;
      z=t.z+nz*r+nx*along;
      hit=true;
    }
  }
  return {x,z,hit};
}
