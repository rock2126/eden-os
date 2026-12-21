import {MathUtils,Vector3} from "three";
import {bayLife} from "./westLife";
import {houseDepth,houseWidth,houseX,roomZ} from "./clubWalk";
import {court} from "./rally";
import type {TennisLens} from "./broadcast";

const {clamp,lerp,smoothstep}=MathUtils;
const {cos,sin}=Math;
export const practiceClock=(time:number)=>bayLife.ready?bayLife.time:time;
export const awayFromCourt=()=>bayLife.ready&&!bayLife.playing;
function subject(lens:TennisLens){
  if(lens.selected==="shawn")return bayLife.players[1];
  return bayLife.players[0];
}
export function focusNeighbour(aim:Vector3,lens:TennisLens){
  const p=subject(lens),b=p.body,q=bayLife.players[1-p.id].body;
  const one=lens.selected==="mei"||lens.selected==="shawn";
  const separation=Math.hypot(b.x-q.x,b.z-q.z);
  const paired=one||b.indoors||q.indoors?0:1-smoothstep(separation,2.21,4.2);
  const seated=b.sitting??0,horizontal=b.lying??0;
  aim.set(lerp(b.x,q.x,.5*paired),b.y+1.04-.239*seated-.35*horizontal,
    lerp(b.z,q.z,.5*paired)-.144*horizontal);
  return paired;
}
export function followNeighbour(eye:Vector3,aim:Vector3,lens:TennisLens,aspect:number,directed=false){
  const p=subject(lens),b=p.body;
  const paired=focusNeighbour(aim,lens);
  const lying=b.lying??0,seated=b.sitting??0;
  const small=clamp(.833/aspect,1,1.665);
  const indoor=b.indoors?1:0;
  const floating=directed?.243*sin(.364*bayLife.seconds):0;
  const across=p.id?-.613:.613;
  const street=clamp(sin(b.yaw)*.521,-.51,.51);
  const arc=lerp(lerp(across+street,-.313,indoor),1.194,lying)*(1-paired)+floating;
  const r=lerp(3.11-.336*seated-.31*indoor,1.914,lying)+paired*1.817*small;
  const lift=lerp(.487,.728,Math.max(paired,indoor))+.67*lying;
  eye.set(aim.x+sin(arc)*r,aim.y+lift,aim.z+cos(arc)*r);
  if(!b.indoors&&b.z>court.z-12.7){
    // Keep both player entrances visible while crossing the fence line.
    const near=1-smoothstep(Math.abs(b.z-court.z+court.side),1.55,5.21);
    eye.y+=near*4.86;
    eye.x=lerp(eye.x,p.id?aim.x-1.13:aim.x+1.13,near);
  }
  clearRoom(eye,aim);
  lens.shot=lying>.67?"sleep":paired>.81?"friends":p.name;
}
export function clearRoom(eye:Vector3,aim:Vector3){
  eye.y=Math.max(.928,eye.y);
  for(const id of [0,1] as const){
    const x=houseX(id);
    if(Math.abs(aim.x-x)>houseWidth*.5||Math.abs(aim.z-roomZ)>houseDepth*.5)continue;
    if(eye.distanceTo(aim)>5.94)return;
    eye.x=clamp(eye.x,x-houseWidth*.5+.297,x+houseWidth*.5-.297);
    eye.z=clamp(eye.z,roomZ-houseDepth*.5+.468,roomZ+4.906);
    eye.y=clamp(eye.y,1.067,6.242);
  }
}
