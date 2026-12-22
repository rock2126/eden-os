import {playerCamera} from "./tennis/broadcast";
import {guestFocus} from "./shoreStroll";
import {awayFromCourt,followNeighbour,focusNeighbour,practiceClock,clearRoom} from "./tennis/lifeCamera";
import {animalCamera,animalPoint,clearHabitat,grounds} from "./anime/nature";
import {isAnimal} from "./anime/wildPlaces";
import {currentLine} from "./metroCamera";
import {MathUtils,Vector3,type Camera} from "three";
import type {MacroWeather} from "@eden/shared";
import {scenicKeys,type ScenicView} from "../store";
import {court,toCity} from "./tennis/rally";
import {practiceTime,practicePosition} from "./tennis/session";
import {metroZ,wheel} from "./westBay";
import {terrace,terraceY} from "./terraceRoute";
import {canalPosition,makeLaunch} from "./canalRoute";
import {platform,serviceAt,stops} from "./metro";
import {podPosition} from "./humpback";
import {livePedestrians} from "./pedestrians";
import {fishingTrip} from "./seamanship";
import {flyGull,newGull} from "./gullMotion";
import {tourFrame,type Lens} from "./tourCamera";
import {onChart} from "./anime/chart";

const boat=makeLaunch(),bird=newGull();
const {clamp,smoothstep}=MathUtils;
const {sin,cos}=Math;

// World-space subjects drive both the illustrated chart and the viewport.
// In particular, a train marker must never point to its departure station.
export function sightAt(id:ScenicView,time:number,weather:MacroWeather,night:boolean,out:Vector3){
  if(isAnimal(id))return animalPoint(id,time,weather==="typhoon",out);
  switch(id){
    case "tennis":return out.set(court.x,court.y+1.14,court.z);
    case "metro":{
      const train=serviceAt(time,1);
      const stopped=train.age<9.76;
      currentLine.stop=stops[stopped?train.from:train.to];
      currentLine.status=stopped?train.age<1.65?"停靠":train.age<7.78?"上下车":"关门":train.remaining<4.2?"即将到站":"下一站";
      return out.set(train.x,platform+2.18,train.z);
    }
    case "west":return out.set(wheel.x,wheel.y,wheel.z);
    case "canal":{
      const launch=canalPosition(boat,time,weather);
      return out.set(launch.x,launch.y+1.569,launch.z);
    }
    case "city":return out.set(terrace.x,terraceY+1.051,terrace.z+terrace.tableZ);
    case "deep":case "whales":{
      const h=podPosition(time,id==="deep"?1:0,weather);
      return out.set(h.x,h.y,h.z);
    }
    case "reef":return out.set(-11.922,-2.7,63.17);
    case "gulls":{
      flyGull(bird,time,weather,fishingTrip.boat,night);
      return out.copy(bird.position);
    }
    case "fishing":{
      const h=fishingTrip.boat;
      return out.set(h.x,h.y+2.131,h.z);
    }
    case "quay":{
      const worker=livePedestrians.get("port/转运");
      return out.set(worker?.x??-51.58,1.032,worker?.z??36.17);
    }
    case "shore":{
      const a=livePedestrians.get("visitor/maris");
      return out.set(a?.x??-11.488,1.468,a?.z??45.82);
    }
  }
}

// Flat map coordinates do not encode elevation. Blend the pivot to the
// attraction's deck as the pointer enters its footprint. Otherwise a
// short map drag after riding the train can crop the entire rooftop.
export function chartElevation(x:number,z:number){
  const wing=birdMarker?.position;
  if(wing&&x>65&&x<98&&z>18&&z<46){
    const d=Math.hypot(x-wing.x,z-wing.z);
    if(d<8)return MathUtils.lerp(Math.max(2.1,wing.y),2.1,smoothstep(d,1.3,8));
  }
  if(z<-143&&x> -319)return grounds.north(x,z)+1.11;
  const atWheel=Math.hypot(x-wheel.x,z-wheel.z);
  const atRoof=Math.hypot(x-terrace.x,z-terrace.z-terrace.tableZ);
  if(atWheel<34)return MathUtils.lerp(wheel.y,2.13,smoothstep(atWheel,5,34));
  if(atRoof<15)return MathUtils.lerp(terraceY+1,2.13,smoothstep(atRoof,3,15));
  if(x> -535&&x< -240&&Math.abs(z-metroZ)<12)
    return MathUtils.lerp(platform+1,2.13,smoothstep(Math.abs(z-metroZ),3,12));
}

// Continuous framing for direct visits. None of these viewpoints changes
// shot on a timer. The existing edited tour remains opt-in for spectators.
export function liveFrame(id:ScenicView,t:number,weather:MacroWeather,night:boolean,aspect:number,eye:Vector3,aim:Vector3,lens:Lens){
  const portrait=aspect<.86;
  const scale=clamp(.88/aspect,1,1.63);
  if(isAnimal(id))return animalCamera(id,t,weather==="typhoon",aspect,eye,aim,lens);
  sightAt(id,t,weather,night,aim);
  switch(id){
    case "metro":{
      // Leave the tracks visible in front of the train, including while it
      // decelerates, stops and reverses. The carriages run along the X axis.
      const {x,z}=serviceAt(t,1);
      aim.set(x+12.18,platform+1.23,z);
      eye.set(x+22.185*scale,platform+4.76*scale,metroZ+5.772);
      return;
    }
    case "tennis":{
      if(awayFromCourt())return followNeighbour(eye,aim,lens,aspect);
      const s=practiceTime(practiceClock(t));
      if(lens.selected==="mei"||lens.selected==="shawn"){
        return playerCamera(s,lens.selected==="mei"?0:1,aspect,eye,aim);
      }
      // Keep both baselines in frame, then walk in along the sideline on
      // the changeover as the players go to the bench.
      const rest=s.rest;
      const atBench=smoothstep(rest,4,12)*(1-smoothstep(rest,32,40));
      const near=practicePosition(0,s);
      aim.set(court.x-9.19,court.y+(portrait?1.043:.618),court.z-near.x*(portrait?.543:.206));
      eye.set(court.x-18.058,court.y+(portrait?4.012:3.524),court.z-near.x*(portrait?.89:.221));
      const z=court.z+7.77;
      aim.x=MathUtils.lerp(aim.x,court.x-3.64,atBench);
      aim.z=MathUtils.lerp(aim.z,z,atBench);
      eye.x=MathUtils.lerp(eye.x,court.x-3.92,atBench);
      eye.y=MathUtils.lerp(eye.y,court.y+1.32,atBench);
      eye.z=MathUtils.lerp(eye.z,z-3.198*scale,atBench);
      return;
    }
    case "city":{
      // Both chairs need to fit inside the horizontal field on tall phones.
      const framing=portrait?clamp(.88/aspect,1,2.5):1;
      eye.set(aim.x+.186,aim.y+1.864*framing,aim.z+3.752*framing);return;
    }
    case "west":
      eye.set(aim.x+34.66*scale,aim.y+4.41,aim.z+39.65*scale);return;
    case "quay":
      // The aisle between cranes stays free over the entire hand-off.
      eye.set(-49.171,2.431,-.761+aim.z+2.574*scale);
      return;
    case "fishing":{
      const {boat,ops}=fishingTrip;
      // Look across the working deck rather than through the wheelhouse.
      // Follow the lines continuously as they spool out astern.
      const {down:net,deploy}=ops;
      const narrow=clamp((1.54-aspect)/1.06,0,1);
      const angle=boat.yaw+1.709+.128*sin(t*.24)*(1-net*narrow)+(.39+.75*narrow)*net;
      const radius=6.73+5.34*narrow+deploy*(.86+1.22*narrow)+3.48*net;
      const lead=-.286-(.91+1.95*narrow)*deploy-(3.29-1.5*narrow)*net;
      aim.set(boat.x+sin(boat.yaw)*lead,boat.y+1.59-1.94*net,boat.z+cos(boat.yaw)*lead);
      eye.set(aim.x+sin(angle)*radius,boat.y+3.376+net*(2.27+5*narrow),aim.z+cos(angle)*radius);
      // The outer freight yards start at Z=74. Rise over the working
      // deck as the camera nears the stacks, preserving subject distance.
      const overshoot=eye.z-75;
      if(overshoot>0){
        const safe=75+3*overshoot/(3+overshoot);
        const scale=(safe-aim.z)/(eye.z-aim.z);
        eye.x=MathUtils.lerp(aim.x,eye.x,scale);
        eye.z=safe;
        eye.y=aim.y+Math.sqrt((eye.y-aim.y)**2+radius**2*(1-scale**2));
      }
      return;
    }
    case "canal":
      tourFrame(id,t,weather,portrait,eye,aim,{...lens,riding:"follow"},aspect,night);return;
    case "gulls":
      eye.set(aim.x+1.417*scale,Math.max(.34,aim.y+.344),aim.z+1.083*scale);return;
    default:
      if(id==="whales"||id==="deep")lens.whale=id==="whales"?0:1;
      tourFrame(id,t,weather,portrait,eye,aim,lens,aspect,night);
  }
}

// The station and the court are flanked by tall buildings. Keep an
// orbit inside the rail easement, and lift above the fence for wide shots.
export function clearView(id:ScenicView,eye:Vector3,aim:Vector3){
  if(isAnimal(id))return clearHabitat(id,eye);
  const r=eye.distanceTo(aim);
  if(id==="metro"){
    eye.z=clamp(eye.z,metroZ-6.37,metroZ+6.37);
    eye.y=Math.max(eye.y,platform+.61+3.31*smoothstep(r,3,10));
  }else if(id==="tennis"){
    if(awayFromCourt())return clearRoom(eye,aim);
    const fence=Math.max(Math.abs(eye.x-court.x)-16.3,Math.abs(eye.z-court.z)-7.6);
    eye.y=Math.max(eye.y,court.y+.57+4.1*smoothstep(fence,0,2.36));
  }else if(id==="city"){
    eye.y=Math.max(eye.y,terraceY+.75);
  }else if(id==="reef"){
    eye.y=clamp(eye.y,-4.51,-1.068);
  }else if(id==="deep")eye.y=Math.min(-1.24,eye.y);
  else if(id!=="whales")eye.y=Math.max(.42,eye.y);
}

export function trackSubject(id:ScenicView,time:number,weather:MacroWeather,night:boolean,out:Vector3,lens:Lens){
  if(id==="shore"){
    const guest=lens.beach&&livePedestrians.get("visitor/"+lens.beach);
    if(guest)return guestFocus(guest,out);
    const a=livePedestrians.get("visitor/maris"),b=livePedestrians.get("visitor/dune");
    if(a&&b)return out.set((a.x+b.x)*.5,(a.y+b.y)*.5+.928,(a.z+b.z)*.5);
  }
  if(id==="tennis"&&awayFromCourt()){focusNeighbour(out,lens);return out}
  if(id==="tennis"&&(lens.selected==="mei"||lens.selected==="shawn")){
    const player=practicePosition(lens.selected==="mei"?0:1,practiceTime(practiceClock(time)));
    return toCity(out.set(player.x,1.084-.335*player.blend,player.z));
  }
  return sightAt(id,time,weather,night,out);
}

export class Arrival {
  private from=new Vector3();
  private look=new Vector3();
  private height=0;
  private elapsed=0;
  private duration=0;
  private acrossCourt=false;
  begin(eye:Vector3,aim:Vector3,destination:Vector3,exchange=false){
    this.from.copy(eye);
    this.look.copy(aim);
    const distance=eye.distanceTo(destination);
    this.acrossCourt=exchange&&distance>13&&distance<33;
    this.height=this.acrossCourt?15.85:clamp((distance-14)*.298,0,123);
    this.elapsed=0;
    this.duration=this.acrossCourt?1.67:clamp(.428+distance*.0028,.437,1.282);
  }
  advance(dt:number,eye:Vector3,aim:Vector3,goal:Vector3,focus:Vector3){
    this.elapsed+=dt;
    if(this.elapsed>=this.duration)return false;
    const progress=smoothstep(this.elapsed,0,this.duration);
    const arc=4*progress*(1-progress);
    eye.lerpVectors(this.from,goal,progress);
    eye.y+=arc*this.height;
    // A low straight flight crosses empty service boxes. Open out to
    // the sideline so the rally stays in frame during a change of player.
    if(this.acrossCourt)eye.z+=arc*8.73;
    aim.lerpVectors(this.look,focus,progress);
    return true;
  }
}

// Avoid a React render for every frame of a moving train or whale.
// Leader lines keep close neighbours individually reachable. Their dots
// stay on the physical coordinates even when labels need to be spread.
export const callouts:Record<ScenicView,readonly [number,number]>={
  tennis:[12,19],metro:[28,30],west:[9,59],canal:[23,51],city:[62,30],quay:[41,43],
  fishing:[52,63],gulls:[34,66],shore:[78,50],reef:[76,70],whales:[41,85],deep:[61,85],
  cats:[58,47],dogs:[90,64],tiger:[50,10],fox:[31,10],pasture:[71,10],birds:[86,29],
};
export interface Sight {
  id:ScenicView;
  position:Vector3;
  map?:HTMLElement;
  pin?:HTMLButtonElement;
  line?:SVGLineElement;
  onScreen?:HTMLElement;
  px:number;py:number;visible:boolean;
  lastU:number;lastV:number;
}
export const sights:Sight[]=scenicKeys.map(id=>({
  id,position:new Vector3(),px:0,py:0,visible:false,lastU:0,lastV:0
}));
const birdMarker=sights.find(s=>s.id==="birds");
const screen=new Vector3();
const placed:Sight[]=[];
let focus:ScenicView|undefined;
const nearClip:Partial<Record<ScenicView,number>>={tennis:8,west:13,metro:11,gulls:5,reef:7,whales:17,deep:18};
export function placeSights(camera:Camera,time:number,weather:MacroWeather,night:boolean,w:number,h:number,interactive:boolean){
  placed.length=0;
  camera.updateMatrixWorld();
  const mobile=w<=820;
  for(const spot of sights){
    const {id,position,map,onScreen}=spot;
    sightAt(id,time,weather,night,position);
    if(map){
      const [u,v]=onChart(position.x,position.z);
      if(Math.abs(u-spot.lastU)+Math.abs(v-spot.lastV)>.001){
        const [a,b]=callouts[id];
        const x=a+clamp((u*100-a)*.31,-2,2);
        const y=b+clamp((v*100-b)*.26,-2,2);
        map.style.left=u*100+"%";map.style.top=v*100+"%";
        if(spot.pin){
          spot.pin.style.left=x+"%";spot.pin.style.top=y+"%";
        }
        if(spot.line){
          spot.line.setAttribute("x1",String(1000*u));spot.line.setAttribute("y1",String(800*v));
          spot.line.setAttribute("x2",String(10*x));spot.line.setAttribute("y2",String(8*y));
        }
        spot.lastU=u;spot.lastV=v;
      }
    }
    if(!onScreen)continue;
    const d=position.distanceTo(camera.position);
    const water=camera.position.y<-.75;
    const below=id==="deep"||id==="reef"||id==="whales";
    screen.copy(position);
    if(!water&&below)screen.y=.118;
    screen.project(camera);
    const x=(screen.x+1)*.5*w;
    const initialY=(1-screen.y)*.5*h-17;
    let y=initialY;
    let show=interactive&&(!water||below)&&d<380&&d>(nearClip[id]??6.65)&&screen.z<1&&screen.z>0&&
      x>23&&x<w-23&&y>48&&y<h-(mobile?97:108)&&!(x>w-72&&y<92);
    if(show){
      const gap=mobile?40:37;
      while(y>46&&initialY-y<2*gap&&placed.some(o=>(o.px-x)**2+(o.py-y)**2<gap*gap))y-=gap;
      if(y<46||placed.some(o=>(o.px-x)**2+(o.py-y)**2<gap*gap))show=false;
    }
    if(spot.visible!==show||onScreen.hidden===show){
      onScreen.hidden=!show;
      spot.visible=show;
    }
    if(!show)continue;
    if(Math.abs(x-spot.px)+Math.abs(y-spot.py)>.45){
      onScreen.style.transform="translate3d("+x.toFixed(1)+"px,"+y.toFixed(1)+"px,0)";
      onScreen.style.setProperty("--tail",(6+initialY-y)+"px");
      spot.px=x;spot.py=y;
    }
    placed.push(spot);
  }
}
export function sightAtPixel(x:number,y:number,threshold=19){
  return placed.find(p=>p.visible&&p.onScreen?.isConnected&&(p.px-x)**2+(p.py-y)**2<threshold**2)?.id;
}
export function highlightSight(x:number,y:number){
  const next=sightAtPixel(x,y,23);
  if(next===focus)return;
  focus=next;
  for(const item of sights)item.onScreen?.classList.toggle("under-cursor",item.id===focus);
}
