import {memo,useLayoutEffect,useMemo,useRef} from "react";
import {useFrame} from "@react-three/fiber";
import * as THREE from "three";
import {wheel} from "./westBay";
import {gondola,spindle,supports,wheelAngle,suspension} from "./observationWheel";
import {Surface} from "./Surface";
import {useAtmosphere} from "./Atmosphere";

const {x,y,z,count}=wheel;

export const WestWheel=memo(function WestWheel(){
  const {lights}=useAtmosphere();
  const power=new THREE.Color().setScalar(.61+lights*3.64);
  const group=useRef<THREE.Group>(null);
  const rotor=useRef<THREE.Group>(null);
  const cabins=useRef<THREE.Group>(null);
  const base=useMemo(supports,[]);
  const ride=useMemo(spindle,[]);
  const car=useMemo(gondola,[]);
  const matrix=useMemo(()=>new THREE.Matrix4(),[]);
  useLayoutEffect(()=>{
    const painted=cabins.current!.children[1] as THREE.InstancedMesh;
    const colors=["#176777","#992f32","#c89355","#205068","#c4c8b6"].map(k=>new THREE.Color(k));
    for(const m of cabins.current!.children as THREE.InstancedMesh[]){
      m.boundingSphere=new THREE.Sphere(new THREE.Vector3(),wheel.r+3.35);
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    }
    for(let i=0;i<count;i++)painted.setColorAt(i,colors[i%colors.length]);
    painted.instanceColor!.needsUpdate=true;
  },[]);
  useFrame(({clock,camera})=>{
    if(!group.current||!rotor.current||!cabins.current)return;
    group.current.visible=camera.position.distanceToSquared(group.current.position)<880**2;
    if(!group.current.visible)return;
    const t=clock.elapsedTime;
    rotor.current.rotation.z=wheelAngle(t);
    const batch=cabins.current.children as THREE.InstancedMesh[];
    for(let i=0;i<count;i++){
      const c=suspension(t,i);
      matrix.makeRotationZ(c.swing).setPosition(c.x,c.y,0);
      for(const m of batch)m.setMatrixAt(i,matrix);
    }
    for(const m of batch)m.instanceMatrix.needsUpdate=true;
  });
  return <group position={[x,y,z]} name="西湾摩天轮" ref={group}>
    <mesh geometry={base.deck} castShadow receiveShadow><Surface kind="cement"/></mesh>
    <mesh geometry={base.steel} castShadow receiveShadow><Surface kind="steel" metalness={.39} roughness={.35}/></mesh>
    <mesh geometry={base.boards} receiveShadow><Surface kind="boards"/></mesh>
    <mesh geometry={base.light}><meshBasicMaterial vertexColors color={power}/></mesh>
    <group ref={rotor}>
      <mesh geometry={ride.frame} castShadow receiveShadow><meshStandardMaterial vertexColors metalness={.32} roughness={.36}/></mesh>
      <mesh geometry={ride.metal}><meshStandardMaterial vertexColors metalness={.58} roughness={.29}/></mesh>
      <mesh geometry={ride.cables}><meshStandardMaterial vertexColors metalness={.72} roughness={.28}/></mesh>
      <mesh geometry={ride.light}><meshBasicMaterial vertexColors color={power}/></mesh>
    </group>
    <group ref={cabins}>
      <instancedMesh args={[car.shell,undefined,count]} castShadow receiveShadow>
        <meshStandardMaterial vertexColors metalness={.41} roughness={.287}/>
      </instancedMesh>
      <instancedMesh args={[car.trim,undefined,count]} castShadow receiveShadow>
        <meshStandardMaterial vertexColors metalness={.33} roughness={.301}/>
      </instancedMesh>
      <instancedMesh args={[car.lamp,undefined,count]}><meshBasicMaterial vertexColors color={power}/></instancedMesh>
      <instancedMesh args={[car.glass,undefined,count]}>
        <meshStandardMaterial vertexColors transparent opacity={.38} roughness={.154} metalness={.51} depthWrite={false}
          emissive="#ffcd93" emissiveIntensity={lights*.56}/>
      </instancedMesh>
    </group>
  </group>;
});
