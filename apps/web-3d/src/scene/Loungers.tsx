import {useMemo,useRef} from "react";
import {useFrame} from "@react-three/fiber";
import * as T from "three";
import {sandSeats,umbrellas} from "./coastLayout";
import {livePedestrians} from "./pedestrians";
import {PorcelainCup,Tablet} from "./WorkTools";
import {bookTray,cupTray,bottleWidth,caddy,chair,chairPose,nozzle,sunCare} from "./suncare";
import {Forms,Swatch as S,type Point} from "./anime/forms";
import {useDrawing} from "./anime/drawing";
import {useArt} from "./anime/Illustration";

const teak=0xae7249,ivory=0xfff3dc,brass=0x926039;
const stowed=sunCare(0);
function backrest(color:number){
  const g=new Forms();
  g.block(0,0,-.046,.692,.873,.024,color,S.Fabric,0,1,S.Fabric,true);
  // A sprung lumbar panel follows the curve of the seated torso.
  // Use one continuous surface so the stripes stay flush at the folds.
  const seam=[0,.116,.212,.325,.467,.553,.62,.689,.87];
  const depth=[-.02,.028,.059,.062,.055,.051,.025,-.015,-.02];
  for(let i=0;i<seam.length-1;i++){
    const point=(j:number,k:number):Point=>[(j-8)*.04325,seam[k],depth[k]];
    for(let j=0;j<16;j++)g.quad(point(j,i),point(j+1,i),point(j+1,i+1),point(j,i+1),
      S.Fabric,j%2?ivory:color,1,1);
    for(const edge of [0,16]){
      const a=point(edge,i),b=point(edge,i+1);
      g.quad([a[0],a[1],-.022],a,b,[b[0],b[1],-.022],S.Fabric,color);
      g.tube(a,b,.005,ivory,.005,5,S.Fabric,false);
    }
  }
  for(const sign of [-1,1]){
    g.post(sign*.357,-.038,0,.028,.94,teak,.027,10);
    g.tube([sign*.331,.018,0],[sign*.396,.018,0],.041,brass,.04,12);
  }
  g.tube([-.357,.879,0],[.357,.879,0],.028,teak,.028,10);
  g.tube([-.237,.695,-.009],[.237,.695,-.009],.069,ivory,.069,24,S.Fabric);
  for(const sign of [-1,1])g.tube([sign*.206,.695,-.009],[sign*.221,.695,-.009],.07,color,.07,23,S.Fabric);
  return g;
}
function footrest(color:number){
  const g=new Forms();
  const length=chair.reach-chair.front+chair.overlap;
  g.block(0,-.059,length*.5,.682,.056,length,color,S.Fabric,0,1,S.Fabric,true);
  for(let j=-3;j<=3;j++)g.plane(j*.087,0,length*.5,.044,length,S.Fabric,ivory);
  for(const sign of [-1,1]){
    g.block(sign*.331,-.083,length*.5-.064,.038,.048,length+.132,teak,S.Deck,1,1,S.Deck,true);
    g.block(sign*.339,-.031,length*.5,.017,.029,length,ivory);
  }
  g.tube([-.349,-.021,length],[.349,-.021,length],.024,teak,.024,10);
  return g;
}
function sunOil(){
  const g=new Forms();
  const amber=0xf08c29,sea=0x157775;
  g.post(0,-.079,0,.031,.013,amber,.035,18);
  g.post(0,-.066,0,.035,.109,0xeb791b,.034,20);
  g.post(0,-.041,0,.0354,.063,ivory,.0354,20);
  g.post(0,-.048,0,.0355,.009,sea,.0355,20);
  g.post(0,.043,0,.034,.021,amber,.018,20);
  g.post(0,.064,0,.022,.024,sea,.022,16);
  g.post(0,.087,0,.013,nozzle-.087,ivory,.009,12);
  for(let i=0;i<4;i++){
    const a=i*Math.PI*.5;
    const x=.0356*Math.sin(a),z=.0356*Math.cos(a);
    g.tube([x,-.007,z],[x*1.021,-.007,z*1.021],.011,amber,.011,12);
  }
  return g;
}

function RestingProp({seat}:{seat:typeof sandSeats[number]}){
  const ref=useRef<T.Group>(null);
  const reader=seat.name==="lagoon",tray=reader?bookTray:cupTray;
  useFrame(({camera})=>{
    const item=ref.current;
    if(!item)return;
    const carry=livePedestrians.get("visitor/"+seat.name)?.tray?.carry;
    item.visible=!carry&&camera.position.distanceToSquared(item.position)<784;
  });
  return <group ref={ref} position={[seat.x+tray.x,seat.y+tray.y,seat.z+tray.z]}
    rotation={[reader?bookTray.angle:0,0,0]}>
    {reader?<Tablet app="notes"/>:<PorcelainCup/>}
  </group>;
}

export function Loungers(){
  const art=useArt();
  const items=useMemo(()=>{
    const group=new T.Group();
    const beds=sandSeats.map(seat=>{
      const tint=Number.parseInt(umbrellas[seat.index].color.slice(1),16);
      const base=new T.Group();
      base.name="lounger/"+seat.name;
      base.position.set(seat.x,seat.y,seat.z);
      const back=backrest(tint).mesh(art.solid,"Adjustable backrest");
      back.position.set(0,0,chair.rear);
      const legs=footrest(tint).mesh(art.solid,"Sliding leg support");
      const frame=new Forms();
      frame.post(caddy.x,.202,caddy.z,.067,.055,teak,.067,14);
      frame.post(caddy.x,.256,caddy.z,.055,.004,brass,.055,14);
      if(seat.name==="lagoon"){
        const {x,y,z,angle}=bookTray;
        const ledge=y-.082*Math.cos(angle),front=z-.082*Math.sin(angle);
        frame.block(x,ledge-.022,front,.249,.022,.062,teak,S.Deck,1,1,S.Deck,true);
        frame.tube([.357,.202,.192],[x,ledge-.004,front],.022,brass);
        for(const dx of [-.065,.065])
          frame.tube([x+dx,ledge,front+.017],[x+dx,y+.007,z+.018],.01,brass);
      }else{
        frame.post(cupTray.x,cupTray.y-.076,cupTray.z,.077,.019,teak,.077,20);
        frame.tube([-.357,.214,.195],[cupTray.x,.24,cupTray.z],.021,brass);
      }
      const bottle=sunOil().mesh(art.solid,"防晒油");
      const drop=new Forms().post(0,-.049,0,.0033,.049,0xffedc4,.004,7).mesh(art.solid,"掌心");
      for(const side of [-1,1]){
        frame.block(side*.312,-.116,.135,.037,.053,.248,brass);
        frame.tube([side*.312,-.108,.056],[side*.312,-.026,chair.front-.014],.017,teak,.017,7);
      }
      base.add(back,legs,frame.mesh(art.solid,"Slide rails"),bottle,drop);
      group.add(base);
      return {seat,base,back,legs,bottle,drop};
    });
    return {group,beds};
  },[art]);
  useDrawing(items.group);
  useFrame(({camera})=>{
    for(const {base,back,seat,legs,bottle,drop} of items.beds){
      base.visible=camera.position.distanceToSquared(base.position)<181**2;
      if(!base.visible)continue;
      const person=livePedestrians.get("visitor/"+seat.name);
      const pose=chairPose(person?.lounge??0);
      back.rotation.x=pose.angle;
      legs.visible=pose.extension>.008;
      legs.scale.z=pose.extension;
      legs.position.set(0,pose.lift,chair.front-chair.overlap);
      const item=person?.care??stowed;
      bottle.position.set(item.x,item.y,item.z);
      bottle.rotation.z=item.angle;
      bottle.scale.set(bottleWidth*(1-.079*item.squeeze),1,bottleWidth);
      drop.visible=item.squeeze>.012;
      if(drop.visible){
        drop.position.set(item.x-nozzle*Math.sin(item.angle),item.y+nozzle*Math.cos(item.angle),item.z);
        drop.scale.y=item.squeeze;
      }
    }
  });
  return <><primitive object={items.group}/>{sandSeats.map(seat=><RestingProp key={seat.name} seat={seat}/>)}</>;
}
