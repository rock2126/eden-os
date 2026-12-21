import {Vector3} from "three";
import {distance,type FootPoint} from "./pedestrians";
import type {ResidentJourney} from "./residentJourney";
import {signalAt} from "./trafficRules";

export function pathLength(start:FootPoint,path:readonly FootPoint[]){
  let metres=0,p=start;
  for(const q of path){metres+=distance(p,q);p=q}
  return metres;
}

// Directions are relative to the walker, with the same +Z-forward yaw as
// the feet and the camera. Never report a crossing before reaching its kerb.
export function directions(trip:ResidentJourney){
  const {body:b,phase,path,target}=trip;
  const next=path[0],turn=path[1],v=target.visit;
  const metres=pathLength(b,path);
  const destination=v?.location??"当前位置";
  let instruction="";
  const crossings=path.filter(p=>p.crossing).length;
  const outside=phase==="outside";
  const walking=outside||phase==="lobby"||phase==="floor";
  if(walking&&next){
    if(b.wait==="signal"&&next.crossing){
      const q=next.crossing;
      const lamp=signalAt(q,b.clock);
      const t=((b.clock+(q.offset??0))%31+31)%31;
      instruction=lamp.walk?"等候过街":"等绿灯 · "+Math.max(1,Math.ceil((16.8-t+31)%31))+" 秒";
    }else if(b.wait==="car")instruction="等来车通过";
    else if(b.wait==="queue")instruction="等前方行人让出空间";
    else if(next.crossing)instruction=b.crossingChoice?.violation?"留意来车 · 闯红灯":"沿斑马线过街";
    else if(turn?.crossing)instruction="到路口观察信号";
    else if(b.detour===next)instruction="绕过前方行人";
    else if(turn){
      const x=next.x-b.x,z=next.z-b.z,dx=turn.x-next.x,dz=turn.z-next.z;
      const corner=Math.atan2(x*dz-z*dx,x*dx+z*dz);
      instruction=Math.abs(corner)<.367?"沿步道直行":
        Math.abs(corner)>2.572?"前方折返":Math.max(1,Math.round(distance(b,next)))+" 米后"+(corner>0?"右转":"左转");
    }else instruction=v?.venue==="home"&&outside?"从大厅乘电梯":"即将到达";
  }else if(phase==="rest")instruction=b.tennis?.playing?"正在对练":b.tennis?(b.activityLabel?.includes("雨势")?"暂停训练":"等待球友"):
    b.lying?"睡眠中":b.sitting?"已入座":"已到达";
  else instruction=b.activityLabel??"前往目的地";
  return {destination,title:v?.title??"",reason:v?.reason??"",instruction,
    crossings,metres,walking:walking&&path.length>0,phase};
}

// Fit the active leg into the part of the canvas left by the inspector.
// No path is generated for an elevator shaft, car, boat or an idle pose.
export function routeFrame(trip:ResidentJourney,w:number,h:number,fov:number,eye:Vector3,look:Vector3){
  const {body,path}=trip;
  if(!path.length||body.vehicleId)return false;
  let x0=body.x,x1=x0,z0=body.z,z1=z0;
  for(const p of path){x0=Math.min(x0,p.x);x1=Math.max(x1,p.x);z0=Math.min(z0,p.z);z1=Math.max(z1,p.z)}
  const drawer=w<=820,occupied=drawer?0:Math.min(.48,389/w);
  const tan=Math.tan(fov*Math.PI/360),aspect=w/h;
  const height=Math.max(body.apartment?8:28,(x1-x0+9)/(1.62*tan*aspect*(1-occupied)),
    (z1-z0+11)/(1.58*tan*(drawer?.54:1)));
  look.set((x0+x1)*.5+height*tan*aspect*occupied,body.y,(z0+z1)*.5+(drawer?.481:0)*height*tan);
  eye.set(look.x,look.y+height,look.z+height*.104);
  return true;
}
