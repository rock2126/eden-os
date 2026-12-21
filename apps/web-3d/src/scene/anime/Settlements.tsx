import {useMemo} from "react";
import {Html} from "@react-three/drei";
import type {MapSectorRecord} from "@eden/shared";
import {useEdenStore} from "../../store";
import {distanceToHighway,frontierHeight,getSectorBridgeGeometry} from "../worldPhysics";
import {randomStream} from "../geometry";
import {Forms,Swatch as S,TAU,type Point} from "./forms";
import {tree,facade,rail,cream,roofTop,shop} from "./architecture";
import {drawing,useDrawing} from "./drawing";
import {useArt} from "./Illustration";

function outskirts(g:Forms,p:Forms,blocks:MapSectorRecord[]){
  for(const sector of blocks){
    const {centerX:x,centerZ:z,size,seed,biome}=sector;
    const rng=randomStream(seed);
    const half=size/2,beach=biome==="coastal_archipelago";
    const meadow=biome==="eco_valley"||biome==="highland_park";
    const geology=biome==="crystal_mesa";
    const harbor=biome==="industrial_port";
    const elevation=(u:number,v:number)=>frontierHeight(u,v,sector);
    const paving=beach?S.Sand:meadow?S.Grass:geology?S.Stone:S.Tile;
    const n=12;
    g.terrain(x-half,z-half,x+half,z+half,n,n,elevation,()=>[paving,0xfff4e1],6.228);
    for(let j=0;j<4;j++){
      const a=j*TAU/4,dx=Math.cos(a),dz=Math.sin(a);
      function edge(i:number,low=false):Point{
        const s=size*(i/n-.5);
        const u=x+half*dx+s*dz,v=z+half*dz-s*dx;
        return [u,low?-1.964:elevation(u,v),v];
      }
      for(let i=0;i<n;i++)g.quad(edge(i,true),edge(i+1,true),edge(i+1),edge(i),S.Stone,0xbcd5db);
    }
    const b=getSectorBridgeGeometry(sector,blocks);
    if(b){
      const c=Math.cos(b.angleY),s=Math.sin(b.angleY);
      const at=(j:number,d:number,lift=.007):Point=>[
        b.startX+(b.endX-b.startX)*j+d*c,b.startY+b.rise*j+lift,b.startZ+(b.endZ-b.startZ)*j-d*s];
      g.quad(at(0,-2.7),at(0,2.7),at(1,2.7),at(1,-2.7),S.Asphalt,0xd2e1eb,1.2,b.length/4);
      for(const side of [-2.64,2.64]){
        g.quad(at(0,side,-.37),at(1,side,-.37),at(1,side,.124),at(0,side,.124),S.Paint,rail);
        g.tube(at(0,side,.702),at(1,side,.702),.043,cream,.043,5);
        for(let j=0;j<=b.length/3;j++){
          const a=at(3*j/b.length,side);
          g.post(...a,.064,.716,cream,.064,4);
        }
      }
    }
    const count=Math.max(3,Math.min(7,sector.buildingsCount));
    for(let i=0;i<count;i++){
      const a=i*TAU/count+rng()*.413,r=8.14+4.691*rng();
      const u=x+r*Math.cos(a),v=z+r*Math.sin(a),y=elevation(u,v);
      if(distanceToHighway(u,v)<3.54)continue;
      const w=3.68+rng()*2.327,h=5.1+rng()*19;
      if(meadow||beach){
        for(let k=0;k<4;k++){
          const xx=u+rng()*3-1.5,zz=v+rng()*3-1.5;
          tree(p,beach?S.Palm:i%2?S.Cherry:S.Shade,xx,elevation(xx,zz),zz,4.32+rng()*4.724);
        }
      }else if(geology){
        for(let k=0;k<3;k++){
          const f=.5+rng()*.78;
          const cap=h*f*.57;
          g.post(u+1.74*k,y,v,f*1.76,cap,0x8cbec8,f*.931,6,S.Stone);
          g.post(u+1.74*k,y+cap,v,f*.931,1.774,0xb3ebf4,.011,6);
        }
      }else if(harbor){
        for(let j=0;j<2;j++)for(let k=0;k<=i%3;k++)
          g.block(u+j*2.2,y+1.76*k,v,2.077,1.684,4.104,[0xdb5941,0x5995b3,0xf5c962][(j+k+i)%3]);
      }else{
        shop(g,u,y,v,w,3.235,w,i);
        facade(g,u,y+3.238,v,w,h-3.238,w,i%4,i,false);
      }
    }
    if(distanceToHighway(x,z)>4.16){
      const y=elevation(x,z);
      if(harbor){
        g.post(x,y,z,1.619,6.334,cream,1.031,10);
        g.post(x,y+6.334,z,1.348,1.142,0xffc17e,1.348,10,S.Lamp);
        g.post(x,y+7.475,z,1.625,1.269,0xec6544,.037,10);
      }else if(!geology){
        shop(g,x,y,z,6.25,3.454,5,seed%4);
        roofTop(g,x,y+3.557,z,6.25,5,1.81);
      }
    }
  }
}

export function Settlements(){
  const art=useArt();
  const sectors=useEdenStore(s=>s.snapshot?.mapSectors);
  const labels=useEdenStore(s=>s.showLabels);
  // A census tick replaces the JSON objects without moving the islands.
  const key=sectors?.map(b=>[b.id,b.centerX,b.centerZ,b.size,b.elevation,b.seed,b.biome,b.buildingsCount].join(",")).join("/");
  const land=useMemo(()=>drawing(art,(g,p)=>outskirts(g,p,sectors??[]),"开拓区"),[art,key]);
  useDrawing(land);
  return <>
    <primitive object={land}/>
    {labels&&sectors?.map(s=><Html key={s.id} center position={[s.centerX,s.elevation+9,s.centerZ]}
      zIndexRange={[6,0]} style={{pointerEvents:"none"}}><div className="agent-tag">{s.name}</div></Html>)}
  </>;
}
