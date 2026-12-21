import {parcel} from "./parcels";
import {TownLots} from "./anime/Blocks";
import {StreetDetail} from "./StreetDetail";
import { memo, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { Html } from "@react-three/drei";
import * as THREE from "three";
import { CROP_META, type FarmPlotRecord } from "@eden/shared";
import { useEdenStore } from "../store";
import {Surface} from "./Surface";
import { MeshBuilder, randomStream, type XYZ } from "./geometry";
import { Trees, type Tree } from "./Vegetation";
import {Forms,Swatch as S} from "./anime/forms";
import {tree} from "./anime/architecture";
import {drawing,useDrawing} from "./anime/drawing";
import {useArt} from "./anime/Illustration";
import { LowRise } from "./LowRise";
import { farmRails } from "./streetLayout";

const orchard:Tree[]=[
  [42,.03,3,.94],[45,.03,6.5,.8],[44.5,.03,18,.84],[38.92,.03,20.21,.74],[26,.03,2.5,.81],
  [31,.03,2.8,.91],[36.74,.03,3,.83],[43.8,.03,20.7,.57],
];
const border:Tree[]=Array.from({length:14},(_,i)=>[24+i*1.57,.02,1.4,.75+Math.sin(i*1.58)*.23]);

function infrastructure(){
  const fence=new MeshBuilder(), mill=new MeshBuilder(), fan=new MeshBuilder();
  for(const [x,z,w,d] of farmRails){
    const n=Math.ceil(Math.max(w,d)/2.2);
    for(let i=0;i<=n;i++){
      const at=i/n-.5,px=x+(w>d?w*at:0),pz=z+(d>w?d*at:0);
      fence.box([px,.538,pz],[.123,1.06,.123],"#d7bf99");
      fence.box([px,1.095,pz],[.155,.06,.155],"#ede1c8");
    }
    for(const y of [.41,.86])fence.box([x,y,z],[w,.102,d],"#f4dfc1");
  }
  // Tapered, open truss wind pump behind the barn.
  const steel="#909b99";
  for(const i of [-1,1])for(const j of [-1,1]){
    const point=(y:number,side:number):XYZ=>[side*(.91-y*.089),y,j*(.91-y*.089)];
    mill.beam(point(0,i),point(8,i),.073,steel,true);
    for(let h=0;h<8;h+=1.6){
      mill.beam(point(h,i),point(h+1.6,-i),.023,steel);
      const a=point(h,i),b=point(h+1.6,i);
      mill.beam(a,[b[0],b[1],-b[2]],.024,steel);
      if(i===1)mill.beam(a,point(h,-i),.042,steel,true);
    }
  }
  mill.box([0,7.31,0],[1.18,.13,1.27],"#837861");
  mill.beam([0,8,-.42],[0,8,1.6],.15,"#394744");
  mill.beam([0,8,0],[0,8,-2.8],.045,"#8b9697");
  mill.quad([0,7.71,-1.63],[0,7.48,-2.97],[0,8.69,-2.97],[0,8.31,-1.63],"#ac4831");
  for(let i=0;i<16;i++){
    const t=i*Math.PI/8;
    const p=(r:number,da=0,z=0):XYZ=>[r*Math.cos(t+da),r*Math.sin(t+da),z];
    fan.beam([0,0,0],p(1.88),.023,"#4a5857");
    fan.beam(p(1.88),p(1.88,Math.PI/8),.032,steel);
    fan.quad(p(.64,-.12,-.07),p(1.91,-.135,-.116),p(1.91,.14,.11),p(.64,.12,.075),"#d7d9cf");
    fan.quad(p(1.91,-.135,-.116),p(2.06,-.135,-.116),p(2.06,.14,.11),p(1.91,.14,.11),"#ad4834");
  }
  fan.ellipsoid([0,0,.09],[.28,.28,.26],"#a84530");
  return {rails:fence.build(),tower:mill.build(),rotor:fan.build()};
}

const Farmyard=memo(function Farmyard(){
  const fan=useRef<THREE.Mesh>(null);
  const {rails,tower,rotor}=useMemo(infrastructure,[]);
  const weather=useEdenStore(s=>s.snapshot?.cityState?.activeWeather);
  useFrame((_,dt)=>{
    if(fan.current)fan.current.rotation.z-=Math.min(.1,dt)*(weather==="typhoon"?1.91:.59);
  });
  return <>
    <mesh position={[35,.034,11.5]} rotation={[-Math.PI/2,0,0]} receiveShadow>
      <planeGeometry args={[24,22]}/>
      <Surface kind="grass" vertexColors={false}/>
    </mesh>
    <mesh geometry={rails} castShadow receiveShadow><Surface kind="oak"/></mesh>
    <group position={[41.5,.04,11.5]} rotation={[0,-Math.PI/2,0]}><LowRise kind="barn" accent="#b64433"/></group>
    <group position={[44.84,.04,11.01]} rotation={[0,-.45,0]}>
      <mesh geometry={tower} castShadow><meshStandardMaterial vertexColors side={THREE.DoubleSide} metalness={.55} roughness={.51}/></mesh>
      <mesh geometry={rotor} ref={fan} position={[0,8,1.58]} castShadow><meshStandardMaterial vertexColors side={THREE.DoubleSide} roughness={.44} metalness={.5}/></mesh>
    </group>
    <Trees type="oak" trees={orchard}/>
    <Trees type="bush" trees={border}/>
    <group position={[36.65,.048,19.3]} rotation={[0,Math.PI+.14,0]}><Tractor/></group>
  </>;
});

function Tractor(){
  const art=useArt();
  const kit=useMemo(()=>drawing(art,(g,_,shade)=>{
    const green=0x679a31,black=0x282e39;
    g.block(0,.41,0,1.246,.41,2.679,green);
    g.block(0,.78,.657,1.049,.482,1.347,green);
    g.block(0,.805,-.646,.773,.217,.566,black);
    g.block(0,1.02,-.846,.78,.534,.133,black);
    g.post(.42,1.243,1.127,.056,.714,black);
    g.block(0,2.237,-.59,1.527,.126,1.563,green);
    for(const s of [-1,1]){
      g.post(.611*s,.78,-1.23,.046,1.464,black);
      g.block(.417*s,.982,1.338,.146,.143,.06,0xffefd6,S.Lamp);
      for(const z of [-.742,.977]){
        const r=z<0?.618:.362;
        g.tube([s*.514,r,z],[s*.951,r,z],r,black,r,18);
        g.tube([s*.951,r,z],[s*.982,r,z],r*.588,0xffc746,r*.566,14);
      }
    }
    shade.blob(0,.008,0,2.86,3.96,.533);
  },"农庄拖拉机"),[art]);
  useDrawing(kit);
  return <primitive object={kit}/>;
}

// One shared draw per bed. Soil and growth come from the server.
function plantRows(crop:FarmPlotRecord["cropType"],stage:number,seed:number){
  const g=new Forms();
  if(crop==="empty")return g;
  const random=randomStream(seed);
  const kind=crop==="golden_wheat"?S.Grain:crop==="neon_orchid"?S.Bougainvillea:crop==="cyber_coffee"?S.Citrus:S.Tomato;
  const count=crop==="golden_wheat"?6:4;
  const size=(crop==="strawberry"?.52:crop==="cyber_coffee"?1.1:.859)*(.329+.224*Math.min(3,stage));
  for(let i=0;i<5;i++)for(let j=0;j<count;j++){
    tree(g,stage<=1?S.Greens:kind,(i-2)*.567,.316,(j-(count-1)*.5)*2.65/count,size*(.833+random()*.21));
  }
  return g;
}

const Bed=memo(function Bed({crop,stage,x,z,labels}:{crop:FarmPlotRecord["cropType"];stage:number;x:number;z:number;labels:boolean}){
  const bed=useMemo(()=>{
    const rails=new MeshBuilder(),soil=new MeshBuilder();
    for(const s of [-1,1]){
      rails.box([s*1.51,.17,0],[.09,.34,3.12],"#e8ceb1");
      rails.box([0,.17,s*1.51],[3.03,.34,.09],"#e8ceb1");
      for(const t of [-1,1])rails.box([s*1.53,.199,t*1.53],[.14,.4,.14],"#c8b39a");
    }
    soil.box([0,.18,0],[2.96,.246,2.96],"#c7b299");
    for(let i=-2;i<=2;i++)soil.box([i*.58,.316,0],[.47,.038,2.91],"#e8d9bf");
    return {frame:rails.build(),ground:soil.build()};
  },[]);
  const art=useArt();
  const plants=useMemo(()=>plantRows(crop,stage,x*1000+z*10).mesh(art.solid,"种植区"),[crop,stage,x,z,art]);
  useDrawing(plants);
  return <group position={[x,.04,z]}>
    <mesh geometry={bed.frame} castShadow receiveShadow><Surface kind="boards"/></mesh>
    <mesh geometry={bed.ground} receiveShadow><Surface kind="soil"/></mesh>
    {crop!=="empty"&&<primitive object={plants}/>}
    {labels&&crop!=="empty"&&<Html center position={[0,1.94,0]} zIndexRange={[8,0]} style={{pointerEvents:"none"}}>
      <div className="agent-tag">{CROP_META[crop].zhName} · {stage>=3?"可收获":"生长中"}</div>
    </Html>}
  </group>;
});

export function EcoFarmAndBuilds3D(){
  const snapshot=useEdenStore(s=>s.snapshot);
  const showLabels=useEdenStore(s=>s.showLabels);
  return <group>
    <StreetDetail x={19} z={8} range={186}><Farmyard/></StreetDetail>
    {showLabels&&<Html center position={[33,4.4,2.2]} zIndexRange={[8,0]} style={{pointerEvents:"none"}}>
      <div className="agent-tag">东岸有机农庄</div>
    </Html>}
    <StreetDetail x={18} z={9} range={76} distant={<TownLots/>}>
    {snapshot?.farmPlots?.map(plot=><Bed key={plot.id} x={plot.posX} z={plot.posZ} crop={plot.cropType} stage={plot.growthStage} labels={showLabels}/>)}
    {snapshot?.builtStructures?.map(item=>{
      const {x,z,scaleX,scaleZ}=parcel(item.posX,item.posZ);
      return <group key={item.id} position={[x,.039,z]} scale={[scaleX,1,scaleZ]}>
      <LowRise kind={item.style} accent={item.accentColor}/>
      {showLabels&&<Html center position={[0,item.style==="cyber_studio"||item.style==="beach_villa"?6.8:5.2,0]} zIndexRange={[8,0]} style={{pointerEvents:"none"}}>
        <div className="agent-tag">{item.name} · {item.roomsCount} 室</div>
      </Html>}
    </group>})}
    </StreetDetail>
  </group>;
}
