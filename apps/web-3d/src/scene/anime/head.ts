import * as T from "three";
import {features,skinTones} from "./casting";
import {Forms,TAU,type Point} from "./forms";

const {cos,sin,PI}=Math;
const {lerp,smoothstep}=T.MathUtils;
type Ring=[number,number,number,number]; // height, half width, front, back
const round:Ring[]=[
  [-.014,.009,.096,.08],[-.004,.041,.112,.023],[.016,.063,.122,-.019],
  [.037,.077,.126,-.046],[.059,.088,.126,-.061],[.09,.091,.126,-.071],
  [.118,.093,.122,-.076],[.147,.093,.112,-.069],[.175,.079,.1,-.054],
  [.196,.054,.077,-.029],[.21,.02,.044,.006],[.212,0,.025,.025],
];
const square:Ring[]=[
  [-.015,.025,.101,.067],[-.004,.057,.119,.024],[.013,.079,.126,-.021],
  [.033,.086,.129,-.044],[.058,.091,.131,-.056],[.088,.094,.129,-.065],
  [.122,.095,.125,-.07],[.155,.092,.116,-.065],[.187,.08,.095,-.052],
  [.205,.05,.071,-.03],[.211,.023,.043,.004],[.214,0,.023,.023],
];

// The same image landmarks register differently on a broad, narrow or
// round skull. UV seams sit behind the ears, never through the eyes.
export const eyeY=.086,eyeZ=.117,spacing=.079;
export function portraitUV(face:number,x:number,y:number){
  const [cx,eyes,lips,chin,,half]=features[face];
  const h=y>eyeY?eyes-(y-eyeY)*3.07:y>.025?
    lerp(lips,eyes,(y-.025)/(eyeY-.025)):lerp(chin-.017,lips,(y+.014)/.039);
  return [cx+x*half/(spacing*.5),h] as const;
}
function strip(g:Forms,m:number,n:number,fn:(s:number,t:number)=>void){
  const p=g.count;
  for(let j=0;j<=n;j++)for(let i=0;i<=m;i++){
    fn(i/m,j/n);
    if(j&&i){
      const k=p+j*(m+1)+i;
      g.tri(k-m-2,k-m-1,k);
      g.tri(k-m-2,k,k-1);
    }
  }
}

const forms=new Map<string,T.BufferGeometry>();
const light=new Set([3,11,18,16,17,19,20,21,22,23,29,8,12,13]);
const brown=new Set([1,5,9,15,25,26,31]);
export type Headwear="visor"|"hardhat"|"captain"|"none";
export function sculpt(face:number,hat:Headwear,far=false){
  const key=face+hat+Number(far);
  const previous=forms.get(key);
  if(previous)return previous;
  const g=new Forms(),male=!!(face&4),young=[10,11,14,15].includes(face);
  const chin=male&&!young?square:round;
  const tint=skinTones[face];
  const hair=light.has(face)?5:brown.has(face)?4:3;
  const curly=[2,6,9,11,15,16,17,18,22,25,29,31].includes(face);
  const bald=face===21;
  const silver=light.has(face)&&![3,11,29].includes(face);
  const back=silver?(face===13||face===16||face===20||face===23?0x877e84:0xd1c5ca):hair===5?0xffda98:hair===4?0x6a372b:0x241e28;
  const n=far?9:36;
  const rings=far?[chin[0],chin[2],chin[5],chin[7],chin[9],chin[11]]:chin;
  strip(g,n,rings.length-1,(s,t)=>{
    const [y,r,f,b]=rings[Math.round(t*(rings.length-1))];
    const a=(s-.5)*TAU,c=cos(a);
    const x=sin(a)*r;
    const nose=.0119*Math.exp(-(((y-.059)/.021)**2+(x/.018)**2))*Math.max(0,c);
    const z=(b+f)*.5+(f-b)*.5*c+nose;
    const [u,v]=portraitUV(face,x,y);
    g.vertex([x,y,z],[sin(a),(y-.108)*4,c],1,tint,u,v);
  });
  // The collar stays covered when a resident turns to look over a shoulder.
  g.post(0,-.058,.016,.046,.115,tint,.049,far?8:18,0);
  if(!far)for(const sign of [-1,1]){
    strip(g,10,7,(s,t)=>{
      const a=s*TAU,b=(t-.5)*PI,dx=cos(b)*sin(a),dz=cos(b)*cos(a);
      g.vertex([.091*sign+dx*.013,.061+sin(b)*.024,.026+dz*.016],[dx,sin(b),dz],0,tint,s,t);
    });
  }
  if(!bald){
    // Vary the hairline in the sagittal plane. Most of the rear volume
    // is below the forehead, clear of the neck when the wearer looks up.
    const capped=hat!=="none";
    const locks=curly?11:male?17:21;
    strip(g,far?9:48,far?3:10,(s,t)=>{
      const a=(s-.5)*TAU,c=cos(a),q=sin(a);
      const rim=male&&!young?.151:face===0?.125:.143;
      const h=lerp(male?.022:-.019,rim,smoothstep(c,.157,.904));
      const f=h+(.005*cos(locks*a)+.006*sin(6*a))*(far?0:1);
      const b=lerp(Math.asin(T.MathUtils.clamp((f-.103)/.132,-.984,.972)),PI*.5,t);
      const r=(capped?.961:curly?1.12:1)+(far?0:(curly?.054:.017)*sin(a*locks+.8*sin(t*4.35))*cos(t*3.27));
      const x=sin(a)*cos(b)*.107*r;
      const z=.023+.123*c*cos(b)*r;
      const y=.106+(capped?.101:.125)*sin(b)*r;
      g.vertex([x,y,z],[q*cos(b),sin(b),c*cos(b)],hair,back,s*4,1-t);
    });
    if(!far){
      const bob=[1,3,8,9,16,17,19,24,25,26,27].includes(face);
      for(let j=0;j<(male?14:28);j++){
        const a=TAU*(j+.35)/(male?14:28),bang=cos(a)>.524;
        if(bang&&(male&&!young||face!==0&&Math.abs(sin(a))<.57))continue;
        const length=bang?(face===0?.062:.053):male?.057:bob?.188:.083;
        const base=bang?.164:.128;
        strip(g,5,5,(s,t)=>{
          const k=a+(s-.5)*(male?.56:.346)*(1-t*t*.94)+.079*sin(t*2.46+j*.498);
          const r=(bang?1.025:1.021)+(!capped&&curly?.094:0)+.053*sin(PI*t)-t*t*(bang?.004:.105);
          const y=base-length*(.84+.27*sin(2.33*j))*t;
          const p:Point=[sin(k)*.106*r,y,.019+cos(k)*.122*r];
          g.vertex(p,[sin(k),t-.5,cos(k)],hair,back,s*.42,t);
        });
      }
    }
  }
  if(hat!=="none"){
    const gold=hat==="hardhat",color=gold?0xffba34:hat==="captain"?0x334558:0x242339;
    strip(g,far?10:34,far?3:8,(s,t)=>{
      const a=s*TAU,b=t*PI*.5,c=cos(a);
      const x=sin(a)*.122*cos(b),z=.017+c*.137*cos(b);
      g.vertex([x,.122+.025*c+.12*sin(b),z],[sin(a)*cos(b),sin(b),c*cos(b)],6,color,s,t);
    });
    strip(g,far?8:32,2,(s,t)=>{
      const a=(s-.5)*(gold?TAU:2.37),u=sin(a),v=cos(a);
      g.vertex([u*(.117+.026*t),.121+.026*v-.011*t,.021+v*(.119+t*(gold?.054:.095))],
        [u*.26,1,.09],6,color,s,t);
    });
    g.post(0,.242,.024,.009,.008,color,.006,8,6);
  }
  const geometry=g.geometry();
  forms.set(key,geometry);
  return geometry;
}

// A tied lock swings as a tapered three-dimensional tuft about its root.
export function ponytail(){
  const g=new Forms();
  for(let i=0;i<5;i++){
    const a=i*TAU/5;
    strip(g,8,12,(s,t)=>{
      const theta=s*TAU;
      const width=.012+.012*sin(t*PI)-.011*t;
      const r=(.006+.014*sin(t*PI))*(1+.14*sin(7*t+a));
      const length=.25+.025*sin(3.4*i);
      const p:Point=[r*cos(a)+sin(theta)*width,-t*length+.019*sin(6.15*t),-.049*Math.sin(PI*.73*t)-.066*t+r*sin(a)+width*cos(theta)];
      g.vertex(p,[sin(theta),-.123,cos(theta)],3,0x272034,s*.41,t);
    });
  }
  return g.geometry();
}
