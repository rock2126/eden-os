import {memo,useEffect,useMemo,useRef,useState} from "react";
import {useFrame,type ThreeEvent} from "@react-three/fiber";
import {WEST_BAY} from "@eden/shared";
import * as T from "three";
import {useEdenStore} from "../../store";
import {Resident} from "../Resident";
import {Surface} from "../Surface";
import {makePillow} from "../Pillows";
import {pillowCenter} from "../pillowContact";
import {livePedestrians} from "../pedestrians";
import {useArt} from "../anime/Illustration";
import {Forms,Swatch as S} from "../anime/forms";
import {cream,rail,roofTop,tree} from "../anime/architecture";
import {drawing,useDrawing} from "../anime/drawing";
import {houseX,houseWidth,houseDepth,roomZ,place,light,promenade} from "./clubWalk";
import {bayLife} from "./westLife";
import {playerLook} from "./intent";
import type {Player} from "./rally";

const y=WEST_BAY.level;
const occupants=[0,1] as const;
const {PI}=Math;
const oak=0xc58f70,teal=0x246568,pine=0x6d493b;

function chair(g:Forms,x:number,z:number,yaw:number,h:number,color:number){
  const a=Math.cos(yaw),b=Math.sin(yaw);
  g.plane(x,y+h,z,.527,.494,S.Fabric,color,0,yaw);
  g.wall(x-b*.241,y+h+.033,z-a*.241,.537,.428,S.Fabric,color,yaw);
  g.wall(x+b*.241,y+h-.069,z+a*.241,.52,.071,S.Deck,oak,yaw);
  for(const u of [-1,1]){
    for(const k of [-1,1])g.post(x+a*.212*u+b*.193*k,y,z-b*.212*u+a*.193*k,.023,k===1?h:h+.473,pine,.021,6);
    g.wall(x+a*u*.258,y+h-.069,z-b*u*.258,.49,.071,S.Deck,oak,yaw+PI/2);
  }
}
function lamp(g:Forms,x:number,z:number,level:number){
  g.post(x,level,z,.116,.021,teal);
  g.post(x,level,z,.016,.345,0x9d7150);
  g.post(x,level+.271,z,.156,.169,0xffdaa2,.094,14,S.Lamp);
}
function flower(g:Forms,p:Forms,x:number,z:number,level:number,h:number,picture:S){
  g.post(x,level,z,h*.191,h*.44,cream,h*.26,10);
  tree(p,picture,x,level+h*.361,z,h);
}

function apartment(g:Forms,p:Forms,shade:Forms,id:Player){
  const x=houseX(id),z=roomZ,w=houseWidth,d=houseDepth,back=z-d/2;
  const wall=id?0xcee2df:0xffe0c1;
  const theme=id?0x3a798a:0xc46b77;
  const bed=place(id,"sleep"),desk=place(id,"work");
  g.block(x,y-.031,z,w,.032,d,0xffefdb,S.Deck,2.39);
  g.block(x,y,back,w,3.113,.129,wall);
  for(const sign of [-1,1]){
    g.block(x+sign*w/2,y,z,.11,3.115,d,wall);
    g.block(x+sign*(w/2-.075),y,z,.063,.131,d,pine);
    g.block(x+sign*(w/2-.151),y,z+d/2-.113,.225,3.117,.226,teal);
    g.block(x+sign*(w/2-.093),y+2.824,z,.134,.284,d,cream);
  }
  g.block(x,y+.012,back+.077,w,.111,.071,pine);
  g.wall(x-w*.5+.072,y+.742,z-.378,3.206,1.571,S.Framed,0xfff1df,PI/2);
  g.wall(x+w*.5-.072,y+.707,z-.356,3.058,1.572,id?S.Office:S.Framed,0xfff6ed,-PI/2);
  for(const k of [-1,1])for(let i=0;i<22;i++){
    g.block(x+k*(w*.5-.073),y+.112,z-d*.5+.13+i*.25,.064,.566,.231,id?0x78898b:0xcaa088);
  }
  // Glazed sea-facing transom, valance and side curtains.
  g.block(x-.762,y+1.072,back+.102,3.667,1.574,.081,teal);
  g.wall(x-.762,y+1.133,back+.147,3.53,1.437,S.Balcony);
  g.block(x-.762,y+1.071,back+.185,3.774,.091,.334,cream);
  for(const k of [-1,1]){
    g.block(x-.762+k*.594,y+1.136,back+.164,.046,1.442,.041,cream);
    for(let i=0;i<5;i++){
      g.post(x-.762+k*(1.563+i*.102),y+.816,back+.271,.099,
        1.94,0xf2eee5,.066,8,S.Fabric);
    }
  }
  g.block(x-.762,y+2.684,back+.291,4.26,.125,.142,pine);
  g.block(x+1.971,y+.097,back+.188,1.834,2.32,.264,oak);
  g.wall(x+1.971,y+.137,back+.328,1.748,2.25,S.Library);
  g.block(x+1.971,y+2.417,back+.201,1.949,.086,.394,cream);
  flower(g,p,x+1.853,back+.211,y+2.491,.323,S.Hydrangea);
  const frame=id?0x425968:0xad7259;
  g.block(bed.x,y+.088,bed.z,1.371,.243,2.31,frame,S.Deck,1.49);
  g.block(bed.x,y+.329,bed.z,1.35,.177,2.29,0xfffaf2,S.Fabric);
  g.block(bed.x,y+.081,bed.z-1.162,1.43,.814,.091,frame,S.Deck);
  g.block(bed.x,y+.017,bed.z+1.063,1.34,.138,.122,pine);
  g.block(bed.x,y+.467,bed.z+.818,1.364,.029,.314,theme,S.Fabric);
  g.block(bed.x+.998,y+.024,bed.z-.793,.475,.545,.524,oak,S.Deck);
  g.block(bed.x+.998,y+.481,bed.z-.519,.363,.056,.037,cream);
  lamp(g,bed.x+.998,bed.z-.783,y+.57);
  shade.blob(bed.x,y+.005,bed.z,2.024,3.143,.45);
  g.plane(x+.504,y+.005,z+.324,2.83,2.34,S.Fabric,id?0x6e9eab:0xe3a076);
  g.plane(x+.504,y+.008,z+.324,2.64,2.18,S.Fabric,id?0x9cbab1:0xf4c894);
  chair(g,desk.x,desk.z,desk.yaw,desk.seat!,theme);
  const tableZ=desk.z+.737;
  g.block(desk.x,y+.716,tableZ,1.71,.066,.671,0xffebd1,S.Deck,1.439);
  for(const side of [-1,1]){
    g.block(desk.x+side*.718,y,tableZ,.062,.719,.576,oak);
    g.block(desk.x+side*.721,y+.142,tableZ,.068,.054,.581,teal);
  }
  g.block(desk.x-.474,y+.786,tableZ,.237,.019,.341,theme);
  g.block(desk.x-.468,y+.807,tableZ,.206,.028,.296,cream);
  for(let k=0;k<11;k++)g.plane(desk.x-.458,y+.836,tableZ-.109+.0172*k,
    .129+.027*Math.cos(k*2.35),.003,S.Paint,0x8e817f);
  g.tube([desk.x-.346,y+.839,tableZ-.097],[desk.x-.38,y+.839,tableZ+.096],.008,teal,.007);
  g.tube([desk.x-.38,y+.839,tableZ+.096],[desk.x-.384,y+.839,tableZ+.113],.006,oak,.001);
  lamp(g,desk.x+.603,tableZ+.131,y+.782);
  g.post(desk.x+.417,y+.781,tableZ-.12,.043,.097,teal,.054,12);
  for(let i=0;i<5;i++)g.post(desk.x+.39+.01*i,y+.792,tableZ-.114,.006,.135+i*.006,i%2?oak:rail);
  shade.blob(desk.x,y+.011,desk.z+.187,2.52,2.143,.33);
  flower(g,p,x+2.905,z+1.879,y,.819,S.Citrus);
  flower(g,p,x-2.841,z+1.861,y,.749,S.Hydrangea);
}

function outer(g:Forms,p:Forms,id:Player){
  const x=houseX(id),z=roomZ,w=houseWidth,d=houseDepth;
  const shade=id?0x34988f:0xde775d;
  g.block(x,y+3.085,z,w+.217,.162,d+.198,cream);
  roofTop(g,x,y+3.18,z,w+.173,d+.239,1.169);
  for(const side of [-1,1]){
    const xx=x+side*2.118;
    g.block(xx,y,z+d/2,2.801,3.14,.131,id?0xe2f5ea:0xf9d9b1);
    g.block(xx,y+.702,z+d/2+.078,2.14,1.726,.133,teal);
    g.wall(xx,y+.782,z+d/2+.146,1.995,1.565,S.Balcony);
    g.block(xx,y+.616,z+d/2+.198,2.34,.178,.25,cream);
    g.block(xx,y+2.465,z+d/2+.196,2.295,.162,.462,shade);
    for(const a of [-1,1])tree(p,S.Hydrangea,xx+a*.66,y+.747,z+d/2+.275,.364);
  }
  g.block(x,y+2.331,z+d/2,1.738,.802,.131,teal);
  g.block(x,y+2.414,z+d/2+.226,1.754,.171,.458,cream);
  g.block(x,y+.017,z+d/2,1.331,.012,.635,pine);
}

function terrace(g:Forms,p:Forms,shade:Forms){
  const x=promenade,z=roomZ+.184;
  g.plane(x,y+.002,z,7.533,5.426,S.Deck,0xf9c69d,2.198);
  g.post(x,y,z,.243,.059,teal);
  g.post(x,y,z,.055,.731,rail,.05);
  g.post(x,y+.712,z,.639,.059,cream,.643,24,S.Deck);
  flower(g,p,x,z,y+.775,.214,S.Daisy);
  shade.blob(x-.14,y+.009,z+.073,3.38,2.16,.437);
  for(const id of occupants){
    const a=place(id,"tea");
    chair(g,a.x,a.z,a.yaw,a.seat!,id?0x367981:0xe4896b);
  }
  for(const side of [-1,1]){
    for(let j=0;j<2;j++){
      const a=x+side*2.103,b=z+(j?1.647:-1.81);
      g.post(a,y,b,.059,2.927,0xe8e2d1);
      g.post(a,y+2.094,b,.14,.261,0xffcd85,.123,10,S.Lamp);
    }
    flower(g,p,x+side*4.176,z-.829,y,1.832,S.Citrus);
    for(let i=0;i<7;i++)tree(p,S.Bougainvillea,x+side*2.145,y+2.673,z-1.811+i*.55,.801);
  }
  for(let i=0;i<16;i++)
    g.block(x,y+2.912,z-.088+(i-7.5)*.25,4.615,.147,.176,i%4?cream:teal);
  g.block(x,y+.013,-70.257,47,.131,.346,cream);
  for(let j=-14;j<=14;j++)g.post(x+j*1.571,y,-70.252,.042,.966,rail,.052);
  g.block(x,y+.955,-70.258,45.57,.063,.063,rail);
  for(let j=-7;j<=7;j++)g.plane(x,y+.028,-59+j*.512,2.49,.291,S.Paint,cream);
  for(const k of [-1,1]){
    g.post(x+1.629*k,y,-59+4.556*k,.056,2.36,rail);
    g.block(x+1.629*k,y+1.817,-59+4.556*k,.349,.588,.228,0x24303d);
  }
}

function House({id}:{id:Player}){
  const art=useArt();
  const room=useMemo(()=>drawing(art,(g,p,s)=>apartment(g,p,s,id),"北岸海景小屋"),[art,id]);
  const walls=useMemo(()=>drawing(art,(g,p)=>outer(g,p,id),"临街窗与屋顶"),[art,id]);
  useDrawing(room);useDrawing(walls);
  const pillow=useMemo(makePillow,[]);
  const mesh=useRef<T.Mesh>(null);
  const bed=place(id,"sleep");
  useFrame(({camera})=>{
    const x=camera.position.x-houseX(id),z=camera.position.z-roomZ;
    const near=x*x+z*z+(camera.position.y-y)**2<62**2;
    const cutaway=Math.abs(x)<5.19&&z> -houseDepth*.5-.387&&z<5.16&&camera.position.y<y+6.158;
    walls.visible=!cutaway;
    room.visible=near;
    const cushions=mesh.current;
    if(!cushions)return;
    cushions.visible=near;
    if(near&&cushions.morphTargetInfluences)
      cushions.morphTargetInfluences[0]=T.MathUtils.smoothstep(bayLife.players[id].body.lying??0,.84,.986);
  });
  return <>
    <primitive object={room}/><primitive object={walls}/>
    <mesh ref={mesh} args={[pillow]} position={[bed.x,y+.506,bed.z-pillowCenter(false)]}>
      <Surface kind="cotton" roughness={.91} bevel={0} span={.273} relief={.48} side={T.DoubleSide}/>
    </mesh>
  </>;
}

export function watchPlayer(id:Player){
  const s=useEdenStore.getState();
  if(s.cameraMode==="first_person")return;
  if(s.cameraMode!=="tour"||s.scenicView!=="tennis")s.takeTour("tennis");
  s.setTennisCamera(id?"shawn":"mei");
}

const Neighbour=memo(function Neighbour({id}:{id:Player}){
  const person=bayLife.players[id],body=person.body;
  const group=useRef<T.Group>(null);
  const walker=useMemo(()=>({current:body}),[body]);
  const speed=useRef(0);
  const [working,setWork]=useState(person.goal==="work");
  const look=useMemo(()=>playerLook(id,false),[id]);
  useEffect(()=>{
    livePedestrians.set(person.key,body);
    return ()=>{if(livePedestrians.get(person.key)===body)livePedestrians.delete(person.key)};
  },[person,body]);
  useFrame(()=>{
    const g=group.current;
    if(!g)return;
    g.visible=!person.sport;
    body.dormant=person.sport;
    if((person.goal==="work")!==working)setWork(person.goal==="work");
    speed.current=body.speed;
    g.position.set(body.x,body.y,body.z);
    g.rotation.y=body.yaw;
  },-.86);
  function follow(e:ThreeEvent<MouseEvent>){
    if(bayLife.playing||!group.current?.visible)return;
    e.stopPropagation();watchPlayer(id);
  }
  return <group name={person.key} ref={group} onClick={follow}>
    <Resident west={id} walker={walker} speed={speed} appearance={look} activity="idle"
      duty={working?id?"office":"studio":"everyday"} citizen/>
  </group>;
});

export function BayNeighbours(){
  const art=useArt();
  const plaza=useMemo(()=>drawing(art,terrace,"北岸茶座与斑马线"),[art]);
  const lights=useRef<T.Group>(null);
  useDrawing(plaza);
  useFrame(()=>{
    const phase=light(bayLife.seconds);
    if(lights.current)for(const bulb of lights.current.children){
      const n=Number(bulb.name);
      bulb.visible=phase==="stop"?n===1:phase==="walk"?n===0:n===0&&bayLife.seconds%1<.59;
    }
  });
  return <>
    <primitive object={plaza}/>
    <group ref={lights}>{[-1,1].flatMap(k=>[0,1].map(i=><mesh name={String(i)} key={k+"/"+i}
      position={[promenade+1.629*k,y+1.976+i*.242,-59+4.423*k]}>
      <sphereGeometry args={[.099,10,6]}/><meshBasicMaterial color={i?"#fc685f":"#65f69a"}/>
    </mesh>))}</group>
    {occupants.map(id=><House id={id} key={id}/>)}
  </>;
}

export function OffCourt(){return <><Neighbour id={0}/><Neighbour id={1}/></>}
