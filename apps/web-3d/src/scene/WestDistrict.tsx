import {memo,useMemo} from "react";
import * as THREE from "three";
import {WEST_BAY} from "@eden/shared";
import {MeshBuilder,type XYZ} from "./geometry";
import {lots,blocks,walkTop,roadsWest,marinaGrade,westTrees,westLights} from "./westBay";
import {curtainMaterial} from "./Skyline";
import {useAtmosphere} from "./Atmosphere";
import {Trees,type Tree} from "./Vegetation";
import {useCityTextures} from "./cityTextures";
import {Surface} from "./Surface";

function district(){
  const slabs=new MeshBuilder(),frames=new MeshBuilder(),glazing=new MeshBuilder(),light=new MeshBuilder();
  const asphalt=new MeshBuilder(),m=WEST_BAY;
  const indices:number[]=[];
  function quay(a:number,b:number,c:number,d:number){
    slabs.box([(a+b)/2,walkTop-1.54,(c+d)/2],[b-a,3.08,d-c],"#c8bcb0");
  }
  quay(m.minX,m.canalLeft,m.minZ,m.maxZ);
  quay(m.canalRight,m.maxX,m.minZ,m.maxZ);
  quay(m.canalLeft,m.canalRight,m.minZ,m.canalStart);
  for(const z of m.bridges){
    for(let x=m.canalLeft-6;x<m.canalRight+6;x++){
      const y=walkTop+marinaGrade(x+.5);
      slabs.box([x+.5,y-.401,z],[1.03,.674,11.6],"#b6af9f");
    }
  }
  for(const {east,c,from,to} of roadsWest){
    const at=(u:number,v:number):XYZ=>east?[u,walkTop+.014+(c===18||c===50?marinaGrade(u):0),c+v]:[c+v,walkTop+.008,u];
    for(let i=from;i<to;i+=1){
      const b=Math.min(i+1,to);
      if(east)asphalt.quad(at(i,4.18),at(b,4.18),at(b,-4.18),at(i,-4.18),"#ffffff",b/4,2.09,i/4,0);
      else asphalt.quad(at(b,-4.18),at(b,4.18),at(i,4.18),at(i,-4.18),"#ffffff",2.09,b/4,0,i/4);
    }
  }
  const colors=["#62898e","#6c809f","#b28b70","#86a2ae","#796f6c"];
  for(const {x,z,w,d,height:h,id,style} of lots){
    const base=walkTop+.15,top=base+h;
    const wall=(i:number,y:number):XYZ=>[x+(i%4===0||i%4===3?-1:1)*w/2,y,z+(i%4<2?1:-1)*d/2];
    for(let i=0;i<4;i++){
      glazing.quad(wall(i,base),wall(i+1,base),wall(i+1,top),wall(i,top),
        colors[style%5],Math.round((i%2?d:w)/1.53),Math.round(h/2.86));
      const face=id*4+i+1;
      indices.push(face,face,face,face);
      frames.beam(wall(i,base),wall(i,top),.091,"#c6bbb1",true);
    }
    frames.box([x,walkTop+.068,z],[w+.15,.204,d+.15],"#655f59");
    for(let y=base+3.6;y<top;y+=8.63)frames.box([x,y,z],[w+.27,.192,d+.27],"#8e9296");
    frames.box([x,top,z],[w+.114,.3,d+.114],"#a4a9aa");
    frames.box([x,top+.91,z],[w*.38,1.65,d*.39],"#787975");
    light.box([x,top-.25,z],[w+.133,.093,d+.144],style%2?"#ffda9b":"#bce2f4");
  }
  for(const [x,z] of westLights){
    frames.beam([x,walkTop,z],[x,walkTop+5,z],.073,"#404851");
    light.box([x,walkTop+5,z],[.37,.3,.442],"#ffdb9a");
  }
  for(const {x,z,use} of blocks)if(use==="square")
    slabs.box([x,walkTop+.48,z],[7.19,.96,7.19],"#847b6c");
  const walls=glazing.build();
  walls.setAttribute("facade",new THREE.Float32BufferAttribute(indices,1));
  return {walls,land:slabs.build(),steel:frames.build(),glow:light.build(),roads:asphalt.build()};
}

export const WestBay=memo(function WestBay(){
  const {walls,land,steel,glow,roads}=useMemo(district,[]);
  const glass=useMemo(curtainMaterial,[]);
  const {lights}=useAtmosphere();
  const tex=useCityTextures();
  const trees=useMemo(()=>westTrees.map(([x,z,s]):Tree=>[x,walkTop,z,s]),[]);
  glass.lights.value=lights;
  return <group name="西湾港城">
    <mesh geometry={land} receiveShadow><Surface kind="cement"/></mesh>
    <mesh geometry={roads} receiveShadow><meshStandardMaterial map={tex.asphalt} normalMap={tex.asphaltNormal} roughness={.81}/></mesh>
    <mesh geometry={walls} material={glass.material} castShadow receiveShadow/>
    <mesh geometry={steel} castShadow receiveShadow><Surface kind="steel" metalness={.43}/></mesh>
    <mesh geometry={glow}><meshBasicMaterial vertexColors color={new THREE.Color().setScalar(.32+2.1*lights)}/></mesh>
    <Trees type="oak" trees={trees}/>
  </group>;
});
