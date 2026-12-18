import * as THREE from "three";
import {APARTMENTS} from "@eden/shared";
import {MeshBuilder,TAU,type XYZ} from "./geometry";

export type RoomFinish="apartment"|"hotel"|"quilt";

// Reuse the joinery and emitter batches, including the shadowing end rings.
export function readingLamp(brass:MeshBuilder,light:MeshBuilder,x:number,y:number,z:number) {
  const gilt="#b8874c";
  const ring=(a:number,h:number,r:number):XYZ=>[x+Math.cos(a)*r,y+h,z+Math.sin(a)*r];
  const n=20;
  for(let i=0;i<n;i++) {
    const a=i*TAU/n,b=(i+1)*TAU/n;
    light.quad(ring(a,0,.123),ring(a,.154,.086),ring(b,.154,.086),ring(b,0,.123),
      i%2?"#ffdc98":"#ebbe7d");
    for(const [h,r] of [[0,.125],[.151,.09]]) {
      brass.quad(ring(a,h,r),ring(a,h+.008,r),ring(b,h+.008,r),ring(b,h,r),gilt);
    }
  }
  light.ellipsoid([x,y+.042,z],[.062,.067,.062],"#fff2c8");
  brass.beam([x,y+.151,z],[x,y+.158,z],.088,gilt);
}

const quilt=/* glsl */ `
  // Two lines of topstitching along the binding and soft diamond quilting.
  vec2 q=vCorners*vec2(1.89,1.61);
  vec2 diagonal=vec2(q.x-q.y,q.x+q.y)*4.84;
  vec2 dWidth=max(vec2(.001),fwidth(diagonal));
  vec2 seam=1.-smoothstep(vec2(.0),dWidth+.024,abs(fract(diagonal+.5)-.5));
  seam*=1.-smoothstep(vec2(.022),vec2(.114),dWidth);
  float hem=min(vCorners.y,1.-vCorners.y);
  float cut=abs(abs(hem-.072)-.0065);
  float thread=1.-smoothstep(.00046,.0015+fwidth(hem),cut);
  float stitch=smoothstep(.19,.42,fract(q.x*159.))*(1.-smoothstep(.08,.57,fwidth(q.x)*159.));
  float quilted=max(seam.x,seam.y)*smoothstep(.078,.091,hem);
  outgoingLight*=1.-.184*quilted-.31*thread;
  outgoingLight+=diffuseColor.rgb*.27*thread*stitch;
`;

const apartment=/* glsl */ `
  vec3 apt=vMetres-uHome.xyz;
  vec2 local=abs(apt.xz);
  float h=mod(apt.y+.16,uHome.w)-.16;
  if(apt.y>-.03 && local.x>.92 && local.x<3.82 && local.y<3.78){
    // Recess, headboard and desk contact shadows repeat with the slab.
    vec2 edge=min(local-vec2(.95,.046),vec2(3.738,3.703)-local);
    float junction=exp(-10.*max(0.,min(edge.x,edge.y)));
    float base=exp(-5.*abs(h-.08));
    float recess=exp(-7.*abs(local.y-3.22))*exp(-5.*max(0.,h-1.15));
    vec3 offset=vec3(local.x,h,local.y)-vec3(3.343,1.525,3.014);
    float shade=exp(-3.55*dot(offset,offset));
    float cue=exp(-5.72*abs(h-1.201)-2.24*abs(local.y-3.12));
    outgoingLight*=1.-.24*junction-.265*base-.19*recess;
    outgoingLight+=diffuseColor.rgb*vec3(1.,.57,.236)*(1.27*shade+cue*.28);
  }
`;

const hotel=/* glsl */ `
  vec3 suite=vec3(abs(vMetres.x),vMetres.y,vMetres.z);
  vec3 lamp=suite-vec3(2.061,1.79,2.391);
  vec3 drop=suite-vec3(1.638,1.32,-1.789);
  float glow=1.83*exp(-dot(lamp*vec3(4.24,1.384,5.44),lamp));
  glow+=1.56*exp(-dot(drop,drop)*2.96);
  float skirt=exp(-4.4*abs(suite.y-.086));
  float wall=exp(-9.*abs(suite.x-2.817))+exp(-9.*abs(abs(suite.z)-2.51));
  float trim=exp(-5.1*abs(suite.y-3.316)-2.6*abs(suite.x-2.785));
  outgoingLight*=1.-.267*skirt-.091*wall;
  outgoingLight+=diffuseColor.rgb*vec3(1.,.567,.237)*(glow+trim*1.37);
`;

const home=new THREE.Vector4(APARTMENTS.x,APARTMENTS.lobbyHeight+.14,APARTMENTS.z,APARTMENTS.floor);
export function addRoomFinish(shader:THREE.WebGLProgramParametersWithUniforms,style:RoomFinish) {
  if(style==="apartment"){
    shader.uniforms.uHome={value:home};
    shader.fragmentShader="uniform vec4 uHome;\n"+shader.fragmentShader;
  }
  const finish=style==="quilt"?quilt:style==="hotel"?hotel:apartment;
  shader.fragmentShader=shader.fragmentShader.replace("#include <opaque_fragment>",finish+"\n#include <opaque_fragment>");
}
