import {silhouette} from "./silhouette";
import {pillowContact} from "../pillowContact";
import {skinResponse} from "../skinResponse";
import {tieMotion} from "../ponytail";
import * as T from "three";
import {clone} from "three/examples/jsm/utils/SkeletonUtils.js";
import type {ResidentAppearance} from "@eden/shared";
import type {Uniform} from "../DockGear";
import {createGait} from "../residentMotion";
import {eyeFrame} from "../eyeContact";
import {fitCuffs} from "../footPlant";
import {expression} from "../expression";
import {fabricMotion,coastVertex,type Visitor} from "../coastMotion";
import {cutNumber,type Duty} from "../duty";
import {Forms,Swatch as S,type Point} from "./forms";
import {tones,type Palette} from "./pigment";
import {features,skinTones} from "./casting";
import {eyeY,eyeZ,spacing,sculpt,ponytail,jawProfile,hairCells,type Headwear} from "./head";

const bodyVertex=/* glsl */`
  #include <common>
  #include <skinning_pars_vertex>
  uniform mat4 uBind;
  uniform vec3 uForm;
  uniform vec4 uLag;
  varying vec2 st;
  varying vec3 n,point,rest;
  void main(){
    st=uv;
    rest=(uBind*vec4(position,1.)).xyz;
    #include <beginnormal_vertex>
    #include <skinbase_vertex>
    #include <skinnormal_vertex>
    #include <begin_vertex>
    #ifdef COAST
      ${coastVertex}
    #endif
    #include <skinning_vertex>
    n=normalize(mat3(modelMatrix)*objectNormal);
    point=(modelMatrix*vec4(transformed,1.)).xyz;
    gl_Position=projectionMatrix*viewMatrix*vec4(point,1.);
  }
`;
const headVertex=/* glsl */`
  attribute vec4 paint;
  varying vec4 ink;
  varying float front;
  varying vec2 st;
  varying vec3 n,point,rest;
  void main(){
    ink=paint;
    front=normal.z;
    rest=position;
    st=uv;
    n=normalize(mat3(modelMatrix)*normal);
    point=(modelMatrix*vec4(position,1.)).xyz;
    gl_Position=projectionMatrix*viewMatrix*vec4(point,1.);
  }
`;
const common=/* glsl */`
  ${tones}
  uniform sampler2D costume,locks,wardrobe;
  varying vec2 st;
  varying vec3 n,point,rest;
  vec3 swatch(sampler2D sheet,float i,vec2 coords){
    vec2 pos=vec2(mod(i,3.),2.-floor(i/3.));
    return textureGrad(sheet,(pos+.026+.948*fract(coords))/3.,dFdx(coords)/3.,dFdy(coords)/3.).rgb;
  }
  vec3 cloth(float i,vec2 coords){return swatch(costume,i,coords);}
  vec4 lightInk(vec3 color,float softness){
    vec3 norm=normalize(n);
    float lum=dot(norm,normalize(vec3(.578,.719,.432)));
    float lit=.68+.115*smoothstep(-.75,-.19,lum)+.171*smoothstep(-.087,.018,lum)+.084*max(0.,lum);
    float rim=abs(dot(norm,normalize(cameraPosition-point)));
    vec3 rgb=mix(color*lit+vec3(.019,.023,.049)*max(0.,1.-lit),color,softness);
    rgb=mix(vec3(.115,.073,.153),rgb,.68+.32*smoothstep(.016,.227,rim));
    return vec4(distanceTint(hour(rgb),length(cameraPosition-point)),1.);
  }
`;
const bodyFragment=/* glsl */`
  ${common}
  uniform vec3 skin,dye,trim;
  uniform vec4 effort;
  uniform float pattern,role,kit,athlete,variation;
  void main(){
    vec3 color=skin;
    if(st.y>=.666666){
      float band=smoothstep(.011,.018,abs(rest.y-.132));
      color=mix(trim,vec3(1.,.987,.944),.71+.29*band);
      if(rest.y<.026)color=mix(vec3(.363,.301,.312),color,.56);
      float cuffs=smoothstep(.16,.165,rest.y)*(1.-smoothstep(.169,.174,rest.y));
      float edge=1.-smoothstep(.001,.003,abs(rest.y-.031));
      color=mix(color,dye,.68*cuffs+.39*edge);
      float lace=1.-smoothstep(.16,.32,abs(fract(52.*rest.z)-.5));
      color*=1.-.127*lace*smoothstep(.05,.091,rest.z)*(1.-smoothstep(.107,.132,rest.y));
    }else if(st.x>=.5){
      bool lower=rest.y<.904-.021*cos(rest.x*24.)&&kit<.5;
      if(kit>.5)lower=st.y>.333333;
      vec2 p=vec2(st.x*2.-1.,1.-st.y*3.);
      float cell=lower?1.:pattern;
      vec3 film=cloth(cell,p);
      color=lower?trim*(.746+film.b*.514):dye*(.61+.544*film.g);
      if(!lower&&cell>=6.)color=mix(film,color,.362);
      vec2 seamUV=vec2(.5+rest.x*1.61,lower?(rest.y-.356)*1.96:(rest.y-.842)*1.647);
      float panel=lower?4.:3.;
      if(athlete>.5)panel=lower?(athlete>1.5?3.:2.):athlete-1.;
      else if(role==11.||role==12.)panel=8.;
      else if(role==10.)panel=7.;
      else if(role==1.)panel=6.;
      vec3 thread=swatch(wardrobe,panel,seamUV);
      if(athlete>.5){
        color=mix(color,thread,lower?.693:.534);
        if(lower&&athlete<1.5)color*=.87;
        if(!lower&&athlete>1.5)color*=vec3(.779,.904,.958);
        if(!lower){
          float sleeve=smoothstep(.204,.223,abs(rest.x));
          float cuff=1.-smoothstep(.003,.009,abs(rest.y-.94+.827*abs(rest.x)-.483));
          color=mix(color,trim,sleeve*cuff*.46);
        }
      }else if(role==11.||role==12.)color=mix(color,thread,.64);
      else if(role==10.||role==1.)color=mix(color,thread,.53);
      else color*=.837+thread.g*(lower?.318:.22);
      float seam=1.-smoothstep(.001,.004,abs(rest.y-.91));
      color*=1.-.27*seam;
      color*=.91+.121*variation;
      // Collar, placket and waist details stay in rest-pose coordinates.
      if(role==11.||role==12.){
        float top=smoothstep(1.055,1.151,rest.y)*smoothstep(.046,.083,rest.z);
        float lapel=abs(abs(rest.x)-.43*(rest.y-1.036));
        color=mix(color,vec3(.13,.161,.223),top*(1.-smoothstep(.011,.018,lapel))*.832);
        color=mix(color,vec3(.972,.95,.878),top*(1.-smoothstep(.001,.016,abs(rest.x)-.318*(rest.y-1.148))));
      }
      if(role>0.){
        bool apron=role==2.||role==3.||role==4.||role==5.||role==7.||role==8.;
        if(role==1.)color=mix(color,vec3(.966,.819,.806),.531);
        if(apron&&rest.z>-.055&&abs(rest.x)<.19&&rest.y>.713&&rest.y<1.238){
          color=mix(vec3(.144,.36,.415),dye,.36)*(.691+film.b*.472);
          if(abs(rest.y-.968)<.02)color=trim;
        }
        if(!lower&&role==6.)color=vec3(.88,.97,.985)*(.63+.39*film.g);
        if(!lower&&role==20.)color=cloth(7.,vec2(rest.x*2.+.5,rest.y*1.78));
        if(!lower&&role==21.)color=cloth(8.,vec2(rest.x*1.7,rest.y*1.95));
      }
      #ifdef COAST
        color=mix(dye,trim,.245*film.g);
      #endif
    }
    color*=1.-effort.z*.146;
    gl_FragColor=lightInk(color,.159);
  }
`;
const headFragment=/* glsl */`
  ${common}
  uniform sampler2D portrait;
  uniform vec2 cell;
  uniform vec4 feature,mood;
  uniform float halfSpan,blink,speech,hairSample,complexion;
  uniform vec2 look;
  uniform vec3 hair;
  uniform vec4 effort;
  varying vec4 ink;
  varying float front;
  void main(){
    float part=floor(ink.w+.5);
    vec3 c=ink.rgb;
    if(part==1.){
      float x=st.x-feature.x;
      float eye=st.y-feature.y;
      float lid=abs(x)-halfSpan;
      float mouth=st.y-feature.z;
      vec2 p=st;
      float corner=clamp(abs(x)*11.,0.,1.);
      float lips=(1.-smoothstep(.032,.063,abs(mouth)))*(1.-smoothstep(.07,.14,abs(x)));
      p.y+=lips*(mood.x-.17)*(corner*corner-.137)*.042;
      // Gaze and a fine eyelid line in cell space, independent of head turn.
      float nearEye=(1.-smoothstep(.026,.062,abs(eye)))*(1.-smoothstep(.036,.081,abs(lid)));
      p.x-=nearEye*look.x*.071;
      p.y+=nearEye*look.y*.061;
      p.y+=mood.y*.041*(1.-smoothstep(.019,.048,abs(eye+.079)))*(1.-smoothstep(.038,.13,abs(lid)));
      vec3 tex=texture2D(portrait,(cell+clamp(vec2(p.x,1.-p.y),.012,.988))*.25).rgb;
      // The highlight stays on the corneal bulge, just off the iris.
      vec2 glint=vec2((abs(p.x-feature.x)-halfSpan)+.011*sign(x),p.y-feature.y+.012);
      tex=mix(tex,vec3(1.,.986,.932),nearEye*(1.-smoothstep(.003,.007,length(glint)))*.63);
      tex*=vec3(1.,.987,.976)*(.961+.064*complexion);
      float lidArea=length(vec2(lid/.074,eye/mix(.055,.076,smoothstep(.115,.12,halfSpan))));
      float fold=smoothstep(-.05,.12,eye+.04+.012*(1.-mood.z));
      float closure=blink*(1.-smoothstep(.802,1.26,lidArea));
      tex=mix(tex,c*mix(vec3(.91,.842,.793),vec3(1.023,.988,.973),fold),closure);
      tex=mix(tex,vec3(.17,.104,.114),closure*(1.-smoothstep(.002,.009,abs(eye-.01+lid*lid*4.6))));
      float open=clamp(speech,0.,1.);
      float gap=length(vec2(x/.056,(mouth-.009)/(open*.035+.001)));
      tex=mix(tex,vec3(.433,.107,.172),smoothstep(.07,.21,open)*(1.-smoothstep(.863,1.022,gap)));
      // Use only the interior of the portrait. Its painted jaw, ears and
      // background would draw a second profile across the real 3D cheek.
      float eyeBand=smoothstep(.045,.08,rest.y)*(1.-smoothstep(.114,.151,rest.y));
      float width=mix(.19,.64,smoothstep(-.012,.035,rest.y))+.27*eyeBand;
      float side=1.-smoothstep(width-.18,width,abs(x)/feature.w);
      float face=side*smoothstep(.38,.68,front)*smoothstep(-.008,.012,rest.y)
                     *(1.-smoothstep(.12,.149,rest.y));
      c=mix(c,tex,face);
      float blush=exp(-233.*((abs(x)-.125)*(abs(x)-.125)+(eye-.077)*(eye-.077)));
      c+=vec3(.084,-.055,-.037)*effort.x*blush;
      gl_FragColor=lightInk(c,.708);
      return;
    }else if(part>=3.&&part<6.){
      vec3 sampleHair=swatch(locks,hairSample,vec2(st.x,1.-st.y));
      c=mix(mix(c,sampleHair,.856),hair,hairSample>6.5?.034:.134);
      c*=.892+.116*smoothstep(.014,.143,rest.y);
    }else if(part==6.){
      c*=.827+.28*cloth(0.,st).g;
    }
    gl_FragColor=lightInk(c,.137);
  }
`;
const rgb=(hex:number|string)=>{
  const h=typeof hex==="string"?parseInt(hex.replace("#",""),16):hex;
  return new T.Vector3((h>>16)/255,((h>>8)&255)/255,(h&255)/255);
};
let tail:T.BufferGeometry|undefined;
export function figure(source:T.Group,art:Palette,look:ResidentAppearance,face:number,type:string,visitor?:Visitor,uniform?:Uniform,athlete=false,featured=athlete){
  const root=clone(source);
  const jaw=jawProfile(face,look,featured);
  const body=root.getObjectByName("Citizen") as T.SkinnedMesh;
  const low=root.getObjectByName("Distant") as T.SkinnedMesh;
  low.removeFromParent();
  fitCuffs(low);
  const full=body.geometry;
  const bones=body.skeleton;
  const head=bones.getBoneByName("Head")!,hips=bones.getBoneByName("Hips")!;
  const right=bones.getBoneByName("RightHand")!,left=bones.getBoneByName("LeftHand")!;
  const motion=visitor?fabricMotion(body,visitor):undefined;
  hips.updateWorldMatrix(true,false);
  const rest=hips.matrixWorld.clone().multiply(bones.boneInverses[bones.bones.indexOf(hips)]).multiply(body.bindMatrix);
  const response=skinResponse(look.seed,athlete);
  const speech={value:0},emotions=expression(look.seed);
  const gait=createGait(body,look.seed,speech,motion?.sway);
  const vision=eyeFrame(body,head,{origin:new T.Vector3(0,eyeY,eyeZ),span:spacing});
  const suit=uniform==="quay"?20:uniform?21:0;
  const role={value:suit};
  const pattern=athlete||visitor?0:look.pattern===2?6:look.pattern===3?8:look.pattern?2:0;
  const kit=type==="mei"||type==="shawn";
  const color=rgb(look.outfit),trim=rgb(look.accent);
  if(!athlete&&!visitor){color.lerp(rgb(0xffeee5),.17);trim.lerp(rgb(0x293452),.594)}
  const thread=new T.ShaderMaterial({vertexShader:bodyVertex,fragmentShader:bodyFragment,uniforms:{
    ...art.u,effort:{value:response.state},uBind:{value:rest},uLag:{value:motion?.offset??new T.Vector4()},uForm:{value:motion?.shape??new T.Vector3()},
    role,kit:{value:Number(kit)},athlete:{value:featured?face===0?1:2:0},variation:{value:look.complexion},skin:{value:rgb(skinTones[face])},dye:{value:color},trim:{value:trim},pattern:{value:pattern},
  },defines:visitor?{COAST:1}:{},side:T.DoubleSide,toneMapped:false});
  body.material=thread;
  body.frustumCulled=false;
  const [cx,eyes,lips,,half,span]=features[face];
  const portrait=new T.ShaderMaterial({vertexShader:headVertex,fragmentShader:headFragment,uniforms:{
    ...art.u,effort:{value:response.state},portrait:face<16?art.u.portraits:art.u.neighbors,
    hairSample:{value:hairCells[face]},complexion:{value:look.complexion},
    cell:{value:new T.Vector2(face%4,3-Math.floor((face%16)/4))},feature:{value:new T.Vector4(cx,eyes,lips,half)},
    halfSpan:{value:span},mood:{value:emotions.values},blink:emotions.blink,speech,look:{value:emotions.eyes},hair:{value:rgb(look.hair)}
  },side:T.DoubleSide,toneMapped:false});
  const hat:Headwear=uniform==="quay"?"hardhat":uniform?"captain":athlete&&type==="mei"?"visor":"none";
  const skull=new T.Mesh(sculpt(face,hat,false,jaw),portrait);
  head.add(skull);
  const pillow=pillowContact(body,skull.geometry);
  const shadow=silhouette(root,low,head,art);
  const bands:T.Mesh[]=[];
  if(athlete){
    // Anchor wrist tape to the actual forearm axis. It moves with the
    // forearm, leaving the hand free to turn the racket or take the ball.
    for(const side of ["Left","Right"]){
      const joint=bones.getBoneByName(side+"ForeArm")!;
      const wrist=bones.getBoneByName(side+"Hand")!;
      const at=(u:number):Point=>wrist.position.clone().multiplyScalar(u).toArray();
      const band=new Forms();
      band.tube(at(.678),at(.898),.0391,0xfffcf4,.034,14,S.Fabric);
      const edge=face===0?0xb68fbe:0x18535d;
      for(const u of [.696,.846])band.tube(at(u),at(u+.024),u<.8?.03962:.0361,edge,u<.8?.03929:.03586,14,S.Paint,false);
      const accessory=band.mesh(art.solid,"网球护腕");
      bands.push(accessory);
      joint.add(accessory);
    }
  }
  const tie=face===0?tieMotion(head):undefined;
  const pony=face===0?new T.Mesh(tail??=ponytail(),portrait):undefined;
  if(pony){pony.position.set(0,.157,-.077);head.add(pony)}
  const kid=[10,11,14,15].includes(face);
  const size=kid?1.142:1;
  head.scale.set(look.headWidth*size*(featured&&face===4?1.064:1),look.headHeight*size,size);
  const build=kid?.877:1;
  root.scale.set(look.width*build,look.height,athlete?1:build*(.969+.006*((look.seed>>>15)%12)));
  root.updateMatrixWorld(true);
  const headY=head.getWorldPosition(new T.Vector3()).y+eyeY*root.scale.y*head.scale.y;
  function animate(d2:number,time:number,dt:number,speed:number,duty:Duty="everyday"){
    const near=d2<630;
    role.value=suit||(duty==="office"?11:duty==="case"?12:cutNumber[duty]);
    body.geometry=near?full:low.geometry;
    const workHat=hat!=="none"?hat:duty==="site"?"hardhat":duty==="garden"?"garden":
      duty==="kitchen"?"kitchen":duty==="skipper"?"captain":"none";
    skull.geometry=sculpt(face,workHat,!near,jaw);
    for(const band of bands)band.visible=near;
    motion?.update(dt);
    if(pony&&tie){
      tie.advance(dt,d2);
      pony.visible=near;
      pony.rotation.x=.08+Math.min(.32,speed*.101)-.364*tie.bend.z;
      pony.rotation.z=-.34*head.rotation.y+.428*tie.bend.x;
    }
  }
  function dispose(){
    thread.dispose();portrait.dispose();shadow.dispose();
    for(const band of bands)band.geometry.dispose();
    bones.dispose();
    if(low.skeleton!==bones)low.skeleton.dispose();
  }
  return {root,body,head,hips,left,right,gait,speech,vision,emotions,animate,headY,dispose,pillow,response,shadow};
}
export type Figure=ReturnType<typeof figure>;
