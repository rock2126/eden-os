import * as THREE from "three";
import {faceOf} from "./facialShape";

export type EyeFrame={
  center:THREE.Vector3;
  forward:THREE.Vector3;
  up:THREE.Vector3;
  right:THREE.Vector3;
  spacing:number;
};
// A pair of seats can move together (on a boat, for example). Share
// world-space eye positions without adding boat-local poses to foot traffic.
export function conversation(){
  const seats:Array<EyeFrame|undefined>=[];
  const seat=(id:number)=>(view?:EyeFrame)=>{
    seats[id]=view;
    return seats[1-id]?.center;
  };
  return [seat(0),seat(1)] as const;
}
export type Seatmate=ReturnType<typeof conversation>[number];

export function eyeFrame(body:THREE.SkinnedMesh,head:THREE.Bone){
  const {frame}=faceOf(body.geometry);
  const bind=body.skeleton.boneInverses[body.skeleton.bones.indexOf(head)].clone().multiply(body.bindMatrix);
  const local=new THREE.Vector3(frame.x,frame.y,frame.z).applyMatrix4(bind);
  const span=frame.w*bind.getMaxScaleOnAxis();
  const center=new THREE.Vector3(),forward=new THREE.Vector3(),up=new THREE.Vector3(),right=new THREE.Vector3();
  const target=new THREE.Vector3(),toHead=new THREE.Matrix3();
  const view:EyeFrame={center,forward,up,right,spacing:span};
  return {view,update(){
    head.updateWorldMatrix(true,false);
    const mat=head.matrixWorld;
    center.copy(local).applyMatrix4(mat);
    up.setFromMatrixColumn(mat,1).normalize();
    forward.setFromMatrixColumn(mat,2).normalize();
    right.setFromMatrixColumn(mat,0);
    view.spacing=span*right.length();
    right.normalize();
    return view;
  },lookAt(point?:THREE.Vector3){
    if(!point)return;
    // Undo both the resident proportions and the head scale. The world
    // columns aren't orthogonal when a scaled character bows their head.
    toHead.setFromMatrix4(head.matrixWorld).invert();
    target.subVectors(point,center).applyMatrix3(toHead);
    const {x,y,z}=target;
    if(z<.136)return;
    // Start at the two globe pivots in expressionVertex. It turns XZ
    // first, then YZ. Store their average yaw and half-difference.
    const depth=z+.248*span;
    const range=Math.hypot(y,depth);
    const a=Math.atan2(x+.5*span,range),b=Math.atan2(x-.5*span,range);
    return target.set(
      THREE.MathUtils.clamp(.5*(a+b),-.428,.428),
      THREE.MathUtils.clamp(Math.atan2(y,depth),-.366,.273),
      Math.min(.142,.5*(a-b))
    );
  }};
}
