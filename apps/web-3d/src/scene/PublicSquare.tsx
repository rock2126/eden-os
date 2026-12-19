import {StreetDetail} from "./StreetDetail";
import {Surface} from "./Surface";
import { memo, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { MeshBuilder, TAU, randomStream, type XYZ } from "./geometry";
import { useAtmosphere } from "./Atmosphere";
import { useCityTextures } from "./cityTextures";
import { cityStands, marketStalls, restPods } from "./streetLayout";

function paving() {
  const slabs=new MeshBuilder(),led=new MeshBuilder(),edges=new MeshBuilder();
  const rng=randomStream(2014);
  const p=(r:number,a:number,y:number):XYZ=>[Math.sin(a)*r,y,Math.cos(a)*r];
  for(let j=0;j<6;j++){
    const n=12+j*8;
    const inner=1.19+j*.846,outer=inner+.836;
    for(let i=0;i<n;i++){
      const a=TAU*(i+.5*(j%2))/n, b=a+TAU/n-.0021;
      slabs.quad(p(outer,a,.309),p(outer,b,.309),p(inner,b,.309),p(inner,a,.309),
        new THREE.Color().setScalar((.55+.24*rng())*(j===5?.76:1)),.32,.24);
      if(j===5&&i%2===0)led.quad(p(6.192,a+.005,.315),p(6.192,b-.005,.315),
        p(6.102,b-.005,.315),p(6.102,a+.005,.315),"#ffe9b6");
    }
  }
  for(let i=0;i<96;i++){
    const a=TAU*i/96;
    for(const r of [1.57,4.98,5.33])edges.box(p(r,a,.312),[.066*r,.006,.021],"#95704b",[0,a,0]);
    if(i%3===0){
      edges.box(p(6.39,a,.127),[.21,.25,.21],"#484d4a",[0,a,0]);
      led.box(p(6.39,a,.255),[.167,.017,.167],"#ffe2a8",[0,a,0]);
    }
  }
  return {slabs:slabs.build(),led:led.build(),edges:edges.build()};
}

function sculpture(){
  // A pair of elliptical steel ribbons closing over a central bronze axis.
  const frame=new MeshBuilder(),gold=new MeshBuilder(),light=new MeshBuilder();
  for(const offset of [0,Math.PI]){
    const point=(i:number,w:number):XYZ=>{
      const t=i*TAU/120;
      const a=offset+Math.sin(t)*1.68+.16*t;
      const r=.31+Math.sin(t*.5)*1.18+w;
      return [Math.sin(a)*r,.88+4.77*Math.sin(t*.5)+.62*Math.sin(t),Math.cos(a)*r];
    };
    for(let i=0;i<120;i++){
      const a=point(i,-.18),b=point(i,.18),c=point(i+1,.18),d=point(i+1,-.18);
      frame.quad(a,b,c,d,"#d1d7d4");
      gold.beam(b,c,.041,"#dba263");
      frame.beam(a,d,.044,"#96aeaf");
      light.beam(point(i,.126),point(i+1,.126),.015,"#ffd696");
    }
  }
  gold.ellipsoid([0,3.19,0],[.61,.61,.61],"#b2793d");
  frame.beam([0,.02,0],[0,3.1,0],.072,"#888f91");
  return {frame:frame.build(),gold:gold.build(),light:light.build()};
}

export const PublicSquare=memo(function PublicSquare(){
  const tex=useCityTextures();
  const {lights}=useAtmosphere();
  const model=useMemo(paving,[]),art=useMemo(sculpture,[]);
  const rotor=useRef<THREE.Group>(null);
  useFrame(({clock})=>{if(rotor.current)rotor.current.rotation.y=clock.elapsedTime*.074});
  const glow=new THREE.Color().setScalar(.78+lights*2.23);
  return <>
    <StreetDetail x={0} z={0} mirror={38}>
    <mesh position={[0,.139,0]} receiveShadow>
      <cylinderGeometry args={[6.26,6.6,.325,96]}/>
      <Surface kind="rock" vertexColors={false} color="#424648" roughness={.61}/>
    </mesh>
    <mesh geometry={model.slabs} receiveShadow>
      <Surface kind="marble" roughness={.62} color="#d9c7a7"/>
    </mesh>
    <mesh geometry={model.edges}><Surface kind="steel" roughness={.41} metalness={.67}/></mesh>
    <mesh geometry={model.led}><meshBasicMaterial vertexColors color={glow}/></mesh>
    <mesh position={[0,.612,0]} receiveShadow castShadow>
      <cylinderGeometry args={[1.08,1.31,.67,64]}/>
      <meshStandardMaterial color="#746862" map={tex.rock} roughness={.38}/>
    </mesh>
    <mesh position={[0,.975,0]}>
      <cylinderGeometry args={[1.1,1.09,.08,64]}/>
      <meshStandardMaterial color="#c0a478" roughness={.26} metalness={.74}/>
    </mesh>
    <group ref={rotor} position={[0,.2,0]}>
      <mesh geometry={art.frame} castShadow><meshStandardMaterial vertexColors side={THREE.DoubleSide}
        metalness={.88} roughness={.137} envMapIntensity={1.65}/></mesh>
      <mesh geometry={art.gold} castShadow><meshStandardMaterial vertexColors metalness={.82} roughness={.21} envMapIntensity={2}/></mesh>
      <mesh geometry={art.light}><meshBasicMaterial vertexColors color={glow}/></mesh>
    </group>
    </StreetDetail>
    <pointLight position={[0,3.6,0]} color="#ffe0b5" intensity={15+lights*25} distance={9.8} decay={2}/>
  </>;
});

function streetShops(){
  const produce=new MeshBuilder();
  const wood=new MeshBuilder(),stone=new MeshBuilder(),metal=new MeshBuilder(),lit=new MeshBuilder(),fabric=new MeshBuilder();
  const rng=randomStream(191);
  const dark="#313d3e",oak="#c18c5a",cream="#f3e5c9";
  marketStalls.forEach(([x,z],index)=>{
    const accent=["#bd5a42","#218471","#36668a"][index];
    const fruit=["#dd9c46","#ba362c","#6b9042","#b1b944","#d87c29"];
    wood.box([x,.47,z],[2.62,.99,1.43],oak).box([x,1.04,z],[2.81,.128,1.6],cream);
    for(let j=-7;j<=7;j++)wood.box([x+j*.174,.55,z+.735],[.151,.84,.046],j%2?oak:"#daa56a");
    for(const sx of [-1,1]){
      for(const sz of [-1,1])metal.box([x+sx*1.25,1.36,z+sz*.67],[.054,2.72,.054],dark);
      for(let j=0;j<5;j++)metal.beam([x+sx*1.25,2.83,z],[x+sx*1.25,2.37,z+(j/4-.5)*2],.026,dark);
    }
    for(let i=-5;i<=5;i++){
      const color=i%2?cream:accent;
      for(const s of [-1,1]){
        fabric.box([x+.26*i,2.634,z+s*.521],[.259,.063,1.18],color,[s*.432,0,0]);
        fabric.box([x+.26*i,2.278,z+s*1.035],[.258,.218,.043],color);
      }
    }
    lit.box([x,2.49,z],[2.21,.045,.055],"#ffcf95");
    for(let bin=-1;bin<=1;bin++){
      const cx=x+bin*.846;
      wood.box([cx,1.135,z+.34],[.793,.077,.69],"#745341");
      for(const side of [-1,1]){
        wood.box([cx,1.203,z+.34+side*.33],[.798,.139,.039],oak);
        wood.box([cx+side*.38,1.203,z+.34],[.032,.159,.64],cream);
      }
      for(let j=0;j<22;j++)produce.ellipsoid([cx+(j%5-2)*.144,1.24+.076*rng(),z+.1+Math.floor(j/5)*.132],
        [.078,.075,.078],fruit[index+bin+1]);
    }
  });
  for(const [x,z] of cityStands){
    stone.box([x,.22,z],[2.63,.56,1.38],"#a49c8c");
    metal.box([x,1.32,z],[2.47,1.98,1.18],dark).box([x,2.42,z],[2.71,.25,1.58],"#788680");
    for(let j=-5;j<=5;j++){
      metal.box([x+.212*j,1.84,z+.61],[.16,.58,.043],j%3===0?"#264755":"#77888a");
      lit.box([x+.212*j,1.49,z+.632],[.133,.029,.027],j%3?"#ffe7ba":"#6de6c7");
    }
    wood.box([x,1.03,z+.69],[2.52,.094,.395],cream);
    lit.box([x,2.29,z+.724],[2.45,.054,.045],"#ffe9bd");
  }
  for(const [x,z] of restPods){
    metal.box([x,1.38,z],[1.97,2.79,1.92],dark);
    stone.box([x,2.85,z],[2.16,.157,2.06],"#a9b9bc").box([x,.09,z],[2.09,.21,1.99],"#727a7e");
    for(let j=-2;j<=2;j++)metal.box([x+j*.364,1.43,z+.966],[.319,2.43,.038],"#4d757f");
    lit.box([x,2.66,z+.993],[1.9,.061,.078],"#bdede1");
    lit.box([x+.68,1.58,z+1.017],[.116,.174,.074],"#cce6b9");
  }
  return {wood:wood.build(),stone:stone.build(),metal:metal.build(),fabric:fabric.build(),lit:lit.build(),produce:produce.build()};
}

export const DistrictLandmarks=memo(function DistrictLandmarks(){
  const {lights}=useAtmosphere();
  const model=useMemo(streetShops,[]);
  return <group>
    <StreetDetail x={marketStalls[1][0]} z={marketStalls[1][1]} range={37}>
      <mesh geometry={model.produce} castShadow receiveShadow><Surface kind="enamel" roughness={.516}/></mesh>
    </StreetDetail>
    <mesh geometry={model.wood} castShadow receiveShadow><Surface kind="walnut" roughness={.74} color="#c9a883"/></mesh>
    <mesh geometry={model.metal} castShadow receiveShadow><Surface kind="steel" metalness={.53} roughness={.26}/></mesh>
    <mesh geometry={model.stone} castShadow receiveShadow><Surface kind="cement" /></mesh>
    <mesh geometry={model.fabric} castShadow receiveShadow><Surface kind="cotton" roughness={.8}/></mesh>
    <mesh geometry={model.lit}><meshBasicMaterial vertexColors color={new THREE.Color().setScalar(.76+lights*2.4)}/></mesh>
  </group>;
});
