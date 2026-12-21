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
  varying float forward;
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
    forward=normal.z;
    pt=(m*vec4(position,1.)).xyz;
    n=normalize(mat3(m)*normal);
    ink=paint;
    st=uv;
    gl_Position=projectionMatrix*viewMatrix*vec4(pt,1.);
  }
`;
const fragment=/* glsl */`
  ${tones}
  uniform sampler2D companions,highlands,animalFaces;
  uniform float blink;
  varying float forward;
  varying vec4 ink;
  varying vec2 st;
  varying vec3 n,pt;
  void main(){
    vec3 c=ink.rgb;
    // Interpolation can put a constant ID just below its atlas row.
    float swatch=floor(ink.w+.5);
    if(swatch>119.){
      // A single painted front on the sculpted muzzle. The back of
      // the skull is registered to fur, even during a full turn.
      float i=swatch-120.;
      vec2 tile=vec2(mod(i,3.),2.-floor(i/3.));
      vec2 p=clamp(st,.019,.981);
      vec3 pattern=texture2D(animalFaces,(tile+p)/3.).rgb;
      float across=min(p.x,1.-p.x);
      float eye=i<.5?.68:i<1.5?.59:i<2.5?.665:i<5.5?.619:.697;
      float lid=p.y-eye;
      float center=i>1.5&&i<2.5?.204:.259;
      float socket=length(vec2((across-center)/.104,lid/.083));
      float cover=(1.-smoothstep(.817,1.22,socket))*smoothstep(.178,.92,blink);
      pattern=mix(pattern,c*.867,cover);
      float seam=abs(lid+.014-2.63*(across-center)*(across-center));
      pattern=mix(pattern,vec3(.112,.066,.075),cover*(1.-smoothstep(.003,.012,seam)));
      c=mix(c,pattern,smoothstep(.051,.593,forward));
    }else if(swatch>=74.){
      float cellIndex=swatch>=83.?swatch-83.:swatch-74.;
      vec2 cell=vec2(mod(cellIndex,3.),2.-floor(cellIndex/3.));
      vec2 p=(cell+.037+.926*fract(st))/3.;
      vec2 dx=dFdx(st)*.31,dy=dFdy(st)*.31;
      vec3 fur=swatch>=83.?textureGrad(highlands,p,dx,dy).rgb:textureGrad(companions,p,dx,dy).rgb;
      c*=mix(fur,vec3(.976,.928,.885),.088);
    }
    vec3 normal=normalize(n);
    float facing=abs(dot(normal,normalize(cameraPosition-pt)));
    float lit=dot(normal,sunward);
    float edge=.734+.266*smoothstep(.016,.284,facing);
    float light=.526+.184*smoothstep(-.822,-.243,lit)+.214*smoothstep(-.083,.004,lit)+.116*max(.0,lit);
    c=mix(vec3(.102,.062,.139),c,edge)*light+.073*vec3(.38,.56,.93)*(1.-light);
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
    const steps=this.far?1:wool?6:2;
    const row=(v:number)=>{
      const t=v*(sections.length-1),i=Math.min(Math.floor(t),sections.length-2),f=t-i;
      const a=sections[Math.max(i-1,0)],b=sections[i],c=sections[i+1],d=sections[Math.min(i+2,sections.length-1)];
      return b.map((y,k)=>y+.5*f*(c[k]-a[k]+f*(2*a[k]-5*y+4*c[k]-d[k]+f*(3*(y-c[k])+d[k]-a[k]))));
    };
    this.surface(steps*(sections.length-1),this.far?8:wool?36:18,(u,v)=>{
      const [z,y,w,h]=row(v);
      const a=TAU*u,p=row(Math.min(1,v+.018)),q=row(Math.max(0,v-.018));
      const nx=sin(a),ny=cos(a);
      const nz=-(nx*nx*(p[2]-q[2])+ny*(p[1]-q[1]+ny*(p[3]-q[3])))/Math.max(.0001,p[0]-q[0]);
      // A continuous fleece follows the rib cage. The periodic components
      // agree across the back seam and taper to zero at both ends.
      const tufts=wool?sin(9*a+2*sin(17*v))*cos(37*v+sin(5*a))+.42*sin(13*a+23*v):0;
      const loft=(wool?.022+.009*tufts:0)*smoothstep(Math.min(w,h),0,.14);
      this.vertex([(w+loft)*nx,y+(h+loft)*ny,z],[nx,ny,nz],s,tint,1.96*v,1.31*u+.47*v,.876+.124*ny+.038*tufts);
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

const faces:Partial<Record<Species,[number,number]>>={
  tiger:[0,0xe18e45],fox:[1,0xcb672e],sheep:[2,0xffdec2],
  tabby:[3,0xe39953],silver:[4,0x898391],calico:[5,0xdfb691],
  shiba:[6,0xe6a05e],retriever:[7,0xe7ab68],collie:[8,0x332b36],
};
function muzzleSurface(g:AnimalForm,kind:Species,cell:number,tint:number,rx:number,rz:number){
  const {cat,dog,tiger,sheep,fox,height:h,snout:z,coat}=markings(kind);
  const ry=cat?.184:sheep?.171:.164;
  const bump=fox?.105:dog?.089:tiger?.061:sheep?.079:.038;
  const nose=tiger?-.324:fox?-.362:dog?-.25:sheep?-.358:-.256;
  const center=cell===0||cell===3?.515:.5;
  // Two hemispheres meet at a shared contour. Multiple rings shape
  // the brow, nasal bridge, muzzle, projecting nose and lower jaw.
  for(const front of [true,false]){
    const m=g.far?8:front?30:14;
    g.surface(g.far?7:front?22:12,m,(u,v)=>{
      const lat=(v-.5)*PI,lng=(u+(front?-.5:.5))*PI;
      const x=sin(lng)*cos(lat),y=sin(lat),d=cos(lng)*cos(lat);
      const breadth=1+(cat?.087:.025)*Math.exp(-((y+.23)**2)*9);
      const plane=Math.exp(-((x/(cat?.526:.435))**2)-((y-nose)/.493)**2);
      const tip=Math.exp(-((x/.191)**2)-((y-nose)/.176)**2);
      const rise=bump*(.89*plane+.171*tip);
      const q:Point=[x*breadth*rx,h+y*ry,z+d*(rz+rise)];
      const normal:Point=[x+1.934*x*plane,y+.954*(y-nose)*plane,d];
      const vertical=y>=0?(tiger?.481:dog?.47:.493):.576;
      const level=tiger?.547:dog?.566:sheep?.532:fox?.521:.51;
      g.vertex(q,normal,front?120+cell:coat,front?tint:base,front?center+.57*x:u,front?level+vertical*y:v);
    });
  }
}

function quadruped(g:AnimalForm,kind:Species){
  const {tabby,cat,tiger,dog,sheep,deer,long,rabbit,coat,height:h,snout:z,chest:y,fox}=markings(kind);
  const far=g.far;
  const back=sheep?1.39:tiger?1.16:deer?1.125:1;
  const face=long?S.Paint:coat;
  const cheek=kind==="collie"?white:sheep?0xf3d4b4:cream;
  const skin=sheep?0xe4bc8b:deer?0xbe7341:base;
  const paw=long?0x40303a:fox?0x41303b:tiger?0xf2c18d:cheek;
  const width=tabby?.2:tiger?.236:rabbit?.181:long?.127:.18;
  const depth=cat?.166:rabbit?.151:.158;
  const fore:Point=[0,y,.295];
  if(rabbit)g.fur(0,y-.039,-.03,.217,.233,.393,base,coat,0,1);
  else g.torso([[-.511,y-.027,.003,.005],[-.443,y,.117*back,.145*back],[-.325,y,.163*back,.188*back],
    [-.133,y+.012,.146*back,.151*back],[.061,y-.017,.148*back,.187*back],
    [.235,y-.016,.175*back,.225*back],[.349,y,.148*back,.187*back],[.466,y,.015,.029]],coat,base);
  // The coat atlas already carries stripes. Extra strips over the back
  // separate from the silhouette as the rib cage curves into the hip.
  g.bind(0);
  g.stroke(fore,[0,h-.018,z-.02],long?.152:.17,skin,long?.089:.148,face);
  if(!rabbit)g.fur(0,y+.054,.386,.121,.163,.095,cheek,S.Paint,0,far?-1:0);
  const collar=tabby||dog;
  if(collar){
    const color=kind==="silver"||kind==="retriever"?0x287d8c:0xd74742;
    g.stroke([0,y+.057,.36],[0,y+.082,.379],.176,color,.168);
    if(!far){
      g.stroke([0,y-.037,.483],[0,y-.094,.518],.007,0xe5ac51,.006);
      g.fur(0,y-.109,.519,.023,.027,.009,0xffc558);
    }
  }
  g.bind(1);
  const portrait=faces[kind];
  if(portrait)muzzleSurface(g,kind,portrait[0],portrait[1],width,depth);
  else g.fur(0,h,z,width,cat?.181:.159,depth,skin,face,0,1);
  if(sheep)g.fur(0,h+.101,z-.041,.174,.116,.143,base,coat);
  const muzzle=cat?.174:fox?.274:long?.24:rabbit?.143:.238;
  // Bridge the brow and muzzle even in the coarser profile.
  if(deer)g.fur(0,h-.017,z+.147,.078,.072,.106,skin);
  const eyes=width*.462,eyez=z+depth*.851;
  for(const s of [-1,1]){
    if(!portrait&&!far&&(cat||dog||fox))g.fur(s*width*.643,h-.048,z+.077,.081,.072,.067,cheek,S.Paint,.21*s);
    const out=s*(cat?.044:.036);
    if(!portrait)g.fur(out,h-.048,z+muzzle-.047,cat?.076:.055,.052,cat?.061:.079,cheek);
    if(!far){
      if(!long)for(let j=0;j<(cat?3:1);j++){
        const a:Point=[out,h-.048+j*.008,z+muzzle+.008];
        const b:Point=[s*(width+.092),h-.088+j*.03,z+muzzle+.029];
        g.stroke(a,b,.00157,0xfff4d4,.00034);
      }
      if(!portrait&&(tiger||tabby||fox)){
        g.stroke([s*.041,h+.089,z+.125],[s*width*.707,h+.107,z+.072],.011,black,.002);
        g.stroke([s*width*.586,h+.016,eyez-.007],[s*width*.889,h+.075,z+.07],.008,black,.002);
      }
      if(deer||sheep){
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
    }
  }
  const end=z+muzzle+.019;
  if(!portrait)g.fur(0,h-.026,end,cat?.032:.041,.019,.024,tabby||rabbit?0xc3685d:black);
  if(!portrait&&!far){
    g.fur(-.008,h-.018,end+.02,.009,.004,.005,0xffe7d0,S.Paint,0,-1);
    g.stroke([0,h-.039,end+.006],[0,h-.071,end-.004],.003,0x733b35);
    for(const s of [-1,1])g.stroke([0,h-.071,end-.004],[s*.058,h-.061,end-.017],.0032,0x723632,.0009);
    if(dog){
      g.fur(0,h-.088,end-.024,.046,.031,.021,0x51212a);
      g.fur(0,h-.109,end-.008,.029,.042,.012,pink);
    }
  }
  g.bind(2);
  for(const sign of [-1,1]){
    const a=sign*width*.649,tip=sign*(width+.029);
    const droop=kind==="retriever"||kind==="collie"||sheep;
    if(rabbit||droop||deer){
      const r=deer?.907:droop?-.251:.182;
      const u=droop?tip:a+sign*(deer?.068:.019),v=droop?h-.022:h+(deer?.155:.269);
      g.fur(u,v,z-.028,rabbit?.051:.069,rabbit?.215:.136,.049,skin,face,-sign*r);
      if(!far&&!droop)g.fur(u,v,z+.004,.032,rabbit?.158:.097,.023,pink,S.Paint,-sign*r);
    }else if(tiger){
      g.fur(a,h+.137,z-.047,.068,.064,.046,black);
      g.fur(a,h+.137,z-.02,.049,.049,.041,cream);
    }else{
      const top:Point=[tip,h+(fox?.293:.223),z-.058];
      const base:Point=[a,h+.092,z-.031];
      g.stroke(base,top,.088,fox?0x5b2f29:0xf0d3ba,.004,coat);
      g.stroke([base[0],base[1]+.013,z+.019],[top[0]-.008*sign,top[1]-.03,top[2]+.016],.047,pink,.003);
    }
    g.bind(sign<0?3:4);
    if(portrait)continue;
    const e=eyes*sign,w=tabby?.036:rabbit?.029:.025,iris=tabby?0x6eaa6b:tiger?0xeab341:0x764019;
    g.fur(e,h+.032,eyez,w,w*1.19,.022,black);
    if(!far){
      g.fur(e,h+.032,eyez+.006,w*.878,w*.99,.02,iris);
      g.fur(e,h+.034,eyez+.009,w*(cat?.463:.721),w*.919,.022,0x251524);
      g.fur(e-.006,h+.043,eyez+.032,.007,.008,.005,white,S.Paint,0,-1);
      g.fur(e+.007,h+.026,eyez+.031,.003,.003,.004,cream,S.Paint,0,-1);
    }
    g.bind(27);
  }
  for(let i=0;i<4;i++){
    const [x,top,d]=legAnchor(kind,i);
    const fore=i<2;
    const r=long?.058:rabbit&&!fore?.104:tiger?.11:dog?.086:.072;
    const knee=top*.581,ankle=.059,heel=top*.28;
    const k=d+(fore?-.042:.097),l=d+(fore?.004:-.063);
    // One continuous surface from shoulder to paw. Each joint ring
    // shares skin between two bones to keep the elbows closed.
    const sections=[
      [top+.061,d,.67,0],[top,d,1.12,0],[top-.106,d*.967,fore?1.11:1.37,0],
      [knee+.063,k*.51+d*.49,fore?.907:1.129,.21],[knee,k,.762,.5],
      [knee-.061,k*.66+l*.34,.631,.822],[heel,l,.608,1.51],
      [heel-.048,l*.61+d*.39,.508,1.93],[ankle,d,.524,2.39],[ankle-.023,d+.012,.419,2.84],
    ];
    g.surface(sections.length-1,far?6:12,(u,v)=>{
      const [y,axis,w,j]=sections[Math.round(v*(sections.length-1))];
      const angle=TAU*u,dx=sin(angle),dz=cos(angle);
      const mid=1+.341*(1-smoothstep(v,.246,.51))*(fore?.56:.9);
      const n:Point=[dx,.174*cos(PI*v),dz];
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
