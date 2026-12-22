import * as T from "three";
import {Forms,Swatch as S,TAU,type Point} from "./forms";
const {smoothstep}=T.MathUtils;
import {fibersGLSL,tones,type Palette} from "./pigment";

export const coats={
  tabby:S.Ginger,silver:S.Silver,calico:S.Calico,shiba:S.Shiba,retriever:S.Golden,collie:S.Collie,
  rabbit:S.Rabbit,tiger:S.Tiger,fox:S.Fox,goat:S.Goat,sheep:S.Wool,deer:S.Deer,
  pigeon:S.Pigeon,sparrow:S.Sparrow,raven:S.Raven,bluebird:S.Bluebird,
};
export type Species=keyof typeof coats;
export function markings(kind:Species){
  const tabby=kind==="tabby"||kind==="silver"||kind==="calico",tiger=kind==="tiger";
  const cat=tabby||tiger,fox=kind==="fox",dog=kind==="shiba"||kind==="retriever"||kind==="collie";
  const rabbit=kind==="rabbit",sheep=kind==="sheep",deer=kind==="deer";
  const bird=kind==="pigeon"||kind==="sparrow"||kind==="raven"||kind==="bluebird";
  const goat=kind==="goat",long=deer||sheep||goat;
  const lift=deer?.269:goat?.118:sheep?.117:0;
  const chest=.57+lift;
  const height=chest+(deer?.462:goat?.321:sheep?.224:tiger?.049:cat?.164:rabbit?.186:.206);
  const snout=deer?.544:rabbit?.374:tiger?.696:cat?.476:.496;
  return {goat,tabby,tiger,cat,fox,dog,rabbit,sheep,deer,bird,long,lift,chest,height,snout,coat:coats[kind]};
}
export const jointCount=28;

// One indexed mesh per animal. The small pose palette is independent of
// the art atlases and does not require a skeleton texture or a mixer.
const vertex=/* glsl */`
  attribute float joint,torsoWeight;
  attribute vec4 paint;
  varying vec3 rest;
  varying float tail,limb;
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
    limb=joint>=5.&&joint<=20.?1.-torsoWeight:0.;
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
  uniform float blink;
  uniform sampler2D companions,highlands,tigerMap,muzzles,animalFaces,profiles;
  // Use the nine straight-on paintings in the order in which they were
  // drawn. Project the eyes and muzzle separately to fit the actual skull.
  vec3 paintedFace(float id,vec2 p,vec3 base,float front){
    bool feline=id<77.;
    float i=id==83.?0.:id==84.?1.:id==85.?2.:id-71.;
    float eyes=i==0.?.323:i==1.?.411:i==2.?.333:feline?.376:i==7.?.273:.303;
    float nose=i==0.?.728:i==1.?.788:i==2.?.718:feline?.642:i==8.?.721:.669;
    float cx=i==0.||i==3.?.516:i==2.?.514:.501;
    float eyeY=i==2.?.181:.154;
    float noseY=i==2.?-.526:feline?-.249:i==0.?-.32:-.373;
    float v=eyes+(eyeY-p.y)*(nose-eyes)/(eyeY-noseY);
    if(p.y>eyeY)v=eyes*(1.-1.12*(p.y-eyeY));
    if(p.y<noseY)v=nose+(noseY-p.y)*(.98-nose)/(1.+noseY);
    float u=p.x*(i==2.?.444:feline?.592:i==0.?.56:.542);
    float line=v-eyes;
    float corner=abs(u)-(i==2.?.29:i==1.?.222:.244);
    float lid=blink*(1.-smoothstep(.084,.134,abs(corner)));
    v+=lid*(1.-smoothstep(.04,.136,abs(line)))*(line<0.?-.098:.098);
    vec2 cell=vec2(mod(i,3.),2.-floor(i/3.));
    vec3 paint=texture2D(animalFaces,(cell+clamp(vec2(cx+u,1.-v),.017,.983))/3.).rgb;
    paint=mix(paint,vec3(.117,.072,.061),lid*(1.-smoothstep(.003,.015,abs(line-.01+2.*corner*corner))));
    float mask=smoothstep(.13,.53,front)*(1.-smoothstep(.396,.488,abs(u)));
    return mix(base,paint,mask);
  }
  // The side illustrations are UV references, never quads. Only sample
  // fur on the body side of the painted neck, clear of the drawn face.
  vec3 flank(float id,vec3 rest,float phase,vec3 base){
    bool tiger=id==83.;
    vec2 uv=tiger?vec2(.521+.482*rest.z,.469-.49*rest.y):
                  vec2(.552+.419*rest.z,.975-.464*rest.y);
    float weight=smoothstep(.19,.37,rest.y)*(1.-smoothstep(.392,.573,rest.z));
    if(phase>.006){
      uv=tiger?vec2(.241-.214*phase,.17+.272*phase):
        vec2(.38-.314*phase,.663+.206*phase+.374*(rest.y-.621));
      weight=.849;
    }
    vec4 profile=texture2D(profiles,clamp(vec2(uv.x,1.-uv.y),.003,.997));
    return mix(base,profile.rgb,.879*weight*smoothstep(.352,.96,profile.a));
  }
  // Follow the illustration's knee, hock and toe instead of continuing
  // the belly UVs down the leg. Both sides share the unobscured limbs.
  vec3 legCoat(float id,vec3 rest,float angle,vec3 base){
    bool front=rest.z>0.,tiger=id==83.;
    float h=rest.y;
    float heel=smoothstep(.12,.37,h),toe=1.-smoothstep(.021,.093,h);
    float x,w,v;
    if(tiger){
      x=front?.747:mix(.231,.314,heel);
      x+=toe*(front?.022:.017);
      w=front?.023+.033*heel:.022+.046*heel;
      w+=toe*.012;
      v=.476-.49*h;
    }else{
      x=front?.718:.389+.039*smoothstep(.242,.386,h);
      x+=toe*(front?.017:.019);
      w=front?.021+.012*heel:.011+.016*smoothstep(.24,.41,h);
      w+=toe*.007;
      v=.979-.464*h;
    }
    vec4 sampleCoat=texture2D(profiles,vec2(x+w*cos(6.2831853*angle),1.-v));
    float painted=smoothstep(.27,.954,sampleCoat.a);
    if(!tiger)base=mix(vec3(.264,.169,.142),base,smoothstep(.26,.39,h));
    vec3 fur=mix(base,sampleCoat.rgb,painted);
    return fur*mix(.71,1.,smoothstep(.003,.076,h));
  }
  // Register each tile at its eye line and nose. Compress the outer
  // cheek towards the temples; the nape keeps its own coat coordinates.
  vec3 petFace(float id,vec2 p,vec3 coat,float front){
    bool cat=id<77.,rabbit=id==80.,deer=id==86.;
    float i=id==84.?7.:deer?8.:id-74.;
    vec2 cell=vec2(mod(i,3.),2.-floor(i/3.));
    float eyes=cat?.35:id==78.?.254:.286;
    float nose=cat?.63:deer?.719:rabbit?.658:id==84.?.713:.643;
    float y0=deer?.233:.154,y1=cat?-.249:deer?-.523:rabbit?-.306:-.373;
    float v=eyes+(y0-p.y)*(nose-eyes)/(y0-y1);
    if(p.y>y0)v=eyes-(p.y-y0)*eyes*1.09;
    if(p.y<y1)v=nose+(y1-p.y)*(.98-nose)/(1.+y1);
    float u=p.x*(deer?.458:rabbit?.496:cat?.623:.575);
    float d=v-eyes;
    float lid=blink*(1.-smoothstep(.09,.15,abs(abs(u)-(deer||rabbit?.335:.26))));
    v+=lid*(1.-smoothstep(.04,.139,abs(d)))*(d<0.?-.103:.103);
    vec2 tile=vec2(.5+u,1.-v);
    vec3 face=texture2D(muzzles,(cell+clamp(tile,.015,.985))/3.).rgb;
    face=mix(face,vec3(.133,.092,.078),lid*(1.-smoothstep(.005,.014,abs(d))));
    float mask=smoothstep(.13,.49,front)*(1.-smoothstep(.411,.49,abs(u)));
    return mix(coat,face,mask);
  }
  // Landmarks on the 1536 x 1024 model sheet. Project in the rest pose,
  // keeping paws, ears and the back of the skull out of the eye region.
  vec3 bengal(vec2 pixel){
    return texture2D(tigerMap,vec2(pixel.x/1536.,1.-pixel.y/1024.)).rgb;
  }
  vec3 tigerFace(vec2 p,float forward){
    float x=abs(p.x),y=p.y;
    float row=696.-(y-.157)*(y>.157?195.:y<-.32?182.:306.);
    if(y<-.32)row=842.-(y+.32)*153.;
    // Compress the iris under the upper lid without rotating the cheek.
    float lid=blink*(1.-smoothstep(.10,.22,abs(x-.398)));
    float dy=row-696.;
    row+=lid*(1.-smoothstep(8.,38.,abs(dy)))*(dy<0.?-24.:24.);
    vec3 face=bengal(vec2(417.+p.x*(173.+35.*x),row));
    face=mix(face,vec3(.13,.093,.075),lid*(1.-smoothstep(1.,4.,abs(dy))));
    vec3 side=bengal(vec2(1035.+forward*228.+21.*y,718.-y*101.));
    return mix(side,face,smoothstep(.04,.59,forward));
  }
  vec3 tigerBody(vec3 p,float tailPhase){
    float h=p.y;
    float z=p.z;
    float u=797.+z*481.+49.*abs(p.x);
    float v=338.-h*348.+10.*sin(23.*z+5.*h);
    vec3 flank=bengal(vec2(u,v));
    float bib=1.-smoothstep(.33,.455,h+.18*abs(p.x));
    flank=mix(flank,vec3(.975,.851,.696),bib*.88);
    // Branching stripes taper into the pale underside. A separate
    // cross-grain pattern runs around the hocks and tail.
    // Let the bars break on the inner leg and fork along the calf.
    float phase=h*52.+z*11.+1.22*sin(27.*z+8.*h)+abs(p.x)*12.;
    float band=sin(phase+.19*sin(63.*z-13.*h));
    float taper=smoothstep(.057,.152,abs(p.x))*(.65+.35*sin(z*39.+h*17.));
    vec3 ink=vec3(.207,.144,.117);
    float stripe=smoothstep(.92-.61*taper,1.05-.38*taper,band)*smoothstep(.16,.325,h)*taper;
    vec3 leg=mix(vec3(.986,.866,.682),vec3(.859,.514,.232),smoothstep(.08,.35,h));
    leg=mix(leg,ink,stripe*(z<0.?.91:.58));
    float belly=smoothstep(.345,.533,h+.14*abs(p.x));
    vec3 body=mix(leg,flank,belly);
    if(z<-.525)body=mix(body,bengal(vec2(542.+p.x*308.,v)),smoothstep(.525,.646,-z));
    if(tailPhase>0.){
      float ring=sin(41.*tailPhase+5.*tailPhase*tailPhase+18.*p.x+.63*sin(39.*tailPhase+18.*p.y));
      body=mix(vec3(.87,.539,.248),ink,max(smoothstep(.16,.48,ring),smoothstep(.89,.96,tailPhase)));
    }
    return body;
  }
  varying vec3 rest;
  varying float tail,limb;
  varying vec4 ink;
  varying vec2 st;
  varying vec3 n,pt;
  // Ink widths track screen pixels even on the distant mesh.
  float fill(float d){
    float w=max(.003,fwidth(d)*.55);
    return 1.-smoothstep(-w,w,d);
  }
  float oval(vec2 p,vec2 radius){return fill(length(p/radius)-1.);}
  vec3 flockFace(vec3 c,vec2 p){
    vec2 q=vec2(abs(p.x),p.y);
    c=mix(c,vec3(.931,.804,.668),smoothstep(.14,.56,-q.y));
    vec2 e=q-vec2(.676,.181);
    e.y+=.12*e.x;
    c*=1.-.26*oval(e,vec2(.163,.119));
    float h=.009+.074*(1.-blink);
    c=mix(c,vec3(.26,.163,.089),oval(e,vec2(.113,h)));
    c=mix(c,vec3(.072,.049,.046),oval(e,vec2(.084,h*.45)));
    c+=.76*(1.-blink)*oval(e-vec2(.04,.028),vec2(.016));
    vec2 tip=q-vec2(.119,-.528);
    tip.y+=.63*tip.x;
    c=mix(c,vec3(.221,.145,.124),oval(tip,vec2(.066,.036)));
    float lip=abs(q.y+.713-.31*q.x)-.012;
    return mix(c,vec3(.245,.151,.143),fill(max(lip,q.x-.239)));
  }
  void main(){
    float swatch=floor(ink.w+.5);
    bool head=swatch>=120.;
    float id=head?swatch-120.:swatch;
    vec3 c=head?vec3(1.):ink.rgb;
    if(id>=74.){
      bool goat=id==${S.Goat}.;
      if(goat)id=85.;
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
        if(id==77.||id==78.||id==74.||id==83.){
          float chest=smoothstep(.298,.415,rest.z-.81*abs(rest.x))*(1.-smoothstep(.554,.681,rest.y));
          float belly=1.-smoothstep(.32,.497,rest.y+.43*abs(rest.x));
          float socks=1.-smoothstep(.127,.154,rest.y+.022*sin(34.*rest.z));
          ground=mix(ground,vec3(1.,.909,.769),max(socks,max(chest,.87*belly)));
        }
        fur=goat?mix(vec3(.804,.636,.437),fiberSample(1.,field*1.32),.45):mix(ground,fur,detail);
        // Colour the end of the tail directly on its tapered rings.
        if(tail>0.){
          float tip=smoothstep(.73,.92,tail);
          if(id==83.)fur=mix(fur,vec3(.166,.124,.153),tip);
          else if(id<78.||id==84.)fur=mix(fur,vec3(.994,.902,.756),tip);
        }
        if(head&&id!=83.){
          vec3 nape=mix(faceTone,fur,.74);
          if(goat)fur=mix(nape,flockFace(nape,st),smoothstep(.08,.414,ink.r));
          else if(id==80.||id==86.)fur=petFace(id,st,nape,ink.r);
          else fur=paintedFace(id,st,nape,ink.r);
        }
      }
      if(id==83.){
        float forward=2.*ink.r-1.;
        fur=head?mix(tigerBody(rest,0.),paintedFace(id,st,tigerFace(st,forward),forward),
          smoothstep(-.65,.02,forward)):tigerBody(rest,tail);
      }
      if(!head&&(id==83.||id==84.)){
        fur=flank(id,rest,tail,fur);
        if(limb>0.)fur=mix(fur,legCoat(id,rest,st.x,fur),limb);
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
    const m=this.far?6:detail===1?20:detail===-1?6:10;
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
  return [(tiger?.105:sheep?.117:rabbit?.11:.095)*side,chest+(fore?0:.013),
    (fore?1:-1)*(tiger?(fore?.377:.428):rabbit?.189:fore?.299:.309)];
}
export function tailJoints(kind:Species){
  const {chest,dog,tabby,fox,rabbit,sheep,deer,tiger}=markings(kind);
  const length=rabbit?.096:kind==="goat"?.171:sheep||deer?.23:fox?.847:tiger?1.014:tabby?.73:.56;
  const base=rabbit?-.253:tiger?-.549:-.422;
  return Array.from({length:7},(_,i):Point=>[0,chest+.052,base-length*i/6]);
}

// The same rings carry the brow, nose, chin and occiput. The UV pair
// records face coordinates and the red channel selects the front hemisphere.
function skull(g:AnimalForm,kind:Species,rx:number,rz:number,condition:number){
  const {cat,tiger,sheep,fox,deer,rabbit,long,height:h,snout:z,coat}=markings(kind);
  const ry=tiger?.167:cat?.143:sheep?.168:deer?.145:rabbit?.136:.139;
  const reach=deer?.142:fox?.148:sheep?.102:rabbit?.031:tiger?.037:cat?.017:kind==="shiba"?.089:kind==="collie"?.109:.115;
  const nose=cat?-.249:rabbit?-.306:long?-.523:-.373;
  const shape=(a:number,b:number):T.Vector3=>{
    const x=sin(a)*cos(b),y=sin(b),d=cos(a)*cos(b),side=Math.abs(x);
    const jaw=smoothstep(-y,.19,.96);
    const width=long?.515:fox?.294:tiger?.524:cat?.463:kind==="collie"?.448:.379;
    const forward=smoothstep(d,.1,.76);
    const muzzle=Math.exp(-((side/width)**2.7)-(((y-nose)/.411)**2));
    const stop=Math.exp(-((x/.257)**2)-((y-.09)/.36)**2);
    const socket=Math.exp(-(((side-.449)/.163)**2)-(((y-.146)/.133)**2));
    const arch=Math.exp(-(((side-.49)/.28)**2)-(((y-.328)/.144)**2));
    const cheek=1+(.069+.081*condition)*Math.exp(-(((y+.145)/.267)**2))-(cat?.231:.34)*jaw;
    const rise=reach*muzzle+.018*stop+.009*arch-.009*socket;
    if(tiger){
      const whisker=Math.exp(-(((side-.265)/.255)**2)-(((y+.44)/.244)**2));
      return new T.Vector3(x*rx*(cheek+.22*whisker+.056*forward),h+y*ry,
        z+rz*d+forward*(rise+.023*whisker+.005*stop)+.051*jaw);
    }
    if(cat||fox||kind==="shiba"||kind==="collie"||kind==="retriever"){
      const pad=Math.exp(-(((side-(cat?.216:.18))/.258)**2)-(((y-nose+.131)/.238)**2));
      const jowl=kind==="retriever"?.079:cat?.027:.058;
      return new T.Vector3(x*rx*(cheek+.139*pad),h+y*ry,z+rz*d+
        forward*(rise+pad*jowl)+jaw*(cat?.034:.104));
    }
    return new T.Vector3(x*rx*cheek,h+y*ry,z+rz*d+rise*forward+(cat?.044:.081)*jaw);
  };
  g.surface(g.far?10:32,g.far?18:56,(u,v)=>{
    const a=TAU*(u-.5),b=PI*(v-.5),p=shape(a,b);
    const side=shape(a+.001,b).sub(shape(a-.001,b));
    const up=shape(a,b+.001).sub(shape(a,b-.001));
    const n=v===0||v===1?new T.Vector3(0,2*v-1,0):side.cross(up).normalize();
    g.vertex(p.toArray(),n.toArray(),120+coat,base,sin(a)*cos(b),sin(b),tiger?.5+.5*cos(a)*cos(b):Math.max(0,cos(a)*cos(b)));
  });
}

// The dorsal and ventral rails turn at different rates. The brisket can
// therefore curve up into the throat without a separate intersecting collar.
function trunk(g:AnimalForm,kind:Species,condition:number){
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
  if(tiger){
    // Long low thorax, tucked waist and raised scapular ridge.
    rails.splice(0,rails.length,
      [.566,-.644,.566,-.644,0],[.727,-.578,.429,-.565,.128],
      [.793,-.434,.367,-.431,.179],[.777,-.264,.406,-.271,.159],
      [.756,-.067,.359,-.073,.166],[.757,.155,.315,.171,.183],
      [.793,.322,.315,.346,.186],[.811,.425,.369,.471,.164],
      [.786,.522,.447,.552,.154],[.744,.616,.495,.646,.136],
      [h,z,h,z,0]);
  }
  // Keep the attachment rings at the tail and nape fixed. Most of
  // the extra volume sits below the ribs and around the flanks.
  for(const row of rails){
    const k=condition*smoothstep(row[4],.035,.131)*Math.exp(-(((row[1]+.045)/.308)**2));
    row[4]*=1+.266*k;
    row[2]-=.082*k;
    row[0]+=.017*k;
  }
  const wool=sheep&&!g.far;
  const rows=(rails.length-1)*(g.far?1:wool?6:4);
  const rings=Array.from({length:rows+1},(_,i)=>{
    const f=i*(rails.length-1)/rows,j=Math.min(Math.floor(f),rails.length-2),t=f-j;
    const a=rails[Math.max(0,j-1)],b=rails[j],c=rails[j+1],d=rails[Math.min(rails.length-1,j+2)];
    return b.map((v,k)=>v+.5*t*(c[k]-a[k]+t*(2*a[k]-5*v+4*c[k]-d[k]+t*(3*(v-c[k])+d[k]-a[k]))));
  });
  function flankNormal(i:number,x:number,up:number,t:number){
    const [by,bz,fy,fz,r]=rings[i];
    const prev=rings[i-1],next=rings[i+1];
    const delta=(k:number)=>next[k]-prev[k];
    const along=new T.Vector3(x*delta(4),delta(2)*(1-t)+delta(0)*t,delta(3)*(1-t)+delta(1)*t);
    const around=new T.Vector3(r*up,-.5*x*(by-fy),-.5*x*(bz-fz));
    return along.cross(around).normalize();
  }
  g.surface(rows,g.far?10:wool?36:28,(u,v)=>{
    const i=Math.round(rows*v),a=u*TAU,x=sin(a),up=cos(a),t=.5+.5*up;
    const [by,bz,fy,fz,r]=rings[i];
    const n=i===0||i===rows?new T.Vector3(0,0,i===0?-1:1):flankNormal(i,x,up,t);
    const tufts=wool?sin(9*a+2*sin(17*v))*cos(37*v+sin(5*a))+.42*sin(13*a+23*v):0;
    const loft=wool?(.019+.008*tufts)*smoothstep(r,.082,.19):0;
    g.vertex([x*r+n.x*loft,fy+t*(by-fy)+n.y*loft,fz+t*(bz-fz)+n.z*loft],
      n.toArray(),coat,base,u,v,.964+.036*up+.034*tufts);
    g.bind(smoothstep(v,.53,.803)+smoothstep(v,.81,1));
  });
  // Sample the actual rib cage near the limb seam. Only the top of
  // each leg needs these normals, computed once when building the mesh.
  return (p:Point,n:Point,weight:number)=>{
    let best=.095**2;
    let closest=0,side=0,height=0;
    for(let i=1;i<rows;i++){
      const [by,bz,fy,fz,r]=rings[i];
      if(r<.03||by<=fy)continue;
      const up=T.MathUtils.clamp(2*(p[1]-fy)/(by-fy)-1,-1,1);
      const x=Math.sign(p[0])*Math.sqrt(1-up*up),t=.5+.5*up;
      const dist=(p[0]-x*r)**2+(p[1]-fy-t*(by-fy))**2+(p[2]-fz-t*(bz-fz))**2;
      if(dist>=best)continue;
      best=dist;
      closest=i;side=x;height=up;
    }
    if(closest){
      const flank=flankNormal(closest,side,height,.5+.5*height).toArray();
      const w=weight*(1-smoothstep(best,.0003,.095**2));
      for(let k=0;k<3;k++)n[k]+=w*(flank[k]-n[k]);
    }
  };
}

function quadruped(g:AnimalForm,kind:Species,condition:number){
  const {goat,tabby,cat,tiger,dog,sheep,deer,long,rabbit,coat,height:h,snout:z,chest:y,fox}=markings(kind);
  const far=g.far;
  const face=long&&!goat?S.Paint:coat;
  const skin=goat?base:sheep?0xe4bc8b:deer?0xbe7341:base;
  const width=(tabby?.151:tiger?.195:rabbit?.139:long?.118:fox?.134:.146)*(1+.088*condition);
  const depth=tiger?.158:cat?.117:long?.183:rabbit?.146:.175;
  const blendFlank=trunk(g,kind,condition);
  const first=g.count;
  skull(g,kind,width,depth,condition);
  if(goat){
    for(const s of [-1,1]){
      const horn=(t:number):Point=>[s*(.065+t*.073),h+.096+.313*t-.107*t*t,z-.038-.211*t*t];
      for(let j=0;j<6;j++)g.stroke(horn(j/6),horn((j+1)/6),.034-j*.005,0x70564a,.029-j*.005);
    }
    g.stroke([0,h-.093,z+.142],[0,h-.261,z+.105],.051,0x795643,.006);
  }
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
    if(rabbit||droop||deer||goat){
      const r=goat?1.24:deer?.907:droop?-.251:.182;
      const u=droop?tip-sign*.019:a+sign*(long?.068:.019),v=droop?h+.014:h+(goat?.087:deer?.155:.269);
      g.fur(u,v,z-.028,rabbit?.051:droop?.048:.069,rabbit?.215:droop?.144:.127,droop?.071:.049,skin,face,-sign*r,1);
      if(!far&&!droop)g.fur(u,v,z+.004,.032,rabbit?.158:.097,.023,pink,S.Paint,-sign*r,1);
    }else if(tiger){
      g.fur(a,h+.134,z-.064,.059,.066,.036,0x482b21,S.Paint,-sign*.326,1);
      if(!far)g.fur(a,h+.139,z-.091,.029,.032,.016,cream,S.Paint,-sign*.326,1);
      g.fur(a,h+.134,z-.046,.043,.047,.026,0xe9bc93,S.Paint,-sign*.326,1);
    }else{
      // Cupped pinna with a recessed inner fold and a rounded apex.
      g.surface(far?5:14,far?8:24,(u,v)=>{
        const a=TAU*u,x=sin(a),d=cos(a);
        const r=Math.sqrt(1-v)*(.081-(fox?.021:.039)*v);
        const fold=smoothstep(d,.65,.92)*smoothstep(v,.09,.3)*(1-smoothstep(v,.77,.96));
        const outer=fox?0x663d39:kind==="silver"?0x948899:0xd57939;
        const color=new T.Color().setHex(outer,T.NoColorSpace).lerp(new T.Color().setHex(0xf4ac96,T.NoColorSpace),fold);
        g.vertex([sign*(width*(.48+.31*v)+r*x),h+.061+(fox?.183:.162)*v,z-.025-.02*v+r*(d*.74-.38*fold)],
          [sign*x,.39,d],S.Paint,color.getHex(T.NoColorSpace),u,v);
      });
    }
    g.bind(sign<0?3:4);
  }
  g.scaleFrom(first,[0,h,z],rabbit?.93:tiger?.94:long?.96:cat?.86:.89);
  for(let i=0;i<4;i++){
    const [x,top,d]=legAnchor(kind,i);
    const fore=i<2;
    const r=long?.058:rabbit&&!fore?.104:tiger?.104:dog?.086:fox?.065:.072;
    const knee=top*.581,heel=top*.28;
    const k=d+(fore?-.042:.097),l=d+(fore?.004:-.063);
    // Height, forward axis, relative width and joint offset. The sole
    // belongs to the foot bone so that it stays level throughout stance.
    const pad=rabbit?.061:tiger?.074:dog?.067:fox?.047:.055;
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
      // Carry the haunch down the rear thigh and flare the wrist
      // before the toes. Leave the pad and planted sole unchanged.
      const thigh=smoothstep(y,knee-.087,knee+.065)*(1-smoothstep(y,top-.082,top+.013));
      const wrist=Math.exp(-(((y-heel)/.053)**2));
      const muscle=long?1:1+(fore?.075:.232)*thigh+(fore?.128:.17)*wrist;
      const breadth=r*width*muscle*(1+condition*.143*smoothstep(y,.098,top));
      const length=breadth*T.MathUtils.lerp(1+(fore?.23:.47)*root,rabbit?1.95:1.28,foot);
      // Ease into each hinge so the tangent is continuous where
      // the active pair of joint matrices changes.
      const start=Math.floor(bone),weight=bone-start;
      const eased=start+smoothstep(weight,0,1);
      return {y,axis,bone:eased,root,foot,breadth,length};
    };
    // Share the section and its derivatives around the entire ring.
    const rows=(sections.length-1)*(far?1:3);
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
      const shade=1-(fox?.27:tiger?.21:.105)*toe;
      const p:Point=[x+dx*breadth,y,axis+dz*length*(1-.068*toe)];
      if(root>0&&!far)blendFlank(p,n,root);
      g.vertex(p,n,face,skin,u,1-v,shade);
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
    const thickness=tiger?.053-.022*v:rabbit?.074:long?.063-.036*v:fox?.055+.073*sin(v*PI)-.016*v:dog?.059+.032*sin(v*PI)-.021*v:.037-.017*v;
    const radius=thickness*Math.sqrt(1-smoothstep(v,.78,1));
    const a=u*TAU;
    const q:Point=[sin(a)*radius,chain[0][1]+cos(a)*radius,T.MathUtils.lerp(chain[0][2],chain[6][2],v)];
    g.vertex(q,[sin(a),cos(a),-.09-.87*smoothstep(v,.81,1)],coat,base,u,1-v);
    g.bind(21+T.MathUtils.clamp(t-.5,0,5));
  });
}

// A shared spanwise skin crosses both wing hinges. Each feather follows
// the skeleton along its full vane, even when the wrist is flexed.
function wing(g:AnimalForm,kind:Species,side:number){
  const bone=side<0?5:8;
  const coat=coats[kind];
  const primary=kind==="bluebird"?0x214d82:kind==="raven"?0x23223a:kind==="pigeon"?0x53516e:0x704435;
  function vertex(t:number,u:number,loft:number,shade:number,feather=false){
    const x=.058+.614*t;
    const sweep=.097-.031*t-.187*t*t;
    const chord=(.269+.044*sin(PI*t))*(1-.87*smoothstep(t,.66,1.035));
    const y=.267+.032*sin(u*PI)-.04*u-.039*t*t+loft;
    const z=sweep-chord*u;
    g.vertex([side*x,y,z],[side*(.12*t-.02),1,.11-.36*cos(PI*u)],
      feather?S.Paint:coat,feather?primary:base,t*.973,.088+.823*u,shade);
    g.bind(bone+smoothstep(x,.16,.296)+smoothstep(x,.369,.527));
  }
  g.surface(g.far?3:9,g.far?9:31,(t,u)=>{
    vertex(t,u*(g.far?1:.852),0,1-.217*u);
  });
  if(!g.far){
    for(let i=0;i<13;i++){
      const t=(i+.5)/13;
      const start=t*.843;
      const end=t+.047*sin(t*PI);
      const length=1.018+.133*smoothstep(t,.471,.72)-.119*smoothstep(t,.87,1);
      g.surface(8,6,(u,v)=>{
        const across=2*u-1;
        const width=.059*Math.sqrt(1-smoothstep(v,.71,1));
        const span=T.MathUtils.lerp(start,end,v)+across*width;
        vertex(span,.607+v*(length-.607),.003+.005*(1-across*across),
          .74+.304*(1-across*across)+.072*v,true);
      });
    }
  }
}

function bird(g:AnimalForm,kind:Species){
  const coat=coats[kind],raven=kind==="raven",blue=kind==="bluebird",pigeon=kind==="pigeon";
  const beak=raven?0x242534:pigeon?0x824143:0xd48326;
  const belly=raven?0x252744:blue?0xffbc55:pigeon?0xb7b7cc:0xffebc6;
  const feet=pigeon?0xcd7065:0x554338;
  g.torso([[-.303,.226,.004,.008],[-.204,.231,.074,.074],[-.044,.233,.125,.112],
    [.097,.241,.117,.129],[.166,.247,.061,.077],[.192,.263,.002,.006]],coat,base);
  g.fur(0,.207,.071,.118,.113,.119,belly,S.Paint,0,1);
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
    if(!raven&&!pigeon)for(const side of [-1,1])g.fur(.089*side,.346,.17,.014,.018,.028,blue?0x6394b4:cream);
  }
  g.bind(2);
  for(let side of [-1,1]){
    g.fur(.091*side,.351,.176,.016,.019,.019,black,S.Paint,0,1);
    if(!g.far)g.fur(.105*side,.358,.181,.005,.005,.005,white,S.Paint,0,-1);
    g.bind(27);
    const sideId=side>0?1:0;
    wing(g,kind,side);
    g.stroke([side*.042,.194,.006],[side*.05,.017,.051],.01,feet,.006);
    for(const vx of [-1,0,1])g.stroke([side*.05,.016,.051],[side*.05+vx*.032,.006,.108],.007,feet,.002);
    g.bind(11+sideId);
  }
  for(let i=-3;i<=3;i++){
    g.surface(g.far?3:8,g.far?2:5,(u,v)=>{
      const w=(2*u-1)*.036*Math.sqrt(1-smoothstep(v,.851,1));
      g.vertex([w+i*(.01+.022*v),.237+.029*v-.003*Math.abs(i)-w*w*4,
        -.167-(.329-.014*Math.abs(i))*v],[w*8,1,.097],coat,base,.5+.071*i+.081*u,.35+.65*v,.873+.11*v);
    });
  }
  g.bind(21);
}

const physique:Partial<Record<Species,number>>={shiba:.77,retriever:.34,collie:-.91,tabby:.64,calico:-.56,silver:.12};
export function animalMesh(kind:Species,far=false,condition=physique[kind]??0){
  const shape=new AnimalForm(far);
  if(markings(kind).bird)bird(shape,kind);
  else quadruped(shape,kind,T.MathUtils.clamp(condition,-1,1));
  return shape.skin();
}
