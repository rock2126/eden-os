import {MathUtils} from "three";
import {metroZ,railStations} from "./westBay";

export const trackSpacing=1.645,railTop=7.245,platform=8.024;
export const carriage=9.76,doorX=2.573,opening=1.376,edge=3.046;
export const stops=["海岬","西湾公园","交易街","东桥"];
export const english=["Capes","West Park","Exchange","East Bridge"];
export const dwell=9.75;
const {smoothstep,clamp}=MathUtils;
const cruise=7.48,ramp=8.28,pi=Math.PI;
const order=[0,1,2,3,2,1];
export type Lane=1|-1;
let period=0;
export const schedule=order.map((from,leg)=>{
  const to=order[(leg+1)%order.length];
  const start=period;
  const x=railStations[from],end=railStations[to];
  const length=Math.abs(end-x);
  const run=length/cruise+ramp;
  period+=dwell+run;
  return {start,leg,from,to,x,end,length,run,dir:Math.sign(end-x)};
});
export const metroPeriod=period;

function slide(t:number,a:number,b:number,c:number,d:number){
  return smoothstep(t,a,b)*(1-smoothstep(t,c,d));
}

// Integrate a half-cosine speed ramp in metres. Equal, mirrored braking
// brings acceleration and velocity to zero at the platform, at any FPS.
function easeDistance(t:number){
  return .5*cruise*(t-ramp/pi*Math.sin(t*pi/ramp));
}

export function serviceAt(time:number,lane:Lane){
  const phase=((time+(lane<0?period/2:0))%period+period)%period;
  let i=schedule.length-1;
  while(i>0&&schedule[i].start>phase)i--;
  const trip=schedule[i];
  const {leg,from,to,dir,run,length}=trip;
  const age=phase-trip.start;
  const t=clamp(age-dwell,0,run);
  const cap=Math.max(0,Math.min(ramp,t,run-t));
  const speed=cruise*.5*(1-Math.cos(pi*cap/ramp));
  const distance=t<ramp?easeDistance(t):t>run-ramp?length-easeDistance(run-t):cruise*(t-.5*ramp);
  const x=trip.x+dir*distance;
  const remaining=run+dwell-age;
  const doors=slide(age,.54,1.65,7.78,9.07);
  const z=metroZ+lane*trackSpacing;
  return {x,z,speed,dir,age,leg,from,to,lane,doors,remaining};
}

export type Train=ReturnType<typeof serviceAt>;
export function lobbyDoors(train:Train,station:number){
  if(station===train.to)return slide(-train.remaining,-5.628,-4.81,-.828,-.062);
  if(station===train.from)return slide(train.age,6.32,7.136,9.874,10.684);
  return 0;
}

const exp=(x:number)=>x*x*(3-2*x);
const travel=(x:number)=>6*x*(1-x);
// An arrival and a departure use different doorways. Walk the approach
// in three continuous pieces: out of the lift, around the corner, then
// straight over the threshold. The reverse path leads back to the lift.
const waypoints=[
  [0,6.024],[0,5.25],[.112,4.712],[.448,4.351],[1.069,4.235],
  [1.654,4.235],[2.254,4.243],[doorX,4.243]
];
const lengths=[0];
for(let i=1;i<waypoints.length;i++){
  const [x,z]=waypoints[i],[a,b]=waypoints[i-1];
  lengths.push(lengths[i-1]+Math.hypot(x-a,z-b));
}
const pathLength=lengths[lengths.length-1];
function walkBend(t:number){
  const d=pathLength*exp(clamp(t,0,1));
  let i=1;
  while(i<lengths.length-1&&d>lengths[i])i++;
  const f=(d-lengths[i-1])/(lengths[i]-lengths[i-1]);
  const [x,z]=waypoints[i-1],[a,b]=waypoints[i];
  return {x:x+(a-x)*f,z:z+(b-z)*f};
}

export const doorSide=(leg:number)=>leg%2?-1:1;
const aboardZ=1.231,queueZ=4.243;
const sideYaw=(lane:number,dx:number,dz:number)=>Math.atan2(dx,dz*lane);
export function commuter(train:Train,leg:number){
  const {lane,age,remaining}=train;
  const side=doorSide(leg),n=schedule.length;
  const arrive=leg===(train.leg+n-1)%n;
  const approach=leg===(train.leg+1)%n;
  let x=railStations[train.from],z=queueZ,dx=0,dz=arrive?1:-1,speed=0;
  if(approach||arrive&&age>5.31){
    const start=approach?-remaining:age;
    if(approach&&start< -4.74||arrive&&start>9.59)return;
    const t=approach?(start+4.74)/3.96:(9.59-start)/4.28;
    const u=clamp(t,0,1);
    const p=walkBend(u),a=walkBend(u-.046),b=walkBend(u+.046);
    const sign=approach?1:-1;
    const turn=approach?smoothstep(t,.858,1.125):smoothstep(t,.82,1);
    dx=(b.x-a.x)*side*sign;
    dz=(b.z-a.z)*sign;
    const ds=Math.max(.00001,Math.hypot(dx,dz));
    dx=dx/ds*(1-turn);
    dz=dz/ds*(1-turn)-sign*turn;
    x=railStations[approach?train.to:train.from]+p.x*side;
    z=p.z;
    speed=pathLength*travel(u)/(approach?3.96:4.28);
  }else if(arrive||leg===train.leg){
    const t=clamp((age-1.74)/3.56,0,1);
    const inside=arrive?1-exp(t):exp(t);
    z=queueZ+(aboardZ-queueZ)*inside;
    x=train.x+side*doorX;
    speed=(queueZ-aboardZ)*travel(t)/3.56;
    if(!arrive){
      // Turn to face out after boarding, before the doors start to close.
      const theta=pi*smoothstep(age,5.18,6.764);
      dx=side*Math.sin(theta);dz=-Math.cos(theta);
    }
  }else return;
  return {x,y:platform,z:metroZ+lane*z,speed,yaw:sideYaw(lane,dx,dz)};
}
