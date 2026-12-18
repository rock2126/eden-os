import { memo, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { Html } from "@react-three/drei";
import * as THREE from "three";
import { CROP_META, type FarmPlotRecord } from "@eden/shared";
import { useEdenStore } from "../store";
import { useCityTextures } from "./cityTextures";
import { MeshBuilder, randomStream, type XYZ } from "./geometry";
import { Trees, type Tree } from "./Vegetation";
import { Vehicle } from "./Vehicles";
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
  const tex=useCityTextures();
  const fan=useRef<THREE.Mesh>(null);
  const {rails,tower,rotor}=useMemo(infrastructure,[]);
  const weather=useEdenStore(s=>s.snapshot?.cityState?.activeWeather);
  useFrame((_,dt)=>{
    if(fan.current)fan.current.rotation.z-=Math.min(.1,dt)*(weather==="typhoon"?1.91:.59);
  });
  return <>
    <mesh position={[35,.034,11.5]} rotation={[-Math.PI/2,0,0]} receiveShadow>
      <planeGeometry args={[24,22]}/>
      <meshStandardMaterial map={tex.grass} normalMap={tex.grassNormal} roughness={.93}/>
    </mesh>
    <mesh geometry={rails} castShadow receiveShadow><meshStandardMaterial map={tex.woodFloor} normalMap={tex.woodNormal} vertexColors roughness={.85}/></mesh>
    <group position={[41.5,.04,11.5]} rotation={[0,-Math.PI/2,0]}><LowRise kind="barn" accent="#b64433"/></group>
    <group position={[44.84,.04,11.01]} rotation={[0,-.45,0]}>
      <mesh geometry={tower} castShadow><meshStandardMaterial vertexColors side={THREE.DoubleSide} metalness={.55} roughness={.51}/></mesh>
      <mesh geometry={rotor} ref={fan} position={[0,8,1.58]} castShadow><meshStandardMaterial vertexColors side={THREE.DoubleSide} roughness={.44} metalness={.5}/></mesh>
    </group>
    <Trees type="oak" trees={orchard}/>
    <Trees type="bush" trees={border}/>
    <group position={[36.65,.048,19.3]} rotation={[0,Math.PI+.14,0]}><Vehicle type="farm-tractor" color="#51772e"/></group>
  </>;
});

// Stems, folded leaves and fruit share a single draw call for a whole plot.
// Jitter only the morphology, never the server's crop type or growth stage.
function plantRows(crop:FarmPlotRecord["cropType"],stage:number,seed:number){
  const b=new MeshBuilder();
  const rng=randomStream(seed);
  const wheat=crop==="golden_wheat",berry=crop==="strawberry",coffee=crop==="cyber_coffee",flower=crop==="neon_orchid";
  const ripe=stage>=3;
  const scale=stage<=1?.32:ripe?1:.68;
  const count=wheat?16:berry?7:5;
  for(let i=0;i<count;i++)for(let j=0;j<count;j++){
    const x=(i+.5*(rng()-.5))/(count-1)*2.35-1.175,z=(j+.5*(rng()-.5))/(count-1)*2.35-1.175;
    const h=(.77+rng()*.33)*scale*(berry?.43:coffee?1.23:.96);
    const incline=(rng()-.5)*.17;
    const p=(u:number,r=0,a=0,offset=0):XYZ=>[x+u*incline+Math.cos(a)*r,.35+u*h+offset,z+Math.sin(a)*r];
    const hue=wheat&&ripe?["#d9b454","#b6863c","#e0c277"]:["#6d8b3d","#45712e","#a1b954","#41612b"];
    const color=()=>hue[Math.floor(rng()*hue.length)];
    b.beam(p(0),p(1),wheat?.009:.019,color(),true);
    const leaves=wheat?4:coffee?22:14;
    const a0=rng()*6.28;
    for(let k=0;k<leaves;k++){
      const u=.21+.72*k/leaves;
      const a=k*2.38+a0;
      const r=(wheat?.153:.32)*(.72+.57*rng())*scale;
      const tip=p(u,r,a,r*(wheat?1.35:.22));
      const mid=p(u,r*.5,a,r*.57);
      const l=p(u,r*.63,a-(wheat?.12:.34),r*.38),rgt=p(u,r*.63,a+(wheat?.12:.34),r*.38);
      b.quad(p(u),l,tip,mid,color());
      b.quad(p(u),mid,tip,rgt,color());
    }
    if(stage<2)continue;
    if(wheat){
      for(let k=0;k<6;k++){
        const lift=k*.021,side=k%2?1:-1;
        b.quad(p(1,0,0,lift),p(1,.022*side,0,lift+.021),p(1,.031*side,0,lift+.069),p(1,0,0,lift+.035),color());
        b.quad(p(1,0,0,lift),p(1,.022*side,1.57,lift+.021),p(1,.031*side,1.57,lift+.069),p(1,0,0,lift+.035),color());
      }
    }else if(flower){
      for(let k=0;k<5;k++)b.ellipsoid(p(1,.061,k*1.257),[.043,.054,.081],k%2?"#c351a8":"#db92c6",[.31,-k*1.257+1.57,0]);
      b.ellipsoid(p(1),[.043,.066,.042],"#f7cb73");
    }else{
      for(let k=0;k<(coffee?6:3);k++){
        const a=k*2.39+a0;
        const r=(coffee?.034:berry?.047:.077)*scale;
        const u=.48+k*.075;
        const end=p(u,.105*scale,a);
        b.beam(p(u+.15),end,.01,"#688238",true);
        b.ellipsoid(end,[r,r*(berry?1.2:.95),r],ripe?(k%3?"#c93f24":"#e7672a"):"#93ac4e");
      }
    }
  }
  return b.build();
}

const Bed=memo(function Bed({crop,stage,x,z,labels}:{crop:FarmPlotRecord["cropType"];stage:number;x:number;z:number;labels:boolean}){
  const tex=useCityTextures();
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
  const plants=useMemo(()=>crop==="empty"?null:plantRows(crop,stage,x*1000+z*10),[crop,stage,x,z]);
  return <group position={[x,.04,z]}>
    <mesh geometry={bed.frame} castShadow receiveShadow><meshStandardMaterial vertexColors map={tex.woodFloor} normalMap={tex.woodNormal} roughness={.93}/></mesh>
    <mesh geometry={bed.ground} receiveShadow><meshStandardMaterial vertexColors map={tex.soil} roughness={.95}/></mesh>
    {plants&&<mesh geometry={plants} castShadow receiveShadow><meshStandardMaterial side={THREE.DoubleSide} vertexColors roughness={.79}/></mesh>}
    {labels&&crop!=="empty"&&<Html center position={[0,1.94,0]} zIndexRange={[8,0]} style={{pointerEvents:"none"}}>
      <div className="agent-tag">{CROP_META[crop].zhName} · {stage>=3?"可收获":"生长中"}</div>
    </Html>}
  </group>;
});

export function EcoFarmAndBuilds3D(){
  const snapshot=useEdenStore(s=>s.snapshot);
  const showLabels=useEdenStore(s=>s.showLabels);
  return <group>
    <Farmyard/>
    {showLabels&&<Html center position={[33,4.4,2.2]} zIndexRange={[8,0]} style={{pointerEvents:"none"}}>
      <div className="agent-tag">东岸有机农庄</div>
    </Html>}
    {snapshot?.farmPlots?.map(plot=><Bed key={plot.id} x={plot.posX} z={plot.posZ} crop={plot.cropType} stage={plot.growthStage} labels={showLabels}/>)}
    {snapshot?.builtStructures?.map(item=><group key={item.id} position={[item.posX,.039,item.posZ]}>
      <LowRise kind={item.style} accent={item.accentColor}/>
      {showLabels&&<Html center position={[0,item.style==="cyber_studio"||item.style==="beach_villa"?6.8:5.2,0]} zIndexRange={[8,0]} style={{pointerEvents:"none"}}>
        <div className="agent-tag">{item.name} · {item.roomsCount} 室</div>
      </Html>}
    </group>)}
  </group>;
}
