import * as T from "three";
import {Forms,Swatch as S,TAU,type Point} from "./forms";
const {smoothstep}=T.MathUtils;
import {fibersGLSL,tones,type Palette} from "./pigment";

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
  attribute float joint,torsoWeight;
  attribute vec4 paint;
  varying vec3 rest;
  varying float tail;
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
    // The scapula follows the rib cage while the lower leg swings.
    if(torsoWeight>0.)local=local*(1.-torsoWeight)+pose[0]*torsoWeight;
    mat4 m=modelMatrix*local;
    rest=position;
    tail=joint>=21.&&joint<=26.?1.-uv.y:0.;
    pt=(m*vec4(position,1.)).xyz;
    n=normalize(mat3(m)*normal);
    ink=paint;
    st=uv;
    gl_Position=projectionMatrix*viewMatrix*vec4(pt,1.);
  }
`;
const fragment=/* glsl */`
  ${tones}
  ${fibersGLSL}
  uniform sampler2D companions,highlands;
  uniform float blink;
  varying vec3 rest;
  varying float tail;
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
    bool rabbit=id==80.,hoof=id==85.||id==86.,fox=id==84.;
    float separation=hoof?.746:rabbit?.678:fox?.466:tiger?.48:cat?.434:.441;
    vec2 e=vec2(x-separation,y-(hoof?.237:rabbit?.137:.157));
    e.y-=e.x*(cat||fox?.236:hoof?-.09:.125);
    float open=1.-smoothstep(.05,.96,blink);
    float w=hoof?.086:rabbit?.098:tiger?.115:cat?.153:.108;
    float h=hoof?.083:rabbit?.145:cat&&!tiger?.134:.076;
    vec2 q=e/vec2(w,.009+h*open);
    float eye=length(q)+abs(q.x*q.y)*(rabbit?.035:.173);
    vec3 iris=cat?(tiger?vec3(.85,.51,.182):vec3(.518,.691,.388)):vec3(.527,.289,.138);
    float aperture=length(q*vec2(cat&&!tiger?1.8:1.,.94));
    vec3 pupil=mix(dark,iris,smoothstep(.51,.72,aperture)*(1.-smoothstep(-.59,.59,q.y)));
    pupil=mix(pupil,vec3(1.),open*oval(q-vec2(-.26,.318),vec2(.149,.176)));
    c=mix(c,dark,.32*(1.-smoothstep(.93,2.12,eye)));
    c=mix(c,dark,fill(eye-1.11-.13*q.y));
    c=mix(c,pupil,fill(eye-.901));
    float nose=cat?-.249:rabbit?-.306:hoof?-.523:-.373;
    float width=rabbit?.073:cat?(tiger?.159:.098):hoof?.176:fox?.117:.169;
    vec2 tip=vec2(x,y-nose);
    float lip=tip.y+(cat?.192:.218);
    float seam=abs(lip+.023*sin(x*11.)-.028*x)-.008;
    float line=max(x-.008,abs(tip.y+.129)-.09);
    c=mix(c,dark,.65*fill(min(line,max(seam,x-(rabbit?.134:cat?.245:.344)))));
    vec2 noseUV=tip/vec2(width+.39*clamp(tip.y,-.085,.085),rabbit?.055:.092);
    vec3 leather=id<77.||rabbit||tiger?vec3(.639,.348,.334):vec3(.169,.14,.162);
    leather+=.119*oval(noseUV-vec2(.15,.51),vec2(.51,.149));
    leather*=1.-.65*oval(noseUV-vec2(.637,.008),vec2(.205,.299));
    c=mix(c,leather,fill(length(noseUV)-1.));
    if(cat||id==77.||fox){
      float spots=min(length(vec2(x-.222,y+.364)),length(vec2(x-.291,y+.326)));
      c=mix(c,dark,.44*fill(spots-.014));
    }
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
      field+=.009*sin(11.*field.yx+rest.x*4.);
      vec2 uv=bird?st:field;
      vec2 p=(cell+.04+.92*(1.-abs(2.*fract(uv*.5)-1.)))/3.;
      vec2 dx=dFdx(uv)*.307,dy=dFdy(uv)*.307;
      vec3 fur=id>=83.?textureGrad(highlands,p,dx,dy).rgb:textureGrad(companions,p,dx,dy).rgb;
      if(bird){
        vec3 plumage=id==81.?vec3(.388,.414,.512):id==82.?vec3(.653,.393,.242):
          id==87.?vec3(.108,.129,.196):vec3(.082,.45,.731);
        fur=mix(plumage,fur,.57);
      }else{
        vec3 ground=id==74.?vec3(.92,.56,.25):id==75.?vec3(.57,.55,.59):
          id==76.?vec3(.91,.73,.56):id==77.?vec3(.91,.51,.225):
          id==78.?vec3(.94,.68,.36):id==79.?vec3(.19,.17,.23):
          id==80.?vec3(.99,.906,.813):id==83.?vec3(.957,.56,.18):
          id==84.?vec3(.893,.388,.147):id==85.?vec3(.97,.886,.758):vec3(.74,.423,.24);
        vec3 faceTone=ground;
        float tile=id==74.?3.:id==75.?4.:id==78.?1.:id==79.?2.:id==85.?5.:0.;
        vec3 fiber=fiberSample(tile,field*.92);
        float detail=id==76.?.74:id==86.?.52:id==80.?.42:id==83.?.18:id==84.?.56:.32;
        if(id<=75.||id==77.||id==78.||id==79.||id==85.)
          ground=mix(ground,fiber,id==77.?.55:.746);
        faceTone=mix(faceTone,ground,.43);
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
        // Colour the end of the tail directly on its tapered rings.
        if(tail>0.){
          float tip=smoothstep(.73,.92,tail);
          if(id==83.)fur=mix(fur,vec3(.166,.124,.153),tip);
          else if(id<78.||id==84.)fur=mix(fur,vec3(.994,.902,.756),tip);
        }
        if(head){
          float front=smoothstep(.08,.414,ink.r);
          vec3 nape=mix(faceTone,fur,.74);
          vec3 muzzle=markings(mix(faceTone,fur,.32),id,st);
          float grain=dot(fur-ground,vec3(.15,.30,.05));
          fur=mix(nape,muzzle*(1.+grain),front);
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
  private torsoWeights:number[]=[];
  constructor(readonly far:boolean){super()}
  bind(id:number,torsoWeight=0){
    while(this.joints.length<this.count){
      this.joints.push(id);
      this.torsoWeights.push(torsoWeight);
    }
  }
  skin(){
    if(this.joints.length!==this.count)throw new Error("Unbound surface");
    const geo=this.geometry();
    geo.setAttribute("joint",new T.Float32BufferAttribute(this.joints,1));
    geo.setAttribute("torsoWeight",new T.Float32BufferAttribute(this.torsoWeights,1));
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
    const steps=this.far?1:4;
    const row=(v:number)=>sectionAt(sections,v);
    this.surface(steps*(sections.length-1),this.far?8:28,(u,v)=>{
      const [z,y,w,h]=row(v);
      const a=TAU*u,p=row(Math.min(1,v+.018)),q=row(Math.max(0,v-.018));
      const nx=sin(a),ny=cos(a);
      const nz=-(nx*nx*(p[2]-q[2])+ny*(p[1]-q[1]+ny*(p[3]-q[3])))/Math.max(.0001,p[0]-q[0]);
      this.vertex([w*nx,y+h*ny,z],[nx,ny,nz],s,tint,1.96*v,1.31*u+.47*v,.953+.047*ny);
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
  const ry=tiger?.167:cat?.143:sheep?.168:deer?.145:rabbit?.136:.139;
  const reach=deer?.142:fox?.148:sheep?.102:rabbit?.031:tiger?.086:cat?.043:.121;
  const nose=cat?-.249:rabbit?-.306:deer||sheep?-.523:-.373;
  const shape=(a:number,b:number):T.Vector3=>{
    const x=sin(a)*cos(b),y=sin(b),d=cos(a)*cos(b),side=Math.abs(x);
    const jaw=smoothstep(-y,.19,.96);
    const width=deer||sheep?.515:fox?.294:tiger?.524:cat?.463:.379;
    const forward=smoothstep(d,.1,.76);
    const muzzle=Math.exp(-((side/width)**2.7)-(((y-nose)/.411)**2));
    const stop=Math.exp(-((x/.257)**2)-((y-.09)/.36)**2);
    const socket=Math.exp(-(((side-.449)/.163)**2)-(((y-.146)/.133)**2));
    const arch=Math.exp(-(((side-.49)/.28)**2)-(((y-.328)/.144)**2));
    const cheek=1+.069*Math.exp(-(((y+.145)/.267)**2))-(cat?.231:.34)*jaw;
    const rise=reach*muzzle+.018*stop+.009*arch-.009*socket;
    return new T.Vector3(x*rx*cheek,h+y*ry,z+rz*d+rise*forward+(cat?.044:.081)*jaw);
  };
  g.surface(g.far?10:32,g.far?18:56,(u,v)=>{
    const a=TAU*(u-.5),b=PI*(v-.5),p=shape(a,b);
    const side=shape(a+.001,b).sub(shape(a-.001,b));
    const up=shape(a,b+.001).sub(shape(a,b-.001));
    const n=v===0||v===1?new T.Vector3(0,2*v-1,0):side.cross(up).normalize();
    g.vertex(p.toArray(),n.toArray(),120+coat,base,sin(a)*cos(b),sin(b),Math.max(0,cos(a)*cos(b)));
  });
}

// The dorsal and ventral rails turn at different rates. The brisket can
// therefore curve up into the throat without a separate intersecting collar.
function trunk(g:AnimalForm,kind:Species){
  const {chest:y,height:h,snout:z,coat,long,sheep,tiger,rabbit,cat,fox}=markings(kind);
  const build=sheep?1.39:tiger?1.16:long?1.1:1;
  const neck=long?.081:fox?.092:rabbit?.099:cat&&!tiger?.103:.116;
  // Back height / depth, underside height / depth, lateral radius.
  const rib=(d:number,c:number,w:number,r:number)=>[c+r*build,d,c-r*build,d,w*build];
  const rails=rabbit?[
    rib(-.425,y-.048,0,0),rib(-.334,y-.03,.155,.164),rib(-.213,y-.017,.207,.215),
    rib(-.082,y-.019,.211,.217),rib(.049,y-.028,.186,.193),
    [y+.164,.134,y-.206,.186,.161],[y+.186,.193,y-.135,.303,.135],
  ]:[
    rib(-.51,y-.021,0,0),rib(-.445,y,.113,.141),rib(-.322,y,.163,.185),
    rib(-.152,y+.019,.153,.157),rib(.021,y-.004,.151,.184),
    [y+.192*build,.135,y-.222*build,.206,.168*build],
    [y+.202*build,.219,y-.184*build,.364,.165*build],
  ];
  const rise=h-y;
  rails.push(
    [y+Math.max(.196*build,rise*.69),rabbit?.224:.285,y-.067,z-.048,neck*1.23],
    [h+.046,z-.147,y+rise*.36,z+.015,neck*1.08],
    [h+.062,z-.082,h-.071,z+.042,neck*.85],
    [h,z,h,z,0],
  );
  const wool=sheep&&!g.far;
  const rows=(rails.length-1)*(g.far?1:wool?6:4);
  const rings=Array.from({length:rows+1},(_,i)=>{
    const f=i*(rails.length-1)/rows,j=Math.min(Math.floor(f),rails.length-2),t=f-j;
    const a=rails[Math.max(0,j-1)],b=rails[j],c=rails[j+1],d=rails[Math.min(rails.length-1,j+2)];
    return b.map((v,k)=>v+.5*t*(c[k]-a[k]+t*(2*a[k]-5*v+4*c[k]-d[k]+t*(3*(v-c[k])+d[k]-a[k]))));
  });
  g.surface(rows,g.far?10:wool?36:28,(u,v)=>{
    const i=Math.round(rows*v),a=u*TAU,x=sin(a),up=cos(a),t=.5+.5*up;
    const [by,bz,fy,fz,r]=rings[i];
    const prev=rings[Math.max(i-1,0)],next=rings[Math.min(i+1,rows)];
    const delta=(k:number)=>next[k]-prev[k];
    const along=new T.Vector3(x*delta(4),delta(2)*(1-t)+delta(0)*t,delta(3)*(1-t)+delta(1)*t);
    const around=new T.Vector3(r*up,-.5*x*(by-fy),-.5*x*(bz-fz));
    const n=i===0||i===rows?new T.Vector3(0,0,i===0?-1:1):along.cross(around).normalize();
    const tufts=wool?sin(9*a+2*sin(17*v))*cos(37*v+sin(5*a))+.42*sin(13*a+23*v):0;
    const loft=wool?(.019+.008*tufts)*smoothstep(r,.082,.19):0;
    g.vertex([x*r+n.x*loft,fy+t*(by-fy)+n.y*loft,fz+t*(bz-fz)+n.z*loft],
      n.toArray(),coat,base,u,v,.964+.036*up+.034*tufts);
    g.bind(smoothstep(v,.53,.803)+smoothstep(v,.81,1));
  });
}

function quadruped(g:AnimalForm,kind:Species){
  const {tabby,cat,tiger,dog,sheep,deer,long,rabbit,coat,height:h,snout:z,chest:y,fox}=markings(kind);
  const far=g.far;
  const face=long?S.Paint:coat;
  const skin=sheep?0xe4bc8b:deer?0xbe7341:base;
  const width=tabby?.155:tiger?.188:rabbit?.139:long?.118:fox?.134:.146;
  const depth=tiger?.185:cat?.151:long?.183:rabbit?.146:.175;
  trunk(g,kind);
  const first=g.count;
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
  g.scaleFrom(first,[0,h,z],rabbit?.93:tiger?.94:long?.96:cat?.86:.89);
  for(let i=0;i<4;i++){
    const [x,top,d]=legAnchor(kind,i);
    const fore=i<2;
    const r=long?.058:rabbit&&!fore?.104:tiger?.11:dog?.086:.072;
    const knee=top*.581,heel=top*.28;
    const k=d+(fore?-.042:.097),l=d+(fore?.004:-.063);
    // Height, forward axis, relative width and joint offset. The sole
    // belongs to the foot bone so that it stays level throughout stance.
    const pad=rabbit?.061:tiger?.084:dog?.067:.055;
    const stride=rabbit?.052:.031;
    const sections:Section[]=[
      [top+.106,d,0,0],[top+.063,d,.72,0],[top,d,1,0],
      [top-.089,d*.967,fore?1.03:1.19,0],
      [knee+.064,k*.56+d*.44,fore?.826:1.06,.17],[knee,k,.71,.5],
      [knee-.057,k*.66+l*.34,.618,.91],[heel+.046,k*.26+l*.74,.562,1.27],
      [heel,l*.84+d*.16,.531,1.56],[heel-.036,l*.6+d*.4,.497,1.83],
    ];
    if(long)sections.push([.059,d,.524,2.39],[.036,d+.012,.419,2.84]);
    else sections.push([.098,T.MathUtils.lerp(l,d,.808),.517,2.16],
      [.076,d+stride*.296,pad*.793/r,2.62],
      [.052,d+stride*.861,pad*.977/r,2.936],[.026,d+stride,pad/r,3],
      [.006,d+stride,pad*.716/r,3],[0,d+stride,0,3]);
    const profile=(v:number)=>{
      const [y,axis,width,bone]=sectionAt(sections,v,true);
      const root=smoothstep(y,top-.195,top+.039);
      const foot=long?0:1-smoothstep(y,.049,.101);
      const breadth=r*width;
      const length=breadth*T.MathUtils.lerp(1+(fore?.23:.47)*root,rabbit?1.95:1.28,foot);
      return {y,axis,bone,root,foot,breadth,length};
    };
    // Share the section and its derivatives around the entire ring.
    const rows=(sections.length-1)*(far?1:2);
    const rings=Array.from({length:rows+1},(_,i)=>{
      const t=i/rows;
      return {section:profile(t),a:profile(Math.max(0,t-.002)),b:profile(Math.min(1,t+.002))};
    });
    g.surface(rows,far?6:20,(u,v)=>{
      const {section,a,b}=rings[Math.round(v*rows)];
      const {y,axis,bone,root,foot,breadth,length}=section;
      const angle=TAU*u,dx=sin(angle),dz=cos(angle);
      const toe=foot*smoothstep(dz,.36,.88)*(1-cos(angle*10))*.5;
      const slope=(dx*dx*(b.breadth-a.breadth)+dz*(b.axis-a.axis+dz*(b.length-a.length)))/Math.max(.00001,a.y-b.y);
      // Match the outer shoulder normal to the flank as the two meet.
      const n:Point=[dx,T.MathUtils.lerp(slope,.32,root),dz*(1-.48*root)];
      const shade=fox?1-.78*(1-smoothstep(y,.143,.31)):1-.105*toe;
      g.vertex([x+dx*breadth,y,axis+dz*length*(1-.068*toe)],n,face,skin,u,1-v,shade);
      g.bind(5+4*i+bone,root);
    });
    if(long){
      g.fur(x,.049,d+.031,.042,.049,.074,0x40303a,S.Paint,0,far?-1:1);
      g.bind(8+4*i);
    }
  }
  const chain=tailJoints(kind);
  const rings=far?6:36;
  g.surface(rings,far?6:12,(u,v)=>{
    const t=v*6;
    const thickness=rabbit?.074:long?.063-.036*v:fox||dog?.059+.032*sin(v*PI)-.021*v:.037-.017*v;
    const radius=thickness*Math.sqrt(1-smoothstep(v,.78,1));
    const a=u*TAU;
    const q:Point=[sin(a)*radius,chain[0][1]+cos(a)*radius,T.MathUtils.lerp(chain[0][2],chain[6][2],v)];
    g.vertex(q,[sin(a),cos(a),-.09-.87*smoothstep(v,.81,1)],coat,base,u,1-v);
    g.bind(21+T.MathUtils.clamp(t-.5,0,5));
  });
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
  // A swept throat widens into the breast and turns with the skull.
  const profile:Section[]=[
    [.194,.088,.064,.058],[.241,.1,.096,.103],[.284,.118,.099,.112],
    [.339,.142,.102,.107],[.389,.144,.085,.093],[.428,.14,.048,.056],[.438,.139,0,0],
  ];
  g.surface(g.far?6:18,g.far?10:24,(u,v)=>{
    const [y,z,w,h]=sectionAt(profile,v);
    const a=TAU*u;
    g.vertex([w*sin(a),y,z+h*cos(a)],[sin(a),5*(y-.318)+smoothstep(y,.375,.438),cos(a)],coat,base,u,v);
    g.bind(2,1-smoothstep(y,.232,.326));
  });
  g.stroke([0,.331,.225],[0,.312,raven?.41:.328],.043,beak,.002);
  if(!g.far){
    g.stroke([0,.314,.219],[0,.309,raven?.404:.321],.03,black,.001);
    if(!raven&&!pigeon)for(const side of [-1,1])g.fur(.089*side,.337,.158,.014,.027,.046,cream);
  }
  g.bind(2);
  for(let side of [-1,1]){
    g.fur(.091*side,.351,.176,.015,.017,.018,black,S.Paint,0,1);
    if(!g.far)g.fur(.104*side,.357,.181,.004,.004,.004,white,S.Paint,0,-1);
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
