import {memo,Suspense,useEffect,useMemo,useRef,useState} from "react";
import {useGLTF} from "@react-three/drei";
import {createPortal,useFrame,useThree} from "@react-three/fiber";
import {wardrobe,type ResidentAppearance} from "@eden/shared";
import * as THREE from "three";
import {useEdenStore} from "../../store";
import {useAtmosphere} from "../Atmosphere";
import {makeRig,useResidentMaps} from "../Resident";
import {Clubhouse} from "./Clubhouse";
import {Racket,SportCap,TennisBall} from "./Equipment";
import {createAthlete} from "./pose";
import {court,ballRadius,toCity,type Player} from "./rally";
import {silenceCourt,soundFrame} from "./courtAudio";
import {basketTime,drillBall,nextBall,practicePosition,practiceTime,release,returnSmile,tableBall} from "./session";
import {contactMap} from "./surfaces";

const {clamp,smoothstep}=THREE.MathUtils;
const {PI}=Math;
const actors=["mei","shawn"] as const;

function lookFor(id:Player):ResidentAppearance{
  const kit=id?wardrobe(3307117,"fern","#216a76","#ebe5d9"):
    wardrobe(8075268,"artist","#acafb2","#252228");
  return {...kit,height:1,width:1,headHeight:1,headWidth:1,
    complexion:id?.431:.654,pattern:0,hair:id?"#2a1f1e":"#1d171a"};
}

function Shade({map}:{map:THREE.Texture}){
  return <mesh rotation={[-PI/2,0,0]}>
    <planeGeometry/>
    <meshBasicMaterial transparent opacity={.594} color="#071424" map={map} depthWrite={false}/>
  </mesh>;
}

function Athlete({id,map}:{id:Player;map:THREE.Texture}){
  const name=actors[id];
  const scene=useGLTF("/tennis/"+name+".glb",false,true).scene;
  const [detail,dermis,weave]=useResidentMaps();
  const {lights,storm}=useAtmosphere();
  const {rig,body,focus,position}=useMemo(()=>{
    const rig=makeRig(scene,lookFor(id),scene,scene,detail,undefined,undefined,dermis,weave,name);
    rig.root.scale.setScalar(1);
    rig.root.name=id?"Shawn":"Mei";
    return {rig,body:createAthlete(rig.mesh),focus:new THREE.Vector3(),position:new THREE.Vector3()};
  },[scene,id,detail,dermis,weave,name]);
  const racket=useRef<THREE.Group>(null),shadows=useRef<THREE.Group>(null);
  const last=useRef(-1);
  useEffect(()=>()=>rig.dispose(),[rig]);
  useFrame(({camera,clock},delta)=>{
    if(!racket.current||!shadows.current)return;
    const time=clock.elapsedTime;
    const session=practiceTime(time);
    const actor=practicePosition(id,session);
    const {p,x,z,yaw,voice,attention,blend}=actor;
    const d2=camera.position.distanceToSquared(toCity(position.set(x,1,z)));
    const dt=last.current<0?.3:Math.min(.36,Math.max(delta,time-last.current));
    if(dt<(d2>3400?.117:d2>1764?.053:0))return;
    last.current=time;
    const speed=blend?actor.speed:p.cross*6*p.weight*(1-p.weight)/(p.since+p.until-.393);
    rig.root.position.set(x,0,z);
    rig.root.rotation.y=yaw;
    rig.mesh.geometry=d2<751?rig.full:rig.coarse;
    rig.fill.value=.09+.138*lights;
    const effort=(1-blend)*(1-smoothstep(Math.abs(p.phase),.066,.49));
    // The back of the changeover bench is under the cantilevered canopy.
    rig.response.update(dt,Math.min(1,.65*(1-blend)+.58*effort+.153*speed),
      storm&&x>-7.019);
    rig.cloth.update(d2,dt);
    rig.lashes.visible=d2<12;
    rig.lashes.material.opacity=1-smoothstep(d2,3.78,12);
    body.recover(actor,session,racket.current,rig.gait,dt);
    const twist=(1-blend)*Math.tanh(5*rig.hips.rotation.y);
    rig.drape.x=THREE.MathUtils.damp(rig.drape.x,twist,8,dt);
    rig.drape.y=THREE.MathUtils.damp(rig.drape.y,Math.min(speed,3),7,dt);
    rig.locks.update(d2,dt,time,speed,rig.head.rotation.y);
    if(d2<530){
      rig.vision.update();
      const gaze=rig.vision.lookAt(toCity(focus.copy(body.eyes)));
      rig.emotions.update(time,dt,attention?"talk":"idle",speed,
        {effort:.606*effort,energy:75,mood:74+21*attention,speaking:voice,interest:attention*(id?1:.642),
          responseSmile:returnSmile(id,session.rest)},undefined,gaze);
      rig.blink.value*=Math.max(blend,smoothstep(Math.abs(p.phase),.14,.36));
      rig.speech.value=rig.emotions.jaw(rig.speech.value,rig.gait.articulation.x)*blend+.091*effort;
      if(!blend)rig.gait.articulation.set(0,0);
      rig.teeth.visible=d2<21&&rig.speech.value>.012;
    }
    const pads=shadows.current.children;
    for(let i=0;i<2;i++){
      const foot=i?body.footL:body.footR;
      pads[i].position.set(foot.x,.0025,foot.z+.05);
      pads[i].scale.set(.279,.44,1);
      (pads[i] as THREE.Mesh<THREE.PlaneGeometry,THREE.MeshBasicMaterial>).material.opacity=
        clamp(.858-3.38*foot.y,.119,.689);
    }
    pads[2].position.set(0,.002,0);
    pads[2].scale.set(1.178,1.027,1);
    (pads[2] as THREE.Mesh<THREE.PlaneGeometry,THREE.MeshBasicMaterial>).material.opacity=.29;
  },-.32);
  return <primitive object={rig.root}>
    <group ref={racket}><Racket shawn={!!id}/></group>
    <group ref={shadows}><Shade map={map}/><Shade map={map}/><Shade map={map}/></group>
    {!id&&createPortal(<SportCap/>,rig.head)}
  </primitive>;
}

function Practice(){
  const ball=useRef<THREE.Group>(null),shade=useRef<THREE.Group>(null);
  const spare=useRef<THREE.Group>(null);
  const map=useMemo(contactMap,[]);
  const right=useMemo(()=>new THREE.Vector3(),[]);
  const last=useRef(-1);
  useEffect(()=>()=>map.dispose(),[map]);
  useFrame(({camera,clock})=>{
    if(!ball.current||!shade.current||!spare.current)return;
    const time=clock.elapsedTime;
    const session=practiceTime(time);
    soundFrame(last.current,time,camera.position,right.set(1,0,0).applyQuaternion(camera.quaternion));
    last.current=time;
    const {rest}=session;
    const p=drillBall(ball.current.position,session);
    if(rest>basketTime){
      nextBall(p,rest,practicePosition(0,session));
      spare.current.visible=false;
    }else{
      spare.current.position.copy(tableBall);
      spare.current.visible=true;
    }
    ball.current.rotation.x=rest>basketTime&&rest<release?rest*.93:time*57.2;
    ball.current.rotation.z=rest>basketTime&&rest<release?.6:12.5*time;
    shade.current.position.set(p.x,.004,p.z);
    const h=p.y-ballRadius;
    shade.current.scale.setScalar(.153+.118*h);
    const pad=shade.current.children[0] as THREE.Mesh<THREE.PlaneGeometry,THREE.MeshBasicMaterial>;
    pad.material.opacity=.73/(1+3.557*h);
  });
  return <>
    <Athlete id={0} map={map}/><Athlete id={1} map={map}/>
    <group ref={spare}><TennisBall/></group>
    <group ref={ball}><TennisBall/></group><group ref={shade}><Shade map={map}/></group>
  </>;
}

// Each bank points into its own half. The bracket, emitter and target
// share the court transform. A narrow shadow frustum resolves the shoe,
// leg, racket and visor silhouettes even after the sunlight leaves.
function Floodlight({end,power}:{end:number;power:number}){
  const compact=useThree(state=>state.size.width<768);
  const target=useMemo(()=>{
    const focus=new THREE.Object3D();
    focus.position.set(0,0,end*9.05);
    return focus;
  },[end]);
  return <>
    <primitive object={target}/>
    <spotLight position={[end*9.747,8.053,end*12.963]} target={target}
      castShadow={!compact} shadow-mapSize-width={1024} shadow-mapSize-height={1024}
      shadow-camera-near={2.8} shadow-bias={-.00019} shadow-normalBias={.009}
      angle={.83} penumbra={.54} color="#fff4e6" intensity={power*394} decay={2} distance={27.8}/>
  </>;
}

export const TennisClub=memo(function TennisClub(){
  const touring=useEdenStore(s=>s.cameraMode==="tour"&&s.scenicView==="tennis");
  const districtTour=useEdenStore(s=>s.cameraMode==="tour"&&(s.scenicView==="metro"||s.scenicView==="west"||s.scenicView==="canal"));
  const [near,setNear]=useState(false);
  useEffect(()=>touring?silenceCourt:undefined,[touring]);
  const {lights}=useAtmosphere();
  useFrame(({camera})=>{
    const {x,y,z}=camera.position;
    const next=!districtTour&&(x-court.x)**2+y*y+(z-court.z)**2<(near?13225:9409);
    if(next!==near)setNear(next);
  });
  return <group position={[court.x,court.y,court.z]} rotation={[0,PI/2,0]} name="西湾网球场">
    <Clubhouse distant={districtTour}/>
    {!districtTour&&(near||touring)&&<>
      <Suspense fallback={null}><Practice/></Suspense>
      {/* The train and harbour tours stay clear of both light cones. Keeping this rig
          out of the train view avoids relinking every lit material twice
          when the camera crosses the neighbouring block. */}
      {lights>.31&&[-1,1].map(k=><Floodlight key={k} end={k} power={lights}/>)}
    </>}
  </group>;
});
