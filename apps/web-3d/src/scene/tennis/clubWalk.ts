import {WEST_BAY} from "@eden/shared";
import {MathUtils,Path,Vector2} from "three";
import type {WalkerPose} from "../pedestrians";
import {court,playerFrame,type Player} from "./rally";
import type {Goal} from "./intent";

const {sin,cos,atan2,PI,hypot}=Math;
const {lerp,smoothstep,clamp,euclideanModulo}=MathUtils;
const {level}=WEST_BAY;
export const roomZ=-67.57,houseWidth=7.026,houseDepth=5.55;
export const northKerb=-64.024,southKerb=-53.97;
export const promenade=court.x;
export const atCrossing=(x:number,z:number)=>Math.abs(x-promenade)<1.42&&Math.abs(z+59)<5.3;
export const houseX=(id:Player)=>promenade+(id?8.969:-8.969);
export const fromDoor=(id:Player)=>promenade+(id?.493:-.493);
export function clubFloor(x:number,z:number){
  const h=1-smoothstep(Math.abs(z+59),4.01,4.239);
  const inside=1-smoothstep(Math.abs(z-court.z),9.237,9.56);
  return level+.0015+h*.016+inside*.0475;
}
export function light(seconds:number){
  const phase=euclideanModulo(seconds,25.625);
  return phase<4.37?"walk":phase<13.21?"clear":"stop";
}
export function waitAtSignal(seconds:number){
  return light(seconds)==="walk"?0:25.625-euclideanModulo(seconds,25.625)+.107;
}

type PlacePoint={x:number;z:number};
type Spot=PlacePoint&{yaw:number;seat?:number;bed?:boolean;key:Goal;steps:PlacePoint[]};
const point=(x:number,z:number)=>({x,z});
const identical=(a:PlacePoint,b:PlacePoint)=>a.x===b.x&&a.z===b.z;
export function place(id:Player,goal:Goal):Spot{
  const side=id?1:-1,c=fromDoor(id),home=houseX(id);
  const curb=point(c,northKerb);
  const lane=[curb,point(promenade+side*2.892,northKerb),point(home,northKerb),point(home,roomZ+1.378)];
  if(goal==="sleep"){
    const x=home-1.917,z=roomZ-.908;
    return {key:goal,x,z,yaw:0,seat:.506,bed:true,steps:[...lane,point(x+.965,roomZ+.813),point(x+.965,z+.221)]};
  }
  if(goal==="tea"){
    const x=promenade+side*1.02,z=roomZ+.184;
    return {key:goal,x,z,yaw:-side*PI/2,seat:.446,steps:[curb,point(x,-65.8),point(x,z+.687)]};
  }
  if(goal==="walk"){
    const x=promenade+side*2.892,z=-69.511;
    return {key:goal,x,z,yaw:PI+side*.491,steps:[curb,point(x,northKerb),point(x,z)]};
  }
  if(goal==="tennis"){
    const base=playerFrame(id,0);
    const x=court.x+base.z,z=court.z-base.x;
    // Pass through the two-metre opening in the north fence, outside
    // the post, the shade supports and the benches.
    return {key:goal,x,z,yaw:id?-PI/2:PI/2,steps:[
      curb,point(c,southKerb),point(c,court.z-7.028),
      point(court.x+side*6.49,court.z-6.918),point(court.x+side*10.52,court.z-3.864),point(x,z),
    ]};
  }
  const x=home+1.782,z=roomZ-.722;
  return {key:goal,x,z,yaw:0,seat:.457,steps:[...lane,point(x-1.239,roomZ+.846),point(x-1.248,z+.028)]};
}

export function floorRoute(from:Spot,to:Spot){
  let common=0;
  while(common<from.steps.length&&common<to.steps.length&&identical(from.steps[common],to.steps[common]))common++;
  return [...from.steps.slice(Math.max(0,common-1)).reverse(),...to.steps.slice(common)];
}
function angular(a:number,b:number,t:number){return a+t*atan2(sin(b-a),cos(b-a))}
function round(points:PlacePoint[],pace:number){
  const path=new Path();
  path.moveTo(points[0].x,points[0].z);
  for(let i=1;i<points.length-1;i++){
    const {x,z}=points[i],a=points[i-1],b=points[i+1];
    const u=hypot(a.x-x,a.z-z),v=hypot(b.x-x,b.z-z);
    const cut=Math.min(1.081,u*.346,v*.346);
    if(cut<.001)continue;
    path.lineTo(lerp(x,a.x,cut/u),lerp(z,a.z,cut/u));
    path.quadraticCurveTo(x,z,lerp(x,b.x,cut/v),lerp(z,b.z,cut/v));
  }
  const last=points.at(-1)!;
  path.lineTo(last.x,last.z);
  const distance=path.getLength();
  const ramp=Math.min(.582,distance/pace*.684);
  const end=distance/pace,duration=end+ramp;
  const position=new Vector2(),next=new Vector2(),prev=new Vector2();
  return {duration,sample(b:WalkerPose,time:number){
    const age=clamp(time,0,duration);
    const speed=pace*clamp(Math.min(age,duration-age)/ramp,0,1);
    const part=age<ramp?age*age/(2*ramp):age>end?end-(duration-age)**2/(2*ramp):age-ramp*.5;
    const u=part/end;
    path.getPoint(clamp(u,0,1),position);
    path.getPoint(clamp(u+.21/distance,0,1),next);
    path.getPoint(clamp(u-.18/distance,0,1),prev);
    b.x=position.x;b.z=position.y;
    b.yaw=atan2(next.x-prev.x,next.y-prev.y);
    b.speed=speed;
  }};
}

function transfer(b:WalkerPose,id:Player,spot:Spot,progress:number){
  const t=clamp(progress,0,1);
  const approach=spot.steps.at(-1)!;
  const seat=spot.seat,bed=spot.bed;
  if(seat===undefined){
    b.x=spot.x;b.z=spot.z;b.speed=0;b.yaw=spot.yaw;
    return;
  }
  const sit=smoothstep(t,.427,bed?.693:1),lie=bed?smoothstep(t,.685,1):0;
  const reach=(bed?.331:.113)*(1-sit);
  const x=spot.x+sin(spot.yaw)*reach+(bed?.345*(1-lie):0);
  const z=spot.z+cos(spot.yaw)*reach;
  const step=smoothstep(t,0,.441);
  b.x=lerp(approach.x,x,step);b.z=lerp(approach.z,z,step);
  b.yaw=angular(atan2(x-approach.x,z-approach.z),spot.yaw,smoothstep(t,.013,.454));
  b.seatHeight=seat;
  b.seatId=t>0?"west/"+id+"/"+spot.key:undefined;
  b.sitting=sit*(1-lie);b.lying=lie;
  b.speed=sin(step*PI)*hypot(x-approach.x,z-approach.z)*2.97/(bed?3.34:2.213);
}
const seconds=(a:Spot)=>a.bed?3.34:a.seat?2.213:0;
const throughRoad=(p:PlacePoint,q:PlacePoint)=>
  p.z===northKerb&&q.z===southKerb||p.z===southKerb&&q.z===northKerb;

export function trip(id:Player,origin:Goal,target:Goal,start:number,exit?:PlacePoint&{yaw:number}){
  const a=place(id,origin),b=place(id,target);
  if(origin==="tennis"&&exit){
    a.x=exit.x;a.z=exit.z;a.yaw=exit.yaw;
    a.steps[a.steps.length-1]=point(a.x,a.z);
  }
  const points=floorRoute(a,b);
  const same=points.length===1;
  const pace=id?1.474:1.376;
  const turn=.447,up=same?0:seconds(a),down=same?0:seconds(b);
  const crossing=points.findIndex((p,i)=>i>0&&throughRoad(p,points[i-1]));
  const approach=!same&&crossing!==1?round(crossing<0?points:points.slice(0,crossing),pace):undefined;
  const zebra=crossing>=0?round(points.slice(crossing-1,crossing+1),1.492):undefined;
  const through=crossing>=0&&crossing+1<points.length?round(points.slice(crossing),pace):undefined;
  const line=up+turn+(approach?.duration??0);
  const pivot=zebra?.449:0;
  const release=line+pivot+(zebra?waitAtSignal(start+line+pivot):0);
  const far=release+(zebra?.duration??0);
  const at=far+pivot+(through?.duration??0);
  const duration=same?0:at+turn+down;
  const walking=(s:WalkerPose,time:number)=>{
    if(time<line&&approach)approach.sample(s,time-up-turn);
    else if(time<release&&zebra){
      approach?.sample(s,approach.duration);
      const heading=s.yaw;
      zebra.sample(s,0);
      if(approach)s.yaw=angular(heading,s.yaw,smoothstep(time,line,line+pivot));
      if(time>=line+pivot)s.wait="signal";
    }
    else if(time<far&&zebra)zebra.sample(s,time-release);
    else if(through&&time<far+pivot){
      zebra?.sample(s,zebra.duration);
      const heading=s.yaw;
      through.sample(s,0);
      s.yaw=angular(heading,s.yaw,smoothstep(time,far,far+pivot));
    }
    else if(through)through.sample(s,time-far-pivot);
    else if(zebra)zebra.sample(s,zebra.duration);
    else approach?.sample(s,time-up-turn);
  };
  function sample(s:WalkerPose,time:number){
    s.wait=undefined;s.lying=s.sitting=0;s.seatId=undefined;s.seatHeight=undefined;
    if(same||time>=duration){
      transfer(s,id,b,1);
    }else if(time<up){
      transfer(s,id,a,1-time/up);
    }else if(time<up+turn){
      transfer(s,id,a,0);
      const heading=s.yaw;
      walking(s,up+turn);
      s.yaw=angular(heading,s.yaw,smoothstep(time,up,up+turn));
    }else if(time<at){
      walking(s,time);
    }else if(time<at+turn){
      walking(s,at);
      const heading=s.yaw;
      transfer(s,id,b,0);
      s.yaw=angular(heading,s.yaw,smoothstep(time,at,at+turn));
    }else{
      transfer(s,id,b,(time-at-turn)/down);
    }
    s.y=clubFloor(s.x,s.z);
    s.indoors=s.z<roomZ+houseDepth*.5&&Math.abs(s.x-houseX(id))<houseWidth*.5;
    return time>=duration;
  }
  return {duration,points,sample,release:release+start,hasCrossing:crossing>=0};
}
