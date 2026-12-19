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
  west?:WestShot;riding?:RidingShot;
  arc:number;tilt:number;zoom:number;whale?:number;forward?:number;
}
export const resetLens=():Lens=>({arc:0,tilt:0,zoom:1});

export function tourFrame(id:ScenicView,t:number,weather:MacroWeather,portrait:boolean,
  position:THREE.Vector3,aim:THREE.Vector3,lens:Lens,aspect=1.6,night=false){
  if(id==="tennis"){
    courtCamera(t,portrait,aspect,position,aim,lens);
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
    position.set(lerp(-50.837+sin(t*.164)*1.074,-39.223+1.014*swing,loading),
      lerp(2.414,4.215-1.784*swing-.518*lower,loading)+arc+.107*sin(t*.41),
      lerp(33.47,42.413-.42*swing,loading));
    const widen=Math.max(1,(portrait?1.291:1.52)/aspect);
    position.sub(aim).multiplyScalar(1+(widen-1)*loading*(1-.57*swing)).add(aim);
  }else{
    const a=livePedestrians.get("visitor/maris"),b=livePedestrians.get("visitor/dune");
    const x=a&&b ? (a.x+b.x)/2:-11.2+5.321*sin(t*.129);
    const z=a&&b ? (a.z+b.z)/2:46.62;
    const pan=.754*cos(t*.173);
    const r=portrait?4.77:3.979;
    aim.set(x,.782,z);
    position.set(x+r*sin(pan),1.021+.116*sin(t*.493),z+r*cos(pan));
  }
  position.sub(aim).applyAxisAngle(up,lens.arc).multiplyScalar(lens.zoom);
  position.y+=lens.tilt*position.length();
  position.add(aim);
  if(id==="tennis")position.y=Math.max(1.018,position.y);
  else if(id==="west"||id==="canal")constrainBay(position,aim,lens,id==="west");
  else if(id==="gulls")constrainGull(position);
  else if(id==="city")constrainCity(position,lens);
  else if(id==="metro")constrainMetro(position,aim,lens);
  else if(id==="reef")position.y=clamp(position.y,reefFloor(position.x,position.z)+.436,-1.253);
  else if(id==="deep")position.y=Math.min(-1.371,position.y);
  else if(id!=="whales")position.y=Math.max(.38,position.y);
}

const up=new THREE.Vector3(0,1,0);
export function dragLens(element:HTMLCanvasElement,offset:Lens){
  let x=0,y=0,dist=0;
  const pressed=new Map<number,PointerEvent>();
  function pinch(){
    const [a,b]=Array.from(pressed.values());
    return Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY);
  }
  function down(e:PointerEvent){
    if(e.button!==0)return;
    element.setPointerCapture(e.pointerId);
    pressed.set(e.pointerId,e);
    if(pressed.size===2)dist=pinch();
    x=e.clientX;y=e.clientY;
  }
  function move(e:PointerEvent){
    if(!pressed.has(e.pointerId))return;
    pressed.set(e.pointerId,e);
    if(pressed.size===1){
      offset.arc-=(e.clientX-x)*.0048;
      offset.tilt=clamp(offset.tilt+(e.clientY-y)*.0027,-.31,.573);
    }else{
      const d=pinch();
      if(d>0&&dist>0)offset.zoom=clamp(offset.zoom*dist/d,.668,1.728);
      dist=d;
    }
    x=e.clientX;y=e.clientY;
  }
  function up(e:PointerEvent){
    pressed.delete(e.pointerId);
    if(pressed.size===1){
      const [next]=Array.from(pressed.values());
      x=next.clientX;y=next.clientY;
    }
  }
  function wheel(e:WheelEvent){
    e.preventDefault();
    offset.zoom=clamp(offset.zoom*Math.exp(e.deltaY*.0012),.668,1.728);
  }
  function reset(){Object.assign(offset,resetLens());}
  element.addEventListener("pointerdown",down);
  element.addEventListener("pointermove",move);
  element.addEventListener("pointerup",up);
  element.addEventListener("pointercancel",up);
  element.addEventListener("wheel",wheel,{passive:false});
  element.addEventListener("dblclick",reset);
  return ()=>{
    element.removeEventListener("pointerdown",down);
    element.removeEventListener("pointermove",move);
    element.removeEventListener("pointerup",up);
    element.removeEventListener("pointercancel",up);
    element.removeEventListener("wheel",wheel);
    element.removeEventListener("dblclick",reset);
  };
}
