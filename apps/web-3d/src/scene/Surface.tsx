import {illuminateStreet,type LightMap} from "./streetLight";
import {addRoomFinish,type RoomFinish} from "./roomFinishes";
import {useMemo} from "react";
import {useLoader} from "@react-three/fiber";
import * as THREE from "three";

// Atlas tile, photographed span (metres), albedo contrast and normal scale.
// Y is measured along the grain on floors and vertically on walls.
const surfaces={
  boards:[0,1.8,.77,.84], walnut:[1,.84,.94,.58],
  cement:[2,2,.51,.68], stucco:[3,1.32,.41,.72],
  marble:[4,1.5,.85,.59], steel:[5,1.87,.32,.39],
  enamel:[6,2.2,.44,.35], palm:[7,1.3,.92,.92],
  plaster:[8,1.18,.72,.55], cotton:[9,.39,.43,.72],
  leather:[10,.4,.68,.68], brick:[11,1.44,.94,.84],
  tile:[12,1.88,.88,.67], rock:[13,2,.87,.96],
  bark:[14,1.86,.97,1], oak:[15,1.74,.97,.55]
} as const;
export type Finish=keyof typeof surfaces;
type Shader=THREE.WebGLProgramParametersWithUniforms;
const maps=["/materials/details.webp","/materials/details-nr.webp"];

export function useFinishes(){
  const [dye,relief]=useLoader(THREE.TextureLoader,maps);
  return useMemo(()=>{
    for(const tex of [dye,relief]){
      tex.flipY=false;
      tex.anisotropy=4;
    }
    return {uDye:{value:dye},uRelief:{value:relief}};
  },[dye,relief]);
}

// Map each face in object metres, independent of the dimensions of the
// merged boxes. A moving boat therefore carries its painted finish with it.
const vertex=/* glsl */`
  varying vec3 vFacet;
  varying vec2 vCorners;
  varying vec3 vMetres;
`;
const fragment=vertex+/* glsl */`
  uniform sampler2D uDye, uRelief;
  uniform vec4 uSpec;
  uniform float uBevel;

  vec3 perturb(vec3 pos,vec3 n,vec2 atlas,vec2 detail) {
    vec3 dx=dFdx(pos),dy=dFdy(pos);
    vec2 stx=dFdx(atlas),sty=dFdy(atlas);
    vec3 first=cross(dy,n),second=cross(n,dx);
    vec3 t=first*stx.x+second*sty.x;
    vec3 b=first*stx.y+second*sty.y;
    float inv=inversesqrt(max(1e-16,max(dot(t,t),dot(b,b))));
    return normalize(n+(t*detail.x+b*detail.y)*inv);
  }
`;

const relief=/* glsl */`
  vec3 faceAxis=abs(vFacet);
  vec2 coord=faceAxis.y>max(faceAxis.x,faceAxis.z)?vec2(vMetres.x,-vMetres.z):
    (faceAxis.x>faceAxis.z?vec2(-vMetres.z,vMetres.y):vMetres.xy);
  coord/=uSpec.y;
  vec2 tile=vec2(mod(uSpec.x,4.),floor(uSpec.x*.25));
  vec2 uvPlate=(512.*tile+8.+496.*fract(coord))/2048.;
  vec2 dx=dFdx(coord)*.2421875,dy=dFdy(coord)*.2421875;
  // Use the unwrapped gradients. The central 96.875% of each plate
  // repeats at all four edges and fades out before mips cross the gutter.
  float weight=1.-smoothstep(.005,.016,max(length(dx),length(dy)));
  vec3 pigment=textureGrad(uDye,uvPlate,dx,dy).rgb*1.99219;
  vec3 plate=textureGrad(uRelief,uvPlate,dx,dy).rgb;
  vec2 edge=min(vCorners,1.-vCorners);
  vec2 px=fwidth(vCorners);
  float metresPerPixel=length(fwidth(vViewPosition))*.57;
  vec2 radius=max(.8*px,px*uBevel/max(1.e-5,metresPerPixel));
  vec2 rim=(1.-smoothstep(vec2(0.),max(radius,vec2(.00001)),edge))
    *step(vec2(.0000005),px)*step(vec2(0.),edge)*min(1.,uBevel/max(.00001,metresPerPixel));
  // Keep the paint tint of each instance while retaining salt stains,
  // roughness and pores in the finish.
  diffuseColor.rgb*=mix(vec3(1.),clamp(pigment*pigment,.14,2.94),weight*uSpec.z);
  diffuseColor.rgb+=.022*max(rim.x,rim.y)*weight*uSpec.z;
`;

export function addFinish(shader:Shader,atlas:ReturnType<typeof useFinishes>,
    spec:THREE.Vector4,bevel:number){
  Object.assign(shader.uniforms,atlas,{uSpec:{value:spec},uBevel:{value:bevel}});
  shader.vertexShader=vertex+shader.vertexShader.replace("#include <begin_vertex>",
    `#include <begin_vertex>
      vFacet=normal;
      vCorners=uv;
      vMetres=position;
    `);
  shader.fragmentShader=fragment+shader.fragmentShader
    .replace("#include <color_fragment>","#include <color_fragment>\n"+relief)
    .replace("#include <roughnessmap_fragment>",`#include <roughnessmap_fragment>
      roughnessFactor=clamp(roughnessFactor+weight*.34*(plate.z-.587),.096,1.);`)
    .replace("#include <normal_fragment_maps>",`#include <normal_fragment_maps>
      normal=perturb(-vViewPosition,normal,coord,(plate.xy*2.-1.)*uSpec.w*weight);
      normal=perturb(-vViewPosition,normal,vCorners,sign(vCorners-.5)*rim*.533);
    `);
}

type SurfaceProps=Omit<JSX.IntrinsicElements["meshStandardMaterial"],"attach"|"onBeforeCompile"> & {
  kind:Finish; street?:LightMap; room?:RoomFinish; span?:number; relief?:number; contrast?:number; bevel?:number;
};
export function Surface({kind,room,street,span,relief,contrast,bevel=.003,vertexColors=true,...props}:SurfaceProps){
  const atlas=useFinishes();
  const [tile,metres,dye,normal]=surfaces[kind];
  const key=[tile,room,!!street,span,contrast,relief,bevel].join("/");
  const spec=useMemo(()=>new THREE.Vector4(tile,span??metres,contrast??dye,relief??normal),
    [tile,span,metres,contrast,dye,relief,normal]);
  return <meshStandardMaterial key={key} vertexColors={vertexColors}
    onBeforeCompile={shader=>{
      addFinish(shader,atlas,spec,bevel);
      if(room)addRoomFinish(shader,room);
      if(street)illuminateStreet(shader,street);
    }}
    customProgramCacheKey={()=>"eden-surface-v2-"+(room??(street?"street":"base"))} {...props}/>;
}
