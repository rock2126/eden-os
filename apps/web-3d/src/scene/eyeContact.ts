import * as THREE from "three";
import {faceOf} from "./facialShape";

export type EyeFrame={
  center:THREE.Vector3;
  forward:THREE.Vector3;
  up:THREE.Vector3;
  right:THREE.Vector3;
  spacing:number;
};
export function eyeFrame(body:THREE.SkinnedMesh,head:THREE.Bone){
  const {frame}=faceOf(body.geometry);
  const bind=body.skeleton.boneInverses[body.skeleton.bones.indexOf(head)].clone().multiply(body.bindMatrix);
  const local=new THREE.Vector3(frame.x,frame.y,frame.z).applyMatrix4(bind);
  const span=frame.w*bind.getMaxScaleOnAxis();
  const center=new THREE.Vector3(),forward=new THREE.Vector3(),up=new THREE.Vector3(),right=new THREE.Vector3();
  const target=new THREE.Vector3();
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
    target.subVectors(point,center);
    const depth=target.dot(forward);
    if(depth<.136)return;
    // Express the fixation in the already-turned head's coordinate
    // system. Reapplying the body-to-partner yaw would overshoot.
    const x=target.dot(right),y=target.dot(up);
    return target.set(
      THREE.MathUtils.clamp(Math.atan2(x,depth),-.428,.428),
      THREE.MathUtils.clamp(Math.atan2(y,Math.hypot(x,depth)),-.366,.273),
      Math.min(.097,Math.atan2(view.spacing*.5,depth)),
    );
  }};
}
