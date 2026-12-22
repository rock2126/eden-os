import type {Visitor} from "./coastMotion";
import {guestFocus} from "./shoreStroll";
import {awayFromCourt,followNeighbour,practiceClock,clearRoom} from "./tennis/lifeCamera";
import {animalCamera,clearHabitat} from "./anime/nature";
import {isAnimal} from "./anime/wildPlaces";
import {gullCamera,constrainGull} from "./gullCamera";
import {cityCamera,constrainCity} from "./terraceRoute";
import {westCamera,canalCamera,constrainBay,type WestShot,type RidingShot} from "./bayCamera";
import {constrainMetro,metroCamera} from "./metroCamera";
import {courtCamera,type TennisLens} from "./tennis/broadcast";
import * as THREE from "three";
import type {MacroWeather} from "@eden/shared";
import type {ScenicView} from "../store";
import {fishingTrip} from "./seamanship";
import {podPosition} from "./humpback";
import {reefFloor} from "./reef";
import {livePedestrians} from "./pedestrians";

const {lerp,smoothstep,clamp}=THREE.MathUtils;
const {sin,cos}=Math;

export interface Lens extends TennisLens {
  west?:WestShot;riding?:RidingShot;beach?:Visitor;
  animalBearing?:number;animalTick?:number;
  arc:number;tilt:number;zoom:number;whale?:number;forward?:number;
}
export const resetLens=():Lens=>({arc:0,tilt:0,zoom:1});

export function tourFrame(id:ScenicView,t:number,weather:MacroWeather,portrait:boolean,
  position:THREE.Vector3,aim:THREE.Vector3,lens:Lens,aspect=1.6,night=false){
  if(isAnimal(id)){
    animalCamera(id,t,weather==="typhoon",aspect,position,aim,lens,true);
  }else if(id==="tennis"){
    if(awayFromCourt())followNeighbour(position,aim,lens,aspect,true);
    else courtCamera(practiceClock(t),portrait,aspect,position,aim,lens);
  }else if(id==="gulls"){
    gullCamera(t,weather,night,portrait,aspect,position,aim,lens);
  }else if(id==="city"){
    cityCamera(t,portrait,aspect,weather,position,aim,lens);
  }else if(id==="west"){
    westCamera(t,portrait,aspect,position,aim,lens);
  }else if(id==="canal"){
    canalCamera(t,portrait,aspect,weather,position,aim,lens);
  }else if(id==="metro"){
    metroCamera(t,portrait,position,aim,lens);
  }else if(id==="whales"||id==="deep"){
    const first=podPosition(t,0,weather);
    // A new whale-watching trip starts alongside the individual nearest
    // its next breath. The animal keeps its original course and clock.
    if(lens.whale==null){
      const other=podPosition(t,1,weather);
      const next=(age:number)=>age<12.93?0:34-age;
      lens.whale=id==="whales"&&next(other.phase)<next(first.phase)?1:0;
    }
    const {x,y,z,yaw,phase,size}=lens.whale?podPosition(t,1,weather):first;
    const preDive=smoothstep(phase,9.81,15.57);
    const dive=id==="deep"?1:1-smoothstep(phase,3.781,5.98)+smoothstep(phase,15.613,18.27);
    const plume=smoothstep(phase,6.33,8.28)*(1-smoothstep(phase,9.42,11.15));
    const a=id==="deep"?1.02+.911*sin(t*.118):lerp(.257-1.17*preDive,.144+.673*cos(.149*t),dive);
    const base=portrait?Math.min(31,12.4/aspect):Math.max(13.72,16.7/aspect);
    const detail=id==="deep"?.88:1;
    const distance=(base*detail+.67*cos(t*.176)+1.317*plume)*size;
    const eye=yaw+a-Math.PI*.5;
    const near=lerp(.63-.198*plume+.27*sin(t*.41),Math.min(-2.71,y-(id==="deep"?4.165:2.65)+.786*cos(t*.67)),dive);
    position.set(x+sin(eye)*distance,near,z+cos(eye)*distance);
    const lead=size*lerp(.89*plume-3.32*preDive,id==="deep"?1.34:.19,dive);
    aim.set(x+sin(yaw)*lead,lerp(-.126+1.44*plume,y+.021,dive),z+cos(yaw)*lead);
  }else if(id==="reef"){
    const a=t*.132;
    const x=-11.89+1.737*sin(a),z=63.08+2.17*cos(a);
    const h=Math.max(-3.59+.136*sin(t*.336),reefFloor(x,z)+.636);
    position.set(x,h,z);
    aim.set(-11.891-2.1*sin(a+.322),-3.072+.286*sin(.467*t),63.137-2.617*cos(a+.322));
  }else if(id==="fishing"){
    const {boat,ops,elapsed}=fishingTrip;
    const net=smoothstep(elapsed,33.5,41.5)*(1-smoothstep(elapsed,78,84.9));
    const haul=smoothstep(elapsed,63.71,71)*(1-smoothstep(elapsed,76.1,83.43));
    const berth=1-smoothstep(elapsed,17,31)+smoothstep(elapsed,92,105);
    const a=boat.yaw+1.08+.33*sin(elapsed*.153)+.922*net;
    const r=(portrait?16.3:9.821)+2.48*berth-1.671*haul;
    const focus=-.842-net*(4.371+ops.down*1.59)+berth*1.141;
    aim.set(boat.x+sin(boat.yaw)*focus,boat.y+1.718-net*.554,boat.z+cos(boat.yaw)*focus);
    position.set(aim.x+sin(a)*r,boat.y+3.594+net*1.19+berth*1.796+.446*sin(elapsed*.38),aim.z+cos(a)*r);
  }else if(id==="quay"){
    const a=1.33*sin(t*.054);
    // Watch the hand-off from the gangway side. From the bow the
    // wheelhouse and mast hide both the winch and the receiver.
    const {elapsed}=fishingTrip;
    const loading=smoothstep(elapsed,103,116)*(1-smoothstep(elapsed,127.8,132));
    const swing=smoothstep(elapsed,120.8,124.83);
    const lower=smoothstep(elapsed,124.83,127.18);
    const arc=loading*(1-loading)*12.5;
    const raise=smoothstep(elapsed,117.37,120.8);
    const focusX=lerp(-36.934,-38.107,swing);
    aim.set(lerp(-47.637+a*2.141,focusX,loading),
      lerp(1.381,1.25+.316*raise-.55*lower,loading),lerp(37.923,45.312+1.426*swing,loading));
    position.set(lerp(-50.325+sin(t*.164)*.57,-39.223+1.014*swing,loading),
      lerp(2.414,4.215-1.784*swing-.518*lower,loading)+arc+.107*sin(t*.41),
      lerp(34.572,42.413-.42*swing,loading));
    const widen=Math.max(1,(portrait?1.291:1.52)/aspect);
    position.sub(aim).multiplyScalar(1+(widen-1)*loading*(1-.57*swing)).add(aim);
  }else{
    const a=livePedestrians.get("visitor/maris"),b=livePedestrians.get("visitor/dune");
    const x=a&&b ? (a.x+b.x)/2:-11.2+5.321*sin(t*.129);
    const z=a&&b ? (a.z+b.z)/2:46.62;
    const guest=lens.beach?livePedestrians.get("visitor/"+lens.beach):undefined;
    if(guest){
      guestFocus(guest,aim);
      const near=guest.sitting??0;
      const lounge=guest.lounge??0;
      const r=(portrait?3.568:2.984)-.656*near-.12*lounge;
      const facing=guest.partnerId?1.167*smoothstep(Math.abs(cos(guest.yaw)),.428,.984):0;
      // Stay on the open side of the parasol. A raised three-quarter
      // angle shows both hands, the headrest and the sliding foot panel.
      const side=lens.beach==="lagoon"?-1:1;
      const walk=guest.partnerId?lerp(.641*sin(t*.18),1.089,Math.min(1,facing)):
        side*(.38+.22*sin(t*.16));
      const arc=lerp(walk,side*(.498+.294*lounge),near);
      position.set(aim.x+r*sin(arc),aim.y+.231+.25*near+.62*lounge,aim.z+r*cos(arc));
    }else if(a&&b){
      const chat=a.partnerId?smoothstep(Math.abs(cos(a.yaw)),.352,.972):0;
      const pan=lerp(.754+.187*cos(t*.173),1.314,chat);
      const r=portrait?4.85:3.63;
      aim.set(x,(a.y+b.y)*.5+.928,z);
      position.set(x+r*sin(pan),aim.y+.279+.086*sin(t*.493),z+r*cos(pan));
    }else{
      aim.set(x,1.36,z);
      position.set(x+6.564,3.11,z+8.639);
    }
  }
  position.sub(aim).applyAxisAngle(up,lens.arc).multiplyScalar(lens.zoom);
  position.y+=lens.tilt*position.length();
  position.add(aim);
  if(isAnimal(id))clearHabitat(id,position);
  else if(id==="tennis"&&awayFromCourt())clearRoom(position,aim);
  else if(id==="tennis")position.y=Math.max(1.018,position.y);
  else if(id==="west"||id==="canal")constrainBay(position,aim,lens,id==="west");
  else if(id==="gulls")constrainGull(position);
  else if(id==="city")constrainCity(position,lens);
  else if(id==="metro")constrainMetro(position,aim,lens);
  else if(id==="reef")position.y=clamp(position.y,reefFloor(position.x,position.z)+.436,-1.253);
  else if(id==="deep")position.y=Math.min(-1.371,position.y);
  else if(id!=="whales")position.y=Math.max(.38,position.y);
}

const up=new THREE.Vector3(0,1,0);
