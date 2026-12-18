import {useEffect,useMemo,useRef} from "react";
import {useFrame} from "@react-three/fiber";
import {CuboidCollider,RigidBody,type RapierRigidBody} from "@react-three/rapier";
import * as THREE from "three";
import {useEdenStore} from "../store";
import {vehicles,type VehicleSpec} from "./routes";
import {Vehicle} from "./Vehicles";
import {LIVE_VEHICLES} from "./worldPhysics";
import {drive,motor,roadster,updateTour} from "./driving";
import {Roadster} from "./Roadster";

function Motorist({id,spec}:{id:string;spec?:VehicleSpec}){
  const node=useRef<THREE.Group>(null);
  const rigid=useRef<RapierRigidBody>(null);
  const car=useMemo(()=>spec?motor(id,spec):roadster.car,[id,spec]);
  useEffect(()=>{
    LIVE_VEHICLES.set(id,car.pose);
    return ()=>{
      if(LIVE_VEHICLES.get(id)===car.pose)LIVE_VEHICLES.delete(id);
      if(!spec)roadster.release();
    };
  },[id,car,spec]);
  useFrame(({clock},delta)=>{
    const root=node.current;
    if(!root)return;
    const state=useEdenStore.getState();
    const wet=state.snapshot?.cityState.activeWeather==="typhoon";
    const dt=THREE.MathUtils.clamp(delta,.0001,.066);
    const player=state.cameraMode==="first_person"?state.playerPose:undefined;
    if(spec)drive(car,dt,clock.elapsedTime,wet,player);
    else updateTour(roadster,dt,clock.elapsedTime,wet,player);
    const {x,z,yaw}=car.pose;
    root.position.set(x,Math.hypot(x,z)<10.2?.062:.043,z);
    root.rotation.y=yaw??0;
    rigid.current?.setNextKinematicTranslation({x,y:.66,z});
    rigid.current?.setNextKinematicRotation(root.quaternion);
  },-2);
  return <>
    <RigidBody ref={rigid} type="kinematicPosition" colliders={false} position={[0,-10,0]}>
      <CuboidCollider args={[.88,.56,car.length*.49]}/>
    </RigidBody>
    <group ref={node}>
      {spec?<Vehicle type={spec.type} color={spec.paint} motion={car.motion}/>:<Roadster/>}
    </group>
  </>;
}

export function TrafficSystem(){
  return <group name="City traffic">
    {vehicles.map((spec,index)=><Motorist key={index} id={"car-"+index} spec={spec}/>)}
    <Motorist id={roadster.car.id}/>
  </group>;
}

