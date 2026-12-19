import {memo,useMemo,useRef,useState} from "react";
import {useFrame} from "@react-three/fiber";
import * as THREE from "three";
import {worldMoment} from "@eden/shared";
import {residentSeed,wardrobe} from "../residents";
import {useEdenStore} from "../store";
import {Resident} from "./Resident";
import {conversation,type Seatmate} from "./eyeContact";
import {makePose} from "./pedestrians";
import {roofGuest,roofDoor,roofPeriod,terrace,terraceY} from "./terraceRoute";
import {useAtmosphere} from "./Atmosphere";
import {beforeCut} from "./ShotPreparation";
import {Surface} from "./Surface";

const {doorX,shutterZ,doorWidth}=terrace;
const styles=[
  ["orchid","artist","willow","iris"],
  ["architect","harbor","fern","broker"],
] as const;
const shades=["#347378","#914d44","#3c6278","#ae775c","#685675","#d1a06f"];

function Visitor({right,partner}:{right:boolean;partner:Seatmate}){
  const group=useRef<THREE.Group>(null);
  const body=useMemo(()=>({current:makePose({x:0,z:0},0)}),[]);
  const speed=useRef(0);
  const attention=useRef<number|undefined>(undefined);
  const prepare=useMemo(()=>({current:false,holdPlates:false}),[]);
  const [look]=useState(()=>{
    const {day}=worldMoment(useEdenStore.getState().snapshot?.timestamp??0);
    const seed=residentSeed("tide/"+day+"/"+(right?1:0));
    return wardrobe(seed,styles[+right][(seed>>>7)%4],shades[(seed>>>9)%shades.length],"#be875d");
  });
  useFrame(({clock,size},delta)=>{
    const node=group.current;
    if(!node)return;
    const actor=roofGuest(clock.elapsedTime,right);
    node.visible=actor.visible;
    const p=body.current;
    p.dormant=!actor.visible;
    const s=useEdenStore.getState();
    const tour=s.cameraMode==="tour"&&s.scenicView==="city";
    prepare.holdPlates=tour&&size.width>960;
    // Stream the weave and skin before arrival. Keep both rigs resident
    // through the skyline flyover, without simulating offstage bodies.
    const t=clock.elapsedTime%roofPeriod;
    prepare.current=tour&&((t>=5&&t<35)||(t>=60&&t<72.5));
    if(!actor.visible)return;
    p.turnRate=THREE.MathUtils.clamp(Math.atan2(Math.sin(actor.yaw-p.yaw),Math.cos(actor.yaw-p.yaw))/Math.max(.01,delta),-3,3);
    p.x=actor.x;p.z=actor.z;p.yaw=actor.yaw;
    p.seatHeight=terrace.seat;p.sitting=actor.sit;
    p.speed=speed.current=actor.speed;
    p.speaking=actor.speaking;p.nod=actor.nod;p.lean=actor.lean;
    p.looking=actor.looking;p.interest=actor.interest;
    p.mood=79+12*actor.interest;
    p.activity=actor.interest>.1?"talk":"idle";
    attention.current=actor.interest>.1?0:undefined;
    node.position.set(actor.x,0,actor.z);
    node.rotation.y=actor.yaw;
  },-1.36);
  return <group ref={group} visible={false}>
    <Resident appearance={look} walker={body} speed={speed} seatmate={partner} prepare={prepare}
      attention={attention} activity="idle" duty="everyday"/>
  </group>;
}

export const Rooftop=memo(function Rooftop(){
  const doors=useRef<THREE.Group>(null);
  const [close,setClose]=useState(false);
  const pair=useMemo(conversation,[]);
  const {storm}=useAtmosphere();
  useFrame(({clock,camera})=>{
    if(!doors.current)return;
    const {x,y,z}=camera.position;
    const s=useEdenStore.getState();
    const tour=s.cameraMode==="tour"&&s.scenicView==="city";
    const next=!storm&&(tour||(x-terrace.x)**2+(y-terraceY)**2+(z-terrace.z)**2<(close?63:48)**2);
    if(next!==close)setClose(next);
    const aperture=storm?0:roofDoor(clock.elapsedTime);
    doors.current.children.forEach((leaf,i)=>{
      leaf.position.x=doorX+(i===0?-1:1)*doorWidth*(.25+.5*aperture);
    });
  });
  return <group position={[terrace.x,terraceY,terrace.z]} name="潮汐露台">
    <group ref={doors}>
      {[-1,1].map(side=><mesh key={side} position={[doorX+side*.3,1.019,shutterZ]} receiveShadow castShadow>
        <boxGeometry args={[doorWidth*.5-.008,2.039,.041]}/>
        <Surface kind="steel" color="#838880" vertexColors={false} metalness={.62} roughness={.381}/>
      </mesh>)}
    </group>
    {close&&<group userData={beforeCut}>
      <Visitor right={false} partner={pair[0]}/>
      <Visitor right partner={pair[1]}/>
    </group>}
  </group>;
});
