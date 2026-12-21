import {Uint8BufferAttribute,Vector3,type BufferGeometry,type Matrix4} from "three";

export const zones={skin:0,shirt:1,bottom:2,shoe:3} as const;

// The cloth UVs on the source rigs are packed differently. In particular,
// the back of a T-shirt and part of the waistband can sit at the same
// height. Classify whole connected panels once per shared geometry so the
// colour boundary stays sewn to the hem even during a lunge or a turn.
export function garmentZones(geometry:BufferGeometry,bind:Matrix4,hip:number){
  if(geometry.hasAttribute("garment"))return;
  const {position,uv}=geometry.attributes;
  const ids=geometry.getIndex()!;
  const count=position.count;
  const parent=Uint32Array.from({length:count},(_,i)=>i);
  function root(i:number){
    while(i!==parent[i]){
      parent[i]=parent[parent[i]];
      i=parent[i];
    }
    return i;
  }
  for(let j=0;j<ids.count;j+=3){
    const a=root(ids.getX(j));
    parent[root(ids.getX(j+1))]=a;
    parent[root(ids.getX(j+2))]=a;
  }
  const top=new Float32Array(count),hem=new Float32Array(count).fill(Infinity);
  const out=new Uint8Array(count),p=new Vector3();
  for(let j=0;j<count;j++){
    const id=parent[j]=root(j);
    p.fromBufferAttribute(position,j).applyMatrix4(bind);
    top[id]=Math.max(top[id],p.y);
    hem[id]=Math.min(hem[id],p.y);
  }
  for(let j=0;j<count;j++){
    const id=parent[j];
    out[j]=uv.getY(id)>=2/3?zones.shoe:uv.getX(id)<.5?zones.skin:
      top[id]<hip+.163&&hem[id]<hip+.069?zones.bottom:zones.shirt;
  }
  geometry.setAttribute("garment",new Uint8BufferAttribute(out,1));
}
