import {trainCushion} from "./seating";
import {trainBoards} from "./trainBoards";
import {useEdenStore} from "../store";
import {memo,useEffect,useMemo,useRef,useState} from "react";
import * as THREE from "three";
import {useFrame} from "@react-three/fiber";
import {residentModels,wardrobe,residentSeed} from "../residents";
import {liftZ,metroZ,railStations} from "./westBay";
import {landingDoors,stationKit,stationSigns,viaduct} from "./viaduct";
import {leadingLights,rollingStock,slidingDoors,doorInset} from "./rollingStock";
import {commuter,serviceAt,platform,opening,carriage,lobbyDoors,type Lane,type Train} from "./metro";
import {useAtmosphere} from "./Atmosphere";
import {Resident} from "./Resident";
import {makePose} from "./pedestrians";
import {Surface} from "./Surface";

const directions=[1,-1] as const;
const landings=directions.flatMap((lane,j)=>railStations.map((x,i)=>{
  const rotation=lane>0?0:Math.PI;
  const matrix=new THREE.Matrix4().makeRotationY(rotation).setPosition(x,platform,metroZ);
  return {matrix,x,i,j,lane};
}));
const seats=[
  {x:-carriage-.636,z:.952,yaw:Math.PI},{x:carriage,z:-.952,yaw:0},
  {x:carriage+1.272,z:.952,yaw:Math.PI},{x:-carriage+.636,z:-.952,yaw:0},
];

function Passenger({service,id}:{service:Train;id:number}){
  const group=useRef<THREE.Group>(null);
  const look=useMemo(()=>{
    const seed=residentSeed("metro/"+service.lane+"/"+id);
    return wardrobe(seed,residentModels[seed%residentModels.length],["#548085","#765d52","#344253","#d7d1c3","#b8674f"][seed%5],"#cca464");
  },[service,id]);
  const body=useMemo(()=>({current:makePose({x:0,z:0},0)}),[]);
  const speed=useRef(0);
  const seated=id>=6;
  const read=seated&&id%2===1;
  useFrame(({clock,camera})=>{
    const actor=group.current;
    if(!actor)return;
    const b=body.current;
    const ride=seated?undefined:commuter(service,id);
    if(!seated&&!ride){
      actor.visible=false;
      b.dormant=true;
      return;
    }
    if(ride){
      Object.assign(b,ride);
      speed.current=ride.speed;
      b.looking=.092*Math.sin(clock.elapsedTime*1.46+id);
    }else{
      const seat=seats[id-6];
      b.x=service.x+seat.x;
      b.y=platform;
      b.z=service.z+seat.z;
      b.yaw=seat.yaw;
      b.sitting=1;b.seatHeight=trainCushion;
      b.looking=read?0:.26*Math.sin(clock.elapsedTime*.461+id);
    }
    actor.position.set(b.x,b.y+.003,b.z);
    actor.rotation.y=b.yaw;
    actor.visible=actor.position.distanceToSquared(camera.position)<96**2;
    b.dormant=!actor.visible;
    b.indoors=true; // carriage, platform canopy and lift
  },-1.38);
  return <group ref={group} visible={false}>
    <Resident walker={body} appearance={look} speed={speed} activity={read?"read":"idle"}/>
  </group>;
}

function Transit({lane,stock}:{lane:Lane;stock:ReturnType<typeof trainKit>}){
  const {lights}=useAtmosphere();
  const group=useRef<THREE.Group>(null);
  const sign=useRef<THREE.Mesh>(null);
  const signals=useRef<THREE.Group>(null);
  const doors=useRef<THREE.Group>(null);
  const service=useMemo(()=>serviceAt(0,lane),[lane]);
  const [occupied,setOccupied]=useState(false);
  useFrame(({clock,camera})=>{
    if(!group.current||!signals.current||!doors.current)return;
    Object.assign(service,serviceAt(clock.elapsedTime,lane));
    const {x,z,dir}=service;
    if(sign.current)sign.current.geometry=stock.boards.fronts[dir>0?0:1];
    group.current.position.set(x,platform,z);
    const distance=group.current.position.distanceToSquared(camera.position);
    group.current.visible=distance<241**2;
    const scene=useEdenStore.getState();
    const passengers=scene.cameraMode==="tour"&&scene.scenicView==="metro"||distance<(occupied?131:109)**2;
    if(passengers!==occupied)setOccupied(passengers);
    if(!group.current.visible)return;
    for(let i=0;i<4;i++){
      const moving=i<2;
      const sign=directions[i%2];
      doors.current.children[i].position.set(moving?sign*service.doors*(opening*.5+.027):0,0,(moving?lane:-lane)*doorInset);
    }
    for(const [i,item] of signals.current.children.entries()){
      const lamp=(item as THREE.Mesh<THREE.BufferGeometry,THREE.MeshBasicMaterial>).material;
      const front=dir===directions[i];
      lamp.color.set(front?"#fff9e2":"#ff3022").multiplyScalar(front?3.4:1.7);
    }
  },-1.47);

  return <>
    <group ref={group} name="西湾线">
      <mesh geometry={stock.shell} castShadow receiveShadow><Surface kind="steel" contrast={.116} relief={.142} roughness={.311} metalness={.296} bevel={.005}/></mesh>
      <mesh geometry={stock.pad} castShadow receiveShadow>
        <Surface kind="leather" contrast={.367} span={.696} relief={.462} roughness={.592} bevel={.001}/>
      </mesh>
      <mesh ref={sign} geometry={stock.boards.fronts[0]}>
        <meshBasicMaterial map={stock.boards.tex} color={new THREE.Color().setScalar(2.057)}/>
      </mesh>
      <mesh geometry={stock.boards.route}><meshBasicMaterial map={stock.boards.tex}/></mesh>
      <mesh geometry={stock.glass} material={stock.windows}/>
      <mesh geometry={stock.light}><meshBasicMaterial vertexColors color={new THREE.Color().setScalar(1.248+lights*1.68)}/></mesh>
      <group ref={signals}>{directions.map(s=>
        <mesh key={s} geometry={stock.running} rotation={[0,s===1?0:Math.PI,0]}>
          <meshBasicMaterial vertexColors/>
        </mesh>
      )}</group>
      <group ref={doors}>{[...stock.doors,...stock.doors].map((pair,i)=>
        <group key={i}>
          <mesh geometry={pair.shell} castShadow receiveShadow>
            <meshStandardMaterial vertexColors roughness={.337} metalness={.37}/>
          </mesh>
          <mesh geometry={pair.glass} material={stock.windows}/>
        </group>
      )}</group>
    </group>
    {occupied&&Array.from({length:6+seats.length},(_,id)=><Passenger service={service} key={id} id={id}/>)}
  </>;
}

function trainKit(){
  const windows=new THREE.MeshStandardMaterial({transparent:true,opacity:.284,vertexColors:true,depthWrite:false,
    metalness:.21,roughness:.254,envMapIntensity:1.39});
  return {...rollingStock(),boards:trainBoards(),running:leadingLights(),doors:directions.map(slidingDoors),windows};
}

export const WestMetro=memo(function WestMetro(){
  const {lights}=useAtmosphere();
  const road=useMemo(viaduct,[]);
  const stop=useMemo(stationKit,[]);
  const name=useMemo(stationSigns,[]);
  const stock=useMemo(trainKit,[]);
  const lobby=useMemo(landingDoors,[]);
  const group=useRef<THREE.Group>(null);
  const platforms=useRef<THREE.Group>(null);
  const gates=useRef<THREE.InstancedMesh>(null);
  const tmp=useMemo(()=>new THREE.Matrix4(),[]);
  const n=landings.length;
  useEffect(()=>{
    for(const item of platforms.current!.children as THREE.InstancedMesh[]){
      for(const [j,station] of landings.entries())item.setMatrixAt(j,station.matrix);
      item.instanceMatrix.needsUpdate=true;
      item.computeBoundingSphere();
    }
    return ()=>{stock.windows.dispose();name.tex.dispose();
      stock.boards.tex.dispose();
      for(const face of stock.boards.fronts)face.dispose();};
  },[name,stock]);
  useFrame(({camera,clock})=>{
    if(!group.current||!gates.current)return;
    group.current.visible=camera.position.x< -92&&Math.abs(camera.position.z-metroZ)<242;
    if(!group.current.visible)return;
    const t=clock.elapsedTime;
    const lines=[serviceAt(t,1),serviceAt(t,-1)];
    let k=0;
    for(const {x,i,j,lane} of landings){
      const amount=lobbyDoors(lines[j],i);
      for(const s of directions){
        gates.current.setMatrixAt(k++,tmp.makeTranslation(x+s*(.4+.798*amount),platform,metroZ+lane*(liftZ-.976)));
      }
    }
    gates.current.instanceMatrix.needsUpdate=true;
  },-1.49);
  const power=new THREE.Color().setScalar(.585+2.56*lights);
  return <group ref={group} name="西湾高架">
    <mesh castShadow receiveShadow geometry={road.deck}><Surface kind="cement" roughness={.85}/></mesh>
    <mesh castShadow receiveShadow geometry={road.rail}><Surface kind="steel" metalness={.32}/></mesh>
    <mesh geometry={road.glow}><meshBasicMaterial vertexColors color={power}/></mesh>
    <group ref={platforms}>
      <instancedMesh args={[stop.floor,undefined,n]} castShadow receiveShadow><Surface kind="cement" /></instancedMesh>
      <instancedMesh args={[stop.shell,undefined,n]} castShadow receiveShadow><Surface kind="steel" metalness={.244}/></instancedMesh>
      <instancedMesh args={[stop.panes,stock.windows,n]}/>
      <instancedMesh args={[stop.lights,undefined,n]}><meshBasicMaterial vertexColors color={power}/></instancedMesh>
    </group>
    <mesh geometry={name.geo}><meshBasicMaterial map={name.tex} color={new THREE.Color().setScalar(1.004+.328*lights)}/></mesh>
    <instancedMesh ref={gates} args={[lobby,undefined,2*n]} frustumCulled={false} receiveShadow>
      <meshStandardMaterial vertexColors roughness={.312} metalness={.436}/>
    </instancedMesh>
    {directions.map(lane=><Transit key={lane} lane={lane} stock={stock}/>)}
  </group>;
});
