import * as THREE from "three";

export const homeKeys={height:.7975+.0195,depth:.572};
export const labKeys={height:.9605-.14+.021,depth:.576};
export const typingPitch=-.057,typingYaw=.169;
const {clamp,lerp}=THREE.MathUtils;

type Finger={base:THREE.Bone;middle:THREE.Bone;end:THREE.Bone};

// The index, ring and pinky are splayed and their pads lie at different
// heights. Measure the underside of each skinned fingertip as it curls.
// Build only on the first keystroke. Queries afterwards are scalar lookups.
export function padLookup(mesh:THREE.SkinnedMesh,axis:THREE.Vector3,forward:THREE.Vector3,fingers:Finger[]){
  const up=new THREE.Vector3().crossVectors(forward,axis).normalize();
  up.multiplyScalar(Math.hypot(1,typingYaw)).addScaledVector(forward,typingPitch).normalize();
  const offsets=fingers.map(()=>[] as THREE.Vector3[]);
  const index=fingers.map(f=>mesh.skeleton.bones.indexOf(f.end));
  const {position,skinIndex,uv}=mesh.geometry.attributes;
  for(let i=0;i<position.count;i++){
    const id=skinIndex.getX(i);
    const j=index.indexOf(id);
    if(j<0||uv.getX(i)>.5||uv.getY(i)>2/3)continue;
    offsets[j].push(new THREE.Vector3().fromBufferAttribute(position,i)
      .applyMatrix4(mesh.bindMatrix).applyMatrix4(mesh.skeleton.boneInverses[id]));
  }
  const a=new THREE.Vector3(),n=new THREE.Vector3();
  const start=-.29,step=.012,nSteps=72;
  const table=fingers.map(({base,middle,end},i)=>{
    const heights=new Float32Array(nSteps);
    let lowest=Infinity;
    for(let k=0;k<nSteps;k++){
      const curl=start+step*k;
      a.copy(end.position).applyAxisAngle(axis,curl*1.14).add(middle.position)
        .applyAxisAngle(axis,curl*.79).add(base.position).sub(fingers[1].base.position);
      n.copy(up).applyAxisAngle(axis,-curl*2.56);
      let y=Infinity;
      for(const point of offsets[i])y=Math.min(y,n.dot(point));
      heights[k]=lowest=Math.min(lowest,up.dot(a)+y);
    }
    return heights;
  });
  return (i:number,height:number)=>{
    const row=table[i];
    if(!Number.isFinite(row[0]))return .05;
    let a=0,b=nSteps-1;
    while(b-a>1){
      const mid=(a+b)>>1;
      if(row[mid]>height)a=mid;
      else b=mid;
    }
    return start+step*lerp(a,b,clamp((row[a]-height)/Math.max(.000001,row[a]-row[b]),0,1));
  };
}
