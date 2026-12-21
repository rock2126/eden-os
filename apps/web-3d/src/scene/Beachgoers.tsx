import {useEffect,useMemo,useRef} from "react";
import {useFrame} from "@react-three/fiber";
import * as THREE from "three";
import {residentSeed,wardrobe} from "@eden/shared";
import {coastWardrobe,type Visitor} from "./coastMotion";
import {livePedestrians} from "./pedestrians";
import {beachLife} from "./shoreStroll";
export {shoreTrail} from "./shoreStroll";
import {makeTracks,SandTracks,type Tracks} from "./SandTracks";
import {Resident} from "./Resident";
import {useAtmosphere} from "./Atmosphere";
import {useEdenStore} from "../store";

function Guest({visitor,tracks}:{visitor:Visitor;tracks:Tracks}){
  const params=coastWardrobe[visitor],id="visitor/"+visitor;
  const group=useRef<THREE.Group>(null);
  const support=useRef<THREE.Mesh>(null);
  const speed=useRef(0),attention=useRef<number>();
  const look=useMemo(()=>{
    const {suit,trim,hair,skin}=params;
    return {...wardrobe(residentSeed(id),skin,suit,trim),hair,pattern:0,complexion:.42};
  },[params,id]);
  const state=useMemo(()=>{
    const day=beachLife(visitor);
    day.current.onPlant=tracks.plant;
    return day;
  },[visitor,tracks]);
  useEffect(()=>{
    livePedestrians.set(id,state.current);
    return ()=>{livePedestrians.delete(id);};
  },[id,state]);

  useFrame((_,delta)=>{
    const node=group.current;
    if(!node)return;
    const ui=useEdenStore.getState();
    if(ui.simSpeed&&ui.gamePhase==="playing")attention.current=state.tick(delta);
    const b=state.current;
    if(support.current){
      const extension=THREE.MathUtils.smoothstep(b.lounge??0,.28,.94);
      support.current.visible=extension>.002;
      support.current.scale.z=extension;
      support.current.position.set(0,(b.seatHeight??0)-.048,.479+extension*.233);
    }
    speed.current=b.speed;
    node.position.set(b.x,b.y+.001,b.z);
    node.rotation.y=b.yaw;
  },-1);
  return <group ref={group} name={id} onClick={e=>{
    const ui=useEdenStore.getState();
    if(ui.cameraMode==="first_person")return;
    e.stopPropagation();
    if(ui.cameraMode!=="tour"||ui.scenicView!=="shore")ui.takeTour("shore");
    useEdenStore.setState(s=>({directed:false,beachCamera:ui.beachCamera===visitor?undefined:visitor,
      cameraFlyNonce:s.cameraFlyNonce+1}));
  }}>
    {(visitor==="lagoon"||visitor==="coral")&&<mesh ref={support} visible={false} castShadow receiveShadow>
      <boxGeometry args={[.654,.066,.466]}/><meshStandardMaterial color={params.trim} roughness={.91}/>
    </mesh>}
    <Resident visitor={visitor} appearance={look} speed={speed}
      activity={visitor==="lagoon"?"read":visitor==="coral"?"meal":"idle"} walker={state} attention={attention}/>
  </group>;
}
export function Beachgoers(){
  const {night,storm}=useAtmosphere();
  const tracks=useMemo(makeTracks,[night,storm]);
  if(night||storm)return null;
  return <><SandTracks tracks={tracks}/>{(Object.keys(coastWardrobe) as Visitor[]).map(v=><Guest key={v} visitor={v} tracks={tracks}/>)}</>;
}
