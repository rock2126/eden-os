import * as T from "three";
import {Forms,Swatch as S,TAU,type Point} from "./forms";
const {smoothstep}=T.MathUtils;
import {tones,type Palette} from "./pigment";

export const coats={
  tabby:S.Ginger,silver:S.Silver,calico:S.Calico,shiba:S.Shiba,retriever:S.Golden,collie:S.Collie,
  rabbit:S.Rabbit,tiger:S.Tiger,fox:S.Fox,sheep:S.Wool,deer:S.Deer,
  pigeon:S.Pigeon,sparrow:S.Sparrow,raven:S.Raven,bluebird:S.Bluebird,
};
export type Species=keyof typeof coats;
export function markings(kind:Species){
  const tabby=kind==="tabby"||kind==="silver"||kind==="calico",tiger=kind==="tiger";
  const cat=tabby||tiger,fox=kind==="fox",dog=kind==="shiba"||kind==="retriever"||kind==="collie";
  const rabbit=kind==="rabbit",sheep=kind==="sheep",deer=kind==="deer";
  const bird=kind==="pigeon"||kind==="sparrow"||kind==="raven"||kind==="bluebird";
  const long=deer||sheep;
  const lift=deer?.269:sheep?.117:0;
  const chest=.57+lift;
  const height=chest+(deer?.462:sheep?.224:cat?.164:rabbit?.186:.206);
  const snout=deer?.544:rabbit?.374:cat?.476:.496;
  return {tabby,tiger,cat,fox,dog,rabbit,sheep,deer,bird,long,lift,chest,height,snout,coat:coats[kind]};
}
export const jointCount=28;

// One indexed mesh per animal. The small pose palette is independent of
// the art atlases and does not require a skeleton texture or a mixer.
const vertex=/* glsl */`
  attribute float joint;
  attribute vec4 paint;
  varying vec3 rest;
  uniform mat4 pose[28];
  uniform vec3 sunward;
  varying vec4 ink;
  varying vec2 st;
  varying vec3 n,pt;
  void main(){
    float k=floor(joint);
    mat4 local=pose[int(k)];
    float blend=joint-k;
    if(blend>.001)local=local*(1.-blend)+pose[int(k)+1]*blend;
    mat4 m=modelMatrix*local;
    rest=position;
    pt=(m*vec4(position,1.)).xyz;
    n=normalize(mat3(m)*normal);
    ink=paint;
    st=uv;
    gl_Position=projectionMatrix*viewMatrix*vec4(pt,1.);
  }
`;
const fragment=/* glsl */`
  ${tones}
  uniform sampler2D companions,highlands;
  uniform float blink;
  varying vec3 rest;
  varying vec4 ink;
  varying vec2 st;
  varying vec3 n,pt;
  // Ink widths track screen pixels even on the distant mesh.
  float fill(float d){
    float w=max(.003,fwidth(d)*.55);
    return 1.-smoothstep(-w,w,d);
  }
  float oval(vec2 p,vec2 radius){return fill(length(p/radius)-1.);}
  vec3 markings(vec3 c,float id,vec2 p){
    vec3 ivory=vec3(1.,.935,.81),dark=vec3(.157,.104,.14);
    float x=abs(p.x),y=p.y;
    bool cat=id<77.||id==83.,tiger=id==83.;
    float bib=-.21+.095*sin(6.*x)-.135*smoothstep(.57,1.,x);
    if(id==79.)bib=max(bib,.91-6.*x);
    if(id==76.)bib=max(bib,.49-3.*x);
    c=mix(c,ivory,smoothstep(-.032,.032,bib-y)*.94);
    if(cat){
      vec3 stripe=mix(dark,c,tiger?.07:.52);
      if(tiger){
        float bars=abs(y-.69+.36*x)-.058+.094*x;
        c=mix(c,stripe,fill(min(bars,abs(y-.84+.39*x)-.059+.092*x)));
      }
      float forehead=abs(x-(tiger?0.:.38)*max(0.,y-.33))-(tiger?.105:.077)*(y-.29);
      float cheek=abs(y-.065-1.35*(x-.68)*(x-.68))-.28*(x-.62);
      c=mix(c,stripe,fill(min(forehead,cheek)));
    }
    if(id==77.||id==83.||id==79.)
      c=mix(c,ivory,.89*oval(vec2(x-.415,y-.397-.25*(x-.415)),vec2(.108,.049)));
    vec2 e=vec2(x-(id==86.?.59:.465),y-.142);
    e.y-=e.x*(cat||id==84.?.29:.12);
    float open=1.-smoothstep(.05,.96,blink);
    float w=tiger?.129:cat?.138:.122;
    vec2 q=e/vec2(w,.018+.135*open);
    float eye=length(q);
    vec3 iris=cat?(tiger?vec3(.98,.55,.12):vec3(.45,.72,.52)):vec3(.66,.32,.14);
    vec3 pupil=mix(dark,iris,smoothstep(.4,.82,eye)*(1.-smoothstep(-.74,.09,q.y)));
    pupil=mix(pupil,vec3(1.),open*oval(q-vec2(-.31,.38),vec2(.235)));
    pupil=mix(pupil,ivory,open*oval(q-vec2(.4,-.38),vec2(.106)));
    c=mix(c,dark,fill(eye-1.13-.085*q.y));
    c=mix(c,pupil,fill(eye-.91));
    float nose=cat?-.222:-.314;
    if(cat||id==77.||id==84.){
      float spots=min(length(vec2(x-.222,y+.364)),length(vec2(x-.291,y+.326)));
      c=mix(c,dark,.44*fill(spots-.014));
    }
    float lip=y-nose+.278;
    float smile=abs(lip+.042*sin(x*15.))-.011;
    float line=max(x-.011,abs(y-nose+.181)-.102);
    c=mix(c,dark,fill(min(line,max(smile,x-.232))));
    vec2 tip=vec2(x,y-nose);
    float button=length(tip/vec2((cat?.118:.151)+.32*clamp(tip.y,-.1,.1),.096));
    vec3 leather=id<77.||id==80.?vec3(.74,.369,.35):dark;
    c=mix(c,leather+.14*oval(p-vec2(-.028,nose+.04),vec2(.049,.016)),fill(button-1.));
    return c;
  }
  void main(){
    float swatch=floor(ink.w+.5);
    bool head=swatch>=120.;
    float id=head?swatch-120.:swatch;
    vec3 c=head?vec3(1.):ink.rgb;
    if(id>=74.){
      float i=id>=83.?id-83.:id-74.;
      vec2 cell=vec2(mod(i,3.),2.-floor(i/3.));
      bool bird=id==81.||id==82.||id>=87.;
      // Project in bind space so the coat is continuous over moving joints.
      vec2 field=vec2(rest.z+.72*abs(rest.x),rest.y-.24*rest.z)*1.78;
      field+=.037*sin(11.*field.yx+rest.x*4.);
      vec2 uv=bird?st:field;
      vec2 p=(cell+.04+.92*(1.-abs(2.*fract(uv*.5)-1.)))/3.;
      vec2 dx=dFdx(uv)*.307,dy=dFdy(uv)*.307;
      vec3 fur=id>=83.?textureGrad(highlands,p,dx,dy).rgb:textureGrad(companions,p,dx,dy).rgb;
      if(!bird){
        vec3 ground=id==74.?vec3(.92,.56,.25):id==75.?vec3(.57,.55,.59):
          id==76.?vec3(.91,.73,.56):id==77.?vec3(.91,.51,.225):
          id==78.?vec3(.94,.68,.36):id==79.?vec3(.19,.17,.23):
          id==80.?vec3(.99,.906,.813):id==83.?vec3(.957,.56,.18):
          id==84.?vec3(.893,.388,.147):id==85.?vec3(.97,.886,.758):vec3(.74,.423,.24);
        vec3 faceTone=ground;
        float detail=id==76.?.74:id<=75.?.49:.21;
        if(id==83.){
          float phase=rest.z*42.+1.21*sin(10.*rest.y+rest.z*7.)+abs(rest.x)*4.;
          float band=cos(phase)+.39*sin(2.*phase+.83);
          ground=mix(ground,vec3(.205,.126,.12),smoothstep(.622,.776,band)*smoothstep(.412,.577,rest.y)*(1.-smoothstep(.318,.468,rest.z)));
        }
        if(id==77.||id==78.||id==74.||id==83.){
          float chest=smoothstep(.298,.415,rest.z-.81*abs(rest.x))*(1.-smoothstep(.554,.681,rest.y));
          float belly=1.-smoothstep(.32,.497,rest.y+.43*abs(rest.x));
          float socks=1.-smoothstep(.127,.154,rest.y+.022*sin(34.*rest.z));
          ground=mix(ground,vec3(1.,.909,.769),max(socks,max(chest,.87*belly)));
        }
        fur=mix(ground,fur,detail);
        if(head){
          float front=smoothstep(.08,.57,ink.r);
          vec3 nape=mix(faceTone,fur,.49);
          fur=mix(nape,markings(faceTone,id,st),front);
        }
      }
      c*=fur;
    }
    vec3 normal=normalize(n);
    float facing=abs(dot(normal,normalize(cameraPosition-pt)));
    float lit=dot(normal,sunward);
    float edge=.922+.078*smoothstep(.012,.21,facing);
    float sun=smoothstep(-.19,.07,lit);
    if(head)sun=mix(sun,1.,.34+.16*smoothstep(.1,.68,ink.r));
    else if(id>=74.&&id<=86.&&id!=81.&&id!=82.)sun=mix(sun,1.,.21);
    vec3 shade=mix(vec3(.742,.695,.776),vec3(1.,.98,.948),sun);
    c=mix(vec3(.141,.083,.152),c,edge)*(shade+.058*max(0.,lit));
    gl_FragColor=vec4(distanceTint(hour(c),length(cameraPosition-pt)),1.);
  }
`;

export function animalInk(art:Palette,pose:T.Matrix4[]){
  return new T.ShaderMaterial({uniforms:{...art.u,pose:{value:pose},blink:{value:0}},vertexShader:vertex,fragmentShader:fragment,
    name:"Eden / fur and feathers",side:T.DoubleSide,toneMapped:false});
}

const {sin,cos,PI}=Math;
const black=0x261c2a,cream=0xffebcf,white=0xfffbf1,pink=0xee927f,toast=0x80513a;
const base=0xffffff;

type Section=[number,number,number,number]; // z, centre y, x / y radius
// Cubic sections round the silhouette. Bone indices must stay monotone.
function sectionAt(sections:Section[],v:number,skinned=false){
  const f=v*(sections.length-1),row=Math.min(Math.floor(f),sections.length-2),t=f-row;
  const a=sections[Math.max(0,row-1)],b=sections[row],c=sections[row+1],d=sections[Math.min(row+2,sections.length-1)];
  return b.map((y,k)=>skinned&&k===3?T.MathUtils.lerp(y,c[k],t):
    y+.5*t*(c[k]-a[k]+t*(2*a[k]-5*y+4*c[k]-d[k]+t*(3*(y-c[k])+d[k]-a[k]))));
}
export class AnimalForm extends Forms{
  private joints:number[]=[];
  constructor(readonly far:boolean){super()}
  bind(id:number){
    while(this.joints.length<this.count)this.joints.push(id);
  }
  skin(){
    if(this.joints.length!==this.count)throw new Error("Unbound surface");
    const geo=this.geometry();
    geo.setAttribute("joint",new T.Float32BufferAttribute(this.joints,1));
    // Cover lateral strides, outstretched wings and a raised tail.
    geo.boundingSphere=new T.Sphere(new T.Vector3(0,.56,0),2.32);
    return geo;
  }
  surface(rows:number,cols:number,at:(u:number,v:number)=>void){
    const p=this.count;
    for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){
      at(i/cols,j/rows);
      if(j&&i){
        const k=p+j*(cols+1)+i;
        this.tri(k-cols-2,k-cols-1,k);
        this.tri(k-cols-2,k,k-1);
      }
    }
  }
  fur(x:number,y:number,z:number,rx:number,ry:number,rz:number,tint:number,s=S.Paint,roll=0,detail=0){
    const m=this.far?6:detail===1?16:detail===-1?6:10;
    const a=cos(roll),b=sin(roll);
    this.surface(m/2,m,(u,v)=>{
      const i=TAU*u,j=(v-.5)*PI,dx=cos(j)*sin(i),dy=sin(j),dz=cos(i)*cos(j);
      this.vertex([x+rx*dx*a-ry*dy*b,y+rx*dx*b+ry*dy*a,z+rz*dz],
        [dx*a-dy*b,dx*b+dy*a,dz],s,tint,u*1.345,v,.861+.139*v);
    });
  }
  torso(sections:Section[],s:S,tint:number){
    const wool=s===S.Wool&&!this.far;
    const steps=this.far?1:wool?6:4;
    const row=(v:number)=>sectionAt(sections,v);
    this.surface(steps*(sections.length-1),this.far?8:wool?36:28,(u,v)=>{
      const [z,y,w,h]=row(v);
      const a=TAU*u,p=row(Math.min(1,v+.018)),q=row(Math.max(0,v-.018));
      const nx=sin(a),ny=cos(a);
      const nz=-(nx*nx*(p[2]-q[2])+ny*(p[1]-q[1]+ny*(p[3]-q[3])))/Math.max(.0001,p[0]-q[0]);
      // A continuous fleece follows the rib cage. The periodic components
      // agree across the back seam and taper to zero at both ends.
      const tufts=wool?sin(9*a+2*sin(17*v))*cos(37*v+sin(5*a))+.42*sin(13*a+23*v):0;
      const loft=(wool?.022+.009*tufts:0)*smoothstep(Math.min(w,h),0,.14);
      this.vertex([(w+loft)*nx,y+(h+loft)*ny,z],[nx,ny,nz],s,tint,1.96*v,1.31*u+.47*v,.953+.047*ny+.038*tufts);
    });
  }
  stroke(a:Point,b:Point,r:number,t:number,end=r,s=S.Paint){
    this.tube(a,b,r,t,end,this.far?4:7,s,false);
  }
}

export function legAnchor(kind:Species,id:number):Point{
  const {chest,sheep,rabbit,tiger}=markings(kind);
  const side=id%2===0?-1:1,fore=id<2;
  return [(tiger?.134:sheep?.117:rabbit?.11:.095)*side,chest+(fore?0:.013),
    (fore?1:-1)*(rabbit?.189:fore?.299:.309)];
}
export function tailJoints(kind:Species){
  const {chest,dog,tabby,fox,rabbit,sheep,deer,tiger}=markings(kind);
  const length=rabbit?.096:sheep||deer?.23:fox?.716:tiger?.883:tabby?.73:.56;
  const base=rabbit?-.253:-.422;
  return Array.from({length:7},(_,i):Point=>[0,chest+.052,base-length*i/6]);
}

// The same rings carry the brow, nose, chin and occiput. The UV pair
// records face coordinates and the red channel selects the front hemisphere.
function skull(g:AnimalForm,kind:Species,rx:number,rz:number){
  const {cat,tiger,sheep,fox,deer,rabbit,height:h,snout:z,coat}=markings(kind);
  const ry=cat?.165:sheep?.17:.151;
  const reach=fox||deer?.126:rabbit?.022:tiger?.057:cat?.032:sheep?.065:.098;
  const shape=(a:number,b:number):T.Vector3=>{
    const x=sin(a)*cos(b),y=sin(b),d=cos(a)*cos(b);
    const jaw=smoothstep(-y,.23,.98);
    const bridge=Math.exp(-((x/(deer?.54:.43))**2)-(((y+(cat?.25:.36))/.421)**2));
    const rise=reach*bridge*smoothstep(d,.04,.74);
    return new T.Vector3(x*rx*(1-.24*jaw),h+y*ry,z+rz*d+rise+.044*jaw);
  };
  g.surface(g.far?10:32,g.far?18:56,(u,v)=>{
    const a=TAU*(u-.5),b=PI*(v-.5),p=shape(a,b);
    const side=shape(a+.001,b).sub(shape(a-.001,b));
    const up=shape(a,b+.001).sub(shape(a,b-.001));
    const n=v===0||v===1?new T.Vector3(0,2*v-1,0):side.cross(up).normalize();
    g.vertex(p.toArray(),n.toArray(),120+coat,base,sin(a)*cos(b),sin(b),Math.max(0,cos(a)*cos(b)));
  });
}

function scruff(g:AnimalForm,kind:Species){
  const {chest:y,height:h,snout:z,coat,long,rabbit}=markings(kind);
  const dy=h-y,dz=z-.295,len=Math.hypot(dy,dz);
  g.surface(g.far?6:16,g.far?10:28,(u,t)=>{
    const a=u*TAU,x=sin(a),back=cos(a);
    const radius=T.MathUtils.lerp(rabbit?.122:.157,long?.082:.103,smoothstep(t,.03,.89));
    const r=radius*(1+.16*back);
    const n:Point=[x,(back*dz+.16*dy)/len,(-back*dy+.16*dz)/len];
    g.vertex([radius*x,y+t*dy+back*r*dz/len,.295+t*dz-back*r*dy/len],n,coat,base,u,t);
    g.bind(smoothstep(t,0,.44)+smoothstep(t,.61,1));
  });
}

function quadruped(g:AnimalForm,kind:Species){
  const {tabby,cat,tiger,dog,sheep,deer,long,rabbit,coat,height:h,snout:z,chest:y,fox}=markings(kind);
  const far=g.far;
  const back=sheep?1.39:tiger?1.16:deer?1.125:1;
  const face=long?S.Paint:coat;
  const cheek=kind==="collie"?white:sheep?0xf3d4b4:cream;
  const skin=sheep?0xe4bc8b:deer?0xbe7341:base;
  const paw=long?0x40303a:fox?0x41303b:tiger?0xf2c18d:cheek;
  const width=tabby?.178:tiger?.201:rabbit?.158:long?.134:.166;
  const depth=cat?.166:rabbit?.151:.158;
  if(rabbit)g.fur(0,y-.039,-.03,.217,.233,.393,base,coat,0,1);
  else g.torso([[-.511,y-.027,0,0],[-.443,y,.117*back,.145*back],[-.325,y,.163*back,.188*back],
    [-.133,y+.012,.146*back,.151*back],[.061,y-.017,.148*back,.187*back],
    [.235,y-.016,.175*back,.225*back],[.349,y,.148*back,.187*back],[.452,y,0,0]],coat,base);
  // The coat atlas already carries stripes. Extra strips over the back
  // separate from the silhouette as the rib cage curves into the hip.
  g.bind(0);
  scruff(g,kind);
  skull(g,kind,width,depth);
  if(!far&&(deer||sheep))for(const s of [-1,1]){
    g.stroke([s*.07,h+.115,z-.046],[s*.101,h+.236,z-.094],.029,toast,.016);
    if(deer){
      g.stroke([s*.101,h+.236,z-.094],[s*.156,h+.345,z-.135],.016,toast,.008);
      g.stroke([s*.129,h+.29,z-.11],[s*.122,h+.36,z-.04],.014,toast,.004);
      g.stroke([s*.096,h+.209,z-.089],[s*.151,h+.244,z+.039],.017,toast,.004);
    }else{
      for(let j=0;j<11;j++){
        const horn=(t:number):Point=>[s*(.094+.011*t),h+.133+.083*cos(.492*t),z-.034-.083*sin(.492*t)];
        g.stroke(horn(j),horn(j+1),.032-.0024*j,0xb5844c,.032-.0024*(j+1));
      }
    }
  }
  g.bind(2);
  for(const sign of [-1,1]){
    const a=sign*width*.649,tip=sign*(width+.029);
    const droop=kind==="retriever"||kind==="collie"||sheep;
    if(rabbit||droop||deer){
      const r=deer?.907:droop?-.251:.182;
      const u=droop?tip-sign*.019:a+sign*(deer?.068:.019),v=droop?h+.014:h+(deer?.155:.269);
      g.fur(u,v,z-.028,rabbit?.051:.069,rabbit?.215:.127,.049,skin,face,-sign*r,1);
      if(!far&&!droop)g.fur(u,v,z+.004,.032,rabbit?.158:.097,.023,pink,S.Paint,-sign*r,1);
    }else if(tiger){
      g.fur(a,h+.137,z-.047,.068,.064,.046,black);
      g.fur(a,h+.137,z-.02,.049,.049,.041,cream);
    }else{
      // Cupped pinna with a recessed inner fold and a rounded apex.
      g.surface(far?5:14,far?8:24,(u,v)=>{
        const a=TAU*u,x=sin(a),d=cos(a);
        const r=Math.sqrt(1-v)*(.081-.039*v);
        const fold=smoothstep(d,.65,.92)*smoothstep(v,.09,.3)*(1-smoothstep(v,.77,.96));
        const outer=fox?0x663d39:kind==="silver"?0x948899:0xd57939;
        const color=new T.Color().setHex(outer,T.NoColorSpace).lerp(new T.Color().setHex(0xf4ac96,T.NoColorSpace),fold);
        g.vertex([sign*(width*(.48+.31*v)+r*x),h+.061+(fox?.218:.162)*v,z-.025-.02*v+r*(d*.74-.38*fold)],
          [sign*x,.39,d],S.Paint,color.getHex(T.NoColorSpace),u,v);
      });
    }
    g.bind(sign<0?3:4);
  }
  for(let i=0;i<4;i++){
    const [x,top,d]=legAnchor(kind,i);
    const fore=i<2;
    const r=long?.058:rabbit&&!fore?.104:tiger?.11:dog?.086:.072;
    const knee=top*.581,ankle=.059,heel=top*.28;
    const k=d+(fore?-.042:.097),l=d+(fore?.004:-.063);
    // One continuous surface from shoulder to paw. Each joint ring
    // shares skin between two bones to keep the elbows closed.
    const sections:Section[]=[
      [top+.093,d,.04,0],[top+.058,d,.736,0],[top,d,1.12,0],[top-.106,d*.967,fore?1.11:1.37,0],
      [knee+.063,k*.51+d*.49,fore?.907:1.129,.21],[knee,k,.762,.5],
      [knee-.061,k*.66+l*.34,.631,.822],[heel,l,.608,1.51],
      [heel-.048,l*.61+d*.39,.508,1.93],[ankle,d,.524,2.39],[ankle-.023,d+.012,.419,2.84],
    ];
    g.surface((sections.length-1)*(far?1:2),far?6:16,(u,v)=>{
      const [y,axis,w,j]=sectionAt(sections,v,true);
      const angle=TAU*u,dx=sin(angle),dz=cos(angle);
      const mid=1+.341*(1-smoothstep(v,.246,.51))*(fore?.56:.9);
      const n:Point=[dx,.152*cos(PI*v)+.882*(1-smoothstep(v,.01,.19)),dz];
      const shade=fox?1-.85*smoothstep(v,.3,.675):1;
      g.vertex([x+dx*r*w,y,axis+dz*r*w*mid],n,face,skin,u,1-v,shade);
      g.bind(5+4*i+j);
    });
    g.fur(x,.049,d+.031,long?.042:r*.884,.049,long?.074:rabbit?.122:.094,paw,S.Paint,0,far?-1:1);
    if(!far&&!long)for(const t of [-1,0,1])g.fur(x+t*r*.456,.036,d+.079,.341*r,.034,.041,paw,S.Paint);
    g.bind(8+4*i);
  }
  const chain=tailJoints(kind);
  const rings=far?6:24;
  g.surface(rings,far?6:12,(u,v)=>{
    const t=v*6;
    const thickness=rabbit?.074:long?.063-.036*v:fox||dog?.059+.032*sin(v*PI)-.021*v:.037-.017*v;
    const radius=thickness*(1-smoothstep(v,.79,1));
    const a=u*TAU;
    const q:Point=[sin(a)*radius,chain[0][1]+cos(a)*radius,T.MathUtils.lerp(chain[0][2],chain[6][2],v)];
    g.vertex(q,[sin(a),cos(a),-.131],coat,base,u,1-v);
    g.bind(21+T.MathUtils.clamp(t-.5,0,5));
  });
  if(fox||tiger||tabby){
    const tip=chain[5];
    g.stroke(tip,chain[6],fox?.042:.022,tiger?black:cream,.004);
    g.bind(26);
  }
}

function bird(g:AnimalForm,kind:Species){
  const coat=coats[kind],raven=kind==="raven",blue=kind==="bluebird",pigeon=kind==="pigeon";
  const beak=raven?0x242534:pigeon?0x824143:0xd48326;
  const belly=raven?0x252744:blue?0xffbc55:pigeon?0xb7b7cc:0xffebc6;
  const feet=pigeon?0xcd7065:0x554338;
  g.torso([[-.303,.226,.004,.008],[-.204,.231,.074,.074],[-.044,.233,.125,.112],
    [.097,.241,.117,.129],[.166,.247,.061,.077],[.192,.263,.002,.006]],coat,base);
  g.fur(0,.208,.069,.112,.102,.12,belly);
  g.bind(0);
  g.fur(0,.332,.142,.106,.111,.11,base,coat,0,1);
  g.stroke([0,.331,.225],[0,.312,raven?.41:.328],.043,beak,.002);
  if(!g.far){
    g.stroke([0,.314,.219],[0,.309,raven?.404:.321],.03,black,.001);
    if(!raven&&!pigeon)for(const side of [-1,1])g.fur(.089*side,.337,.158,.016,.042,.064,white);
  }
  g.bind(2);
  for(let side of [-1,1]){
    g.fur(.091*side,.351,.176,.022,.021,.028,black);
    if(!g.far)g.fur(.109*side,.358,.183,.007,.007,.008,white,S.Paint,0,-1);
    g.bind(27);
    const sideId=side>0?1:0;
    // Coverts, secondary feathers and primaries follow three hinges.
    for(let j=0;j<3;j++){
      const x=[.076,.228,.448][j],end=[.228,.448,.678][j];
      const tip=(t:number)=>Math.pow(Math.max(0,t-.329),2)*.411;
      const layer=(a:number,u:number):Point=>[side*a,.263+.018*sin(u*PI)-.054*a*a,.123-.204*a-tip(a)-(.29-.16*a)*u];
      g.surface(g.far?2:5,g.far?3:6,(u,v)=>{
        const a=T.MathUtils.lerp(x,end,u);
        g.vertex(layer(a,v),[side*a*.09,1,.063],coat,base,u*.586,v*.516);
      });
      const feathers=g.far?3:7;
      for(let i=0;i<feathers;i++){
        const a=T.MathUtils.lerp(x,end,(i+.5)/feathers);
        const p=layer(a,.783);
        const q=layer(a,1);
        q[0]+=side*(.026+.089*a);
        q[2]-=.043+.052*sin(a*4.11);
        g.stroke(p,q,(end-x)*.72/feathers,raven?0x23223a:blue?0x174b87:pigeon?0x53516e:0x704435,.003);
      }
      g.bind(5+sideId*3+j);
    }
    g.stroke([side*.042,.194,.006],[side*.05,.017,.051],.01,feet,.006);
    for(const vx of [-1,0,1])g.stroke([side*.05,.016,.051],[side*.05+vx*.032,.006,.108],.007,feet,.002);
    g.bind(11+sideId);
  }
  for(let i=-2;i<=2;i++){
    const z=-.428-(2-Math.abs(i))*.019;
    g.stroke([i*.019,.237,-.167],[i*.037,.267,z],.037,base,.016,coat);
  }
  g.bind(21);
}

export function animalMesh(kind:Species,far=false){
  const shape=new AnimalForm(far);
  if(markings(kind).bird)bird(shape,kind);
  else quadruped(shape,kind);
  return shape.skin();
}
