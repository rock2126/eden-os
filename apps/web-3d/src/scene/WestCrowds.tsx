import {useAtmosphere} from "./Atmosphere";
import {crossingLamps} from "./streetLight";
import {conversation,type Seatmate} from "./eyeContact";
import {publicSeatHeight} from "@eden/shared";
import {westAngle} from "./bayCamera";
import {useEdenStore} from "../store";
import {memo,useMemo,useRef,useState} from "react";
import {useFrame} from "@react-three/fiber";
import * as THREE from "three";
import {type ResidentModel,residentSeed,wardrobe} from "../residents";
import {type Activity} from "./residentMotion";
import {type Duty} from "./duty";
import {makePose} from "./pedestrians";
import {Resident} from "./Resident";
import {MeshBuilder,type XYZ} from "./geometry";
import {benches,walkTop} from "./westBay";
import {promenadeHeight,shoreWalk,walkLightPosts,walkSignal,type ShorePath} from "./westWalks";

type Stroll={path:ShorePath;offset:number;model:ResidentModel;job?:Duty;doing?:Activity};
type Subject={model:ResidentModel;job?:Duty;doing?:Activity};
const walks:Stroll[]=[
  {path:"signal",model:"cove",offset:0,job:"leisure"},
  {path:"fountain",model:"iris",offset:.2},
  {path:"fountain",model:"timber",offset:6.19,doing:"carry"},
  {path:"fountain",model:"lake",offset:16.83,job:"leisure"},
  {path:"bridges",model:"ochre",offset:1.36,job:"market"},
  {path:"bridges",model:"harbor",offset:11.342},
  {path:"bridges",model:"dawn",offset:22.61,job:"leisure"},
  {path:"bridges",model:"director",offset:35.66,doing:"carry"},
  {path:"bridges",model:"willow",offset:47.021},
  {path:"bridges",model:"runner",offset:52.84,job:"desk"},
  {path:"bridges",model:"architect",offset:66.63,doing:"carry"},
  {path:"bridges",model:"pearl",offset:80.1,job:"leisure"},
  {path:"quay",model:"orchid",offset:14.446},
  {path:"seafront",model:"designer",offset:0,job:"leisure"},
  {path:"seafront",model:"courier",offset:27.235},
  {path:"seafront",model:"writer",offset:57.041,job:"leisure"},
  {path:"gardens",model:"journal",offset:3.038},
  {path:"gardens",model:"artist",offset:11.181,doing:"carry"},
  {path:"gardens",model:"maker",offset:16.81,job:"leisure"},
];
const seats=benches.flatMap<{bench:number;guests:Subject[]}>(({x,z},bench)=>{
  if(z>89){
    if(x===-437)return [{bench,guests:[{model:"lake",doing:"read"}]}];
    if(x> -492&&x< -480)return [{bench,guests:[{model:"cove",job:"leisure"},{model:"broker"}]}];
    return [];
  }
  if(x< -460||x> -440)return [];
  const guests:Subject[]=z>66
    ?x< -452?[{model:"fern",job:"desk"},{model:"runner",job:"leisure"}]:[{model:"architect",doing:"read",job:"press"}]
    :x< -452?[{model:"maker",doing:"read"}]:[{model:"pearl",job:"leisure"},{model:"writer",job:"office"}];
  return [{bench,guests}];
});
const swatches=["#e48863","#61777b","#cfab6e","#65a392","#8a4439","#cdcecc","#437ba2","#75934b"];

function Passer({actor,index,bench,offset=0,seatmate}:{seatmate?:Seatmate;actor:Stroll|Subject;index:number;bench?:number;offset?:number}){
  const group=useRef<THREE.Group>(null);
  const body=useMemo(()=>{
    const initial=makePose({x:0,z:0},0);
    initial.groundAt=promenadeHeight;
    return {current:initial};
  },[]);
  const look=useMemo(()=>{
    const seed=residentSeed("west/promenade/"+index);
    return wardrobe(seed,actor.model,swatches[index%swatches.length],"#e8c596");
  },[actor,index]);
  const [ready,setReady]=useState(false);
  const speed=useRef(0);
  const pair=offset!==0;
  const prepare=useRef(false);
  const attention=useRef<number|undefined>(undefined);
  useFrame(({clock,camera})=>{
    const node=group.current;
    if(!node)return;
    const p=body.current;
    const t=clock.elapsedTime;
    const s=useEdenStore.getState();
    const next=s.cameraMode==="tour"&&s.scenicView==="west"&&s.westCamera==="auto"?westAngle(t+1.68):"";
    prepare.current="path" in actor?actor.path==="signal"&&next==="walk":
      !!(pair&&bench!=null&&Math.abs(benches[bench].x+457.39)<.1&&benches[bench].z>66&&next==="bench");
    if("path" in actor){
      Object.assign(p,shoreWalk(actor.path,t,actor.offset));
      speed.current=p.speed;
      p.effort=actor.path==="seafront"||actor.path==="quay"?1:0;
    }else if(bench!=null){
      const chair=benches[bench];
      p.x=chair.x+offset*.427;
      p.z=chair.z+.055*chair.facing;
      p.y=promenadeHeight(p.x,p.z);
      p.sitting=1;p.seatHeight=walkTop+publicSeatHeight-p.y;
      const a=-chair.facing*offset;
      p.yaw=(chair.facing>0?0:Math.PI)+.346*a;
      p.mood=73;
      const age=t+bench*14.136;
      if(pair){
        const answer=offset*Math.sin(age*1.148+.716*Math.sin(age*.486));
        const pause=THREE.MathUtils.smoothstep(Math.cos(age*.567),-.897,-.56);
        p.speaking=pause*THREE.MathUtils.smoothstep(answer,.061,.552);
        attention.current=a*(.136+.799*pause);
        p.interest=.83*pause;
        p.nod=pause*(1-p.speaking)*Math.max(0,Math.sin(age*3.826))**2;
        p.looking=.213*a*pause+.076*Math.sin(age*.923);
        p.lean=.12*p.speaking-.043+Math.sin(age*.89)*.022;
      }
      if(actor.job==="press")p.equipment="camera";
    }
    node.position.set(p.x,p.y+(p.sitting?0:.003),p.z);
    node.rotation.y=p.yaw;
    const distance=node.position.distanceToSquared(camera.position);
    const load=distance<(ready?132:91)**2;
    if(load!==ready)setReady(load);
    node.visible=distance<81**2;
    p.dormant=!node.visible;
  },-1.2);
  return <group ref={group} visible={false}>
    {ready&&<Resident walker={body} appearance={look} speed={speed} duty={actor.job} prepare={prepare}
      seatmate={seatmate} activity={pair?"talk":actor.doing??"idle"} attention={attention}/>}
  </group>;
}

function lights(){
  const post=new MeshBuilder(),lamps=new MeshBuilder(),red=new MeshBuilder(),walk=new MeshBuilder();
  for(const [i,[x,z]] of walkLightPosts.entries()){
    const s=i?1:-1;
    const pt=(x1:number,h:number,d=.113):XYZ=>[x+s*x1,walkTop+h,z-s*d];
    const lamp=crossingLamps[i],h=lamp.y-walkTop;
    post.beam(pt(0,0,0),pt(0,h-.4,0),.059,"#333e42");
    post.beam(pt(0,h-.4,0),pt(0,h+.088,1.368),.051,"#333e42");
    post.box([lamp.x,lamp.y+.081,lamp.z],[.249,.101,.65],"#535b5c");
    lamps.box([lamp.x,lamp.y,lamp.z],[.239,.063,.59],"#fff4dd");
    post.cushion(pt(0,1.824,0),[.274,.572,.21],.037,"#292e31",undefined,2);
    for(const [j,icon] of [red,walk].entries()){
      const y=1.961-.277*j;
      const color=j?"#3affaa":"#ff352b";
      const leg=j?.061:.024;
      icon.ellipsoid(pt(0,y+.062),[.021,.021,.011],color);
      icon.beam(pt(0,y+.033),pt(0,y-.017),.016,color);
      for(const k of [-1,1]){
        icon.beam(pt(0,y-.012),pt(leg*k,y-.082),.01,color);
        icon.beam(pt(.009*k,y+.03),pt((j?.064:.039)*k,y-.014+.017*k*j),.009,color);
      }
    }
  }
  return {post:post.build(),lamps:lamps.build(),red:red.build(),walk:walk.build()};
}

function WalkLights(){
  const kit=useMemo(lights,[]);
  const sky=useAtmosphere();
  const green=useRef<THREE.MeshBasicMaterial>(null);
  const red=useRef<THREE.MeshBasicMaterial>(null);
  useFrame(({clock})=>{
    const t=clock.elapsedTime;
    const phase=walkSignal(t);
    red.current?.color.setScalar(phase==="stop"?3.25:.075);
    green.current?.color.setScalar(phase==="walk"||phase==="clear"&&t%1<.56?3.153:.077);
  });
  return <>
    <mesh geometry={kit.post} castShadow><meshStandardMaterial vertexColors roughness={.532} metalness={.3}/></mesh>
    <mesh geometry={kit.lamps}><meshBasicMaterial vertexColors color={new THREE.Color().setScalar(.46+sky.lights*4.15)}/></mesh>
    <mesh geometry={kit.red}><meshBasicMaterial vertexColors ref={red}/></mesh>
    <mesh geometry={kit.walk}><meshBasicMaterial vertexColors ref={green}/></mesh>
  </>;
}

export const WestCrowds=memo(function WestCrowds(){
  const sight=useMemo(()=>seats.map(()=>conversation()),[]);
  const [near,setNear]=useState(false);
  useFrame(({camera})=>{
    const active=camera.position.x<(near?-164:-182)&&camera.position.z<243&&camera.position.z> -159;
    if(active!==near)setNear(active);
  });
  return <>
    <WalkLights/>
    {near&&walks.map((actor,i)=><Passer key={i} actor={actor} index={i}/>)}
    {near&&seats.flatMap(({bench,guests},j)=>guests.map((actor,i)=>
      <Passer key={bench+"-"+i} actor={actor} index={walks.length+2*bench+i} bench={bench}
        seatmate={guests.length===2?sight[j][i]:undefined} offset={guests.length===1?0:2*i-1}/>
    ))}
  </>;
});
