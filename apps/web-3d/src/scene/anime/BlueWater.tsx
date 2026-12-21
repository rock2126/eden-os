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

export function vessel(g:Forms,s:S,L:number){
  const size=L*.5;
  const beam=L*(s===S.Freighter?.106:.145);
  const blue=0x17425b,ivory=0xfff5de;
  const deck=s===S.Freighter?L*.137:L*.112;
  // The painted waterline follows the tapered hull, including the bow.
  // Detached full-length image planes leave two fins behind the transom.
  const cut=[[-1,.65],[-.84,1],[.46,1],[.817,.683],[1,0]];
  const corner=(sign:number,k:number,top:boolean):Point=>[
    sign*cut[k][1]*beam*(top?1:.797),top?deck:-.627,cut[k][0]*size
  ];
  const freight=s===S.Freighter;
  const waterline=freight?0xa22f2c:0xf5ad33;
  for(let i=1;i<cut.length;i++){
    for(const a of [-1,1]){
      const u=(j:number)=>.5-.47*cut[j][0];
      g.quad(corner(a,i-1,false),corner(a,i,false),corner(a,i,true),corner(a,i-1,true),
        s,0xffffff,u(i)-u(i-1),freight?.18:.125,u(i-1),freight?.121:.102);
      g.tube(corner(a,i-1,true),corner(a,i,true),.042,ivory,.042,4,S.Paint,false);
    }
    g.quad(corner(-1,i-1,true),corner(1,i-1,true),corner(1,i,true),corner(-1,i,true),S.Deck);
    g.quad(corner(1,i-1,false),corner(-1,i-1,false),corner(-1,i,false),corner(1,i,false),S.Paint,blue);
  }
  g.quad(corner(-1,0,false),corner(1,0,false),corner(1,0,true),corner(-1,0,true),S.Paint,waterline);
  g.block(0,deck-.144,-size,beam*1.31,.144,.094,blue);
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
      const y=deck+.091*L*j,w=beam*(1.679-.241*j),d=L*(.705-.067*j);
      g.block(0,y,-.08*L,w,.089*L,d,ivory);
      g.block(0,y+L*.082,-.08*L,w+.22,L*.011,d+.46,0xfbbb46,S.Paint,0,1,S.Paint,true);
      for(const side of [-1,1]){
        for(let k=-1;k<=1;k++)
          g.block(k*w*.29,y+L*.027,-.08*L+side*d*.5,w*.247,L*.042,.045,blue);
        for(let k=0;k<9;k++)
          g.block(side*w*.5,y+L*.025,-.08*L+(k-4)*d*.104,.045,L*.046,d*.084,blue);
      }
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
