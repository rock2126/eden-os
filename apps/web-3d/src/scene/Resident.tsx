import { memo, Suspense, useEffect, useMemo, useRef, type MutableRefObject } from "react";
import { registerPortrait,renderPortrait } from "../residentPortraits";
import { useFrame,useThree } from "@react-three/fiber";
import { useGLTF } from "@react-three/drei";
import { clone } from "three/examples/jsm/utils/SkeletonUtils.js";
import * as THREE from "three";
import type { ResidentAppearance } from "@eden/shared";
import { useAtmosphere } from "./Atmosphere";
import { inheritFace, faceOf, eyeLevel, blinkAt,expressionVertex } from "./facialShape";
import type {WalkerPose} from "./pedestrians";
import { GardenTool,Tablet,PorcelainCup } from "./WorkTools";
import {Bedding} from "./Bedding";
import { createGait, type Activity } from "./residentMotion";

interface Props {
  appearance: ResidentAppearance;
  speed: MutableRefObject<number>;
  activity: Activity;
  selected?: boolean;
  walker?: MutableRefObject<WalkerPose>;
  citizen?: boolean;
  watering?: boolean;
  headshot?:boolean;
  attention?: MutableRefObject<number|undefined>;
}

function highDetail(group:THREE.Object3D){
  return group.getObjectByName("Citizen") as THREE.SkinnedMesh<THREE.BufferGeometry,THREE.MeshStandardMaterial>;
}
export function makeRig(source: THREE.Group, look: ResidentAppearance, first:THREE.Group,second:THREE.Group) {
  const {seed,width,height,outfit}=look;
  const root = clone(source);
  const mesh=highDetail(root);
  const distant = root.getObjectByName("Distant") as THREE.SkinnedMesh;
  distant.removeFromParent();
  const initial=mesh.geometry;
  const a=highDetail(first),b=highDetail(second);
  const full=inheritFace(initial,a.geometry,b.geometry,look);
  const {frame,mouth}=faceOf(full);
  mesh.geometry=full;
  const blink={value:0},speech={value:0};
  const coarse = distant.geometry;
  const gait = createGait(mesh,seed,speech);
  const shade = new THREE.Color(outfit);
  root.scale.set(width, height, .96 + ((seed >>> 15) % 14) * .006);
  const head = mesh.skeleton.getBoneByName("Head")!;
  head.scale.set(look.headWidth,look.headHeight,1);
  root.updateMatrixWorld(true);
  const headCentre=head.getWorldPosition(new THREE.Vector3());
  const eyeY=eyeLevel(mesh);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0,.91,0),1.29);
  // A single shared shader program, palette per resident. Keep photographed
  // shadows, seams and print. The atlas has separate skin, cloth, hair and shoe panels.
  const material = mesh.material = mesh.material.clone();
  const fill = {value:.06};
  material.onBeforeCompile=(shader)=>{
    shader.uniforms.uOutfit={value:shade};
    shader.uniforms.uVariation={value:look.complexion};
    shader.uniforms.uSkinA={value:a.material.map};
    shader.uniforms.uSkinB={value:b.material.map};
    shader.uniforms.uSkinBlend={value:look.blend};
    shader.uniforms.uPattern={value:look.pattern};
    shader.uniforms.uHair={value:new THREE.Color(look.hair)};
    shader.uniforms.uAccent={value:new THREE.Color(look.accent)};
    shader.uniforms.uFill=fill;
    shader.uniforms.uEyes={value:frame};
    shader.uniforms.uMouth={value:mouth};
    shader.uniforms.uBlink=blink;
    shader.uniforms.uSpeech=speech;
    shader.vertexShader=`varying vec3 vRest;
      uniform float uBlink,uSpeech,uMouth;
      uniform vec4 uEyes;
    `+shader.vertexShader.replace("#include <begin_vertex>",`#include <begin_vertex>
      vRest = position;
      ${expressionVertex}
    `);
    shader.fragmentShader=`uniform vec3 uOutfit, uHair, uAccent;
      uniform float uVariation, uFill, uPattern, uSkinBlend;
      uniform sampler2D uSkinA, uSkinB;
      varying vec3 vRest;
    `+shader.fragmentShader
      .replace("#include <map_fragment>",`#include <map_fragment>
        if(vMapUv.y < 0.66666667) {
          if(vMapUv.x < 0.5) {
            if(uSkinBlend>0.) {
              diffuseColor.rgb=mix(texture2D(uSkinA,vMapUv).rgb,texture2D(uSkinB,vMapUv).rgb,uSkinBlend);
            }
            diffuseColor.rgb *= mix(vec3(.87,.81,.78), vec3(1.11,1.09,1.05),uVariation);
          } else {
            float lightness = dot(diffuseColor.rgb,vec3(.299,.587,.114));
            float shirt = smoothstep(-.078,.09,vRest.y);
            float band = sin(vRest.y*105.+7.*uVariation);
            float contrast = uPattern<.5 ? 0. : (uPattern<1.5 ?
              smoothstep(.52,.75,band) : (uPattern<2.5 ? smoothstep(.22,.24,vRest.y) :
              .5*(smoothstep(.7,.96,band)+smoothstep(.7,.96,sin(vRest.x*104.)))));
            contrast*=1.-smoothstep(.014,.049,fwidth(vRest.y));
            vec3 dye=mix(uOutfit,uAccent,contrast*.72);
            vec3 fabric=(lightness+.017)*(vec3(.17)+1.81*dye);
            diffuseColor.rgb=mix(diffuseColor.rgb,fabric,shirt*(.64+.24*uVariation)+.075);
            if(uSkinBlend>0.) diffuseColor.rgb=mix(diffuseColor.rgb,fabric,.48*shirt+.13);

          }
        } else if(vMapUv.x < 0.5) {
          float strand=dot(diffuseColor.rgb,vec3(.3,.6,.1));
          diffuseColor.rgb=mix(diffuseColor.rgb,(.18+strand*4.4)*uHair,uSkinBlend>0.?.73:.33);
        } else if(vMapUv.x<.75){
          diffuseColor.rgb*=vec3(.79)+uAccent*.28;
        } else if(vMapUv.x<.875 && vMapUv.y<.83333 && uSkinBlend>0.){
          diffuseColor.rgb=mix(texture2D(uSkinA,vMapUv).rgb,texture2D(uSkinB,vMapUv).rgb,uSkinBlend);
        } else if(vMapUv.x>=.875){
          diffuseColor.rgb+=uHair*.32;
        }
      `)
      .replace("#include <roughnessmap_fragment>",`#include <roughnessmap_fragment>
        if(vMapUv.y > .666667) {
          roughnessFactor=vMapUv.x<.5?.65:(vMapUv.x<.75?.42:(vMapUv.x<.875&&vMapUv.y<.833?.22:.74));
        }else if(vMapUv.x<.5){
          roughnessFactor=.56+.10*uVariation;
        }
      `)
      .replace("#include <opaque_fragment>", "outgoingLight += diffuseColor.rgb*uFill;\n#include <opaque_fragment>");
  };
  material.customProgramCacheKey=()=>"eden-wardrobe-v3";
  return {root,mesh,full,coarse,gait,fill,height,blink,headCentre,eyeY,hips:mesh.skeleton.getBoneByName("Hips")!,
    left:mesh.skeleton.getBoneByName("LeftHandMiddle1")!,right:mesh.skeleton.getBoneByName("RightHandMiddle1")!,
    dispose(){
      material.dispose();
      if(full!==initial)full.dispose();
      mesh.skeleton.dispose();
      distant.skeleton.dispose();
    }
  };
}

const position = new THREE.Vector3(), palm = new THREE.Vector3();

function useBody(model:string) {
  return useGLTF("/residents/"+model+".glb",false,true).scene;
}
function Character({appearance, citizen, watering=false, speed, activity, selected=false,attention,headshot,walker}:Props) {
  const scene=useBody(appearance.model);
  const first=useBody(appearance.skin[0]),second=useBody(appearance.skin[1]);
  const rig=useMemo(()=>makeRig(scene,appearance,first,second),[scene,appearance,first,second]);
  const renderer=useThree(state=>state.gl);
  useEffect(()=>{
    // Sample the scaled rest pose once. Following the animated skull would
    // turn each stride into a camera bob.
    if(walker){
      walker.current.headY=rig.headCentre.y;
      walker.current.eyeY=rig.eyeY;
    }
  },[walker,rig]);
  useEffect(()=>{
    if (!citizen) return;
    return registerPortrait(appearance.seed,()=>renderPortrait(renderer,appearance,()=>makeRig(scene,appearance,first,second)));
  },[citizen,renderer,appearance,scene,first,second]);
  const {lights}=useAtmosphere();
  const gardenTool=useRef<THREE.Group>(null);
  const device=useRef<THREE.Group>(null);
  const bag=useRef<THREE.Group>(null);
  const cup=useRef<THREE.Group>(null);
  const posture=useRef<THREE.Group>(null);
  const previous=useRef(-1);
  useEffect(()=>()=>rig.dispose(),[rig]);
  useFrame(({camera,clock},dt)=>{
    const time=clock.elapsedTime;
    rig.root.getWorldPosition(position);
    const d2=camera.position.distanceToSquared(position);
    const since=previous.current<0?.35:time-previous.current;
    if(!selected && since < (d2>5000?.19:d2>1100?.08:d2>420?.042:0))return;
    previous.current=time;
    rig.fill.value=.072+.145*lights;
    const body=walker?.current;
    const actual=body?.activity??activity;
    const reclining=body?.lying??0;
    rig.blink.value=Math.max(reclining,d2<196?blinkAt(time,appearance.seed):0);
    rig.mesh.geometry=d2<484 || (selected && d2<1600)?rig.full:rig.coarse;
    rig.mesh.castShadow=d2<2600;
    const reading=rig.gait(time,Math.min(.36, Math.max(dt,since)),speed.current/rig.height,actual,selected,attention?.current,body);
    if(!headshot&&posture.current){
      // Revolve about the pelvis so the head descends onto the pillow
      // while the hips remain in contact with the mattress.
      const h=rig.hips.position.y*rig.height;
      const angle=reclining*Math.PI/2;
      posture.current.rotation.x=-angle;
      posture.current.position.set(0,
        THREE.MathUtils.lerp(h,(body?.seatHeight??.5)+.142,reclining)-Math.cos(angle)*h,Math.sin(angle)*h);
    }
    const mug=cup.current;
    if(mug?.parent){
      const {meal,sip}=rig.gait.pose;
      mug.visible=actual==="meal"&&meal>.18&&d2<756;
      if(mug.visible){
        rig.right.getWorldPosition(position);
        mug.parent.worldToLocal(mug.position.copy(position));
        mug.position.x+=.058;
        mug.position.y+=.012;
        mug.rotation.x=-.512*sip;
      }
    }
    const tablet=device.current;
    if(tablet?.parent){
      tablet.visible=d2<784&&actual==="read"&&reading>.14;
      if(tablet.visible){
        // Anchor to the animated palms so devices also fit different heights.
        rig.left.getWorldPosition(position);
        rig.right.getWorldPosition(palm);
        const grip=THREE.MathUtils.smoothstep(reading,.52,.98);
        tablet.parent.worldToLocal(tablet.position.lerpVectors(position,palm,grip*.5));
        tablet.position.y+=.012*grip-.044*(1-grip);
        tablet.position.x+=.006*(1-grip);
        tablet.position.z+=.014*grip;
        tablet.rotation.set(.55*grip,(1-grip)*1.48,0,"YXZ");
        tablet.scale.x=THREE.MathUtils.lerp(1,THREE.MathUtils.clamp(position.distanceTo(palm)/.249,.82,1.32),grip);
      }
    }
    const tool=gardenTool.current;
    if(tool?.parent){
      tool.visible=d2<1024&&actual==="tend";
      if(tool.visible){
        rig.right.getWorldPosition(position);
        tool.parent.worldToLocal(tool.position.copy(position));
        const t=time+appearance.seed%311*.47;
        const work=1-THREE.MathUtils.smoothstep(speed.current,.06,.76);
        tool.rotation.x=work*(watering?.334+.31*Math.sin(t*2.18):.4*Math.sin(t*4.36));
      }
    }
    const shopping=bag.current;
    if(shopping?.parent){
      shopping.visible=d2<1050&&actual==="carry";
      rig.left.getWorldPosition(position);
      shopping.parent.worldToLocal(shopping.position.copy(position));
      shopping.rotation.x=-.035*Math.sin(time*1.78)-.16*speed.current*Math.sin(time*5.9);
    }
  });
  return <>
    <group ref={posture} position={headshot?[0,-rig.headCentre.y-.022,0]:[0,0,0]}>
      <primitive object={rig.root} dispose={null}/>
    </group>
    {citizen&&walker&&<Bedding body={walker.current} seed={appearance.seed} height={rig.height}/>}
    {activity==="meal"&&<group ref={cup} visible={false}><PorcelainCup/></group>}
    {activity==="carry"&&<group ref={bag}>
      <mesh position={[0,-.047,0]} rotation={[0,Math.PI/2,0]}><torusGeometry args={[.078,.006,5,18]}/><meshStandardMaterial color="#785439"/></mesh>
      <mesh position={[0,-.274,0]} castShadow><boxGeometry args={[.166,.347,.309]}/><meshStandardMaterial color="#ceab7a" roughness={.88}/></mesh>
      <mesh position={[.084,-.223,0]} rotation={[0,Math.PI/2,0]}><ringGeometry args={[.047,.057,24]}/><meshStandardMaterial color={appearance.accent}/></mesh>
      <mesh position={[0,-.108,0]}><boxGeometry args={[.144,.004,.286]}/><meshStandardMaterial color="#664934"/></mesh>
    </group>}
    {activity==="tend"&&<group ref={gardenTool} visible={false}><GardenTool water={watering}/></group>}
    {activity==="read"&&<group ref={device} rotation={[.55,0,0]} visible={false}><Tablet/></group>}
  </>;
}

function contactMap(){
  const bytes=new Uint8Array(64*64*4);
  for(let y=0;y<64;y++)for(let x=0;x<64;x++){
    const r=Math.hypot(x-31.5,y-31.5)/32;
    bytes[(x+y*64)*4+3]=Math.round(148*Math.max(0,1-r*r)**3);
  }
  const tex=new THREE.DataTexture(bytes,64,64);
  tex.magFilter=tex.minFilter=THREE.LinearFilter;
  tex.needsUpdate=true;
  return tex;
}
const shadow=contactMap();

export const Resident=memo(function Resident(props:Props) {
  return <Suspense fallback={null}>
    <Character {...props}/>
    {!props.headshot&&<mesh rotation={[-Math.PI/2,0,0]} position={[0,.025,.018]} raycast={()=>{}}>
      <planeGeometry args={[1.05,.88]}/>
      <meshBasicMaterial map={shadow} transparent depthWrite={false} polygonOffset polygonOffsetFactor={-1}/>
    </mesh>}
  </Suspense>;
});
