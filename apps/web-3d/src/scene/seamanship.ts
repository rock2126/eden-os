import {FISH_PIER,TRAWLER,type MacroWeather} from "@eden/shared";
import * as THREE from "three";
import {getOceanWaveHeight} from "./worldPhysics";

const {clamp,smoothstep,lerp}=THREE.MathUtils;
const mkCourse=(points:number[][])=>new THREE.CatmullRomCurve3(points.map(([x,z])=>new THREE.Vector3(x,0,z)));
const berth=TRAWLER;
const trip=mkCourse([
  [berth.x,berth.z],[berth.x,50.486],[berth.x,53.722],[-34.8,56.93],[-30.18,59.2],[-28.66,63.6],[-31.34,68.9],
  [-39.5,71],[-48.9,69.2],[-54.63,65.68],[-54.94,60.3],[-48.88,56.3],
  [-42.45,54.15],[-38.49,53.15],[-36.42,54.55],[berth.x,56.41],[berth.x,58.58],[berth.x,60.45]
]);
trip.arcLengthDivisions=480;
const length=trip.getLength();
const set=trip.getLength()*.346;
const tow=trip.getLength()*.621;
export const sailingTimes={leave:18,set:37,tow:44,haul:66,home:78,reverse:100,land:115,unload:118,cycle:132};

export interface Hull {
  x:number;y:number;z:number;
  yaw:number;pitch:number;roll:number;speed:number;
}
export function hull(x:number,z:number,yaw=0):Hull{
  return {x,y:-.7,z,yaw,pitch:0,roll:0,speed:0};
}

/** Average four waterline samples over the hull. Pitch is the height
 * difference between bow and stern, roll the difference across the beam. */
export function buoyancy(h:Hull,seconds:number,weather:MacroWeather,halfLength:number,halfBeam:number,
                         response=1,trim=0){
  const sn=Math.sin(h.yaw),cs=Math.cos(h.yaw);
  const wave=(u:number,v:number)=>getOceanWaveHeight(h.x+cs*u+sn*v,h.z-sn*u+cs*v,seconds,weather);
  const l=wave(-halfBeam,0),r=wave(halfBeam,0),front=wave(0,halfLength),back=wave(0,-halfLength);
  h.y=-.7+response*(front+back+l+r)*.25;
  h.pitch=Math.atan2((back-front)*response,2*halfLength)-trim;
  h.roll=Math.atan2((r-l)*response,2*halfBeam);
}
export function applyHull(object:THREE.Object3D,h:Hull){
  object.position.set(h.x,h.y,h.z);
  object.rotation.set(h.pitch,h.yaw,h.roll,"YXZ");
}

const pause=.137;
function transit(u:number){
  // A trapezoidal speed profile spends the middle of a leg at cruise speed.
  const t=clamp(u,0,1);
  const norm=1/(1-pause);
  if(t<pause)return .5*t*t*norm/pause;
  if(t>1-pause)return 1-.5*(1-t)**2*norm/pause;
  return (t-pause*.5)*norm;
}

const start=new THREE.Vector3(),end=new THREE.Vector3(),p=new THREE.Vector3();
const T=sailingTimes;
function distanceAt(t:number){
  if(t<=T.set)return set*transit((t-T.leave)/(T.set-T.leave));
  if(t<=T.haul)return lerp(set,tow,transit((t-T.tow)/(T.haul-T.tow)));
  return lerp(tow,length,transit((t-T.home)/(T.reverse-T.home)));
}
export function trawlerPosition(out:Hull,t:number,clock:number,weather:MacroWeather){
  const dist=distanceAt(t);
  trip.getPointAt(dist/length,p);
  trip.getPointAt(Math.max(0,(dist-.841)/length),start);
  trip.getPointAt(Math.min(1,(dist+.841)/length),end);
  out.x=p.x;out.z=p.z;
  out.yaw=Math.atan2(end.x-start.x,end.z-start.z);
  out.speed=(distanceAt(t+.016)-distanceAt(t-.016))/.032;
  if(t>=T.reverse){
    const reverse=(a:number)=>lerp(60.45,berth.z,transit((a-T.reverse)/(T.land-T.reverse)));
    out.x=berth.x;out.z=reverse(t);
    out.yaw=0;
    out.speed=(reverse(t+.02)-reverse(t-.02))/.04;
  }
  const free=smoothstep(t,T.leave,T.leave+5)*(1-smoothstep(t,T.land-5,T.land));
  buoyancy(out,clock,weather,3.61,1.142,.53+.46*free,out.speed*.006);
  return out;
}

export function operations(t:number){
  const phase=t<T.leave?"整备出海":t<T.set?"驶离渔人码头":t<T.tow?"放网":
    t<T.haul?"低速拖网":t<T.home?"绞盘收网":t<T.reverse?"满载返航":t<T.land?"倒车靠泊":"卸鱼入库";
  const down=smoothstep(t,T.set,T.tow)*(1-smoothstep(t,T.haul,T.home));
  const haul=smoothstep(t,T.haul,T.haul+1)*(1-smoothstep(t,T.home-1,T.home));
  const rope=smoothstep(t,T.set,T.set+1)*(1-smoothstep(t,T.tow-1,T.tow))+haul;
  const deploy=smoothstep(t,T.set,T.set+3)*(1-smoothstep(t,T.home-2,T.home));
  const gangway=1-smoothstep(t,T.leave-4,T.leave-1)+smoothstep(t,T.land,T.unload);
  // Before departure, test the lines while the net remains stowed, then
  // turn to signal the pier crew. Keep clear of the boarding gangway.
  const testing=smoothstep(t,.23,.71)*(1-smoothstep(t,6.05,6.58));
  const handling=Math.max(testing,rope);
  const quay=smoothstep(t,7,9.43)*(1-smoothstep(t,14,16.43));
  const receiving=smoothstep(t,111,115)*(1-smoothstep(t,127,131));
  const bearing=Math.PI-.263+1.64*quay-1.71*receiving;
  const signal=t>9.55&&t<13.14||t>64&&t<T.haul||t>=T.land&&t<122;
  const watch:"haul"|"signal"|"idle"=handling>.032?"haul":signal?"signal":"idle";
  return {phase,down,haul,rope,gangway,handling,bearing,watch,deploy};
}

const offset=new THREE.Vector3(),orientation=new THREE.Euler();
export function deckPoint(h:Hull,x:number,z:number,height=TRAWLER.deck){
  offset.set(x,height,z).applyEuler(orientation.set(h.pitch,h.yaw,h.roll,"YXZ"));
  return {x:h.x+offset.x,y:h.y+offset.y,z:h.z+offset.z};
}

export class FishingTrip {
  readonly boat=hull(berth.x,berth.z);
  elapsed=0;
  helm=0;
  ops=operations(0);
  guest?:string;
  weather:MacroWeather="clear";
  get weatherHold(){return this.weather==="typhoon"&&this.elapsed<T.leave;}
  get berthed(){return this.elapsed<T.leave-4||this.elapsed>=T.unload;}
  board(id:string){
    if(this.guest||this.elapsed>9||this.weather==="typhoon")return false;
    this.guest=id;
    return true;
  }
  update(dt:number,time:number,weather:MacroWeather){
    this.weather=weather;
    if(this.weatherHold){
      // Once underway the crew must bring the boat back. At the berth abort
      // the departure before lifting the gangway, even with someone aboard.
      this.elapsed=0;
    }else{
      this.elapsed+=dt;
      if(this.elapsed>=T.cycle)this.elapsed%=T.cycle;
    }
    this.ops=operations(this.elapsed);
    if(this.weatherHold)this.ops.phase="台风停航";
    const yaw=this.boat.yaw;
    trawlerPosition(this.boat,this.elapsed,time,weather);
    if(dt>0){
      // Use the short turn across ±π. The helm returns to centre when
      // running straight or moored, independently of the wave motion.
      const change=this.boat.yaw-yaw;
      const rate=Math.atan2(Math.sin(change),Math.cos(change))/dt;
      this.helm=lerp(this.helm,-.68*Math.tanh(rate*1.84),1-Math.exp(-dt*4.8));
    }
  }
  reset(){
    this.elapsed=0;this.helm=0;this.guest=undefined;
    this.update(0,0,"clear");
  }
  get landing(){return deckPoint(this.boat,-1.164,FISH_PIER.z-berth.z);}
}
export const fishingTrip=new FishingTrip();

// The eastern cove leaves room to watch a fishing boat turn away from
// the jetty. The launch circulates outside the moored boat's footprint.
export const yachtMooring={x:30,z:63.13,heading:Math.PI/2};

// Routes in metres, outside the causeway, berth and reclaimed land. Vessels
// follow arc length, independent of the distribution of the control points.
export const courses={
  freight:new THREE.CatmullRomCurve3([
    [-151,52],[-130,103],[-150,164],[-235,209],[-379,208],[-274,147],[-226,122],[-188,77]
  ].map(([x,z])=>new THREE.Vector3(x,0,z)),true),
  launch:new THREE.CatmullRomCurve3([
    [16,58],[26,55.3],[40,56.6],[48,62.4],[42,69.9],[25.65,70.45],[15.28,67.63]
  ].map(([x,z])=>new THREE.Vector3(x,0,z)),true),
  sail:new THREE.CatmullRomCurve3([
    [-17.9,57.7],[-8.9,56.1],[-2.2,59.3],[-2.76,66.7],[-10.24,70.24],[-20.68,66.78]
  ].map(([x,z])=>new THREE.Vector3(x,0,z)),true),
  ocean:new THREE.CatmullRomCurve3([
    [-65.5,128],[-34,122.5],[-15,131.27],[-36,165],[-36,198],[-5,239],[30,258],
    [-28,282],[-89,239],[-63,193],[-51.5,164]
  ].map(([x,z])=>new THREE.Vector3(x,0,z)),true),
  east:new THREE.CatmullRomCurve3([
    [226,119],[279,148],[299,204],[272,284],[196,326],[103,320],[86,254],[145,204],[177,140]
  ].map(([x,z])=>new THREE.Vector3(x,0,z)),true)
};
export type Course=keyof typeof courses;
for(const route of Object.values(courses)){
  route.arcLengthDivisions=512;
  route.getLength();
}
export function navigate(h:Hull,course:Course,travel:number,pace:number,seconds:number,weather:MacroWeather){
  const route=courses[course],size=route.getLength();
  const u=(travel/size%1+1)%1;
  const large=course==="freight";
  const span=large?4.8:1.476;
  route.getPointAt(u,p);
  route.getPointAt((u-span/size+1)%1,start);
  route.getPointAt((u+span/size)%1,end);
  h.x=p.x;h.z=p.z;
  h.speed=pace;
  h.yaw=Math.atan2(end.x-start.x,end.z-start.z);
  buoyancy(h,seconds,weather,large?9.7:3.73,large?3:1.31,large?.739:.947,pace*(large?.001:.007));
  const a=Math.atan2(p.x-start.x,p.z-start.z),b=Math.atan2(end.x-p.x,end.z-p.z);
  const curve=Math.atan2(Math.sin(b-a),Math.cos(b-a))/span;
  h.roll-=clamp(curve*pace**2*.072,-.087,.087);
}
