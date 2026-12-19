import {useMemo} from "react";
import {useFrame} from "@react-three/fiber";
import * as THREE from "three";
import {beachHeight} from "./terrain";
import {useAtmosphere} from "./Atmosphere";
import {useEdenStore} from "../store";

const capacity=192;
const vertexShader=/* glsl */`
  attribute vec4 stamp;
  attribute vec4 strike;
  attribute vec2 grade;
  uniform float time;
  varying vec2 point;
  varying float opacity;
  void main(){
    float age=time-strike.z;
    // Vertex positions follow the sand plane, including cross-slope.
    vec2 p=position.xy*strike.w;
    vec2 delta=mat2(strike.y,-strike.x,strike.x,strike.y)*p;
    vec3 world=stamp.xyz+vec3(delta.x,dot(delta,grade)+.006,delta.y);
    point=position.xy*vec2(stamp.w,1.);
    opacity=smoothstep(.0,.15,age)*(1.-smoothstep(15.,28.,age))
      *(1.-smoothstep(8.,22.,distance(cameraPosition,world)));
    gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
  }
`;
const fragmentShader=/* glsl */`
  varying vec2 point;
  varying float opacity;
  uniform float light;
  float oval(vec2 p,vec2 r){return (length(p/r)-1.)*min(r.x,r.y);}
  float joinArc(float a,float b,float k){
    float f=max(k-abs(a-b),0.);
    return min(a,b)-.25*f*f/k;
  }
  void main(){
    vec2 p=point;
    float heel=oval(p-vec2(.004,-.077),vec2(.031,.038));
    float arch=oval(p-vec2(.017,-.023),vec2(.017,.05));
    float ball=oval(p-vec2(.0,.04-.29*p.x),vec2(.047,.033));
    float d=joinArc(joinArc(heel,arch,.014),ball,.026);
    for(int i=0;i<5;i++){
      float f=float(i);
      vec2 toe=vec2(-.033+f*.021,.099-.0022*f*f);
      d=min(d,oval(p-toe,vec2(.012-.0012*f,.016-.0019*f)));
    }
    float grit=fract(sin(dot(floor(p*594.),vec2(3.781,8.412)))*4585.);
    d+=.002*(grit-.5);
    float aa=clamp(fwidth(d),.0015,.006);
    float pressure=1.-smoothstep(-.008-aa,.002+aa,d);
    float ridge=exp(-pow(abs(d-.003)*233.,2.))*.32;
    float mixin=max(pressure,ridge);
    gl_FragColor=vec4(mix(vec3(.075,.042,.016),vec3(.54,.381,.24),ridge*3.)*light,
      mixin*opacity*(.227+grit*.112));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function makeTracks(){
  const geo=new THREE.InstancedBufferGeometry();
  const card=new THREE.PlaneGeometry(.17,.294);
  geo.setIndex(card.index!);
  geo.setAttribute("position",card.attributes.position);
  const stamp=new THREE.InstancedBufferAttribute(new Float32Array(capacity*4),4);
  const strike=new THREE.InstancedBufferAttribute(new Float32Array(capacity*4),4);
  const grade=new THREE.InstancedBufferAttribute(new Float32Array(capacity*2),2);
  geo.setAttribute("stamp",stamp);
  geo.setAttribute("strike",strike);
  geo.setAttribute("grade",grade);
  geo.instanceCount=0;
  const uniforms={time:{value:0},light:{value:1}};
  let cursor=0;
  function plant(x:number,z:number,yaw:number,side:number,size:number){
    const s=Math.sin(yaw),c=Math.cos(yaw);
    // The ankle is behind the centre of pressure on the sole.
    x+=s*.063*size;
    z+=c*.063*size;
    const h=beachHeight(x,z);
    stamp.setXYZW(cursor,x,h,z,side);
    strike.setXYZW(cursor,s,c,uniforms.time.value,size);
    grade.setXY(cursor,(beachHeight(x+.09,z)-beachHeight(x-.09,z))/.18,
      (beachHeight(x,z+.09)-beachHeight(x,z-.09))/.18);
    grade.needsUpdate=strike.needsUpdate=stamp.needsUpdate=true;
    cursor=(cursor+1)%capacity;
    geo.instanceCount=Math.min(capacity,geo.instanceCount+1);
  }
  return {geo,plant,uniforms};
}
export type Tracks=ReturnType<typeof makeTracks>;

export function SandTracks({tracks}:{tracks:Tracks}){
  const sun=useAtmosphere();
  const uniforms=useMemo(()=>tracks.uniforms,[tracks]);
  uniforms.light.value=sun.sunset?.48:1;
  useFrame((_,dt)=>{
    if(useEdenStore.getState().simSpeed)uniforms.time.value+=Math.min(.1,dt);
  },-2);
  return <mesh geometry={tracks.geo} name="Steps in sand" frustumCulled={false} raycast={()=>{}}>
    <shaderMaterial uniforms={uniforms} vertexShader={vertexShader} fragmentShader={fragmentShader}
      transparent depthWrite={false} side={THREE.BackSide} polygonOffset polygonOffsetFactor={-1} />
  </mesh>;
}
