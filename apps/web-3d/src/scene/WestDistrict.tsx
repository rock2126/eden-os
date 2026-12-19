import {streetBake,illuminateStreet,type LightMap} from "./streetLight";
import {WestCrowds} from "./WestCrowds";
import {Canal} from "./Canal";
import {WestParks} from "./WestParks";
import {WestWheel} from "./WestWheel";
import {WestMetro} from "./WestMetro";
import {TennisClub} from "./tennis/TennisClub";
import {memo,useMemo,useEffect,useRef} from "react";
import {useFrame} from "@react-three/fiber";
import {WestFleet} from "./WestFleet";
import {roadFinish,trafficPhase} from "./westRoads";
import * as THREE from "three";
import {WEST_BAY} from "@eden/shared";
import {MeshBuilder,type XYZ} from "./geometry";
import {walkTop,roadsWest,marinaGrade,westTrees} from "./westBay";
import {curtainMaterial} from "./Skyline";
import {useAtmosphere} from "./Atmosphere";
import {Trees,type Tree} from "./Vegetation";
import {useCityTextures} from "./cityTextures";
import {buildingsWest,nameplates} from "./westArchitecture";
import {Surface} from "./Surface";

function district(){
  const slabs=new MeshBuilder();
  const asphalt=new MeshBuilder(),m=WEST_BAY;
  function quay(a:number,b:number,c:number,d:number){
    slabs.box([(a+b)/2,walkTop-1.54,(c+d)/2],[b-a,3.08,d-c],"#c8bcb0");
  }
  quay(m.minX,m.canalLeft,m.minZ,m.maxZ);
  quay(m.canalRight,m.maxX,m.minZ,m.maxZ);
  quay(m.canalLeft,m.canalRight,m.minZ,m.canalStart);
  for(const {east,c,from,to} of roadsWest){
    const at=(u:number,v:number):XYZ=>east?[u,walkTop+.014+(c===18||c===50?marinaGrade(u):0),c+v]:[c+v,walkTop+.008,u];
    for(let i=from;i<to;i+=1){
      const b=Math.min(i+1,to);
      if(east)asphalt.quad(at(i,4.18),at(b,4.18),at(b,-4.18),at(i,-4.18),"#ffffff",b/4,2.09,i/4,0);
      else asphalt.quad(at(b,-4.18),at(b,4.18),at(i,4.18),at(i,-4.18),"#ffffff",2.09,b/4,0,i/4);
    }
  }
  return {land:slabs.build(),roads:asphalt.build()};
}

function WestRoads({street}:{street:LightMap}){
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
    const visible=camera.position.x< -44;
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
    <mesh geometry={roads.frame} castShadow receiveShadow><Surface street={street} kind="steel" metalness={.46}/></mesh>
    <mesh geometry={roads.stone} castShadow receiveShadow><Surface street={street} kind="cement" roughness={.82}/></mesh>
    <mesh geometry={roads.paint} receiveShadow><Surface street={street} kind="stucco" contrast={.33} roughness={.745} bevel={0}/></mesh>
    <mesh geometry={roads.signs}><meshStandardMaterial vertexColors roughness={.413}/></mesh>
    <mesh geometry={roads.lamp}><meshBasicMaterial vertexColors color={new THREE.Color().setScalar(.29+3.48*lights)}/></mesh>
    <instancedMesh args={[undefined,undefined,roads.lamps.length]} ref={bulbs}>
      <sphereGeometry args={[.109,7,5]}/><meshBasicMaterial/>
    </instancedMesh>
  </group>;
}

export const WestBay=memo(function WestBay(){
  const {land,roads}=useMemo(district,[]);
  const towers=useMemo(buildingsWest,[]);
  const plates=useMemo(nameplates,[]);
  useEffect(()=>()=>plates.dispose(),[plates]);
  const glass=useMemo(curtainMaterial,[]);
  const {lights,storm,night}=useAtmosphere();
  const street=useMemo(streetBake,[]);
  useEffect(()=>()=>street.uDistrict.value.dispose(),[street]);
  street.uLamps.value=lights*lights;
  street.uRain.value=storm?1:night?.195:.015;
  const tex=useCityTextures();
  const trees=useMemo(()=>westTrees.map(([x,z,s]):Tree=>[x,walkTop,z,s]),[]);
  const foliage=useRef<THREE.Group>(null);
  useFrame(({camera})=>{
    if(foliage.current)foliage.current.visible=camera.position.x< -126;
  });
  glass.lights.value=lights;
  return <group name="西湾港城">
    <mesh geometry={land} receiveShadow><Surface street={street} kind="cement"/></mesh>
    <mesh geometry={roads} receiveShadow><meshStandardMaterial map={tex.asphalt} normalMap={tex.asphaltNormal}
      roughness={storm?.44:.81} onBeforeCompile={shader=>illuminateStreet(shader,street)}/></mesh>
    <mesh geometry={towers.walls} material={glass.material} castShadow receiveShadow/>
    <mesh geometry={towers.shell} castShadow receiveShadow><Surface kind="steel" metalness={.46} roughness={.397}/></mesh>
    <mesh geometry={towers.masonry} castShadow receiveShadow><Surface kind="cement" roughness={.799}/></mesh>
    <mesh geometry={towers.trim} castShadow receiveShadow><Surface kind="enamel" metalness={.26}/></mesh>
    <mesh geometry={towers.shade} receiveShadow><meshStandardMaterial vertexColors roughness={.488}/></mesh>
    <mesh geometry={towers.roof} castShadow receiveShadow><meshStandardMaterial vertexColors roughness={.646}/></mesh>
    <mesh geometry={towers.green} castShadow receiveShadow><meshStandardMaterial vertexColors map={tex.grass} color="#dedfb9" roughness={.817}/></mesh>
    <mesh geometry={towers.plates}><meshStandardMaterial map={plates} emissiveMap={plates} emissive="#ffe3c4" emissiveIntensity={.33+lights*1.67}/></mesh>
    {[towers.warm,towers.cold].map((geo,i)=><mesh key={i} geometry={geo}>
      <meshBasicMaterial vertexColors color={new THREE.Color().setScalar(.265+2.57*lights)}/>
    </mesh>)}
    <TennisClub/>
    <WestRoads street={street}/>
    <WestWheel/>
    <WestParks street={street}/>
    <WestCrowds/>
    <Canal/>
    <WestMetro/>
    <WestFleet/>
    <group ref={foliage}><Trees type="oak" trees={trees}/></group>
  </group>;
});
