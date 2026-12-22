import {MathUtils} from "three";
const {smoothstep,lerp}=MathUtils;

// Use chair-local metres for the hand targets, dispenser and nozzle.
export const caddy={x:-.408,y:.334,z:.102};
export const nozzle=.105;
export const bottleWidth=.53;
export const palmDepth=-.055;
// The seated knee is about 36 cm forward of the hip. Leave the shin
// clearance open until the heel is above the edge.
export const chair={rear:-.112,front:.255,reach:.958,overlap:.011} as const;
export function sunCare(time:number){
  const window=(a:number,b:number,c:number,d:number)=>
    smoothstep(time,a,b)*(1-smoothstep(time,c,d));
  const reach=window(5.23,5.98,9.25,9.81);
  const grip=window(5.91,6.22,9.02,9.32);
  const lift=window(6.214,7.295,8.08,9.033);
  const angle=-2.265*window(6.774,7.525,8.015,8.658);
  const x=lerp(caddy.x,-.064,lift),z=lerp(caddy.z,palmDepth,lift);
  const y=lerp(caddy.y,.457,lift)+.096*Math.sin(Math.PI*lift);
  const ready=window(6.12,7.096,8.407,9.328);
  const squeeze=window(7.55,7.696,7.871,7.986);
  return {x,y,z,angle,lift,grip,reach,ready,squeeze};
}
export type SunCare=ReturnType<typeof sunCare>;

export function chairPose(recline:number){
  const extension=smoothstep(recline,.23,.937);
  return {
    angle:-lerp(.215,.872,recline),
    extension,
    lift:lerp(-.104,.002,smoothstep(recline,.816,.998)),
  };
}
