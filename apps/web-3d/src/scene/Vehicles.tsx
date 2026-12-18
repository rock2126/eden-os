import { Suspense, useMemo, useEffect } from "react";
import * as THREE from "three";
import { useGLTF } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useAtmosphere } from "./Atmosphere";
import type { VehicleType } from "./routes";

export interface DriveState {
  speed:number;
  acceleration:number;
  steer:number;
  distance:number;
}

interface VehicleProps {
  type:VehicleType;
  color:string;
  motion?:DriveState;
}

function prepareVehicle(source:THREE.Group,color:string){
  const root=source.clone(true);
  const hull=root.getObjectByName("hull")!;
  const wheels=["FL","FR","RL","RR"].map(id=>root.getObjectByName("wheel_"+id)!);
  const paint=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.32,metalness:.48});
  const running={value:0},braking={value:0};
  paint.onBeforeCompile=(shader)=>{
    shader.uniforms.carPaint={value:new THREE.Color(color)};
    shader.uniforms.runningLights=running;
    shader.uniforms.brakes=braking;
    shader.vertexShader="attribute vec3 _finish; varying vec3 vFinish;\n"+shader.vertexShader
      .replace("#include <begin_vertex>","#include <begin_vertex>\n vFinish = _finish;");
    shader.fragmentShader="uniform vec3 carPaint; uniform float runningLights, brakes; varying vec3 vFinish;\n"+shader.fragmentShader
      .replace("#include <color_fragment>",`#include <color_fragment>
        if(abs(vFinish.z-1.)<.1) diffuseColor.rgb *= carPaint;`)
      .replace("#include <metalnessmap_fragment>","#include <metalnessmap_fragment>\nmetalnessFactor=vFinish.y;")
      .replace("#include <roughnessmap_fragment>","#include <roughnessmap_fragment>\nroughnessFactor=max(.045,vFinish.x);")
      .replace("#include <emissivemap_fragment>",`#include <emissivemap_fragment>
        if(abs(vFinish.z-2.)<.1)totalEmissiveRadiance+=vec3(.92,.97,1.)*runningLights;
        if(abs(vFinish.z-3.)<.1)totalEmissiveRadiance+=vec3(1.,.008,.003)*(.09+.32*runningLights+brakes);`);
  };
  paint.customProgramCacheKey=()=>"eden-automotive";
  root.traverse(m=>{
    if(m instanceof THREE.Mesh){
      if(m.geometry.attributes._finish)m.material=paint;
      m.receiveShadow=m.castShadow=true;
    }
  });
  return {root,hull,wheels,paint,running,braking};
}

function contact(){
  const bytes=new Uint8Array(64*128*4);
  for(let y=0;y<128;y++)for(let x=0;x<64;x++){
    const dist=Math.max(Math.abs(x-31.5)/32,Math.abs(y-63.5)/64);
    bytes[(x+y*64)*4+3]=175*(1-THREE.MathUtils.smoothstep(dist,.48,.99));
  }
  const t=new THREE.DataTexture(bytes,64,128);
  t.magFilter=t.minFilter=THREE.LinearFilter;
  t.needsUpdate=true;
  return t;
}
const undercarriage=contact();

export function VehicleShadow(){
  return (
    <mesh rotation={[-Math.PI/2,0,0]} position={[0,.05,0]} raycast={()=>{}}>
      <planeGeometry args={[2.72,5.49]}/>
      <meshBasicMaterial map={undercarriage} transparent depthWrite={false}/>
    </mesh>
  );
}

function Body({type,color,motion}:VehicleProps) {
  const {scene}=useGLTF("/vehicles/"+type+".glb",false,true);
  const rig=useMemo(()=>prepareVehicle(scene,color),[scene,color]);
  const {lights}=useAtmosphere();
  useEffect(()=>()=>rig.paint.dispose(),[rig]);
  useFrame(({clock},dt)=>{
    if(!motion)return;
    rig.braking.value=THREE.MathUtils.damp(rig.braking.value,motion.acceleration<-1.8||motion.speed<.3?2.5:0,14,dt);
    rig.running.value=lights*1.85+.12;
    const pitch=THREE.MathUtils.clamp(-motion.acceleration*.006,-.022,.037);
    const roll=THREE.MathUtils.clamp(motion.steer*motion.speed*.023,-.033,.033);
    rig.hull.rotation.x=THREE.MathUtils.damp(rig.hull.rotation.x,pitch,7,dt);
    rig.hull.rotation.z=THREE.MathUtils.damp(rig.hull.rotation.z,roll,6,dt);
    rig.hull.position.y=Math.sin(clock.elapsedTime*12+motion.distance)*.00086*motion.speed;
    for(let i=0;i<4;i++){
      const wheel=rig.wheels[i];
      wheel.rotation.set(motion.distance/wheel.position.y,i<2?motion.steer:0,0,"YXZ");
    }
  });
  return <>
    <primitive object={rig.root} dispose={null}/>
    <VehicleShadow/>
  </>;
}

export function Vehicle(props:VehicleProps){
  return <Suspense fallback={null}><Body {...props}/></Suspense>;
}
