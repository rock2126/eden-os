import {Surface} from "./Surface";
import { memo,useEffect,useMemo } from "react";
import * as THREE from "three";
import { useAtmosphere } from "./Atmosphere";
import { MeshBuilder,randomStream,type XYZ } from "./geometry";
import { SKYLINE_BUILDINGS } from "./worldPhysics";

// Backlit shop signs share an atlas. Display cases, shelves, lights, divider
// walls and merchandise all sit behind the curtain wall at actual depths.
const tenants=[
  "FORM   /   OBJECTS","BAY  HOUSE","PAPER   &   INK","ARCADE","KŌHĪ   COFFEE","十九号书局",
  "STUDIO   07","BOARDWALK","WEST   DOCK","海风食堂","TIDE   HOTEL","HORIZON","海岸百货",
  "SABLE","EDEN   CENTRAL","ON AIR","WAVE   FM","SOUTH   BANK",
];
const tones=["#956048","#2b4e51","#b4976d","#454653","#a66a49","#285a5e","#396277"];

function signage() {
  const c=document.createElement("canvas");
  c.width=1536;c.height=768;
  const g=c.getContext("2d")!;
  tenants.forEach((name,i)=>{
    const x=i%3*512,y=Math.floor(i/3)*128;
    g.fillStyle=["#1a252b","#56352d","#1b383a","#302c29"][i%4];
    g.fillRect(x,y,512,128);
    g.fillStyle=i%3===0?"#ffc78c":"#fff3d9";
    g.font=(i%3===1?"600 44px Georgia,serif":"600 44px Arial,sans-serif");
    g.textAlign="center";
    g.textBaseline="middle";
    g.fillText(name,x+256,y+66,453);
    g.fillRect(x+16,y+52,2,24);
    g.fillRect(x+494,y+52,2,24);
  });
  const tex=new THREE.CanvasTexture(c);
  tex.anisotropy=8;tex.colorSpace=THREE.SRGBColorSpace;
  return tex;
}

function shopfronts() {
  const structure=new MeshBuilder(),glass=new MeshBuilder(),warm=new MeshBuilder(),signs=new MeshBuilder();
  const rand=randomStream(721);
  const graphite="#374045",brass="#be9d68";
  SKYLINE_BUILDINGS.forEach(({x,z,w,d,openLobby},k)=>{
    if(openLobby)return;
    for(let side=0;side<4;side++){
      const theta=side*Math.PI/2,dx=Math.sin(theta),dz=Math.cos(theta);
      const len=side%2===0?w:d,depth=side%2===0?d:w;
      const at=(u:number,y:number,s:number):XYZ=>[x+u*dz+(depth/2+s)*dx,y,z-u*dx+(depth/2+s)*dz];
      const panel=(u:number,y:number,s:number,a:number,b:number,c:number,color:string,builder=structure)=>
        builder.box(at(u,y,s),[a,b,c],color,[0,theta,0]);
      const shop=k%3===2?"#848a83":"#d3c2a5";
      panel(0,1.74,-1.24,len-.25,2.75,.1,shop,warm);
      panel(0,2.95,-.33,len+.94,.23,1.82,"#bcaaa0");
      panel(0,2.838,-.18,len-.22,.052,.12,"#ffdfac",warm);
      panel(0,.52,-.38,len+.8,.21,1.69,"#7d7466");
      for(const s of [-1,1]) {
        const u=(len*.27)*s;
        panel(u,1.06,-.24,len*.31,.81,.96,tones[k%tones.length]);
        panel(u,1.485,-.21,len*.34,.07,1.08,"#b79474");
        for(let i=0;i<3;i++){
          panel(u,1.27+i*.56,-.86,len*.34,.045,.44,"#49362f");
          panel(u,1.22+i*.56,-.67,len*.314,.021,.032,"#ffbf76",warm);
          for(let j=-2;j<=2;j++){
            const h=.158+.32*rand();
            const color=tones[Math.floor(rand()*tones.length)];
            const distance=j*len*.055;
            if(k%3===1){
              structure.ellipsoid(at(u+distance,1.32+h/2+i*.56,-.74),[.098,h*.55,.098],color);
            }else panel(u+distance,1.297+h/2+i*.56,-.74,.09+rand()*.22,h,.225,color);
          }
        }
        panel(u,2.76,-.16,.22,.1,.22,"#fff4c7",warm);
        panel(s*.79,1.59,.43,.07,2.4,.09,brass);
        panel(s*.1,1.5,.54,.032,.75,.045,brass);
        const point=at(s*len*.47,1.72,-.39);
        structure.box(point,[.15,2.72,1.73],"#504b45",[0,theta,0]);
      }
      panel(0,1.45,-1.08,1.5,2.1,.11,"#1c2528");
      panel(0,1.68,.416,len+.92,2.68,.017,"#92a7be",glass);
      panel(0,2.49,.51,len+.92,.094,.09,graphite);
      panel(0,2.855,.62,3.39,.735,.16,graphite);
      const tx=k%3/3,ty=1-(Math.floor(k/3)+1)/6;
      signs.quad(at(-1.67,2.51,.704),at(1.67,2.51,.704),at(1.67,3.205,.704),at(-1.67,3.205,.704),
        "#ffffff",tx+1/3-.002,ty+1/6-.003,tx+.002,ty+.003);
    }
  });
  return {structure:structure.build(),warm:warm.build(),glass:glass.build(),signs:signs.build()};
}

export const Storefronts=memo(function Storefronts(){
  const model=useMemo(shopfronts,[]);
  const atlas=useMemo(signage,[]);
  useEffect(()=>()=>atlas.dispose(),[atlas]);
  const {lights}=useAtmosphere();
  return <group>
    <mesh geometry={model.structure} receiveShadow>
      <Surface kind="walnut" roughness={.53} emissive="#9d6643" emissiveIntensity={.085+.13*lights}/>
    </mesh>
    <mesh geometry={model.warm}>
      <meshBasicMaterial vertexColors color={new THREE.Color().setScalar(.37+.83*lights)}/>
    </mesh>
    <mesh geometry={model.glass}>
      <meshStandardMaterial transparent opacity={.31} color="#4e7483" metalness={.78} roughness={.095}
        envMapIntensity={1.36} depthWrite={false}/>
    </mesh>
    <mesh geometry={model.signs}><meshBasicMaterial map={atlas} color={new THREE.Color().setScalar(.82+1.72*lights)}/></mesh>
  </group>;
});
