import {readingLamps} from "./streetLight";
import {publicSeatHeight} from "@eden/shared";
import {MeshBuilder,randomStream,TAU,type XYZ} from "./geometry";
import {basins,beds,benches,parks,walkTop} from "./westBay";
import type {Tree} from "./Vegetation";

const {cos,sin,ceil}=Math;
const y=walkTop,stone="#b9ae9d",graphite="#344246",brass="#997455";
export const poolLevel=y+.364;
export const ringRadius=3.003;

export function promenade(){
  const masonry=new MeshBuilder(),wood=new MeshBuilder(),metal=new MeshBuilder(),light=new MeshBuilder();
  const tile=new MeshBuilder(),grass=new MeshBuilder(),grout=new MeshBuilder();
  const palm:Tree[]=[],oak:Tree[]=[],shrubs:Tree[]=[];
  const random=randomStream(92594);
  const timber=["#b17042","#ab683a","#b47745","#bf8859","#9e6039"];
  const deck=()=>timber[Math.floor(random()*timber.length)];
  for(const block of parks){
    const {x,z,w,d}=block;
    const nx=ceil((w-3.58)/.64),nz=ceil((d-3.58)/.93);
    const dx=(w-3.58)/nx,dz=(d-3.58)/nz;
    for(let i=0;i<nx;i++)for(let j=0;j<nz;j++){
      const u=x+dx*(i-nx*.5),v=z+dz*(j-nz*.5);
      const edge=i===0||i===nx-1||j===0||j===nz-1;
      const border=i===1||i===nx-2||j===1||j===nz-2;
      const gray=["#c3b9aa","#bcb09b","#bdada1","#bdb6aa","#c6b4a0"][Math.floor(random()*5)];
      const c=edge?"#8d8c87":border?"#dbd3c6":gray;
      const pt=(l:number,r:number):XYZ=>[u+l*dx,y+.009,v+dz*r];
      tile.quad(pt(0,.988),pt(.988,.988),pt(.988,0),pt(0,0),c);
    }
    grout.box([x,y-.016,z],[w-3.58,.043,d-3.58],"#6c6961");
  }
  for(const {x,z,w,d,h} of beds){
    masonry.box([x,y+h*.5-.021,z],[w-.126,h-.042,d-.117],"#827d71");
    for(const s of [-1,1]){
      const top=y+h-.04;
      masonry.box([x,top,z+s*(d/2-.072)],[w,.08,.144],stone);
      masonry.box([x+s*(w/2-.072),top,z],[.144,.08,d-.288],stone);
      metal.box([x,top-.054,z+s*(d/2-.053)],[w-.126,.033,.018],graphite);
      light.box([x,top-.069,z+s*(d/2-.047)],[w-.174,.014,.012],"#ffce7e");
    }
    const median=d<1.8;
    if(median)palm.push([x,y+h-.039,z,.63+.27*random()]);
    else oak.push([x,y+h-.049,z,.877+.624*random()]);
    const p=(a:number,b:number):XYZ=>[x+a*(w*.5-.12),y+h-.043,z+b*(d*.5-.12)];
    grass.quad(p(-1,1),p(1,1),p(1,-1),p(-1,-1),"#bfba78",w*.83,d*.83);
    for(let i=0;i<(d>3.5?10:5);i++){
      const theta=i*2.41+random()*.29;
      shrubs.push([x+(w/2-.386)*cos(theta),y+h-.063,z+(d/2-.411)*sin(theta),
        (median?.541:.687)+random()*.404]);
    }
  }
  for(const {x,z,facing:s} of benches){
    for(const a of [-1,1]){
      const u=x+a*.877;
      metal.box([u,y+.045,z],[.154,.075,.575],graphite);
      for(const d of [-1,1])metal.beam([u,y+.091,z+.203*d],[u,y+.4,z+.161*d],.034,graphite,true);
      metal.box([u,y+.374,z],[.069,.053,.633],graphite);
      metal.beam([u,y+.374,z-.25*s],[u,y+.875,z-.373*s],.029,graphite,true);
      metal.beam([u,y+.607,z-.3*s],[u,y+.607,z+.15*s],.028,graphite);
      metal.beam([u,y+.607,z+.15*s],[u,y+.372,z+.21*s],.028,graphite);
    }
    for(let i=-3;i<=3;i++){
      wood.box([x,y+publicSeatHeight-.024,z+s*i*.077],[2.35,.048,.0685],deck());
      for(const a of [-1,1])metal.box([x+a*.878,y+publicSeatHeight+.001,z+s*i*.077],[.018,.003,.018],brass);
    }
    for(let i=0;i<4;i++){
      wood.box([x,y+.539+.089*i,z-(.248+.021*i)*s],[2.35,.08,.047],deck(),[-.238*s,0,0]);
    }
    metal.box([x,y+.419,z+.196*s],[.09,.012,.028],graphite);
  }
  for(const {x,y:head,z,foot,facing:s} of readingLamps){
    const h=head+.093;
    metal.beam([x,y,foot],[x,h+.07,foot],.043,graphite);
    metal.beam([x,y+.37,foot],[x,y+.72,foot],.058,graphite);
    metal.beam([x,h-.034,foot],[x,h+.034,foot],.051,brass);
    metal.beam([x,h-.073,foot],[x,h-.073,z],.022,graphite,true);
    metal.beam([x,h-.38,foot],[x,h-.073,foot+.57*s],.016,brass);
    metal.box([x,h-.021,z],[.394,.065,.238],graphite);
    metal.box([x,h-.067,z],[.364,.03,.209],brass);
    light.box([x,head,z],[.33,.029,.186],"#ffe4af");
  }
  for(const {x,z} of basins){
    const ring=(radius:number,theta:number,h:number):XYZ=>[x+radius*cos(theta),y+h,z+radius*sin(theta)];
    const wedges=64;
    for(let i=0;i<wedges;i++){
      const a=i*TAU/wedges,b=(i+1)*TAU/wedges;
      const color=i%3===0?"#b0a494":stone;
      const side=(batch:MeshBuilder,r:number,bottom:number,top:number,c:string)=>{
        batch.quad(ring(r,a,bottom),ring(r,a,top),ring(r,b,top),ring(r,b,bottom),c);
      };
      side(masonry,3.283,.006,.421,"#827c6c");
      side(light,3.293,.317,.351,"#ffe9be");
      side(masonry,3.382,.373,.466,color);
      side(masonry,ringRadius-.012,.464,.241,"#7e867e");
      masonry.quad(ring(3.382,b,.466),ring(3.382,a,.466),
        ring(ringRadius-.012,a,.466),ring(ringRadius-.012,b,.466),color);
      for(const r of [3.44,3.633,4.162]){
        metal.quad(ring(r+.032,b,.014),ring(r+.032,a,.014),ring(r,a,.014),ring(r,b,.014),brass);
      }
      if(i%2===0)light.beam(ring(1.942,a,.353),ring(1.942,a,.373),.047,"#b7faff");
    }
    for(let j=0;j<28;j++){
      const r=j<20?2.377:.4;
      const a=(j<20?j/20:j/8)*TAU;
      metal.beam(ring(r,a,.332),ring(r,a,.399),.041,brass);
      light.beam(ring(r,a,.399),ring(r,a,.405),.034,"#eefffe");
    }
  }
  return {wood:wood.build(),masonry:masonry.build(),metal:metal.build(),light:light.build(),tile:tile.build(),
    grass:grass.build(),grout:grout.build(),palm,oak,shrubs};
}
