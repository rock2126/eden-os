import {useEffect,useMemo,useRef} from "react";
import {useFrame} from "@react-three/fiber";
import * as THREE from "three";
import {useEdenStore} from "../store";
import {vehicles} from "./routes";
import {FleetDisplay} from "./FleetDisplay";
import {LIVE_VEHICLES} from "./worldPhysics";
import {drive,motor,motorHeight,roadster,updateTour,type Motor} from "./driving";
import {Roadster} from "./Roadster";

function Motorist({car}:{car:Motor}){
  const {id}=car;
  const touring=car===roadster.car;
  const node=useRef<THREE.Group>(null);
  useEffect(()=>{
    LIVE_VEHICLES.set(id,car.pose);
    return ()=>{
      if(LIVE_VEHICLES.get(id)===car.pose)LIVE_VEHICLES.delete(id);
      if(touring)roadster.release();
    };
  },[id,car,touring]);
  useFrame(({clock,camera},delta)=>{
    const state=useEdenStore.getState();
    const wet=state.snapshot?.cityState.activeWeather==="typhoon";
    const dt=THREE.MathUtils.clamp(delta,.0001,.066);
    const player=state.cameraMode==="first_person"?state.playerPose:undefined;
    if(!touring)drive(car,dt,clock.elapsedTime,wet,player);
    else updateTour(roadster,dt,clock.elapsedTime,wet,player);
    const {x,z,yaw}=car.pose;
    const root=node.current;
    if(root){
      root.visible=(camera.position.x-x)**2+(camera.position.z-z)**2<72**2;
      root.position.set(x,motorHeight(x,z),z);
      root.rotation.y=yaw??0;
    }
  },-2);
  return touring?<group ref={node}><Roadster/></group>:null;
}

export function TrafficSystem(){
  const cars=useMemo(()=>vehicles.map((spec,i)=>({...motor("car-"+i,spec),spec})),[]);
  return <group name="City traffic">
    {cars.map(car=><Motorist key={car.id} car={car}/>)}
    <Motorist car={roadster.car}/>
    <FleetDisplay cars={cars}/>
  </group>;
}
