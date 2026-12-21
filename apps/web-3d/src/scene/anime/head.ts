import * as T from "three";
import {residentSeed,type ResidentAppearance} from "@eden/shared";
import {landmarks,skinTones} from "./casting";
import {Forms,TAU,type Point} from "./forms";

const {cos,sin,PI}=Math;
const {lerp,smoothstep}=T.MathUtils;
type Ring=[number,number,number,number]; // height, half width, front, back
const round:Ring[]=[
  [-.014,.012,.091,.062],[-.004,.038,.105,.012],[.016,.057,.108,-.019],
  [.037,.071,.111,-.046],[.059,.082,.114,-.061],[.09,.087,.121,-.071],
  [.118,.093,.122,-.076],[.147,.093,.112,-.069],[.175,.079,.1,-.054],
  [.196,.054,.077,-.029],[.21,.02,.044,.006],[.212,0,.025,.025],
];
const square:Ring[]=[
  [-.014,.018,.095,.056],[-.003,.045,.111,.011],[.015,.067,.112,-.016],
  [.033,.079,.114,-.044],[.058,.085,.117,-.056],[.088,.09,.125,-.065],
  [.122,.095,.125,-.07],[.155,.092,.116,-.065],[.187,.08,.095,-.052],
  [.205,.05,.071,-.03],[.211,.023,.043,.004],[.214,0,.023,.023],
];

// The same image landmarks register differently on a broad, narrow or
// round skull. Only the anterior hemisphere owns portrait coordinates.
export const eyeY=.086,eyeZ=.117,spacing=.079;
export function portraitUV(face:number,x:number,y:number,principal=false){
  const [cx,eyes,lips,chin,,half]=landmarks(face,principal);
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
export function fullness(look:ResidentAppearance){
  return T.MathUtils.clamp((look.width-1)*14+(((look.seed>>>12)%9)-4)*.088,-1,1);
}
export function jawProfile(id:number,look:ResidentAppearance,athlete=false){
  if(athlete)return id===4?8:1;
  const width=(line:string)=>residentSeed("jaw/"+line)%5;
  const inherited=lerp(width(look.skin[0]),width(look.skin[1]),look.blend);
  const extra=((look.seed>>>19)%5-2)*.16;
  const child=id===10||id===11||id===14||id===15;
  return Math.round(T.MathUtils.clamp((!child&&(id&4)?3.7:.85)+inherited*(child?.286:.769)+extra+fullness(look)*(child?.44:2.62),0,8));
}
export const hairCells=[
  0,1,3,2,6,5,3,6,8,1,0,5,8,7,0,5,
  7,8,8,7,7,8,8,7,0,1,4,3,6,2,6,4,
  0,1,2,4,
];
const forms=new Map<string,T.BufferGeometry>();
function smoothRing(profile:Ring[],i:number):Ring{
  const j=Math.floor(i),t=i-j;
  const a=profile[Math.max(0,j-1)],b=profile[j],c=profile[Math.min(j+1,11)],d=profile[Math.min(j+2,11)];
  return b.map((v,k)=>v+.5*t*(c[k]-a[k]+t*(2*a[k]-5*v+4*c[k]-d[k]+t*(3*(v-c[k])+d[k]-a[k])))) as Ring;
}
const light=new Set([3,11,18,16,17,19,20,21,22,23,29,8,12,13,34]);
const brown=new Set([1,5,9,15,25,26,31,33,35]);
export type Headwear="visor"|"hardhat"|"captain"|"garden"|"kitchen"|"none";
export function sculpt(face:number,hat:Headwear,far=false,jaw=face&4?7:1,principal=false){
  const key=(principal?"west/":"")+face+hat+Number(far)+"/"+(far?0:jaw);
  const previous=forms.get(key);
  if(previous)return previous;
  const g=new Forms(),male=!!(face&4),young=[10,11,14,15].includes(face);
  const short=male&&!young&&[4,7,12,20,23,28,30].includes(face);
  const chin=round.map((row,i)=>row.map((v,j)=>lerp(v,square[i][j],(far?(male&&!young?6:1):jaw)/8)) as Ring);
  const tint=skinTones[face];
  const hair=light.has(face)?5:brown.has(face)?4:3;
  const curly=[2,6,9,11,15,16,17,18,22,25,29,31,33,35].includes(face);
  const bald=face===21;
  const silver=light.has(face)&&![3,11,29,34].includes(face);
  const back=silver?(face===13||face===16||face===20||face===23?0x877e84:0xd1c5ca):hair===5?0xffda98:hair===4?0x6a372b:0x241e28;
  const n=far?6:42;
  // A square jaw or a broader forehead can extend past a generic
  // spherical haircut. Intersect the actual cranial rings at this height.
  const section=(y:number)=>{
    let row=0;
    while(row<10&&chin[row+1][0]<y)row++;
    const a=chin[row],b=chin[row+1];
    return smoothRing(chin,row+T.MathUtils.clamp((y-a[0])/(b[0]-a[0]),0,1));
  };
  const rings=far?[chin[0],chin[2],chin[5],chin[7],chin[9],chin[11]]:Array.from({length:45},(_,i)=>smoothRing(chin,i/4));
  // Keep the boundary duplicated. No triangle spans a material seam,
  // so interpolation cannot turn the back of a bald head into another face.
  for(const front of [true,false])strip(g,front?n:far?4:20,rings.length-1,(s,t)=>{
    const [y,r,f,b]=rings[Math.round(t*(rings.length-1))];
    const a=(front?s-.5:s+.5)*PI,c=cos(a);
    const contour=Math.exp(-(((y-.037)/.042)**2));
    const x=sin(a)*r*(1+((far?(male&&!young?6:1):jaw)/8-.5)*.132*contour);
    const bell=(x:number,y:number)=>Math.exp(-x*x-y*y);
    const bridge=(young?.004:male?.008:.0063)*bell(x/.012,(y-.077)/.036);
    const nose=(young?.0078:male?.0119:.0104)*bell(x/.014,(y-.055)/.011);
    const socket=-.0029*bell((Math.abs(x)-.0395)/.02,(y-.09)/.016);
    const cheeks=(.0033+.0035*(far?(male&&!young?6:1):jaw)/8)*bell((Math.abs(x)-.051)/.021,(y-.057)/.02);
    const mouth=.0027*bell(x/.024,(y-.028)/.004)+.0021*bell(x/.021,(y-.021)/.005)
      -.002*bell(x/.021,(y-.012)/.005);
    const z=(b+f)*.5+(f-b)*.5*c+(bridge+nose+cheeks+socket+mouth)*Math.max(0,c);
    const [u,v]=front?portraitUV(face,x,y,principal):[0,0];
    const nx=sin(a)+Math.sign(x)*nose*29;
    const jawShade=1-smoothstep(y,.006,.057);
    const lip=mouth*(y-.025)*3954;
    g.vertex([x,y,z],[nx,(y-.084)*4+lip+nose*(y-.055)*2188-.37*jawShade,c],front?1:2,tint,u,v);
  });
  // Blend a continuous throat from the neck joint into the lower
  // jaw. The bottom of the tube stays inside the shirt as the head turns.
  strip(g,far?10:28,far?3:10,(s,t)=>{
    const a=s*TAU;
    const r=lerp(male&&!young?.049:.043,.056,1-smoothstep(t,0,.48))+.006*smoothstep(t,.65,1);
    const y=-.079+.124*t;
    g.vertex([sin(a)*r,y,.008+.006*t+cos(a)*(.042+.004*t)],[sin(a),.026,cos(a)],7,tint,s,t);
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
  if(!far&&face>=32)for(const sign of [-1,1]){
    // Ear ridges and small shell studs stay attached during a head turn.
    for(let j=0;j<9;j++){
      const rim=(a:number):Point=>[sign*(.101+.002*sin(a)),.064+.015*cos(a),.027+.011*sin(a)];
      g.tube(rim(j*.58),rim((j+1)*.58),.00167,0xdb896d,.00164,4,0,false);
    }
    const stud=face===33?0xffbd53:face===35?0x66c6cf:0xfffaf0;
    strip(g,8,5,(s,t)=>{
      const a=s*TAU,b=(t-.5)*PI,dx=cos(b)*sin(a),dz=cos(b)*cos(a);
      g.vertex([.0993*sign+dx*.0045,.045+sin(b)*.0045,.035+dz*.0045],[dx,sin(b),dz],0,stud,s,t);
    });
  }
  if(!bald){
    // Vary the hairline in the sagittal plane. Most of the rear volume
    // is below the forehead, clear of the neck when the wearer looks up.
    const capped=hat!=="none";
    const locks=curly?11:male?17:21;
    const tied=[0,32,34,35].includes(face);
    const bob=[1,3,8,9,16,17,19,24,25,26,27].includes(face);
    strip(g,far?14:72,far?6:14,(s,t)=>{
      const a=(s-.5)*TAU,c=cos(a),q=sin(a);
      const rim=face>=32?.165-.022*Math.abs(q):male&&!young?.139:face===0?.125:.143;
      const overEar=short?.034*(1-smoothstep(Math.abs(c),.05,.31)):0;
      const h=lerp(short?.044:male?.023:tied?.009:-.016,rim,smoothstep(c,face>=32?-.27:.114,.853))+overEar;
      const f=h+(.0025*cos(locks*a)+.004*sin(6*a))*(far?0:1);
      const b=lerp(Math.asin(T.MathUtils.clamp((f-.103)/.132,-.984,.972)),PI*.5,t);
      const wave=far?0:(curly?.032:.013)*sin(a*locks+.8*sin(t*4.35))*cos(t*3.27);
      const r=Math.max((capped?.987:short?.997:curly?1.074:1)+wave,
         1+.036*smoothstep(sin(b),.05,.62)+(far?.055:0));
      const y=.106+(capped?.114:short?.126:.127)*sin(b)*lerp(r,1,smoothstep(t,.815,1));
      const [,width,fore,rear]=section(y);
      const guard=(far?.013:.0047)*(1-smoothstep(y,.19,.219));
      const x=q*Math.max(cos(b)*.107*r,width+guard)*(1-smoothstep(t,.912,1));
      // Curl the inner lip of the hairline back onto the forehead.
      const hairline=smoothstep(c,.37,.97)*(1-smoothstep(t,0,.24));
      const outer=.023+.123*c*cos(b)*r-.016*hairline;
      const edge=(fore+rear)*.5+((fore-rear)*.5+guard)*c;
      const z=lerp(c>=0?Math.max(edge,outer):Math.min(edge,outer),outer,Math.max(smoothstep(y,.207,.217),smoothstep(t,.913,1)));
      g.vertex([x,y,z],[q*cos(b),sin(b),c*cos(b)],hair,back,s*4,1-t);
    });
    if(!far&&!capped&&face<32){
      // Taper each fringe into the scalp above the brows, keeping the
      // parting continuous with the crown even in a three-quarter view.
      const count=short?9:curly?11:15;
      for(let i=0;i<count;i++){
        const part=(i/(count-1)-.5)*1.77;
        const sweep=.163*sin(face+1.7)+.085*sin(3*part+face)+.019*cos(2.8*i);
        const tip=(short?.14:face===0?.123:.133)+.006*sin(i*2.31+face)-.026*part*part
          +.009*sin(3.7*part+face);
        strip(g,4,6,(s,t)=>{
          const a=part+sweep*t*t+.047*sin(PI*t+face)+(s-.5)*(2.27/count)*(1-.97*t*t);
          const y=lerp(.181,tip,t);
          const [,width,f,b]=section(y);
          const r=.003+(.011+.004*sin(3*i))*sin(PI*t)+.002*sin(s*PI);
          const x=sin(a)*(width+r);
          const z=(f+b)*.5+cos(a)*((f-b)*.5+r);
          g.vertex([x,y,z],[sin(a),.56-.73*t,cos(a)],hair,back,
            2+2*a/PI,.51+.473*t);
        });
      }
    }
    if(short&&!far&&!capped){
      // Small tapered tips break up the forehead and the crown silhouette.
      for(let i=0;i<26;i++){
        const a=i*TAU/26;
        const turn=.201+.063*sin(i*13);
        const b=.56+.192*cos(a)+.049*sin(8*a);
        strip(g,4,4,(s,t)=>{
          const q=a+(s-.5)*.41*(1.-t*t)+turn*t;
          const v=b+t*(.35+.151*cos(5*a));
          const arc=.107+.012*t;
          g.vertex([arc*cos(v)*sin(q),.106+(.122+.019*t)*sin(v),.023+(.123+.014*t)*cos(q)*cos(v)],
            [cos(v)*sin(q),sin(v),cos(q)*cos(v)],hair,back,s*.21,1-t);
        });
      }
    }
    if(!short&&!far){
      // Follow the crown downwards. Vary the tangent of a lock around
      // its parting without leaving free-floating sheets behind the head.
      const count=male?18:curly?24:32;
      for(let j=0;j<count;j++){
        const a=TAU*(j+.41)/count,bang=cos(a)>.524;
        const fringe=tied&&Math.abs(Math.cos(a)-.52)<.102;
        if(tied&&!fringe||bang&&!fringe&&(male&&!young||face!==0&&Math.abs(sin(a))<.54))continue;
        const length=fringe?(face===35?.132:.116):bang?(face===0?.051:.049):male?.108:bob?.187:.152;
        const base=fringe?.159:bang?.164:.166;
        strip(g,5,8,(s,t)=>{
          const arc=fringe?.094:male?.52:curly?.428:.326;
          const wave=sin(2.43*t+.55*j)*sin(t*PI*.79);
          const k=a+(s-.5)*arc*(1-t*t*(bob?.968:.991))+(curly?.167:.093)*wave;
          const y=base-length*(.973+.098*sin(2.33*j))*t;
          const fall=Math.max(0,.104-y);
          const crown=Math.sqrt(Math.max(.13,1-((Math.max(y,.103)-.103)/.128)**2));
          const halfWidth=(bang?1.011:1.029)+(!capped&&curly?.067:0);
          const r=halfWidth*crown+.021*sin(PI*s)+.061*sin(PI*t)-.109*(1-smoothstep(t,0,.31))
                   -fall*(bob?.497:.717);
          const p:Point=[sin(k)*.106*r,y,.019+cos(k)*.122*r];
          g.vertex(p,[sin(k),.32-.44*t,cos(k)],hair,back,2+2*k/PI,.53+.455*t);
        });
      }
      if(face===33||face===35)for(let j=0;j<11;j++){
        const a=(j-5)*.195;
        strip(g,6,9,(s,t)=>{
          const q=a+(s-.5)*.46*(1-.82*t*t)+.38*sin(2.82*t);
          const v=.63+.89*t+.108*sin(3.27*a)-.085*Math.abs(a);
          const r=1.007+.18*sin(Math.PI*t)+.035*sin(Math.PI*s);
          g.vertex([.108*r*cos(v)*sin(q),.102+.126*r*sin(v),.021+.118*r*cos(q)*cos(v)],
            [cos(v)*sin(q),sin(v),cos(q)*cos(v)],hair,back,(j+1.52*s)/8,.949-.86*t);
        });
      }
      if(face===35){
        // A loose auburn knot rather than a second full-length tail.
        for(let j=0;j<7;j++)strip(g,7,12,(s,t)=>{
          const a=TAU*s,b=(t-.5)*PI,q=TAU*j/7+2.45*t;
          const radius=.044*cos(b);
          const x=(radius+.019*sin(a))*sin(q),z=(radius+.019*sin(a))*cos(q);
          g.vertex([x,.201+.042*sin(b)+.019*cos(a),-.064+z],[sin(a)*sin(q),cos(a),sin(a)*cos(q)],
            hair,back,(s+j)/5,t);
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
      g.vertex([x,.122+.025*c*cos(b)+.126*sin(b),z],[sin(a)*cos(b),sin(b),c*cos(b)],6,color,s,t);
    });
    strip(g,far?8:32,2,(s,t)=>{
      const a=(s-.5)*(gold?TAU:2.37),u=sin(a),v=cos(a);
      g.vertex([u*(.117+.026*t),.121+.026*v+(hat==="visor"?.009:-.011)*t,.021+v*(.119+t*(gold?.054:hat==="visor"?.078:.095))],
        [u*.26,1,.09],6,color,s,t);
    });
    g.post(0,.246,.018,.009,.008,color,.006,8,6);
    if(!far){
      const stitch=gold?0xdb8114:0x4e5363;
      for(let j=0;j<6;j++)for(let i=0;i<8;i++){
        const a=(j+.5)*TAU/6;
        const seam=(b:number):Point=>[sin(a)*.1226*cos(b),.123+.025*cos(a)*cos(b)+.126*sin(b),.017+cos(a)*.1376*cos(b)];
        g.tube(seam(i*PI/16),seam((i+1)*PI/16),.00083,stitch,.00083,3,6,false);
      }
    }
  }
  const geometry=g.geometry();
  forms.set(key,geometry);
  return geometry;
}

// A tied lock swings as a tapered three-dimensional tuft about its root.
export function ponytail(plait=false){
  const g=new Forms();
  for(let i=0;i<(plait?3:5);i++){
    strip(g,8,plait?44:12,(s,t)=>{
      const a=plait?i*TAU/3+t*PI*8:i*TAU/5;
      const theta=s*TAU;
      const width=plait?.016-.011*t:.012+.012*sin(t*PI)-.011*t;
      const r=plait?.016-.012*t:(.006+.014*sin(t*PI))*(1+.14*sin(7*t+a));
      const length=plait?.287:.26+.025*sin(3.4*i);
      const p:Point=[r*cos(a)+sin(theta)*width,-t*length+.019*sin(6.15*t),-.049*Math.sin(PI*.73*t)-.066*t+r*sin(a)+width*cos(theta)];
      g.vertex(p,[sin(theta),-.123,cos(theta)],plait?5:3,plait?0xffda98:0x272034,s*.41,t);
    });
  }
  g.tube([0,.004,.008],[0,-.019,-.018],.0275,plait?0x65bec1:0x314059,.0295,13,6);
  if(plait)g.tube([0,-.245,-.101],[0,-.26,-.102],.017,0x67b1c3,.016,13,6);
  return g.geometry();
}
