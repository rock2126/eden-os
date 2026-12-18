import {Surface} from "./Surface";
import { memo, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { useEdenStore } from "../store";
import {applyHull,buoyancy,courses,hull as makeHull,navigate,type Course} from "./seamanship";
import {BoatWake} from "./BoatWake";
import { useAtmosphere } from "./Atmosphere";
import { MeshBuilder, ground, type XYZ } from "./geometry";
import {SunDeck} from "./SunDeck";

const ivory = "#f7f3e7", chrome = "#bdc8cf", navy = "#172a40", teak = "#b88054";
const hull: [number,number][] = [
  [-4.55,1.17],[-4.25,1.36],[-3,1.47],[-1.2,1.55],[.6,1.52],[1.75,1.41],
  [2.65,1.18],[3.32,.88],[3.91,.53],[4.6,.035]
];
const full: XYZ = [1,1,0];

function sail(mesh:MeshBuilder, height:number, length:number, base:number) {
  // Horizontal strips belly to leeward. The leech tapers toward the mast.
  function point(u:number, v:number):XYZ {
    return [(.56*Math.sin(u*Math.PI)+.13*u)*(1-v),base+height*v + .14*u*(1-v),.7+u*length*(1-v)];
  }
  for (let i=0;i<10;i++){
    for(let j=0;j<12;j++) {
      const a=i/10,b=a+.1,c=j/12,d=(j+1)/12;
      mesh.quad(point(a,c),point(b,c),point(b,d),point(a,d),j===2 ? "#17466a" : i===9 ? "#ddc8a5" : ivory);
    }
  }
  for (let j=1;j<11;j++)for(let i=0;i<10;i++)
    mesh.beam(point(i/10,j/12),point((i+1)/10,j/12),.009,"#ab9b84",true);
}

function buildYacht(sailing:boolean) {
  const boat=new MeshBuilder(), glazing=new MeshBuilder(), lamps=new MeshBuilder();
  boat.hull(hull,-.7,.05,[.75,.83,-.29],[.94,.93,-.2],navy)
    .hull(hull,.05,.18,[.94,.93,-.2],[.96,.96,-.13],sailing?"#c0a277":"#263e52")
    .hull(hull,.18,.91,[.96,.96,-.13],full,sailing?"#223d54":ivory,teak)
    .hull(hull,.9,1.01,full,[1.012,1.002,0],ivory);
  for(const side of [-1,1]) {
    for(let i=1;i<hull.length;i++) {
      const [z,x]=hull[i], [pz,px]=hull[i-1];
      boat.beam([x*side,.93,z],[x*side,1.51,z],.019,chrome)
        .beam([x*side,1.51,z],[px*side,1.51,pz],.024,chrome);
    }
    for(let z=-2;z<=1;z++)
      glazing.ellipsoid([side*(z===-2?1.51:1.53),.61,z],[.045,.105,.22],navy);
    boat.box([1.16*side,1.15,-3.22],[.38,.43,1.5],ivory);
    lamps.box([1.43*side,1.16,1.43],[.09,.13,.21],side===1?"#33ffa9":"#ff4128");
  }
  for (let i=0;i<3;i++) boat.box([0,.81-i*.17,-4.49-i*.18],[2.26,.13,.32],teak);
  const cabin:[number,number][]=[[-1.9,.92],[-1.78,1.1],[.88,1.07],[1.5,.77],[2.23,.16]];
  const rise=sailing?.27:.65;
  boat.hull(cabin,.91,1.17,full,full,ivory);
  glazing.hull(cabin,1.17,1.17+rise,full,[.88,.72,-.3],"#245067");
  boat.hull(cabin,1.17+rise,1.31+rise,[.93,.8,-.3],[.93,.8,-.3],ivory,ivory);
  if(sailing) {
    boat.beam([0,1,.7],[0,11.52,.7],.062,chrome).beam([0,2.45,.7],[0,2.55,-3.85],.052,chrome);
    for(const side of [-1,1]) {
      boat.beam([side*1.45,1,-1.21],[0,11.5,.7],.014,navy);
      boat.beam([0,1,.7+side*3.7],[0,11.5,.7],.015,chrome);
    }
    sail(boat,8.85,-4.41,2.54);
    sail(boat,8.13,3.04,1.8);
    lamps.box([0,11.62,.7],[.12,.13,.12],"#ffedb1");
  } else {
    for (const side of [-1,1]) {
      boat.beam([side*.94,1.25,-1.82],[side*.83,2,-1.33],.057,ivory,true)
        .beam([side*.86,1.89,-1.42],[side*.57,2.84,-.87],.067,chrome)
        .box([side*.5,2.11,-.55],[.46,.45,.46],ivory)
        .box([side*.5,2.39,-.76],[.47,.48,.14],ivory,[.18,0,0]);
    }
    boat.box([0,2.87,-.93],[1.84,.1,1.26],ivory)
      .beam([0,2.87,-.93],[0,3.83,-.93],.028,chrome)
      .beam([0,2.87,-.93],[0,3.2,-.93],.24,ivory)
      .box([0,3.44,-.93],[1.04,.092,.11],ivory);
    lamps.box([0,3.89,-.93],[.13,.12,.13],"#ffe5aa");
  }
  return {boat:boat.build(),glass:glazing.build(),lamps:lamps.build()};
}

function Yacht({x=0,z=0,heading=0,sailing=false,course,pace=1.51,offset=0}:{x?:number;z?:number;heading?:number;sailing?:boolean;course?:Course;pace?:number;offset?:number}) {
  const ref=useRef<THREE.Group>(null);
  const {lights} = useAtmosphere();
  const {boat,glass,lamps}=useMemo(()=>buildYacht(sailing),[sailing]);
  const h=useMemo(()=>makeHull(x,z,heading),[x,z,heading]);
  const distance=useRef(course?courses[course].getLength()*offset:0);
  useFrame(({clock},delta)=>{
    if(!ref.current)return;
    const s=useEdenStore.getState(),weather=s.snapshot?.cityState.activeWeather??"clear";
    if(course){
      const speed=s.simSpeed===0?0:pace*(weather==="typhoon"?.582:1);
      distance.current+=speed*Math.min(.08,delta);
      navigate(h,course,distance.current,speed,clock.elapsedTime,weather);
    }else buoyancy(h,clock.elapsedTime,weather,3.47,1.265,.97);
    applyHull(ref.current,h);
  },-2);
  return (
    <><group ref={ref} position={[x,-.7,z]}>
    <mesh geometry={boat} receiveShadow castShadow>
        <Surface kind="steel" side={THREE.DoubleSide} metalness={.13} roughness={.34} contrast={.119} relief={.13}/>
      </mesh>
      <mesh geometry={glass}>
        <meshStandardMaterial vertexColors metalness={.6} roughness={.12}/>
      </mesh>
      <mesh geometry={lamps}>
        <meshBasicMaterial vertexColors color={new THREE.Color().setScalar(.5+lights*4)}/>
      </mesh>
    </group>{course&&<BoatWake boat={h} width={3.04} bow={4.34}/>}</>
  );
}

function boardwalk() {
  const frame=new MeshBuilder(), glow=new MeshBuilder();
  frame.box([6,.425,53],[4.4,.27,20],"#574335");
  for (const side of [-1,1]) {
    const x=6+side*2.11;
    for(let i=0;i<=6;i++){
      const z=43.4+i*3.16;
      frame.beam([x,-1.8,z],[x,1.38,z],.124,"#6f4933")
        .beam([x,1.35,z],[x,1.46,z],.14,navy)
        .beam([x,1.64,z],[x,1.73,z],.15,navy);
      glow.beam([x,1.46,z],[x,1.64,z],.116,"#ffbd6f");
      if(i===6 || i===3)continue;
      const line=(u:number):XYZ=>[x,1.31-.3*Math.sin(u*Math.PI),z+3.16*u];
      for(let j=0;j<8;j++)frame.beam(line(j/8),line((j+1)/8),.03,"#b49870");
    }
  }
  // A short ramp bridges the changes in level between the beach, pier and causeway.
  frame.box([6,.104,42],[4.37,.19,2.24],teak,[-.338,0,0]);
  frame.box([6,.614,62.5],[4.37,.19,1.13],teak,[-.30,0,0]);
  return {frame:frame.build(),glow:glow.build(),deck:ground(4.4,20,6)};
}

export const Marina=memo(function Marina(){
  const {frame,glow,deck}=useMemo(boardwalk,[]);
  const {lights}=useAtmosphere();
  return (<group>
    <mesh geometry={frame} receiveShadow castShadow><Surface kind="walnut" roughness={.68}/></mesh>
    <SunDeck/>
    <mesh geometry={deck} position={[6,.575,53]} receiveShadow>
      <Surface kind="boards" vertexColors={false} roughness={.72} color="#a9917d"/>
    </mesh>
    <mesh geometry={glow}><meshBasicMaterial vertexColors color={new THREE.Color().setScalar(.6+lights*4)}/></mesh>
    <Yacht course="launch" offset={.36} pace={2.2}/>
    <Yacht course="sail" offset={.19} pace={1.34} sailing/>
    <Yacht course="ocean" offset={.04} pace={2.829} sailing/>
    <Yacht course="ocean" offset={.547} pace={2.829} sailing/>
    <Yacht course="east" offset={.823} pace={4.3}/>
    <Yacht x={-30} z={54.8} heading={1.49}/>
  </group>);
});
