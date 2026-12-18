import { memo, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { useEdenStore } from "../store";
import { getOceanWaveHeight } from "./worldPhysics";
import { useAtmosphere } from "./Atmosphere";
import { useCityTextures } from "./cityTextures";
import { MeshBuilder, TAU, ground, type XYZ } from "./geometry";
import { beachHeight } from "./terrain";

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

function Yacht({x,z,heading,sailing=false}:{x:number;z:number;heading:number;sailing?:boolean}) {
  const ref=useRef<THREE.Group>(null);
  const {lights} = useAtmosphere();
  const {boat,glass,lamps}=useMemo(()=>buildYacht(sailing),[sailing]);
  useFrame(({clock})=>{
    if(!ref.current)return;
    const weather=useEdenStore.getState().snapshot?.cityState?.activeWeather??"clear";
    const sin=Math.sin(heading),cos=Math.cos(heading);
    const sample=(a:number,b:number)=>getOceanWaveHeight(x+a*cos+b*sin,z-a*sin+b*cos,clock.elapsedTime,weather);
    ref.current.position.y=-.7+sample(0,0);
    const pitch=Math.atan2(sample(0,-3.4)-sample(0,3.4),6.8);
    const roll=Math.atan2(sample(1.25,0)-sample(-1.25,0),2.5);
    ref.current.rotation.set(pitch,heading,roll,"YXZ");
  });
  return (
    <group ref={ref} position={[x,-.7,z]}>
      <mesh geometry={boat} receiveShadow castShadow>
        <meshStandardMaterial vertexColors side={THREE.DoubleSide} metalness={.13} roughness={.34}/>
      </mesh>
      <mesh geometry={glass}>
        <meshStandardMaterial vertexColors metalness={.6} roughness={.12}/>
      </mesh>
      <mesh geometry={lamps}>
        <meshBasicMaterial vertexColors color={new THREE.Color().setScalar(.5+lights*4)}/>
      </mesh>
    </group>
  );
}

function boardwalk() {
  const frame=new MeshBuilder(), glow=new MeshBuilder(), canvas=new MeshBuilder();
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
  const colors=["#ae4936","#205571","#d28d2e","#a2362f","#1b787a","#daa750","#254665"];
  for (const [i,x] of [-24,-17,-10,-3,15,22,29].entries()){
    const z=39.7+Math.sin(i*3.7), y=beachHeight(x,z);
    frame.beam([x,y-.15,z],[x,y+2.54,z],.042,teak);
    const top=(a:number,r:number,h:number):XYZ=>[x+Math.cos(a)*r,y+h,z+Math.sin(a)*r];
    for(let j=0;j<16;j++) {
      const a=j*TAU/16, b=(j+1)*TAU/16, color=j%2===0?colors[i]:ivory;
      canvas.quad(top(a,.02,2.52),top(b,.02,2.52),top(b,1.65,1.97),top(a,1.65,1.97),color)
        .quad(top(a,1.65,1.97),top(b,1.65,1.97),top(b,1.65,1.83),top(a,1.65,1.83),color);
      frame.beam([x,y+2.49,z],top(a,1.65,1.95),.015,teak);
    }
    for (const s of [-1,1]) {
      const cx=x+s*.92;
      frame.box([cx,y+.26,z+.67],[.79,.085,1.96],teak)
        .box([cx,y+.36,z+.88],[.74,.12,1.46],ivory)
        .box([cx,y+.59,z-.13],[.75,.13,.76],ivory,[.58,0,0])
        .box([cx,y+.434,z+1.22],[.74,.024,.35],colors[i]);
      for(const offset of [-.08,1.34])frame.box([cx,y+.12,z+offset],[.65,.32,.077],teak);
    }
  }
  return {frame:frame.build(),glow:glow.build(),canvas:canvas.build(),deck:ground(4.4,20,6)};
}

export const Marina=memo(function Marina(){
  const {frame,glow,canvas,deck}=useMemo(boardwalk,[]);
  const {woodFloor,woodNormal}=useCityTextures();
  const {lights}=useAtmosphere();
  return (<group>
    <mesh geometry={frame} receiveShadow castShadow><meshStandardMaterial vertexColors roughness={.68}/></mesh>
    <mesh geometry={canvas} receiveShadow castShadow><meshStandardMaterial vertexColors roughness={.88} side={THREE.DoubleSide}/></mesh>
    <mesh geometry={deck} position={[6,.575,53]} receiveShadow>
      <meshStandardMaterial map={woodFloor} normalMap={woodNormal} roughness={.72}/>
    </mesh>
    <mesh geometry={glow}><meshBasicMaterial vertexColors color={new THREE.Color().setScalar(.6+lights*4)}/></mesh>
    <Yacht x={13.5} z={56} heading={-.33}/>
    <Yacht x={-6} z={60} heading={.42} sailing/>
    <Yacht x={30} z={69} heading={-1.16} sailing/>
    <Yacht x={-30} z={54.8} heading={1.49}/>
  </group>);
});
