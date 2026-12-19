import {MathUtils,Vector3} from "three";
import type {MacroWeather} from "@eden/shared";
import {flyGull,newGull,period} from "./gullMotion";
import {fishingTrip} from "./seamanship";
import type {Lens} from "./tourCamera";

const bird=newGull();
const {sin,cos}=Math;
const {clamp,euclideanModulo:wrap}=MathUtils;

export function gullCamera(time:number,weather:MacroWeather,night:boolean,portrait:boolean,aspect:number,
  p:Vector3,aim:Vector3,lens:Lens){
  const t=wrap(time,period);
  const resting=night||weather==="typhoon";
  flyGull(bird,time,weather,fishingTrip.boat,night);
  const {x,y,z}=bird.position;
  const scale=portrait?clamp(.731/aspect,1.17,2.31):clamp(1.171/aspect,1,1.381);
  aim.copy(bird.position);
  if(t<4.14||resting){
    const close=t<4.14||t>26.4;
    const a=.493+.226*sin(time*.51);
    const r=(close?.884:1.763)*scale;
    p.set(x+sin(a)*r,y+(close?.164:.067)+.051*cos(time*.73),z+cos(a)*r);
    if(close){aim.y+=.046;aim.x+=.046}else aim.y-=.167;
    lens.shot=close?"watch":"beacon";
  }else if(t<8.93){
    const r=(1.691+.192*sin(.74*t))*scale*(portrait?1.227:1.076);
    p.set(x+(.92-.39*(t-4.14))*scale,y+.443,z+r);
    aim.x+=.132;
    lens.shot="launch";
  }else if(t<13.43){
    p.set(x-2.617*scale,y+1.403,z-1.741*scale);
    aim.z-=.114;
    lens.shot="sound";
  }else if(t<17.28){
    p.set(x+.761*scale,y+.654,z-2.21*scale);
    aim.x-=.105;
    lens.shot="return";
  }else if(t<21.68){
    // Ease backwards as the bank brings both wingtips across frame.
    const back=MathUtils.smoothstep(t,17.817,20.392);
    const range=scale*(portrait?1.467+.247*back:1.238+.189*back);
    p.set(x+.683*range,y+.105*sin(t),z+1.216*range);
    aim.x+=.083;
    lens.shot="skimming";
  }else if(t<25.13){
    const r=scale*(portrait?1.133:1);
    p.set(x-1.784*r,y+1.148,z+.864*r);
    aim.z-=.09;
    lens.shot="wings";
  }else if(t<28.23){
    p.set(x+.763*scale,y+.59,z+1.93*scale);
    lens.shot="bank";
  }else{
    const r=scale*(portrait?1.286:1.134);
    p.set(x+.761*r,y+.316,z+1.416*r);
    aim.y-=.087;
    lens.shot="land";
  }
}

export function constrainGull(p:Vector3){
  // Prevent manual orbit and dolly from crossing a container quay or
  // dropping below the chop. The trawler has a 5.4 m mast.
  p.z=clamp(p.z,52.16,80.3);
  p.x=clamp(p.x,-62.57,-23.11);
  const h=fishingTrip.boat;
  const d=Math.hypot(p.x-h.x,p.z-h.z);
  p.y=Math.max(.392,p.y,5.944*(1-MathUtils.smoothstep(d,4.56,6.917)));
}
