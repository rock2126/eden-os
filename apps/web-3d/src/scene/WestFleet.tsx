import {memo,useMemo} from "react";
import {useFrame} from "@react-three/fiber";
import {useEdenStore} from "../store";
import {useAtmosphere} from "./Atmosphere";
import {FleetDisplay} from "./FleetDisplay";
import {fleet,progressFleet} from "./westTraffic";

export const WestFleet=memo(function WestFleet(){
  const pool=useMemo(fleet,[]);
  const cars=useMemo(()=>pool.flat(),[pool]);
  const {storm}=useAtmosphere();
  useFrame(({camera,clock},delta)=>{
    if(camera.position.x>=-87)return;
    const s=useEdenStore.getState();
    progressFleet(pool,Math.min(.083,delta),clock.elapsedTime,storm,s.cameraMode==="first_person"?s.playerPose:undefined);
  },-2);
  return <FleetDisplay cars={cars} west/>;
});
