import {atCrossing} from "./tennis/clubWalk";
import { WEST_BAY as zone } from "@eden/shared";
import { MeshBuilder,type XYZ } from "./geometry";
import { bridgeApron,avenues,streetsWest,walkTop,roadHalf,marinaGrade,westLights,roadsWest,blocks } from "./westBay";

export function bayJunctions(){
  return avenues.flatMap((x,i)=>streetsWest.map((z,j)=>({x,z,
    offset:(i*4.23+j*2.03)%30,
    // Crossing approaches named by direction of travel.
    incoming:[i>0&&!(j===4&&i===4),i<avenues.length-1&&!(j===4&&i===3)||z===18,j>0,j<streetsWest.length-1]
  })));
}
export const intersections=bayJunctions();

export function trafficPhase(offset:number,xAxis:boolean,time:number){
  const t=(time+offset+(xAxis?0:15))%30;
  return t<9.8?2:t<12.1?1:0;
}

export function roadFinish(){
  const paint=new MeshBuilder(),stone=new MeshBuilder(),frame=new MeshBuilder(),lamp=new MeshBuilder();
  const signs=new MeshBuilder();
  const cream="#f0ede0",ochre="#e2b356",metal="#415056";
  function atHeight(x:number,z:number){
    return walkTop+.018+(zone.bridges.some(c=>Math.abs(z-c)<=5.806)?marinaGrade(x):0);
  }
  for(const {east,c,from,to} of roadsWest){
    const spans=east?avenues:streetsWest;
    const at=(u:number,v:number,dy:number):XYZ=>{
      const [x,z]=east?[u,c+v]:[c+v,u];
      return [x,atHeight(x,z)+dy,z];
    };
    const strip=(along:number,across:number,length:number,width:number,color:string)=>{
      const a=along-length*.5,b=along+length*.5,l=across-width*.5,r=across+width*.5;
      if(east)paint.quad(at(a,r,0),at(b,r,0),at(b,l,0),at(a,l,0),color);
      else paint.quad(at(b,l,0),at(b,r,0),at(a,r,0),at(a,l,0),color);
    };
    for(let i=from+.263;i<to;i+=.526){
      if(east&&atCrossing(i,c))continue;
      if(spans.some(x=>Math.abs(i-x)<roadHalf+.15))continue;
      const clear=spans.every(x=>Math.abs(i-x)>7.58);
      for(const s of [-1,1]){
        const rim=roadHalf*s;
        if(clear){
          strip(i,s*.091,.527,.071,ochre);
          strip(i,rim-.273*s,.527,.068,cream);
        }
      }
    }
    for(let i=from+.73;i<=to-.62;i+=1.46){
      if(east&&atCrossing(i,c))continue;
      if(spans.some(x=>Math.abs(i-x)<7.43))continue;
      for(const side of [-1,1]){
        const edge=(roadHalf+.012)*side;
        const slope=east?(at(i+.729,edge,0)[1]-at(i-.729,edge,0)[1]):0;
        stone.box(at(i,edge,.021),east?[1.445,.131,.177]:[.177,.131,1.445],"#acaaa4",
          [0,0,Math.atan2(slope,1.457)]);
      }
    }
    for(const corner of spans){
      for(const approach of [-1,1]){
        const u=corner+approach*5.722;
        if(u<from+1||u>to-1)continue;
        for(let stripe=-7;stripe<=7;stripe++)strip(u,stripe*.505,1.913,.287,cream);
        strip(u+approach*1.484,approach*(east?-1.987:1.987),.221,3.827,cream);
      }
    }
  }
  // Continuous sloped abutments on either side of the marina.
  for(const z of zone.bridges){
    for(let x=zone.canalLeft-5.5;x<zone.canalRight+5.49;x+=.5){
      const y=walkTop+marinaGrade(x);
      const b=walkTop+marinaGrade(x+.5);
      const rot:XYZ=[0,0,Math.atan2(b-y,.5)];
      const width=Math.hypot(b-y,.5);
      stone.box([x+.25,(y+b)*.5-.317,z],[width+.006,.628,11.6],"#858781",rot);
      for(const side of [-1,1]){
        // Leave 1.5 m before the kerb so pedestrians can turn off
        // either end of the bridge without walking through a handrail.
        const depth=bridgeApron.depth;
        if(x<zone.canalLeft-5.5+bridgeApron.width||x>=zone.canalRight+5.5-bridgeApron.width){
          const q=z+5.8*side;
          const e=q+side*depth;
          const a:XYZ=[x,y,q],c:XYZ=[x+.5,b,q],l:XYZ=[x,walkTop,e],r:XYZ=[x+.5,walkTop,e];
          if(side===1)stone.quad(l,r,c,a,"#858781");
          else stone.quad(a,c,r,l,"#858781");
        }
        if(x<zone.canalLeft-3.5||x>=zone.canalRight+3.5)continue;
        const edge=z+side*5.742;
        stone.box([x+.25,(y+b)*.5-.149,edge],[width+.012,.65,.288],"#ada598",rot);
        for(const d of [.521,.948])frame.box([x+.25,(y+b)*.5+d,edge],[width+.008,.056,.06],metal,rot);
        frame.box([x,y+.492,edge],[.052,1.013,.056],metal);
        lamp.box([x+.25,(y+b)*.5-.226,edge+side*.147],[width+.005,.062,.025],"#f4c678",rot);
      }
    }
  }
  const guard=(a:number,b:number,c:number,horizontal:boolean)=>{
    const foot=(t:number,y:number):XYZ=>horizontal?[t,walkTop+y,c]:[c,walkTop+y,t];
    for(let t=a;t<=b+.02;t+=1.66){
      frame.box(foot(Math.min(t,b),.48),[.063,.96,.063],metal);
    }
    for(const d of [.197,.581,.967])frame.beam(foot(a,d),foot(b,d),d===.967?.052:.022,"#6f7572",true);
    stone.beam(foot(a,.039),foot(b,.039),.079,"#939691",true);
  };
  for(const edge of [zone.canalLeft-.127,zone.canalRight+.127]){
    guard(-8.6,12.119,edge,false);
    guard(23.882,44.113,edge,false);
    guard(55.874,94.13,edge,false);
  }
  guard(zone.canalLeft,zone.canalRight,-8.59,true);
  guard(zone.minX,zone.canalLeft,94.261,true);
  guard(zone.canalRight,zone.maxX,94.261,true);
  guard(zone.minZ,zone.maxZ,zone.minX+.183,false);
  for(const [x,z,k] of westLights){
    const base:XYZ=[x,walkTop,z],cap:XYZ=[x,walkTop+5.58,z];
    frame.beam(base,[x,walkTop+.826,z],.147,metal);
    frame.beam(base,cap,.076,metal);
    frame.beam(cap,[x+.78*k,walkTop+5.86,z],.052,metal);
    frame.box([x+.916*k,walkTop+5.88,z],[.638,.094,.234],metal);
    lamp.box([x+.916*k,walkTop+5.817,z],[.54,.045,.214],"#fff1c1");
    signs.box([x,walkTop+3.731,z-.062],[1.208,.232,.066],"#205969");
    for(let d=-4;d<=4;d++)signs.box([x+d*.09,walkTop+3.733,z-.099],[.042,.089,.017],"#c7dfe0");
  }
  for(const {x,z,w,d} of blocks){
    for(const k of [-1,1]){
      const dx=k*(w*.5-1.14);
      const dz=-k*(d*.5-1.264);
      frame.box([x+dx,walkTop+.416,z+dz],[.597,.744,.39],"#405050");
      frame.box([x+dx,walkTop+.873,z+dz],[.684,.071,.491],"#6c7b79");
    }
  }
  const lamps:{at:XYZ;axis:boolean;offset:number;bulb:number}[]=[];
  for(const {x,z,incoming,offset} of intersections){
    incoming.forEach((yes,i)=>{
      if(!yes)return;
      const east=i<2;
      const k=i%2?-1:1;
      const cx=x+(east?-4.753:-6.653)*k;
      const cz=z+(east?6.653:-4.753)*k;
      const point=(h:number,b:number):XYZ=>[cx+(east?0:b)*k,walkTop+h,cz-(east?b:0)*k];
      frame.beam(point(0,0),point(3.93,0),.056,metal);
      frame.beam(point(3.82,0),point(3.82,1.528),.057,metal);
      frame.box(point(3.31,1.394),east?[.185,.936,.376]:[.376,.936,.185],"#15232a");
      for(let j=0;j<3;j++){
        const p=point(3.592-.286*j,1.394);
        p[east?0:2]-=.101*k;
        lamps.push({at:p,axis:east,offset,bulb:j});
      }
    });
  }
  return {paint:paint.build(),frame:frame.build(),stone:stone.build(),lamp:lamp.build(),signs:signs.build(),lamps};
}
