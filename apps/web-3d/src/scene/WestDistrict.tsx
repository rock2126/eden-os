import {WestCrowds} from "./WestCrowds";
import {Canal} from "./Canal";
import {WestParks} from "./WestParks";
import {WestWheel} from "./WestWheel";
import {WestMetro} from "./WestMetro";
import {court} from "./tennis/rally";
import {memo,useMemo,useEffect,useRef,useState} from "react";
import {useFrame} from "@react-three/fiber";
import {WestFleet} from "./WestFleet";
import {roadFinish,trafficPhase} from "./westRoads";
import * as THREE from "three";
import {WEST_BAY} from "@eden/shared";
import {randomStream} from "./geometry";
import {walkTop,roadsWest,marinaGrade,westTrees,lots} from "./westBay";
import {useAtmosphere} from "./Atmosphere";
import {Surface} from "./Surface";

import {Forms,Swatch as S,type Point} from "./anime/forms";
import {drawing,useDrawing} from "./anime/drawing";
import {tree,facade,shop,roofTop} from "./anime/architecture";
import {useArt} from "./anime/Illustration";

function district(g:Forms,trees:Forms,shade:Forms){
  const m=WEST_BAY;
  function quay(a:number,b:number,c:number,d:number){
    g.block((a+b)*.5,walkTop-3.08,(c+d)*.5,b-a,3.08,d-c,0xeee4de,S.Stone,5,1,S.Tile);
  }
  quay(m.minX,m.canalLeft,m.minZ,m.maxZ);
  quay(m.canalRight,m.maxX,m.minZ,m.maxZ);
  quay(m.canalLeft,m.canalRight,m.minZ,m.canalStart);
  for(const {east,c,from,to} of roadsWest){
    const at=(u:number,v:number):Point=>east?[u,walkTop+.014+(c===18||c===50?marinaGrade(u):0),c+v]:[c+v,walkTop+.008,u];
    const grade=east&&(c===18||c===50);
    for(let i=from;i<to;i+=grade?1:to-from){
      const b=Math.min(i+(grade?1:to-from),to);
      g.quad(at(i,4.18),at(b,4.18),at(b,-4.18),at(i,-4.18),S.Asphalt,0xc1c7d8,(b-i)/4,2.09,i/4);
    }
  }
  const rand=randomStream(22178);
  for(const b of lots){
    const {x,z,w,d,height,style,id}=b;
    shop(g,x,walkTop,z,w,3.793,d,style);
    const front=b.kind==="financial"?id%3===0?3:1:b.kind==="market"?2:[0,2,3][style%3];
    facade(g,x,walkTop+3.8,z,w,height-3.8,d,front,id,false);
    if(height<14)roofTop(g,x,walkTop+height,z,w,d,1.42);
    for(const a of [-1,1]){
      const offset=w*.493*a;

      if(b.kind==="market")tree(trees,S.Bougainvillea,x+offset,walkTop,z+d*.5+.283,1.739);
    }
    shade.blob(x-1,walkTop+.012,z,w*1.63,d*1.69,.416);
  }
  westTrees.forEach(([x,z,size],i)=>tree(trees,i%4===0?S.Cherry:i%7===0?S.Palm:S.Shade,x,walkTop,z,size*6.432));
  for(const s of [-1,1]){
    for(let i=-4;i<=4;i++){
      const x=court.x+4.25*i;
      if(i===0)continue;
      tree(trees,i%4===1?S.Cherry:S.Shade,x,walkTop,court.z+s*11.73,5.33+rand()*3.99);
      for(const j of [-1,0,1])tree(trees,j===1?S.Citrus:S.Hydrangea,x+1.4*j,walkTop,court.z+s*10.48,1.33+.4*rand());
    }
    for(let i=-4;i<=4;i++){
      const z=court.z+2.103*i;
      tree(trees,i%3===0?S.Cherry:S.Shade,court.x+s*19.66,walkTop,z,5.96+rand()*2.31);
      tree(trees,S.Bougainvillea,court.x+s*19.19,walkTop,z,1.739);
    }
  }
}
function WestRoads(){
  const roads=useMemo(roadFinish,[]);
  const {lights}=useAtmosphere();
  const bulbs=useRef<THREE.InstancedMesh>(null);
  const streets=useRef<THREE.Group>(null);
  const previous=useRef(-1);
  const colors=useMemo(()=>["#ff2f24","#ffa11c","#22f892"].map(k=>new THREE.Color(k).multiplyScalar(4.62)),[]);
  useEffect(()=>{
    const node=bulbs.current;
    if(!node)return;
    const matrix=new THREE.Matrix4();
    roads.lamps.forEach(({at},i)=>node.setMatrixAt(i,matrix.makeTranslation(...at)));
    node.instanceMatrix.needsUpdate=true;
    node.computeBoundingSphere();
  },[roads]);
  useFrame(({clock,camera})=>{
    if(!streets.current||!bulbs.current)return;
    const visible=camera.position.x< -44&&!(Math.abs(camera.position.x-court.x)<20&&Math.abs(camera.position.z-court.z)<10&&camera.position.y<4.18);
    streets.current.visible=visible;
    if(!visible||previous.current===Math.floor(clock.elapsedTime*10))return;
    previous.current=Math.floor(clock.elapsedTime*10);
    const dark=new THREE.Color("#251e1d");
    roads.lamps.forEach(({axis,offset,bulb},i)=>{
      const lit=trafficPhase(offset,axis,clock.elapsedTime)===bulb;
      bulbs.current!.setColorAt(i,lit?colors[bulb]:dark);
    });
    if(bulbs.current.instanceColor)bulbs.current.instanceColor.needsUpdate=true;
  });
  return <group ref={streets}>
    <mesh geometry={roads.frame} castShadow receiveShadow><Surface kind="steel" metalness={.46}/></mesh>
    <mesh geometry={roads.stone} castShadow receiveShadow><Surface kind="cement" roughness={.82}/></mesh>
    <mesh geometry={roads.paint} receiveShadow><Surface kind="stucco" contrast={.33} roughness={.745} bevel={0}/></mesh>
    <mesh geometry={roads.signs}><meshStandardMaterial vertexColors roughness={.413}/></mesh>
    <mesh geometry={roads.lamp}><meshBasicMaterial vertexColors color={new THREE.Color().setScalar(.29+3.48*lights)}/></mesh>
    <instancedMesh args={[undefined,undefined,roads.lamps.length]} ref={bulbs}>
      <sphereGeometry args={[.109,7,5]}/><meshBasicMaterial/>
    </instancedMesh>
  </group>;
}

export const WestBay=memo(function WestBay(){
  const art=useArt();
  const west=useMemo(()=>drawing(art,district,"西湾城区"),[art]);
  useDrawing(west);
  const [close,setClose]=useState(false);
  useFrame(({camera})=>{
    const {x}=camera.position;
    // The district mesh also carries the quay and the western bridge landing.
    const show=x<(close?-87:-108);
    if(show!==close)setClose(show);
  });
  return <>
    <primitive object={west}/><WestWheel/>
    {close&&<>
      <WestRoads/><WestParks/><WestCrowds/><WestFleet/><WestMetro/><Canal/>
    </>}
  </>;
});
