import {Scoreboard} from "./Scoreboard";
import {BayNeighbours,OffCourt,watchPlayer} from "./BayNeighbours";
import {playerLook} from "./intent";
import {bayLife} from "./westLife";
import {memo,Suspense,useEffect,useMemo,useRef,useState} from "react";
import {useGLTF} from "@react-three/drei";
import {useFrame} from "@react-three/fiber";
import {COMMUNITY_COURT,type AgentProfile} from "@eden/shared";
import * as THREE from "three";
import {currentLook} from "../../residents";
import {livePedestrians} from "../pedestrians";
import {illustration} from "../anime/casting";
import {useEdenStore} from "../../store";
import {figure} from "../anime/actors";
import {useArt} from "../anime/Illustration";
import {Clubhouse} from "./Clubhouse";
import {Racket,TennisBall} from "./Equipment";
import {createAthlete} from "./pose";
import {court,ballRadius,toCity,type Player} from "./rally";
import {silenceCourt,soundFrame} from "./courtAudio";
import {basketTime,drillBall,nextBall,practicePosition,continuousPlay,practiceTime,release,returnSmile,tableBall} from "./session";
import {contactMap} from "./surfaces";

const {clamp,smoothstep}=THREE.MathUtils;
const {PI}=Math;
const up=new THREE.Vector3(0,1,0);
const actors=["mei","shawn"] as const;
export type ClubSession={players:[AgentProfile,AgentProfile];time:number;active:boolean};
function worldPoint(p:THREE.Vector3,local:boolean){
  if(local)return p.set(COMMUNITY_COURT.x+p.z,COMMUNITY_COURT.y+p.y,COMMUNITY_COURT.z-p.x);
  return toCity(p);
}
function playClock(t:number,club?:ClubSession){
  if(club)return continuousPlay(club.time);
  return bayLife.handoff??practiceTime(bayLife.ready?bayLife.time:t);
}

function Shade({map}:{map:THREE.Texture}){
  return <mesh rotation={[-PI/2,0,0]}>
    <planeGeometry/>
    <meshBasicMaterial transparent opacity={.594} color="#071424" map={map} depthWrite={false}/>
  </mesh>;
}

function Athlete({id,map,club}:{id:Player;map:THREE.Texture;club?:ClubSession}){
  const guest=club?.players[id];
  const look=useMemo(()=>guest?currentLook(guest):playerLook(id,true),[guest,id]);
  const face=guest?illustration(look,guest):id?4:0;
  const name=guest?actors[face&4?1:0]:actors[id];
  const scene=useGLTF("/anime/"+name+".glb",false,true).scene;
  const art=useArt();
  const {rig,body,focus,position}=useMemo(()=>{
    const rig=figure(scene,art,look,face,name,undefined,undefined,true,!guest);
    rig.root.scale.setScalar(1);
    rig.root.name=guest?.name??(id?"Shawn":"Mei");
    return {rig,body:createAthlete(rig.body),focus:new THREE.Vector3(),position:new THREE.Vector3()};
  },[scene,id,art,name,look,face,guest]);
  const racket=useRef<THREE.Group>(null),shadows=useRef<THREE.Group>(null);
  const last=useRef(-1);
  useEffect(()=>()=>rig.dispose(),[rig]);
  useFrame(({camera,clock},delta)=>{
    if(!racket.current||!shadows.current)return;
    const time=clock.elapsedTime;
    const local=!club&&!bayLife.playing?bayLife.players[id]:undefined;
    const resident=guest?livePedestrians.get(guest.id):bayLife.players[id].body;
    rig.root.visible=club?!!(club.active&&resident?.tennis?.playing):bayLife.players[id].sport;
    if(!rig.root.visible){last.current=-1;return}
    const session=playClock(time,club);
    const actor=local?bayLife.carryRacket(id,session):practicePosition(id,session);
    const {p,x,z,yaw,voice,attention,blend}=actor;
    const d2=camera.position.distanceToSquared(worldPoint(position.set(x,1,z),!!club));
    const dt=last.current<0?.3:Math.min(.36,Math.max(delta,time-last.current));
    if(dt<(d2>3400?.117:d2>1764?.053:0))return;
    last.current=time;
    const speed=blend?actor.speed:p.cross*6*p.travel*(1-p.travel)/p.duration;
    rig.root.position.set(x,local?local.body.y-court.y:0,z);
    rig.root.rotation.y=yaw;
    rig.animate(d2,time,dt,speed);
    const effort=(1-blend)*(1-smoothstep(Math.abs(p.phase),.066,.49));
    rig.response.update(dt,.68*(1-blend)+.42*effort+.11*speed,!!art.u.rain.value&&x>-7);
    body.recover(actor,session,racket.current,rig.gait,dt);
    rig.shadow.update(d2);
    if(d2<530){
      const view=rig.vision.update();
      if(resident){resident.eyeFrame=view;resident.eyeY=resident.headY=rig.headY}
      const gaze=rig.vision.lookAt(worldPoint(focus.copy(body.eyes),!!club));
      rig.emotions.update(time,dt,attention?"talk":"idle",speed,
        {effort:.606*effort,energy:75,mood:74+21*attention,speaking:voice,interest:attention*(id?1:.642),
          responseSmile:returnSmile(id,session.rest)},undefined,gaze);
      rig.emotions.blink.value*=Math.max(blend,smoothstep(Math.abs(p.phase),.14,.36));
      rig.speech.value=rig.emotions.jaw(rig.speech.value,rig.gait.articulation.x)*blend+.091*effort;
      if(!blend)rig.gait.articulation.set(0,0);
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
  return <primitive object={rig.root} onClick={(event:import("@react-three/fiber").ThreeEvent<MouseEvent>)=>{
    const state=useEdenStore.getState();
    if(state.cameraMode==="first_person")return;
    if(!rig.root.visible)return;
    if(guest){event.stopPropagation();state.selectAgent(guest.id,true);return;}
    event.stopPropagation();
    watchPlayer(id);
  }}>
    <group ref={racket}><Racket shawn={!!id}/></group>
    <group ref={shadows}><Shade map={map}/><Shade map={map}/><Shade map={map}/></group>
  </primitive>;
}

export function Practice({club}:{club?:ClubSession}){
  const ball=useRef<THREE.Group>(null),shade=useRef<THREE.Group>(null);
  const spare=useRef<THREE.Group>(null);
  const blur=useRef<THREE.Mesh>(null);
  const path=useMemo(()=>new THREE.Vector3(),[]);
  const map=useMemo(contactMap,[]);
  const right=useMemo(()=>new THREE.Vector3(),[]);
  const last=useRef(-1);
  useEffect(()=>()=>map.dispose(),[map]);
  useFrame(({camera,clock})=>{
    const trace=blur.current;
    if(!ball.current||!shade.current||!spare.current||!trace)return;
    trace.visible=false;
    const time=clock.elapsedTime;
    const session=playClock(time,club);
    const active=club?club.active:bayLife.playing||!!bayLife.handoff;
    const {rest}=session;
    if(!active){
      ball.current.visible=shade.current.visible=spare.current.visible=false;
      last.current=-1;
      return;
    }
    if(!club&&bayLife.playing)soundFrame(last.current,bayLife.time,camera.position,right.set(1,0,0).applyQuaternion(camera.quaternion));
    const now=club?club.time:bayLife.time;
    const dt=now-last.current;
    last.current=now;
    const visible=ball.current.visible;
    path.copy(ball.current.position);
    ball.current.visible=shade.current.visible=true;
    const p=drillBall(ball.current.position,session);
    if(session.match){
      spare.current.visible=false;
      ball.current.visible=shade.current.visible=p.y>=0;
    }else if(rest>basketTime){
      nextBall(p,rest,practicePosition(0,session));
      spare.current.visible=false;
    }else{
      spare.current.position.copy(tableBall);
      spare.current.visible=true;
    }
    // One short exposure of the moving felt. Read actual travel so a
    // paused clock, camera cut, serve reset or missed frame leaves no line.
    if(session.match&&visible&&ball.current.visible&&dt>0&&dt<.055){
      const speed=path.sub(p).length()/dt;
      if(speed>8&&speed<40){
        const length=Math.min(.54,speed*.02);
        path.normalize();
        trace.position.copy(p).addScaledVector(path,.5*length);
        trace.quaternion.setFromUnitVectors(up,path);
        trace.scale.y=length;
        trace.visible=true;
      }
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
    <Athlete id={0} map={map} club={club}/><Athlete id={1} map={map} club={club}/>
    <mesh ref={blur} visible={false}>
      <coneGeometry args={[ballRadius*.83,1,10]}/>
      <meshBasicMaterial color="#eeff89" transparent opacity={.31} depthWrite={false} toneMapped={false}/>
    </mesh>
    <group ref={spare}><TennisBall/></group>
    <group ref={ball}><TennisBall/></group><group ref={shade}><Shade map={map}/></group>
  </>;
}

export const TennisClub=memo(function TennisClub(){
  const touring=useEdenStore(s=>s.cameraMode==="tour"&&s.scenicView==="tennis");
  const districtTour=useEdenStore(s=>s.cameraMode==="tour"&&(s.scenicView==="metro"||s.scenicView==="west"||s.scenicView==="canal"));
  const [near,setNear]=useState(false);
  useEffect(()=>touring?silenceCourt:undefined,[touring]);
  useFrame(({camera},dt)=>{
    const {x,y,z}=camera.position;
    const {snapshot,simSpeed,gamePhase}=useEdenStore.getState();
    const now=snapshot?.timestamp;
    if(snapshot&&now!=null)bayLife.tick(now,gamePhase==="playing"&&simSpeed>0?dt:0,snapshot.cityState.activeWeather);
    const next=!districtTour&&(x-court.x)**2+y*y+(z-court.z)**2<(near?13225:9409);
    if(next!==near)setNear(next);
  },-1.41);
  const active=!districtTour&&(near||touring);
  return <>
    <group position={[court.x,court.y,court.z]} rotation={[0,PI/2,0]} name="希望网球场">
      <Clubhouse distant={districtTour}/>
      {!districtTour&&<Scoreboard/>}
      {active&&<Suspense fallback={null}><Practice/></Suspense>}
    </group>
    <BayNeighbours/>
    {active&&<OffCourt/>}
  </>;
});
