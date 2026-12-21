import {turtle} from "./turtle";
import {memo,useMemo,useEffect,useRef} from "react";
import {useFrame,useThree} from "@react-three/fiber";
import * as T from "three";
import {useEdenStore} from "../../store";
import {waveParameters} from "../worldPhysics";
import {useAtmosphere} from "../Atmosphere";
import {marineLife} from "../marineLife";
import {reef} from "../reef";
import {applyHull,courses,hull,navigate,type Course} from "../seamanship";
import {BoatWake} from "../BoatWake";
import {drawing,useDrawing} from "./drawing";
import {Forms,Swatch as S,type Point} from "./forms";
import {useArt} from "./Illustration";

function vessel(g:Forms,s:S,L:number){
  const size=L*.5;
  const beam=L*(s===S.Freighter?.106:.145);
  const blue=0x17425b,ivory=0xfff5de;
  const deck=s===S.Freighter?L*.137:L*.112;
  const height=deck+.627;
  const cut=[[-1,.65],[-.84,1],[.46,1],[.817,.683],[1,0]];
  for(let i=1;i<cut.length;i++){
    const corner=(sign:number,k:number,t:number):Point=>[sign*cut[k][1]*beam*(.797+.203*t),-.627+height*t,cut[k][0]*size];
    for(const a of [-1,1]){
      const color=s===S.Freighter?0xa22f2c:ivory;
      g.quad(corner(a,i-1,0),corner(a,i,0),corner(a,i,1),corner(a,i-1,1),S.Paint,color);
    }
    g.quad(corner(-1,i-1,1),corner(1,i-1,1),corner(1,i,1),corner(-1,i,1),S.Deck);
  }
  // Register the painted waterline with the 3D hull. A side print is
  // projected to each rail, leaving the forecastle, stern and roof clear.
  const h=s===S.Freighter?L*.393:L*.43;
  for(const a of [-1,1]){
    const x=a*(beam+.029);
    const pt=(t:number,y:number):Point=>[x,y-.12*L,size*t];
    g.quad(pt(1,0),pt(-1,0),pt(-1,h),pt(1,h),s);
  }
  if(s===S.Freighter){
    const colors=[0xf59057,0xe4ad41,0x3e9aaa,0x4873a9,0xf0e4d0];
    for(let i=0;i<5;i++)for(let k=0;k<2;k++){
      const x=(k-.5)*beam*.81,z=(i-1.8)*L*.139;
      const stack=(i+k)%2?2:1;
      for(let j=0;j<stack;j++)g.block(x,deck+j*.067*L,z,beam*.79,L*.065,L*.136,colors[(2*i+j+k)%5]);
    }
    g.block(0,deck,-size*.62,beam*1.32,L*.135,L*.175,ivory,S.Deco,4,.25);
    g.block(0,deck+.135*L,-size*.62,beam*1.541,.261,L*.19,blue);
    g.post(0,deck+.135*L,-size*.62,.157,L*.136,blue,.085,5);
  }else{
    for(let j=0;j<2;j++){
      g.block(0,deck+.091*L*j,-.08*L,beam*(1.679-.241*j),.089*L,L*(.705-.067*j),ivory,S.Deco,3,.192);
      g.block(0,deck+.091*L*j+L*.082,-.08*L,beam*1.739,L*.011,L*.75,0xfbbb46);
    }
    g.post(0,deck+.179*L,-.173*L,.065,.093*L,blue,.036);
  }
}

const Ship=memo(function Ship({course,offset,speed,length,swatch}:{course:Course;offset:number;speed:number;length:number;swatch:S}){
  const art=useArt();
  const model=useMemo(()=>drawing(art,g=>vessel(g,swatch,length),"航线 "+course),[art,length,swatch,course]);
  useDrawing(model);
  const boat=useMemo(()=>hull(0,0),[]);
  const travel=useRef(courses[course].getLength()*offset);
  useFrame(({clock,camera},dt)=>{
    const s=useEdenStore.getState();
    const active=s.simSpeed>0&&s.gamePhase==="playing";
    if(active)travel.current+=Math.min(dt,.1)*speed;
    navigate(boat,course,travel.current,active?speed:0,clock.elapsedTime,s.snapshot?.cityState.activeWeather??"clear");
    applyHull(model,boat);
    model.visible=camera.position.distanceToSquared(model.position)<429**2;
  },-1.8);
  return <>
    <primitive object={model}/>
    <BoatWake boat={boat} width={length*.234} bow={length*.48}/>
  </>;
});

export const BlueWater=memo(function BlueWater(){
  const art=useArt();
  const small=useThree(s=>s.size.width<=820);
  const cam=useThree(s=>s.camera);
  const light=useAtmosphere();
  const ocean=useMemo(()=>marineLife(art.u.marine.value,art.u.tide.value,small,art.u.wildlife.value),[art,small]);
  const shoal=useMemo(()=>{
    const site=drawing(art,reef,"星湾珊瑚礁");
    site.traverse(o=>o.layers.enable(9));
    return site;
  },[art]);
  useDrawing(shoal);
  const visitor=useMemo(()=>turtle(art),[art]);
  useDrawing(visitor.body);
  useEffect(()=>{
    const layers=cam.layers.mask;
    return ()=>{cam.layers.mask=layers;ocean.dispose()};
  },[ocean,cam]);
  useFrame(({clock,camera,gl})=>{
    const t=clock.elapsedTime;
    const {amp,freq}=waveParameters(light.storm?"typhoon":"clear");
    const {x,y,z}=camera.position;
    const deep=y<-.75;
    camera.layers.set(deep?9:0);
    shoal.visible=(x+11.92)**2+(y+3)**2+(z-63.17)**2<(deep?43:21)**2;
    visitor.body.visible=shoal.visible;
    if(shoal.visible)visitor.swim(t);
    ocean.advance(t,gl,camera,light,amp,freq);
    art.u.washA.value.copy(ocean.pod[0].wash);
    art.u.washB.value.copy(ocean.pod[1].wash);
  },-.08);
  return <>
    <primitive object={ocean.group}/>
    <primitive object={shoal}/><primitive object={visitor.body}/>
    <Ship course="freight" speed={3.84} offset={.051} length={27.5} swatch={S.Freighter}/>
    <Ship course="freight" speed={3.84} offset={.548} length={21.7} swatch={S.Freighter}/>
    <Ship course="east" speed={4.3} offset={.246} length={13.86} swatch={S.Ferry}/>
    <Ship course="ocean" speed={2.829} offset={.271} length={11.97} swatch={S.Ferry}/>
  </>;
});
