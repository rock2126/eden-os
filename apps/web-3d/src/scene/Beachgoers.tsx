import {useEffect,useMemo,useRef} from "react";
import {useFrame} from "@react-three/fiber";
import * as THREE from "three";
import {residentSeed,wardrobe} from "@eden/shared";
import {coastWardrobe,type Visitor} from "./coastMotion";
import {livePedestrians,makePose,turn} from "./pedestrians";
import {makeTracks,SandTracks,type Tracks} from "./SandTracks";
import {Resident} from "./Resident";
import {beachHeight} from "./terrain";
import {useAtmosphere} from "./Atmosphere";
import {useEdenStore} from "../store";

const {clamp,smoothstep}=THREE.MathUtils;
const tau=Math.PI*2;

// Walk clear of the loungers, the pier and each other. Offsets are along
// the normal of the same trail so the two friends stay abreast on a turn.
export function shoreTrail(visitor:Visitor){
  const friends=visitor==="maris"||visitor==="dune";
  const lane=friends?(visitor==="maris"?-.557:.557):0;
  const [west,east,depth,radius]=friends?[-18.4,-1.8,45.558,1.712]:
    visitor==="coral"?[13.48,26.24,45.58,2.132]:[-32.2,-24.5,45.19,1.99];
  const span=east-west;
  const lap=2*span+tau*radius;
  const start=friends?4.8:visitor==="coral"?span+radius*Math.PI+1:1.36;
  const speed=friends?1.119:visitor==="coral"?.923:1.273;
  const out=new THREE.Vector3();
  function sample(dist:number){
    const u=(dist+start)%lap;
    const returning=u>span+Math.PI*radius;
    const s=returning?u-span-Math.PI*radius:u;
    const a=(returning?Math.PI:0)+clamp((s-span)/radius,0,Math.PI);
    const xx=returning?east-Math.min(span,s):west+Math.min(span,s);
    const x=xx+(radius+lane)*Math.sin(a);
    const z=depth-(radius+lane)*Math.cos(a)+.314*Math.sin(x*.35);
    return out.set(x,beachHeight(x,z),z);
  }
  return {sample,lap,speed,friends,lane};
}

function Guest({visitor,tracks}:{visitor:Visitor;tracks:Tracks}){
  const params=coastWardrobe[visitor],id="visitor/"+visitor;
  const group=useRef<THREE.Group>(null);
  const speed=useRef(0),attention=useRef<number>();
  const look=useMemo(()=>{
    const {suit,trim,hair,skin}=params;
    return {...wardrobe(residentSeed(id),skin,suit,trim),hair,pattern:0,complexion:.42};
  },[params,id]);
  const trail=useMemo(()=>shoreTrail(visitor),[visitor]);
  const state=useMemo(()=>{
    const start=trail.sample(0);
    const p=makePose(start,0);
    p.groundAt=beachHeight;
    p.onPlant=tracks.plant;
    p.mood=86;
    p.energy=83;
    p.y=start.y;
    const next=trail.sample(.01);
    p.yaw=Math.atan2(next.x-p.x,next.z-p.z);
    return {current:p,travel:0,elapsed:0,dwell:0,restAt:trail.friends?10.96:6.73};
  },[trail,tracks]);
  useEffect(()=>{
    livePedestrians.set(id,state.current);
    return ()=>{livePedestrians.delete(id);};
  },[id,state]);

  useFrame((_,delta)=>{
    const node=group.current;
    if(!node)return;
    const dt=useEdenStore.getState().simSpeed>0?Math.min(delta,.066):0;
    const t=state.elapsed+=dt;
    const b=state.current;
    const remain=state.restAt-state.travel;
    const moving=remain>.006;
    if(!moving){
      state.dwell+=dt;
      if(state.dwell>(trail.friends?6.27:8.13)){
        state.restAt+=trail.lap;
        state.dwell=0;
      }
    }
    const step=Math.min(remain,dt*trail.speed*Math.min(1,Math.sqrt(Math.max(0,remain)*2.16)));
    state.travel+=step;
    const at=trail.sample(state.travel);
    const travel=Math.hypot(b.x-at.x,b.z-at.z);
    b.x=at.x;b.y=at.y;b.z=at.z;
    b.clock=t;
    speed.current=b.speed=dt>0?travel/dt:0;
    const next=trail.sample(state.travel+.129);
    const direction=Math.atan2(next.x-b.x,next.z-b.z);
    const sign=trail.lane>0?-1:1;
    const toward=trail.friends?direction-sign*Math.PI/2:0;
    const rested=smoothstep(state.dwell,0,1.29);
    b.yaw=turn(b.yaw,direction+(toward-direction)*rested,dt*7.19);
    const talk=trail.friends&&!moving;
    b.partnerId=talk?"visitor/"+(visitor==="maris"?"dune":"maris"):undefined;
    b.activity=talk?"talk":"idle";
    b.looking=trail.friends?sign*(-.263-.28*Math.sin(.82*t)):Math.sin(.78*t)*.243;
    b.interest=ready(t,trail.friends);
    b.speaking=talk?smoothstep(Math.sin(1.05*state.dwell)*sign,.056,.417):0;
    b.nod=talk?(1-b.speaking)*Math.sin(t*4.13)*.7:0;
    attention.current=talk?toward-b.yaw:undefined;
    node.position.set(b.x,b.y+.001,b.z);
    node.rotation.y=b.yaw;
  },-1);
  return <group ref={group} name={id}>
    <Resident visitor={visitor} appearance={look} speed={speed} activity="idle" walker={state} attention={attention}/>
  </group>;
}
function ready(t:number,chat:boolean){
  return chat?.63+.19*Math.sin(1.44*t):.41;
}
export function Beachgoers(){
  const {night,storm}=useAtmosphere();
  const tracks=useMemo(makeTracks,[night,storm]);
  if(night||storm)return null;
  return <><SandTracks tracks={tracks}/>{(Object.keys(coastWardrobe) as Visitor[]).map(v=><Guest key={v} visitor={v} tracks={tracks}/>)}</>;
}
