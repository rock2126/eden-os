import {useEffect,useMemo,useRef} from "react";
import {useFrame} from "@react-three/fiber";
import {CuboidCollider,RigidBody,type RapierRigidBody} from "@react-three/rapier";
import * as THREE from "three";
import { useEdenStore } from "../store";
import { livePedestrians } from "./pedestrians";
import { lanes, vehicles,type VehicleSpec } from "./routes";
import { Vehicle } from "./Vehicles";
import { LIVE_VEHICLES } from "./worldPhysics";

const up=new THREE.Vector3(0,1,0);
const point=new THREE.Vector3(),ahead=new THREE.Vector3(),rear=new THREE.Vector3();

function Motorist({id,spec}:{id:string;spec:VehicleSpec}){
  const node=useRef<THREE.Group>(null);
  const rigid=useRef<RapierRigidBody>(null);
  const route=lanes[spec.lane];
  const drive=useMemo(()=>({speed:spec.speed*.67,acceleration:0,steer:0,distance:route.length*spec.offset}),[spec,route]);
  useEffect(()=>()=>{LIVE_VEHICLES.delete(id);},[id]);
  useFrame((_,delta)=>{
    const root=node.current;
    if(!root)return;
    const state=useEdenStore.getState();
    const dt=THREE.MathUtils.clamp(delta,.0001,.08);
    route.at(drive.distance,point);
    route.at(drive.distance+2.5,ahead);
    route.at(drive.distance-1.35,rear);
    const yaw=Math.atan2(ahead.x-rear.x,ahead.z-rear.z);
    const fx=Math.sin(yaw),fz=Math.cos(yaw);
    const corner=Math.atan2(ahead.x-point.x,ahead.z-point.z)-Math.atan2(point.x-rear.x,point.z-rear.z);
    const bend=Math.atan2(Math.sin(corner),Math.cos(corner))/1.925;
    const limit=spec.speed*(state.snapshot?.cityState.activeWeather==="typhoon"?.72:1);
    let goal=Math.min(limit,Math.sqrt(3.65/Math.max(.01,Math.abs(bend))));
    const nose=spec.length*.5;
    // Desired stopping distance includes the bumper and a reaction margin.
    const yieldFor=(x:number,z:number,margin:number)=>{
      const dx=x-point.x,dz=z-point.z;
      const forward=dx*fx+dz*fz;
      if(forward<.12||forward>14||Math.abs(dx*fz-dz*fx)>margin)return;
      goal=Math.min(goal,Math.sqrt(9.8*Math.max(0,forward-nose-1.12)));
    };
    if(state.cameraMode==="first_person")yieldFor(state.playerPose.x,state.playerPose.z,1.75);
    for(const p of livePedestrians.values()){
      yieldFor(p.x,p.z,1.36);
      if(p.speed>.15)yieldFor(p.x+Math.sin(p.yaw)*p.speed*.34,p.z+Math.cos(p.yaw)*p.speed*.34,1.26);
    }
    for(const [otherId,v] of LIVE_VEHICLES){
      if(otherId===id)continue;
      const dx=v.x-point.x,dz=v.z-point.z;
      const forward=dx*fx+dz*fz,lateral=Math.abs(dx*fz-dz*fx);
      if(forward<.2||forward>14||lateral>2.38)continue;
      const along=v.vx*fx+v.vz*fz;
      if(along<-.45)continue;
      if(along>v.speed*.68||v.speed<=.05||id>otherId){
        const gap=Math.max(0,forward-nose-3.27);
        goal=Math.min(goal,Math.sqrt(9.1*gap+Math.max(0,along)**2));
      }
    }
    const dv=THREE.MathUtils.clamp(goal-drive.speed,-dt*7.8,dt*2.3);
    drive.acceleration=dv/dt;
    drive.speed+=dv;
    drive.distance+=drive.speed*dt;
    drive.steer=THREE.MathUtils.damp(drive.steer,THREE.MathUtils.clamp(Math.atan(bend*2.66),-.55,.55),8,dt);
    route.at(drive.distance,point);
    root.position.copy(point);
    root.position.y=Math.hypot(point.x,point.z)<10.2?.062:.043;
    root.quaternion.setFromAxisAngle(up,yaw);
    LIVE_VEHICLES.set(id,{id,x:point.x,z:point.z,vx:fx*drive.speed,vz:fz*drive.speed,speed:drive.speed});
    rigid.current?.setNextKinematicTranslation({x:point.x,y:.66,z:point.z});
    rigid.current?.setNextKinematicRotation(root.quaternion);
  });
  return <>
    <RigidBody ref={rigid} type="kinematicPosition" colliders={false} position={[0,-10,0]}>
      <CuboidCollider args={[.9,.56,spec.length*.49]}/>
    </RigidBody>
    <group ref={node}>
      <Vehicle type={spec.type} color={spec.paint} motion={drive}/>
    </group>
  </>;
}

export function TrafficSystem(){
  return <group name="City traffic">
    {vehicles.map((spec,index)=><Motorist key={index} id={"car-"+index} spec={spec}/>)}
  </group>;
}
