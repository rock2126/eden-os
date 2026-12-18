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

// Fitted clothes share the original skin stream. Only indexed faces are
// visible, so unused vertices from the old skirt must not prop up a hand.
type Samples={hand:number[];lap:number[]};
const lapSamples=new WeakMap<THREE.BufferGeometry,Record<string,Samples>>();
function contactVertices(mesh:THREE.SkinnedMesh,side:string){
  const {geometry}=mesh;
  let list=lapSamples.get(geometry);
  if(!list){
    const {skinIndex}=geometry.attributes;
    const names=mesh.skeleton.bones.map(b=>b.name);
    const used=new Uint8Array(skinIndex.count);
    if(geometry.index)for(const i of geometry.index.array)used[i]=1;
    else used.fill(1);
    list={Left:{hand:[],lap:[]},Right:{hand:[],lap:[]}};
    for(let i=0;i<skinIndex.count;i++){
      if(!used[i])continue;
      const name=names[skinIndex.getX(i)];
      if(name==="Hips"){list.Left.lap.push(i);list.Right.lap.push(i)}
      else if(name==="LeftLeg"||name==="LeftUpLeg")list.Left.lap.push(i);
      else if(name==="RightLeg"||name==="RightUpLeg")list.Right.lap.push(i);
      else if(name.startsWith("LeftHand"))list.Left.hand.push(i);
      else if(name.startsWith("RightHand"))list.Right.hand.push(i);
    }
    lapSamples.set(geometry,list);
  }
  return list[side];
}

// At the first relaxed frame on a new chair, measure the skinned hand
// against its trouser leg in rig space. No per-frame or per-vertex objects.
const sample=new V();
let fingers=new Float32Array(0);
export function lapOffset(mesh:THREE.SkinnedMesh,hip:THREE.Bone,side:string){
  const {hand,lap}=contactVertices(mesh,side);
  hip.updateWorldMatrix(true,true);
  const frame=hip.parent!.matrixWorld.clone().invert().multiply(mesh.bindMatrixInverse.clone().invert());
  if(fingers.length<3*hand.length)fingers=new Float32Array(3*hand.length);
  let n=0,z0=Infinity,z1=-Infinity,x0=Infinity,x1=-Infinity;
  for(const i of hand){
    mesh.getVertexPosition(i,sample).applyMatrix4(frame);
    sample.toArray(fingers,n);
    z0=Math.min(z0,sample.z);z1=Math.max(z1,sample.z);
    x0=Math.min(x0,sample.x);x1=Math.max(x1,sample.x);
    n+=3;
  }
  let gap=Infinity;
  for(const i of lap){
    mesh.getVertexPosition(i,sample).applyMatrix4(frame);
    const {x,y,z}=sample;
    if(z<z0-.026||z>z1+.026||x<x0-.026||x>x1+.026||y<hip.position.y-.111)continue;
    // Upper envelope with a rounded footprint. Bridge the small gaps
    // between adjacent vertices with the radius of a finger pad.
    for(let j=0;j<n;j+=3){
      const dx=x-fingers[j],dz=z-fingers[j+2];
      const distance=dx*dx+dz*dz;
      if(distance<.00067)gap=Math.min(gap,fingers[j+1]-y+7.3*distance);
    }
  }
  return Number.isFinite(gap)?THREE.MathUtils.clamp(-gap+.0005,-.025,.036):0;
}
