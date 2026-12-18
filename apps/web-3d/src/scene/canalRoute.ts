import {CatmullRomCurve3,Vector3,MathUtils} from "three";
import type {MacroWeather} from "@eden/shared";
import {buoyancy,hull} from "./seamanship";

const {lerp,smoothstep,clamp}=MathUtils;
const path=new CatmullRomCurve3([
  [-417.53,62],[-417.53,84],[-418.94,95.482],[-424.32,103.88],
  [-450.7,110.37],[-468.6,117.974],[-472.36,128.484],[-456.87,141.156],
  [-419.3,145.245],[-389.319,137.614],[-376.321,122.131],[-384.95,109.889],
  [-400.455,102.97],[-406.517,95.358],[-407.47,78.667],[-407.47,42.072],
  [-407.47,14.02],[-407.47,6.23],[-407.989,3.212],[-409.573,1.116],
  [-412.5,.32],[-415.427,1.116],[-417.011,3.212],[-417.53,6.23],[-417.53,14.02],[-417.53,31.58]
].map(([x,z])=>new Vector3(x,0,z)),true);

// Arc length LUT with a shallow-water speed limit and a very slow
// hairpin at the inland basin. Replaying on a different frame rate
// changes neither the helm angle nor the position under a bridge.
const steps=2048;
path.arcLengthDivisions=steps;
const length=path.getLength();
const timing=new Float64Array(steps+1);
const limits=new Float64Array(steps+1);
for(let i=0;i<=steps;i++){
  const u=i/steps;
  const p=path.getPointAt(u);
  const local=2.2/length;
  const a=path.getPointAt((u-local+1)%1).sub(p).normalize();
  const b=path.getPointAt((u+local)%1).sub(p).normalize();
  const bend=a.add(b).length()/2.2;
  const speed=1.716+1.45*smoothstep(p.z,7,21)+1.583*smoothstep(p.z,90,118);
  limits[i]=Math.min(speed,Math.sqrt(1.37/Math.max(bend,.001)));
}
// Enforce the same deceleration before the bend as after leaving it.
const ramp=(v:number)=>Math.sqrt(v*v+2*.592*length/steps);
for(let i=1;i<=steps;i++)limits[i]=Math.min(limits[i],ramp(limits[i-1]));
for(let i=steps-1;i>=0;i--)limits[i]=Math.min(limits[i],ramp(limits[i+1]));
for(let i=0;i<=steps;i++){
  if(i>0)timing[i]=timing[i-1]+2*length/steps/(limits[i]+limits[i-1]);
}
// Two departures per two-minute circuit. Normalise once so that a
// crossing also lands in the bridge shot on subsequent minutes.
export const canalPeriod=120;
const rate=timing[steps]/canalPeriod;
for(let i=0;i<=steps;i++){
  timing[i]/=rate;
  limits[i]*=rate;
}
export const makeLaunch=()=>({...hull(-417.53,62),helm:0});
export type Launch=ReturnType<typeof makeLaunch>;

const aft=new Vector3(),centre=new Vector3(),bow=new Vector3();

export function canalPosition(out:Launch,time:number,weather:MacroWeather,offset=0){
  const t=MathUtils.euclideanModulo(time+offset,canalPeriod);
  let low=0,high=steps;
  while(high>low+1){
    const i=(low+high)>>1;
    if(timing[i]>t)high=i;else low=i;
  }
  const f=(t-timing[low])/(timing[high]-timing[low]);
  const u=(low+f)/steps;
  out.speed=lerp(limits[low],limits[high],f);
  const span=1.669;
  path.getPointAt(u,centre);
  path.getPointAt((u+span/length)%1,bow);
  path.getPointAt((u-span/length+1)%1,aft);
  out.x=centre.x;
  out.z=centre.z;
  out.yaw=Math.atan2(bow.x-aft.x,bow.z-aft.z);
  const turn=Math.atan2(bow.x-centre.x,bow.z-centre.z)-Math.atan2(centre.x-aft.x,centre.z-aft.z);
  const curvature=Math.atan2(Math.sin(turn),Math.cos(turn))/span;
  out.helm=-clamp(Math.atan(curvature*3.34)*1.24,-.77,.77);
  buoyancy(out,time,weather,2.94,1.043,.968,.0037*out.speed);
  out.roll-=clamp(curvature*out.speed*out.speed*.052,-.073,.073);
  return out;
}
