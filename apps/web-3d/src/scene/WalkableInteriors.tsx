import {Panel} from "./anime/Panel";
import {StreetDetail} from "./StreetDetail";
import {shop} from "./anime/architecture";
import {drawing,useDrawing} from "./anime/drawing";
import {useArt} from "./anime/Illustration";
import {publicSeatHeight} from "@eden/shared";
import {cafeBase,studioRest} from "./seating";
import {Workstations} from "./Screens";
import {officeKeyboard,officeAccessories} from "./deskProps";
import {Surface} from "./Surface";
import { memo, useEffect, useMemo } from "react";
import { Html, RoundedBox } from "@react-three/drei";
import * as THREE from "three";
import { useEdenStore } from "../store";
import { MeshBuilder, randomStream, type XYZ } from "./geometry";
import { ENTERABLE_INTERIORS, type EnterableInteriorSpec } from "./worldPhysics";
import { useAtmosphere } from "./Atmosphere";

type Room=EnterableInteriorSpec;
const brass="#9f7952", frame="#323734", porcelain="#e7decb";
const covers=["#7c4935","#ac8869","#526669","#993c32","#c6ba92","#614d3b","#51585a"];

// Each texture stays legible in first-person mode. Text is painted locally so
// there is no external font request and the canvas works offline.
function lettering(room:Pick<Room,"id">,inside:boolean){
  const canvas=document.createElement("canvas");
  canvas.width=1024;canvas.height=inside?512:160;
  const c=canvas.getContext("2d")!;
  const cafe=room.id==="interior-cafe",lab=room.id==="interior-lab";
  c.fillStyle=lab?"#132934":cafe?"#243329":"#463930";
  c.fillRect(0,0,canvas.width,canvas.height);
  c.fillStyle="#f4dfbd";
  if(!inside){
    c.textAlign="center";
    c.font="600 68px Georgia,serif";
    c.fillText(cafe?"STARLIGHT    COFFEE":lab?"EDEN    WORKS":"BAY    RESIDENCE",512,106);
    c.fillRect(27,79,45,2);
    c.fillRect(952,79,45,2);
  }else if(cafe){
    c.font="italic 66px Georgia, serif";
    c.fillText("Starlight",55,90);
    c.font="600 26px Arial,sans-serif";
    c.fillText("C O F F E E    •    B A K E R Y",560,84);
    c.fillRect(54,125,914,2);
    c.font="35px Georgia,serif";
    const list=["Espresso","Cappuccino","Flat white","Pour over","Cold brew","Croissant","Sourdough","Butter toast"];
    list.forEach((v,i)=>{
      const x=i<4?65:555,y=204+i%4*79;
      c.fillText(v,x,y);
      c.fillText(["12","18","18","22","20","15","19","12"][i],x+324,y);
    });
  }else if(lab){
    c.fillStyle="#9bdccb";
    c.font="700 32px Arial";
    c.fillText("EDEN    /    CITY OBSERVATORY",44,64);
    c.fillStyle="#40636b";
    for(let i=0;i<9;i++)c.fillRect(42,108+41*i,934,1);
    for(let i=0;i<33;i++)c.fillRect(44+i*29,110,1,342);
    for(let k=0;k<3;k++){
      c.strokeStyle=["#b0e7d2","#d29a75","#6795e3"][k];c.lineWidth=5;
      c.beginPath();
      for(let i=0;i<=92;i++)c.lineTo(45+i*10,327-83*Math.sin(i*.15+k*2.9)-18*Math.cos(i*1.9+k*6)-i*1.22);
      c.stroke();
    }
  }else{
    c.fillStyle="#d0c0a1";c.fillRect(0,0,1024,512);
    c.fillStyle="#b55c3e";c.beginPath();c.arc(720,188,97,0,Math.PI*2);c.fill();
    for(let i=0;i<5;i++){
      c.fillStyle=["#a9a18a","#738e88","#5f7a77","#45666c","#28444e"][i];
      c.beginPath();c.moveTo(0,512);
      for(let x=0;x<=1024;x+=8)c.lineTo(x,215+i*51+61*Math.sin(x*.005+i*5)+19*Math.sin(x*.017+i*2));
      c.lineTo(1024,512);c.fill();
    }
  }
  const t=new THREE.CanvasTexture(canvas);
  t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=8;
  return t;
}

function furnish(room:Room){
  const wall=new MeshBuilder(),oak=new MeshBuilder(),steel=new MeshBuilder(),lit=new MeshBuilder(),glass=new MeshBuilder();
  const rng=randomStream(room.cz*175+room.cx*93);
  const w=room.w/2,d=room.d/2,h=room.h;
  const cafe=room.id==="interior-cafe",lab=room.id==="interior-lab";
  const finish=lab?"#ced4d2":cafe?"#e0cbb3":"#f1e3d3";
  const light=lab?"#d2edf0":"#ffdb9d";
  function books(x:number,y:number,z:number,n:number){
    let u=x;
    for(let i=0;i<n;i++){
      const a=.039+rng()*.044,b=.19+rng()*.15;
      steel.box([u+a*.5,y+b*.5,z],[a,b,.185],covers[Math.floor(rng()*7)]);
      steel.box([u+a*.5,y+.068,z+.094],[a*.83,.014,.005],"#d7bc81");
      u+=a+.006;
    }
  }
  function potted(x:number,y:number,z:number,r:number){
    steel.beam([x,y,z],[x,y+r*1.83,z],r,"#b27754");
    steel.beam([x,y+1.53*r,z],[x,y+1.83*r,z],r*1.09,"#9c6142");
    for(let i=0;i<16;i++){
      const a=i*2.4,rad=(.5+rng()*1.2)*r;
      const top:XYZ=[x+Math.cos(a)*rad,y+r*(3+rng()*3),z+Math.sin(a)*rad];
      steel.beam([x,y+r*1.52,z],top,r*.041,"#495638");
      steel.ellipsoid(top,[r*.45,r*1.1,r*.17],i%2?"#617447":"#445936",[.47,-a+1.57,.18]);
    }
  }
  function legs(x:number,y:number,z:number,a:number,b:number){
    for(const s of [-1,1])for(const t of [-1,1])steel.beam([x+s*a,.14,z+t*b],[x+s*a,y,z+t*b],.03,frame);
  }
  // The front panes occupy the collision wings, leaving the centre open.
  oak.box([0,.054,0],[room.w,.17,room.d],"#ddd3c2");
  wall.box([0,h/2+.1,-d],[room.w,h,.23],finish);
  wall.box([0,h+.16,0],[room.w+.54,.2,room.d+.64],finish);
  steel.box([0,h+.29,0],[room.w+.72,.13,room.d+.76],frame);
  steel.box([0,h+.39,0],[room.w-.25,.12,room.d-.2],"#636963");
  for(const s of [-1,1]){
    const wing=w-room.doorWidth/2;
    wall.box([w*s,h/2+.1,0],[.24,h,room.d],finish);
    oak.box([w*s,.22,0],[.282,.23,room.d],"#71573a");
    glass.box([s*(w-wing*.5),h/2+.13,d],[wing,h,.038],"#b7ced5");
    for(let i=0;i<3;i++)steel.box([s*(w-i*wing/2),h/2+.1,d],[.086,h,.144],frame);
    for(const y of [.21,2.77])steel.box([s*(w-wing*.5),y,d],[wing,.1,.142],frame);
    oak.box([s*(w+.116),2.23,0],[.055,1.11,room.d-.29],"#dbb385");
    for(let i=0;i<12;i++)steel.box([s*(w+.151),1.82,(i/11-.5)*(room.d-.12)],[.083,3.55,.063],frame);
    potted(s*(w-.57),.14,d-.78,.22);
  }
  for(let i=-3;i<=3;i++)oak.box([i*1.09,h+.009,0],[.093,.155,room.d+.41],"#a98a62");
  steel.box([0,h-.35,d],[room.w+.26,h-2.62,.23],frame);
  lit.box([0,h-.82,d+.143],[room.w-.09,.022,.039],light);
  for(const x of [-2.17,0,2.17]){
    const y=h-.71;
    steel.beam([x,h,.04],[x,y,.04],.012,frame);
    steel.beam([x,y,.04],[x,y-.104,.04],.208,brass);
    lit.beam([x,y-.113,.04],[x,y-.125,.04],.198,light);
  }
  for(const s of [-1,1]){
    oak.box([s*2.55,1.54,-d+.21],[1.58,2.86,.17],"#a8845b");
    for(let i=0;i<6;i++){
      const y=.42+i*.48;
      oak.box([s*2.55,y,-d+.37],[1.64,.049,.47],"#dbb483");
      lit.box([s*2.55,y-.034,-d+.51],[1.57,.01,.052],light);
      if(i===5||(!cafe&&i%3===2))potted(s*2.55,y+.025,-d+.37,.094);
      else if(cafe){
        for(let k=-3;k<=3;k++){
          const x=s*2.55+.202*k;
          steel.beam([x,y+.028,-d+.399],[x,y+.233,-d+.399],.077,i%2?porcelain:"#754735");
          steel.beam([x,y+.224,-d+.399],[x,y+.254,-d+.399],.081,brass);
        }
      }else books(s*2.55-.58,y+.026,-d+.39,17);
    }
  }
  steel.box([0,2.141,-d+.151],[3.21,1.67,.053],frame);
  if(cafe){
    oak.box([0,.66,-1.98],[5.53,1.05,.93],"#c5aa84");
    for(let i=-27;i<=27;i++)oak.box([i*.098,.647,-1.491],[.067,.99,.064],"#e1c294");
    wall.box([0,1.224,-1.98],[5.73,.108,1.11],"#f1e3cc");
    lit.box([0,1.155,-1.48],[5.5,.02,.031],light);
    steel.box([-1.53,1.51,-2],[1.14,.44,.57],"#313537");
    steel.box([-1.53,1.58,-1.71],[1.098,.21,.019],brass);
    steel.box([-1.53,1.718,-2],[1.177,.057,.608],"#575958");
    for(let j=-2;j<=2;j++){
      const x=-1.51+j*.194;
      steel.beam([x,1.743,-1.94],[x,1.869,-1.94],.072,porcelain);
      steel.ellipsoid([x,1.592,-1.687],[.033,.033,.021],frame);
    }
    steel.box([1.51,1.328,-1.98],[1.58,.088,.66],brass);
    glass.box([1.51,1.565,-1.98],[1.55,.406,.635],"#e2ecf3");
    for(let j=0;j<6;j++)steel.ellipsoid([.954+j%3*.54,1.437,-1.79-.29*Math.floor(j/3)],[.219,.091,.115],j%2?"#bb6427":"#e8ad5d");
    for(const s of [-1,1]){
      const x=2.15*s;
      const top=.14+cafeBase.height;
      steel.beam([x,.14,.7],[x,top-.009,.7],cafeBase.radius,frame);
      steel.beam([x,top-.009,.7],[x,top-.005,.7],cafeBase.radius,brass);
      steel.beam([x,top-.005,.7],[x,top,.7],cafeBase.radius-.004,"#344042");
      steel.beam([x,top,.7],[x,.88,.7],.054,frame);
      oak.beam([x,.88,.7],[x,.949,.7],.57,"#dfbd8c");
      for(const j of [-1,1]){
        const z=.7+cafeBase.fromSeat*j;
        legs(x,.59,z,.17,.16);
        oak.box([x,.61,z],[.477,.082,.444],"#c69562");
        oak.box([x,.826,z+.18*j],[.477,.424,.055],"#c69562",[.11*j,0,0]);
        steel.beam([x+.15,.951,.7+j*.26],[x+.15,.962,.7+j*.26],.105,porcelain);
        steel.ellipsoid([x+.15,.977,.7+j*.26],[.071,.024,.053],"#ba682e");
      }
      potted(x,.947,.7,.074);
    }
  }else if(lab){
    oak.box([0,.913,-.62],[5.32,.095,1.22],"#ecd9b5");
    legs(0,.91,-.62,2.45,.48);
    for(let i=-1;i<=1;i++){
      const x=i*1.7;
      officeAccessories(steel,lit,x,i);
      if(i!==-1)potted(x-.625,.961,-.784,.057);
      officeKeyboard(steel,x,.365);
      const {height,width,depth,fromSeat}=studioRest;
      const z=.365-fromSeat;
      steel.cushion([x,.14+height*.5-.002,z],[width,height-.004,depth],.018,frame,undefined,2);
      for(let strip=-7;strip<=7;strip++)
        steel.box([x,.14+height-.002,z+strip*.031],[width-.037,.004,.027],"#424c51");
      steel.beam([x,.17,.365],[x,.609,.365],.047,frame);
      steel.box([x,.614,.365],[.51,.095,.45],"#3e5052");
      steel.box([x,.943,.573],[.518,.59,.082],"#54696d",[.089,0,0]);
      for(let k=0;k<5;k++)steel.beam([x,.202,.365],[x+.266*Math.cos(k*1.257),.16,.365+.266*Math.sin(k*1.257)],.031,frame);
    }
    potted(-2.68,.14,-2.14,.24);
  }else{
    oak.box([-1.6,.317,-1.65],[3.16,.28,1.26],"#c79864");
    oak.box([-1.6,.59,.21],[1.7,.096,.68],"#efd8af");
    legs(-1.6,.57,.21,.747,.26);
    potted(-1.98,.644,.255,.087);
    for(let i=0;i<3;i++)steel.box([-1.25,.673+i*.058,.274],[.36,.053,.24],covers[i],[0,i*.17,0]);
    oak.box([2,.45,.8],[1.84,.624,1.09],"#d5b68c");
    steel.box([2,.802,.8],[1.95,.084,1.18],porcelain);
    potted(2.54,.846,.84,.119);
    steel.beam([.54,.14,-2.64],[.54,2.03,-2.64],.028,brass);
    lit.beam([.54,1.76,-2.64],[.54,2.12,-2.64],.304,porcelain);
  }
  return {wall:wall.build(),oak:oak.build(),steel:steel.build(),lit:lit.build(),glass:glass.build()};
}

const Interior=memo(function Interior({room}:{room:Room}){
  const {lights}=useAtmosphere();
  const showLabels=useEdenStore(s=>s.showLabels);
  const visitRoom=useEdenStore(s=>s.visitRoom);
  const g=useMemo(()=>furnish(room),[room]);
  const palette=useArt();
  const distant=useMemo(()=>drawing(palette,b=>shop(b,0,-.043,0,room.w,room.h+.11,room.d,
    room.id==="interior-cafe"?0:room.id==="interior-lab"?2:1),"临街屋"),[palette,room]);
  useDrawing(distant);
  const name=useMemo(()=>lettering(room,false),[room]);
  useEffect(()=>()=>{name.dispose();},[name]);
  const d=room.d/2,lab=room.id==="interior-lab";
  return <group position={[room.cx,0,room.cz]} onClick={e=>{
    const s=useEdenStore.getState();
    if(s.gamePhase==="playing"&&s.cameraMode!=="first_person"){
      e.stopPropagation();
      visitRoom(room);
    }
  }}>
    <StreetDetail x={room.cx} z={room.cz} range={45} distant={<primitive object={distant}/>}>
    <mesh geometry={g.oak} castShadow receiveShadow><Surface kind="oak" roughness={.66} color="#bd9b7c"/></mesh>
    <mesh geometry={g.wall} castShadow receiveShadow><Surface kind="plaster" roughness={.86} color="#d6cfc7"/></mesh>
    <mesh geometry={g.steel} castShadow receiveShadow><Surface kind="steel" roughness={.48} metalness={.27}/></mesh>
    <mesh geometry={g.lit}><meshBasicMaterial vertexColors color={new THREE.Color().setScalar(2.12+lights*1.68)}/></mesh>
    <mesh geometry={g.glass}><meshStandardMaterial vertexColors transparent opacity={.17} metalness={.31} roughness={.115} depthWrite={false}/></mesh>
    <mesh position={[0,room.h-.35,d+.119]}><planeGeometry args={[4.36,.677]}/><meshBasicMaterial map={name} color={new THREE.Color().setScalar(1.4+lights)}/></mesh>
    <mesh position={[0,2.141,-d+.184]}><planeGeometry args={[3.12,1.57]}/><Panel picture={lab?3:room.id==="interior-cafe"?2:1}/></mesh>
    {lab&&<Workstations/>}
    {room.id==="interior-residence"&&<>
      {[-1,0,1].map(i=><group key={i} position={[-1.6+i*.94,0,-1.59]}>
        <RoundedBox radius={.11} args={[.946,.294,.968]} position={[0,.14+publicSeatHeight-.147,0]}><Surface kind="leather" vertexColors={false} color="#8c9e8c" roughness={.95}/></RoundedBox>
        <RoundedBox radius={.098} args={[.942,.799,.267]} position={[0,.873,-.385]} rotation={[-.15,0,0]}><Surface kind="leather" vertexColors={false} color="#758b79" roughness={.94}/></RoundedBox>
      </group>)}
    </>}
    </StreetDetail>
    {showLabels&&<Html center position={[0,room.h+.85,d]} zIndexRange={[8,0]} style={{pointerEvents:"none"}}><div className="agent-tag">{room.zhName} · 可步入</div></Html>}
  </group>;
});

export function WalkableInteriors(){
  return <>{ENTERABLE_INTERIORS.filter(r=>r.id!=="interior-lobby"&&!r.id.startsWith("hotel-")).map(room=><Interior key={room.id} room={room}/>)}</>;
}
