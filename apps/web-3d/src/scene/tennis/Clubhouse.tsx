import {beforeCut} from "../ShotPreparation";
import {memo,useEffect,useMemo} from "react";
import * as THREE from "three";
import {MeshBuilder,randomStream,TAU,type XYZ} from "../geometry";
import {Surface} from "../Surface";
import {useAtmosphere} from "../Atmosphere";
import {Trees,type Tree} from "../Vegetation";
import {court,netHeight} from "./rally";
import {acrylic,canvasScreen,meshCloth} from "./surfaces";

const {cos,sin,PI}=Math;
const white="#f9f7e7",green="#16403c",iron="#254040",steel="#99a5a4";
const {baseline,side,post}=court;

function stands(){
  const frame=new MeshBuilder(),details=new MeshBuilder(),wood=new MeshBuilder();
  const nets=new MeshBuilder(),fences=new MeshBuilder(),baffles=new MeshBuilder();
  const curtains=new MeshBuilder(),lights=new MeshBuilder(),shadows=new MeshBuilder();

  // A tensioned band over the net, with actual post hardware on each end.
  for(let i=-32;i<32;i++){
    const x=post*i/32,end=post*(i+1)/32;
    const a=netHeight(x),b=netHeight(end);
    nets.quad([x,.009,0],[end,.009,0],[end,b-.048,0],[x,a-.048,0],white,end/.351,(a-.048)/.351,x/.351);
    details.box([(x+end)/2,(a+b)/2-.0275,0],[end-x+.002,.055,.014],white,[0,0,Math.atan2(b-a,end-x)]);
  }
  details.box([0,court.strap/2,0],[.047,court.strap+.012,.027],white);
  for(const k of [-1,1]){
    const x=post*k;
    frame.beam([x,.011,0],[x,1.122,0],.04,green);
    frame.beam([x,.003,0],[x,.087,0],.071,iron);
    details.beam([x,1.11,0],[x,1.126,0],.042,steel);
    details.beam([x,.812,.03],[x,.812,.071],.062,iron);
    details.beam([x,.812,.071],[x-.068*k,.743,.071],.008,steel);
    details.beam([x-.068*k,.743,.07],[x-.068*k,.743,.173],.011,steel);
    details.beam([x,.811,.053],[x,1.069,0],.004,white);
    details.beam([x,.034,0],[0,.029,0],.007,green);
  }

  function backstop(start:XYZ,end:XYZ,back:boolean,n:number){
    const [x,,z]=start,[xx,,zz]=end;
    const dx=xx-x,dz=zz-z;
    const length=Math.hypot(dx,dz);
    const h=back?3.674:3.245,mask=back?2.269:1.097;
    function point(i:number,y:number,inset=0):XYZ{
      return [x+i*dx/n-inset*dz/length,y,z+i*dz/n+inset*dx/length];
    }
    for(let i=0;i<=n;i++){
      frame.beam(point(i,0),point(i,h+.061),.037,green);
      frame.beam(point(i,.004),point(i,.202),.058,iron);
      details.beam(point(i,h+.038),point(i,h+.082),.039,"#5e736c");
      for(const v of [.144,mask-.112,mask-.021,h-.023]){
        details.beam(point(i,v),point(i,v+.024),.041,steel);
      }
    }
    fences.quad(point(0,.06),point(n,.06),point(n,h),point(0,h),white,length/.593,h/.593);
    const hem=.047;
    const surface=back?baffles:curtains;
    surface.quad(point(0,.188,hem),point(n,.188,hem),point(n,mask,hem),point(0,mask,hem),back?white:"#20493f");
    for(const v of [.077,h,mask+.026])frame.beam(point(0,v),point(n,v),.026,green);
    for(const v of [.197,mask-.024]){
      details.beam(point(0,v,.055),point(n,v,.055),.011,iron);
      const holes=Math.round(length/.41);
      for(let j=0;j<holes;j++){
        const p=(j+.5)*n/holes;
        details.beam(point(p,v,.054),point(p,v,.06),.012,"#838682");
      }
    }
  }

  function seat(k:number,z:number){
    const x=8.142*k;
    for(const s of [-1,1]){
      for(const a of [-1,1]){
        frame.beam([x+a*.22,.034,z+s*1.086],[x+a*.181,.448,z+s*1.086],.029,iron,true);
        frame.box([x+a*.22,.018,z+s*1.086],[.174,.036,.13],green);
      }
      frame.box([x,.421,z+s*1.086],[.576,.061,.059],green);
      frame.beam([x+k*.178,.166,z+s*1.086],[x+k*.321,.979,z+s*1.086],.029,iron,true);
    }
    for(let j=0;j<5;j++){
      wood.box([x+(j-2)*.112,.472,z],[.104,.043,2.88],j%2?"#a96e43":"#bf8754");
      for(const s of [-1,1])details.ellipsoid([x+(j-2)*.112,.494,z+s*1.086],[.008,.003,.008],steel);
    }
    for(let j=0;j<3;j++)wood.box([x+k*(.206+j*.026),.628+j*.129,z],
      [.044,.117,2.884],j===1?"#ac7247":"#bc8150",[0,0,-k*.173]);
    shadows.ellipsoid([x,.002,z],[.424,.0013,1.493],"#0c1520");
  }

  for(const k of [-1,1]){
    backstop([side*k,0,baseline*k],[-side*k,0,baseline*k],true,8);
    for(const end of [-1,1]){
      const a=end<0?1:baseline,b=end<0?baseline:1;
      backstop([k*side,0,-k*end*a],[k*side,0,-k*end*b],false,8);
      seat(k,end*3.61);
      const x=k*9.97,z=end*12.94;
      frame.beam([x,0,z],[x,8.26,z],.078,iron);
      frame.beam([x,.026,z],[x,.989,z],.111,green);
      frame.beam([x,7.84,z],[x-k*.64,7.94,z],.053,steel);
      frame.beam([x,8.25,z-.99],[x,8.25,z+.99],.035,iron);
      for(let i=-1;i<=1;i++){
        frame.box([x,8.301,z+i*.626],[.17,.432,.589],iron,[0,0,.81*k]);
        lights.box([x-k*.068,8.23,z+i*.626],[.05,.386,.532],white,[0,0,.81*k]);
      }
    }
    frame.beam([k*side,2.44,-1],[k*side,2.44,1],.031,green);
    // Cantilevered shade for the benches. Kept open at the gates.
    for(let j=0;j<=4;j++){
      const z=k*(1.552+1.719*j);
      const x=-9.62;
      frame.box([x,1.832,z],[.122,3.664,.122],steel);
      frame.beam([x,3.595,z],[-7.019,4.032,z],.061,iron,true);
      frame.beam([x,2.831,z],[-7.671,3.897,z],.038,iron,true);
      for(const v of [.122,2.849])frame.box([x,v,z],[.157,.121,.167],green);
    }
    for(let j=0;j<19;j++){
      const x=-9.721+j*.153;
      wood.box([x,3.643+(x+9.62)*.168,4.99*k],[.143,.061,7.123],j%2?"#957252":"#bb8e68",[0,0,.166]);
    }
    for(const x of [-9.79,-6.919])frame.box([x,3.598+(x+9.62)*.168,4.99*k],[.079,.213,7.226],iron);
  }
  // Equipment basket, spare balls and the players' kit by the north bench.
  for(const k of [-1,1]){
    const x=court.basketX,z=court.basketZ*k;
    frame.beam([x,.011,z-.27],[x,.927,z+.214],.013,steel);
    frame.beam([x,.011,z+.27],[x,.927,z-.214],.013,steel);
    for(const n of [-1,1])details.beam([x-.052,.056,z+n*.257],[x+.052,.056,z+n*.257],.054,iron);
    frame.box([x,.721,z],[.348,.031,.546],green);
    for(const n of [-1,1]){
      frame.box([x+n*.166,.835,z],[.016,.241,.561],green);
      frame.box([x,.835,z+n*.267],[.341,.241,.021],green);
    }
    for(let i=-1;i<=1;i++)for(let j=-3;j<=3;j++)
      details.ellipsoid([x+i*.083,.94+.014*sin(j*9),z+j*.071],[.034,.034,.034],"#c9e620");
    const bagZ=k>0?4.481:2.71;
    const bottle=3.599+k*.128;
    details.beam([-8.082,.495,bottle],[-8.082,.724,bottle],.043,k>0?"#75b5ad":"#9e6659");
    details.beam([-8.082,.694,bottle],[-8.082,.736,bottle],.044,steel);
    details.beam([-8.082,.727,bottle],[-8.082,.763,bottle],.023,iron);
    details.cushion([-8.097,.661,bagZ],[.421,.335,.692],.143,k>0?"#995c51":"#353748");
    details.cushion([-8.097,.684,bagZ],[.424,.012,.695],.006,"#caab89");
    for(let i=0;i<9;i++)details.beam([-8.11,.816+.09*sin(i*PI/9),bagZ+.148*cos(i*PI/9)],
      [-8.11,.816+.09*sin((i+1)*PI/9),bagZ+.148*cos((i+1)*PI/9)],.011,iron);
  }
  return {frame:frame.build(),details:details.build(),wood:wood.build(),nets:nets.build(),
    fences:fences.build(),baffles:baffles.build(),curtains:curtains.build(),lights:lights.build(),shadows:shadows.build()};
}

function hedges(){
  const oak:Tree[]=[],bush:Tree[]=[];
  const dice=randomStream(831);
  for(const k of [-1,1]){
    for(let j=0;j<10;j++){
      const z=(j-4.5)*3.84;
      if(Math.abs(z)<2.3)continue;
      const x=k*(11.47+dice()*.48);
      oak.push([x,-.052,z,1.133+.51*dice()]);
      for(let i=-1;i<=1;i++)bush.push([k*(10.461+dice()*.56),-.05,z+1.217*i,1.29+dice()*.46]);
    }
    for(let j=-4;j<=4;j++){
      bush.push([j*2.107,-.047,k*19.379,1.36+.51*dice()]);
      if(Math.abs(j)>=3)oak.push([j*2.107,-.051,k*19.66,1.02+dice()*.43]);
    }
  }
  return {oak,bush};
}

export const Clubhouse=memo(function Clubhouse({distant=false}:{distant?:boolean}){
  const g=useMemo(stands,[]);
  const shrubs=useMemo(hedges,[]);
  const {lights}=useAtmosphere();
  const m=useMemo(()=>({court:acrylic(),mesh:meshCloth(false),wire:meshCloth(true),screen:canvasScreen()}),[]);
  useEffect(()=>()=>Object.values(m).forEach(material=>material.dispose()),[m]);
  const ground=useMemo(()=>new THREE.PlaneGeometry(side*2,baseline*2).rotateX(-PI/2),[]);
  return <>
    <mesh geometry={ground} material={m.court} receiveShadow userData={beforeCut}/>
    <mesh geometry={g.frame} castShadow receiveShadow><Surface kind="steel" metalness={.48} roughness={.421}/></mesh>
    <mesh geometry={g.details} castShadow receiveShadow><Surface kind="enamel" metalness={.16} roughness={.49}/></mesh>
    <mesh geometry={g.wood} castShadow receiveShadow><Surface kind="oak" roughness={.636}/></mesh>
    {distant?<mesh key="simple" geometry={g.baffles} castShadow receiveShadow>
      <meshStandardMaterial color="#1c514b" side={THREE.DoubleSide}/>
    </mesh>:<>
      <mesh geometry={g.baffles} material={m.screen} castShadow receiveShadow/>
      <mesh geometry={g.curtains} castShadow receiveShadow><meshStandardMaterial vertexColors side={THREE.DoubleSide}/></mesh>
      <mesh geometry={g.fences} material={m.wire} receiveShadow renderOrder={1}/>
      <mesh geometry={g.nets} material={m.mesh} receiveShadow renderOrder={2}/>
      <mesh geometry={g.shadows}><meshBasicMaterial transparent opacity={.24} depthWrite={false} vertexColors/></mesh>
    </>}
    <mesh geometry={g.lights}><meshStandardMaterial vertexColors emissive="#fff1d4" emissiveIntensity={lights*2.81}/></mesh>
    <Trees type="oak" trees={shrubs.oak}/>
    <Trees type="bush" trees={shrubs.bush}/>
  </>;
});
