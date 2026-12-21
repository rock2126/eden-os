import * as THREE from "three";
import { randomStream, TAU } from "./geometry";
import { fishGeometry } from "./fish";
import { seaLight } from "./seaLight";
import type { SeaUniforms } from "./marineLife";
import { fishingTrip } from "./seamanship";
import { reefFloor } from "./reef";

const fishVertex=/* glsl */`
  uniform float uTime;
  attribute vec4 surface;
  attribute vec3 swim;
  varying vec3 vNormal,vWorld,vBody;
  varying vec4 vData;
  varying float tint;
  void main(){
    vec3 p=position,n=normal;
    // A travelling body wave with a much stiffer head than tail. The caudal
    // fin counter-rotates near the end of each beat.
    float k=.5-p.z;
    float phase=swim.x-5.7*k;
    float magnitude=.025+.172*k*k*k;
    float tail=smoothstep(.704,.94,k);
    float s=sin(phase);
    float turn=.97*k*sin(phase+1.57)+tail*.42*cos(swim.x);
    p.x+=magnitude*s+.021*tail*cos(swim.x);
    p.z+=magnitude*s*s*.234;
    p.y+=.013*cos(phase*.5);
    if(surface.z==3.)p.x+=sign(p.x)*surface.w*(.041+.037*sin(swim.x*.59));
    n.xz=mat2(cos(turn),sin(turn),-sin(turn),cos(turn))*n.xz;
    mat4 m=modelMatrix*instanceMatrix;
    vWorld=(m*vec4(p,1.)).xyz;
    vNormal=normalize(mat3(m)*n);
    vBody=position;vData=surface;
    tint=swim.z;
    gl_Position=projectionMatrix*viewMatrix*vec4(vWorld,1.);
  }
`;
const fishFragment=seaLight+/* glsl */`
  varying vec3 vNormal,vWorld,vBody;
  varying vec4 vData;
  varying float tint;
  uniform float species,sight;
  uniform sampler2D fauna,scales;
  void main(){
    vec3 n=normalize(vNormal);
    vec3 view=normalize(cameraPosition-vWorld);
    vec2 cell=species<.5?vec2(1.,0.):species<1.5||species>4.5?vec2(1.,1.):
      species==3.?vec2(0.,0.):vec2(0.,1.);
    vec3 base=species<.5?vec3(.69,.884,.919):cell.x>.5?vec3(.075,.398,.984):
      cell.y>.5?vec3(.991,.79,.087):vec3(1.,.414,.058);
    float height=species==0.?2.66:species==1.?2.494:species==3.?2.27:1.68;
    vec2 uv=clamp(vec2(.49-.82*vBody.z,.503+height*vBody.y),.027,.973);
    vec4 flank=texture2D(fauna,(uv+cell)/vec2(2.,3.));
    // Flank art includes its own pupil and mouth. Fade into the sculpted
    // face before the printed eye, retaining the dark band on butterflyfish.
    float head=smoothstep(.132,.268,vBody.z);
    vec3 face=mix(base,vec3(.969,.926,.778),.48*(1.-smoothstep(-.122,.017,vBody.y)));
    if(species==2.||species==4.){
      float band=abs(vBody.z+.187*vBody.y-.332);
      face=mix(face,vec3(.143,.123,.112),1.-smoothstep(.021,.042,band));
    }
    base=mix(face,flank.rgb,flank.a*(1.-head));
    if(species<.5){
      vec2 pattern=vec2(.512,.012)+.476*fract(vec2(vBody.z*2.126,vBody.y*4.833));
      base*=.681+.533*texture2D(scales,pattern).g;
    }
    if(species==1.){
      float stripe=1.-smoothstep(.012,.027,abs(vBody.y-.026+.04*vBody.z));
      base=mix(base,vec3(.65,.773,.769),.56);
      base=mix(base,vec3(.997,.797,.184),max(.84*stripe,1.-smoothstep(-.312,-.239,vBody.z)));
    }
    if(species==3.){
      float collar=abs(vBody.z-.247+.31*vBody.y);
      base=mix(base,vec3(.154,.12,.128),1.-smoothstep(.051,.062,collar));
      base=mix(base,vec3(.962,.94,.85),1.-smoothstep(.038,.049,collar));
    }
    float mouth=abs(vBody.y+.019-.19*(vBody.z-.47));
    base=mix(base,vec3(.202,.116,.133),.81*smoothstep(.423,.482,vBody.z)*(1.-smoothstep(.002,.008,mouth)));
    float area=vData.z;
    if(area>3.5)base=area<4.5?vec3(.964,.866,.363):vec3(.043,.092,.178);
    if(area>4.5)base+=vec3(.78)*smoothstep(.49,.81,n.y)*smoothstep(.12,.53,abs(n.x));
    float edge=1.-smoothstep(.008,.188,abs(dot(view,n)));
    vec3 color=litInWater(base*(.922+.114*tint),vWorld,n,.142);
    color=mix(color,vec3(.041,.148,.272),edge*.303);
    float d=distance(vWorld,cameraPosition);
    float fade=sight*(1.-smoothstep(19.,37.,d));
    gl_FragColor=vec4(mix(vec3(.084,.484,.732),color,fade),1.);
  }
`;

interface School {
  species:number;count:number;length:number;speed:number;
  x:number;z:number;y:number;rx:number;rz:number;
  spread:number;turn:number;phase:number;
}

export const gardens:School[]=[
  {species:1,count:37,length:.294,speed:.9,x:-11.8,z:63.1,y:-2.19,rx:4.017,rz:2.53,spread:1.52,turn:1,phase:.576},
  {species:2,count:8,length:.321,speed:.564,x:-12.41,z:63.328,y:-3.384,rx:2.24,rz:2.754,spread:.976,turn:-1,phase:.39},
  {species:3,count:27,length:.181,speed:.481,x:-10.671,z:64.425,y:-3.418,rx:1.86,rz:2.22,spread:1.012,turn:-1,phase:3.712},
  {species:4,count:7,length:.415,speed:.487,x:-11.57,z:62.93,y:-3.105,rx:1.533,rz:2.176,spread:.98,turn:1,phase:4.779},
  {species:5,count:12,length:.317,speed:.724,x:-11.521,z:63.477,y:-2.949,rx:2.13,rz:1.886,spread:1.31,turn:1,phase:2.69},
  {species:0,count:46,length:.327,speed:1.218,x:-10.418,z:63.76,y:-2.372,rx:6.137,rz:4.763,spread:1.79,turn:-1,phase:4.151},
];
const shoals:School[]=[
  ...gardens,
  {...gardens[0],x:29.7,z:62.2,rx:6.1,rz:2.93,phase:2.691},
  {...gardens[5],x:25.5,z:61.1,rx:5.616,rz:3.497,phase:1.001},
  {...gardens[5],x:-33.586,z:69.65,y:-2.18,rx:3.716,rz:2.03,phase:3.191},
  {...gardens[5],x:-43.714,z:70.83,y:-2.37,rx:4.137,rz:1.487,phase:.325},
  {...gardens[0],x:36.16,z:53.3,rx:6.81,y:-1.782,rz:.847,phase:3.764},
];

const {sin,cos,atan2,hypot}=Math;
const {clamp,lerp}=THREE.MathUtils;
const angleDelta=(a:number,b:number)=>atan2(sin(b-a),cos(b-a));
function guide(group:School,t:number,i:number){
  const track=t*group.speed/Math.sqrt(group.rx*group.rz);
  const a=group.phase+group.turn*(track+sin(track*.415)*.214);
  const cx=group.x+group.rx*sin(a);
  const cz=group.z+group.rz*cos(a+.19*sin(a));
  const heading=atan2(group.turn*group.rx*cos(a),-group.turn*group.rz*sin(a));
  const drift=sin(i*10.753+t*.367)*group.spread*.631;
  const lag=cos(i*12.934+t*.24)*group.spread;
  return {
    x:cx+cos(heading)*drift+sin(heading)*lag,
    z:cz-sin(heading)*drift+cos(heading)*lag,
    y:group.y+.325*cos(i*3.61+t*.773)+.181*sin(t*.919+group.phase),
    heading
  };
}

export class Shoal {
  readonly members;
  private time:number;
  constructor(readonly school:School,count:number,t:number){
    this.time=t;
    const random=randomStream(count*753+school.species);
    this.members=Array.from({length:count},(_,i)=>{
      const {x,y,z,heading}=guide(school,t,i);
      const length=school.length*(.771+.436*random());
      return {x,y:Math.max(reefFloor(x,z)+.255,y),z,heading,length,roll:0,pitch:0,beat:random()*TAU,
        speed:school.speed*(.96+random()*.10),tint:random(),ax:0,az:0,ay:0,alarm:0};
    });
  }
  advance(dt:number,camera:THREE.Vector3){
    const g=this.school;
    this.time+=dt;
    const t=this.time;
    const boat=fishingTrip.boat;
    // Resolve steering from a snapshot before integrating positions so that a
    // fast turn by the first fish cannot instantly propagate to the entire group.
    for(let i=0;i<this.members.length;i++){
      const p=this.members[i];
      const target=guide(g,t,i);
      const heading=target.heading;
      p.ax=(target.x-p.x)*1.382+sin(heading)*g.speed;
      p.az=(target.z-p.z)*1.382+cos(heading)*g.speed;
      p.ay=(target.y-p.y)*1.52;
      const gap=p.length*.919;
      let alignmentX=0,alignmentZ=0,k=0;
      for(const b of this.members){
        if(b===p)continue;
        const dx=p.x-b.x,dz=p.z-b.z,dy=p.y-b.y;
        const d2=dx*dx+dz*dz+dy*dy;
        if(d2>1.6)continue;
        if(d2<gap*gap){
          const r=Math.sqrt(d2);
          const f=3.17*(gap-r)/(gap*(.019+r));
          p.ax+=dx*f;p.az+=dz*f;p.ay+=dy*f;
        }
        alignmentX+=sin(b.heading);alignmentZ+=cos(b.heading);k++;
      }
      if(k){p.ax+=.317*alignmentX/k;p.az+=.317*alignmentZ/k;}
      const camX=p.x-camera.x,camZ=p.z-camera.z,camY=p.y-camera.y;
      const avoid=Math.max(0,1-hypot(camX,camZ,camY)/1.211);
      p.ax+=camX*avoid*8.1;p.az+=camZ*avoid*8.1;p.ay+=camY*avoid*6.56;
      const bx=p.x-boat.x,bz=p.z-boat.z;
      const danger=Math.max(0,1-hypot(bx,bz)/5.7);
      p.alarm=Math.max(avoid,danger,p.alarm-dt*1.63);
      p.ax+=bx*danger*1.587;p.az+=bz*danger*1.587;p.ay-=danger*1.74;
      const bed=reefFloor(p.x+.48*sin(p.heading),p.z+.48*cos(p.heading));
      p.ay+=Math.max(0,bed+.536-p.y)*4.118;
    }
    for(const b of this.members){
      const desired=atan2(b.ax,b.az);
      const distance=hypot(b.ax,b.az);
      const turn=clamp(angleDelta(b.heading,desired)*4.91,-3.77,3.77);
      b.roll=lerp(b.roll,-turn*.127,1-Math.exp(-4.71*dt));
      b.heading+=turn*dt;
      const tilt=clamp(atan2(b.ay,distance),-.673,.687);
      b.pitch=lerp(b.pitch,tilt,1-Math.exp(-6.1*dt));
      const pace=g.speed*(.645+.31*distance+.71*b.alarm+.091*sin(t*3.018+b.tint*TAU));
      b.speed=lerp(b.speed,clamp(pace,.45*g.speed,g.speed*2.238),1-Math.exp(-4.83*dt));
      b.beat+=dt*(5.389+b.speed*3.117/b.length+1.132*b.tint);
      const move=b.speed*dt;
      b.x+=sin(b.heading)*move*cos(b.pitch);
      b.z+=cos(b.heading)*move*cos(b.pitch);
      b.y=clamp(b.y+sin(b.pitch)*move,reefFloor(b.x,b.z)+b.length*.451,-1.419);
    }
  }
}

export function schools(uniforms:SeaUniforms,small:boolean){
  const group=new THREE.Group(),dummy=new THREE.Object3D();
  const swarms=shoals.map((s,i)=>{
    const count=Math.max(5,Math.round(s.count*(small?.647:1)));
    const geo=fishGeometry(s.species,true);
    const swim=new THREE.InstancedBufferAttribute(new Float32Array(3*count),3).setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute("swim",swim);
    const material=new THREE.ShaderMaterial({
      uniforms:{...uniforms,species:{value:s.species},sight:{value:1}},
      vertexShader:fishVertex,fragmentShader:fishFragment,
    });
    const mesh=new THREE.InstancedMesh(geo,material,count);
    mesh.layers.enable(9);mesh.frustumCulled=false;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    group.add(mesh);
    mesh.visible=false;
    let flock:Shoal|undefined;
    let previous=0;
    return (time:number,eye:THREE.Vector3)=>{
      const d2=(eye.x-s.x)**2+(eye.z-s.z)**2+(eye.y-s.y)**2;
      const above=eye.y>=-.31;
      mesh.visible=d2<(above?10:32)**2;
      material.uniforms.sight.value=above?1-THREE.MathUtils.smoothstep(d2,11**2,22**2):1;
      if(!mesh.visible)return false;
      if(!flock||time-previous>.57||time<previous){
        flock=new Shoal(s,count,time);
        previous=time;
      }
      const elapsed=time-previous;
      const steps=Math.ceil(elapsed*45);
      for(let k=0;k<steps;k++)flock.advance(elapsed/steps,eye);
      previous=time;
      for(let i=0;i<count;i++){
        const p=flock.members[i];
        dummy.position.set(p.x,p.y,p.z);
        dummy.rotation.set(-p.pitch,p.heading,p.roll,"YXZ");
        dummy.scale.setScalar(p.length);
        dummy.updateMatrix();
        mesh.setMatrixAt(i,dummy.matrix);
        swim.setXYZ(i,p.beat,p.alarm,p.tint);
      }
      swim.needsUpdate=true;
      mesh.instanceMatrix.needsUpdate=true;
      return true;
    };
  });
  return {group,advance(time:number,eye:THREE.Vector3){
    let update=false;
    for(const step of swarms)update=step(time,eye)||update;
    return update;
  }};
}
