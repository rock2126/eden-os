import {lipRadius,lipHeight} from "./drink";
import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import * as THREE from "three";
import { MeshBuilder, TAU, type XYZ } from "./geometry";

const enamel="#457876",rim="#a9b4ae",metal="#818c8e";
const spout:XYZ=[0,-.026,.357];

function gardenTool(water:boolean){
  const parts=new MeshBuilder();
  if(water){
    parts.beam([0,-.272,0],[0,-.104,0],.111,enamel);
    for(const y of [-.273,-.258,-.118,-.107])
      parts.beam([0,y,0],[0,y+.008,0],.115,rim);
    parts.beam([0,-.094,0],[0,-.091,0],.076,"#1f3536");
    // Arch of the handle and the removable brass rose.
    const point=(t:number):XYZ=>[0,-.119+.126*Math.sin(t),Math.cos(t)*.104];
    for(let i=0;i<12;i++)parts.beam(point(i*TAU/24),point((i+1)*TAU/24),.012,enamel);
    parts.beam([0,-.221,.092],[0,-.047,.301],.026,enamel)
      .beam([0,-.05,.298],spout,.022,rim)
      .beam([0,-.028,.35],spout,.045,"#d4ae76")
      .beam([0,-.128,.1],[0,-.113,.216],.005,rim);
    for(let i=0;i<10;i++){
      const a=i*TAU/10;
      parts.ellipsoid([Math.sin(a)*.029,-.026+.027*Math.cos(a),.362-.01*Math.cos(a)],[.004,.004,.004],"#333838");
    }
  }else{
    parts.beam([0,.072,-.025],[0,-.07,.023],.021,"#a56738")
      .beam([0,-.062,.02],[0,-.124,.052],.012,metal);
    for(const s of [-1,1]){
      parts.quad([0,-.103,.036],[s*.058,-.13,.041],[s*.05,-.235,.091],[0,-.285,.139],rim);
    }
  }
  return parts.build();
}

// The hand supplies the pose. Compute the arc under gravity relative to the
// moving spout so tilting the tool never rotates the water back up into the air.
export function GardenTool({water}:{water:boolean}){
  const geometry=useMemo(()=>gardenTool(water),[water]);
  return <>
    <mesh geometry={geometry} castShadow>
      <meshStandardMaterial vertexColors metalness={.4} roughness={.37} side={THREE.DoubleSide}/>
    </mesh>
    {water&&<Drizzle/>}
  </>;
}

function Drizzle(){
  const ref=useRef<THREE.Points>(null);
  const drops=useMemo(()=>new THREE.BufferAttribute(new Float32Array(87*3),3).setUsage(THREE.DynamicDrawUsage),[]);
  useFrame(({clock})=>{
    const node=ref.current;
    const can=node?.parent;
    if(!node||!can||!can.visible)return;
    const angle=can.rotation.x;
    node.visible=angle>.28;
    if(!node.visible)return;
    const c=Math.cos(angle),s=Math.sin(angle);
    for(let i=0;i<drops.count;i++){
      const t=((clock.elapsedTime*2.94+i*.618)%1)*.34;
      const rise=-(4.9*t+.9*s)*t;
      const reach=(.91+.085*Math.sin(i*7.7))*t;
      drops.setXYZ(i,spout[0]+Math.sin(i*2.4)*(.033+.113*t),
        spout[1]+c*rise+s*reach+.026*Math.cos(i*2.4),spout[2]+c*reach-s*rise);
    }
    drops.needsUpdate=true;
  });
  return <points ref={ref} frustumCulled={false} visible={false}>
    <bufferGeometry><primitive object={drops} attach="attributes-position"/></bufferGeometry>
    <pointsMaterial size={.024} color="#c7f2ff" transparent opacity={.88} depthWrite={false}/>
  </points>;
}

function tabletFace(){
  const b=new MeshBuilder();
  b.box([0,0,-.007],[.236,.147,.002],"#20435f")
    .box([0,.055,-.0085],[.219,.018,.001],"#2b7190")
    .box([.067,.055,-.0095],[.071,.005,.001],"#c6f3ff");
  for(let i=0;i<7;i++){
    const w=.052+.04*Math.abs(Math.cos(i*.73));
    b.box([.104-.5*w,.032-i*.014,-.009],[w,.004,.0015],i===0?"#f5f8ff":"#85afc7");
  }
  for(let i=0;i<10;i++){
    const h=.029+.043*Math.abs(Math.sin(i*1.16));
    b.box([-.1+i*.009,-.057+.5*h,-.009],[.006,h,.001],i%3?"#5ddabd":"#d3ebf0");
  }
  return b.build();
}
export function Tablet(){
  const display=useMemo(tabletFace,[]);
  return <>
    <mesh castShadow><boxGeometry args={[.25,.163,.012]}/><meshStandardMaterial color="#343c47" metalness={.62} roughness={.38}/></mesh>
    <mesh geometry={display}><meshBasicMaterial vertexColors/></mesh>
    <mesh position={[-.097,.058,.007]}><circleGeometry args={[.008,8]}/><meshStandardMaterial color="#111316"/></mesh>
  </>;
}

export function PorcelainCup(){
  const tea=useRef<THREE.Mesh>(null);
  useFrame(()=>{
    const surface=tea.current;
    if(!surface?.parent?.visible)return;
    // Gravity keeps the surface level as the cup tips. Stretch its
    // section to meet the inside of the cylinder at the same time.
    const tilt=surface.parent.rotation.x;
    surface.rotation.x=-Math.PI/2-tilt;
    surface.scale.y=1/Math.cos(tilt);
  });
  const shape=useMemo(()=>[[0,-.057],[.032,-.057],[.041,-.048],[.046,.049],
    [lipRadius,lipHeight],[.04,.051],[.036,-.043],[0,-.043]].map(([x,y])=>new THREE.Vector2(x,y)),[]);
  return <>
    <mesh castShadow>
      <latheGeometry args={[shape,48]}/>
      <meshStandardMaterial color="#f0e9d8" roughness={.25} side={THREE.DoubleSide}/>
    </mesh>
    <mesh ref={tea} position={[0,.029,0]} rotation={[-Math.PI/2,0,0]}>
      <circleGeometry args={[.041,36]}/><meshStandardMaterial color="#693f26" roughness={.14}/>
    </mesh>
    <mesh position={[-.047,0,0]} rotation={[0,0,Math.PI/2-.187]} scale={[1,1.09,1]}>
      <torusGeometry args={[.036,.0062,10,32,Math.PI+.374]}/><meshStandardMaterial color="#faf4e5"/>
    </mesh>
  </>;
}

