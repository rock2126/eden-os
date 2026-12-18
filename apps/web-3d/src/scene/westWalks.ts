import {CatmullRomCurve3,MathUtils,Vector3} from "three";
import {WEST_BAY} from "@eden/shared";
import {intersections} from "./westRoads";
import {basins,marinaGrade,walkTop,bayHeight} from "./westBay";
const {sin,cos,atan2,PI}=Math;
const {smoothstep:smooth,euclideanModulo:cycle}=MathUtils;

// Critical clearances at the transition from the two narrow bridges
// to the esplanade. Use the actual rail and kerb heights, including the
// paving next to the fountains and the small curb at the crossing.
export function promenadeHeight(x:number,z:number){
  if(WEST_BAY.bridges.some(b=>Math.abs(z-b)<=5.8)&&x>=-433.5&&x<=-391.5){
    return walkTop+marinaGrade(x)+(Math.abs(z-18)>4.18&&Math.abs(z-50)>4.18?0:.014);
  }
  for(const b of basins){
    if(Math.abs(x-b.x)<=b.w*.5-1.79&&Math.abs(z-b.z)<=b.d*.5-1.79)return walkTop+.009;
  }
  return bayHeight(x,z)??walkTop;
}
type XZ=[number,number];
function path(points:XZ[],closed=false){
  const route=new CatmullRomCurve3(points.map(([x,z])=>new Vector3(x,0,z)),closed);
  // Centripetal knots on unequal segments have different derivatives.
  // Include each knot in the arc-length lookup to avoid a one-frame
  // velocity spike at the end of a long straight.
  route.arcLengthDivisions=256*(closed?points.length:points.length-1);
  const length=route.getLength();
  const p=new Vector3(),ahead=new Vector3(),prior=new Vector3();
  function at(d:number,reverse=false){
    const along=(offset:number)=>closed?cycle((d+offset)/length,1):MathUtils.clamp((d+offset)/length,0,1);
    route.getPointAt(along(0),p);
    route.getPointAt(along(.26),ahead);
    route.getPointAt(along(-.26),prior);
    const yaw=atan2(ahead.x-prior.x,ahead.z-prior.z)+(reverse?PI:0);
    return {x:p.x,z:p.z,y:promenadeHeight(p.x,p.z),yaw};
  }
  return {length,at};
}

const square=basins.find(b=>b.z>0)!;
const stairCorner=intersections.find(j=>j.x===-466&&j.z===82)!;
const signal=(t:number)=>cycle(t+stairCorner.offset,30);
export function walkSignal(t:number){
  const phase=signal(t);
  return phase<16.84||phase>=26.92?"stop":phase<19.2?"walk":"clear";
}
export const walkLightPosts=[[-459.487,77.414],[-461.161,86.591]] as const;

const exit:XZ=[-460.111,77.053];
const pier=path([exit,[-460.193,82],[-460.165,86.213],[-460.662,86.933],[-462.151,87.085],
  [-465.621,87.014],[-466.871,87.582],[-467.433,89.119],[-467.632,91.654],[-468.811,93.231]]);
const park=path([exit,[-459.902,75.946],[-458.875,75.482],[-456.234,75.457],
  [-454.171,75.232],[-453.293,74.262],[-452.756,72.843]]);

// Smooth acceleration to cruise and matching deceleration before each
// survey of the sea, without shuffling the feet in a standing turn.
function travel(time:number,duration:number,total:number){
  const ramp=.657;
  const t=MathUtils.clamp(time,0,duration);
  const v=total/(duration-ramp);
  const acc=Math.min(ramp,t,duration-t);
  const s=t<ramp?.5*t*t/ramp:t>duration-ramp?duration-ramp-.5*(duration-t)**2/ramp:t-ramp*.5;
  return {distance:s*v,speed:acc*v/ramp};
}

export function squareWalk(time:number){
  const elapsed=cycle(time+stairCorner.offset-17.29,60);
  const nearSea=elapsed<38.964;
  const route=nearSea?pier:park;
  const t=nearSea?elapsed:elapsed-38.964;
  const duration=nearSea?17.618:7.062;
  const back=nearSea?20.362:12.622;
  const outbound=t<back;
  const {distance,speed}=travel(outbound?t:duration+back-t,duration,route.length);
  const p=route.at(distance);
  const turn=smooth(t,duration+.693,back-.109);
  const arrive=smooth(t,back+duration,back+duration+.892);
  const final=(nearSea?park:pier).at(0).yaw;
  const delta=final-p.yaw-PI;
  p.yaw+=turn*PI+arrive*atan2(sin(delta),cos(delta));
  const looking=(1-smooth(speed,0,.69))*(.491*sin(time*1.453)+.129);
  return {...p,speed,looking};
}

const round=path([
  [-432.546,25.324],[-432.223,23.523],[-430.539,23.049],[-421.06,23.029],[-404.743,23.049],
  [-394.513,23.034],[-392.749,23.591],[-392.354,25.133],[-392.552,33.416],[-392.401,42.664],
  [-392.973,44.54],[-394.697,44.978],[-407.51,44.978],[-420.555,44.968],[-430.486,44.987],
  [-432.112,44.485],[-432.65,42.499],[-432.411,35.409]
],true);
const river=path([
  [-429.723,57.374],[-429.217,60.192],[-429.535,70.421],[-429.193,84.551],
  [-430.407,87.643],[-435.637,87.217],[-440.425,87.106],[-442.175,88.608],
  [-442.053,91.882],[-440.061,93.314],[-431.477,93.074],[-429.292,90.907]
]);
const coast=path([
  [-473.648,92.91],[-479.34,93.251],[-489.155,92.672],[-502.05,92.964],[-524.536,93.037],[-535.421,92.846],
  [-541.202,91.561],[-541.901,88.819],[-539.285,87.396],[-524.827,87.219],[-504.222,87.56],
  [-486.286,87.201],[-475.315,87.461],[-472.55,88.849],[-471.896,91.516]
],true);

export type ShorePath="bridges"|"fountain"|"gardens"|"quay"|"signal"|"seafront";

export function shoreWalk(route:ShorePath,time:number,offset=0){
  const t=time+offset;
  if(route==="signal")return squareWalk(t);
  if(route==="fountain"||route==="gardens"){
    const b=route==="fountain"?square:basins.find(b=>b!==square)!;
    const a=t*.279+.069*sin(.39*t);
    const r=4.513+.111*cos(3*a);
    const x=b.x+r*cos(a),z=b.z+r*sin(a);
    const dr=-.333*sin(3*a);
    const yaw=atan2(dr*cos(a)-r*sin(a),dr*sin(a)+r*cos(a));
    const speed=(.279+.02691*cos(.39*t))*Math.hypot(r,dr);
    return {x,y:promenadeHeight(x,z),z,yaw,speed,looking:-.21+.279*sin(t*.737)};
  }
  if(route==="bridges"||route==="seafront"){
    const line=route==="bridges"?round:coast;
    const base=line===round?1.408:1.727;
    const speed=base+.124*cos(.4*t);
    const p=line.at(base*t+.31*sin(.4*t));
    return {...p,speed,looking:.113*sin(.73*t)-.451*smooth(cos(t*.556),.44,.943)};
  }
  const leg=36.624;
  const age=cycle(t,leg*2);
  const reverse=age>=leg;
  const u=age%leg;
  const {distance,speed}=travel(u,leg-4.697,river.length);
  const p=river.at(reverse?river.length-distance:distance,reverse);
  p.yaw+=smooth(u,leg-1.612,leg-.131)*PI;
  return {...p,speed,looking:.351*sin(t*.491)};
}
