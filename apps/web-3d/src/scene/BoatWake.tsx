import {useArt} from "./anime/Illustration";
import {useFrame} from "@react-three/fiber";
import {useMemo,useRef} from "react";
import * as THREE from "three";
import type {Hull} from "./seamanship";
import {useEdenStore} from "../store";
import {waveParameters} from "./worldPhysics";
import {useAtmosphere} from "./Atmosphere";

const rows=76,columns=11;
const vertex=/* glsl */`
  varying vec2 vFoam;
  varying vec2 vSea;
  varying float vSpeed;
  attribute float power;
  uniform float time,amp;
  void main(){
    vec2 p=position.xz;
    float h=sin(dot(p,vec2(.085,.03))+time)
           +cos(dot(p,vec2(-.025,.105))+time*.82)*.75
           +sin(dot(p,vec2(.16,-.16))+time*1.4)*.28;
    vFoam=uv;
    vSea=p;
    vSpeed=power;
    gl_Position=projectionMatrix*viewMatrix*vec4(p.x,-.644+min(.58,h*amp),p.y,1.);
  }`;
const fragment=/* glsl */`
  varying vec2 vFoam;
  varying vec2 vSea;
  varying float vSpeed;
  uniform float time,brightness;
  uniform sampler2D bubbles;
  void main(){
    float age=vFoam.y;
    vec3 noise=texture2D(bubbles,vSea*.139+vec2(.017,.071)*time).rgb;
    vec3 grain=texture2D(bubbles,vSea.yx*.247-vec2(.061,.043)*time).brg;
    float centre=abs(2.*vFoam.x-1.);
    float outside=centre+.129*(noise.x-grain.x);
    float bow=exp(-108.*pow(abs(outside-.803+age*.17),2.));
    float screw=exp(-6.*centre*centre)*(1.-smoothstep(.05,.591,age));
    float crest=clamp(.952*bow+.94*screw,0.,1.);
    float lace=smoothstep(.43,.835,noise.y*.54+grain.z*.46+.091*noise.z);
    float alpha=(.2+.79*lace)*crest*(1.-smoothstep(.232,1.,age))*smoothstep(.0,.057,age);
    alpha*=vSpeed*(1.-smoothstep(.902,1.,centre));
    if(alpha<.014)discard;
    gl_FragColor=vec4(mix(vec3(.42,.64,.65),vec3(.945,1.,1.),lace)*brightness,alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

/** A Lagrangian trail. Each sample stays where the hull crossed the water,
 * spreads laterally, rides the waves and fades, even after a tight turn. */
export function BoatWake({boat,width,bow}:{boat:Hull;width:number;bow:number}){
  const mesh=useRef<THREE.Mesh>(null);
  const map=useArt().u.tide.value;
  const {night,storm}=useAtmosphere();
  const uniforms=useMemo(()=>({time:{value:0},amp:{value:.22},brightness:{value:1},bubbles:{value:map}}),[map]);
  const trail=useMemo(()=>Array.from({length:rows},()=>({x:0,z:0,s:0,c:0,power:0})),[]);
  const age=useRef(0);
  const geometry=useMemo(()=>{
    const geo=new THREE.PlaneGeometry(1,1,columns-1,rows-1);
    const uv=geo.attributes.uv;
    for(let i=0;i<uv.count;i++)uv.setY(i,1-uv.getY(i));
    geo.setAttribute("power",new THREE.BufferAttribute(new Float32Array(rows*columns),1).setUsage(THREE.DynamicDrawUsage));
    (geo.attributes.position as THREE.BufferAttribute).setUsage(THREE.DynamicDrawUsage);
    return geo;
  },[]);
  useFrame(({clock,camera},dt)=>{
    const node=mesh.current;if(!node)return;
    const wake=trail[0];
    if((age.current+=dt)>.069){
      age.current%=.069;
      const last=trail.pop()!;
      Object.assign(last,wake);
      trail.splice(1,0,last);
    }
    const direction=boat.speed<0?-1:1;
    wake.s=Math.sin(boat.yaw);wake.c=Math.cos(boat.yaw);
    wake.x=boat.x+wake.s*bow*.77*direction;
    wake.z=boat.z+wake.c*bow*.77*direction;
    wake.power=THREE.MathUtils.smoothstep(Math.abs(boat.speed),.041,1.86);
    node.visible=trail.some(pt=>pt.power>.01)&&Math.hypot(camera.position.x-boat.x,camera.position.z-boat.z)<389;
    if(!node.visible)return;
    const {freq,amp}=waveParameters(useEdenStore.getState().snapshot?.cityState.activeWeather??"clear");
    uniforms.time.value=clock.elapsedTime*freq;
    uniforms.amp.value=amp;
    uniforms.brightness.value=night?.193:storm?.618:1.13;
    const {position,power}=geometry.attributes;
    for(let j=0;j<rows;j++){
      const p=trail[j],p0=trail[j===0?0:j-1];
      if(Math.hypot(p0.x-p.x,p0.z-p.z)>2){
        Object.assign(p,p0);
        p.power=0;
      }
      const u=j/(rows-1);
      const radius=width*(.247+.443*THREE.MathUtils.smoothstep(u,0,.31))+u*3.762;
      for(let k=0;k<columns;k++){
        const d=radius*(2*k/(columns-1)-1);
        position.setXYZ(j*columns+k,p.x+p.c*d,0,p.z-p.s*d);
        power.setX(j*columns+k,p.power);
      }
    }
    position.needsUpdate=power.needsUpdate=true;
  });
  return <mesh ref={mesh} geometry={geometry} frustumCulled={false} renderOrder={2} raycast={()=>{}}>
    <shaderMaterial uniforms={uniforms} transparent depthWrite={false} side={THREE.DoubleSide}
      vertexShader={vertex} fragmentShader={fragment}/>
  </mesh>;
}
