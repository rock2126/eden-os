import {MathUtils,Vector3,type Matrix4,type SkinnedMesh,type BufferGeometry} from "three";
import type {ResidentModel} from "@eden/shared";

const {smoothstep,lerp}=MathUtils;
const fitted=new WeakSet<BufferGeometry>();

// Vertices hidden under a crew neck are part of the continuous skin
// mesh. Tuck only the overlap under the collar as the head bends forward.
function crewNeck(geometry:BufferGeometry,bind:Matrix4,neck:Vector3){
  const {position,uv,_shelter}=geometry.attributes;
  const p=new Vector3(),delta=new Vector3(),local=bind.clone().invert();
  const scale=neck.y/.503;
  for(let i=0;i<position.count;i++){
    if(uv.getX(i)>.5||uv.getY(i)>2/3)continue;
    p.fromBufferAttribute(position,i).applyMatrix4(bind);
    delta.subVectors(p,neck).divideScalar(scale);
    const {x,y,z}=delta;
    if(y<-.112||y>.052||Math.abs(x)>.143)continue;
    const overlap=(1-smoothstep(Math.abs(x),.086,.143))*smoothstep(y,-.112,-.046)*
      (1-smoothstep(y+.27*z,-.009,.043));
    // The original bake treats vertices just beneath the old neckline
    // as fully enclosed. Limit that contact term where the new opening
    // exposes them. Preserve the green channel (optical thickness).
    const edge=1-smoothstep(y+.35*z,-.017,.038);
    const region=(1-smoothstep(y,.015,.046))*(1-smoothstep(Math.abs(x),.088,.14));
    const contact=.036+.228*edge+.88*(1-region);
    _shelter.setX(i,Math.min(_shelter.getX(i),contact));
    _shelter.setZ(i,Math.min(_shelter.getZ(i),contact*.61));
    _shelter.setW(i,Math.min(_shelter.getW(i),contact*1.3));
    p.addScaledVector(delta,-scale*.099*overlap);
    p.y-=.005*scale*overlap;
    p.applyMatrix4(local);
    position.setXYZ(i,p.x,p.y,p.z);
  }
  _shelter.needsUpdate=position.needsUpdate=true;
}

// Two sizes of the same athletic cut. Set the waistband above the hip
// joint. Keep the top edge on the pelvis and let the legs carry the
// fabric below it, including when a seated passenger brings her knees up.
function runningKit(geometry:BufferGeometry,bind:Matrix4,hips:number,scale:number){
  const {position,uv,skinWeight,skinIndex}=geometry.attributes;
  const p=new Vector3(),local=bind.clone().invert();
  for(let i=0;i<position.count;i++){
    if(uv.getY(i)>2/3)continue;
    p.fromBufferAttribute(position,i).applyMatrix4(bind);
    const x=Math.abs(p.x)/scale,y=p.y/scale;
    if(uv.getX(i)<.5){
      if(x>.186||y<-.06||y>.515)continue;
      // Pull hidden edges inside the band, sleeve seam and V-neck.
      const waist=1-smoothstep(y,.018,.112);
      const shoulder=smoothstep(y,.238,.307)*(1-smoothstep(y,.354,.38));
      const collar=smoothstep(y,.421,.435)*(1-smoothstep(y,.455,.5));
      const f=1-(.205*waist+.235*shoulder+.101*collar);
      if(f===1)continue;
      p.x*=f;
      p.z*=f-.121*waist;
      p.z+=.019*MathUtils.clamp(-10*p.z,0,1)*scale*waist;
      p.y+=Math.max(0,.049-y)*.856*scale;
      if(y<.057){
        skinIndex.setXYZW(i,hips,0,0,0);
        skinWeight.setXYZW(i,1,0,0,0);
      }
    }else{
      if(y>.055||y<-.125)continue;
      // Signed distance from the original curved hem. Carry the side
      // stripe up with the new elliptical opening without splitting UVs.
      const z=p.z/scale;
      const top=.026-.152*z-.9*Math.max(0,z)**2-.014*(1-smoothstep(x,.012,.141))
        +.005*smoothstep(z,.028,.093)*smoothstep(x,.012,.085);
      const progress=smoothstep(y-top,-.122,-.012);
      const hx=p.x/scale+.0045,hz=z-.006;
      const r=Math.hypot(hx/.171,hz/.112)||1;
      p.y+=(.068-top+.022*z)*progress*scale;
      p.x=lerp(p.x,(hx*.883/r-.0045)*scale,progress);
      p.z=lerp(p.z,(hz*.914/r+.0175)*scale,progress);
      const anchor=smoothstep(y-top,-.086,-.018);
      const weights=skinWeight.array;
      let pelvic=-1;
      for(let k=i*4;k<i*4+4;k++)if(skinIndex.array[k]===hips)pelvic=k;
      if(pelvic>=0){
        let sum=0;
        for(let k=i*4;k<i*4+4;k++){
          if(k===pelvic)continue;
          weights[k]=Math.round(weights[k]*(1-anchor));
          sum+=weights[k];
        }
        weights[pelvic]=255-sum;
      }
    }
    p.applyMatrix4(local);
    position.setXYZ(i,p.x,p.y,p.z);
  }
  position.needsUpdate=true;
}

// Use the same binding through the front and back of the shoulder.
// A nearest-body transfer can attach opposite ends of a single triangle
// to the chest and the upper arm, flipping it when the actor reaches.
export function fitGarment(mesh:SkinnedMesh,model:ResidentModel){
  const geometry=mesh.geometry;
  if(fitted.has(geometry))return;
  const {position,uv,skinWeight,skinIndex}=geometry.attributes;
  const index=skinIndex.array,weight=skinWeight.array;
  // The studio export uses a tightly packed, normalized 4-byte stream.
  if(!(weight instanceof Uint8Array)||!skinWeight.normalized||
     weight.length!==4*position.count||index.length!==weight.length)return;
  fitted.add(geometry);
  const skeleton=mesh.skeleton;
  const joint=(name:string)=>skeleton.bones.findIndex(b=>b.name===name);
  const hips=joint("Hips"),chest=joint("Spine2");
  const hip=skeleton.boneInverses[hips];
  const bind=hip.clone().multiply(mesh.bindMatrix);
  const datum=(id:number)=>new Vector3().setFromMatrixPosition(skeleton.boneInverses[id].clone().invert()).applyMatrix4(hip);
  const armFrame=(side:string)=>{
    const arm=joint(side+"Arm"),fore=joint(side+"ForeArm");
    const at=datum(arm),elbow=datum(fore),hand=datum(joint(side+"Hand"));
    const axis=elbow.clone().sub(at).normalize().add(hand.sub(elbow).normalize()).normalize();
    return {arm,at,fore,elbow,axis};
  };
  const left=armFrame("Left"),right=armFrame("Right");
  let long=false;
  for(let i=0;i<uv.count;i++){
    if(uv.getX(i)<.5||uv.getY(i)>2/3)continue;
    if(skinIndex.getX(i)===left.fore){long=true;break;}
  }
  if(model==="runner"||model==="ochre")runningKit(geometry,bind,hips,left.at.y/.44);
  else if(!long||model==="fern")crewNeck(geometry,bind,datum(joint("Neck")));

  const p=new Vector3(),radial=new Vector3();
  if(!long){
    // A small ease allowance around the upper arm. Release the skin
    // immediately below the cuff, without touching the elbow or wrist.
    const local=bind.clone().invert(),axis=new Vector3();
    for(let i=0;i<position.count;i++){
      if(uv.getY(i)>2/3)continue;
      p.fromBufferAttribute(position,i).applyMatrix4(bind);
      const {at,elbow}=p.x>0?left:right;
      if(Math.abs(p.x)<Math.abs(at.x)-.008||p.y<elbow.y-.02||p.y>at.y+.024)continue;
      axis.subVectors(elbow,at);
      const a=radial.subVectors(p,at).dot(axis)/axis.lengthSq();
      if(a<=.051||a>=.72)continue;
      radial.addScaledVector(axis,-a);
      const w=smoothstep(a,.051,.281)*(1-smoothstep(a,.43,.72))*
        (1-smoothstep(radial.length(),.068,.095));
      p.addScaledVector(radial,w*(uv.getX(i)<.5?-.194:.047));
      p.applyMatrix4(local);
      position.setXYZ(i,p.x,p.y,p.z);
    }
    position.needsUpdate=true;
  }
  const temp=new Float32Array(skeleton.bones.length);
  const candidates:number[]=[];
  const add=(id:number,value:number)=>{
    if(!temp[id]&&value>0)candidates.push(id);
    temp[id]+=value;
  };
  const byWeight=(a:number,b:number)=>temp[b]-temp[a];
  for(let i=0;i<position.count;i++){
    if(uv.getX(i)<.5||uv.getY(i)>2/3)continue;
    p.fromBufferAttribute(position,i).applyMatrix4(bind);
    const {arm,fore,at,elbow,axis}=p.x>0?left:right;
    const size=at.y/.416;
    const x=Math.sign(p.x)*(p.x-at.x)/size,y=(p.y-at.y)/size;
    if(x<-.108||x>.312||y<-.352||y>.086)continue;
    const collar=y-.36*x;
    let k=smoothstep(x,-.108,-.067)*(1-smoothstep(x,.236,.313))*
      smoothstep(y,-.344,-.223)*(1-smoothstep(collar,-.046,.061));
    // Keep the short double hem on the upper arm as it rolls forward.
    if(!long)k*=1-smoothstep(.661*x-.75*y,.056,.128);
    if(k<=0)continue;
    const sleeve=long?smoothstep(x-.03*y,-.137,.137)*smoothstep(y,-.267,-.172):
      smoothstep(x-.037*y,-.134,.078)*smoothstep(y,-.212,-.112);
    const total=lerp(sleeve,1,smoothstep(x,.061,.141));
    // Signed distance from the bisecting plane through the elbow.
    const h=radial.subVectors(p,elbow).dot(axis)/size;
    const lower=smoothstep(h,-.0645,.0645)*smoothstep(x,.038,.116);
    const offset=i*4;
    candidates.length=0;
    for(let j=offset;j<offset+4;j++)add(index[j],weight[j]*(1-k));
    add(arm,255*k*total*(1-lower));
    add(fore,255*k*total*lower);
    add(chest,255*k*(1-total));
    candidates.sort(byWeight);
    // Keep the packed weight sum exact after dropping minor influences.
    let remain=255;
    for(let c=3;c>=1;c--){
      const a=candidates[c];
      index[offset+c]=a??0;
      weight[offset+c]=a===undefined?0:Math.round(temp[a]);
      remain-=weight[offset+c];
    }
    index[offset]=candidates[0];
    weight[offset]=remain;
    for(const bone of candidates)temp[bone]=0;
  }
  skinIndex.needsUpdate=skinWeight.needsUpdate=true;
}
