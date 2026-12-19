import {beforeCut} from "./ShotPreparation";
import {conversation,type Seatmate} from "./eyeContact";
import {canalAngle} from "./bayCamera";
import {wheelFit} from "./steering";
import {memo,useMemo,useRef,useState} from "react";
import {useFrame} from "@react-three/fiber";
import * as THREE from "three";
import {useEdenStore} from "../store";
import {residentSeed,wardrobe} from "../residents";
import {Resident} from "./Resident";
import {BoatWake} from "./BoatWake";
import {applyHull} from "./seamanship";
import {makePose} from "./pedestrians";
import {canalPosition,canalPeriod,makeLaunch,type Launch} from "./canalRoute";
import {waterTaxi,launchDimensions,launchSeats,launchWheel} from "./waterTaxi";
import {Surface} from "./Surface";
import {useAtmosphere} from "./Atmosphere";

const crew=[["harbor","willow","journal","orchid"],["courier","director","artist","maker"]] as const;
const shirts=["#e8e4d9","#4d7183","#aa6955","#d47068","#efddb5","#544039","#5d7b87","#b2886c"];

function Guest({line,id,boat,seatmate}:{seatmate?:Seatmate;line:number;id:number;boat:Launch}){
  const [x,z]=launchSeats[id];
  const look=useMemo(()=>wardrobe(residentSeed("west/boat/"+line+"/"+id),crew[line][id],
    shirts[line*4+id],"#dfb994"),[line,id]);
  const speed=useRef(0);
  const body=useMemo(()=>({current:Object.assign(makePose({x,z},0),{
    y:launchDimensions.deck,sitting:1,seatHeight:launchDimensions.seat,driving:id===0?1:0,
    footwell:id===0?launchDimensions.footwell:undefined,
  })}),[id,x,z]);
  const chat=id>1;
  const prepare=useMemo(()=>({current:false,holdPlates:false}),[]);
  useFrame(({clock,size})=>{
    const t=clock.elapsedTime;
    const pose=body.current;
    // On the scheduled cuts only, load the next close-up while the
    // passengers are still small in the outgoing shot.
    const s=useEdenStore.getState();
    const next=!line&&s.cameraMode==="tour"&&s.scenicView==="canal"&&s.canalCamera==="auto"?
      canalAngle(t+2.64-.287*id):"";
    // The four passengers are the subjects of three successive cuts.
    // Keep their detail on desktop through the intervening wide shots.
    prepare.holdPlates=!!next&&size.width>960;
    prepare.current=next==="pilot"||next==="stern"||next==="bow";
    pose.steering=id===0?boat.helm:0;
    const glance=THREE.MathUtils.smoothstep(Math.sin(t*.457+line),-.39,.67);
    pose.looking=(id===0?-.47*boat.helm:chat?-.995*Math.sign(x)*glance:.59*Math.sin(t*.41))+.057*Math.cos(t*1.81+id);
    if(chat){
      const answer=Math.sin(t*1.21+line)*Math.sign(x);
      pose.speaking=glance*THREE.MathUtils.smoothstep(answer,.087,.591);
      pose.interest=glance;
      pose.nod=glance*(1-pose.speaking)*Math.max(0,Math.sin(t*3.11+.517))**2;
      pose.lean=.142*glance+.033*pose.nod-.043;
      pose.activity=glance>.15?"talk":"idle";
    }
  },-1.32);
  return <group userData={line?undefined:beforeCut} position={[x,launchDimensions.deck,z]} rotation={[0,chat?-Math.sign(x)*.337:0,0]}>
    <Resident seatmate={seatmate} duty={id===0?"skipper":id===3?"leisure":id===2?"office":"everyday"} walker={body} appearance={look} speed={speed} prepare={prepare} activity={id===0?"drive":"idle"}/>
  </group>;
}

function WaterTaxi({line,data}:{line:number;data:ReturnType<typeof waterTaxi>}){
  const {lights}=useAtmosphere();
  const body=useRef<THREE.Group>(null);
  const rim=useRef<THREE.Mesh>(null);
  const boat=useMemo(makeLaunch,[]);
  const chat=useMemo(conversation,[]);
  const [occupied,setOccupied]=useState(false);
  useFrame(({clock,camera})=>{
    if(!body.current||!rim.current)return;
    const state=useEdenStore.getState();
    canalPosition(boat,clock.elapsedTime,state.snapshot?.cityState.activeWeather??"clear",line*canalPeriod/2);
    applyHull(body.current,boat);
    rim.current.rotation.z=boat.helm;
    const d=body.current.position.distanceToSquared(camera.position);
    const show=d<(occupied?126:98)**2;
    if(show!==occupied)setOccupied(show);
    body.current.visible=d<294**2;
  },-1.48);
  const accent=line?"#146274":"#242f48";
  return <>
    <group ref={body} name={"星湾水上的士 0"+(line+1)}>
      <mesh geometry={data.paint} castShadow receiveShadow>
        <meshStandardMaterial color={accent} metalness={.33} roughness={.239} side={THREE.DoubleSide}/>
      </mesh>
      <mesh geometry={data.wood} castShadow receiveShadow>
        <Surface kind="walnut" side={THREE.DoubleSide} contrast={.633} roughness={.329} relief={.239}/>
      </mesh>
      <mesh geometry={data.seat} castShadow receiveShadow><Surface kind="leather" roughness={.518}/></mesh>
      <mesh geometry={data.hardware} castShadow receiveShadow><meshStandardMaterial vertexColors roughness={.222} metalness={.741}/></mesh>
      <group position={launchWheel} rotation={[wheelFit.tilt,0,0]}>
        <mesh ref={rim} geometry={data.rim} castShadow receiveShadow><meshStandardMaterial vertexColors metalness={.26} roughness={.336}/></mesh>
      </group>
      <mesh geometry={data.glass}>
        <meshStandardMaterial vertexColors roughness={.159} transparent opacity={.221} depthWrite={false}
          metalness={.365} side={THREE.DoubleSide}/>
      </mesh>
      <mesh geometry={data.nav}><meshBasicMaterial vertexColors color={new THREE.Color().setScalar(.653+2.93*lights)}/></mesh>
      <mesh geometry={data.light}><meshBasicMaterial vertexColors color={new THREE.Color().setScalar(.18+1.37*lights)}/></mesh>
      {occupied&&crew[line].map((_,i)=><Guest key={i} line={line} boat={boat} id={i} seatmate={i>1?chat[i-2]:undefined}/>)}
    </group>
    <BoatWake boat={boat} width={launchDimensions.width} bow={launchDimensions.length/2}/>
  </>;
}

export const Canal=memo(function Canal(){
  const data=useMemo(waterTaxi,[]);
  return <>{[0,1].map(i=><WaterTaxi line={i} key={i} data={data}/>)}</>;
});
