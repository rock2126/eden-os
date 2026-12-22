import * as T from "three";
import {Forms,Swatch as S,TAU,type Point} from "./forms";
import {sightLine,tones,type Palette} from "./pigment";
import {plantedTrunks} from "../treeCollision";

const {sin,cos,PI}=Math;
const white=0xffffff;
const bark=0x866044;

// All vertices are defined in tree-local metres. Lobes and leaf ribs have
// fixed world orientations, so an orbit reveals the other side of the crown.
function patch(g:Forms,m:number,n:number,at:(u:number,v:number)=>void){
  const start=g.count;
  for(let j=0;j<=n;j++)for(let i=0;i<=m;i++){
    at(i/m,j/n);
    if(!i||!j)continue;
    const k=start+j*(m+1)+i;
    g.tri(k-m-2,k-m-1,k);g.tri(k-m-2,k,k-1);
  }
}

function palm(g:Forms){
  const axis=(v:number):Point=>[.115*v*v,.811*v,-.042*v*v+.025*sin(PI*v)];
  patch(g,9,17,(u,v)=>{
    const a=TAU*u,[x,y,z]=axis(v);
    const r=.024-.012*v+.005*v**7+.012*(1-v)**9+.0017*cos(v*39);
    g.vertex([x+r*cos(a),y,z+r*sin(a)],[cos(a),.02,sin(a)],0,0xa68565,u,v,.757+.218*v);
  });
  const [x,y,z]=axis(1);
  for(let i=0;i<17;i++){
    const a=i*2.399963;
    const tier=i%3,tall=tier===0;
    const len=(tall?.264:.397)+.038*sin(i*1.76);
    const climb=[.389,.284,.111][tier],fall=[.26,.343,.362][tier];
    patch(g,3,9,(u,v)=>{
      const cross=2*u-1;
      const bend=(.082+.011*sin(i*4))*(.706+.294*sin(PI*v));
      const side=bend*cross;
      const away=len*v+.009*sin(i)*sin(PI*v);
      const down=.028*cross*cross*(.81+.19*sin(PI*v));
      const height=climb*v-fall*v*v-down+.011*cross*sin(4.6*v+i);
      g.vertex([x+cos(a)*away-sin(a)*side,y+height,z+sin(a)*away+cos(a)*side],
        [(2*fall*v-climb)*cos(a)-cross*.28*sin(a),.507,(2*fall*v-climb)*sin(a)+cross*.28*cos(a)],
        tier+1,white,v,u,.773+.218*v+.096*sin(i));
    });
  }
  for(let i=0;i<5;i++){
    const a=TAU*i/5;
    g.tube([x,y,z],[x+.042*cos(a),y-.047,z+.042*sin(a)],.012,0x806132,.019,6,0);
  }
}

function bough(g:Forms,base:Point,tip:Point,r:number){
  const mid:Point=[.52*base[0]+.48*tip[0],.52*base[1]+.48*tip[1]-.023,.52*base[2]+.48*tip[2]];
  g.tube(base,mid,r,bark,r*.65,6,0,false);
  g.tube(mid,tip,r*.65,bark,r*.19,5,0,false);
}

function leaves(g:Forms,tile:number,a:number,tip:Point,width:number,h:number,tilt:number,seed:number){
  const {abs}=Math;
  const dx=cos(a),dz=sin(a);
  patch(g,4,3,(u,v)=>{
    const s=(u-.5)*2,t=(v-.5)*2;
    const across=width*s,up=h*t;
    const bow=(1-s*s)*(.89-.41*t*t)*width*.37;
    const pad=bow-up*sin(tilt)+.008*sin(seed+u*4);
    const y=up*cos(tilt)+.41*bow+.042*s*sin(seed*.813);
    const facing=.649+.19*(1-abs(t));
    g.vertex([tip[0]+dx*pad-dz*across,tip[1]+y,tip[2]+dz*pad+dx*across],
      [dx*facing-dz*s*.451,.313+sin(tilt)+t*.666,dz*facing+dx*s*.451],
      4+tile,white,seed%2?u:1-u,v,.79+.188*v+.064*cos(seed*3.37));
  });
}

function cedar(g:Forms){
  g.post(0,-.019,0,.021,.96,bark,.004,9,0);
  for(let j=0;j<7;j++){
    const n=6-Math.floor(.5*j);
    const d=.153*(1-j*.115);
    for(let k=0;k<n;k++){
      const a=TAU*k/n+2.4*j;
      const y=.267+.106*j+.017*sin(4*k+j);
      const tip:Point=[d*cos(a),y,d*sin(a)];
      g.tube([0,y+.046,0],tip,.006,bark,.0014,4,0,false);
      leaves(g,2,a,tip,.171*(1-j*.102),.125-j*.007,.337+j*.079,k+j);
    }
  }
  for(let i=0;i<3;i++)leaves(g,2,i*TAU/3,[0,.932,0],.046,.079,.13,i);
}

function broadleaf(g:Forms,blossom:boolean){
  const tile=blossom?1:0;
  g.tube([0,-.024,0],[0,.254,.019],.037,bark,.026,10,0,false);
  g.tube([0,.251,.019],[-.027,.547,.013],.026,bark,.017,9,0,false);
  g.tube([-.027,.534,.013],[.02,.812,-.023],.017,bark,.006,7,0,false);
  for(let i=0;i<6;i++){
    const a=i*2.399963;
    g.tube([.074*cos(a),-.009,.074*sin(a)],[0,.132,.012],.012,0x6c503d,.021,5,0,false);
  }
  for(let i=0;i<17;i++){
    const a=i*2.399963;
    const key=i%3;
    const base:Point=key===2?[-.022,.494,.014]:[0,.23+.063*key,.018];
    const reach=[.277,.226,.116][key]*(.91+.123*sin(3.738*i));
    const height=[.514,.663,.805][key]+.046*sin(i*1.36);
    const tip:Point=[reach*cos(a),height,reach*sin(a)];
    bough(g,base,tip,key===2?.012:.0168);
    leaves(g,tile,a,tip,.25-key*.012,.189+.023*sin(i*.736),.21+key*.348,i);
    const bud:Point=[tip[0]-.058*cos(a),height+.083,tip[2]-.041*sin(a)];
    leaves(g,tile,a+.912,bud,.194,.153,.838,i+5);
  }
  for(let k=0;k<4;k++)leaves(g,tile,k*PI*.5,[.018,.874,-.017],.196,.146,1.027,k);
}

export const volumeTypes=[S.Palm,S.Shade,S.Pine,S.Cherry,S.Citrus] as const;
export type VolumeType=typeof volumeTypes[number];
export function treeShape(type:VolumeType){
  const g=new Forms();
  if(type===S.Palm)palm(g);
  else if(type===S.Pine)cedar(g);
  else if(type===S.Citrus){
    g.post(0,-.014,0,.041,.526,bark,.022,7,0);
    for(let i=0;i<7;i++){
      const a=TAU*i/7;
      const tip:Point=[.219*cos(a),.443+.233*(i%2),.219*sin(a)];
      bough(g,[0,.239,0],tip,.021);
      leaves(g,3,a,tip,.283,.312,.428,i);
    }
  }else broadleaf(g,type===S.Cherry);
  return g.geometry();
}

const vertex=/* glsl */`
  ${sightLine}
  attribute vec4 paint;
  varying vec4 ink;
  varying vec2 st;
  varying vec3 point,n;
  varying float weight;
  uniform float time,rain;
  void main(){
    vec3 base=instanceMatrix[3].xyz;
    float h=length(instanceMatrix[1].xyz);
    float seed=dot(base.xz,vec2(.27,.51));
    vec3 p=position;
    float d=distance(cameraPosition,base+vec3(0.,.42*h,0.));
    float end=clamp(6.78*h,12.,54.);
    weight=(1.-smoothstep(.735*end,end,d))*canopyVisibility(base,h);
    if(weight<=.001){
      gl_Position=vec4(2.,2.,2.,1.);
      return;
    }
    if(paint.w>.5){
      float tip=paint.w<3.5?uv.x:uv.y;
      float sway=sin(time*1.45+seed+2.18*p.x)+.295*sin(time*3.1+seed*5.1+3.1*p.z);
      float amount=(.011+.019*rain)*tip*tip;
      p+=vec3(sway,.614*cos(time*2.44+seed+5.*p.z),.406*sway)*amount;
    }
    point=(modelMatrix*instanceMatrix*vec4(p,1.)).xyz;
    n=normalize(mat3(modelMatrix*instanceMatrix)*normal);
    st=uv;
    ink=vec4(paint.rgb*(.936+.088*sin(seed)+.091*p.y),paint.w);
    gl_Position=projectionMatrix*viewMatrix*vec4(point,1.);
  }
`;
const fragment=/* glsl */`
  ${tones}
  uniform sampler2D treetops,fronds;
  varying vec4 ink;
  varying vec2 st;
  varying vec3 point,n;
  varying float weight;
  void main(){
    vec3 c=ink.rgb;
    float shade=dot(normalize(n),sunward);
    float alpha=1.;
    if(ink.a<.5){
      float ridge=sin(st.y*85.+sin(st.x*17.))*.038;
      c*=(.722+.313*smoothstep(-.45,.13,shade)+ridge)*vec3(.914,.893,.916);
    }else{
      vec4 leaf;
      if(ink.a<3.5){
        leaf=texture2D(fronds,vec2(.008+st.x*.987,(3.-ink.a+.036+.928*st.y)/3.));
      }else{
        float tile=ink.a-4.;
        vec2 cell=vec2(mod(tile,2.),1.-floor(tile*.5));
        leaf=texture2D(treetops,(cell+.018+.964*st)*.5);
      }
      float light=smoothstep(-.361,.51,shade);
      c*=leaf.rgb*mix(vec3(.722,.813,.904),vec3(1.112,1.076,1.003),light);
      c+=vec3(.053,.061,.027)*smoothstep(.438,.912,leaf.g)*light;
      float aa=clamp(.51*fwidth(leaf.a),.011,.242);
      alpha=smoothstep(.393-aa,.393+aa,leaf.a);
    }
    alpha*=weight;
    #ifdef ALPHA_TO_COVERAGE
      if(alpha<=0.)discard;
    #else
      float threshold=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005838))));
      if(alpha<1.-threshold)discard;
      alpha=1.;
    #endif
    gl_FragColor=vec4(distanceTint(hour(c),length(cameraPosition-point)),alpha);
  }
`;

// Share one mesh per species across the city. Only nearby, visible roots
// are submitted. Remote trees stay in the existing low-cost district batch.
export function makeGroves(art:Palette){
  const group=new T.Group(),cameraMatrix=new T.Matrix4(),frustum=new T.Frustum();
  const bounds=new T.Sphere(),turn=new T.Quaternion(),yAxis=new T.Vector3(0,1,0);
  const scale=new T.Vector3(),origin=new T.Vector3(),matrix=new T.Matrix4();
  const material=new T.ShaderMaterial({vertexShader:vertex,fragmentShader:fragment,uniforms:art.u,
    name:"Eden / foliage",side:T.DoubleSide,toneMapped:false});
  material.alphaToCoverage=art.solid.alphaToCoverage;
  const batches=new Map<number,T.InstancedMesh>();
  for(const type of volumeTypes){
    const m=new T.InstancedMesh(treeShape(type),material,512);
    m.name="grove/"+type;
    m.count=0;m.frustumCulled=false;m.raycast=()=>{};
    m.instanceMatrix.setUsage(T.DynamicDrawUsage);
    batches.set(type,m);
    group.add(m);
  }
  return {group,update(camera:T.Camera){
    camera.updateMatrixWorld();
    frustum.setFromProjectionMatrix(cameraMatrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
    for(const b of batches.values())b.count=0;
    for(const sites of plantedTrunks)for(const site of sites){
      if(site.species==null)continue;
      const {x,y,z,height:h}=site;
      const radius=T.MathUtils.clamp(h*6.78,12,54);
      const dx=x-camera.position.x,dz=z-camera.position.z;
      if(dx*dx+dz*dz>=radius*radius)continue;
      bounds.center.set(x,y+.42*h,z);
      if(bounds.center.distanceToSquared(camera.position)>=radius*radius)continue;
      bounds.radius=.857*h;
      if(!frustum.intersectsSphere(bounds))continue;
      const m=batches.get(site.species);
      if(!m||m.count>=m.instanceMatrix.count)continue;
      const bearing=sin(12.9898*x+78.233*z);
      origin.set(x,y,z);
      turn.setFromAxisAngle(yAxis,PI*bearing);
      scale.set(h*(1+.062*bearing),h,h*(1+.062*bearing));
      m.setMatrixAt(m.count++,matrix.compose(origin,turn,scale));
    }
    for(const m of batches.values()){
      m.visible=m.count>0;
      if(m.visible){
        m.instanceMatrix.clearUpdateRanges();
        m.instanceMatrix.addUpdateRange(0,m.count*16);
        m.instanceMatrix.needsUpdate=true;
      }
    }
  },dispose(){
    material.dispose();
    for(const m of batches.values()){m.geometry.dispose();m.dispose()}
  }};
}
