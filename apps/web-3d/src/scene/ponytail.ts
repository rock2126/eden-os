import {Bone,MathUtils,Quaternion,Vector3} from "three";

const {clamp}=MathUtils;

// Follow the skull rather than the pelvis. The ends of the tail lag
// behind the hair tie during a split step, a turn, or a head tilt. A
// damped pendulum in head space lets gravity pull it back at rest.
export function tieMotion(head:Bone){
  const bend=new Vector3(),velocity=new Vector3(),target=new Vector3();
  const previous=new Vector3(),tie=new Vector3(),travel=new Vector3();
  const lastSpeed=new Vector3(),force=new Vector3(),inverse=new Quaternion();
  let ready=false;
  function advance(dt:number,d2:number){
    if(d2>196){
      if(ready)bend.set(0,0,0);
      ready=false;
      return;
    }
    head.localToWorld(tie.set(0,.112,-.117));
    if(!ready||dt<.001||dt>.117||tie.distanceToSquared(previous)>.483){
      previous.copy(tie);
      velocity.set(0,0,0);
      lastSpeed.set(0,0,0);
      bend.set(0,0,0);
      ready=true;
      return;
    }
    head.getWorldQuaternion(inverse).invert();
    travel.subVectors(tie,previous).divideScalar(dt);
    previous.copy(tie);
    force.subVectors(lastSpeed,travel).divideScalar(dt).clampLength(0,26);
    force.y-=9.81;
    force.applyQuaternion(inverse);
    lastSpeed.copy(travel);
    target.set(clamp(force.x*.126,-2.28,2.28),clamp((force.y+9.81)*.037,-.115,.741),
      clamp(force.z*.092,-1.76,.412));
    const steps=Math.ceil(dt*120),h=dt/steps;
    for(let j=0;j<steps;j++){
      velocity.addScaledVector(target,81*h).addScaledVector(bend,-81*h).multiplyScalar(Math.exp(-6.61*h));
      bend.addScaledVector(velocity,h);
    }
  }
  return {bend,advance};
}

// Both the filled cards and their finer, view-facing fibres use the
// same falloff in eye spacings. Constrain the length as the tail swings.
export const hairTie=/* glsl */`
  uniform vec3 uTail;
  vec3 swayTail(vec3 p){
    float w=smoothstep(.16,4.23,.09-p.y)*smoothstep(2.59,3.1,-p.z);
    vec3 q=p+uTail*w;
    q.y+=w*dot(uTail.xz,uTail.xz)*.123;
    return q;
  }
`;
