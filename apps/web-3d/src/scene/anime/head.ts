import * as T from "three";
import {residentSeed,type ResidentAppearance} from "@eden/shared";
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

// An integer jaw profile bounds the number of shared geometries even over
// many generations. Both sides of the family contribute to the contour.
export function jawProfile(id:number,look:ResidentAppearance,athlete=false){
  if(athlete)return id===4?8:1;
  const width=(line:string)=>residentSeed("jaw/"+line)%5;
  const inherited=lerp(width(look.skin[0]),width(look.skin[1]),look.blend);
  const extra=((look.seed>>>19)%5-2)*.16;
  const child=id===10||id===11||id===14||id===15;
  return Math.round(T.MathUtils.clamp((!child&&(id&4)?3.7:.05)+inherited*(child?.286:.861)+extra,0,8));
}
export const hairCells=[
  0,1,3,2,6,5,3,6,8,1,0,5,8,7,0,5,
  7,8,8,7,7,8,8,7,0,1,4,3,6,2,6,4
];
const forms=new Map<string,T.BufferGeometry>();
function smoothRing(profile:Ring[],i:number):Ring{
  const j=Math.floor(i),t=i-j;
  const a=profile[Math.max(0,j-1)],b=profile[j],c=profile[Math.min(j+1,11)],d=profile[Math.min(j+2,11)];
  return b.map((v,k)=>v+.5*t*(c[k]-a[k]+t*(2*a[k]-5*v+4*c[k]-d[k]+t*(3*(v-c[k])+d[k]-a[k])))) as Ring;
}
const light=new Set([3,11,18,16,17,19,20,21,22,23,29,8,12,13]);
const brown=new Set([1,5,9,15,25,26,31]);
export type Headwear="visor"|"hardhat"|"captain"|"garden"|"kitchen"|"none";
export function sculpt(face:number,hat:Headwear,far=false,jaw=face&4?7:1){
  const key=face+hat+Number(far)+"/"+(far?0:jaw);
  const previous=forms.get(key);
  if(previous)return previous;
  const g=new Forms(),male=!!(face&4),young=[10,11,14,15].includes(face);
  const short=male&&!young&&[4,7,12,20,23,28,30].includes(face);
  const chin=round.map((row,i)=>row.map((v,j)=>lerp(v,square[i][j],(far?(male&&!young?6:1):jaw)/8)) as Ring);
  const tint=skinTones[face];
  const hair=light.has(face)?5:brown.has(face)?4:3;
  const curly=[2,6,9,11,15,16,17,18,22,25,29,31].includes(face);
  const bald=face===21;
  const silver=light.has(face)&&![3,11,29].includes(face);
  const back=silver?(face===13||face===16||face===20||face===23?0x877e84:0xd1c5ca):hair===5?0xffda98:hair===4?0x6a372b:0x241e28;
  const n=far?10:56;
  const rings=far?[chin[0],chin[2],chin[5],chin[7],chin[9],chin[11]]:Array.from({length:34},(_,i)=>smoothRing(chin,i/3));
  strip(g,n,rings.length-1,(s,t)=>{
    const [y,r,f,b]=rings[Math.round(t*(rings.length-1))];
    const a=(s-.5)*TAU,c=cos(a);
    const x=sin(a)*r;
    const bell=(x:number,y:number)=>Math.exp(-x*x-y*y);
    const bridge=.0067*bell(x/.012,(y-.077)/.036);
    const nose=.0117*bell(x/.014,(y-.055)/.011);
    const socket=-.0029*bell((Math.abs(x)-.0395)/.02,(y-.09)/.016);
    const cheeks=.0047*bell((Math.abs(x)-.051)/.021,(y-.057)/.02);
    const mouth=.0021*bell(x/.028,(y-.025)/.007);
    const z=(b+f)*.5+(f-b)*.5*c+(bridge+nose+cheeks+socket+mouth)*Math.max(0,c);
    const [u,v]=portraitUV(face,x,y);
    const nx=sin(a)+Math.sign(x)*nose*29;
    const lip=mouth*(y-.025)*3954;
    g.vertex([x,y,z],[nx,(y-.084)*4+lip+nose*(y-.055)*2188,c],1,tint,u,v);
  });
  // The upper neck overlaps the open collar on the rig when the head turns.
  // Flare only sideways so it cannot project through the chin in profile.
  strip(g,far?10:24,4,(s,t)=>{
    const a=s*TAU, flare=smoothstep(t,0,.46);
    const width=lerp(.045,male?.059:.052,flare);
    g.vertex([width*sin(a),-.061+.11*t,.009+.046*cos(a)],[sin(a),0,cos(a)],0,tint,s,t);
  });
  if(!far)for(const sign of [-1,1]){
    // One sculpted ear on each side, with a raised rim and recessed bowl.
    strip(g,16,10,(s,t)=>{
      const a=s*TAU,b=(t-.5)*PI,dx=cos(b)*cos(a),dz=cos(b)*sin(a),dy=sin(b);
      const bowl=smoothstep(dx,.57,.94);
      const x=.09+.014*dx-.005*bowl;
      const z=.027+.016*dz*(1+.18*dy)-.004*dy;
      g.vertex([sign*x,.061+dy*.024,z],[sign*dx,dy,dz],0,tint,s,t,1-.27*bowl);
    });
  }
  if(!bald){
    // Vary the hairline in the sagittal plane. Most of the rear volume
    // is below the forehead, clear of the neck when the wearer looks up.
    const capped=hat!=="none";
    const locks=curly?11:male?17:21;
    strip(g,far?12:48,far?5:12,(s,t)=>{
      const a=(s-.5)*TAU,c=cos(a),q=sin(a);
      const rim=male&&!young?.151:face===0?.125:.143;
      const overEar=short?.034*(1-smoothstep(Math.abs(c),.05,.31)):0;
      const h=lerp(short?.044:male?.023:-.016,rim,smoothstep(c,.114,.853))+overEar;
      const f=h+(.005*cos(locks*a)+.006*sin(6*a))*(far?0:1);
      const b=lerp(Math.asin(T.MathUtils.clamp((f-.103)/.132,-.984,.972)),PI*.5,t);
      // Wide jaws also have a squarer crown. Keep each hair strip outside
      // the temples, including the chord between two low-detail samples.
      const wave=far?0:(curly?.054:.017)*sin(a*locks+.8*sin(t*4.35))*cos(t*3.27);
      const crown=smoothstep(sin(b),.05,.62);
      const thickness=capped?.961:curly?1.107:short?.971:1;
      const r=Math.max(thickness+wave,1+crown*.036+(far?.055:0));
      const x=q*cos(b)*.107*r;
      const z=.023+.123*c*cos(b)*r;
      const y=.106+(capped&&hat!=="visor"?.112:.125)*sin(b)*r;
      g.vertex([x,y,z],[q*cos(b),sin(b),c*cos(b)],hair,back,s*4,1-t);
    });
    if(short&&!far&&!capped){
      // Small tapered tips break up the forehead and the crown silhouette.
      for(let i=0;i<26;i++){
        const a=i*TAU/26;
        const turn=.201+.063*sin(i*13);
        const b=.56+.192*cos(a)+.049*sin(8*a);
        strip(g,4,4,(s,t)=>{
          const q=a+(s-.5)*.41*(1.-t*t)+turn*t;
          const v=b+t*(.35+.151*cos(5*a));
          const arc=.103+.01*t;
          g.vertex([arc*cos(v)*sin(q),.099+(.119+.012*t)*sin(v),.023+.123*cos(q)*cos(v)],
            [cos(v)*sin(q),sin(v),cos(q)*cos(v)],hair,back,s*.21,1-t);
        });
      }
    }
    if(!short&&!far){
      const bob=[1,3,8,9,16,17,19,24,25,26,27].includes(face);
      for(let j=0;j<(male?14:28);j++){
        const a=TAU*(j+.35)/(male?14:28),bang=cos(a)>.524;
        if(bang&&(male&&!young||face!==0&&Math.abs(sin(a))<.57))continue;
        const length=bang?(face===0?.057:.051):male?.104:bob?.208:.132;
        const base=bang?.164:.157;
        strip(g,5,5,(s,t)=>{
          const k=a+(s-.5)*(male?.56:.346)*(1-t*t*.94)+.079*sin(t*2.46+j*.498);
          const attach=smoothstep(t,0,.28);
          const r=(bang?1.02:1.035)+(!capped&&curly?.091:0)+.063*sin(PI*t)-t*t*(bang?.005:.085)-.19*(1-attach);
          const y=base-length*(.84+.27*sin(2.33*j))*t;
          const p:Point=[sin(k)*.106*r,y,.019+cos(k)*.122*r];
          g.vertex(p,[sin(k),t-.5,cos(k)],hair,back,(j+1.52*s)/7,.112+.883*t);
        });
      }
    }
  }
  if(!far&&[5,8,13,18,21,25,30].includes(face)){
    // Painted rims on the portrait join actual temple arms around the ears.
    const metal=face===25?0x773128:face===30?0xb7a789:0x38273a;
    const [,width,front,rear]=chin[5];
    for(const k of [-1,1]){
      // Follow the temple instead of running a straight chord inside it.
      const arm=(t:number):Point=>{
        const angle=.78+.91*t;
        return [k*(width+.004)*sin(angle),.087-.006*t,
          (front+rear)*.5+((front-rear)*.5+.004)*cos(angle)];
      };
      for(let j=0;j<6;j++)g.tube(arm(j/6),arm((j+1)/6),.0019,metal,.0019,5,6,false);
      g.tube(arm(1),[.093*k,.061,.011],.0024,metal,.00188,5,6);
    }
  }
  if(hat==="kitchen"){
    g.post(0,.132,.021,.114,.058,0xf0eeee,.117,24,6);
    g.post(0,.187,.021,.118,.075,0xfff8ee,.147,28,6);
    g.post(0,.261,.021,.146,.027,0xe7ebfb,.107,26,6);
  }else if(hat==="garden"){
    g.post(0,.127,.026,.199,.009,0xe8bd77,.204,36,6);
    g.post(0,.136,.026,.128,.092,0xefd59a,.101,26,6);
    g.post(0,.135,.026,.13,.022,0x457565,.123,26,6);
  }else if(hat!=="none"){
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
    if(!far){
      const stitch=gold?0xdb8114:0x4e5363;
      for(let j=0;j<6;j++)for(let i=0;i<8;i++){
        const a=(j+.5)*TAU/6;
        const seam=(b:number):Point=>[sin(a)*.1226*cos(b),.123+.025*cos(a)+.12*sin(b),.017+cos(a)*.1376*cos(b)];
        g.tube(seam(i*PI/16),seam((i+1)*PI/16),.00083,stitch,.00083,3,6,false);
      }
    }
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
