import {useArt} from "./anime/Illustration";
import {memo,useEffect,useMemo,useRef} from "react";
import {useFrame} from "@react-three/fiber";
import * as THREE from "three";
import {useEdenStore} from "../store";
import {fishingTrip,applyHull} from "./seamanship";
import {gullBatch} from "./gullMaterial";
import {flockMember,flyGull,mooring,newGull,swellBeacon} from "./gullMotion";
import {MeshBuilder,TAU,type XYZ} from "./geometry";
import {Surface} from "./Surface";
import {useAtmosphere} from "./Atmosphere";

function observationBuoy(){
  const paint=new MeshBuilder(),metal=new MeshBuilder(),grip=new MeshBuilder();
  const amber="#e59d24",sun="#ffc94d",brass="#825339",silver="#b5b5ab",ink="#293239";
  const h=mooring.rail;
  for(const s of [-1,1]){
    for(const r of [-1,1]){
      metal.beam([s*.279,.235,r*.269],[s*.098,1.049,r*.089],.019,silver);
      for(let j=0;j<3;j++)paint.beam([s*(.28-.028*j),.264+j*.048,r*(.269-.025*j)],
        [s*(.28-.028*j),.301+j*.048,r*(.269-.025*j)],.011,j===0?amber:brass);
    }
    metal.beam([s*.238,.256,0],[s*.167,h-.024,0],.017,silver);
    metal.beam([s*.166,1.161,0],[s*.062,h-.024,0],.012,brass);
    metal.beam([s*.194,.671,.193],[s*.194,.671,-.193],.013,silver);
  }
  metal.beam([.184,.811,0],[-.184,.811,0],.015,ink);
  // Rolled edges and bolted rubber fenders on the waterline.
  for(let i=0;i<36;i++){
    const at=(j:number,r:number,h:number):XYZ=>[Math.cos(TAU*j/36)*r,h,Math.sin(TAU*j/36)*r];
    for(const [y,r,next,r2,dye] of [
      [-.443,.271,-.06,.488,"#624836"],[-.06,.488,.058,.483,brass],[.058,.483,.171,.471,amber],
      [.171,.471,.225,.321,sun],[.225,.321,.228,0,amber],
    ] as const)paint.quad(at(i,r,y),at(i,r2,next),at(i+1,r2,next),at(i+1,r,y),dye);
    metal.beam(at(i,.484,.065),at(i+1,.484,.065),.026,ink);
    if(i%2===0)metal.beam(at(i,.47,.143),at(i,.484,.143),.011,silver);
  }
  paint.beam([0,.225,0],[0,.462,0],.171,amber);
  paint.beam([0,.468,0],[0,.93,0],.113,"#e8e7da");
  for(let j=0;j<3;j++)metal.beam([0,.517+j*.082,0],[0,.545+j*.082,0],.117,ink);
  metal.beam([0,.93,0],[0,.989,0],.192,ink);
  paint.beam([0,.984,0],[0,1.042,0],.155,amber);
  metal.beam([0,1.164,0],[0,1.191,0],.111,ink);
  grip.cushion([0,h-.026,0],[.471,.052,.188],.018,"#845335",undefined,3);
  metal.box([0,h-.063,0],[.415,.036,.155],ink);
  for(const x of [-.198,.198])for(const z of [-.054,.054]){
    metal.beam([x,h,z],[x,h+.004,z],.009,silver);
  }
  return {paint:paint.build(),metal:metal.build(),grip:grip.build()};
}

export const Seabirds=memo(function Seabirds(){
  const pole=useRef<THREE.Group>(null);
  const lamp=useRef<THREE.MeshBasicMaterial>(null);
  const model=useMemo(observationBuoy,[]);
  const plumage=useArt().u.wildlife.value;
  const hero=useMemo(()=>gullBatch(true,1,plumage),[plumage]);
  const flock=useMemo(()=>gullBatch(false,14,plumage),[plumage]);
  const bird=useMemo(newGull,[]);
  const {night,storm}=useAtmosphere();
  useEffect(()=>()=>{hero.dispose();flock.dispose()},[hero,flock]);
  useFrame(({clock,camera})=>{
    if(!pole.current||!lamp.current)return;
    const t=clock.elapsedTime;
    const p=camera.position;
    const weather=useEdenStore.getState().snapshot?.cityState.activeWeather??"clear";
    const near=p.y>-.4&&(p.x-mooring.x)**2+(p.z-mooring.z)**2<156**2;
    const outer=p.y>-.4&&(p.x+48)**2+(p.z-410)**2<141**2;
    pole.current.visible=near;
    if(near){
      applyHull(pole.current,swellBeacon(t,weather));
      lamp.current.color.set("#ffb541").multiplyScalar((t%3.6)<.248?4.7:night?.716:1);
      flyGull(bird,t,weather,fishingTrip.boat,night);
      hero.pose(0,bird);
    }
    hero.submit(near?1:0);
    let count=0;
    if(!(night||storm)&&(near||outer)){
      for(let i=outer?7:0;i<(outer?14:7);i++){
        flockMember(bird,i,t,fishingTrip.boat);
        flock.pose(count++,bird,.787+.063*(i%5));
      }
    }
    flock.submit(count);
  });
  return <group name="海湾鸥群">
    <group ref={pole}>
      <mesh geometry={model.paint} castShadow receiveShadow><Surface kind="enamel" roughness={.494} metalness={.218}/></mesh>
      <mesh geometry={model.metal} castShadow receiveShadow><Surface kind="steel" metalness={.61} roughness={.462}/></mesh>
      <mesh geometry={model.grip} castShadow receiveShadow><Surface kind="boards" span={.59}/></mesh>
      <mesh position={[0,1.098,0]}>
        <cylinderGeometry args={[.076,.091,.131,24]}/><meshBasicMaterial ref={lamp}/>
      </mesh>
    </group>
    <primitive object={hero.mesh}/>
    <primitive object={flock.mesh}/>
  </group>;
});
