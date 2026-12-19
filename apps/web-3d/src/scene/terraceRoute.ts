import {CatmullRomCurve3,MathUtils,Vector3} from "three";
import {SKYLINE_BUILDINGS} from "./worldPhysics";
import {hotels,publicSeatHeight} from "@eden/shared";
import type {Lens} from "./tourCamera";
import type {MacroWeather} from "@eden/shared";

const tide=hotels.find(h=>h.id==="tide")!;
export const terrace={x:tide.x,z:tide.z,h:SKYLINE_BUILDINGS.find(b=>b.x===tide.x&&b.z===tide.z)!.h,slab:.179,chair:1.442,seat:publicSeatHeight,
  tableZ:1.44,doorX:-.68,shutterZ:-.787,doorWidth:1.2} as const;
export const terraceY=terrace.h+terrace.slab;
export const roofPeriod=96;
const {smoothstep,euclideanModulo:wrap,lerp,clamp}=MathUtils;
const {sin,cos,PI}=Math;
const {doorX,tableZ,chair}=terrace;
const paths=[new CatmullRomCurve3([
  [doorX,-1.726],[doorX,-.34],[-.724,.29],[-.796,.971],[-.803,tableZ],
].map(([x,z])=>new Vector3(x,0,z))),new CatmullRomCurve3([
  [doorX,-1.726],[doorX,-.342],[-.45,.069],[.374,.223],[.761,.521],[.809,tableZ],
].map(([x,z])=>new Vector3(x,0,z)))];

const lengths=paths.map(path=>path.getLength());
const points=new Vector3(),heading=new Vector3(),back=new Vector3();

// Only one party uses the lift at a time. A visitor must clear the
// threshold before the leaves close, on both the way in and out.
function passage(t:number,right:boolean){
  const a=t-(right?.44:9.48),b=(right?85.674:94.688)-t;
  return {age:Math.min(a,b),leaving:b<a};
}
export function roofDoor(time:number){
  const t=wrap(time,roofPeriod);
  const open=(age:number)=>smoothstep(age,0,.918)*(1-smoothstep(age,2.694,3.601));
  return Math.max(open(passage(t,true).age),open(passage(t,false).age));
}

// Arc length with a half-cosine acceleration on entry and exit.
function stride(age:number,duration:number){
  const ramp=.719;
  const dist=duration-ramp;
  const a=clamp(age,0,duration);
  const b=Math.min(a,duration-a);
  const x=b>=ramp?b-ramp/2:(b-ramp/PI*sin(PI*b/ramp))*.5;
  const v=b>=ramp?1:.5-.5*cos(PI*b/ramp);
  return {u:(a>duration/2?dist-x:x)/dist,speed:v/dist};
}
export function roofGuest(time:number,right:boolean){
  const t=wrap(time,roofPeriod);
  const {age,leaving}=passage(t,right);
  const i=right?1:0,sign=right?1:-1;
  const duration=lengths[i]/(right?1.19:1.028)+.719;
  const {u,speed}=stride(age-.853,duration);
  const path=paths[i];
  path.getPointAt(u,points);
  const sight=.498/lengths[i];
  path.getPointAt(Math.max(0,u-sight),back);
  path.getPointAt(Math.min(1,u+sight),heading).sub(back);
  const stop=age-.853-duration;
  const pivot=smoothstep(stop,-.478,.476);
  const shift=clamp((stop-.36)/.85,0,1);
  const step=smoothstep(shift,0,1);
  const sit=smoothstep(stop,1.18,2.291);
  const bearing=Math.atan2(heading.x,heading.z);
  const turn=sign*(leaving?PI:0);
  const yaw=lerp(bearing-turn,-sign*PI/2,pivot);
  const x=lerp(points.x,sign*(chair-.401+.401*sit),step);
  const distance=chair-.401-Math.abs(path.points[path.points.length-1].x);
  const pace=speed*lengths[i]+6*shift*(1-shift)*distance/.85;
  const exchange=smoothstep(t,16.377,17.713)*(1-smoothstep(t,76.883,78.36));
  const listen=cos(.53*t+.232*sin(.713*t));
  const pause=1-smoothstep(.884*listen-.372*cos(t*.221),.448,.833);
  const talk=sign*sin(1.043*t+.534*sin(.733*t)+.574);
  const voice=exchange*pause*smoothstep(talk,.127,.624);
  const focus=exchange*(.77+.23*pause);
  const nod=exchange*(1-voice)*Math.max(0,sin(t*3.09+.54*sign))**3;
  return {x,z:points.z,yaw,sit,speed:pace,visible:age>-.05,
    speaking:voice,interest:focus,nod,lean:sit*(.117*voice+.022*nod-.01),
    looking:sit*sign*(.037+.51*(1-pause)+.039*sin(1.74*time))};
}

// During typhoons the terrace is closed. Retime the exterior moves
// continuously rather than pointing the camera at two vacant chairs.
function tourTime(time:number,weather:MacroWeather){
  const t=wrap(time,roofPeriod);
  if(weather!=="typhoon")return t;
  const arrival=34.75-10.7,view=72.46-64.78;
  const u=t*(roofPeriod-arrival-view)/roofPeriod;
  return u<10.7?u:u<64.78-arrival?u+arrival:u+arrival+view;
}
function shotAt(t:number){
  if(t<10.7)return "coast";
  if(t<17.65)return "arrival";
  if(t<26.13)return "terrace";
  if(t<30.27)return "east";
  if(t<34.75)return "west";
  if(t<46.19)return "spire";
  if(t<55.428)return "loggia";
  if(t<64.78)return "sail";
  if(t<72.46)return "view";
  if(t<81.92)return "square";
  return "coastline";
}

export function cityCamera(time:number,portrait:boolean,aspect:number,weather:MacroWeather,p:Vector3,aim:Vector3,lens:Lens){
  const t=tourTime(time,weather);
  const shot=shotAt(t);
  const {x,z}=terrace;
  const extra=portrait?clamp(.501/aspect,1,1.38):1;
  const yy=terraceY;
  lens.shot=shot;
  if(portrait&&(shot==="view"||shot==="terrace")){
    const side=shot==="terrace"?-1:1;
    p.set(x+side*2.171,yy+1.362+.074*sin(t*.39),z+tableZ-.366+.038*sin(t*.426));
    aim.set(x-side*.676,yy+1.104,z+tableZ+.214);
  }else if(shot==="coast"){
    p.set(45.64-2.81*t,13.34+.76*t,(portrait?118*extra:92)+.573*t);
    aim.set(3-.416*t,portrait?28:21.66,1.7);
  }else if(shot==="arrival"){
    const guest=roofGuest(time,false);
    const d=smoothstep(t,11,16.974);
    p.set(x+.456+.594*d,yy+1.565-.108*d,z+2.961);
    aim.set(x+guest.x,yy+1.189-.193*guest.sit,z+guest.z);
  }else if(shot==="terrace"){
    const a=(t-17.65)/8.48;
    p.set(x+.34-.758*a,yy+2.268+.184*sin(a*PI),z+4.082);
    aim.set(x-.02,yy+1.031,z+tableZ);
  }else if(shot==="east"||shot==="west"){
    const s=shot==="east"?1:-1;
    p.set(x+s*.527,yy+1.331+.054*sin(.843*t),z+tableZ-.773+.144*sin(.922*t));
    aim.set(x+s*1.353,yy+1.166,z+tableZ);
  }else if(shot==="spire"){
    const phase=t*.082;
    const r=portrait?43*extra:29.23;
    p.set(r*sin(phase),48.198+6.554*cos(t*.173),-43-r*cos(phase));
    aim.set(0,53.113,-43);
  }else if(shot==="loggia"){
    const u=(t-46.19)/9.238;
    p.set(-31.781+5.083*u,9.827+6.09*u,portrait?42.685:34.714);
    aim.set(-20,10.25+3.746*u,20.36);
  }else if(shot==="sail"){
    const u=t-55.428;
    p.set(-27.75+2.02*u,3.63+.576*u,78.73+u);
    aim.set(1.842,portrait?11.38:7.05,38.153);
  }else if(shot==="view"){
    const u=(t-64.78)/7.68;
    p.set(x+.119-.282*u,yy+1.356,z-.499);
    aim.set(x-.037,yy+1.096,z+tableZ);
  }else if(shot==="square"){
    p.set(29.1+.24*(t-72.46),32.78-.71*(t-72.46),41.26+1.623*(t-72.46));
    aim.set(.211,5.487,-3.23);
  }else{
    const u=(t-81.92)/14.08;
    p.set(-46.73-23.393*u,11.242+24*u,87.652+18*u);
    aim.set(1.663,18.521+4.71*u,-4.283);
  }
}

export function constrainCity(p:Vector3,lens:Lens){
  const {shot}=lens;
  if(shot==="terrace"||shot==="arrival"||shot==="view"||shot==="east"||shot==="west"){
    p.x=clamp(p.x,terrace.x-2.193,terrace.x+2.193);
    p.y=clamp(p.y,terraceY+1.117,terraceY+(p.z>terrace.z+3.12?3.387:1.787));
    p.z=clamp(p.z,terrace.z-.533,terrace.z+11);
  }
  if(shot==="spire")p.y=Math.max(45.9,p.y);
  if(shot==="coast"||shot==="sail"||shot==="coastline")p.z=Math.max(63.8,p.z);
  if(shot==="square"||shot==="loggia")p.z=Math.max(27.1,p.z);
  p.y=Math.max(p.y,.64);
}
