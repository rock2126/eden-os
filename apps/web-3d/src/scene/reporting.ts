import {MathUtils,Vector3,Quaternion,Bone,Euler,type SkinnedMesh,type Object3D} from "three";
import {eyeY,eyeZ,spacing} from "./anime/head";
import type {Duty} from "./duty";

const {lerp,smoothstep}=MathUtils;
export type Equipment="camera"|"recorder";
export function fieldKit(duty:Duty):Equipment|undefined{
  if(duty==="press")return "camera";
  if(duty==="sound")return "recorder";
}

export function shotTime(t:number){
  const phase=t%9.86;
  return smoothstep(phase,.84,2.05)*(1-smoothstep(phase,5.88,7.2));
}

function release(t:number){
  const phase=t%9.86;
  return 1-smoothstep(Math.min(Math.abs(phase-3.53),Math.abs(phase-5.12)),.037,.122);
}

export const eyecup=.048;
export type EquipmentPose=ReturnType<typeof attachment>["frame"];

// Evaluate in metres relative to the person's floor contact. The camera,
// hands and LCD all use the same physical frame, including during lift.
export function attachment(mesh:SkinnedMesh,head:Bone,hip:Bone){
  const local=new Vector3(-spacing*.5,eyeY,eyeZ);
  const scale=hip.parent!.scale;
  // The eyecup rests against the animated brow in head-local metres.
  const relief=eyecup+.022;
  const headset=new Vector3(.135,.037,-.063);
  const length=mesh.skeleton.getBoneByName("LeftHandMiddle1")!.position.length();
  const frame={
    length,scale,
    listener:new Vector3(),ear:new Vector3(),aim:new Quaternion(),
    relief,
    kind:"camera" as Equipment,lift:0,release:0,
    center:new Vector3(),rotation:new Quaternion()
  };
  const view=new Quaternion(),rot=new Euler(0,0,0,"YXZ"),eye=new Vector3(),back=new Vector3();
  return {frame,update(kind:Equipment,t:number){
    const {center,rotation}=frame;
    frame.kind=kind;
    const amount=shotTime(t);
    const handY=hip.position.y*scale.y;
    if(kind==="camera"){
      frame.release=release(t);
      frame.lift=amount;
      eye.copy(local);
      view.identity();
      let b:Object3D|null=head;
      while(b instanceof Bone){
        eye.multiply(b.scale).applyQuaternion(b.quaternion).add(b.position);
        view.premultiply(b.quaternion);
        b=b.parent;
      }
      eye.multiply(scale);
      back.set(0,0,relief).applyQuaternion(view);
      const arc=Math.sin(Math.PI*amount);
      center.set(-.023,handY+.342*scale.y,.307).lerp(eye.add(back),amount);
      center.z+=arc*.098;
      center.y+=arc*.014;
      rotation.setFromEuler(rot.set(.384+.041*Math.sin(t*1.2),-.034,-.042)).slerp(view,amount);
    }else{
      frame.lift=amount;
      frame.release=.5+.5*Math.sin(3.7*t);
      center.set(-.122+.038*Math.sin(t*.77),handY+lerp(.224,.375,amount)*scale.y,.31+.067*amount);
      rotation.setFromEuler(rot.set(.58-.32*amount,.158*Math.sin(.77*t),.022*Math.sin(t*.91)));
      // A free hand moves from the thigh to the outside of the ear pad.
      const {ear,aim,listener}=frame;
      ear.copy(headset);
      aim.identity();
      let b:Object3D|null=head;
      while(b instanceof Bone){
        ear.multiply(b.scale).applyQuaternion(b.quaternion).add(b.position);
        aim.premultiply(b.quaternion);
        b=b.parent;
      }
      ear.multiply(scale);
      const arc=Math.sin(Math.PI*amount);
      listener.set(.14,handY+.128,.346).lerp(back.set(.0357+.142*(length-.1),-.013,.002).applyQuaternion(aim).add(ear),amount);
      listener.x+=.17*arc;
      listener.z+=.173*arc;
    }
    return frame;
  }};
}

export function contactPoint(p:EquipmentPose,side:number,out:Vector3){
  if(p.kind==="camera"){
    // Right index on the shutter, left palm under the focus ring.
    if(side<0)out.set(-.101-.18*(p.length-.1),-.023,.0436);
    else out.set(-.006,-.111+.037*(p.scale.x-1),.078);
  }else if(side<0)out.set(-.06-.021*(p.scale.x-1),-.026,.042);
  else return out.copy(p.listener);
  return out.applyQuaternion(p.rotation).add(p.center);
}
