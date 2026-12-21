import * as THREE from "three";

// Shared by the porcelain profile, wrist target and prop attachment.
export const lipRadius=.043;
export const lipHeight=.052;
export const sipAngle=-.512;
export function gripOffset(out:THREE.Vector3,sip:number){
  return out.set(.102,.006,-.017).applyAxisAngle(axis,sipAngle*sip);
}

const grip=new THREE.Vector3();
// The arm solves in rig space. The ceramic is an unscaled sibling,
// including in a turned chair or on a pitching boat.
export function positionCup(cup:THREE.Object3D,hand:THREE.Bone,sip:number){
  hand.getWorldPosition(cup.position);
  cup.parent?.worldToLocal(cup.position);
  cup.position.add(gripOffset(grip,sip));
  cup.rotation.x=sipAngle*sip;
}

export function lowerLip(){
  return new THREE.Vector3(0,.025,.126);
}

const rim=new THREE.Vector3(),handle=new THREE.Vector3(),axis=new THREE.Vector3(1,0,0);
export function drinkingHand(head:THREE.Bone,lip:THREE.Vector3,scale:THREE.Vector3,out:THREE.Vector3){
  out.copy(lip);
  let bone:THREE.Object3D|null=head;
  while(bone instanceof THREE.Bone){
    out.multiply(bone.scale).applyQuaternion(bone.quaternion).add(bone.position);
    bone=bone.parent;
  }
  // The vessel has the same diameter for everyone. Only its wearer is
  // scaled, so convert the physical handle-to-rim offset to rig units.
  rim.set(0,lipHeight,-lipRadius).applyAxisAngle(axis,sipAngle);
  return out.sub(rim.add(gripOffset(handle,1)).divide(scale));
}
