import {Surface} from "./Surface";
import {ContainerLift} from "./ContainerLift";
import {Pier} from "./Quayside";
import {FishingBoat} from "./FishingBoat";
import { memo, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { MeshBuilder, ground, randomStream, type XYZ } from "./geometry";
import { useAtmosphere } from "./Atmosphere";
import { useCityTextures } from "./cityTextures";
import { useEdenStore } from "../store";
import {applyHull,buoyancy,courses,hull,navigate} from "./seamanship";
import {BoatWake} from "./BoatWake";

const iron="#444c51",wall="#e5e3d6",signal="#ff5032", windowTint="#203947";
const colors=["#a23920","#aa5426","#375e79","#903428","#adb5b3","#286861","#264361","#bc832a"];

export function container(mesh:MeshBuilder,x:number,y:number,z:number,idx:number,detailed:boolean) {
  const color=colors[idx%colors.length];
  mesh.box([x,y+.92,z],[1.95,1.83,4.75],color);
  if(!detailed)return;
  const shade=new THREE.Color(color).multiplyScalar(.66);
  for(const side of [-1,1]) {
    const end=z+side*2.395;
    for(let i=0; i<13; i++)mesh.box([x+.984*side,y+.92,z-2.14+i*.357],[.043,1.65,.123],shade);
    for(const s of [-1,1]) {
      mesh.box([x+s*.53,y+.91,end],[.044,1.64,.04],"#a8a5a0");
      mesh.box([x,y+.91+s*.847,end],[1.92,.09,.05],shade);
    }
    mesh.box([x,y+.91,end],[.036,1.72,.031],iron);
    mesh.box([x+.6,y+1.43,end+.023*side],[.27,.16,.03],wall);
  }
}

function cranes(active:boolean) {
  const metal=new MeshBuilder(),glow=new MeshBuilder();
  const red="#c94c21",light="#ffc983";
  for (const s of [-1,1]) {
    for(const x of [-2.44,2.44]) {
      metal.box([x,.34,s*2.32],[1.19,.68,2.72],iron)
        .beam([x,.68,s*2.32],[x*.75,10.6,s*1.18],.31,red,true)
        .beam([x*.94,3,s*2],[0,10.4,s*1.25],.13,red,true)
        .beam([x,.64,s*2.32],[x,3.6,0],.105,red,true);
    }
    metal.box([0,3.26,s*2],[5.3,.36,.25],red)
      .box([-3.2,10.63,s*1.13],[20.9,.46,.38],red)
      .box([-3.2,11.86,s*1.13],[20.9,.15,.18],wall)
      .beam([-1.86,10.74,s*1.13],[-1.86,17.82,s*.72],.22,red,true)
      .beam([2.1,10.75,s*1.13],[-1.86,17.82,s*.72],.18,red,true);
    for (const x of [-13.34,-8.64,6.77])
      metal.beam([x,11.86,s*1.13],[-1.86,17.82,s*.72],.049,iron);
    for(let i=0;i<16;i++){
      const x=-13.5+i*1.28, z=1.13*s;
      metal.beam([x,10.72,z],[x+.64,11.86,z],.05,wall,true)
        .beam([x+.64,11.86,z],[x+1.28,10.72,z],.05,wall,true)
        .box([x,10.54,0],[.1,.17,2.24],red);
    }
    if(!active)for(const t of [-1,1])metal.beam([-8.4+s*.75,10.46,t*.77],[-8.4+s*.57,6.73,t*1.45],.032,iron);
    glow.box([-13.6,11.98,1.13*s],[.19,.26,.16],signal);
    glow.box([.6,10.42,1.35*s],[.59,.14,.13],light);
  }
  metal.box([-1.86,17.66,0],[.52,.48,1.8],red)
    .box([4.85,11.64,0],[3.12,1.77,2.53],wall)
    .box([4.85,12.18,0],[3.22,.38,2.58],windowTint)
    .box([-5.2,9.54,1.22],[1.54,1.83,1.18],wall)
    .box([-5.2,9.75,1.22],[1.6,.94,1.23],windowTint);
  if(!active)metal
    .box([-8.4,10.21,0],[2.3,.47,1.95],iron)
    .box([-8.4,6.6,0],[1.44,.31,3.67],"#d48c22");
  glow.box([-1.86,18,0],[.23,.27,.23],signal);
  return {metal:metal.build(),glow:glow.build()};
}

export const Gantry=memo(function Gantry({active=false}:{active?:boolean}){
  const {metal,glow}=useMemo(()=>cranes(active),[active]);
  const {lights}=useAtmosphere();
  return (
    <>
      {active&&<ContainerLift/>}
      <mesh geometry={metal} castShadow receiveShadow><Surface kind="enamel" roughness={.5} metalness={.28}/></mesh>
      <mesh geometry={glow}><meshBasicMaterial vertexColors color={new THREE.Color().setScalar(.7+3*lights)}/></mesh>
    </>
  );
});

function freighter(detail:boolean){
  const ship=new MeshBuilder(), glow=new MeshBuilder();
  const profile:[number,number][]=[
    [-11,1.92],[-10.44,2.73],[-8.44,3.23],[5.93,3.23],[7.32,2.98],[8.85,2.32],[10.35,1.06],[11.24,.16]
  ];
  const chine:XYZ=[.98,.948,0], deck:XYZ=[1,1,0];
  ship.hull(profile,-1.2,.69,[.88,.9,0],chine,"#943321")
    .hull(profile,.69,2.65,chine,deck,"#1c303f","#54585b")
    .hull(profile,2.64,2.84,deck,deck,"#905942");
  for (let i=0;i<3;i++){
    ship.box([0,3.25+i*1.27,-7.25],[4.72-i*.16,1.21,3.43],wall)
      .box([0,3.88+i*1.27,-7.23],[5.05,.13,3.82],"#cecebe");
    for (const s of [-1,1])for(let j=0;j<4;j++){
      const p:XYZ=[s*(2.36-i*.08),3.42+i*1.27,-8.32+j*.75];
      (j===i?glow:ship).box(p,[.043,.38,.35],j===i?"#fed296":windowTint);
    }
  }
  ship.box([0,6.88,-6.97],[5.86,.92,3.25],wall)
    .box([0,7.01,-6.97],[5.9,.48,3.31],windowTint)
    .box([0,7.49,-6.97],[6.12,.22,3.56],wall)
    .beam([0,6.66,-6.9],[0,9.98,-6.9],.069,wall)
    .box([0,8.62,-6.9],[2.14,.11,.18],iron)
    .box([0,4.93,-9.66],[1.6,4.44,1.04],"#b8471e")
    .box([0,7.21,-9.66],[1.69,.55,1.12],iron);
  for(const s of [-1,1]) {
    glow.box([s*2.89,7.68,-6.46],[.21,.17,.21],s===1?"#4cd9a7":"#ff4633");
    for(let i=0;i<7;i++)ship.box([-2.71+i*.9,7.01,-6.97+1.66*s],[.087,.53,.071],wall);
  }
  for (let col=0;col<3;col++)for(let row=0;row<2;row++)for(let layer=0;layer<2;layer++)
    container(ship,(col-1)*2.05,2.69+1.88*layer,-2+row*5.02,layer*5+row+col*2,detail);
  for (const side of [-1,1]){
    for(let i=1;i<profile.length;i++){
      const [z,x]=profile[i],[lastZ,lastX]=profile[i-1];
      ship.beam([x*side,2.76,z],[x*side,3.27,z],.035,wall)
        .beam([x*side,3.27,z],[lastX*side,3.27,lastZ],.037,wall);
    }
  }
  ship.beam([0,2.65,9.54],[0,6.33,9.54],.085,wall);
  glow.box([0,6.45,9.54],[.22,.22,.22],"#fff3b8");
  return {ship:ship.build(),glow:glow.build()};
}

function Vessel({offset}:{offset?:number}){
  const moving=offset!==undefined;
  const {ship,glow}=useMemo(()=>freighter(!moving),[moving]);
  const {lights}=useAtmosphere();
  const ref=useRef<THREE.Group>(null);
  const vessel=useMemo(()=>hull(-50.6,45.18,-Math.PI/2),[]);
  const distance=useRef(courses.freight.getLength()*(offset??0));
  useFrame(({clock},delta)=>{
    const obj=ref.current;if(!obj)return;
    const state=useEdenStore.getState();
    const weather=state.snapshot?.cityState.activeWeather??"clear";
    if(moving){
      const speed=state.simSpeed>0?(weather==="typhoon"?2.24:4.69):0;
      distance.current+=Math.min(.08,delta)*speed;
      navigate(vessel,"freight",distance.current,speed,clock.elapsedTime,weather);
    }else buoyancy(vessel,clock.elapsedTime,weather,9.34,2.952,.439);
    applyHull(obj,vessel);
  },-2);
  return (<><group ref={ref} position={[-50.6,-.7,45.18]}>
    <mesh geometry={ship} castShadow receiveShadow><Surface kind="steel" roughness={.61} metalness={.23}/></mesh>
    <mesh geometry={glow}><meshBasicMaterial vertexColors color={new THREE.Color().setScalar(.64+3*lights)}/></mesh>
  </group>{moving&&<BoatWake boat={vessel} width={6.4} bow={11}/>}</>);
}

function wharf(){
  const mesh=new MeshBuilder(), rng=randomStream(732);
  for(const x of [-58.5,-56.24,-53.98,-49.35,-47.09,-44.83]){
    for(const z of [25.75,31.1]){
      const layers=1+Math.floor(rng()*3);
      for(let h=0;h<layers;h++)container(mesh,x,.31+1.87*h,z,Math.floor(rng()*8),true);
    }
  }
  for(const z of [34.84,39.34])mesh.box([-50,.34,z],[23,.091,.14],iron);
  for(let i=0;i<24;i++){
    if(i>21)continue;
    mesh.box([-61.5+i,.165,40.95],[.98,.36,.19],i%2?"#d79d2c":iron);
    if(i%4===0)mesh.box([-61.5+i,-.47,41.11],[.55,1.59,.33],"#202025");
  }
  return {cargo:mesh.build(),top:ground(24,26,5.2)};
}

export const Port=memo(function Port(){
  const {cargo,top}=useMemo(wharf,[]);
  const {sidewalk,sidewalkNormal}=useCityTextures();
  return (
    <>
      <mesh position={[-50,-.963,28]} receiveShadow castShadow>
        <boxGeometry args={[24,1.8,26]}/>
        <Surface kind="cement" vertexColors={false} color="#676970" roughness={.72}/>
      </mesh>
      <mesh position={[-50,-.053,28]} geometry={top} receiveShadow>
        <meshStandardMaterial map={sidewalk} normalMap={sidewalkNormal} roughness={.8}/>
      </mesh>
      <mesh position={[0,-.353,0]} geometry={cargo} receiveShadow castShadow><Surface kind="enamel" roughness={.59} metalness={.24}/></mesh>
      {[-56.7,-44.9].map(x=><group key={x} position={[x,.007,37.08]} rotation={[0,Math.PI/2,0]}><Gantry active={x===-56.7}/></group>)}
      <Pier/>
      <FishingBoat/>
      <Vessel/>
      <Vessel offset={.023}/>
      <Vessel offset={.48}/>
    </>
  );
});
