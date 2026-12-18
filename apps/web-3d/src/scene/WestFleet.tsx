import {memo,useMemo,useRef} from "react";
import {useFrame} from "@react-three/fiber";
import * as THREE from "three";
import {useEdenStore} from "../store";
import {useAtmosphere} from "./Atmosphere";
import {Vehicle} from "./Vehicles";
import {MeshBuilder} from "./geometry";
import {fleet,progressFleet} from "./westTraffic";

function carsAtDistance(){
  const paint=new MeshBuilder(),glass=new MeshBuilder(),lights=new MeshBuilder();
  paint.cushion([0,.641,0],[1.85,.862,4.52],.24,"#ffffff",undefined,2);
  paint.cushion([0,1.123,-.069],[1.68,.871,2.69],.315,"#ffffff",undefined,2);
  glass.cushion([0,1.23,-.044],[1.739,.523,2.543],.146,"#203643",undefined,1);
  for(const s of [-1,1]){
    glass.box([0,.418,2.21*s],[1.38,.168,.086],"#282729");
    lights.box([s*.649,.822,2.229],[.38,.182,.09],"#fafadc");
    lights.box([s*.621,.824,-2.227],[.497,.169,.087],"#ff472b");
    for(const j of [-1,1]){
      glass.beam([s*.668,.348,j*1.378],[s*.948,.348,j*1.378],.343,"#282827");
      glass.beam([s*.945,.348,j*1.378],[s*.953,.348,j*1.378],.213,"#9ea9ad");
    }
  }
  return {paint:paint.build(),glass:glass.build(),lights:lights.build()};
}

export const WestFleet=memo(function WestFleet(){
  const pool=useMemo(fleet,[]);
  const cars=useMemo(()=>pool.flat(),[pool]);
  const dummy=useMemo(()=>new THREE.Object3D(),[]);
  const geo=useMemo(carsAtDistance,[]);
  const metal=useRef<THREE.InstancedMesh>(null);
  const dark=useRef<THREE.InstancedMesh>(null);
  const lights=useRef<THREE.InstancedMesh>(null);
  const detail=useRef<THREE.Group>(null);
  const group=useRef<THREE.Group>(null);
  const colors=useMemo(()=>cars.map(c=>new THREE.Color(c.spec.paint)),[cars]);
  const {lights:glow,storm}=useAtmosphere();
  useFrame(({camera,clock},delta)=>{
    if(!metal.current||!dark.current||!lights.current||!detail.current||!group.current)return;
    const visible=camera.position.x< -87;
    group.current.visible=visible;
    if(!visible)return;
    const s=useEdenStore.getState();
    progressFleet(pool,Math.min(.083,delta),clock.elapsedTime,storm,s.cameraMode==="first_person"?s.playerPose:undefined);
    let count=0;
    for(let i=0;i<cars.length;i++){
      const {pose:{x,y,z,yaw},pitch,spec}=cars[i];
      const near=detail.current.children[i];
      dummy.position.set(x,y+.004,z);
      dummy.rotation.set(pitch,yaw,0,"YXZ");
      const far=dummy.position.distanceToSquared(camera.position)>54*54;
      near.visible=!far;
      if(!far){
        near.position.copy(dummy.position);
        near.quaternion.copy(dummy.quaternion);
      }else{
        dummy.scale.set(1,spec.type==="suv"?1.17:1,spec.length/4.68);
        dummy.updateMatrix();
        metal.current.setMatrixAt(count,dummy.matrix);
        metal.current.setColorAt(count,colors[i]);
        lights.current.setMatrixAt(count,dummy.matrix);
        dark.current.setMatrixAt(count,dummy.matrix);
        count++;
      }
    }
    if(metal.current.instanceColor)metal.current.instanceColor.needsUpdate=true;
    for(const mesh of [metal.current,dark.current,lights.current]){
      mesh.count=count;
      mesh.instanceMatrix.needsUpdate=true;
    }
  },-2);
  return <group ref={group}>
    <group ref={detail}>{cars.map(({spec,motion},i)=><group key={i}>
      <Vehicle type={spec.type} color={spec.paint} motion={motion}/>
    </group>)}</group>
    <instancedMesh args={[geo.paint,undefined,cars.length]} ref={metal} frustumCulled={false} castShadow receiveShadow>
      <meshStandardMaterial vertexColors metalness={.425} roughness={.363}/>
    </instancedMesh>
    <instancedMesh args={[geo.glass,undefined,cars.length]} ref={dark} frustumCulled={false}>
      <meshStandardMaterial vertexColors metalness={.317} roughness={.218}/>
    </instancedMesh>
    <instancedMesh args={[geo.lights,undefined,cars.length]} ref={lights} frustumCulled={false}>
      <meshBasicMaterial vertexColors color={new THREE.Color().setScalar(.23+glow*2.49)}/>
    </instancedMesh>
  </group>;
});
