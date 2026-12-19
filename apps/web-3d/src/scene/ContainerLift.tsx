import {useMemo,useRef} from "react";
import {useFrame} from "@react-three/fiber";
import * as THREE from "three";
import {MeshBuilder} from "./geometry";
import {getOceanWaveHeight} from "./worldPhysics";
import {useEdenStore} from "../store";

const {lerp,smoothstep}=THREE.MathUtils;
const steel="#303f49",orange="#e3aa42";

/** The trolley moves only after the sling is above the rail and container
 * stacks. The outward leg returns pallets to the vessel. */
export function ContainerLift(){
  const trolley=useRef<THREE.Group>(null),cargo=useRef<THREE.Group>(null),lines=useRef<THREE.Mesh>(null);
  const elapsed=useRef(0);
  const {drum,load,cables}=useMemo(()=>{
    const winch=new MeshBuilder(),rack=new MeshBuilder(),ropes=new MeshBuilder();
    winch.box([0,10.151,0],[2.24,.522,1.96],steel);
    winch.box([0,10.497,0],[1.818,.292,1.66],orange);
    rack.box([0,1.92,0],[1.672,.184,1.41],orange);
    rack.box([0,.124,0],[2.124,.182,1.891],"#bc8a54");
    for(let k=0;k<4;k++)rack.box([0,.027,(k-1.5)*.49],[2.137,.08,.122],"#704734");
    for(let k=0;k<3;k++)for(const i of [-1,1])for(const j of [-1,1]){
      rack.box([i*.513,.484+k*.526,j*.45],[.994,.514,.868],k===1?"#bea57a":"#c8aa7c");
      rack.box([i*.513,.52+k*.526,j*.893],[.361,.202,.013],"#f1e7d1");
    }
    for(const side of [-1,1]){
      for(const i of [-1,1]){
        ropes.beam([.717*i,0,side*.565],[.764*i,1,side*.598],.014,steel);
        rack.box([.661*i,.986,side*.898],[.073,1.716,.019],steel);
        rack.box([i*1.029,.986,side*.529],[.022,1.72,.082],steel);
      }
      rack.box([0,1.778,side*.529],[2.093,.022,.089],steel);
    }
    return {drum:winch.build(),load:rack.build(),cables:ropes.build()};
  },[]);
  useFrame(({clock},dt)=>{
    if(!trolley.current||!cargo.current||!lines.current)return;
    const state=useEdenStore.getState();
    const weather=state.snapshot?.cityState.activeWeather??"clear";
    if(state.simSpeed!==0&&weather!=="typhoon")elapsed.current+=Math.min(dt,.081);
    const time=elapsed.current%66;
    const t=time<33?time:66-time;
    const above=smoothstep(t,3,11)*(1-smoothstep(t,21.34,29.89));
    const transfer=smoothstep(t,11.36,21);
    const deck=1.971+.4*getOceanWaveHeight(-56.7,45.14,clock.elapsedTime,weather);
    const y=lerp(lerp(deck,-.038,transfer),6.713,above);
    const x=lerp(-8.126,-.027,transfer);
    trolley.current.position.x=x;
    cargo.current.position.y=y;
    lines.current.position.y=y+1.981;
    lines.current.scale.y=9.912-lines.current.position.y;
  });
  return <group ref={trolley}>
    <mesh geometry={drum} castShadow><meshStandardMaterial vertexColors metalness={.411} roughness={.38}/></mesh>
    <mesh ref={lines} geometry={cables}><meshStandardMaterial vertexColors metalness={.517}/></mesh>
    <group ref={cargo}>
      <mesh geometry={load} castShadow receiveShadow><meshStandardMaterial vertexColors roughness={.707}/></mesh>
    </group>
  </group>;
}
