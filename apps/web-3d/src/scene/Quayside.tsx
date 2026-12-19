import {Surface} from "./Surface";
import {memo,useEffect,useMemo,useRef} from "react";
import {useFrame} from "@react-three/fiber";
import * as THREE from "three";
import {FISH_PIER as pier,TRAWLER,wardrobe,type ResidentModel} from "@eden/shared";
import {FishBox} from "./DockGear";
import {useEdenStore} from "../store";
import {MeshBuilder,randomStream,type XYZ} from "./geometry";
import {useCityTextures} from "./cityTextures";
import {fishingTrip as boat,deckPoint} from "./seamanship";
import {getGroundHeight} from "./worldPhysics";
import {Resident} from "./Resident";
import {distance,makePose,livePedestrians,turn,takeStep,type Walkways} from "./pedestrians";
import type {Activity} from "./residentMotion";

const {smoothstep,lerp}=THREE.MathUtils;
const cream="#ece0c8",iron="#4b5250",rubber="#1c2121",red="#be431e",yellow="#e6aa37",wood="#c99e71";
const iceShed={x:-35.617,z:37.69};
const shelf=[pier.x+.63,pier.deck+.936,46.849] as const;
const pallets=[[-52.174,35.14],[-50.415,38.944],[-47.36,36.927],[-59.976,37.87]];
function pierDetails(){
  const metal=new MeshBuilder(),oak=new MeshBuilder(),yard=new MeshBuilder();
  const rng=randomStream(318);
  const x=pier.x,y=pier.deck;
  const step=(pier.end-40.752)/36;
  for(let i=0;i<36;i++){
    const z=40.752+(i+.5)*step;
    oak.box([x,y-.054,z],[pier.width,.108,step-.006],i%3===0?"#bd9367":"#d7ad7e");
    for(const s of [-1,1])metal.box([x+s*.972,y+.002,z],[.032,.004,.032],iron);
  }
  for(const s of [-1,1]){
    oak.box([x+s*.896,y-.199,45.07],[.183,.212,8.688],wood);
    for(let j=0;j<5;j++){
      const z=41.362+j*1.831;
      oak.beam([x+s*1.021,-3.15,z],[x+s*1.021,y-.092,z],.099,"#685347");
      if(s===1&&j===2)continue;
      metal.beam([x+s*1.019,y-.086,z],[x+s*1.019,y+.27,z],.066,rubber);
      metal.beam([x+s*1.019,y+.25,z],[x+s*1.019,y+.28,z],.106,iron);
    }
  }
  for(const [cx,cz] of [...pallets,[shelf[0],shelf[2]]]){
    const table=cz>44;
    const h=table?shelf[1]-.107:.759;
    for(const a of [-1,1])for(const b of [-1,1])metal.box([cx+a*.289,h*.5-.022,cz+b*.328],[.048,h+.053,.048],iron);
    oak.box([cx,h-.043,cz],[.728,.086,.872],wood);
    if(!table){
      for(let layer=0;layer<2;layer++)for(let j=0;j<2;j++){
        const pos:XYZ=[cx+(j-.5)*.337,h+.119+layer*.245,cz+.12];
        yard.box(pos,[.308,.238,.494],rng()<.5?"#ca955e":"#b78b5e");
        yard.box([pos[0],pos[1]+.119,pos[2]],[.064,.006,.488],"#f3c78b");
        yard.box([pos[0],pos[1]+.041,pos[2]-.251],[.153,.079,.008],cream);
      }
    }
  }
  // A covered ice house with open slats, stainless scale and sorting tubs.
  const {x:cx,z:cz}=iceShed;
  for(const a of [-1,1])for(const b of [-1,1]){
    metal.box([cx+a*1.144,1.304,cz+b*.797],[.112,2.71,.112],iron);
  }
  for(let j=0;j<14;j++)oak.box([cx,.131+j*.179,cz-.806],[2.289,.15,.062],wood);
  for(let j=0;j<11;j++)yard.box([cx+(j-5)*.273,2.65,cz],[.272,.071,2.244],j%2?cream:"#287977",[.088,0,0]);
  metal.box([cx,.382,cz+.24],[2.326,.869,.953],"#758480");
  metal.box([cx,.861,cz+.241],[2.395,.105,1],"#bbc5c3");
  metal.box([cx-.665,1.093,cz+.133],[.496,.354,.536],"#315361");
  metal.box([cx-.665,1.271,cz+.133],[.494,.024,.542],cream);
  metal.box([cx-.665,1.115,cz+.413],[.347,.111,.012],rubber);
  for(let i=0;i<16;i++){
    const fx=-61.41+i*1.76;
    for(const z of [40.631,33.87])metal.box([fx,-.042,z],[1.141,.012,.089],yellow);
  }
  for(const [px,pz] of [[-40.767,39.843],[-48.971,38.781],[-61.117,34.169],[-42.364,33.794]]){
    metal.box([px,-.027,pz],[.358,.061,.358],rubber);
    for(let i=0;i<5;i++)yard.beam([px,.011+i*.093,pz],[px,.104+i*.093,pz],.145-i*.022,i%2?cream:red);
  }
  return {metal:metal.build(),oak:oak.build(),yard:yard.build()};
}

export const Pier=memo(function Pier(){
  const t=useCityTextures();
  const g=useMemo(pierDetails,[]);
  return <>
    <mesh geometry={g.metal} castShadow receiveShadow>
      <Surface kind="enamel" metalness={.43} roughness={.526}/>
    </mesh>
    <mesh geometry={g.oak} castShadow receiveShadow>
      <Surface kind="boards" roughness={.54} color="#a9917d"/>
    </mesh>
    <mesh geometry={g.yard} castShadow receiveShadow><Surface kind="cement" roughness={.739}/></mesh>
    <mesh position={[-36,-.654,37]} receiveShadow castShadow><boxGeometry args={[4,1.202,8]}/>
      <Surface kind="cement" vertexColors={false} color="#92928b"/>
    </mesh>
    <mesh position={[-36,-.049,37]} rotation-x={-Math.PI/2} receiveShadow><planeGeometry args={[4,8]}/>
      <meshStandardMaterial map={t.sidewalk} normalMap={t.sidewalkNormal}/>
    </mesh>
    {[-.12,.578].map(x=><group key={x} position={[iceShed.x+x,1.019,iceShed.z+.247]}><FishBox/></group>)}
  </>;
});

type Task=[number,number,number,Activity,number,Activity?];
interface Round {name:string;model:ResidentModel;tasks:Task[]}
const work:Round[]=[
  {name:"转运",model:"maker",tasks:[
    [-51.598,35.95,-2.483,"craft",2.2],
    [-50.518,37.994,.141,"craft",2.95,"crate"],
    [-51.738,36.746,Math.PI,"read",2.871],
  ]},
  {name:"指挥",model:"harbor",tasks:[
    [-44.935,37.161,.057,"signal",6.1],
    [-46.539,37.181,-1.804,"read",3.173],
    [-44.969,38.848,0,"signal",4.81],
    [-43.269,37.044,1.45,"read",5.28]
  ]},
  {name:"验货",model:"architect",tasks:[
    [-59.141,37.847,-Math.PI/2,"read",4.25],
    [-54.875,37.671,0,"signal",7.59],
    [-56.651,39.847,0,"read",3.57],
    [-54.97,36.397,-1.69,"craft",2.481],
  ]}
];

// Local staff and registered residents use the same turns, queues, route
// graph, collision checks, ground samples and full skeleton animation.
function Porter({route,index,layout}:{route:Round;index:number;layout:Walkways}){
  const node=useRef<THREE.Group>(null);
  const speed=useRef(0);
  const look=useMemo(()=>wardrobe(54527+index*51,route.model,"#db7331","#e3bc68"),[route,index]);
  const id="port/"+route.name;
  const task=useMemo(()=>{
    const [x,z,yaw]=route.tasks[0];
    const b=makePose({x,z},yaw);
    b.groundAt=getGroundHeight;b.energy=76;b.mood=73;
    return {current:b,stop:0,path:[] as {x:number;z:number}[],dwell:.78+index};
  },[route,index]);
  useEffect(()=>{
    livePedestrians.set(id,task.current);
    return ()=>{livePedestrians.delete(id);};
  },[id,task]);
  useFrame(({clock},delta)=>{
    const dt=useEdenStore.getState().simSpeed>0?Math.min(.066,delta):0;
    const b=task.current,t=clock.elapsedTime;
    if(!node.current)return;
    const [, ,angle,action,dwell,carry]=route.tasks[task.stop];
    if(task.path.length){
      b.activity=carry??"idle";
      takeStep(b,task.path,carry?1.039:1.271,dt,layout,t);
      if(!task.path.length)task.dwell=dwell;
    }else{
      b.clock=t;b.speed=0;
      b.yaw=turn(b.yaw,angle,dt*4.36);
      b.activity=action;
      b.looking=.214*Math.sin(t*1.83);
      if((task.dwell-=dt)<=0){
        task.stop=(task.stop+1)%route.tasks.length;
        const [x,z]=route.tasks[task.stop];
        task.path=layout.route(b,{x,z});
      }
    }
    speed.current=b.speed;
    b.y=getGroundHeight(b.x,b.z);
    node.current.position.set(b.x,b.y+.003,b.z);
    node.current.rotation.y=b.yaw;
  },-1);
  return <group ref={node} name={id}>
    <Resident uniform="quay" appearance={look} walker={task} speed={speed} activity="idle"/>
  </group>;
}

const craneArm=new THREE.Vector3(),lifted=new THREE.Vector3();
const fishLine=new THREE.Vector3();
const up=new THREE.Vector3(0,1,0);
function bond(node:THREE.Mesh,a:THREE.Vector3,b:THREE.Vector3){
  node.position.lerpVectors(a,b,.5);
  node.scale.y=a.distanceTo(b);
  node.quaternion.setFromUnitVectors(up,fishLine.subVectors(b,a).normalize());
}

function Receiver(){
  const boom=useRef<THREE.Mesh>(null),cable=useRef<THREE.Mesh>(null);
  const load=useRef<THREE.Group>(null),worker=useRef<THREE.Group>(null);
  const speed=useRef(0);
  const look=useMemo(()=>wardrobe(52179,"fern","#358493",cream),[]);
  const task=useMemo(()=>({current:makePose({x:pier.x,z:42},Math.PI),first:true}),[]);
  const swivel=useMemo(()=>new THREE.Vector3(pier.x+.616,2.861,shelf[2]+.69),[]);
  useEffect(()=>{
    livePedestrians.set("port/receiver",task.current);
    return ()=>{livePedestrians.delete("port/receiver");};
  },[task]);

  useFrame(({clock},dt)=>{
    if(!boom.current||!cable.current||!load.current||!worker.current)return;
    const t=boat.elapsed;
    // A deck winch passes one crate to the landing shelf. The receiver
    // waits for the cable to clear before gripping it with both hands.
    const motion=smoothstep(t,120.8,124.83);
    const show=t>117.37&&t<127.71;
    const transfer=show?1-motion:0;
    const pick=deckPoint(boat.boat,.721,-2.135,TRAWLER.deck+.453);
    lifted.set(lerp(shelf[0],pick.x,transfer),lerp(shelf[1],pick.y,transfer),
      lerp(shelf[2],pick.z,transfer));
    lifted.y+=show?1.021*(smoothstep(t,117.37,120.8)-smoothstep(t,124.83,127.18)):0;
    const extend=smoothstep(t,115,117.37)*(1-smoothstep(t,120.8,124.83));
    craneArm.set(lerp(shelf[0],pick.x,extend),3.31,lerp(shelf[2],pick.z,extend));
    bond(boom.current,swivel,craneArm);
    load.current.position.copy(lifted);
    load.current.visible=show;
    if(!show)lifted.copy(craneArm).addScaledVector(up,-.472);
    else lifted.y+=.082;
    bond(cable.current,craneArm,lifted);

    const b=task.current;
    // The left side of the pier stays clear of the embarkation point.
    const moving=1-smoothstep(t,100,112);
    const walk=t>127.71?.255*smoothstep(t,128.6,131.99):t<9?.255+.745*smoothstep(t,0,8.76):moving;
    const z=lerp(shelf[2],38.914,walk);
    const grip=1-smoothstep(walk,0,.127);
    const x=lerp(lerp(pier.x-.293,-36.663,smoothstep(walk,.749,1)),shelf[0]-.448,grip);
    const delta=task.first?0:distance(b,{x,z});
    task.first=false;
    b.clock=clock.elapsedTime;
    b.activity=t>127.64||t<9.14?"crate":t>=112?"signal":t>=100?"idle":
      t%14<7?"craft":"read";
    b.speed=speed.current=dt>0?Math.min(delta/dt,1.78):0;
    const aim=delta>.0009?Math.atan2(x-b.x,z-b.z):z>45?Math.PI/2:2.317;
    b.yaw=turn(b.yaw,aim,dt*5.282);
    b.x=x;b.z=z;b.y=getGroundHeight(x,z);
    b.groundAt=getGroundHeight;
    worker.current.position.set(x,b.y+.004,z);
    worker.current.rotation.y=b.yaw;
  },-1);
  return <group>
    <mesh position={[swivel.x,1.4,swivel.z]} castShadow>
      <cylinderGeometry args={[.079,.127,2.97,9]}/><meshStandardMaterial color={iron} metalness={.428}/>
    </mesh>
    <mesh ref={boom} castShadow><boxGeometry args={[.103,1,.112]}/><meshStandardMaterial color={yellow}/></mesh>
    <mesh ref={cable}><cylinderGeometry args={[.009,.009,1,6]}/><meshStandardMaterial color={iron}/></mesh>
    <group ref={load} visible={false}><FishBox/></group>
    <group ref={worker} name="接收渔获">
      <Resident uniform="quay" walker={task} appearance={look} speed={speed} activity="idle"/>
    </group>
  </group>;
}

export function DockWorkers({layout}:{layout:Walkways}){
  return <>
    {work.map((w,i)=><Porter key={w.name} route={w} index={i} layout={layout}/>)}
    <Receiver/>
  </>;
}
