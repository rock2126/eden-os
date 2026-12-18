import {memo,useMemo} from "react";
import {useFrame} from "@react-three/fiber";
import * as THREE from "three";
import {TAU,randomStream} from "./geometry";
import {basins} from "./westBay";
import {poolLevel,ringRadius} from "./parks";
import {useAtmosphere} from "./Atmosphere";

const sources=28,samples=72;
const trajectory=/* glsl */`
  uniform float time, evening;
  varying vec3 vTint;
  vec3 jet(float salt,vec2 axis,float phase,float spray){
    bool outer=salt<20.;
    float radius=outer?2.377:.4;
    float apex=outer?.856:1.937;
    // Launch time, not the current frame, determines pressure. Every
    // droplet stays on its own parabola as the pump pulses.
    float total=sqrt(8.*apex/9.81);
    float launch=time-phase*total;
    float rise=.872+.109*sin(launch*1.77+dot(axis,vec2(2.48,1.64)))+.078*cos(launch*2.71);
    float up=sqrt(19.62*apex)*rise;
    float d=phase*total;
    float y=.037+up*d-4.905*d*d;
    float u=radius+(outer?-2.136:1.21)*d;
    float noise=.57*sin(d*44.+time*11.+salt)+.43*cos(d*36.-time*16.71);
    float a=spray*.083+noise*.031;
    vec2 v=axis*u+vec2(-axis.y,axis.x)*a*d*d;
    vTint=mix(vec3(.46,.61,.64),vec3(.24,.669,.765),evening*.85)
      *(.526+.582*phase+.343*noise+.237*spray);
    return vec3(v.x,y,v.y);
  }
`;
const streamVS=trajectory+/* glsl */`
  attribute vec2 axis;
  varying vec2 vUV;
  varying float height;
  void main(){
    vec3 p=jet(position.z,axis,position.y,0.);
    height=p.y;
    vUV=position.xy;
    vec4 mv=modelViewMatrix*vec4(p,1.);
    vec4 next=modelViewMatrix*vec4(jet(position.z,axis,position.y+.009,0.),1.);
    vec2 slope=next.xy-mv.xy;
    float radius=mix(.017,.036,position.y*position.y);
    mv.xy+=position.x*radius*normalize(vec2(-slope.y,slope.x)+vec2(.000001));
    gl_Position=projectionMatrix*mv;
  }
`;
const streamFS=/* glsl */`
  varying vec3 vTint;
  varying vec2 vUV;
  varying float height;
  uniform float time;
  void main(){
    if(height<.001)discard;
    float rim=smoothstep(.34,.92,abs(vUV.x));
    float wave=cos(176.*vUV.y-33.*time+vUV.x*1.62);
    float lens=fract(47.*vUV.y-time*8.61+sin(vUV.y*127.+time*47.+vUV.x*3.14));
    float spray=smoothstep(.224,.868,vUV.y);
    float spec=1.-smoothstep(.09,.6,abs(vUV.x+.39+.13*wave));
    float edge=1.-smoothstep(.216,.788,lens);
    float flow=mix(.51,edge*.44,spray);
    gl_FragColor=vec4(vTint*(.579+spec*1.64+.486*rim+edge*.52),
      (.161+.751*flow+.135*spec+.093*wave)*(1.-rim*.54));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;
const mistVS=trajectory+/* glsl */`
  attribute vec2 axis;
  uniform float resolution;
  varying float height;
  void main(){
    float age=fract(position.y+time*(position.z<20.?1.197:.796))*1.074;
    vec3 p=jet(position.z,axis,age,position.x*1.52);
    p.y+=.087*position.x*age;
    float mist=sin(position.y*417.41);
    if(mist>.66){
      // Fresh impact throws a second, short spray above the basin.
      float life=fract(position.y+time*(1.48+position.x*.38));
      float r=position.z<20.?1.036:1.727;
      r+=position.x*life*.397+.234*sin(time*1.67+position.z*.6);
      float angle=position.x*.544+position.y*257.36;
      vec2 side=vec2(cos(angle),sin(angle));
      p=vec3(axis.x*r,life*(1.-life)*(.62+position.x*.38),axis.y*r);
      p.xz+=side*(.053+life*.285);
      vTint=vec3(.51,.677,.75)*(1.2-life*.52);
    }
    p.xz+=axis*position.x*age*age*.143;
    height=p.y;
    vec4 mv=modelViewMatrix*vec4(p,1.);
    gl_Position=projectionMatrix*mv;
    gl_PointSize=clamp(resolution*(.012+.007*position.x)/max(.01,-mv.z),1.11,5.2);
  }
`;
const mistFS=/* glsl */`
  varying vec3 vTint;
  varying float height;
  void main(){
    if(height<.001)discard;
    float mask=1.-smoothstep(.14,.496,length(gl_PointCoord-.5));
    gl_FragColor=vec4(vTint*2.627,mask*.807);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;
const poolVS=/* glsl */`
  varying vec3 world;
  varying vec2 surface;
  void main(){
    world=(modelMatrix*vec4(position,1.)).xyz;
    surface=position.xz;
    gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
  }
`;
const poolFS=/* glsl */`
  uniform float time, evening;
  uniform vec3 sun;
  varying vec3 world;
  varying vec2 surface;
  void main(){
    float r=length(surface);
    float t=time*2.31;
    vec2 p=surface;
    float interference=sin(dot(p,vec2(17.,5.))+1.76*t)*cos(p.y*23.-t)+sin(22.*r-t*3.4);
    float noise=sin(dot(p,vec2(-14.,28.))+1.852*t)*sin(p.x*27.+p.y*6.-t*2.56);
    vec3 n=normalize(vec3(.086*interference,1.,.124*noise));
    vec3 view=normalize(cameraPosition-world);
    vec3 ray=reflect(-view,n);
    float fresnel=pow(1.-max(.02,dot(n,view)),4.);
    float spec=pow(max(dot(ray,sun),0.),248.);
    float caustic=pow(.5+.5*sin(r*14.+interference*.8+noise*1.3-t),9.);
    float foam=1.-smoothstep(.04,.299,min(abs(r-1.045+.115*noise),abs(r-1.725+.138*noise)));
    float led=1.-smoothstep(.02,.19,abs(r-1.941+.052*interference));
    vec3 colour=vec3(.016,.163,.18)*(.87+.689*caustic+noise*.116);
    colour+=vec3(.047,.483,.528)*led*evening+.218*foam*(.82+noise*.53+interference*.21);
    colour=mix(colour,vec3(.532,.685,.836),fresnel*.73);
    gl_FragColor=vec4(colour+spec*vec3(3.45,2.46,1.2),1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

function jets(drops:boolean){
  const random=randomStream(71179);
  const xyz:number[]=[],axes:number[]=[],indices:number[]=[];
  for(let j=0;j<sources;j++){
    const a=(j<20?j/20:j/8)*TAU;
    for(let i=0;i<=(drops?4*samples:samples);i++){
      const at=xyz.length/3;
      if(drops)xyz.push(random()*2-1,random(),j);
      else{
        xyz.push(-1,1.087*i/samples,j,1,1.087*i/samples,j);
        axes.push(Math.cos(a),Math.sin(a));
        if(i>0)indices.push(at-2,at-1,at,at,at-1,at+1);
      }
      axes.push(Math.cos(a),Math.sin(a));
    }
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute("position",new THREE.Float32BufferAttribute(xyz,3));
  geo.setAttribute("axis",new THREE.Float32BufferAttribute(axes,2));
  if(!drops)geo.setIndex(indices);
  geo.boundingSphere=new THREE.Sphere(new THREE.Vector3(0,1,0),3.38);
  return geo;
}

export const Fountain=memo(function Fountain(){
  const {sun,lights}=useAtmosphere();
  const uniforms=useMemo(()=>({time:{value:0},evening:{value:lights},sun:{value:sun},resolution:{value:800}}),[]);
  const pool=useMemo(()=>new THREE.CircleGeometry(ringRadius,64).rotateX(-Math.PI/2),[]);
  const streams=useMemo(()=>jets(false),[]);
  const drops=useMemo(()=>jets(true),[]);
  uniforms.evening.value=lights;
  uniforms.sun.value=sun;
  useFrame(({clock,gl})=>{
    uniforms.time.value=clock.elapsedTime;
    uniforms.resolution.value=gl.domElement.height;
  });
  return <>{basins.map(({x,z})=><group key={x} position={[x,poolLevel,z]}>
    <mesh geometry={pool}><shaderMaterial uniforms={uniforms} vertexShader={poolVS} fragmentShader={poolFS}/></mesh>
    <mesh geometry={streams}>
      <shaderMaterial transparent depthWrite={false} side={THREE.DoubleSide} forceSinglePass
        uniforms={uniforms} vertexShader={streamVS} fragmentShader={streamFS}/>
    </mesh>
    <points geometry={drops}><shaderMaterial transparent depthWrite={false}
      uniforms={uniforms} vertexShader={mistVS} fragmentShader={mistFS}/></points>
  </group>)}</>;
});
