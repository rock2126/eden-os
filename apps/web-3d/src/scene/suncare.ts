import {MathUtils} from "three";
const {smoothstep,lerp}=MathUtils;

// Use chair-local metres for the hand targets, dispenser and nozzle.
export const caddy={x:-.408,y:.334,z:.076};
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
  const ready=window(6.12,7.096,9.12,9.87);
  const squeeze=window(7.55,7.696,7.871,7.986);
  return {x,y,z,angle,lift,grip,reach,ready,squeeze};
}
export type SunCare=ReturnType<typeof sunCare>;

// Objects rest on separate side trays. Fingers close before leaving the
// tray and stay wrapped until after the object is supported again.
export const bookTray={x:.334,y:.36,z:.231,angle:.27};
export const cupTray={x:-.269,y:.322,z:.288};
export function chairBreak(age:number){
  const window=(a:number,b:number,c:number,d:number)=>
    smoothstep(age,a,b)*(1-smoothstep(age,c,d));
  return {
    reach:window(.05,.54,3.62,4.08),
    carry:window(.57,1.39,2.83,3.59),
    assist:window(.95,1.37,2.83,3.19),
    sip:window(1.42,1.96,2.27,2.82),
  };
}
export type ChairBreak=ReturnType<typeof chairBreak>;

export function chairPose(recline:number){
  // First tuck the heels forward. Only then unfold the panel under them.
  const extension=smoothstep(recline,.46,.93);
  return {
    angle:-lerp(.215,.774,recline),
    extension,
    lift:lerp(-.104,.002,smoothstep(recline,.816,.998)),
  };
}
