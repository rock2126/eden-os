import {MathUtils,Vector3,Vector4,type SkinnedMesh} from "three";
import {getActiveInterior} from "./worldPhysics";
import type {Activity} from "./residentMotion";
import type {WalkerPose} from "./pedestrians";

const {clamp,damp,smoothstep}=MathUtils;

// Light falls on the clothing immediately. Warmth, sweat and rain water
// have different response times and should survive an activity change.
export function skinResponse(seed:number,training=false){
  const offset=seed%203*.11;
  const pace=1.28+.26*((seed>>>7)%89)/89;
  const state=new Vector4(training?.47:0,training?.42:0,0,0);
  let breath=offset,first=true;
  function update(dt:number,load:number,rain:boolean){
    const effort=clamp(load,0,1);
    const step=clamp(dt,0,60);
    const flush=state.x,sweat=state.y;
    state.x=damp(flush,effort,effort>flush?.37:.099,step);
    const warm=smoothstep(effort,.154,.93);
    state.y=damp(sweat,warm,warm>sweat?.114:.031,step);
    // On first appearance in sustained rain the subject is already wet.
    state.z=first?Number(rain):damp(state.z,Number(rain),rain?.473:.047,step);
    first=false;
    // Keep the volume phase continuous when exercise raises respiration.
    breath+=Math.min(.36,step)*pace*(1+state.x*1.43);
    state.w=(.49+.475*Math.sin(breath)-.036*Math.cos(2*breath))*(.39+.61*state.x);
  }
  return {state,update};
}

export function physicalLoad(activity:Activity,speed:number,body?:Partial<WalkerPose>){
  if(activity==="sleep"||activity==="drive"||body?.lying)return 0;
  const physical=activity==="haul"?.748:activity==="crate"?.607:activity==="tend"?.37:
    activity==="craft"?.251:activity==="carry"?.233:0;
  // A car or the boat's speed is not the speed of the person inside it.
  const pace=body?.vehicleId||body?.deck||body?.sitting?0:smoothstep(speed,.51,3.938);
  return Math.max(physical,pace*(.68+.32*(body?.effort??0)));
}

// A deck and the roadster are open to the sky. A train, the fishing
// boat's wheelhouse and the furnished rooms have roofs.
export function inRain(storm:boolean,position:Vector3,body?:Partial<WalkerPose>){
  if(!storm||body?.indoors||body?.inHall||body?.apartment||body?.liftFloor!=null)return false;
  const room=getActiveInterior(position.x,position.z);
  return !room||position.y>=room.h;
}

// Distances from the skin to joints use the fitted skeleton's metre scale.
// The local axes are shared by the seam patterns and the exposed skin.
export function skinLandmarks(mesh:SkinnedMesh){
  const {bones,boneInverses}=mesh.skeleton;
  const index=(name:string)=>bones.findIndex(b=>b.name===name);
  const hips=boneInverses[index("Hips")];
  const locate=(name:string)=>new Vector3().setFromMatrixPosition(boneInverses[index(name)].clone().invert())
    .applyMatrix4(hips);
  return {
    uElbow:{value:locate("LeftForeArm")},
    uWrist:{value:locate("LeftHand")},
    uKnee:{value:locate("LeftLeg")},
    uThroat:{value:locate("Neck")}
  };
}
