import * as THREE from "three";
import { randomStream,TAU } from "./geometry";
import { noise,smooth } from "./terrain";
import { Loft } from "./loft";
import type {SeaUniforms} from "./marineLife";
import { seaLight } from "./seaLight";

const reefX=-11.922,reefZ=63.17;
const banks=[
  [-14.513,61.931,1.75,1.69],[-13.18,60.117,1.68,1.14],
  [-10.516,60.45,1.71,1.74],[-8.614,62.36,1.61,1.632],
  [-8.418,64.906,1.886,.916],[-12.071,66.925,1.363,1.372],
  [-14.85,65.115,1.94,1.217],[-12.915,63.082,1.24,.642],
  [-10.52,64.233,1.06,.872],[-11.787,61.549,.731,.837],
  [-16.158,62.843,1.723,.762],[-15.873,66.52,1.961,.941],
];
/** Swimming clearance and the render mesh share the same coral heads. */
export function reefFloor(x:number,z:number){
  if(Math.abs(x-reefX)>12||Math.abs(z-reefZ)>10)return -5.395;
  const a=noise(x*.71,z*.81),b=noise(x*1.918,z*1.962);
  let high=0;
  for(const [u,v,r,h] of banks){
    const d=((x-u)**2+(z-v)**2)/(r*r)+.21*(a-.5);
    high=Math.max(high,(1-smooth(.018,1.287,d))*h);
  }
  const shelf=.233*a+.136*b;
  return -5.46+shelf+high*(.722+.29*a+.186*b+.291*(noise(x*5,z*5)-.5));
}

const benthicVertex=/* glsl */`
  uniform float uTime;
  attribute vec4 surface;
  varying vec3 vPos,vNormal;
  varying vec4 vData;
  void main(){
    vec3 p=position;
    if(surface.w>0.){
      float wave=sin(1.31*uTime+p.z*1.08+p.x*.61);
      float drift=.39*sin(2.076*uTime+p.x*4.61+p.y*2.81)+wave;
      p.x+=surface.w*(drift+.4);
      p.z+=surface.w*.481*sin(uTime*1.326+p.x*2.);
    }
    vPos=p;
    vNormal=normal;
    vData=surface;
    gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
  }
`;
const benthicFragment=seaLight+/* glsl */`
  uniform sampler2D sand,rock,sandN,canopy;
  float shelter(vec3 p,vec3 n) {
    vec3 above=subsun();
    float shade=0.;
    // Heights are baked from the actual rock and coral geometry. Ray marching
    // the short distance to the top of the reef also captures small overhangs.
    vec2 uv=(p.xz-vec2(-11.922,63.17))/16.+.5;
    if(max(abs(uv.x-.5),abs(uv.y-.5))>.484)return 1.;
    float occluded=0.;
    for (int i=0;i<9;i++){
      float d=.06+.041*float(i)+.006*float(i*i);
      float h=texture2D(canopy,uv+(.02*n.xz+above.xz*d)/16.).r*4.-5.75;
      occluded=max(occluded,smoothstep(.0,.146,h-(p.y+d*above.y+.045))*(1.-.36*d));
    }
    for(int i=0;i<5;i++){
      float a=float(i)*2.51;
      float h=texture2D(canopy,uv+vec2(sin(a),cos(a))*.014).r*4.-5.75;
      shade+=smoothstep(.025,.38,h-p.y);
    }
    return (1.-.49*occluded)*(1.-shade*.088);
  }
  varying vec3 vPos,vNormal;
  varying vec4 vData;
  void main(){
    vec3 n=normalize(vNormal);
    if(!gl_FrontFacing)n=-n;
    vec3 p=vPos;
    vec3 albedo=vData.xyz;
    vec2 uv=p.xz;
    if(vData.w<-.51){
      float ledge=smoothstep(-5.29,-4.72,p.y+texture2D(uLagoon,.473*uv).g*.29);
      vec3 grains=texture2D(sand,uv*.379).rgb;
      vec3 bump=texture2D(sandN,uv*.381).xzy-.5;
      vec2 q=p.xz+vec2(.386,.514)*p.y;
      vec3 crag=texture2D(rock,q*.437).rgb;
      vec3 bits=texture2D(uLagoon,uv*1.79).rgb;
      vec3 moss=mix(vec3(.126,.218,.087),vec3(.756,.439,.284),bits.g);
      float band=sin(p.z*34.+p.x*12.+.894*sin(p.x*4.)+3.*bits.y);
      n=normalize(n+bump*.286+vec3(.0,.0,.108*band)+ledge*.39*(bits.gbr-.41));
      albedo=mix(grains*vec3(.97,1.04,.94)*(.92+.052*band),
         crag*moss*(1.23+2.*bits.b)+bits.r*.081,ledge);
      albedo*=vData.r;
    } else {
      vec3 freckle=texture2D(uLagoon,2.47*(p.xy+p.z*.58)).rgb;
      float polyps=smoothstep(.18,.36,freckle.r);
      albedo*=.49+freckle.b*.967+polyps*.662;
      albedo+=.043*smoothstep(.7,.841,freckle.g);
      n=normalize(n+(freckle.gbr-.32)*.34);
    }
    vec3 c=litInWater(albedo*shelter(p,n),p,n,.063);
    float edge=length(vPos.xz-vec2(-11.92,63.17));
    // Grazing views lose the small-scale reef in the scattering column.
    float transmission=1.-smoothstep(11.,21.,length(cameraPosition-vec3(-11.92,-3.,63.17)));
    gl_FragColor=vec4(c,cameraPosition.y>-.31?(1.-smoothstep(5.5,11.,edge))*transmission:1.);
  }
`;

function seaGarden(small:boolean){
  const rng=randomStream(5461887);
  const model=new Loft();
  const accent=["#c57842","#c87275","#e6ac51","#667f59","#db8968","#b062aa","#dcb585","#bc5565"];
  const tint=new THREE.Color();
  const p=new THREE.Vector3(),v=new THREE.Vector3();
  const yAxis=new THREE.Vector3(0,1,0);
  const rotation=new THREE.Quaternion();
  function branch(base:THREE.Vector3,dir:THREE.Vector3,r:number,len:number,col:THREE.Color,n:number){
    const axis=dir.clone().normalize();
    rotation.setFromUnitVectors(yAxis,axis);
    const smooth_tip=n===0;
    const crook=(rng()-.5)*.66;
    model.surface(smooth_tip?4:3,small?4:6,(t,q)=>{
      const radius=r*(smooth_tip?(1-t**5):1-.35*t);
      p.set(radius*Math.sin(q*TAU)+crook*t*t*r,len*t,radius*Math.cos(q*TAU))
        .applyQuaternion(rotation).add(base);
      const lum=.43+(n===0?.673:.314)*t;
      const white=smooth_tip?.542*t**4:0;
      model.vertex(p.x,p.y,p.z,col.r*lum+white,col.g*lum+white,col.b*lum+white,0);
    },true);
    if(n===0)return;
    const nodes=n>1?3:2;
    const phase=TAU*rng();
    for(let i=0;i<nodes;i++){
      const at=base.clone().addScaledVector(axis,len*(.412+.525*(i+1)/nodes));
      const angle=phase+TAU*i/nodes;
      const b=axis.clone().multiplyScalar(.546).add(new THREE.Vector3(.792*Math.sin(angle),.474,.792*Math.cos(angle)));
      branch(at,b,r*.572,len*(.611+rng()*.277),col,n-1);
    }
  }
  function fan(x:number,y:number,z:number,r:number,h:number){
    for(let i=0;i<4;i++){
      const phi=i*2.42+rng();
      const a=r*(.36+.18*i);
      const cx=x+.4*r*Math.cos(phi),cz=z+.4*r*Math.sin(phi);
      const attachment=reefFloor(cx,cz)-.093;
      model.surface(4,9,(t,q)=>{
        const radius=h*(.26-.086*t);
        model.vertex(cx+radius*Math.sin(q*TAU),attachment+(y+h*(.35+i*.203)+.014-attachment)*t,
          cz+radius*Math.cos(q*TAU),tint.r*.41,tint.g*.41,tint.b*.41,0);
      },true);
      model.surface(10,small?27:41,(t,q)=>{
        const angle=q*TAU;
        const edge=.944+.078*Math.sin(7*angle+phi)+.036*Math.sin(11*angle+phi);
        const radius=a*t*edge;
        const up=h*(.35+i*.203)+radius*.31+t*.042*Math.cos(phi+3*angle)+.021*t*t*Math.cos(14*angle+phi);
        const light=.629+.351*t+.448*t**9;
        model.vertex(cx+radius*Math.sin(angle),y+up,cz+radius*Math.cos(angle),
          tint.r*light+.166*t**9,tint.g*light+.156*t**9,tint.b*light+.113*t**9,.009*t);
      });
    }
  }
  function sponges(x:number,y:number,z:number,h:number){
    for(let i=0;i<7;i++){
      const dx=h*(rng()-.5)*.72,dz=h*(rng()-.5)*.72;
      const attach=reefFloor(x+dx*.778,z+dz*.651)-.093;
      const a=h*(.67+.413*rng())+Math.max(-h*.151,y-attach)*.26;
      const r=h*(.063+.064*rng());
      model.surface(10,small?9:14,(t,q)=>{
        const edge=Math.min(1,t*1.56);
        const radius=r*(t>.785?(1-t)*2.81:.56+.445*edge)*(1+.071*Math.sin(5*TAU*q+i));
        const depth=(.5+.624*edge)*(1-smooth(.785,1,t)*.823);
        const lum=t>.828?.102:.364+.57*t+.53*smooth(.52,.799,t);
        model.vertex(x+dx*(.778+edge*.772)+radius*Math.sin(TAU*q),
          attach+a*(edge-.087-Math.max(0,t-.771)*1.43+.062*Math.cos(q*TAU*3+i)),z+dz*(.651+edge*.861)+radius*Math.cos(TAU*q),
          tint.r*lum*depth,tint.g*lum*depth,tint.b*lum*depth,.013*edge);
      },true);
    }
  }
  for(const [cx,cz,rad] of banks){
    for(let i=0;i<(small?10:17);i++){
      const phi=i*2.397,r=Math.sqrt(rng())*.861*rad;
      const x=cx+r*Math.cos(phi),z=cz+r*Math.sin(phi);
      const y=reefFloor(x,z)-.061;
      const height=.217+.369*rng();
      tint.set(accent[Math.floor(rng()*accent.length)]);
      if(i%4===0)sponges(x,y,z,height);
      else if(i%4===1)fan(x,y,z,height*.941,height*.64);
      else{
        p.set(x,y,z);
        const base=p.clone();
        branch(base,v.set(rng()-.5,1.52,rng()-.5),height*.125,height*.49,tint,small?2:3);
      }
    }
  }
  // Eelgrass shoots bend from the root. Blade tips share the longer swell and
  // carry a small independent ripple on top.
  for(let i=0;i<(small?119:253);i++){
    const x=reefX+(rng()-.5)*12.227,z=reefZ+(rng()-.5)*9.867;
    if(reefFloor(x,z)>-4.813)continue;
    for(let j=0;j<9;j++){
      const u=x+(rng()-.5)*.484,v=z+(rng()-.5)*.484;
      const height=.146+rng()*.513,width=.011+.012*rng();
      const y=reefFloor(u,v)-.023,phi=j*2.4;
      const dx=(rng()-.5)*.32,dz=(rng()-.5)*.33;
      tint.setRGB(.064+.113*rng(),.185+.187*rng(),.05+.056*rng());
      model.surface(6,3,(t,q)=>{
        const w=width*(1-t**3);
        const lum=.276+t*.856;
        model.vertex(u+t*dx+w*Math.cos(phi+q*TAU),y+height*t,
          v+dz*t+w*Math.sin(phi+q*TAU),tint.r*lum,tint.g*lum,tint.b*lum,.158*t*t);
      },true);
    }
  }
  return model.build();
}

export function reef(uniforms:SeaUniforms,small:boolean,maps:{sand:THREE.Texture;rock:THREE.Texture;sandNormal:THREE.Texture}){
  const n=small?94:158;
  const sand=new THREE.PlaneGeometry(2,2,n,n);
  const pos=sand.attributes.position;
  const data=new Float32Array(pos.count*4);
  const expand=(v:number)=>v*8.94+v**7*17.1;
  for(let i=0;i<pos.count;i++){
    const x=reefX+expand(pos.getX(i)),z=reefZ-expand(pos.getY(i));
    const y=reefFloor(x,z);
    const light=.637+.28*noise(x*1.427,z*1.571)+.213*smooth(-5.09,-3.27,y);
    pos.setXYZ(i,x,y,z);
    data[i*4]=light;data[i*4+3]=-1;
  }
  sand.setAttribute("surface",new THREE.BufferAttribute(data,4));
  sand.computeVertexNormals();
  const plants=seaGarden(small);
  const side=small?256:512;
  const canopy=new Uint8Array(side*side);
  for(let i=0;i<side*side;i++){
    const x=reefX+16*((i%side+.5)/side-.5);
    const z=reefZ+16*((Math.floor(i/side)+.5)/side-.5);
    canopy[i]=Math.max(0,Math.min(255,(reefFloor(x,z)+5.75)*63.75));
  }
  const foliage=plants.attributes.position;
  for(let i=0;i<foliage.count;i++){
    const x=Math.floor(((foliage.getX(i)-reefX)/16+.5)*side);
    const z=Math.floor(((foliage.getZ(i)-reefZ)/16+.5)*side);
    const h=Math.min(255,Math.floor((foliage.getY(i)+5.75)*63.75));
    const j=z*side+x;
    if(x<1||z<1||x>=side-1||z>=side-1)continue;
    canopy[j]=Math.max(canopy[j],h);
    canopy[j+1]=Math.max(canopy[j+1],h-2);
    canopy[j+side]=Math.max(canopy[j+side],h-2);
  }
  const shade=new THREE.DataTexture(canopy,side,side,THREE.RedFormat);
  shade.minFilter=shade.magFilter=THREE.LinearFilter;
  shade.needsUpdate=true;
  const shared=new THREE.ShaderMaterial({
    uniforms:{...uniforms,canopy:{value:shade},sand:{value:maps.sand},rock:{value:maps.rock},sandN:{value:maps.sandNormal}},
    vertexShader:benthicVertex,fragmentShader:benthicFragment,side:THREE.DoubleSide,
  });
  shared.addEventListener("dispose",()=>shade.dispose());
  const reef=new THREE.Group();
  for(const geometry of [sand,plants]){
    const mesh=new THREE.Mesh(geometry,shared);
    mesh.layers.set(9);
    reef.add(mesh);
  }
  reef.visible=false;
  return reef;
}
