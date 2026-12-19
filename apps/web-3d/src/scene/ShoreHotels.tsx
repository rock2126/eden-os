import {Surface} from "./Surface";
import {useFrame} from "@react-three/fiber";
import {DoubleBedding} from "./Bedding";
import {livePedestrians} from "./pedestrians";
import {memo,useEffect,useMemo,useRef} from "react";
import * as THREE from "three";
import {hotelBed as bed,hotels,hotelSeat as chair} from "@eden/shared";
import {useEdenStore} from "../store";
import {MeshBuilder,randomStream} from "./geometry";
import {ENTERABLE_INTERIORS,hotelTable} from "./worldPhysics";

type Hotel=typeof hotels[number];
const walnut="#784633",honey="#ad754e",dark="#2a2422",bronze="#bd8850",linen="#f1e7d8";
const vanilla="#ffdb99";

function suite(room:Hotel){
  const wall=new MeshBuilder(),timber=new MeshBuilder(),soft=new MeshBuilder();
  const metal=new MeshBuilder(),lights=new MeshBuilder();
  const hw=room.w/2,hd=room.d/2;
  const tone=room.id==="luna"?"#793e39":"#215355";
  const rand=randomStream(room.id==="luna"?41:57);
  const {accent}=room;
  // Heights here and in the navigation model are measured from the finished floor.
  wall.box([0,1.77,-hd],[room.w,3.54,.193],"#81634d");
  wall.box([0,3.51,0],[room.w+.05,.132,room.d+.05],"#e3ccb1");
  timber.box([0,-.072,0],[room.w+.196,.144,room.d+.187],"#ddbf97");
  soft.box([0,.008,-.25],[4.294,.016,3.415],tone);
  soft.box([0,.019,-.25],[4.156,.01,3.26],"#c09e7a");
  soft.box([0,.027,-.25],[4.073,.011,3.193],room.id==="luna"?"#ae604d":"#517671");
  for(let i=-10;i<=10;i++){
    const x=i*.174;
    soft.box([x,.034,.923],[.043,.003,.33],accent,[0,.48,0]);
    soft.box([x,.034,1.195],[.043,.003,.23],accent,[0,-.48,0]);
  }

  const z=bed.z;
  timber.box([0,.178,z],[bed.width-.112,.281,bed.depth-.06],dark);
  timber.cushion([0,.286,z],[bed.width+.061,.13,bed.depth+.041],.043,honey);
  soft.cushion([0,bed.height-.102,z],[bed.width,.204,bed.depth],.076,linen);

  for(let i=-5;i<6;i++){
    soft.cushion([i*.321,.766,z-1.183],[.316,1.12,.141],.043,tone,undefined,2);
    metal.beam([i*.321-.16,1.318,z-1.196],[i*.321+.16,1.318,z-1.196],.012,bronze);
  }
  lights.box([0,1.383,z-1.242],[3.563,.023,.014],vanilla);
  for(let i=-1;i<=1;i++){
    metal.box([i*.886,2.128,-hd+.145],[.862,1.27,.08],bronze);
    soft.box([i*.886,2.128,-hd+.191],[.831,1.239,.02],dark);
  }
  for(const s of [-1,1]){
    const x=s*1.638;
    soft.cushion([s*bed.offset,bed.height+.058,z-.768],[.896,.193,.521],.093,linen,[-.087,.034*s,0]);
    timber.cushion([x,.405,-1.89],[.661,.474,.52],.043,walnut);
    for(let k=0;k<2;k++){
      timber.box([x,.302+k*.206,-1.624],[.62,.19,.02],honey);
      metal.box([x,.338+k*.206,-1.6],[.141,.015,.033],bronze);
    }
    for(let k=0;k<3;k++)soft.box([x+s*.086,.659+k*.035,-1.9],[.266,.033,.193],
      [tone,"#dec9ae",accent][k],[0,(rand()-.5)*.43,0]);
    // A brass drop with a blown-glass diffuser, a recess and a thin skirt.
    metal.beam([x,1.527,-1.789],[x,3.45,-1.789],.009,dark);
    metal.beam([x,1.467,-1.789],[x,1.61,-1.789],.046,bronze);
    lights.ellipsoid([x,1.326,-1.789],[.137,.184,.137],vanilla);
    metal.beam([x,1.233,-1.789],[x,1.249,-1.789],.137,bronze);
    const cx=s*chair.x,cz=chair.z;
    for(const a of [-1,1])for(const b of [-1,1]){
      metal.beam([cx+a*.327,.007,cz+b*.386],[cx+a*.272,.39,cz+b*.365],.024,bronze);
    }
    soft.cushion([cx,.393,cz],[.739,.195,.919],.091,accent);
    soft.cushion([cx+s*.35,.673,cz],[.179,.782,.908],.088,tone,[0,0,-s*.085]);
    for(const a of [-1,1]){
      soft.cushion([cx+s*.024,.597,cz+a*.414],[.657,.284,.13],.061,tone);
    }
    timber.box([s*(hw-.263),.536,-.284],[.437,1.072,1.274],walnut);
    metal.box([s*(hw-.263),1.079,-.284],[.477,.047,1.329],bronze);
    const vx=s*(hw-.266);
    soft.ellipsoid([vx,1.25,-.29],[.137,.173,.14],"#aba68d");
    soft.beam([vx,1.312,-.29],[vx,1.434,-.29],.078,"#aea88f");
    for(let j=0;j<9;j++){
      const ax=vx-s*rand()*.176,az=-.29+(rand()-.5)*.535,y=1.511+rand()*.382;
      soft.beam([vx,1.38,-.29],[ax,y,az],.005,"#475638");
      soft.ellipsoid([ax,y,az],[.012,.084,.041],j%3?"#718057":"#485b3e",[rand()*.871,rand()*.78,s*.61]);
    }

    wall.box([s*hw,1.77,0],[.161,3.54,room.d],"#f2d5b5");
    for(let i=0;i<18;i++)timber.box([s*(hw-.098),1.754,hd-.124-i*.185],[.033,3.493,.036],honey);
    timber.box([s*(hw-.095),.088,0],[.046,.176,room.d],walnut);
    lights.box([s*(hw-.101),3.337,0],[.013,.031,room.d-.17],vanilla);
    // Brushed brass sconces on ribbed timber. The lamps sit clear of
    // the pocket doors even when both leaves are slid all the way back.
    const lx=2.061*s,lz=hd-.185;
    timber.box([lx,1.416,lz+.08],[1.27,2.83,.044],honey);
    for(let k=-8;k<=8;k++){
      timber.box([lx+.071*k,1.417,lz+.04],[.061,2.819,.054],k%3?walnut:"#8e583d");
    }
    metal.box([lx,1.805,lz],[.106,1.267,.031],bronze);
    metal.box([lx,1.808,lz-.053],[.057,.319,.111],bronze);
    lights.beam([lx,1.434,lz-.155],[lx,2.158,lz-.155],.058,vanilla);
    for (const a of [-1,1]){
      metal.beam([lx,1.793+.328*a,lz-.155],[lx,1.793+.375*a,lz-.155],.065,bronze);
    }
    // Low pedestal tables leave the approach from the entrance clear.
    const tx=s*hotelTable.x,tz=hotelTable.z;
    metal.beam([tx,.015,tz],[tx,.054,tz],.186,dark);
    metal.beam([tx,.043,tz],[tx,.502,tz],.034,bronze);
    metal.beam([tx,.482,tz],[tx,.517,tz],hotelTable.radius,bronze);
    timber.beam([tx,.511,tz],[tx,.532,tz],.238,walnut);
    const saucer=tx-s*.085;
    soft.beam([saucer,.531,tz+.059],[saucer,.549,tz+.059],.085,linen);
    metal.beam([saucer,.547,tz+.059],[saucer,.552,tz+.059],.066,bronze);
    soft.beam([tx+s*.092,.533,tz-.061],[tx+s*.092,.678,tz-.061],.066,"#e8c998");
    lights.ellipsoid([tx+s*.092,.692,tz-.061],[.012,.025,.011],vanilla);
    // Two opaque side panels frame an inset entrance under the canopy.
    const wing=hw-1.31;
    wall.box([s*(hw-wing/2),1.766,hd],[wing,3.532,.159],"#8e6755");
    for(let j=0;j<11;j++){
      timber.box([s*(hw-.111-j*(wing-.141)/11),1.51,hd+.113],[.062,3.02,.118],walnut);
    }
    metal.box([s*1.334,1.429,hd],[.082,2.858,.329],bronze);
    lights.box([s*1.334,1.431,hd+.172],[.014,2.851,.013],vanilla);
    for(let j=0;j<8;j++){
      timber.box([s*(1.386+j*.11),1.643,-hd+.195],[.067,3.276,.161],honey);
    }
  }
  wall.box([0,3.121,hd],[room.w,.87,.252],dark);
  metal.box([0,3.399,hd+.312],[room.w+.19,.136,1.172],dark);
  lights.box([0,3.332,hd+.739],[room.w,.016,.036],vanilla);
  timber.box([0,2.977,hd+.148],[3.14,.612,.08],tone);
  return {wall:wall.build(),timber:timber.build(),soft:soft.build(),metal:metal.build(),lights:lights.build()};
}

function painting(h:Hotel,sign=false){
  const c=document.createElement("canvas"),w=c.width=1024,r=c.height=sign?192:512;
  const g=c.getContext("2d")!;
  const luna=h.id==="luna";
  if(sign){
    g.fillStyle=luna?"#37211c":"#102828";
    g.fillRect(0,0,w,r);
    g.fillStyle="#ffe0a4";
    g.font="normal 84px Georgia,serif";
    g.textAlign="center";
    g.fillText(h.sign.split("").join(" "),512,96);
    g.font="500 38px system-ui";
    g.fillText(h.name.split("").join("  "),512,160);
    for(const x of [61,781])g.fillRect(x,74,182,2);
  }else{
    const rand=randomStream(luna?63:84);
    const sea=g.createLinearGradient(0,0,0,r);
    sea.addColorStop(0,luna?"#573041":"#396662");
    sea.addColorStop(.541,luna?"#e78c56":"#e8be98");
    sea.addColorStop(.543,luna?"#bc7560":"#599996");
    sea.addColorStop(1,"#192525");
    g.fillStyle=sea;g.fillRect(0,0,w,r);
    const sun=luna?517:766;
    g.fillStyle="#fff1c2";
    g.beginPath();g.arc(sun,186,68,0,Math.PI*2);g.fill();
    for(let i=0;i<4;i++){
      g.fillStyle=["#b0634777","#71324986","#43314ac9","#1f3637"][i];
      g.beginPath();g.moveTo(0,302);
      for(let x=0;x<=w;x+=2){
        const e=Math.abs(x-sun)/680;
        g.lineTo(x,235+i*21+e*(-131+64*Math.cos(.015*x+i)+31*Math.sin(.043*x+i*.397)+rand()*8));
      }
      g.lineTo(w,296);g.lineTo(0,296);g.fill();
    }
    for(let k=0;k<4800;k++){
      const y=rand(),x=rand()*w;
      g.fillStyle=Math.abs(x-sun)<(1+y)*rand()*74?"#fee2a9ad":rand()<.4?"#fff4b530":"#15334436";
      g.fillRect(x,297+y*217,2+rand()*26*y,rand()*2.8);
    }
    for(let i=1;i<=2;i++)g.clearRect(w*i/3-14,0,28,r);
  }
  const map=new THREE.CanvasTexture(c);
  map.anisotropy=4;
  map.colorSpace=THREE.SRGBColorSpace;
  return map;
}

function SuiteDoors({h}:{h:Hotel}){
  const panels=useRef<THREE.Group>(null);
  const openness=useRef(0);
  const door=useMemo(()=>{
    const panel=new MeshBuilder();
    panel.box([0,1.334,0],[1.322,2.68,.088],"#392920");
    panel.box([0,1.341,0],[1.213,2.56,.095],bronze);
    panel.box([0,1.341,0],[1.19,2.542,.107],h.id==="luna"?"#663a31":"#25454a");
    for(const side of [-1,1]){
      for(let i=0;i<7;i++)panel.box([(i-3)*.091,1.3,side*.06],[.016,2.437,.02],walnut);
      panel.beam([.454,.742,side*.11],[.454,1.36,side*.11],.021,bronze);
      for(const y of [.774,1.323])panel.beam([.454,y,side*.06],[.454,y,side*.113],.022,bronze);
    }
    return panel.build();
  },[h.id]);
  useFrame(({camera},dt)=>{
    if(!panels.current)return;
    const near=(x:number,z:number)=>Math.abs(x-h.x)<1.434&&Math.abs(z-(h.z+h.d*.5))<1.496;
    let open=camera.position.y<3&&near(camera.position.x,camera.position.z);
    for(const p of livePedestrians.values()){
      if(p.y<2&&p.z<h.z+h.d*.5+.364&&near(p.x,p.z)){open=true;break;}
    }
    const t=openness.current=THREE.MathUtils.damp(openness.current,open?1:0,open?6.74:3.76,dt);
    panels.current.children[0].position.x=-.661-1.313*t;
    panels.current.children[1].position.x=.661+1.313*t;
  });
  return <group ref={panels} position={[0,0,h.d*.5]}>
    <mesh geometry={door} castShadow><Surface kind="walnut" roughness={.46}/></mesh>
    <mesh geometry={door} rotation-y={Math.PI} castShadow><Surface kind="walnut" roughness={.46}/></mesh>
  </group>;
}

function Room({h}:{h:Hotel}){
  const g=useMemo(()=>suite(h),[h]);
  const [sign,art]=useMemo(()=>[painting(h,true),painting(h)],[h]);
  useEffect(()=>()=>{art.dispose();sign.dispose();},[art,sign]);
  return <group name={h.name} position={[h.x,.14,h.z]} onClick={event=>{
    const state=useEdenStore.getState();
    if(state.gamePhase==="playing"&&state.cameraMode!=="first_person"){
      event.stopPropagation();
      state.visitRoom(ENTERABLE_INTERIORS.find(s=>s.id==="hotel-"+h.id)!);
    }
  }}>
    <SuiteDoors h={h}/>
    <DoubleBedding room={h.id} edge={h.id==="luna"?"#903e31":"#408786"}/>
    <mesh geometry={g.wall} receiveShadow castShadow>
      <Surface room="hotel" kind="plaster" roughness={.841} color="#d6cfc7"/>
    </mesh>
    <mesh geometry={g.timber} receiveShadow castShadow>
      <Surface room="hotel" kind="oak" roughness={.43} color="#bd9b7c"/>
    </mesh>
    <mesh geometry={g.soft} receiveShadow castShadow><Surface room="hotel" kind="cotton" roughness={.883}/></mesh>
    <mesh geometry={g.metal}><Surface kind="steel" metalness={.564} roughness={.272}/></mesh>
    <mesh geometry={g.lights}><meshBasicMaterial vertexColors color={new THREE.Color().setScalar(2.36)}/></mesh>
    <mesh position={[0,2.128,-h.d/2+.209]}>
      <planeGeometry args={[2.655,1.193]}/>
      <meshBasicMaterial map={art} alphaTest={.5} color={new THREE.Color().setScalar(.813)}/>
    </mesh>
    <mesh position={[0,2.977,h.d/2+.19]}>
      <planeGeometry args={[3.1,.58]}/><meshBasicMaterial map={sign}/>
    </mesh>
  </group>;
}
export const ShoreHotels=memo(function ShoreHotels(){
  return <>{hotels.map(h=><Room key={h.id} h={h}/>)}</>;
});
