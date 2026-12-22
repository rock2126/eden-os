import {BufferAttribute,DynamicDrawUsage,MathUtils,Vector3,type Matrix4} from "three";
import {Forms} from "./forms";
import {legAnchor,markings,type Species} from "./animalMesh";
import type {AnimalFrame,Ground} from "./animalMotion";
import {sill} from "./wildPlaces";

// Body and four pads share one transparent draw across all visible animals.
// Project in world space so a turning animal cannot rotate the slope with it.
export function animalShade(capacity:number){
  const forms=new Forms();
  for(let i=0;i<capacity*5;i++)forms.blob(0,0,0,1,1);
  const geometry=forms.geometry();
  const {position,paint,uv}=geometry.attributes;
  for(const attr of [position,paint])if(attr instanceof BufferAttribute)attr.setUsage(DynamicDrawUsage);
  const pad=new Vector3();
  let count=0;

  function stamp(x:number,z:number,w:number,d:number,strength:number,cs:number,sn:number,ground:Ground,onSill:boolean){
    if(strength<=0)return;
    for(let i=0;i<4;i++){
      const j=count*4+i;
      const u=(uv.getX(j)-.5)*w,v=(.5-uv.getY(j))*d;
      let px=x+cs*u+sn*v,pz=z+cs*v-sn*u;
      if(onSill){
        px=MathUtils.clamp(px,sill.x-sill.width/2,sill.x+sill.width/2);
        pz=MathUtils.clamp(pz,sill.z-sill.depth/2,sill.z+sill.depth/2);
      }
      position.setXYZ(j,px,(onSill?sill.top:ground(px,pz))+.004,pz);
      paint.setX(j,strength);
    }
    count++;
  }

  function bind(kind:Species,ground:Ground,windowCat:boolean){
    const {bird,long}=markings(kind);
    const paws=bird?[]:Array.from({length:4},(_,i)=>legAnchor(kind,i));
    return (state:AnimalFrame,pose:Matrix4[],near:boolean)=>{
      const {x,y,z,yaw,scale}=state;
      const top=windowCat&&Math.abs(x-sill.x)<sill.width/2&&Math.abs(z-sill.z)<sill.depth/2;
      const height=y-(top?sill.top:ground(x,z));
      const fade=1-MathUtils.smoothstep(height,.045,1.36);
      const cs=Math.cos(yaw),sn=Math.sin(yaw);
      stamp(x,z,.732*scale,(bird?1.07:1.766)*scale,.435*fade,cs,sn,ground,top);
      if(!near||height>.19*scale)return;
      if(bird)for(const sign of [-1,1]){
        pad.set(sign*.05,.006,.081).applyMatrix4(pose[sign<0?11:12]);
        const px=x+(cs*pad.x+sn*pad.z)*scale,pz=z+(cs*pad.z-sn*pad.x)*scale;
        const contact=1-MathUtils.smoothstep(height/scale+pad.y,.007,.09);
        stamp(px,pz,.109*scale,.153*scale,.62*contact,cs,sn,ground,top);
      }
      for(let i=0;i<paws.length;i++){
        const [side,,axis]=paws[i];
        pad.set(side,0,axis+.031).applyMatrix4(pose[8+i*4]);
        const px=x+(cs*pad.x+sn*pad.z)*scale,pz=z+(cs*pad.z-sn*pad.x)*scale;
        const gap=pad.y+(y-(top?sill.top:ground(px,pz)))/scale;
        const contact=1-MathUtils.smoothstep(gap,.004,.116);
        stamp(px,pz,(long?.151:.207)*scale,.266*scale,.65*contact,cs,sn,ground,top);
      }
    };
  }
  return {geometry,bind,begin(){count=0},end(){
    geometry.setDrawRange(0,count*6);
    if(count){
      position.needsUpdate=true;
      paint.needsUpdate=true;
    }
  }};
}
