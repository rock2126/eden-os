import { memo, useMemo } from "react";
import * as THREE from "three";
import type { BuiltStructureRecord } from "@eden/shared";
import { MeshBuilder, type XYZ } from "./geometry";
import { useCityTextures } from "./cityTextures";
import { useAtmosphere } from "./Atmosphere";

type Kind = BuiltStructureRecord["style"] | "barn";

// Local +Z faces the street. All styles share the footprint of a building permit.
function build(kind: Kind, accent: string) {
  const walls = new MeshBuilder(), wood = new MeshBuilder(), metal = new MeshBuilder();
  const panes = new MeshBuilder(), lamps = new MeshBuilder();
  const barn = kind === "barn", greenhouse = kind === "glass_greenhouse";
  const cafe = kind === "artisan_cafe", villa = kind === "beach_villa";
  const studio = kind === "cyber_studio";
  const levels = villa || studio ? 2 : 1;
  const height = barn ? 3.88 : greenhouse ? 2.67 : 2.87;
  const w = 2.56, d = 2.22;
  const trim = barn ? "#e8d8b7" : greenhouse ? "#395855" : villa ? "#f0e7d2" : "#453e39";
  const roofColor = barn ? "#44504e" : cafe ? "#893b27" : "#526268";
  const panel = studio ? "#717674" : barn ? "#c14636" : cafe ? "#e3bf8d" : "#ede7d9";
  const siding = barn || kind === "cozy_cabin";
  const windowPane = (x:number,y:number,z:number,width:number,h:number,side=false)=>{
    const put=(u:number,v:number,t:number,a:number,b:number,c:number,col:string,mesh=metal)=>{
      mesh.box(side?[x+t,y+v,z+u]:[x+u,y+v,z+t],side?[c,b,a]:[a,b,c],col);
    };
    const dir = Math.sign(side?x:z);
    put(0,0,.016*dir,width,h,.052,"#223539");
    put(0,0,.05*dir,width-.07,h-.08,.016,"#c9dfe5",panes);
    for(const s of [-1,1]){
      put(s*width/2,0,.078*dir,.066,h+.12,.071,trim);
      put(0,s*h/2,.087*dir,width+.16,.075,s===-1?.21:.078,trim);
    }
    put(0,0,.09*dir,.042,h,.041,trim);
    put(0,h*.21,.09*dir,width,.037,.045,trim);
  };
  walls.box([0,.093,0],[5.33,.23,4.66],"#bfb9ac");
  for(let floor=0;floor<levels;floor++){
    const base=.20+floor*height;
    if(greenhouse){
      for(const s of [-1,1]){
        walls.box([s*w,.46,0],[.13,.6,d*2],panel);
        for(let i=0;i<7;i++){
          const z=(i/6-.5)*d*2;
          metal.box([s*w,height/2+base,z],[.086,height,.08],trim);
        }
        panes.box([s*w,1.79,0],[.02,2.09,d*2],"#d9f5ea");
        panes.box([0,base+height/2,s*d],[w*2,height,.019],"#c9ebdc");
        for(let i=-3;i<=3;i++)metal.box([w*i/3,base+height/2,s*d],[.073,height,.085],trim);
        for(const y of [.24,.77,2.31,height+base]){
          metal.box([s*w,y,0],[.1,.075,d*2],trim);
          metal.box([0,y,s*d],[w*2,.075,.11],trim);
        }
        // Recessed benches with potted plants visible through the glass.
        wood.box([s*1.68,.59,0],[1.12,.78,3.95],"#c0ab8b");
        for(let i=0;i<10;i++){
          const z=(i-4.5)*.39, x=s*(1.61+.2*Math.sin(i*1.38)),h=1.19+.31*Math.cos(i*5.44);
          metal.beam([x,.94,z],[x,1.2,z],.15,"#b1633e");
          for(let j=0;j<5;j++){
            const a=j*2.4;
            const p:XYZ=[x+.14*Math.cos(a),1.46+h*.16,z+.12*Math.sin(a)];
            wood.beam([x,1.13,z],p,.012,"#908157");
            metal.ellipsoid(p,[.091,.22,.076],["#839842","#456a35","#567034"][j%3],[.69,a,.17]);
          }
        }
      }
    }else{
      (siding?wood:walls).box([0,base+height/2,0],[2*w,height,d*2],panel);
      for(const s of [-1,1]){
        if(siding){
          for(let i=-13;i<=13;i++){
            const x=i*.192;
            metal.box([x,base+height/2,s*(d+.018)],[.029,height,.039],barn?"#942e25":"#5b4333");
            if(Math.abs(i)<12)metal.box([s*(w+.016),base+height/2,x],[.037,height,.029],barn?"#942e25":"#5b4333");
          }
        }
        for(const t of [-1,1])metal.box([w*s,height/2+base,t*d],[.13,height,.13],trim);
        for(const z of [-1.16,1.16])windowPane(w*s,base+(barn?2.25:1.51),z,1.23,barn?1.04:1.59,true);
        windowPane(s*1.31,base+1.56,-d,1.71,1.4);
        if(!barn)windowPane(s*(floor===0?1.56:1.28),base+1.42,d,floor===0?1.34:1.96,studio?2.22:1.63);
      }
    }
    metal.box([0,base+height,0],[w*2+.21,.13,d*2+.22],trim);
  }
  const top=.20+levels*height;
  if(barn){
    for(const s of [-1,1]){
      wood.box([s*.735,1.58,2.305],[1.45,2.83,.125],"#982920");
      for(const u of [0,1.45])metal.box([u*s,1.58,2.396],[.105,2.83,.072],trim);
      for(const y of [.23,2.93])metal.box([s*.735,y,2.396],[1.51,.115,.082],trim);
      for(const i of [-1,1])metal.beam([s*.735+i*.68,.25,2.395],[s*.735-i*.68,2.91,2.395],.046,trim,true);
      metal.box([s*.16,1.48,2.452],[.061,.29,.073],"#412e22");
    }
    metal.box([0,3.17,2.34],[4.7,.095,.09],"#343c38");
    windowPane(0,4.55,d,.97,.87);
  }else{
    wood.box([0,1.31,2.272],[1.15,2.27,.09],greenhouse?"#839b84":accent);
    windowPane(0,1.59,2.324,.87,1.36);
    metal.box([.46,1.19,2.465],[.035,.33,.056],"#d7b389");
    for(const s of [-1,1]){
      metal.box([s*.68,2.23,2.34],[.14,.31,.126],trim);
      lamps.box([s*.68,2.23,2.411],[.09,.23,.025],"#ffdfa0");
    }
  }
  if(!studio&&!villa){
    const rise=barn?1.87:greenhouse?1.19:1.58;
    const roofHalf=w+.27, slope=Math.atan(rise/roofHalf);
    const length=Math.hypot(roofHalf,rise);
    for(const s of [-1,1]){
      const face=greenhouse?panes:siding?wood:walls;
      face.quad([-w,top,s*d],[w,top,s*d],[.006,top+rise,s*d],[-.006,top+rise,s*d],greenhouse?"#ceeae3":panel);
      (greenhouse?panes:metal).box([s*roofHalf*.5,top+rise*.5,0],[length,greenhouse?.022:.135,5.16],greenhouse?"#cbe4de":roofColor,[0,0,-s*slope]);
      const n=greenhouse?8:24;
      for(let i=0;i<=n;i++){
        const z=(i/n-.5)*5.14;
        const y=top+(greenhouse?.025:.069);
        metal.beam([0,y+rise,z],[s*roofHalf,y,z],greenhouse?.036:.018,greenhouse?trim:roofColor,true);
      }
      for(const z of [-2.56,2.56])metal.beam([0,top+rise,z],[s*roofHalf,top,z],.067,trim,true);
      metal.box([s*roofHalf,top,0],[.127,.143,5.21],trim);
    }
    metal.box([0,top+rise+.077,0],[.18,.14,5.27],trim);
  }else{
    walls.box([0,top+.11,0],[5.8,.23,5.03],panel);
    metal.box([0,top+.31,0],[4.6,.19,3.8],trim);
    for(const z of [-.91,.91]){
      metal.box([0,top+.59,z],[4.16,.11,1.59],"#23384b",[.12,0,0]);
      for(let i=-2;i<=2;i++)metal.box([i*.96,top+.653,z],[.03,.02,1.59],"#a6adad",[.12,0,0]);
    }
    if(villa){
      walls.box([0,3.1,2.63],[5.35,.16,.86],"#ded7c7");
      for(let i=-8;i<=8;i++)metal.box([i*.32,3.64,3.02],[.039,.95,.039],trim);
      metal.box([0,4.13,3.02],[5.32,.07,.083],trim);
    }else{
      for(const i of [-1,1])for(let j=0;j<4;j++)metal.box([i*(2.42-j*.11),3.1,2.37],[.062,5.96,.21],accent);
    }
  }
  if(cafe){
    for(let i=-7;i<=7;i++){
      const c=i%2?"#e7dfc8":accent;
      metal.box([i*.351,2.71,2.68],[.351,.072,1.25],c,[.28,0,0]);
      metal.box([i*.351,2.46,3.274],[.351,.20,.04],c);
    }
  }
  lamps.box([0,top-.28,d+.068],[.92,.084,.12],"#ffd69e");
  return {wood:wood.build(),metal:metal.build(),walls:walls.build(),glass:panes.build(),lights:lamps.build()};
}

export const LowRise=memo(function LowRise({kind,accent}:{kind:Kind;accent:string}){
  const tex=useCityTextures();
  const {lights}=useAtmosphere();
  const g=useMemo(()=>build(kind,accent),[kind,accent]);
  return <>
    <mesh geometry={g.wood} castShadow receiveShadow><meshStandardMaterial map={tex.woodFloor} normalMap={tex.woodNormal} vertexColors side={THREE.DoubleSide} roughness={.81}/></mesh>
    <mesh geometry={g.walls} castShadow receiveShadow><meshStandardMaterial map={tex.concreteWall} normalMap={tex.concreteNormal} vertexColors side={THREE.DoubleSide} roughness={.85}/></mesh>
    <mesh geometry={g.metal} castShadow receiveShadow><meshStandardMaterial vertexColors metalness={.21} roughness={.52}/></mesh>
    <mesh geometry={g.glass}><meshStandardMaterial vertexColors side={THREE.DoubleSide} roughness={.145} metalness={.41} transparent depthWrite={false} opacity={kind==="glass_greenhouse"?.31:.64} envMapIntensity={1.56}/></mesh>
    <mesh geometry={g.lights}><meshBasicMaterial vertexColors color={new THREE.Color().setScalar(1+lights*3.6)}/></mesh>
  </>;
});
