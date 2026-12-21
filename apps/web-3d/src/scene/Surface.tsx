import {lamplight} from "./anime/lamps";
import {useMemo} from "react";
import * as T from "three";
import {useArt} from "./anime/Illustration";
import {tones} from "./anime/pigment";

// Swatch, grain scale and paint strength in the shared illustrated atlas.
const surfaces={
  soil:[8,2,.93],grass:[0,3,.78],boards:[3,1.8,.76],walnut:[3,.84,.76],cement:[5,2,.42],stucco:[6,1.32,.21],
  marble:[5,1.5,.48],steel:[4,.7,.132],enamel:[5,2.2,.109],palm:[3,1.3,.44],
  plaster:[5,1.18,.22],cotton:[9,.64,.42],leather:[10,.6,.34],brick:[2,1.44,.82],
  tile:[5,1.88,.67],rock:[6,2,.87],bark:[3,1.86,.8],oak:[3,1.74,.74],
} as const;
export type Finish=keyof typeof surfaces;
type SurfaceProps=Omit<JSX.IntrinsicElements["meshStandardMaterial"],"attach"|"onBeforeCompile">&{
  kind:Finish;street?:unknown;room?:string;span?:number;relief?:number;contrast?:number;bevel?:number;
};
const vertex=/* glsl */`
  #include <common>
  #include <morphtarget_pars_vertex>
  varying vec3 tint,local,facet,point,worldNormal;
  uniform vec3 base;
  void main(){
    tint=base;
    #ifdef USE_COLOR
      tint*=color;
    #endif
    #include <morphinstance_vertex>
    #include <beginnormal_vertex>
    #include <morphnormal_vertex>
    #include <begin_vertex>
    #include <morphtarget_vertex>
    vec4 p=vec4(transformed,1.);
    vec3 n=objectNormal;
    #ifdef USE_INSTANCING
      p=instanceMatrix*p;
      n=mat3(instanceMatrix)*n;
    #endif
    #ifdef USE_INSTANCING_COLOR
      tint*=instanceColor;
    #endif
    worldNormal=normalize(mat3(modelMatrix)*n);
    local=position;facet=normal;
    point=(modelMatrix*p).xyz;
    gl_Position=projectionMatrix*viewMatrix*vec4(point,1.);
  }
`;
const fragment=/* glsl */`
  ${tones}
  ${lamplight}
  uniform sampler2D groundMap,costume;
  uniform vec3 tile;
  varying vec3 tint,local,facet,point,worldNormal;
  void main(){
    vec3 a=abs(facet);
    vec2 p=(a.y>max(a.x,a.z)?local.xz:a.x>a.z?local.zy:local.xy)/tile.y;
    float i=mod(tile.x,9.);
    vec2 q=(vec2(mod(i,3.),2.-floor(i/3.))+.013+.974*fract(p))/3.;
    vec3 mark=tile.x>=9.?textureGrad(costume,q,dFdx(p)/3.,dFdy(p)/3.).rgb:
      textureGrad(groundMap,q,dFdx(p)/3.,dFdy(p)/3.).rgb;
    float l=dot(worldNormal,sunward);
    float shade=.733+.243*smoothstep(-.19,.014,l)+.071*max(.0,l);
    vec3 rgb=pow(tint,vec3(.4545))*mix(vec3(1.),mark*.93+.263,tile.z);
    gl_FragColor=vec4(distanceTint(localLight(rgb*shade,point),distance(point,cameraPosition)),1.);
  }
`;
export function Surface({kind,span,contrast,side,color,vertexColors=true}:SurfaceProps){
  const art=useArt();
  const uniforms=useMemo(()=>{
    const [i,metres,weight]=surfaces[kind];
    return {...art.u,tile:{value:new T.Vector3(i,span??metres,contrast??weight)},
      base:{value:new T.Color((color??0xffffff) as T.ColorRepresentation)}};
  },[art,kind,span,contrast,color]);
  return <shaderMaterial uniforms={uniforms} vertexShader={vertex} fragmentShader={fragment}
    vertexColors={vertexColors} side={side} toneMapped={false}/>;
}
