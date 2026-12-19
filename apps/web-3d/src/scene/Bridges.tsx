import {beforeCut} from "./ShotPreparation";
import { memo, useMemo } from "react";
import * as THREE from "three";
import { useAtmosphere } from "./Atmosphere";
import { westDeckHeight } from "./terrain";
import { useCityTextures } from "./cityTextures";
import { ground, MeshBuilder, type XYZ } from "./geometry";

function gradeDeck(geometry:THREE.BufferGeometry){
  const position=geometry.attributes.position;
  for(let i=0;i<position.count;i++){
    position.setY(i,position.getY(i)+westDeckHeight(position.getX(i)-145)-2.95);
  }
  geometry.computeVertexNormals();
  return geometry;
}

function buildCrossing() {
  const supports = new MeshBuilder(), steel = new MeshBuilder(), lights = new MeshBuilder();
  const white = "#d8d6cb", iron = "#53606a";
  for (const px of [-42,42]) {
    supports.box([px,-.42,0],[6.6,2.38,15],"#7a8281");
    for(const side of [-1,1]) {
      const base:XYZ = [px,.7,side*5.4], shoulder:XYZ = [px,13,side*4.6], top:XYZ = [px,42,side*1.24];
      supports.beam(base,shoulder,1.15,white,true);
      supports.beam(shoulder,top,.95,white,true);
      steel.beam([px-1,13,side*4.6],[px-1,42,side*1.24],.11,iron,true);
      lights.box([px,43.18,side*1.24],[.38,.34,.38],"#ff4329");
      for(const dir of [-1,1]) {
        for (let i=0;i<10;i++) {
          const y = 23+i*2.02;
          const start:XYZ = [px+dir*.78,y,side*(4.6-(y-13)*3.36/29)];
          const x = px+dir*(7+i*3.64);
          const end:XYZ = [x,westDeckHeight(x-145)+.09,side*4.36];
          steel.beam(start,end,.083,"#c9ced0");
          steel.box(end,[.38,.54,.38],iron);
          lights.box([end[0],end[1]+.41,end[2]],[.19,.14,.22],"#ffcb7b");
        }
      }
    }
    supports.box([px,42,0],[2.07,1.44,4.46],white);
    supports.box([px,14,0],[1.8,1.1,9.24],white);
    supports.box([px,1.83,0],[3.2,1.23,12],white);
  }
  for(const side of [-1,1]) {
    for(let x=-90;x<90;x+=2.5){
      const a=westDeckHeight(x-145), b=westDeckHeight(x+2.5-145);
      const center=(a+b)/2;
      const tilt:XYZ = [0,0,Math.atan2(b-a,2.5)];
      const len=Math.hypot(2.5,b-a)+.003;
      supports.box([x+1.25,center-.56,side*3.3],[len,.95,.6],iron,tilt);
      steel.box([x+1.25,center+.2,side*4.56],[len,.48,.23],"#9ea3a6",tilt);
      steel.box([x+1.25,center+.96,side*4.56],[len,.09,.09],iron,tilt);
      steel.box([x,a+.63,side*4.56],[.09,.66,.08],iron);
      lights.box([x+1.25,center+.39,side*4.7],[len,.048,.057],"#ffbb65",tilt);
      steel.box([x+1.25,center+.022,side*.1],[len,.014,.074],"#e5ae50",tilt);
    }
    for (let x=-88;x<90;x+=16) {
      const z=side*4.28,y=westDeckHeight(x-145);
      steel.beam([x,y,z],[x,y+4.55,z],.057,iron,true);
      steel.beam([x,y+4.55,z],[x,y+4.85,z-side*1.15],.065,iron,true);
      lights.box([x,y+4.8,z-side*1.04],[.23,.087,.58],"#ffe0af");
    }
    for(let x=-89;x<90;x+=4){
      const a=westDeckHeight(x-146), b=westDeckHeight(x-144);
      steel.box([x,(a+b)*.5+.021,side*2.4],[2,.014,.085],white,[0,0,Math.atan2(b-a,2)]);
    }
  }
  return { supports:supports.build(), steel:steel.build(), lights:lights.build() };
}

export const GrandSuspensionBridge = memo(function GrandSuspensionBridge() {
  const tex = useCityTextures();
  const { lights } = useAtmosphere();
  const structure = useMemo(buildCrossing,[]);
  const deck = useMemo(()=>gradeDeck(ground(180,9.5,5,72)),[]);
  const slab = useMemo(()=>gradeDeck(new THREE.BoxGeometry(180,.6,9.5,72)),[]);
  return (
    <group position={[-145,0,18]} userData={beforeCut}>
      <mesh position={[0,2.64,0]} geometry={slab} receiveShadow>
        <meshStandardMaterial color="#50555c" />
      </mesh>
      <mesh geometry={deck} position={[0,2.95,0]} receiveShadow>
        <meshStandardMaterial map={tex.asphalt} normalMap={tex.asphaltNormal} roughness={.67} />
      </mesh>
      <mesh geometry={structure.supports} receiveShadow castShadow>
        <meshStandardMaterial vertexColors roughness={.71} />
      </mesh>
      <mesh geometry={structure.steel}>
        <meshStandardMaterial vertexColors roughness={.51} metalness={.43} />
      </mesh>
      <mesh geometry={structure.lights}>
        <meshBasicMaterial vertexColors color={new THREE.Color().setScalar(.9+3*lights)} />
      </mesh>
    </group>
  );
});

function viaduct(length:number,width:number) {
  const rails = new MeshBuilder(), lights = new MeshBuilder();
  for(let i=-length/2+2;i<length/2;i+=8) {
    rails.box([0,-1.35,i],[width*.38,2.7,.72],"#7b7c7b");
    rails.box([0,-.42,i],[width*.97,.42,1.05],"#697178");
    rails.box([0,.008,i],[.085,.014,3.25],"#ededda");
    for (const side of [-1,1]) {
      const x=(width/2-.08)*side;
      rails.box([x,.48,i],[.1,.93,.1],"#a5a39b");
      rails.box([x,.48,i+3.5],[.095,.93,.095],"#a5a39b");
      lights.box([x,1,i],[.14,.14,.14],"#ffca86");
    }
  }
  for (const s of [-1,1]) {
    rails.box([s*(width/2-.08),.93,0],[.086,.1,length],"#8c8e90");
    rails.box([s*(width/2-.08),.51,0],[.063,.063,length],"#8c8e90");
    rails.box([s*(width/2-.08),.12,0],[.2,.25,length],"#918f8a");
    rails.box([s*(width/2-.4),.008,0],[.08,.014,length],"#dedacb");
  }
  return {rails:rails.build(), lights:lights.build(), road:ground(width,length,4.6)};
}

export function IslandCauseway() {
  const tex=useCityTextures();
  const {lights} = useAtmosphere();
  const span = useMemo(()=>viaduct(100,5.6),[]);
  return (
    <group position={[6,.88,113]}>
      <mesh geometry={span.road} receiveShadow>
        <meshStandardMaterial map={tex.asphalt} normalMap={tex.asphaltNormal} roughness={.68}/>
      </mesh>
      <mesh position={[0,-.25,0]}>
        <boxGeometry args={[5.6,.48,100]}/>
        <meshStandardMaterial color="#787779" roughness={.87}/>
      </mesh>
      <mesh geometry={span.rails} receiveShadow castShadow>
        <meshStandardMaterial vertexColors roughness={.64} />
      </mesh>
      <mesh geometry={span.lights}>
        <meshBasicMaterial vertexColors color={new THREE.Color().setScalar(.6+lights*2.8)}/>
      </mesh>
    </group>
  );
}
