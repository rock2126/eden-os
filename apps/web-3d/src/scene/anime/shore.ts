import {sill} from "./wildPlaces";
import {grounds,forestClearing,meadows} from "./nature";
import {umbrellas} from "../coastLayout";
import {randomStream} from "../geometry";
import {beachHeight,westDeckHeight,pierHeight,northHeight,eastHeight,islandHeight,ISLANDS,smooth} from "../terrain";
import {cream,rail,tree,roofTop,shop,street} from "./architecture";
import {Forms,Swatch as S,TAU,type Point} from "./forms";

const {sin,cos,PI}=Math;
const quay=0xc1cde1;
const orange=0xfc674d;

export function coast(g:Forms,p:Forms,shade:Forms){
  const rand=randomStream(992);
  grounds.beach=g.terrain(-62,33,68,58,82,28,beachHeight,()=>[S.Sand,0xfff1de],5.7);
  g.block(sill.x,sill.top-.093,sill.z,sill.width,.093,sill.depth,0xfbcd9d,S.Deck,1.5);
  for(const side of [-1,1]){
    const x=sill.x+side*.82;
    g.tube([x,.355,16.587],[x,sill.top-.098,16.79],.024,rail,.024,6);
    g.post(x,sill.top,sill.z+.077,.105,.203,0xc26747,.14,9);
    tree(p,side<0?S.Hydrangea:S.Greens,x,sill.top+.167,sill.z+.077,.519);
  }
  for(const {x,y,z,color} of umbrellas){
    const tint=Number.parseInt(color.slice(1),16);
    const point=(k:number,r:number,h:number):Point=>[x+r*sin(k*PI/6),y+h,z+r*cos(k*PI/6)];
    g.post(x,y,z,.047,2.469,cream);
    for(let j=0;j<12;j++){
      const tone=j%2?0xfffbde:tint;
      g.quad(point(j,1.497,1.941),point(j+1,1.497,1.941),point(j+1,.06,2.456),point(j,.06,2.456),S.Paint,tone);
      g.quad(point(j,1.497,1.814),point(j+1,1.497,1.814),point(j+1,1.497,1.943),point(j,1.497,1.943),S.Paint,tone);
    }
    shade.blob(x-.36,y+.032,z,3.83,3.05,.432);
    for(const side of [-1,1]){
      const a=x+.923*side;
      g.block(a,y+.144,z+.608,.804,.12,2.078,0xfff3df);
      g.block(a,y+.263,z+.812,.767,.118,1.59,tint);
      g.quad([a-.387,y+.375,z+.291],[a+.387,y+.375,z+.291],
        [a+.387,y+.812,z-.361],[a-.387,y+.812,z-.361],S.Paint,tint);
      for(const b of [-1,1])g.block(a,y-.03,z+.812+b*.63,.676,.206,.139,cream);
    }
  }
  for(let j=0;j<34;j++){
    const z=63+j*2.941,b=z+2.941;
    const w=z<63?2.21:2.8;
    g.quad([6-w,pierHeight(b),b],[6+w,pierHeight(b),b],[6+w,pierHeight(z),z],[6-w,pierHeight(z),z],S.Deck,0xffe3cf,1.6,1);
    for(const side of [-1,1]){
      const x=6+side*(w-.093);
      g.post(x,-1.9,z,.159,pierHeight(z)+2.94,rail,.124,5);
      if(j%3===0)g.post(x,pierHeight(z)+1,z,.119,.296,cream,.111,5,S.Lamp);
      for(const h of [.49,.91])
        g.tube([x,pierHeight(z)+h,z],[x,pierHeight(b)+h,b],.034,cream,.036,4,S.Paint,false);
    }
  }
  for(const x of [-30.91,32.76,42.89,48.7])tree(p,S.Palm,x,-.038,34.24,5.331+2.187*rand());
}

export function bridge(g:Forms){
  const red=0xf15f4f,blue=0x367a99;
  for(let j=0;j<90;j++){
    const x=-235+j*2,a=westDeckHeight(x),b=westDeckHeight(x+2);
    g.quad([x,a,22.57],[x+2,b,22.57],[x+2,b,13.43],[x,a,13.43],S.Asphalt,0xe6e5f9,1,4.5);
    if(j%2)g.quad([x,a+.033,18.05],[x+2,b+.033,18.05],[x+2,b+.033,17.95],[x,a+.033,17.95],S.Paint,cream);
    for(const side of [-1,1]){
      const z=18+side*4.527;
      g.quad([x,a-.7,z],[x+2,b-.7,z],[x+2,b+.22,z],[x,a+.22,z],S.Paint,blue);
      g.tube([x,a+.923,z],[x+2,b+.923,z],.063,cream,.063,4,S.Paint,false);
      if(j%2===0)g.post(x,a,z,.068,.947,cream,.068,4);
      if(j%10===0)g.post(x,-1.9,18+side*2.43,.699,a+1.85,quay,.427);
    }
  }
  for(const x of [-176.2,-113.8])for(const side of [-1,1]){
    const z=18+side*4.69;
    g.block(x,-2,z,2.063,27.87,1.23,red);
    g.block(x,25.746,z,2.223,.432,1.624,cream);
    g.block(x,22.4,18,1.3,.7,9.47,red);
    g.post(x,26.171,z,.114,.534,0xffe485,.075,5,S.Lamp);
    for(let i=0;i<10;i++)for(const sign of [-1,1]){
      const gap=4.11+2.71*i;
      g.tube([x,15.5+i*1.056,z],[x+gap*sign,westDeckHeight(x+gap*sign)+.11,z],.069,cream,.069,4,S.Paint,false);
    }
  }
}

function beacon(g:Forms,x:number,y:number,z:number){
  let floor=y;
  for(let j=0;j<7;j++){
    g.post(x,floor,z,3.272-j*.21,2.563,j%2===0?cream:orange,3.062-j*.21,14);
    g.wall(x,floor+.739,z+3.24-j*.21,.679,.978,S.Window);
    floor+=2.563;
  }
  g.post(x,floor,z,2.784,.34,rail,2.784,18);
  g.post(x,floor+.314,z,1.724,1.9,cream,1.724,12,S.Lamp);
  for(let i=0;i<12;i++){
    const a=i*TAU/12;
    g.post(x+1.735*cos(a),floor+.269,z+1.735*sin(a),.057,2.1,rail);
  }
  g.post(x,floor+2.217,z,2.237,2.394,orange,.088,16);
  g.post(x,floor+4.61,z,.155,1.356,rail,.055);
}

export function islands(g:Forms,p:Forms){
  const random=randomStream(491);
  for(const island of ISLANDS){
    const {x,z,r}=island;
    g.terrain(x-1.18*r,z-1.18*r,x+1.18*r,z+1.18*r,32,32,(a,b)=>islandHeight(island,a,b),
      (a,y,b)=>[S.Grass,0xfffae8],8);
    for(let i=0;i<34;i++){
      const a=random()*TAU,d=(.21+random()*.63)*r;
      const u=x+d*cos(a),v=z+d*sin(a),h=islandHeight(island,u,v);
      if(h<.42)continue;
      tree(p,i%3===0?S.Palm:S.Shade,u,h-.24,v,4.22+random()*4.1);
    }
    if(x===6)beacon(g,x,island.h,z);
    shop(g,x+6,islandHeight(island,x+6,z),z,5.41,3.36,4.88,1);
    roofTop(g,x+6,islandHeight(island,x+6,z)+3.45,z,5.41,4.88,1.38);
  }
}
export const windFarm=[48,62,90,118,172,210].map(x=>{
  const z=x===48?3:-4+(x%3)*26;
  return {x,z,y:eastHeight(x,z)};
});
export function uplands(g:Forms,p:Forms){
  const rand=randomStream(1594);
  // Match the walkable north (-360..360) and east (48..380) extents.
  // Only the outer, inaccessible apron slopes down below the waterline.
  const northernGround=g.terrain(-420,-474,420,-48,140,96,(x,z)=>{
    const land=(1-smooth(360,420,Math.abs(x)))*(1-smooth(340,474,-z));
    return (northHeight(x,z)+2)*land-2;
  },(x,y,z)=>y>57?[S.Granite,0xd1e7ff]:forestClearing(x,z,5.71)?
    [S.Meadow,0xffffe9]:[S.Grass,y<18?0xabdbbe:0x8dbeb2],10.28);
  const easternGround=g.terrain(48,-48,420,95,93,36,(x,z)=>
    (eastHeight(x,z)+2)*(1-smooth(380,420,x))-2,()=>[S.Grass,0xf8f5ce],9);
  grounds.north=northernGround;
  grounds.east=easternGround;
  for(let j=0;j<960;j++){
    const x=rand()*438-229,z=-128-rand()*186;
    const y=northernGround(x,z);
    if(Math.abs(x)<=8||y<=.04)continue;
    const height=7+rand()*15.63;
    // A billboard can turn its full width across the road or the dome.
    const radius=.274*height;
    if(!forestClearing(x,z,radius)&&Math.abs(x)>5.25+radius&&Math.hypot(x+28,z+172)>8+radius)
      tree(p,S.Pine,x,y-.12,z,height,0x9dcdd8);
  }
  for(let j=0;j<161;j++){
    const x=60+rand()*252,z=rand()*115-35;
    if(Math.abs(z-12)>7.21&&Math.hypot(x-82,z-32)>15.46)tree(p,j%9?S.Shade:S.Cherry,x,easternGround(x,z)-.25,z,3.9+rand()*5.86);
  }
  for(const [cx,cz] of [...meadows,[82,32]]){
    const ground=cz>0?easternGround:northernGround;
    for(let i=0;i<152;i++){
      const a=TAU*rand(),r=8.74+rand()*11.59;
      const x=cx+r*cos(a),z=cz+r*sin(a);
      const trunk=i%7===0;
      const height=trunk?4.667+rand()*5.41:.533+rand()*1.286;
      const picture=trunk?(i%3?S.Shade:S.Pine):[S.Boulder,S.Log,S.Berry,S.Fronds,S.Panicle,S.Lupine][i%6];
      tree(p,picture,x,ground(x,z)-height*(trunk?.062:.091),z,height);
    }
    for(let i=0;i<315;i++){
      const x=cx+rand()*21.24-10.62,z=cz+rand()*18.424-9.212;
      const height=.054+Math.pow(rand(),3)*.371;
      const herb=[S.Alpine,S.Daisy,S.Alpine,S.Poppy,S.Lupine,S.Panicle,S.Fronds,S.Alpine][i%8];
      tree(p,herb,x,ground(x,z)-height*.086,z,height);
    }
  }
  street(g,0,.2,-190,285,10.5,false);
  street(g,190,.2,12,280,9.6);
  g.post(-28,.08,-172,7.83,5.88,cream,7.83,24,S.Deco);
  for(let k=0;k<8;k++){
    const r=(i:number)=>Math.sqrt(64-i*i);
    g.post(-28,5.96+k,-172,r(k),1,0xd9e8fb,r(k+1),24);
  }
  g.tube([-28,11,-172],[-25,16.99,-166],.97,rail,1.287,12);
  for(const {x,y,z} of windFarm){
    g.post(x,y,z,.763,18.364,0xfffcf3,.284,8);
    g.tube([x,y+18.276,z-.775],[x,y+18.276,z+1],.53,cream,.586);
  }
}
