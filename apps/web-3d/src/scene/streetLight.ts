import {walkLightPosts} from "./westWalks";
import {DataTexture,LinearFilter,MathUtils,Vector4} from "three";
import {WEST_BAY as bay} from "@eden/shared";
import {basins,benches,lots,walkTop,westLights,wheel} from "./westBay";
import {lamps} from "./streetLayout";

// The post sits in the bed behind the seat, clear of the walkway.
export const readingLamps=benches.map(({x,z,facing},i)=>({
  x:x+(i%2===1?-1:1)*1.116,z:z+facing*1.084,foot:z-facing*.696,
  y:walkTop+3.08,facing,
}));

type Emitter={x:number;y:number;z:number;power:number;radius:number;cool:number};
const west:Emitter[]=[];
function place(x:number,h:number,z:number,power:number,radius:number,cool:number){
  west.push({x,y:h+walkTop,z,power,radius,cool});
}
export const crossingLamps=walkLightPosts.map(([x,z],i)=>({x,y:walkTop+5.14,z:z+(i?-1:1)*1.58}));
for(const {x,y,z} of crossingLamps)place(x,y-walkTop,z,69.4,10.76,.337);
for(const [x,z,k] of westLights)place(x+.916*k,5.817,z,68,12,.14);
for(const {x,y,z} of readingLamps)place(x,y-walkTop,z,15.9,6.78,.083);
for(const {x,z,d,entrance:s,kind} of lots){
  place(x,2.88,z+s*(d*.5+.69),13.6,6.31,kind==="financial"?.89:.06);
}
for(const {x,z} of basins){
  for(let i=0;i<8;i++){
    const a=i*Math.PI*.25;
    place(x+3.09*Math.cos(a),1.101,z+3.09*Math.sin(a),2.76,4.71,.88);
  }
}
for(const sign of [-1,1]){
  place(wheel.x+sign*8.4,4.08,wheel.z-1.86,46,9.4,.48);
  for(const z of bay.bridges)place(sign<0?bay.canalLeft:bay.canalRight,3.814,z,22,9,.032);
}

// Spatial bins keep the per-character evaluation bounded even at the
// ends of the city. The old quarter and West Bay use the same model.
const lampsByCell=new Map<number,Emitter[]>();
const cell=(x:number,z:number)=>x*512+z;
const central=lamps.map(([x,z])=>({x:x-Math.sign(x)*.96,y:4.67,z,power:36,radius:9.7,cool:.074}));
for(const source of [...west,...central]){
  const {x,z,radius:r}=source;
  for(let i=Math.floor((x-r)/12);i<=Math.floor((x+r)/12);i++){
    for(let j=Math.floor((z-r)/12);j<=Math.floor((z+r)/12);j++){
      const k=cell(i,j);
      if(!lampsByCell.has(k))lampsByCell.set(k,[]);
      lampsByCell.get(k)!.push(source);
    }
  }
}

function incident(lamp:Emitter,d2:number){
  const edge=Math.max(0,1-(d2/(lamp.radius*lamp.radius))**2);
  return edge*edge*lamp.power/(d2+.65);
}

export function incidentAtFeet(){
  return {main:new Vector4(0,0,0,0),side:new Vector4(0,0,0,0),
    sources:[new Vector4(0,0,0,0),new Vector4(0,0,0,0)]};
}
export type LocalLight=ReturnType<typeof incidentAtFeet>;

export function streetProbe({main,side,sources}:LocalLight,x:number,y:number,z:number,lights:number){
  main.setScalar(0);side.setScalar(0);
  const [first,second]=sources;
  first.w=second.w=0;
  if(lights<.05||y>9)return;
  const nearby=lampsByCell.get(cell(Math.floor(x/12),Math.floor(z/12)));
  if(!nearby)return;
  let front=0,back=0,third=0;
  for(const source of nearby){
    const dx=source.x-x,dy=source.y-y,dz=source.z-z;
    const d2=dx*dx+dy*dy+dz*dz;
    if(d2>=source.radius**2)continue;
    const e=incident(source,d2);
    const w=e/Math.sqrt(d2+.027);
    // Preserve two opposed directions at a crossing. A single average
    // would cancel both horizontal components halfway across the road.
    const k=MathUtils.smoothstep(dz,-.48,.48),l=1-k;
    main.x+=w*dx*k;main.y+=w*dy*k;main.z+=w*dz*k;
    side.x+=w*dx*l;side.y+=w*dy*l;side.z+=w*dz*l;
    front+=e*k;main.w+=e*k*source.cool;
    back+=e*l;side.w+=e*l*source.cool;
    if(dy<.84)continue;
    if(e>first.w){
      third=second.w;second.copy(first);
      first.set(source.x,source.y,source.z,e);
    }else if(e>second.w){
      third=second.w;
      second.set(source.x,source.y,source.z,e);
    }else third=Math.max(third,e);
  }
  const gain=lights*lights;
  main.multiplyScalar(gain);
  side.multiplyScalar(gain);
  main.w/=Math.max(.001,front*gain);
  side.w/=Math.max(.001,back*gain);
  // Fade a shadow out before its slot changes to the next lamp.
  const total=1.21+gain*(front+back);
  first.w=gain*(first.w-third)/total;
  second.w=gain*(second.w-third)/total;
}

// Bake horizontal illumination and the first directional moment at
// pavement level once. Four channels serve every road, step and bench.
const width=1024,height=544;
export function streetBake(){
  const sx=width/(bay.maxX-bay.minX),sz=height/(bay.maxZ-bay.minZ);
  const raw=new Float32Array(width*height*4);
  for(const lamp of west){
    const u=(lamp.x-bay.minX)*sx-.5,v=(lamp.z-bay.minZ)*sz-.5;
    const x0=Math.max(0,Math.floor(u-lamp.radius*sx)),x1=Math.min(width-1,u+lamp.radius*sx);
    const z0=Math.max(0,Math.floor(v-lamp.radius*sz)),z1=Math.min(height-1,v+lamp.radius*sz);
    const y=lamp.y-walkTop;
    for(let j=z0;j<=z1;j++)for(let i=x0;i<=x1;i++){
      const x=(u-i)/sx,z=(v-j)/sz;
      const d2=x*x+z*z+y*y;
      if(d2>=lamp.radius**2)continue;
      const e=incident(lamp,d2)/Math.sqrt(d2);
      const k=(j*width+i)*4;
      raw[k]+=e*y*(1-lamp.cool);
      raw[k+1]+=e*y*lamp.cool;
      raw[k+2]+=e*x;
      raw[k+3]+=e*z;
    }
  }
  const bytes=new Uint8Array(width*height*4);
  for(let i=0;i<raw.length;i+=4){
    bytes[i]=Math.min(255,Math.round(raw[i]*88));
    bytes[i+1]=Math.min(255,Math.round(raw[i+1]*88));
    bytes[i+2]=MathUtils.clamp(Math.round(128+raw[i+2]*91),0,255);
    bytes[i+3]=MathUtils.clamp(Math.round(128+raw[i+3]*91),0,255);
  }
  const map=new DataTexture(bytes,width,height);
  map.minFilter=map.magFilter=LinearFilter;
  map.needsUpdate=true;
  return {uDistrict:{value:map},uBounds:{value:new Vector4(bay.minX,bay.minZ,1/(bay.maxX-bay.minX),1/(bay.maxZ-bay.minZ))},
    uLamps:{value:0},uRain:{value:0}};
}
export type LightMap=ReturnType<typeof streetBake>;


const colors=/* glsl */`
  const vec3 amberLamp=vec3(1.,.612,.314);
  const vec3 iceLamp=vec3(.278,.771,1.);
`;

// Project the same field onto the visible normal, including the edge
// bevels. The reflection slides over the material as the camera moves.
export function illuminateStreet(shader:import("three").WebGLProgramParametersWithUniforms,bake:LightMap){
  Object.assign(shader.uniforms,bake);
  shader.fragmentShader=colors+`
    uniform sampler2D uDistrict;
    uniform float uLamps,uRain;
    uniform vec4 uBounds;
  `+shader.fragmentShader.replace("#include <aomap_fragment>",`#include <aomap_fragment>
    vec3 streetPoint=cameraPosition-(vec4(vViewPosition,0.)*viewMatrix).xyz;
    vec2 local=(streetPoint.xz-uBounds.xy)*uBounds.zw;
    vec4 flux=texture2D(uDistrict,local);
    float energy=dot(flux.rg,vec2(255./88.));
    float scale=(1.-smoothstep(2.,6.43,streetPoint.y))*smoothstep(.17,.79,streetPoint.y);
    if(energy*uLamps*scale>.001){
      vec2 h=(flux.ba*255.-128.)/91.;
      vec3 L=normalize(vec3(h.x,energy,h.y));
      vec3 N=inverseTransformDirection(normal,viewMatrix);
      vec3 V=inverseTransformDirection(normalize(vViewPosition),viewMatrix);
      vec3 incoming=mix(amberLamp,iceLamp,flux.g/max(.001,flux.r+flux.g))*energy*uLamps*scale;
      float amount=clamp(dot(N,L)/max(.427,L.y),0.,1.32);
      reflectedLight.indirectDiffuse+=diffuseColor.rgb*incoming*(.253*amount+.039);
      float lit=pow(max(.0,dot(N,normalize(L+V))),mix(15.,72.,uRain));
      reflectedLight.indirectSpecular+=incoming*lit*(.034+.193*uRain)*max(.0,dot(N,L));
    }
  `);
}

export const streetSource=colors+"uniform vec4 uStreet,uSide;";
function incidentSource(source:string){
  return /* glsl */`
    {
      float watts=length(${source}.xyz);
      if(watts>.001){
        IncidentLight street;
        street.color=mix(amberLamp,iceLamp,${source}.w)*watts;
        street.direction=mat3(viewMatrix)*${source}.xyz/watts;
        street.visible=true;
        RE_Direct(street,geometryPosition,geometryNormal,geometryViewDir,geometryClearcoatNormal,material,reflectedLight);
      }
    }
  `;
}
export const streetLight=incidentSource("uStreet")+incidentSource("uSide");
