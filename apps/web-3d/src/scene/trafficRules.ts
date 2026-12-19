import { residentSeed, type AgentProfile } from "@eden/shared";
import type {LiveVehicleState} from "./worldPhysics";

export interface Crossing {
  id:string;
  x:number;
  z:number;
  /** Normal points across the road. The tangent follows a vehicle lane. */
  nx:number;
  nz:number;
  span:number;
  offset?:number;
}

function horizontal(x:number,z:number,width:number,offset?:number):Crossing{
  return {id:"h"+x+"/"+z,x,z,nx:0,nz:1,span:width,offset};
}
function vertical(x:number,z:number,width:number,offset?:number):Crossing{
  return {id:"v"+x+"/"+z,x,z,nx:1,nz:0,span:width,offset};
}

export const crossings:Crossing[]=[
  horizontal(-34,4,7.4),horizontal(-18,4,7.4,0),horizontal(13,4,7.4,8),
  horizontal(-23,-20,6.8),horizontal(-8,-20,6.8),horizontal(10,-20,6.8,12),horizontal(32.64,-20,6.8),
  horizontal(-24,28,6.4),horizontal(-15,28,6.4,2),horizontal(7.44,28,6.4,16),
  horizontal(33,29.15,4.1),horizontal(-52,19,6),
  vertical(0,-11.28,7.4,5),vertical(0,16.09,7.4,20),
  vertical(0,-29,7.4),vertical(-46.4,-9,6.4),
  vertical(20,-10,5.7,17),vertical(20,10.24,5.7,3),
  vertical(-39.1,22.8,6.4),
  ...[-1,1].flatMap(s=>[-1,1].map(k=>{
    const nx=s*(k>0?.559:.683),nz=k*Math.sqrt(1-nx*nx);
    return {id:"ring"+s+"/"+k,x:8.24*nx,z:8.24*nz,nx,nz,span:3.92};
  })),
];
export const curb=(q:Crossing,side:number)=>{
  const r=side*(q.span*.5+.594);
  return {x:q.x+q.nx*r,z:q.z+q.nz*r};
};

export type Light = "green" | "amber" | "red";
export function signalAt(crossing:Crossing,time:number){
  if(crossing.offset===undefined)return {car:"green" as Light,walk:true,flashing:false};
  const seconds=((time+crossing.offset)%31+31)%31;
  const car:Light=seconds<13?"green":seconds<15.8?"amber":"red";
  // Both signals are red before the first step and while late walkers clear.
  return {car,walk:seconds>=16.8&&seconds<25.4,flashing:seconds>=22.35&&seconds<25.4};
}

export interface Temperament {
  respect:number;
  urgency:number;
  seed:number;
}

export function temperament(id:string,agent?:Pick<AgentProfile,"traits">):Temperament {
  const seed=residentSeed(id+"/street");
  // A persistent preference, independent of career, age and appearance.
  const risk=agent?.traits.riskTolerance??.45;
  return {seed,respect:Math.min(.99,Math.max(.1,.38+.65*((seed>>>7)%997)/997-.32*risk)),urgency:0};
}

// Draw once for each arrival, not once per render frame. Being late can
// change the decision to wait. It never disables physical collision checks.
export function crossesOnRed(traits:Temperament,crossing:Crossing,visit:number){
  const {respect,urgency,seed}=traits;
  if(respect>.83)return false;
  const probability=(1-respect)**2*(.08+.91*urgency*urgency);
  return residentSeed(seed+"/"+crossing.id+"/"+visit)%10000<10000*probability;
}

export function safeToEnter(q:Crossing,vehicles:Iterable<LiveVehicleState>,againstSignal:boolean){
  for(const car of vehicles){
    if(car.parked)continue;
    if(car.crossingId===q.id)return false;
    const x=car.x-q.x,z=car.z-q.z;
    const across=q.nx*x+q.nz*z;
    const along=q.nz*x-q.nx*z;
    const speed=q.nz*car.vx-q.nx*car.vz;
    if(Math.abs(across)>q.span*.5+1.6)continue;
    // A waiting vehicle has its nose on the stop line. A vehicle still
    // occupying the crossing blocks walkers even when its own light is red.
    if(Math.abs(along)<(car.length??4.8)*.5+1.08)return false;
    if(Math.abs(speed)<.18||along*speed>=0)continue;
    const arrival=(Math.abs(along)-(car.length??4.8)*.5)/Math.abs(speed);
    if(arrival<(againstSignal?5.2:1.33))return false;
  }
  return true;
}

export function brakeFor(distance:number,deceleration=4.2){
  return Math.sqrt(2*deceleration*Math.max(0,distance));
}

/** Locate the stop line by arc length even on a curved road. Computed once
 * per route. Crossings that are not on this route never stop the vehicle. */
export function laneCrossings<T extends {x:number;z:number}>(
  lane:{length:number;at:(s:number,v:T)=>T},previous:T,next:T
) {
  const hits:{crossing:Crossing;distance:number}[]=[];
  const steps=Math.ceil(lane.length/.5);
  lane.at(0,previous);
  for(let i=1;i<=steps;i++){
    lane.at(i*lane.length/steps,next);
    for(const q of crossings){
      const ax=previous.x-q.x,az=previous.z-q.z;
      const bx=next.x-q.x,bz=next.z-q.z;
      const a=ax*q.nz-az*q.nx,b=bx*q.nz-bz*q.nx;
      if((a<0)===(b<0))continue;
      const u=a/(a-b);
      if(Math.abs(q.nx*(ax+(bx-ax)*u)+q.nz*(az+(bz-az)*u))>q.span*.5+.32)continue;
      hits.push({crossing:q,distance:(i-1+u)*lane.length/steps});
    }
    previous.x=next.x;
    previous.z=next.z;
  }
  return hits;
}

