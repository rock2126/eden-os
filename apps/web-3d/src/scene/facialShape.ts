import * as THREE from "three";
import type { ResidentAppearance } from "@eden/shared";

// Skin panels in all resident atlases share the same MakeHuman UVs. Mesh
// optimization reorders vertices and deletes skin hidden by different clothes,
// so vertex indices are not interchangeable between two people.
type Face = {
  frame: THREE.Vector4;
  eyeIndex: number;
  landmarks: Map<number,number>;
  mouth: number;
};

const { lerp, smoothstep }=THREE.MathUtils;
const cache=new WeakMap<THREE.BufferGeometry,Face>();
const uvKey=(u:number,v:number)=>Math.round(u*65535)*65536+Math.round(v*65535);

export function faceOf(geometry:THREE.BufferGeometry):Face{
  const prior=cache.get(geometry);
  if(prior)return prior;
  const {uv,position}=geometry.attributes;
  const eyes=new THREE.Box3();
  let eyeIndex=-1;
  const point=new THREE.Vector3();
  const landmarks=new Map<number,number>();
  for(let i=0;i<uv.count;i++){
    const u=uv.getX(i),v=uv.getY(i);
    if(u>.75&&u<.875&&v>2/3&&v<5/6){
      eyes.expandByPoint(point.fromBufferAttribute(position,i));
      eyeIndex=i;
    }
    else if(u<.5&&v<2/3&&position.getY(i)>.45)landmarks.set(uvKey(u,v),i);
  }
  // Quantized position attributes use separate origins and scales for each
  // GLB. Work in units of eye spacing with the corneas as the depth datum.
  const centre=eyes.getCenter(new THREE.Vector3());
  const span=eyes.getSize(new THREE.Vector3());
  const width=span.x-span.y;
  if(width<=.01||!Number.isFinite(width))throw new Error("Missing resident eye geometry");
  const frame=new THREE.Vector4(centre.x,centre.y,eyes.max.z,width);
  const lip=landmarks.get(29489*65536+22577);
  const mouth=lip===undefined?-1.12:(position.getY(lip)-centre.y)/width;
  const result={frame,mouth,landmarks,eyeIndex};
  cache.set(geometry,result);
  return result;
}

// Apply the actual eye weights to the centre of the eyeballs, including the
// fitted head scale and each model's quantization transform.
export function eyeLevel(mesh:THREE.SkinnedMesh) {
  const {frame,eyeIndex}=faceOf(mesh.geometry);
  const centre=new THREE.Vector3(frame.x,frame.y,frame.z);
  return mesh.applyBoneTransform(eyeIndex,centre).applyMatrix4(mesh.matrixWorld).y;
}

function relative(p:THREE.Vector3,mesh:THREE.BufferGeometry,index:number,frame:THREE.Vector4){
  const attr=mesh.attributes.position;
  return p.set(attr.getX(index)-frame.x,attr.getY(index)-frame.y,attr.getZ(index)-frame.z).divideScalar(frame.w);
}

// Fit both parental profiles into the child's own rig. Ease out at the
// eyelids, ears, neck and hairline to keep fitted accessories in place.
export function inheritFace(
  base:THREE.BufferGeometry, first:THREE.BufferGeometry, second:THREE.BufferGeometry,
  appearance:ResidentAppearance
){
  if(!appearance.blend)return base;
  const child=faceOf(base),a=faceOf(first),b=faceOf(second);
  const out=base.clone();
  const {position,normal}=out.attributes;
  const p=new THREE.Vector3(),pa=new THREE.Vector3(),pb=new THREE.Vector3();
  const n=new THREE.Vector3(),na=new THREE.Vector3(),nb=new THREE.Vector3();
  const f=child.frame;
  const {blend,seed}=appearance;
  const bridge=((seed>>>9)%101-50)/1550;
  const jaw=((seed>>>17)%101-50)/1220;
  const cheeks=(seed%101-50)/1900;
  for(const [key,i] of child.landmarks){
    const j=a.landmarks.get(key),k=b.landmarks.get(key);
    if(j===undefined||k===undefined)continue;
    relative(p,base,i,f);
    const x=Math.abs(p.x);
    const exposure=smoothstep(p.z,-.98,-.33)*(1-smoothstep(p.y,.05,.66))
      *smoothstep(p.y,-2.33,-1.65)*(1-smoothstep(x,.92,1.32));
    if(!exposure)continue;
    const weight=exposure*.74*smoothstep(Math.hypot(x-.5,p.y*1.38),.26,.49);
    if(weight<=0)continue;
    relative(pa,first,j,a.frame);
    relative(pb,second,k,b.frame);
    const target=pa.lerp(pb,blend);
    // Correct only local profile features. Registration mismatches at UV seams
    // cannot pull a vertex across the face.
    const amount=weight*Math.min(1,.26/Math.max(.001,target.distanceTo(p)));
    const nose=Math.exp(-x*x*12-(p.y+.52)**2*3);
    const chin=smoothstep(-p.y,1.16,1.58);
    const cheek=Math.exp(-((x-.61)**2+(p.y+.53)**2)*5);
    p.lerp(target,amount);
    p.z+=weight*(bridge*nose+cheeks*cheek);
    p.x*=1+weight*chin*jaw;
    position.setXYZ(i,f.x+f.w*p.x,f.y+f.w*p.y,f.z+f.w*p.z);
    n.fromBufferAttribute(base.attributes.normal,i);
    na.fromBufferAttribute(first.attributes.normal,j);
    nb.fromBufferAttribute(second.attributes.normal,k);
    n.lerp(na.lerp(nb,blend),amount).normalize();
    normal.setXYZ(i,n.x,n.y,n.z);
  }
  cache.set(out,{...child,mouth:lerp(child.mouth,lerp(a.mouth,b.mouth,blend),.74)});
  return out;
}

export function blinkAt(time:number,seed:number){
  const cycle=3.08+(seed%185)*.014;
  const t=(time+(seed%819)*.027)%cycle;
  return smoothstep(t,0,.067)*(1-smoothstep(t,.078,.194));
}

// Skin/eyelashes close over the cornea. The jaw opens only on the speaking
// side of a conversation, with a small horizontal pull at the lip corners.
export const expressionVertex=/* glsl */`
  if (position.y > .45) {
    vec3 q=(position-uEyes.xyz)/uEyes.w;
    float ax=abs(q.x);
    bool skin=uv.x<.5 && uv.y<.66667;
    bool iris=uv.x>.75 && uv.x<.875 && uv.y>.66667 && uv.y<.83333;
    bool lashes=uv.x>.75 && uv.x<.875 && uv.y>.83333;
    if(iris) {
      transformed.z-=uEyes.w*.105*uBlink;
    } else if(skin||lashes) {
      float lid=(1.-smoothstep(.185,.325,abs(ax-.5)))*
        (1.-smoothstep(.105,.188,abs(q.y)))*smoothstep(-.23,-.07,q.z);
      transformed.y-=uEyes.w*lid*(q.y+.047)*uBlink;
      transformed.z+=uEyes.w*lid*.025*uBlink;
      float chin=smoothstep(-.62,-.21,q.z)*(1.-smoothstep(.34,1.,ax))*
        smoothstep(uMouth-.11,uMouth+.045,2.*uMouth-q.y)*smoothstep(-2.25,-1.5,q.y);
      transformed.y-=uEyes.w*chin*.078*uSpeech;
      transformed.z-=uEyes.w*chin*.016*uSpeech;
    }
  }
`;
