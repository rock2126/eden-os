import {useMemo} from "react";
import * as THREE from "three";
import type { MapSectorRecord } from "@eden/shared";
import {MeshBuilder,TAU,randomStream, type XYZ} from "./geometry";
import {useCityTextures} from "./cityTextures";
import {Gantry,container} from "./Port";
import {Trees,type Tree} from "./Vegetation";
import {useAtmosphere} from "./Atmosphere";
import {distanceToHighway} from "./worldPhysics";

export type Feature = { x:number; z:number; w:number; h:number; rot:number };

function quarry(features:Feature[],seed:number){
  const rng=randomStream(seed),vein=new MeshBuilder(),stone=new MeshBuilder();
  const trees:Tree[]=[];
  for(const {x,z,w,h} of [{x:0,z:0,w:5.17,h:13.6},...features]){
    const r=w*.45;
    for(let i=0;i<7;i++){
      const a=i*2.4;
      stone.ellipsoid([x+Math.cos(a)*r*.62,.21+rng()*.21,z+Math.sin(a)*r*.66],
        [r*.73,r*(.3+.32*rng()),r*.6],"#958f88",[.23*rng(),a,.49*rng()]);
    }
    for(let j=0;j<8;j++){
      const angle=j*2.399, d=j*.094*r, height=1.7+(1-j*.103)*h*(.21+.18*rng());
      const sx=Math.cos(angle),sz=Math.sin(angle);
      const tilt=.029+j*.052;
      const color=new THREE.Color("#676075").lerp(new THREE.Color("#bdafcc"),rng());
      const point=(i:number,t:number,width:number):XYZ=>[
        x+sx*(d+t*height*tilt)+Math.sin(i*TAU/6+angle)*width,
        height*t-.12,
        z+sz*(d+t*height*tilt)+Math.cos(i*TAU/6+angle)*width,
      ];
      const width=.12+r*(.26-j*.018);
      for(let i=0;i<6;i++){
        const edge=point(i,.81,width),end=point(i+1,.81,width);
        vein.quad(point(i,0,width*1.2),point(i+1,0,width*1.2),end,edge,color)
          .quad(edge,end,point(i+1,1,.005),point(i,1,.005),color.clone().multiplyScalar(1.42));
      }
    }
    if(x!==0)trees.push([x*.64,-.16,z*.64,.64+rng()*.52]);
  }
  return {crystal:vein.build(),granite:stone.build(),trees};
}

export function Quarry({features,seed}:{features:Feature[],seed:number}){
  const {rock}=useCityTextures();
  const {granite,crystal,trees}=useMemo(()=>quarry(features,seed),[features,seed]);
  return <>
    <mesh geometry={granite} castShadow receiveShadow>
      <meshStandardMaterial map={rock} vertexColors flatShading roughness={.91}/>
    </mesh>
    <mesh geometry={crystal} castShadow receiveShadow>
      <meshPhysicalMaterial vertexColors clearcoat={.5} metalness={.24} roughness={.26}/>
    </mesh>
    <Trees trees={trees} type="pine"/>
  </>;
}

export function ContainerYard({sector}:{sector:MapSectorRecord}){
  const {seed,centerX,centerZ}=sector;
  const stacks=useMemo(()=>{
    const mesh=new MeshBuilder(),random=randomStream(seed);
    for(const z of [-9,-3.6,3.6,9])for(const x of [-11.5,-9,-6.5,6.5,9,11.5]){
      if(random()<.29||distanceToHighway(centerX+x,centerZ+z)<3)continue;
      const height=Math.ceil(random()*2.4);
      for(let j=0;j<height;j++)container(mesh,x,j*1.86,z,Math.floor(random()*8),true);
      for(const side of [-1,1])mesh.box([x+1.12*side,.016,z],[.075,.019,5.12],"#cba253");
    }
    return mesh.build();
  },[seed,centerX,centerZ]);
  return <>
    <group scale={.78}><Gantry/></group>
    <mesh geometry={stacks} castShadow receiveShadow>
      <meshStandardMaterial vertexColors roughness={.63} metalness={.16} />
    </mesh>
  </>;
}

function buildLight(){
  const tower=new MeshBuilder();
  const iron="#384450", paint="#e8e2cf";
  tower.beam([0,-.12,0],[0,.41,0],1.68,"#817a74");
  for(let i=0;i<5;i++)tower.beam([0,.41+i*1.24,0],[0,.41+(i+1)*1.24,0],1.08-i*.07,i%2?"#9f442c":paint);
  tower.beam([0,6.58,0],[0,6.84,0],1.27,iron)
    .beam([0,8.04,0],[0,8.25,0],.99,iron)
    .beam([0,8.18,0],[0,9.75,0],.042,iron)
    .box([0,1.33,1.02],[.89,1.87,.27],iron);
  for(let i=0;i<5;i++)tower.box([0,.044+i*.086,2.42-.27*i],[1.29,.092+.172*i,.31],"#93887c");
  const post=(i:number,r:number,h:number):XYZ=>[r*Math.cos(i*TAU/12),h,r*Math.sin(i*TAU/12)];
  for(let i=0;i<12;i++){
    tower.beam(post(i,1.19,6.82),post(i,1.19,7.67),.024,iron)
      .beam(post(i,1.19,7.67),post(i+1,1.19,7.67),.03,iron)
      .beam(post(i,.72,6.84),post(i,.72,8.08),.045,iron);
  }
  return tower.build();
}

export function HarborLight(){
  const tower=useMemo(buildLight,[]);
  const {lights}=useAtmosphere();
  return <>
    <mesh geometry={tower} castShadow receiveShadow><meshStandardMaterial vertexColors roughness={.56} metalness={.23}/></mesh>
    <mesh position={[0,7.41,0]}>
      <cylinderGeometry args={[.67,.67,1.23,16]}/>
      <meshBasicMaterial color={new THREE.Color("#ffdfa1").multiplyScalar(.22+lights*3.4)}/>
    </mesh>
  </>;
}

export function GardenPool(){
  const {rock}=useCityTextures();
  const edge=useMemo(()=>{
    const stone=new MeshBuilder(),rand=randomStream(72);
    for(let i=0;i<44;i++){
      const a=i/44*TAU;
      stone.ellipsoid([Math.cos(a)*3.92,.024,Math.sin(a)*3.92],[.53,rand()*.23+.17,.55],"#bcb2a8",[0,a,0]);
    }
    return stone.build();
  },[]);
  return <group scale={[1,1,.72]}>
    <mesh geometry={edge} castShadow receiveShadow><meshStandardMaterial map={rock} vertexColors flatShading roughness={.83}/></mesh>
    <mesh position={[0,.048,0]} rotation={[-Math.PI/2,0,0]}>
      <circleGeometry args={[4,48]}/>
      <meshPhysicalMaterial color="#487473" roughness={.14} metalness={.38} clearcoat={.84}/>
    </mesh>
  </group>;
}
