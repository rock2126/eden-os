import {Panel} from "./anime/Panel";
import {beforeCut} from "./ShotPreparation";
import {Desks} from "./Desks";
import {Pillows} from "./Pillows";
import {beachHeight} from "./terrain";
import {readingLamp} from "./roomFinishes";
import {Surface} from "./Surface";
import {memo,useMemo,useRef} from "react";
import {useFrame} from "@react-three/fiber";
import * as THREE from "three";
import {APARTMENTS as A,benches,LIFT,publicSeatHeight} from "@eden/shared";
import {useEdenStore} from "../store";
import {useAtmosphere} from "./Atmosphere";
import {MeshBuilder,randomStream,type XYZ} from "./geometry";
import {livePedestrians,type WalkerPose} from "./pedestrians";
import {suite,bedHeight} from "./residentJourney";
import {ENTERABLE_INTERIORS} from "./worldPhysics";

const linen="#ede4d3",trim="#303937",brass="#bb9059",cream="#f3eee0",glow="#ffdb94";
const wood="#bd8763",black="#30373b",warm="#dbb888",honey="#ad7551";
const palette=["#758d7c","#426674","#b87255","#757d8b","#b99d6c","#9c756a"];
const w=A.width*.5,d=A.depth*.5;
function furnishings(floors:number,storey:number){
  const walls=new MeshBuilder(),oak=new MeshBuilder(),metal=new MeshBuilder();
  const lights=new MeshBuilder(),cloth=new MeshBuilder(),glass=new MeshBuilder();
  const prints=Array.from({length:4},()=>new MeshBuilder());
  const rand=randomStream(32005);
  const slats=(x:number,y:number,z:number,width:number,height:number,n:number)=>{
    for(let i=0;i<n;i++)oak.box([x+((i+.5)/n-.5)*width,y,z],[width/n*.76,height,.054],i%2?wood:honey);
  };

  // Open frontage. Solid returns and seats have the same dimensions as
  // the navigation obstacles. A cutout in each slab forms one lift shaft.
  // The lobby/roof and a reusable four-suite floor are different batches.
  for(let floor=0;floor<=floors;floor++){
    if(floor!==storey)continue;
    const y=floor===0?.14:A.lobbyHeight+(floor-1)*A.floor+.14;
    const h=floor===0?A.lobbyHeight:A.floor;
    const width=w-1.05;
    for(const s of [-1,1]){
      oak.box([A.x+s*(1.05+width/2),y-.104,A.z],[width,.208,2*d],linen);
      walls.box([A.x+s*w,y+h*.5,A.z],[.176,h,2*d],cream);
      metal.box([A.x+s*(w+.121),y+h*.5,A.z],[.114,h,2*d-.25],"#3d4547");
      for(let i=0;i<8;i++)
        oak.box([A.x+s*(w+.201),y+h*.5,A.z-3.65+i*1.04],[.16,h,.127],warm);
      metal.box([A.x+s*1.054,y+h*.5,LIFT.z-.05],[.092,h,2.041],trim);
      oak.box([A.x+s*.906,y+h*.5,LIFT.z+.961],[.241,h,.107],wood);
      lights.box([A.x+s*.795,y+1.23,LIFT.z+1.031],[.019,2.34,.013],glow);
      metal.box([A.x+s*.935,y+1.31,LIFT.z+1.037],[.1,.32,.028],brass);
      lights.box([A.x+s*.935,y+1.33,LIFT.z+1.058],[.041,.032,.012],cream);
    }
    oak.box([A.x,y-.104,A.z+1.76],[2.106,.208,4.04],linen);
    oak.box([A.x,y-.104,A.z-.935],[2.106,.208,1.36],linen);
    metal.box([LIFT.x,y+h*.5,A.z-d+.128],[2.104,h,.139],trim);
    metal.box([LIFT.x,y+h*.5+1.18,LIFT.z+.944],[1.641,h-2.36,.071],trim);
    walls.box([A.x,y+h*.5,A.z-d],[A.width,h,.16],cream);
    metal.box([A.x,y-.021,A.z+d+.099],[A.width+.17,.24,.531],trim);
    lights.box([A.x,y-.091,A.z+d+.371],[A.width-.2,.026,.013],glow);
    if(!floor)continue;
    // Central hall with four through-doorways per storey.
    for(const s of [-1,1]){
      const x=A.x+s*2.347;
      walls.box([x,y+h*.5,A.z],[2.94,h,.113],"#cec1aa");
      for(const wing of [-1,1]){
        const z=A.z+wing*1.13;
        walls.box([A.x+s*.89,y+h*.5,A.z+wing*.27],[.101,h,.54],cream);
        walls.box([A.x+s*.89,y+h*.5,A.z+wing*2.746],[.1,h,2.117],cream);
        oak.box([A.x+s*.89,y+2.576,z],[.129,.49,1.176],warm);
        for(const k of [-1,1])oak.box([A.x+s*.89,y+1.18,z+.56*k],[.139,2.36,.052],wood);
      }
      // Recessed glass, sliding dividers, balcony returns and a brise-soleil.
      const z=A.z+d;
      glass.box([A.x+s*w*.5,y+1.444,z],[w,2.812,.023],"#93b3c4");
      for(let i=0;i<4;i++)metal.box([A.x+s*(.041+i*w/3),y+1.42,z],[.069,2.848,.087],trim);
      oak.box([A.x+s*w*.5,y-.087,z+.42],[w,.173,.844],warm);
      glass.box([A.x+s*w*.5,y+.55,z+.796],[w,1.009,.021],"#9cbcbf");
      metal.box([A.x+s*w*.5,y+1.066,z+.8],[w,.052,.056],brass);
      for(const k of [-1,0,1])metal.box([A.x+s*(w*.5+k*1.84),y+.54,z+.799],[.041,1.067,.043],trim);
      for(let i=0;i<9;i++){
        oak.box([A.x+s*(w-.078-i*.12),y+1.479,z+.746],[.058,2.936,.217],i%3?wood:warm,[0,s*.452,0]);
      }
    }
    lights.box([A.x,y+2.812,A.z+1.055],[.145,.048,3.06],glow);
    for(let k=0;k<4;k++){
      const unit=suite((floor-1)*4+k+1);
      const {bed,chair,side:s,wing:v}=unit;
      const accent=palette[(floor*3+k*2+Math.floor(rand()*4))%palette.length];
      const x=bed.x,z=bed.z;
      oak.box([x,y+.23,z],[1.304,.356,2.313],honey);
      oak.box([x,y+.628,z+v*1.146],[1.364,1.135,.104],wood);
      // Concealed trunking behind the headboard, bedside reading lamp
      // and framed photographs from the harbour and the bay.
      const lx=x+s*.499,lz=z+v*.942;
      oak.box([x,y+1.317,z+v*1.206],[1.339,.296,.054],honey);
      for(let i=-7;i<=7;i++){
        oak.box([x+i*.086,y+.895,z+v*1.08],[.076,.521,.039],i%3?"#845334":"#a46e40");
      }
      metal.box([x,y+1.164,z+v*1.096],[1.34,.023,.092],brass);
      metal.beam([lx,y+1.242,z+v*1.163],[lx,y+1.406,lz],.019,brass);
      metal.beam([lx,y+1.302,z+v*1.18],[lx,y+1.239,z+v*1.18],.083,brass);
      readingLamp(metal,lights,lx,y+1.406,lz);
      const ax=A.x+s*(w-.121),az=z-v*.215;
      oak.box([ax,y+1.657,az],[.063,.857,1.399],black);
      metal.box([ax-s*.038,y+1.657,az],[.018,.839,1.375],brass);
      cloth.box([ax-s*.05,y+1.657,az],[.013,.802,1.339],linen);
      const point=(l:number,t:number):XYZ=>[ax-s*.06,y+1.657+t,az+s*l];
      prints[(floor+k)%4].quad(point(-.593,-.331),point(.593,-.331),point(.593,.331),point(-.593,.331),cream);
      cloth.cushion([x,y+bedHeight-.093,z],[1.264,.186,2.258],.065,linen,undefined,2);
      cloth.cushion([x,y+bedHeight-.006,z-v*.89],[1.268,.048,.46],.021,accent,undefined,2);
      cloth.box([x,y+.012,z-v*1.363],[1.432,.021,.391],accent);
      // A writing nook and stool sit opposite the bed.
      const cx=chair.x,cz=chair.z;
      oak.box([cx,y+.762,cz+v*.682],[1.019,.071,.567],warm);
      for(const e of [-1,1]){
        oak.box([cx+e*.446,y+.386,cz+v*.682],[.054,.74,.534],honey);
        for(const f of [-1,1])metal.box([cx+e*.173,y+.204,cz+f*.151],[.033,.392,.031],trim);
      }
      cloth.cushion([cx,y+chair.height-.041,cz],[.477,.082,.448],.039,accent,undefined,2);
      oak.box([cx,y+.681,cz-v*.218],[.455,.509,.066],honey);
      // Page blocks are inset, exposing the paper edges between cloth covers.
      for(let n=0;n<3;n++){
        const by=y+.799+n*.039,bx=cx+s*.346,bz=cz+v*.68;
        const angle=rand()*.28-.14,binding=[accent,"#995f3d","#345361"][n];
        const rot:XYZ=[0,angle,0];
        for(const l of [0,.036])cloth.box([bx,by+l,bz],[.193,.003,.249],binding,rot);
        cloth.box([bx,by+.018,bz],[.184,.034,.241],"#f5eacd",rot);
        oak.box([bx+s*.091*Math.cos(angle),by+.018,bz-s*.091*Math.sin(angle)],[.01,.036,.249],binding,rot);
      }
      const sx=cx-s*.299,sz=cz+v*.813;
      metal.beam([sx,y+.798,sz],[sx,y+.821,sz],.083,trim);
      metal.beam([sx,y+.821,sz],[sx,y+1.247,sz],.012,brass);
      readingLamp(metal,lights,sx,y+1.12,sz);
      metal.box([x,y+1.732,A.z+v*.083],[.953,.821,.04],brass);
      cloth.box([x,y+1.734,A.z+v*.112],[.89,.763,.026],accent);
      cloth.ellipsoid([x+.12*s,y+1.82,A.z+v*.134],[.201,.201,.019],linen);
      if(v>0){
        for(let k=0;k<8;k++)cloth.box([A.x+s*(2.871+.105*k),y+1.463,A.z+3.554+.081*(k%2)],
          [.142,2.811,.093],k%2?linen:"#d1c4b3",[0,(k%2-.5)*.816,0]);
      }
      metal.beam([x,y+2.853,z],[x,y+2.778,z],.293,brass);
      lights.beam([x,y+2.78,z],[x,y+2.753,z],.262,"#ffdbad");
    }
  }
  if(storey===0){
  const roof=A.lobbyHeight+A.floor*floors+.14;
  walls.box([A.x,roof,A.z],[A.width+.58,.287,A.depth+.853],"#d4ccbf");
  metal.box([A.x,roof+.162,A.z],[A.width+.37,.078,A.depth+.72],black);
  metal.box([A.x,roof+.855,LIFT.z],[2.921,1.352,2.34],trim);
  for(let i=0;i<9;i++)
    metal.box([A.x-3.2+i*.8,roof+.49,A.z+1.36],[.773,.12,2.4],"#2c485b",[.221,0,0]);

  for(const s of [-1,1]){
    const width=w-1.4;
    glass.box([A.x+s*(w-width/2),1.583,A.z+d],[width,2.967,.045],"#a8c0c0");
    for(const x of [1.4,2.61,w])metal.box([A.x+s*x,1.59,A.z+d],[.093,3.224,.146],trim);
    slats(A.x+s*2.384,1.761,A.z-d+.119,2.543,3.282,19);
    oak.box([A.x+s*2.985,.729,A.z-2.47],[1.192,1.221,.82],wood);
    metal.box([A.x+s*2.985,1.356,A.z-2.47],[1.24,.057,.852],brass);
    for(let n=0;n<15;n++){
      metal.box([A.x+s*(2.54+n%5*.218),.508+Math.floor(n/5)*.302,A.z-2.041],[.199,.276,.041],trim);
      metal.box([A.x+s*(2.54+n%5*.218),.539+Math.floor(n/5)*.302,A.z-2.012],[.098,.027,.023],brass);
    }
    const px=A.x+s*(w-.57),pz=A.z+d-.78;
    metal.beam([px,.14,pz],[px,.786,pz],.322,"#455449");
    for(let i=0;i<25;i++){
      const a=i*2.4,r=.22+.35*rand(),top:XYZ=[px+Math.cos(a)*r,.92+rand()*.98,pz+Math.sin(a)*r];
      metal.beam([px,.621,pz],top,.012,"#456343");
      cloth.ellipsoid(top,[.078,.317,.041],i%2?"#799650":"#396751",[.617,1.57-a,.21]);
    }
    for(let i=0;i<5;i++){
      const y=2.35+.2*rand();
      const x=A.x+s*2.37,z=A.z+i*.39-.744;
      metal.beam([x,A.lobbyHeight,z],[x,y,z],.009,brass);
      lights.ellipsoid([x,y,z],[.084,.141,.084],glow);
    }
  }
  metal.box([A.x,3.248,A.z+d],[A.width,.694,.275],trim);
  oak.box([A.x,2.849,A.z+d+.429],[A.width+.09,.143,1.328],honey);
  lights.box([A.x,2.837,A.z+d+1.099],[A.width,.026,.021],glow);
  cloth.box([A.x,.149,14.318],[2.664,.016,1.46],"#455657");

  for(const b of benches){
    const c=Math.cos(b.yaw),u=Math.sin(b.yaw);
    const ground=b.venue==="coast"?beachHeight(b.x,b.z):b.ground;
    const p=(x:number,y:number,z:number):XYZ=>[b.x+c*x+u*z,ground+y,b.z-u*x+c*z];
    const angle:XYZ=[0,b.yaw,0];
    const sofa=b.venue==="lobby";
    for(const sign of [-1,1]){
      metal.box(p(sign*.839,.018,0),[.076,.049,.584],trim,angle);
      metal.box(p(sign*.839,.225,0),[.044,.418,.132],trim,angle);
      metal.box(p(sign*.839,.673,-.275),[.048,.591,.051],trim,[-.139,b.yaw,0]);
      metal.box(p(sign*.994,.549,.091),[.039,.298,.041],trim,angle);
      oak.cushion(p(sign*.99,.702,.028),[.084,.069,.441],.03,warm,angle,2);
    }
    if(sofa){
      oak.box(p(0,.264,0),[2.141,.239,.635],honey,angle);
      for(const sign of [-1,1]){
        cloth.cushion(p(sign*.498,publicSeatHeight-.058,0),[.986,.122,.605],.059,"#98735b",angle);
        cloth.cushion(p(sign*.498,.722,-.26),[.982,.604,.164],.072,"#88654d",[-.112,b.yaw,0]);
      }
    }else{
      for(let i=0;i<6;i++)oak.box(p(0,publicSeatHeight-.032,.224-i*.09),[2.112,.064,.08],i%2?wood:warm,angle);
      for(let i=0;i<4;i++)oak.box(p(0,.574+i*.108,-.229-.016*i),[2.113,.089,.054],warm,[-.14,b.yaw,0]);
    }
  }
  }
  return {prints:storey===0?[]:prints.map(g=>g.build()),walls:walls.build(),oak:oak.build(),cloth:cloth.build(),glass:glass.build(),metal:metal.build(),lights:lights.build()};
}

function Lift({floors}:{floors:number}){
  const doors=useRef<THREE.Group>(null),cabin=useRef<THREE.Group>(null);
  const panels=useMemo(()=>{
    const g=new MeshBuilder();
    g.box([0,1.18,0],[.788,2.36,.064],"#aa9580");
    for(const s of [-1,1])g.box([s*.376,1.18,.031],[.017,2.36,.013],brass);
    for(let i=0;i<4;i++)g.box([0,.287+i*.58,.033],[.736,.004,.007],"#6c5442");
    return g.build();
  },[]);
  useFrame(()=>{
    if(!doors.current||!cabin.current)return;
    let active:WalkerPose|undefined;
    for(const b of livePedestrians.values())if(b.liftFloor!=null){active=b;break;}
    if(active)cabin.current.position.y=active.y;
    doors.current.children.forEach((pair,i)=>{
      const gap=active?.liftFloor===i?active?.liftOpen??0:0;
      pair.children[0].position.x=-.399-gap*.762;
      pair.children[1].position.x=.399+gap*.762;
    });
  });
  const metal=useMemo(()=>new THREE.MeshStandardMaterial({vertexColors:true,metalness:.38,roughness:.297}),[]);
  return <group position={[LIFT.x,0,LIFT.z]}>
    <group ref={cabin} position={[0,.14,0]}>
      <mesh position={[0,-.06,0]}><boxGeometry args={[2.087,.12,1.987]}/><Surface kind="oak" vertexColors={false} color="#94765c"/></mesh>
      <mesh position={[0,1.18,-.958]}><boxGeometry args={[2.04,2.36,.058]}/><Surface kind="steel" vertexColors={false} color="#a7825e" roughness={.313} metalness={.4}/></mesh>
      <mesh position={[0,2.38,0]}><boxGeometry args={[2.023,.042,1.901]}/><meshBasicMaterial color="#e9d7b7"/></mesh>
    </group>
    <group ref={doors}>
      {Array.from({length:floors+1},(_,i)=><group key={i} position={[0,i===0?.14:A.lobbyHeight+.14+(i-1)*A.floor,.951]}>
        <mesh geometry={panels} material={metal}/><mesh geometry={panels} material={metal}/>
      </group>)}
    </group>
  </group>;
}

function Fitted({floor,floors}:{floor:number;floors:number}){
  const {lights}=useAtmosphere();
  const g=useMemo(()=>furnishings(floors,floor),[floors,floor]);
  return <>
    <mesh geometry={g.walls} castShadow receiveShadow>
      <Surface room="apartment" kind="plaster" roughness={.872} color="#d6cfc7"/>
    </mesh>
    <mesh geometry={g.oak} castShadow receiveShadow>
      <Surface room="apartment" kind="oak" roughness={.54} color="#bd9b7c"/>
    </mesh>
    <mesh geometry={g.cloth} castShadow receiveShadow><Surface room="apartment" kind="cotton" roughness={.89}/></mesh>
    <mesh geometry={g.metal} castShadow receiveShadow><Surface kind="steel" roughness={.376} metalness={.38}/></mesh>
    <mesh geometry={g.glass} raycast={()=>{}}><meshStandardMaterial vertexColors metalness={.375} roughness={.127} transparent opacity={.29} depthWrite={false}/></mesh>
    <mesh geometry={g.lights}><meshBasicMaterial vertexColors color={new THREE.Color().setScalar(1.38+lights*1.42)}/></mesh>
    {g.prints.map((geometry,i)=><mesh key={i} geometry={geometry}>
      <Panel picture={[0,4,5,1][i]}/>
    </mesh>)}
  </>;
}

export const BayHouse=memo(function BayHouse(){
  const floors=useEdenStore(s=>Math.max(6,...(s.snapshot?.agents??[]).map(a=>Math.ceil((a.citizenNumber??1)/4))));
  const floor=useRef<THREE.Group>(null);
  useFrame(({camera})=>{
    if(!floor.current)return;
    // Translate the fitted floor as a unit. Ascending in the lift must
    // not rebuild furniture or upload new geometry at every landing.
    const n=Math.floor((camera.position.y-A.lobbyHeight)/A.floor);
    floor.current.visible=n>=0&&n<floors;
    floor.current.position.y=Math.max(0,n)*A.floor;
  },-.05);
  return <group userData={beforeCut} name="Bay House" onClick={e=>{
    const s=useEdenStore.getState();
    if(s.gamePhase==="playing"&&s.cameraMode!=="first_person"&&e.point.y<3.7&&
      Math.abs(e.point.x-A.x)<4&&Math.abs(e.point.z-A.z)<4.37){
      e.stopPropagation();
      s.visitRoom(ENTERABLE_INTERIORS.find(r=>r.id==="interior-lobby")!);
    }
  }}>
    <Fitted floor={0} floors={floors}/>
    <group ref={floor} visible={false}>
      <Fitted floor={1} floors={1}/>
    </group>
    <Lift floors={floors}/>
    <Desks floors={floors}/>
    <Pillows floors={floors}/>
  </group>;
});

