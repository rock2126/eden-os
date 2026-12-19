import {CatmullRomCurve3,Euler,MathUtils,Quaternion,Vector3} from "three";
import type {MacroWeather} from "@eden/shared";
import {getWindForce} from "./worldPhysics";
import {buoyancy,hull,type Hull} from "./seamanship";

const {sin,cos,PI,hypot,atan2}=Math;
const {clamp,lerp,smoothstep,euclideanModulo:wrap}=MathUtils;
export const mooring={x:-53,z:74.12,rail:1.404,feet:.155};
export const period=33;
export const takeoff=4.7,land=29.2;
const circuit=new CatmullRomCurve3([
  [-53,74.12],[-42,74.38],[-33.43,73.34],[-27.76,68.5],[-27.32,62.71],
  [-32.61,57.06],[-40,55.23],[-52.16,55.87],[-58.15,59.37],
  [-59.88,65.249],[-58.527,70.784],
].map(([x,z])=>new Vector3(x,0,z)),true);
circuit.arcLengthDivisions=750;
const length=circuit.getLength();
const start=1.42,stop=1.833,duration=land-takeoff;
const cruise=length*2/(duration-.5*(start+stop));
const v=new Vector3(),a=new Vector3(),b=new Vector3(),c=new Vector3();
const axis=new Vector3(0,1,0),euler=new Euler(),perch=new Quaternion(),q=new Quaternion();
const buoy=hull(mooring.x,mooring.z);

export function swellBeacon(t:number,weather:MacroWeather){
  buoyancy(buoy,t,weather,.41,.41,.984);
  buoy.pitch+=.031*sin(t*1.984)+.017*cos(t*2.71);
  buoy.roll+=.045*cos(t*1.537)+.013*sin(t*2.14);
  return buoy;
}

export function newGull(){
  return {
    position:new Vector3(),rotation:new Quaternion(),yaw:0,bank:0,pitch:0,
    span:0,arm:0,hand:0,twist:0,tail:0,legs:0,neck:0,nod:0,lid:0,
  };
}
export type GullPose=ReturnType<typeof newGull>;

function stroke(g:GullPose,t:number,angle:number,effort:number,glide:number,launch:number){
  const phase=t*(18.528+.64*sin(angle*3.11))+.531*sin(2*t+angle)+angle;
  // Recover wrist first, flex the tips in the wake of the humerus. The
  // outer primaries open against the air as the power stroke starts.
  g.arm=.139+.032*sin(3.17*t+angle)+effort*(.54+.1*launch)*sin(phase);
  g.hand=-.192+.05*cos(3*t+angle)+effort*(.371*sin(phase-1.031)+.064*sin(phase*2));
  g.twist=.091*glide-.171*effort*cos(phase-.31);
}
const look=(t:number,start:number,len:number)=>smoothstep(t,start,start+.31)*(1-smoothstep(t,start+len-.28,start+len));

function flightLevel(p:Vector3,u:number,boat:Pick<Hull,"x"|"z">){
  const distance=hypot(p.x-boat.x,p.z-boat.z);
  const high=1-smoothstep(distance,6.05,24.71);
  const pass=smoothstep(u,.67,1.44)*(1-smoothstep(u,1.54,1.94));
  const skim=.77+2.16*pass+.442*sin(2.41*u+.18)+.337*cos(5.261*u);
  const crossing=1-smoothstep(p.z,56.85,70.15);
  const level=lerp(skim,5.491,crossing);
  return lerp(level,6.39+.31*sin(3.611*u),high);
}

// A marked bird makes two fishing passes, then returns to the same rail.
// Arc-length timing keeps it moving evenly through the tighter turns.
export function flyGull(g:GullPose,time:number,weather:MacroWeather,boat:Pick<Hull,"x"|"z">,roost=false){
  const t=wrap(time,period);
  const home=roost||weather==="typhoon";
  const age=home?-2:t-takeoff;
  const until=home?-2:land-t;
  const away=Math.min(age,until);
  const lift=smoothstep(away,0,.852);
  const off=smoothstep(away,0,.346);
  const steady=smoothstep(away,.036,1.766);
  const p=swellBeacon(time,weather);
  perch.setFromEuler(euler.set(p.pitch,p.yaw,p.roll,"YXZ"));
  g.position.set(0,mooring.rail+mooring.feet,0).applyQuaternion(perch).add(v.set(p.x,p.y,p.z));
  perch.multiply(q.setFromAxisAngle(axis,PI/2));
  const gap=clamp(age,0,duration);
  const distance=gap<start?.5*gap*gap/start:
    gap>duration-stop?duration-.5*(start+stop)-.5*(duration-gap)**2/stop:gap-.5*start;
  const u=distance*cruise/length;
  circuit.getPointAt(wrap(u,1),a);
  circuit.getPointAt(wrap(u-.015,1),b);
  circuit.getPointAt(wrap(u+.015,1),c);
  const yaw=atan2(c.x-b.x,c.z-b.z);
  const d=atan2(c.x-a.x,c.z-a.z)-atan2(a.x-b.x,a.z-b.z);
  const bank=clamp(atan2(-cruise*cruise*sin(d),9.81*length*.015),-.647,.647);
  const wind=getWindForce(time,weather);
  const crab=clamp((wind.vz*sin(yaw)-wind.vx*cos(yaw))*.047,-.182,.182);
  // Keep the first downstroke clear of the perch and lift over the
  // idle launches on the inner leg. The outer leg may skim the swell.
  const climb=smoothstep(away,.03,2.517);
  const flare=(1-smoothstep(until,0,1.83))*off;
  const push=1-smoothstep(away,.5,2.188);
  const y=flightLevel(a,u,boat);
  const slope=atan2(flightLevel(c,u+.015,boat)-flightLevel(b,u-.015,boat),length*.03);
  g.position.x=lerp(g.position.x,a.x,lift);
  g.position.z=lerp(g.position.z,a.z,lift);
  g.position.y=lerp(g.position.y,y,climb)+.352*off*push;
  g.yaw=yaw+crab;
  g.pitch=-.058-.68*slope*steady-.281*flare-.137*off*push;
  g.bank=bank*steady+.025*sin(t*5.63)*lift;
  g.rotation.copy(perch).slerp(q.setFromEuler(euler.set(g.pitch,g.yaw,g.bank,"YXZ")),lift);
  const glide=smoothstep(sin(time*1.527+.487*sin(.817*time)),.069,.996)*(1-push);
  g.span=smoothstep(away,-.497,.114);
  const effort=clamp(.26+.81*push+.57*glide-.225*steady,0,1);
  stroke(g,time,0,effort,1-effort,push);
  g.tail=.135+.405*(1-steady)+.449*flare+.16*Math.abs(g.bank);
  g.legs=lift*(1-flare);
  const turns=.634*look(t,.673,1.24)-.533*look(t,2.28,1.343)+.76*look(t,30.1,1.74);
  g.neck=(1-lift)*turns+lift*.118*sin(t*1.04)+.042*cos(time*3.32);
  g.nod=lerp(.09+.287*look(t,1.24,.871)+.36*look(t,31.42,1.046),.145+.093*cos(t*1.76),lift);
  g.lid=1-smoothstep(Math.abs(wrap(time+.482,3.311)-1.6555),.012,.068);
  if(home){
    g.neck=.746*sin(time*.654)+.047*cos(4.75*time);
    g.nod=.271+.129*cos(.873*time);
    if(roost)g.lid=Math.max(g.lid,.93*smoothstep(sin(time*.643),-.4,.017));
  }
  return g;
}

// Air currents above the fishing lanes. Each bird has its own circle,
// bank, altitude and flapping rhythm. A second group patrols the outer bay.
export function flockMember(g:GullPose,index:number,t:number,boat:Pick<Hull,"x"|"z">){
  const outer=index>=7;
  const r=outer?26.69+index:11.3+.87*index;
  const a=t*(outer?.197:.423)+(index%7)*2*PI/7+.083*sin(index*4.721+t);
  const x=outer?-48:lerp(-43,boat.x,.24);
  const z=outer?410:lerp(65.18,boat.z,.151);
  const h=outer?8.31+1.265*(index-7):9.42+.887*index;
  g.position.set(x+r*sin(a),h+1.12*sin(a*1.887+index)+.253*sin(t*2.23+index),
    z+r*.62*cos(a)+1.19*cos(t*.768+index));
  g.yaw=atan2(cos(a),-.62*sin(a));
  g.bank=-.264-.143*Math.abs(sin(a));
  g.pitch=-.051-.099*cos(a*1.887+index);
  g.rotation.setFromEuler(euler.set(g.pitch,g.yaw,g.bank,"YXZ"));
  const work=smoothstep(cos(t*1.53-.59*index),.14,.917);
  stroke(g,t,index+2,.087+work*.827,1-work,0);
  g.span=1;g.legs=1;g.neck=.114*sin(t+index);g.nod=.126;g.tail=.27;g.lid=0;
  return g;
}
