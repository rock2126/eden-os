import {memo,useMemo,useRef,useEffect} from "react";
import * as THREE from "three";
import {useFrame} from "@react-three/fiber";
import {APARTMENTS} from "@eden/shared";
import {livePedestrians} from "./pedestrians";
import {suite} from "./residentJourney";
import {breakfast,notebook} from "./deskProps";
import {Surface} from "./Surface";
import {cityDisplay} from "./WalkableInteriors";

const names=["meal","laptop","screen","closed"] as const;
type Item=typeof names[number];
export const Desks=memo(function Desks({floors}:{floors:number}){
  const group=useRef<THREE.Group>(null);
  const meshes=useMemo(()=>({
    meal:breakfast(),laptop:notebook("open"),closed:notebook("closed"),screen:notebook("screen"),
  }),[]);
  const monitor=useMemo(cityDisplay,[]);
  useEffect(()=>()=>monitor.dispose(),[monitor]);
  const tables=useMemo(()=>Array.from({length:4*floors},(_,i)=>{
    const {number,chair,y}=suite(i+1);
    const matrix=new THREE.Matrix4().makeRotationY(chair.yaw).setPosition(chair.x,y+.7975,chair.z);
    const closed=matrix.clone().multiply(new THREE.Matrix4().makeTranslation(0,0,.152));
    return {number,matrix,closed};
  }),[floors]);
  const choices=useMemo(()=>new Map<number,Item>(),[]);
  useFrame(({camera:{position:p}})=>{
    const objects=group.current;
    if(!objects)return;
    objects.visible=Math.hypot(p.x-APARTMENTS.x,p.z-APARTMENTS.z)<33;
    if(!objects.visible)return;
    choices.clear();
    for(const body of livePedestrians.values()){
      if(!body.apartment||!body.seatId||body.inHall)continue;
      if(body.activity==="computer")choices.set(body.apartment,"laptop");
      if(body.activity==="meal")choices.set(body.apartment,"meal");
    }
    const [food,open,pixels,cover]=objects.children as THREE.InstancedMesh[];
    for(const mesh of objects.children as THREE.InstancedMesh[])mesh.count=0;
    for(const {number,matrix,closed} of tables){
      if(Math.abs(p.y-matrix.elements[13])>17)continue;
      const prop=choices.get(number);
      if(prop==="meal")food.setMatrixAt(food.count++,matrix);
      else if(prop==="laptop"){
        open.setMatrixAt(open.count++,matrix);
        pixels.setMatrixAt(pixels.count++,matrix);
      }else cover.setMatrixAt(cover.count++,closed);
    }
    for(const mesh of objects.children as THREE.InstancedMesh[]){
      mesh.visible=mesh.count>0;
      if(mesh.visible)mesh.instanceMatrix.needsUpdate=true;
    }
  });
  return <group ref={group}>{names.map(key=>
    <instancedMesh key={key} args={[meshes[key],undefined,tables.length]} frustumCulled={false}
      castShadow={key!=="screen"} receiveShadow>
      {key==="screen"?<meshBasicMaterial map={monitor}/>:key==="meal"?
        <Surface kind="enamel" span={.14} bevel={.001} roughness={.42}/>:
        <meshStandardMaterial vertexColors metalness={.38} roughness={.33}/>}
    </instancedMesh>
  )}</group>;
});
