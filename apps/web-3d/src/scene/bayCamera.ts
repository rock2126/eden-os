import {MathUtils,type Vector3} from "three";
import type {MacroWeather} from "@eden/shared";
import type {Lens} from "./tourCamera";
import {makeLaunch,canalPeriod,canalPosition} from "./canalRoute";
import {squareWalk} from "./westWalks";
import {wheel} from "./westBay";

export const westShots={auto:"自动",wheel:"摩天轮",plaza:"广场",bench:"长椅"};
export type WestShot=keyof typeof westShots;
export const ridingShots={auto:"自动",follow:"追船",bow:"船头",stern:"后座"};
export type RidingShot=keyof typeof ridingShots;
const {sin,cos}=Math;
const {clamp,lerp,euclideanModulo:wrap}=MathUtils;

export function westAngle(time:number,choice:WestShot="auto"){
  const t=wrap(time,60);
  return choice==="auto"?t<10.8?"wheel":t<18.5?"plaza":t<25.61?"bench":t<28.743?"friend":t<31.62?"reply":
    t<37.28?"walk":t<48.726?"bridge":t<53.73?"lights":"reveal":choice;
}

export function westCamera(time:number,portrait:boolean,aspect:number,p:Vector3,aim:Vector3,lens:Lens){
  const t=wrap(time,60);
  const choice=lens.west??"auto";
  const angle=westAngle(time,lens.west);
  const wide=portrait?clamp(.471/aspect,1,1.31):1;
  lens.shot=angle;
  if(angle==="wheel"){
    const a=choice==="auto"?.994-.031*t:.861+.268*sin(time*.061);
    const radius=portrait?68.74*wide:56.833;
    p.set(wheel.x+radius*sin(a),12.514+3.8*sin(time*.116),wheel.z+radius*cos(a));
    aim.set(wheel.x+.473,portrait?15.112:16.981,wheel.z-1.396);
  }else if(angle==="plaza"){
    const dx=2.325*sin(time*.241);
    p.set(-452+dx,2.193+.217*cos(time*.426),portrait?54.955:55.914);
    aim.set(-452,portrait?9.123:6.964,portrait?85.421:82.05);
  }else if(angle==="bench"){
    const a=choice==="auto"?.43-.084*(t-18.5):.355*sin(time*.187);
    const d=portrait?3.687*wide:2.084;
    p.set(-457.39+d*sin(a),2.108+.048*cos(time*.392),71.8515-d*cos(a));
    aim.set(-457.39,portrait?1.813:1.884,71.824);
  }else if(angle==="friend"){
    p.set(-456.522+.047*sin(t*.53),2.014,70.923+.159*sin(t*.474));
    aim.set(-457.663,2.094,71.814);
  }else if(angle==="reply"){
    // Reverse over the other shoulder while staying on the plaza side
    // of the line between the two seated people.
    p.set(-458.177+.053*sin(t*.53),2.058,71.065+.119*sin(t*.474));
    aim.set(-457.077,2.058,71.788);
  }else if(angle==="walk"){
    const actor=squareWalk(time);
    const lift=portrait?3.4:2.59;
    p.set(-462.812-.463*cos(t*.412),2.15+.08*cos(t*.48),actor.z-lift);
    aim.set(actor.x,1.754,actor.z-.159);
  }else if(angle==="bridge"){
    const u=(t-37.28)/11.446;
    p.set(-412.78+4.23*cos(u*2.076),1.177+.192*sin(.469*t),32.792+.625*sin(.412*t));
    aim.set(-416.09-1.37*u,lerp(3.078,1.174,u),18+6.41*u*u*u);
  }else if(angle==="lights"){
    p.set(-451.86+1.44*sin(t*.383),1.434+.118*sin(t*.64),62.353);
    aim.set(-452,portrait?2.176:1.894,66);
  }else{
    const r=(t-53.73)/6.27;
    p.set(-475.25-8.13*r,4.78+6.441*r,portrait?150:133.65+6*r);
    aim.set(-456,portrait?14.22:14.79,90.13);
  }
}

const launch=makeLaunch();
export function canalAngle(time:number,choice:RidingShot="auto"){
  const t=wrap(time,canalPeriod);
  return choice==="auto"?t<11.483?"quarter":t<19.422?"wheel":t<25.53?"pilot":t<36.46?"high":
    t<45.37?"wide":t<51.65?"stern":t<62.22?"bow":t<72.614?"return":
      t<90.643?"pass":t<101.32?"turn":t<109.161?"bow":"follow":choice;
}

export function canalCamera(time:number,portrait:boolean,aspect:number,weather:MacroWeather,p:Vector3,aim:Vector3,lens:Lens){
  const {x,y,z,yaw}=canalPosition(launch,time,weather);
  const s=sin(yaw),c=cos(yaw);
  const t=wrap(time,canalPeriod);
  const shot=canalAngle(time,lens.riding);
  lens.shot=shot;
  const narrow=portrait?clamp(.514/aspect,1,1.25):1;
  function at(target:Vector3,side:number,h:number,fwd:number){
    target.set(x+c*side+s*fwd,h,z+c*fwd-s*side);
  }
  const rise=y+.69;
  const waterline=Math.max(.355,.955+rise*.713);
  const sight=.392+.89*rise;
  aim.set(x,sight,z);
  if(shot==="quarter"){
    const a=portrait?.653+t*.062:.72+t*.089;
    const r=portrait?16.61*narrow:7.89;
    at(p,r*sin(a),waterline+.586,r*cos(a));
  }else if(shot==="wheel"){
    p.set(x+(portrait?14.285:8.766),4.76+.572*sin(t*.405),z+(portrait?8.17:6.56));
    aim.set(x-.841,1.884,z-.934);
  }else if(shot==="pilot"){
    at(p,portrait?-2.363:-1.647,y+1.576+.061*sin(.9*t),2.012+.458*cos(.61*t));
    at(aim,-.326,y+1.328,.597);
  }else if(shot==="high"){
    const u=(t-25.53)/10.93;
    p.set(x-9.48+14.72*u,10.056+10.74*u,z+23.4+14.48*u);
    aim.set(x+1.31,3.88+2.6*u,z-4.139);
  }else if(shot==="wide"){
    p.set(x-3.249+1.704*sin(.58*t),2.069+.581*cos(.431*t),z+(portrait?17.39*narrow:9.641));
    aim.y+=.51;
  }else if(shot==="stern"){
    at(p,.127*sin(t*.353),y+1.421,.158);
    at(aim,portrait?-.59:0,y+(portrait?1.172:1.164),-1.26);
  }else if(shot==="bow"){
    at(p,-.391+.211*sin(.39*t),y+1.784,-.489);
    at(aim,0,y+1.118,2.842);
  }else if(shot==="return"){
    at(p,3.72,lerp(5.57,1.731,(t-62.22)/10.394),portrait?-12.82:-7.87);
    at(aim,0,sight,1.042);
  }else if(shot==="pass"){
    const a=portrait?.342+.094*sin((t-72.614)*.249):.637+.793*sin((t-72.614)*.142);
    const r=portrait?13.847*narrow:8.641;
    at(p,-sin(a)*r,waterline+.179,cos(a)*r);
  }else if(shot==="turn"){
    p.set(-418.513+(t-90.643)*.642,portrait?20.27:12.233,-4.829);
  }else{
    at(p,1.896+1.126*sin(t*.362),waterline+.932,portrait?-10.761:-7.087);
  }
}

export function constrainBay(p:Vector3,aim:Vector3,lens:Lens,ashore:boolean){
  const shot=lens.shot;
  if(ashore){
    p.y=Math.max(shot==="bridge"?.493:1.266,p.y);
    if(shot==="bench"||shot==="friend"||shot==="reply"){
      p.z=Math.min(71.285,p.z);
      p.x=clamp(p.x,-460.624,-454.223);
    }else if(shot==="plaza")p.z=clamp(p.z,54.812,60.552);
    else if(shot==="lights")p.z=clamp(p.z,57.764,62.382);
    else if(shot==="bridge")p.z=clamp(p.z,25.08,43.25);
    else if(shot==="wheel"||shot==="reveal")p.z=Math.max(97.195,p.z);
    return;
  }
  // Keep a dragged lens out of the seawall, the bridge deck and its
  // approaches. The centre of the channel has the most headroom.
  if(shot==="stern")p.z=clamp(p.z,aim.z-2.494,aim.z+2.494);
  // Near a trough, damp the heave of the subject and the lens together.
  // Clamping just the camera introduces an abrupt nod under full swell.
  const onBoard=shot==="bow"||shot==="stern"||shot==="pilot";
  const height=p.y-.344;
  const correction=(Math.hypot(height,.104)-height)*.5;
  p.y+=correction;
  if(onBoard)aim.y+=correction;
  if(shot==="turn"){
    p.y=Math.max(5.064,p.y);
    p.z=clamp(p.z,-7.64,10.82);
  }else{
    const exit=Math.max(0,p.z-94.48);
    const bridge=Math.max(0,Math.min(p.z,aim.z)-57.4);
    const half=10.087+Math.min(2.01,bridge*.206)+exit*(1.38+.142*exit);
    p.x=clamp(p.x,-412.5-half,-412.5+half);
    p.z=Math.max(-7.41,p.z);
    const ceiling=1.53+.174*bridge;
    if(p.y>ceiling){
      if(onBoard)aim.y-=p.y-ceiling;
      p.y=ceiling;
    }
  }
}
