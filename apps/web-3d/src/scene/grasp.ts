import * as THREE from "three";
import {bench,clayRadius,rollingHeight} from "./station";

const V=THREE.Vector3;
// A resident's hands can have a different breadth, finger length and scale
// from those of the person who last used the same workbench. Measure once
// after the grip has settled, then reuse the offset on every stroke.
function sampleHand(mesh:THREE.SkinnedMesh,center:THREE.Bone,side:number){
  const rig=mesh.skeleton.getBoneByName("Hips")!.parent!;
  center.parent!.updateWorldMatrix(true,true);
  const frame=rig.matrixWorld.clone().invert();
  const origin=center.getWorldPosition(new V()).applyMatrix4(frame);
  // getVertexPosition ends in bindMatrixInverse, which the renderer
  // refreshes after useFrame. Undo that exact matrix even on first use.
  frame.multiply(mesh.bindMatrixInverse.clone().invert());
  const names=mesh.skeleton.bones.map(b=>b.name);
  const prefix=side>0?"LeftHand":"RightHand";
  const {skinIndex,uv}=mesh.geometry.attributes;
  const points:{p:THREE.Vector3;thumb:boolean}[]=[];
  for(let i=0;i<skinIndex.count;i++){
    const name=names[skinIndex.getX(i)];
    if(uv.getX(i)>.5||uv.getY(i)>2/3||!name.startsWith(prefix))continue;
    const p=mesh.getVertexPosition(i,new V()).applyMatrix4(frame).sub(origin).multiply(rig.scale);
    p.x*=side;
    points.push({p,thumb:name.includes("Thumb")});
  }
  return points;
}

export function handleGrip(mesh:THREE.SkinnedMesh,center:THREE.Bone,side:number){
  const points=sampleHand(mesh,center,side);
  let best=Infinity;
  const result={height:.041,depth:.026};
  // Find the shallowest comfortable arch over the grip that still
  // leaves the thumb on the near side and clears the pastry board.
  for(let n=0;n<=34;n++){
    const h=.027+.001*n;
    let low=-.01,high=.048,heel=1;
    for(const {p,thumb} of points){
      const radius=p.x<-.07?.036:.016;
      const y=h+p.y;
      heel=Math.min(heel,y+rollingHeight-bench);
      if(Math.abs(y)>radius)continue;
      const edge=Math.sqrt(radius**2-y**2);
      if(thumb)high=Math.min(high,-p.z-edge);
      else low=Math.max(low,-p.z+edge);
    }
    const depth=THREE.MathUtils.clamp(low,.009,.041);
    const cost=Math.abs(high-low)+3*Math.max(0,low-high)+.12*Math.abs(h-.039)+
      6*Math.abs(depth-low)+4*Math.max(0,.005-heel);
    if(cost<best){best=cost;result.depth=depth;result.height=h}
  }
  return result;
}

// The pot is a surface of revolution. Tabulate the radial offset of the
// palm over its profile so that a changing radius cannot cut the fingers.
export function clayGrip(mesh:THREE.SkinnedMesh,center:THREE.Bone,side:number){
  const points=sampleHand(mesh,center,side);
  const table=new Float32Array(52);
  for(let i=0;i<table.length;i++){
    const h=.025+i*.002;
    let gap=0;
    for(const {p} of points){
      const y=h+.051+p.y;
      const radius=clayRadius(Math.min(.151,y));
      const r2=radius**2-(p.z-.027)**2-Math.max(0,y-.151)**2*4;
      if(r2>0)gap=Math.max(gap,Math.sqrt(r2)-p.x);
    }
    table[i]=gap;
  }
  return (h:number)=>{
    const t=THREE.MathUtils.clamp((h-.025)*500,0,50);
    const i=Math.floor(t);
    return THREE.MathUtils.lerp(table[i],table[i+1],t-i);
  };
}
