// node scripts/comb.mjs [model ...]
// Integrate the photographed hair flow over the *outer* fitted silhouette.
// Bake 9 positions per strand guide, before skinning, in interocular units.
import {mkdirSync,writeFileSync,readFileSync} from "node:fs";
import {fileURLToPath} from "node:url";
import {DoubleSide,MathUtils,Ray,Vector3} from "three";
import sharp from "sharp";
import {forEachRig} from "./fitted-rigs.mjs";

const cuts=JSON.parse(readFileSync(new URL("../src/scene/haircuts.json",import.meta.url)));
const root=fileURLToPath(new URL("../public/materials/hair/",import.meta.url));
mkdirSync(root+"paths/",{recursive:true});
const {clamp}=MathUtils;
const V=Vector3;
const tau=2*Math.PI;
const scalp=new V(0,.262,-1.29);
const radial=p=>p.clone().sub(scalp).normalize();
const ray=new Ray();

await forEachRig(async({id,field})=>{
  const {bvh,uv,points,centre,spacing}=field;
  let seed=9712;
  const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  const signed=()=>random()*2-1;
  const style=cuts[id];
  const {data,info}=await sharp(root+style+".webp").ensureAlpha().raw().toBuffer({resolveWithObject:true});
  const short=style.startsWith("short"),curly=style==="afro01";
  const down=["long01","bob01","bob02","braid01"].includes(style);
  const tied=["ponytail01","braid01"].includes(style);
  function flow(hit) {
    const [a,b,c]=[hit.face.a,hit.face.b,hit.face.c];
    const x=clamp(Math.floor((hit.uv.x*2048-1.5)/1021*info.width),0,info.width-1);
    const y=clamp(Math.floor((hit.uv.y*1536-1025.5)/509*info.height),0,info.height-1);
    const index=(y*info.width+x)*4;
    const angle=.5*Math.atan2(data[index+1]-128,data[index]-128);
    const A=new V().fromBufferAttribute(points,a);
    const B=new V().fromBufferAttribute(points,b).sub(A);
    const C=new V().fromBufferAttribute(points,c).sub(A);
    const u=uv.getX(a),v=uv.getY(a);
    const tx=.5*Math.cos(angle),ty=Math.sin(angle)/3;
    const bx=tx*(uv.getY(c)-v)-ty*(uv.getX(c)-u);
    const cx=ty*(uv.getX(b)-u)-tx*(uv.getY(b)-v);
    return B.multiplyScalar(bx).addScaledVector(C,cx).normalize();
  }
  // The same ray can cross several translucent cards. Keep the first
  // visible layer and stop at bare skin, even just above an eyebrow.
  function project(p) {
    const dir=radial(p);
    ray.origin.copy(scalp).addScaledVector(dir,6).multiplyScalar(spacing).add(centre);
    ray.direction.copy(dir).negate();
    const hits=bvh.raycast(ray,DoubleSide,0,5.39*spacing).sort((a,b)=>a.distance-b.distance);
    for(const hit of hits){
      if(hit.uv.y<2/3||hit.uv.x>.5)return;
      if(field.coverage(hit)<.16)continue;
      const point=hit.point.sub(centre).divideScalar(spacing);
      return {point,tangent:flow(hit)};
    }
  }
  const guides=[];
  function strand(start,length) {
    const p=start.point;
    if(curly){
      // Coiled locks gather around a small tangent circle before
      // leaving the crown. Vary the plane and the radius independently.
      const normal=radial(p);
      const side=start.tangent.clone().projectOnPlane(normal).normalize();
      const across=new V().crossVectors(normal,side);
      const phase=random()*tau;
      const knots=[];
      const radius=.031+random()*.052;
      const pitch=.041+random()*.107;
      const lift=.04+.092*random();
      for(let j=0;j<9;j++){
        const t=j/8-.5,bend=Math.cos(t*Math.PI);
        const curve=phase+t*tau*1.37;
        const point=p.clone().addScaledVector(across,radius*Math.sin(curve))
          .addScaledVector(side,t*pitch+radius*Math.cos(curve))
          .addScaledVector(normal,(lift+.046)*bend-.052+.039*Math.sin(curve+.53));
        knots.push(point);
      }
      guides.push(knots);
      return;
    }
    const knots=[p];
    for(const sign of [-1,1]){
      let last=p,tangent=start.tangent.clone().multiplyScalar(sign),free=false;
      for(let i=0;i<4;i++){
        const target=last.clone().addScaledVector(tangent,length);
        const next=free?null:project(target);
        const d=next?target.distanceTo(next.point):Infinity;
        if(next && d<length*1.33){
          target.lerp(next.point,.88);
          if(tangent.dot(next.tangent)<0)next.tangent.negate();
          tangent.lerp(next.tangent,.55).normalize();
        }else{
          free=true;
          tangent.addScaledVector(radial(last),-.226).normalize();
        }
        if(sign>0)knots.push(target);
        else knots.unshift(target);
        last=target;
      }
    }
    const smooth=knots.map((p,j)=>j===0||j===8?p:
      p.clone().multiplyScalar(.49).addScaledVector(knots[j-1],.255).addScaledVector(knots[j+1],.255));
    const drift=random()**3;
    const gain=.018+.055*drift;
    const wave=random()*tau;
    for(let j=0;j<9;j++){
      const q=smooth[j],normal=radial(q);
      const arch=Math.sin(j*Math.PI/8);
      const curve=.007*Math.sin(wave+j*.913);
      q.addScaledVector(normal,(gain+curve)*arch-.033*(1-arch));
    }
    guides.push(smooth);
  }
  // Spatially uniform canopy samples, biased towards visible temples.
  const count=short?1818:curly?6428:1964;
  for(let i=0;i<count;i++){
    const t=i*2.39996323;
    const y=1-(i+.5)/count*(short?1.51:down?1.97:1.78);
    const r=Math.sqrt(1-y*y);
    const sample=project(new V(r*Math.cos(t),y,r*Math.sin(t)).add(scalp));
    if(!sample||sample.tangent.lengthSq()<.8)continue;
    const p=sample.point;
    if(p.z<-1.8&&random()<.33)continue;
    if(p.y<-2.89)continue;
    strand(sample,short?.056+.052*random():.097+.071*random());
  }

  // Extra short roots across the hairline. Trace the first visible layer
  // from just above the ear up to the part. No hand-placed comb teeth.
  if(short||tied||curly){
    for(let i=0;i<242;i++){
      const t=(i+random())/242*2.67-1.335;
      const s=Math.sin(t),c=Math.cos(t);
      let hair;
      for(let a=-.184;a<1.24;a+=.031){
        const h=project(new V(s*Math.cos(a),Math.sin(a),c*Math.cos(a)).add(scalp));
        if(h){hair=h;break}
      }
      if(!hair || hair.point.y<-.19)continue;
      const q=hair.point,normal=radial(q);
      const tangent=new V(.207*signed(),.82,.1).projectOnPlane(normal).normalize();
      if(hair.tangent.dot(tangent)<0)hair.tangent.negate();
      tangent.lerp(hair.tangent,.54).normalize();
      const side=new V().crossVectors(tangent,normal);
      const turn=signed()*.053;
      const offset=.082+.061*random();
      const knots=[];
      for(let j=0;j<9;j++){
        const u=j/8,bend=Math.sin(u*Math.PI);
        const v=q.clone().addScaledVector(tangent,offset*(u*2.72-1.18))
          .addScaledVector(normal,-.108*(1-u)**3+.052*bend-.022)
          .addScaledVector(side,turn*bend);
        knots.push(v);
      }
      guides.push(knots);
    }
  }
  const packed=new Int16Array(guides.length*27);
  let index=0;
  for(const curve of guides)for(const p of curve){
    if(!Number.isFinite(p.length())||p.length()>7.96)throw Error("Bad hair guide for "+id);
    for(const k of [p.x,p.y,p.z])packed[index++]=Math.round(k*4096);
  }
  writeFileSync(root+"paths/"+id+".bin",packed);
  console.log(id,guides.length,packed.byteLength);
});
