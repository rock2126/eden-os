import {inDetailView} from "./detailCone";
import {lidTravel,ocularCamera} from "./ocular";
import {clothTension,loadDeclarations,looseHem,creaseDeclarations,clothRelief,inkPrint,tensionNormal} from "./clothTension";
import {fitGarment} from "./garmentFit";
import {streetProbe,incidentAtFeet,streetSource,streetLight} from "./streetLight";
import {ContactShade} from "./ContactShade";
import {fitCuffs} from "./footPlant";
import {screenFor} from "./desktop";
import {FieldKit} from "./FieldKit";
import {fieldKit} from "./reporting";
import {fittedHeadgear} from "./headgear";
import {workApron} from "./apron";
import {CraftTools} from "./Workbenches";
import type {Task} from "./station";
import {fallShader} from "./looseHair";
import {pillowContact} from "./pillowContact";
import {createChange} from "./secondCut";
import {secondFabric} from "./cotton";
import {type Duty,cutNumber,currentDress} from "./duty";
import {sportswear,wind,jersey} from "./tennis/kit";
import {hairTie} from "./ponytail";
import {attachTeeth} from "./enamel";
import {positionCup} from "./drink";
import {attachButtons} from "./buttons";
import {hairPigment,hairTone} from "./groom";
import {attachLashes} from "./lashes";
import {inRain,physicalLoad,skinLandmarks,skinResponse} from "./skinResponse";
import {chestMotion,dampThreads} from "./perspiration";
import {frameVertex,opticalNormal,anatomy,complexion,dermalNormal,tissueLighting,finishResponse,occlusion} from "./skinLight";
import {tailoring,surfaceNormal,textileFinish,textileDeclarations,clothPattern} from "./tailoring";
import {attachLocks} from "./hair";
import {FishBox,HardHat,jacket,uniformData,type Uniform} from "./DockGear";
import { memo, Suspense, useEffect, useMemo, useRef, type MutableRefObject } from "react";
import { registerPortrait,renderPortrait } from "../residentPortraits";
import { createPortal,useFrame,useThree,useLoader } from "@react-three/fiber";
import { useGLTF } from "@react-three/drei";
import { clone } from "three/examples/jsm/utils/SkeletonUtils.js";
import * as THREE from "three";
import type { ResidentAppearance } from "@eden/shared";
import { useAtmosphere } from "./Atmosphere";
import { inheritFace, faceOf, eyeLevel, expressionVertex } from "./facialShape";
import {livePedestrians,type WalkerPose} from "./pedestrians";
import {eyeFrame,type Seatmate} from "./eyeContact";
import { GardenTool,Tablet,PorcelainCup } from "./WorkTools";
import {expression} from "./expression";
import {cornea,irisTint,portraitTile} from "./faceMaterials";
import {coastVertex,fabricMotion,type Visitor} from "./coastMotion";
import {Bedding} from "./Bedding";
import { createGait, type Activity } from "./residentMotion";

// Two suits have no embedded normal map. Keep the tangent basis for
// their skin and hair using an unperturbed, linear-space fallback.
const neutralNormal=new THREE.DataTexture(new Uint8Array([128,128,255,255]),1,1);
neutralNormal.needsUpdate=true;

interface Props {
  appearance: ResidentAppearance;
  speed: MutableRefObject<number>;
  activity: Activity;
  selected?: boolean;
  walker?: MutableRefObject<WalkerPose>;
  citizen?: boolean;
  seatmate?: Seatmate;
  visitor?:Visitor;
  uniform?:Uniform;
  duty?:Duty;
  task?:Task;
  watering?: boolean;
  headshot?:boolean;
  prepare?:MutableRefObject<boolean>&{holdPlates?:boolean};
  attention?: MutableRefObject<number|undefined>;
}

function highDetail(group:THREE.Object3D){
  return group.getObjectByName("Citizen") as THREE.SkinnedMesh<THREE.BufferGeometry,THREE.MeshStandardMaterial>;
}
export function makeRig(source: THREE.Group, look: ResidentAppearance, first:THREE.Group,second:THREE.Group,detail?:THREE.Texture,visitor?:Visitor,uniform?:Uniform,dermis?:THREE.Texture,weave?:THREE.Texture,athlete?:"mei"|"shawn") {
  const {seed,width,height,outfit}=look;
  const root = clone(source);
  const mesh=highDetail(root);
  const distant = root.getObjectByName("Distant") as THREE.SkinnedMesh;
  distant.removeFromParent();
  const initial=mesh.geometry;
  const a=highDetail(first),b=highDetail(second);
  if(!visitor&&!athlete)fitGarment(mesh,look.model);
  const full=inheritFace(initial,a.geometry,b.geometry,look);
  const {frame,mouth}=faceOf(full);
  mesh.geometry=full;
  const response=skinResponse(seed,!!athlete);
  const joints=skinLandmarks(mesh);
  const emotions=expression(seed);
  emotions.update(0,1,"portrait",0);
  const blink=emotions.blink,speech={value:0};
  fitCuffs(distant);
  const coarse = distant.geometry;
  const resident=!visitor&&!athlete&&!uniform;
  const apron=resident?workApron(mesh):undefined;
  const change=resident?createChange(look.model,full):undefined;
  const cut={value:0};
  const hips=mesh.skeleton.bones.findIndex(b=>b.name==="Hips");
  const cutBind=mesh.skeleton.boneInverses[hips].clone().multiply(mesh.bindMatrix);
  const standard=athlete?new THREE.Vector3(2,2,0):clothPattern(look.model,visitor);
  const pattern=standard.clone();
  const vest=uniform?uniformData(mesh,uniform):undefined;
  const fabric=visitor?fabricMotion(mesh,visitor):undefined;
  const gait = createGait(mesh,seed,speech,fabric?.sway);
  const shade = new THREE.Color(outfit);
  root.scale.set(width, height, .96 + ((seed >>> 15) % 14) * .006);
  const head = mesh.skeleton.getBoneByName("Head")!;
  const gear=resident?fittedHeadgear(mesh,head):undefined;
  const buttons=visitor||uniform||athlete?undefined:attachButtons(mesh,look.model);
  const pillow=pillowContact(mesh);
  const vision=eyeFrame(mesh,head);
  const teeth=attachTeeth(mesh,head,speech,gait.articulation);
  const lashes=attachLashes(mesh,head,frame,blink,emotions.values,emotions.eyes);
  const optics=ocularCamera(mesh,head,frame);
  const locks=attachLocks(mesh,head,frame,look,visitor,athlete);
  head.scale.set(look.headWidth,look.headHeight,1);
  root.updateMatrixWorld(true);
  const headCentre=head.getWorldPosition(new THREE.Vector3());
  const eyeY=eyeLevel(mesh);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0,.91,0),1.29);
  // A single shared shader program, palette per resident. Keep photographed
  // shadows, seams and print. The atlas has separate skin, cloth, hair and shoe panels.
  const inherited=look.blend>0;
  const material = mesh.material = mesh.material.clone();
  material.normalMap??=neutralNormal;
  const cloth=tailoring(look.model,material,visitor,look.blend>0?look.skin:[look.skin[0]],athlete);
  const tension=visitor?undefined:clothTension(mesh,look.model);
  mesh.onBeforeRender=(_renderer,_scene,camera)=>{
    tension?.update();
    optics.update(camera);
  };
  const drape=new THREE.Vector3(0,0,athlete==="shawn"?1:0);
  const {hue,average,coiled}=hairPigment(look,visitor);
  if(athlete)hue.set(look.hair);
  const fill = {value:.06};
  const street=incidentAtFeet();
  material.onBeforeCompile=(shader)=>{
    Object.assign(shader.uniforms,cloth.uniforms,joints);
    shader.uniforms.uResponse={value:response.state};
    if(tension)Object.assign(shader.uniforms,tension.uniforms);
    if(athlete)shader.uniforms.uDrape={value:drape};
    if(locks.fall)Object.assign(shader.uniforms,locks.fall.uniforms);
    if(locks.pony)shader.uniforms.uTail={value:locks.pony.bend};
    if(vest){
      shader.uniforms.uBind={value:vest.matrix};
      shader.uniforms.uRig={value:vest.rig};
      shader.uniforms.uVest={value:vest.color};
    }
    if(fabric){
      shader.uniforms.uBind={value:fabric.bind};
      shader.uniforms.uForm={value:fabric.shape};
      shader.uniforms.uLag={value:fabric.offset};
    }
    shader.uniforms.uSeed={value:(seed%1777)/1777};
    shader.uniforms.uSewing={value:pattern};
    shader.uniforms.uCut=cut;
    shader.uniforms.uCutBind={value:cutBind};
    shader.uniforms.uWeave={value:weave??neutralNormal};
    shader.uniforms.uDermis={value:dermis??material.normalMap};
    shader.uniforms.uIris={value:new THREE.Color(irisTint(look.skin[0])).lerp(new THREE.Color(irisTint(look.skin[1])),look.blend)};
    shader.uniforms.uOutfit={value:shade};
    shader.uniforms.uVariation={value:look.complexion};
    shader.uniforms.uSkinA={value:a.material.map};
    shader.uniforms.uSkinB={value:b.material.map};
    if(inherited)shader.uniforms.uSkinBlend={value:look.blend};
    shader.uniforms.uPattern={value:look.pattern};
    shader.uniforms.uRoots={value:new THREE.Vector4(hue.r,hue.g,hue.b,average)};
    shader.uniforms.uCoiled={value:coiled};
    shader.uniforms.uHair={value:new THREE.Color(look.hair)};
    shader.uniforms.uAccent={value:new THREE.Color(look.accent)};
    shader.uniforms.uFill=fill;
    shader.uniforms.uStreet={value:street.main};
    shader.uniforms.uSide={value:street.side};
    shader.uniforms.uPart={value:visitor==="coral"?.95:visitor?0:look.model==="journal"?1:
      ["pearl","designer","dawn"].includes(look.model)?.9:["student","broker"].includes(look.model)?.802:0};
    shader.uniforms.uEyes={value:frame};
    shader.uniforms.uMouth={value:mouth};
    shader.uniforms.uBlink=blink;
    shader.uniforms.uSpeech=speech;
    shader.uniforms.uSeat={value:gait.seat};
    shader.uniforms.uArticulation={value:gait.articulation};
    shader.uniforms.uFeeling={value:emotions.values};
    shader.uniforms.uDelight=emotions.delight;
    shader.uniforms.uUpper={value:lashes.rimTop};
    shader.uniforms.uLower={value:lashes.rimBottom};
    shader.uniforms.uEyeView={value:optics.cameraPoint};
    shader.uniforms.uGaze={value:emotions.eyes};
    shader.uniforms.uVergence=emotions.vergence;
    shader.uniforms.uFaceMap={value:detail??a.material.map};
    shader.uniforms.uFaceTile={value:new THREE.Vector2(
      detail?portraitTile(visitor??look.skin[0]):-1,detail?portraitTile(visitor??look.skin[1]):-1
    )};
    shader.vertexShader=`${locks.pony?hairTie:locks.fall?fallShader:""}
      ${frameVertex}
      ${lidTravel}
      ${resident||athlete?loadDeclarations+"uniform float uCut;":"uniform mat4 uCutBind;"}
      uniform vec4 uResponse;
      varying vec3 vRest; varying vec3 vFace;
      ${athlete?"attribute vec4 _kit; varying vec4 vKit; uniform vec3 uDrape;":""}
      ${fabric?"uniform mat4 uBind;uniform vec3 uForm;uniform vec4 uLag;":""}
      uniform float uBlink,uSpeech,uMouth,uPart,uVergence,uDelight;
      uniform vec4 uEyes,uFeeling;
      uniform bool uCoiled;
      uniform vec2 uGaze,uArticulation,uSeat;
    `+shader.vertexShader
    .replace("#include <beginnormal_vertex>",`#include <beginnormal_vertex>
      ${opticalNormal}`)
    .replace("#include <begin_vertex>",`#include <begin_vertex>
      vRest = position;
      ${athlete?"vKit=_kit;":""}
      ${expressionVertex}
      vFace=(transformed-uEyes.xyz)/uEyes.w;
      ${locks.pony?"if(uv.x<.5 && uv.y>.666667)transformed=uEyes.xyz+swayTail(vFace)*uEyes.w;":
        locks.fall?"if(uv.x<.5 && uv.y>.666667)transformed=uEyes.xyz+drapeHair(vFace)*uEyes.w;":""}
      ${fabric?coastVertex:athlete?wind:""}
      ${chestMotion}
    `).replace("#include <skinning_vertex>",`#include <skinning_vertex>
      ${resident?looseHem:""}
      // The trouser or skirt follows the bones until the fabric meets
      // the chair; the forward edge releases progressively over the knee.
      if(uSeat.y>0. && transformed.y<uSeat.x+.016){
        float delta=uSeat.x-transformed.y;
        float seatTop=uSeat.y*(1.-smoothstep(.223,.312,transformed.z))
          *(1.-smoothstep(.167,.228,delta));
        float bulge=.022-min(.022,abs(delta));
        transformed.y+=seatTop*(max(0.,delta)+bulge*bulge/.088-.002);
      }
    `);
    shader.fragmentShader=`${anatomy}
      ${streetSource}
      ${lidTravel}
      uniform vec3 uEyeView;
      uniform vec2 uGaze;
      uniform float uVergence;
      ${textileDeclarations}
      ${athlete?sportswear:""}
      ${tension?loadDeclarations+creaseDeclarations:"uniform mat4 uCutBind;"}
      ${resident?"uniform float uCut;":"const float uCut=0.;"}
      uniform vec3 uOutfit, uHair, uAccent, uIris;
      ${vest?"uniform mat4 uBind; uniform vec2 uRig; uniform vec3 uVest;":""}
      uniform float uVariation, uFill, uPattern;
      ${inherited?"uniform float uSkinBlend;":"const float uSkinBlend=0.;"}
      uniform sampler2D uFabricColor,uSeams;
      ${athlete||visitor?"const vec2 uLoom=vec2(0.);":"uniform vec2 uLoom;"}
      uniform sampler2D uSkinA, uSkinB, uFaceMap, uPlateA, uPlateB;
      uniform vec2 uPortrait;
      uniform vec2 uFaceTile;
      uniform vec4 uEyes,uFeeling;
      uniform float uMouth,uBlink,uSpeech; varying vec3 vFace;
      vec3 faceDetail(vec2 pixels,float tile){
        vec2 origin=vec2(mod(tile,7.),floor(tile/7.));
        return texture2D(uFaceMap,(origin+clamp(pixels,.009,.991))/vec2(7.,4.)).rgb;
      }
      varying vec3 vRest;
    `+shader.fragmentShader
      .replace("#include <map_fragment>",`#include <map_fragment>
        if(vMapUv.y < 0.66666667) {
          if(vMapUv.x < 0.5) {
            if(uSkinBlend>0.) {
              diffuseColor.rgb=mix(texture2D(uSkinA,vMapUv).rgb,texture2D(uSkinB,vMapUv).rgb,uSkinBlend);
            }
            vec2 panel=(vMapUv*vec2(4096.,3072.)-vec2(1504.,800.))/512.;
            vec3 p=(vRest-uEyes.xyz)/uEyes.w;
            vec2 blend=smoothstep(vec2(.01),vec2(.054),min(panel,1.-panel));
            float fidelity=blend.x*blend.y*smoothstep(-1.34,-.55,p.z)*
              (1.-smoothstep(7.,20.,length(vViewPosition)));
            if(uFaceTile.x>=0. && fidelity>.001 && abs(p.y)<2.21){
              vec3 closeUp=faceDetail(panel,uFaceTile.x);
              float sharp=1.-smoothstep(${athlete?"9.,13.":"1.53,3.51"},length(vViewPosition));
              if(uPortrait.x*sharp>.001)
                closeUp=mix(closeUp,texture2D(uPlateA,panel).rgb,sharp*uPortrait.x);
              if(uSkinBlend>0.&&uFaceTile.y>=0.){
                vec3 second=faceDetail(panel,uFaceTile.y);
                if(uPortrait.y*sharp>.001)
                  second=mix(second,texture2D(uPlateB,panel).rgb,sharp*uPortrait.y);
                closeUp=mix(closeUp,second,uSkinBlend);
              }
              diffuseColor.rgb=mix(diffuseColor.rgb,closeUp,fidelity);
            }
            vec2 socket=vec2(abs(vFace.x)-.5,vFace.y);
            float curved=socket.y+.051-.53*socket.x*socket.x-.018*socket.x;
            float lidEdge=exp(-pow(abs(curved)*56.,2.))*(1.-smoothstep(.169,.258,abs(socket.x)));
            diffuseColor.rgb*=1.-.87*lidEdge*uBlink*smoothstep(-.25,-.097,p.z);
            ${complexion}
            float blush=exp(-5.*pow(abs(abs(p.x)-.73),2.)-11.*pow(abs(p.y+.55),2.))*smoothstep(-.5,-.15,p.z);
            diffuseColor.rgb*=vec3(1.,.977,.957)+vec3(.079,-.042,-.033)*blush*(.32+max(uFeeling.x,.0));
            diffuseColor.rgb *= mix(vec3(.87,.81,.78), vec3(1.11,1.09,1.05),uVariation);
          } else {
            clothLayer=true;
            if(uLoom.x>.0){
              vec2 texel=(vMapUv-vec2(.5,0.))*vec2(2.,1.5);
              float amount=uLoom.x*(1.-smoothstep(2.15,5.1,length(vViewPosition)));
              diffuseColor.rgb=mix(diffuseColor.rgb,texture2D(uFabricColor,texel).rgb,amount);
            }
            float lightness = dot(diffuseColor.rgb,vec3(.299,.587,.114));
            float shirt = ${visitor?"1.":"smoothstep(-.078,.09,vRest.y)"};
            float band = sin(vRest.y*105.+7.*uVariation);
            float contrast = uPattern<.5 ? 0. : (uPattern<1.5 ?
              smoothstep(.52,.75,band) : (uPattern<2.5 ? smoothstep(.22,.24,vRest.y) :
              .5*(smoothstep(.7,.96,band)+smoothstep(.7,.96,sin(vRest.x*104.)))));
            contrast*=1.-smoothstep(.014,.049,fwidth(vRest.y));
            vec3 dye=mix(uOutfit,uAccent,contrast*.39);
            vec3 fabric=(lightness+.017)*(vec3(.12)+1.125*dye);
            diffuseColor.rgb=mix(diffuseColor.rgb,fabric,shirt*(.64+.24*uVariation)+.075);
            if(uSkinBlend>0.) diffuseColor.rgb=mix(diffuseColor.rgb,fabric,.48*shirt+.13);
            float collar=dot(diffuseColor.rgb,vec3(.3,.58,.12));
            diffuseColor.rgb=mix(diffuseColor.rgb,vec3(collar),.138)/(1.+.32*collar);
            ${athlete?jersey:""}
            ${resident?`if(uCut>.5){${secondFabric}}`:""}
            ${resident?inkPrint:""}
            ${textileFinish}
            ${vest?jacket:""}
            ${tension?clothRelief:""}
            ${dampThreads}
            ${visitor?"diffuseColor.rgb=mix(dye*(.51+lightness*1.08),diffuseColor.rgb,.24);":""}

          }
        } else if(vMapUv.x < 0.5) {
          ${hairTone}
          diffuseColor.rgb*=1.-.232*uResponse.z-.112*uResponse.y;
        } else if(vMapUv.x<.75){
          diffuseColor.rgb*=vec3(.79)+uAccent*.28;
          ${athlete?`if(vKit.x>.5){
            float rib=cos(248.*vRest.x+127.*vRest.z);
            float stripe=smoothstep(.841,.891,vKit.w)*(1.-smoothstep(.906,.934,vKit.w));
            diffuseColor.rgb=mix(vec3(.72,.74,.737)*(.93+.041*rib),uOutfit,stripe);
          }`:""}
        } else if(vMapUv.x<.875 && vMapUv.y<.83333){
          eyeLayer=true;
          ${cornea}
        } else if(vMapUv.x>=.875){
          // The new face atlas contains individual brow follicles.
          if(uFaceTile.x>=0.)discard;
          diffuseColor.rgb=diffuseColor.rgb*.78+uHair*.42;
        } else {
          // Keep the fine upper lashes clear of the lower waterline.
          if(length(vViewPosition)<2.48||vRest.y<uEyes.y-.011*uEyes.w || diffuseColor.a<.65)discard;
          diffuseColor.rgb=vec3(.042,.024,.018);
        }
      `)
      .replace("#include <roughnessmap_fragment>",`#include <roughnessmap_fragment>
        if(vMapUv.y > .666667) {
          roughnessFactor=vMapUv.x<.5?.682-.223*uResponse.z-.055*uResponse.y:(vMapUv.x<.75?.42:(vMapUv.x<.875&&vMapUv.y<.833?.22:.74));
        }else if(vMapUv.x<.5){
          roughnessFactor=clamp(.588+.039*uVariation-.223*moisture-.128*wetFilm-.237*bead+
            .235*poreGain*(grain.b-.51),.302-.116*wetFilm,.713);
        }else{
          roughnessFactor=textileRoughness;
        }
      `)
      .replace("#include <normal_fragment_maps>",`#include <normal_fragment_maps>\n${surfaceNormal}\n${visitor?"":tensionNormal}\n${dermalNormal}`)
      .replace("#include <lights_physical_pars_fragment>",`#include <lights_physical_pars_fragment>
        ${tissueLighting}`)
      .replace("#include <lights_physical_fragment>",`#include <lights_physical_fragment>
        ${finishResponse}`)
      .replace("#include <lights_fragment_begin>",`#include <lights_fragment_begin>
        ${streetLight}`)
      .replace("#include <aomap_fragment>",`#include <aomap_fragment>
        ${occlusion}`);
  };
  material.customProgramCacheKey=()=>(inherited?"inherited-":"")+(locks.pony?"tied-":locks.fall?"loose-":"")+(athlete?"eden-tennis-v1":visitor?"eden-coast-v3":vest?"eden-port-v4":"eden-wardrobe-v8");
  function dress(duty:Duty,d2:number,time:number,dt:number,selected:boolean,renderer?:THREE.WebGLRenderer,holdPlates=false){
    const type=cutNumber[duty];
    const alt=change?.choose(type>0,d2,time);
    mesh.geometry=alt?.geo??(d2<484||selected&&d2<1600?full:coarse);
    if(alt)pattern.set(2,type===1?2:1,0);
    else pattern.copy(standard);
    cut.value=alt?type:0;
    apron?.update(duty,alt?.geo,d2);
    gear?.update(duty,d2);
    cloth.update(d2,dt,alt?.cut,renderer,holdPlates);
  }
  return {root,mesh,cloth,pillow,dress,drape,response,street,locks,lashes,vision,teeth,speech,buttons,head,full,coarse,gait,fabric,fill,height,blink,emotions,headCentre,eyeY,hips:mesh.skeleton.getBoneByName("Hips")!,
    left:mesh.skeleton.getBoneByName("LeftHandMiddle1")!,right:mesh.skeleton.getBoneByName("RightHandMiddle1")!,
    dispose(){
      material.dispose();
      locks.material.dispose();
      lashes.material.dispose();
      teeth.material.dispose();
      buttons?.mesh.dispose();
      change?.dispose();
      apron?.dispose();
      gear?.dispose();
      cloth.dispose();
      if(full!==initial)full.dispose();
      mesh.skeleton.dispose();
      distant.skeleton.dispose();
    }
  };
}

const position = new THREE.Vector3(), palm = new THREE.Vector3();

function useBody(model:string,visitor?:Visitor) {
  return useGLTF((visitor?"/visitors/"+visitor:"/residents/"+model) + ".glb?v=2",false,true).scene;
}
export function useResidentMaps(){
  const [detail,dermis,weave]=useLoader(THREE.TextureLoader,
    ["/materials/faces.webp?v=2","/materials/dermis.webp?v=2","/materials/textile.webp?v=2"]);
  weave.flipY=false;
  weave.anisotropy=4;
  dermis.wrapS=dermis.wrapT=THREE.RepeatWrapping;
  dermis.flipY=false;
  dermis.anisotropy=4;
  detail.flipY=false;
  detail.colorSpace=THREE.SRGBColorSpace;
  detail.anisotropy=4;
  return [detail,dermis,weave] as const;
}

function Character({appearance,visitor,seatmate,uniform,citizen,task,duty="everyday", watering=false, speed, activity, selected=false,attention,headshot,walker,prepare}:Props) {
  const scene=useBody(appearance.model,visitor);
  const [detail,dermis,weave]=useResidentMaps();
  const first=useBody(appearance.skin[0],visitor),second=useBody(appearance.skin[1],visitor);
  const rig=useMemo(()=>makeRig(scene,appearance,first,second,detail,visitor,uniform,dermis,weave),[scene,appearance,first,second,detail,visitor,uniform,dermis,weave]);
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
    return registerPortrait(appearance,()=>renderPortrait(renderer,appearance,()=>makeRig(scene,appearance,first,second,detail,undefined,undefined,dermis,weave)));
  },[citizen,renderer,appearance,scene,first,second,detail,dermis,weave]);
  const {lights,storm}=useAtmosphere();
  const gardenTool=useRef<THREE.Group>(null);
  const kit=fieldKit(duty);
  const device=useRef<THREE.Group>(null);
  const bag=useRef<THREE.Group>(null);
  const crate=useRef<THREE.Group>(null);
  const cup=useRef<THREE.Group>(null);
  const posture=useRef<THREE.Group>(null);
  const previous=useRef(-1);
  useEffect(()=>()=>rig.dispose(),[rig]);
  useEffect(()=>()=>{seatmate?.()},[seatmate]);
  useFrame(({camera,clock},dt)=>{
    if(walker?.current.dormant)return;
    const time=clock.elapsedTime;
    rig.root.getWorldPosition(position);
    // Move the LOD transition ahead of a scheduled close-up. Render
    // against the real linear HDR target so the resulting shader variants
    // are also the ones the next shot will use.
    const distance=camera.position.distanceToSquared(position);
    const d2=prepare?.current?Math.min(10.52,distance):
      distance<23&&!selected&&!inDetailView(camera,position)?24:distance;
    const since=previous.current<0?.35:time-previous.current;
    if(!selected && since < (d2>5000?.19:d2>1100?.08:d2>420?.042:0))return;
    previous.current=time;
    rig.fill.value=.072+.145*lights;
    const body=walker?.current;
    const actual=body?.activity??activity;
    rig.response.update(since,physicalLoad(actual,speed.current,body),!headshot&&inRain(storm,position,body));
    const exterior=!(body?.indoors||body?.apartment||body?.inHall||body?.deck);
    streetProbe(rig.street,position.x,position.y+1.332-.427*(body?.sitting??0),position.z,exterior?lights:0);
    const reclining=body?.lying??0;
    rig.dress(currentDress(duty,actual,body),d2,time,since,selected,renderer,prepare?.holdPlates);
    rig.mesh.castShadow=d2<2600;

    rig.lashes.visible=d2<11;
    rig.lashes.material.opacity=1-THREE.MathUtils.smoothstep(d2,3.5,11);
    const reading=rig.gait(time,Math.min(.36, Math.max(dt,since)),speed.current/rig.height,actual,selected,attention?.current,body);
    rig.buttons?.update(d2);
    rig.fabric?.update(Math.max(dt,since));
    if(!headshot&&posture.current){
      // Revolve about the pelvis so the head descends onto the pillow
      // while the hips remain in contact with the mattress.
      const h=rig.hips.position.y*rig.height;
      const angle=reclining*Math.PI/2;
      posture.current.rotation.x=-angle;
      posture.current.position.set(0,
        THREE.MathUtils.lerp(h,(body?.seatHeight??.5)+.142,reclining)-Math.cos(angle)*h,Math.sin(angle)*h-(body?.seatId?.startsWith("hotel/")?.065:0)*reclining);
    }
    if(reclining>.84&&posture.current?.parent&&d2<1600){
      rig.pillow(posture.current.parent.matrixWorld,body?.seatHeight??.5,!!body?.seatId?.startsWith("hotel/"),reclining);
    }
    rig.locks.update(d2,since,time,speed.current,body?.yaw??0,reclining);
    if(d2<500||selected){
      const view=rig.vision.update();
      if(body)body.eyeFrame=view;
      const partner=body?.partnerId?livePedestrians.get(body.partnerId):undefined;
      const book=rig.gait.pose.tablet;
      const page=book&&reading>.82&&!partner&&device.current?.parent;
      const neighbor=seatmate?.(view);
      const target=partner?.eyeFrame?.center??((body?.interest??0)>.44?neighbor:undefined);
      const fixation=rig.vision.lookAt(book&&page?page.localToWorld(position.copy(book.line)):target);
      const {meal,sip}=rig.gait.pose;
      rig.emotions.update(time,Math.min(.36,Math.max(dt,since)),actual,speed.current,body,
        attention?.current,fixation,meal*sip,rig.gait.pose.equipment?.lift);
      rig.speech.value=rig.emotions.jaw(rig.speech.value,rig.gait.articulation.x);
    }else{
      seatmate?.();
      if(body)body.eyeFrame=undefined;
      rig.blink.value=reclining;
    }
    rig.teeth.visible=d2<23&&rig.speech.value>.012;
    const box=crate.current;
    if(box?.parent){
      const load=rig.gait.pose.crate;
      box.visible=load>.12&&d2<3200;
      if(box.visible){
        rig.left.getWorldPosition(position);
        rig.right.getWorldPosition(palm);
        box.parent.worldToLocal(box.position.lerpVectors(position,palm,.5));
        box.position.y-=.059;
        box.scale.x=THREE.MathUtils.clamp(position.distanceTo(palm)/.535,.87,1.11);
      }
    }
    const mug=cup.current;
    if(mug?.parent){
      const {meal,sip}=rig.gait.pose;
      mug.visible=actual==="meal"&&meal>.18&&d2<756;
      if(mug.visible)positionCup(mug,rig.right,sip);
    }
    const tablet=device.current;
    if(tablet?.parent){
      const frame=kit?rig.gait.pose.equipment:rig.gait.pose.tablet;
      tablet.visible=d2<784&&actual==="read"&&reading>(kit?.78:.64)&&!!frame;
      if(tablet.visible&&frame){
        tablet.position.copy(frame.center);
        tablet.quaternion.copy(frame.rotation);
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
  },-.31);
  return <>
    <group ref={posture} position={headshot?[0,-rig.headCentre.y-.022,0]:[0,0,0]}>
      <primitive object={rig.root} dispose={null}/>
    </group>
    {walker&&!headshot&&<ContactShade body={walker.current} pads={rig.gait.patches} skeleton={rig.mesh.skeleton} lamps={rig.street.sources}/>}
    {uniform&&createPortal(<HardHat duty={uniform}/>,rig.head)}
    {uniform&&<group ref={crate} visible={false}><FishBox/></group>}
    {citizen&&walker&&<Bedding body={walker.current} seed={appearance.seed} height={rig.height}/>}
    {walker&&task&&<CraftTools task={task} body={walker.current} pose={rig.gait.pose}/>}
    {activity==="meal"&&<group ref={cup} visible={false}><PorcelainCup/></group>}
    {activity==="carry"&&<group ref={bag}>
      <mesh position={[0,-.047,0]} rotation={[0,Math.PI/2,0]}><torusGeometry args={[.078,.006,5,18]}/><meshStandardMaterial color="#785439"/></mesh>
      <mesh position={[0,-.274,0]} castShadow><boxGeometry args={[.166,.347,.309]}/><meshStandardMaterial color="#ceab7a" roughness={.88}/></mesh>
      <mesh position={[.084,-.223,0]} rotation={[0,Math.PI/2,0]}><ringGeometry args={[.047,.057,24]}/><meshStandardMaterial color={appearance.accent}/></mesh>
      <mesh position={[0,-.108,0]}><boxGeometry args={[.144,.004,.286]}/><meshStandardMaterial color="#664934"/></mesh>
    </group>}
    {activity==="tend"&&<group ref={gardenTool} visible={false}><GardenTool water={watering}/></group>}
    {(activity==="read"||uniform==="deck")&&<group ref={device} visible={false}>{kit?<FieldKit pose={rig.gait.pose} kind={kit}/>:<Tablet pose={rig.gait.pose} app={uniform?"cargo":screenFor(duty)}/>}</group>}
  </>;
}

export const Resident=memo(function Resident(props:Props) {
  return <Suspense fallback={null}>
    <Character {...props}/>
  </Suspense>;
});
