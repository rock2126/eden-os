import {chair} from "../suncare";
import {sandSeats,umbrellas} from "../coastLayout";
import {cream,rail} from "./architecture";
import {grounds} from "./nature";
import {Forms,Swatch as S,TAU,type Point} from "./forms";

const wood=0xaf7149;
const {sin,cos,PI}=Math;

// Metal ribs and stitching follow the same arched canopy as the fabric.
function parasol(g:Forms,shade:Forms,x:number,y:number,z:number,tint:number){
  const skin=(k:number,t:number):Point=>{
    const a=TAU*k/12;
    const r=.034+1.461*t;
    const curve=sin(k*PI)**2;
    return [x+r*sin(a),y+2.472-.519*t**1.424+.052*curve*t,z+r*cos(a)];
  };
  g.post(x,y-.07,z,.042,2.56,wood,.037,8);
  g.post(x,y+2.472,z,.071,.065,cream,.045,10);
  g.post(x,y+.011,z,.218,.098,rail,.162,12);
  g.post(x,y+1.527,z,.056,.097,cream,.056,9);
  for(let i=0;i<12;i++){
    const tone=i%2?0xfff6de:tint;
    for(let j=0;j<3;j++){
      const a=i+j/3,b=a+1/3;
      for(let n=0;n<3;n++){
        const lo=n/3,hi=lo+1/3;
        g.quad(skin(a,hi),skin(b,hi),skin(b,lo),skin(a,lo),S.Fabric,tone,.35,.367,j/3,n/3);
      }
      const drop=(k:number,value:number):Point=>{
        const [u,h,v]=skin(k,1);
        return [u,h-value-.058*sin(k*PI)**2,v];
      };
      g.quad(drop(a,.14),drop(b,.14),skin(b,1),skin(a,1),S.Fabric,tone,.35,1,j/3,0);
      g.quad(drop(a,.154),drop(b,.154),drop(b,.14),drop(a,.14),S.Paint,cream);
      g.tube(skin(i,j/3),skin(i,(j+1)/3),.007,cream,.007,4,S.Paint,false);
    }
    g.tube([x,y+1.535,z],skin(i,.537),.011,wood,.011,4,S.Paint,false);
  }
  shade.blob(x-.716,grounds.beach(x-.716,z+.317)+.026,z+.317,3.847,3.447,.48);
  shade.blob(x,y+.011,z,.926,.721,.42);
}

function deckChair(g:Forms,shade:Forms,index:number,side:number,tint:number){
  const {x:post,y,z:root}=umbrellas[index];
  const seat=sandSeats.find(a=>a.index===index&&a.side===side);
  const x=post+side*.923,z=root+.607;
  const top=seat?.y??y+.353,depth=seat?chair.front-chair.rear:1.391;
  const rear=z+(seat?chair.rear:-.306),front=rear+depth;
  const to=rear-(seat?.698:.749),end=top+(seat?.523:.453);
  const w=.357;
  const profile=(d:number):Point=>[d,top,rear];
  for(const k of [-1,1]){
    const u=x+k*w;
    const foot=(a:number):Point=>[u,grounds.beach(u,a)-.025,a];
    g.tube(foot(rear+.04),[u,top-.04,front-.067],.027,wood,.027,5);
    g.tube(foot(front-.038),[u,top-.04,rear+.019],.027,wood,.027,5);
    if(!seat)g.tube(profile(u),[u,end,to],.029,wood,.027,7);
    g.tube(profile(u),[u,top-.021,front],.031,wood,.031,7);
    g.tube([u,top-.178,z],[u,top+.213,z-.072],.024,wood,.024,6);
    g.tube([u,top+.219,z+.233],[u,top+.219,seat?rear-.137:rear+(to-rear)*.43],.029,wood,.029,7);
    g.tube([u,top+.219,z+.19],[u,top-.016,z+.19],.022,wood,.022,5);
  }
  if(!seat)g.tube([x-w,end,to],[x+w,end,to],.027,wood,.027,7);
  g.block(x,top-.077,(front+rear)*.5,.69,.077,depth,tint,S.Fabric);
  g.block(x,top-.066,front,.691,.043,.028,cream);
  if(!seat)g.quad(profile(x-w),profile(x+w),[x+w,end,to],[x-w,end,to],S.Fabric,tint);
  for(let j=-3;j<=3;j++){
    const u=x+j*.087;
    const a=(n:number,t:number):Point=>[u+n*.022,top+(end-top)*t+.009,rear+(to-rear)*t+.008];
    if(!seat)g.quad(a(-1,0),a(1,0),a(1,.99),a(-1,.99),S.Fabric,cream);
    g.plane(u,top+.003,(front+rear)*.5,.044,depth,S.Fabric,cream);
  }
  if(!seat){
    const hue=(index+side)%2===0?0x4978a1:0xf9db98;
    g.block(x,top+.004,z+.303,.631,.024,.672,hue,S.Fabric);
    for(const a of [-.218,-.187,.221])g.plane(x,top+.029,z+.303+a,.631,.018,S.Paint,cream);
    const head=rear-.58;
    g.tube([x-.244,end-.046,head],[x+.244,end-.046,head],.078,cream,.078,10,S.Fabric);
    if(index%3===0||side===-1){
      g.post(x-.1,top+.031,z+.349,.217,.021,0xffdc99,.225,23,S.Fabric);
      g.post(x-.1,top+.05,z+.349,.126,.122,0xf6c577,.088,18,S.Fabric);
      g.post(x-.1,top+.052,z+.349,.128,.036,0x41405c,.117,18);
    }
  }
  shade.blob(x-.032,grounds.beach(x,z+.177)+.018,z+.177,1.097,depth+.822,.498);
}

export function furniture(g:Forms,shade:Forms){
  for(const [i,{x,y,z,color}] of umbrellas.entries()){
    const tint=Number.parseInt(color.slice(1),16);
    parasol(g,shade,x,y,z,tint);
    for(const side of [-1,1])deckChair(g,shade,i,side,tint);
    const a=z+1.076;
    const base=grounds.beach(x,a);
    g.post(x,base,a,.163,.04,cream,.14,10);
    g.post(x,base+.039,a,.031,.423,rail);
    g.post(x,base+.441,a,.27,.036,wood,.27,14,S.Deck);
    g.post(x+.071,base+.478,a,.044,.156,i%2?0xee9844:0x70d6c5,.059,11);
    g.post(x+.071,base+.628,a,.062,.008,cream,.062,11);
    g.tube([x+.071,base+.629,a],[x+.033,base+.764,a+.04],.006,0x893645,.006,5);
    g.post(x-.093,base+.479,a,.039,.158,0x2c9fa5,.039,9);
    g.post(x-.093,base+.637,a,.041,.038,cream,.041,9);
    shade.blob(x,base+.007,a,.633,.546,.432);
  }
}
