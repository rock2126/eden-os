import * as THREE from "three";
import { BERTH } from "@eden/shared";
import { livePedestrians } from "./pedestrians";
import { lanes, vehicles } from "./routes";
import { brakeFor, laneCrossings, signalAt } from "./trafficRules";
import { LIVE_VEHICLES, type LiveVehicleState } from "./worldPhysics";
import type { DriveState } from "./Vehicles";

const {clamp,smoothstep,damp}=THREE.MathUtils;
const point=new THREE.Vector3(),ahead=new THREE.Vector3(),rear=new THREE.Vector3();
const zebraStop=1.81;
// Size the shared waiting area for the longest vehicle in the fleet.
const queueSpace=Math.ceil((zebraStop+Math.max(...vehicles.map(v=>v.length))*.5)*10)/10;
const gates=lanes.map(lane=>laneCrossings(lane,new THREE.Vector3(),new THREE.Vector3()));
const cycle=(d:number,size:number)=>((d%size)+size)%size;
export const TRIP_ID="bay-roadster";
const tourLane=2;

function parkingSpace(){
  const route=lanes[tourLane];
  let nearest=Infinity,best=0;
  for(let i=0;i<2500;i++){
    const d=i/2500*route.length;
    route.at(d,point);
    const dist=(point.x-BERTH.x)**2+(point.z-29.6)**2;
    if(dist<nearest){nearest=dist;best=d;}
  }
  return best;
}

const startOfTour=parkingSpace();
const curbZ=31.56;
export const driverSeat={x:-.392,z:-.146,height:.402,footwell:{height:.242,ankleZ:.639}};
export const knobAngle=()=>-roadster.car.motion.steer*1.67;
export const motorHeight=(x:number,z:number)=>Math.hypot(x,z)<10.2?.062:.043;
export function seatPosition(pose:LiveVehicleState,attitude={pitch:0,roll:0}){
  const yaw=pose.yaw??0;
  const point=new THREE.Vector3(driverSeat.x,0,driverSeat.z).applyEuler(
    new THREE.Euler(attitude.pitch,yaw,attitude.roll,"YXZ"));
  return {x:pose.x+point.x,y:motorHeight(pose.x,pose.z)+point.y,z:pose.z+point.z,yaw};
}
type TourPhase="parked"|"opening"|"leaving"|"tour"|"arrived"|"closing";

export interface Motor {
  id:string;
  lane:number;
  speed:number;
  length:number;
  motion:DriveState;
  pose:LiveVehicleState;
}

export function motor(id:string,spec:{speed:number;length:number;lane:number;offset:number}):Motor {
  const distance=lanes[spec.lane].length*spec.offset;
  lanes[spec.lane].at(distance,point);
  const speed=spec.speed*.58;
  return {id,lane:spec.lane,length:spec.length,speed:spec.speed,
    motion:{distance,speed,acceleration:0,steer:0},
    pose:{id,x:point.x,z:point.z,speed,vx:0,vz:0,yaw:0,length:spec.length,lane:spec.lane,distance}};
}

export function createTour(){
  const car=motor(TRIP_ID,{speed:7.8,length:4.34,lane:tourLane,offset:startOfTour/lanes[tourLane].length});
  Object.assign(car.pose,{speed:0,x:BERTH.x,z:curbZ,yaw:Math.PI/2,parked:true});
  car.motion.speed=0;
  return {
    car,
    driver:"",
    attitude:{pitch:0,roll:0},
    stage:"parked" as TourPhase,
    door:0,
    reserve(id:string){
      if(this.stage!=="parked")return this.driver===id;
      this.driver=id;
      this.stage="opening";
      return true;
    },
    release(){
      this.driver="";
      this.attitude.pitch=this.attitude.roll=0;
      this.stage="parked";
      this.door=0;
      Object.assign(car.motion,{speed:0,steer:0,acceleration:0,distance:startOfTour});
      Object.assign(car.pose,{speed:0,x:BERTH.x,z:curbZ,yaw:Math.PI/2,parked:true,vx:0,vz:0,distance:startOfTour});
    }
  };
}
export const roadster=createTour();

function track(car:Motor,d:number,v:THREE.Vector3){
  const route=lanes[car.lane];
  route.at(d,v);
  if(car.id!==TRIP_ID)return;
  const offset=cycle(d-startOfTour+route.length*.5,route.length)-route.length*.5;
  const bay=1-smoothstep(Math.abs(offset),.85,10.8);
  v.z+=(curbZ-v.z)*bay;
  v.x+=(BERTH.x+offset-v.x)*bay;
}

// Conflict areas are defined on the centre lines. The ring and east turn
// meet at shallow angles, so checking only straight-ahead distance misses
// vehicles arriving from the side. The first car at each entry owns it
// until its rear clears the crossing. Following lanes share the same queue.
const junctions=[
  {at:[5,6.84],radius:7.7,lanes:[0,1,2]},
  {at:[18.69,5.53],radius:5.9,lanes:[0,1]},
  {at:[1.31,-18.5],radius:5.9,lanes:[1,2]},
  {at:[1.82,25.72],radius:5.8,lanes:[1,2]},
  {at:[-1,-21.54],radius:5.1,lanes:[0,2]},
].map(({at:[x,z],radius,lanes:indices})=>{
  const entries=new Map<number,number>();
  for(const i of indices){
    const route=lanes[i];
    let best=Infinity;
    for(let j=0;j<1800;j++){
      const d=j*route.length/1800;
      route.at(d,point);
      const r=(point.x-x)**2+(point.z-z)**2;
      if(r<best){best=r;entries.set(i,d);}
    }
  }
  // A merge stop can fall on a signalised zebra. Move its waiting line
  // back so an entire stopped car stays clear, while retaining the same
  // exit distance once its rear leaves the junction.
  const entryLimit=new Map<number,number>();
  for(const [lane,at] of entries){
    const length=lanes[lane].length;
    let limit=radius;
    for(const gate of gates[lane]){
      const gap=cycle(at-gate.distance+length/2,length)-length/2;
      if(gate.crossing.offset!==undefined&&Math.abs(gap-radius)<1){
        limit=Math.max(limit,gap+queueSpace);
      }
    }
    entryLimit.set(lane,limit);
  }
  return {entries,radius,entryLimit,owner:undefined as LiveVehicleState|undefined};
});
function approach(v:LiveVehicleState,junction:typeof junctions[number]){
  if(v.lane==null || v.distance==null || v.parked)return Infinity;
  const station=junction.entries.get(v.lane);
  if(station===undefined)return Infinity;
  const len=lanes[v.lane].length;
  return cycle(station-v.distance+.5*len,len)-.5*len;
}

function stopLine(v:LiveVehicleState,j:typeof junctions[number]){
  return v.lane==null?j.radius:j.entryLimit.get(v.lane)??j.radius;
}

function intersectionLimit(pose:LiveVehicleState){
  let stop=Infinity;
  for(const j of junctions){
    const remaining=approach(pose,j);
    const line=stopLine(pose,j);
    if(remaining< -j.radius ||remaining>j.radius+19)continue;
    if(j.owner){
      const d=approach(j.owner,j);
      // On the exit side the junction radius already includes room for
      // the rear bumper. A longer hold can lock two adjacent junctions.
      if(LIVE_VEHICLES.get(j.owner.id)!==j.owner||d< -j.radius-.15||d>stopLine(j.owner,j)+3.1){
        j.owner=undefined;
      }
    }
    if(!j.owner){
      // A car may already be within a junction when the city is first drawn.
      for(const other of LIVE_VEHICLES.values()){
        const d=approach(other,j);
        if(d> -j.radius+.05&&d<stopLine(other,j)-.05){
          j.owner=other;
          break;
        }
      }
      if(!j.owner&&remaining<=line+2.77)j.owner=pose;
    }
    if(j.owner&&j.owner!==pose&&remaining>=line-.05)stop=Math.min(stop,Math.max(0,remaining-line));
  }
  return stop;
}

/** A fixed-length look-ahead measures the curvature in metres. Speed limits,
 * braking and stop lines are independent of frame rate or which car is visible. */
export function drive(car:Motor,dt:number,time:number,wet=false,player?:{x:number;z:number}){
  const {motion,pose,lane,id}=car;
  const {length}=lanes[lane];
  const trip=id===TRIP_ID;
  const distance=motion.distance;
  track(car,distance,point);
  track(car,distance+1.59,ahead);
  track(car,distance-1.55,rear);
  const yaw=Math.atan2(ahead.x-rear.x,ahead.z-rear.z);
  const fx=Math.sin(yaw),fz=Math.cos(yaw);
  const corner=Math.atan2(ahead.x-point.x,ahead.z-point.z)-Math.atan2(point.x-rear.x,point.z-rear.z);
  const bend=Math.atan2(Math.sin(corner),Math.cos(corner))/1.57;
  const limit=car.speed*(wet?.69:1);
  const nose=car.length*.5;
  const decel=wet?3.2:4.36;
  let goal=Math.min(limit,Math.sqrt(3.4/Math.max(.01,Math.abs(bend))));
  let stop=trip?Math.max(0,startOfTour+length-distance):Infinity;
  stop=Math.min(stop,intersectionLimit(pose));
  // An amber light can turn red while a car is already committed. Brake
  // only on the approach, never reverse across a zebra to reach the line.
  for(const hit of gates[lane]){
    const remaining=cycle(hit.distance-distance,length)-nose-zebraStop;
    if(remaining<-.04||remaining>22)continue;
    const q=hit.crossing;
    const signal=signalAt(q,time);
    const amber=signal.car==="amber"&&remaining>motion.speed**2/(2*decel)+.3;
    if(signal.car==="red"||amber)stop=Math.min(stop,Math.max(0,remaining));
    for(const p of livePedestrians.values()){
      const choice=p.crossingChoice;
      if(!choice||choice.id!==q.id||p.vehicleId)continue;
      if(choice.entered || (q.offset===undefined&&p.wait==="car"))stop=Math.min(stop,Math.max(0,remaining));
    }
  }
  function yieldFor(x:number,z:number,margin:number) {
    const dx=x-point.x,dz=z-point.z;
    const dist=dx*fx+dz*fz;
    if(dist<=.05||dist>18||Math.abs(dx*fz-dz*fx)>margin)return;
    stop=Math.min(stop,Math.max(0,dist-nose-.93));
  }
  if(player)yieldFor(player.x,player.z,1.47);
  for(const p of livePedestrians.values()){
    if(p.vehicleId||p.y>1)continue;
    yieldFor(p.x,p.z,1.19);
    if(p.speed>.15)yieldFor(p.x+Math.sin(p.yaw)*p.speed*.43,p.z+Math.cos(p.yaw)*p.speed*.43,1.22);
  }
  for(const other of LIVE_VEHICLES.values()){
    if(other.id===id||other.parked)continue;
    const dx=other.x-point.x,dz=other.z-point.z;
    if(dx*dx+dz*dz>22*22)continue;
    const along=other.vx*fx+other.vz*fz;
    const independent=junctions.some(j=>{
      const me=approach(pose,j),them=approach(other,j);
      return j.owner===pose && them>=stopLine(other,j)-.06 && them<j.radius+16 && me> -j.radius-2;
    });
    if(independent)continue;
    const sameLane=other.lane===lane&&other.distance!=null;
    const forward=sameLane?cycle(other.distance!-distance,length):dx*fx+dz*fz;
    const lateral=Math.abs(dx*fz-dz*fx);
    if(forward<.01||forward>22||(!sameLane&&lateral>2.16))continue;
    const clearance=forward-nose-(other.length??4.8)*.5;
    if(sameLane||along>other.speed*.6||other.speed<.04){
      const margin=.94+Math.min(3.1,motion.speed*.43);
      goal=Math.min(goal,Math.sqrt(2*decel*Math.max(0,clearance-margin)+Math.max(0,along)**2));
      stop=Math.min(stop,Math.max(0,clearance-.62));
    }else if(along>-.5 && (id>other.id||lateral<1.15)){
      stop=Math.min(stop,Math.max(0,clearance-.57));
    }
  }
  goal=Math.min(goal,brakeFor(stop,decel));
  let next=motion.speed+clamp(goal-motion.speed,-dt*7.8,dt*2.43);
  const ds=Math.min(next*dt,stop);
  next=ds/Math.max(dt,.00001);
  motion.acceleration=(next-motion.speed)/dt;
  motion.speed=next;
  motion.distance+=ds;
  motion.steer=damp(motion.steer,clamp(Math.atan(bend*2.66),-.55,.55),8,dt);
  track(car,motion.distance,point);
  pose.x=point.x;pose.z=point.z;
  pose.vx=fx*next;pose.vz=fz*next;pose.speed=next;
  pose.yaw=yaw;pose.distance=motion.distance;
  // Claim the lane as soon as the merge starts, including a red-light stop
  // before the rear axle has physically left the bay.
  // Reserve the zebra by arc length once the front bumper has passed
  // the line. A slow vehicle turning into a crossing can otherwise appear
  // safe in a purely straight-line estimate of its time of arrival.
  pose.crossingId=undefined;
  for(const hit of gates[lane]){
    const gap=cycle(hit.distance-motion.distance+length/2,length)-length/2;
    if(gap<nose+1.78&&gap> -nose-1.14)pose.crossingId=hit.crossing.id;
  }
  pose.parked=trip&&startOfTour+length-motion.distance<.003;
  LIVE_VEHICLES.set(id,pose);
  return trip && startOfTour+length-motion.distance<.003;
}

export function updateTour(tour:ReturnType<typeof createTour>,dt:number,time:number,wet=false,player?:{x:number;z:number}){
  const car=tour.car;
  if(tour.stage==="leaving"){
    // Merge only when the gap behind the bay can accommodate a start.
    let clear=true;
    for(const v of LIVE_VEHICLES.values())if(v.id!==car.id&&Math.abs(v.z-29.62)<1.37&&
      v.x>BERTH.x-Math.max(5.3,v.speed*2.4)&&v.x<BERTH.x+5.5)clear=false;
    if(clear){tour.stage="tour";car.pose.parked=false;}
  }
  if(tour.stage==="tour"&&drive(car,dt,time,wet,player)){
    tour.stage="arrived";
    car.pose.speed=car.motion.speed=0;
    car.pose.vx=car.pose.vz=0;
  }
  const {steer,acceleration,speed}=car.motion;
  const ride=tour.attitude;
  ride.roll=damp(ride.roll,steer*speed*.013,9,dt);
  ride.pitch=damp(ride.pitch,clamp(-acceleration*.004,-.018,.026),7,dt);
  LIVE_VEHICLES.set(car.id,car.pose);
}

