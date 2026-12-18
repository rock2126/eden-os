import * as THREE from "three";
import type {ResidentAppearance,ResidentModel} from "@eden/shared";
import type {Visitor} from "./coastMotion";

import cuts from "./haircuts.json";
// Median brightness at the unlit roots of the different source atlases.
const levels:Record<string,[number,string]>={
  afro01:[23,"#231c1a"],bob01:[43,"#382926"],bob02:[137,"#aa8a6e"],
  braid01:[32,"#251e1a"],long01:[45,"#4c3122"],ponytail01:[65,"#573326"],
  short01:[39,"#2e2321"],short02:[63,"#493429"],short03:[66,"#4c3021"],short04:[44,"#382c26"]
};
export const hairStyle=(model:ResidentModel,visitor?:Visitor)=>cuts[visitor??model];

export function hairPigment(appearance:ResidentAppearance,visitor?:Visitor){
  const style=hairStyle(appearance.model,visitor);
  const [average,color]=levels[style];
  const hue=new THREE.Color(color).lerp(new THREE.Color(appearance.hair),
    visitor?.95:appearance.blend?.62:.234);
  return {hue,average:average/255,coiled:style==="afro01"};
}

export const hairTone=/* glsl */`
  hairLayer=true;
  float strand=dot(diffuseColor.rgb,vec3(.3,.6,.1));
  vec3 old=mix(diffuseColor.rgb,(.06+strand*3.42)*uHair,uSkinBlend>0.?.69:.44);
  float range=1.-smoothstep(1.85,4.47,length(vViewPosition));
  float amount=uFocus*range;
  if(amount>.0){
    vec2 atlas=(vMapUv*vec2(2048.,1536.)-vec2(1.5,1025.5))/vec2(1021.,509.);
    vec4 coat=texture2D(uFibre,clamp(atlas,.002,.998));
    fibreDetail=coat.z;
    direction=(coat.xy*2.-1.)*amount;
    float gain=clamp(coat.b/uRoots.w,.165,2.64);
    if(uCoiled)gain=.49+.354*gain;
    vec3 pigment=uRoots.xyz*(.085+pow(gain,1.34));
    float shine=smoothstep(1.36,2.63,gain);
    pigment+=vec3(.033,.031,.029)*shine;
    diffuseColor.rgb=mix(old,pigment,.91*amount);
    diffuseColor.a=mix(diffuseColor.a,coat.a,amount);
  }else{
    diffuseColor.rgb=old;
  }
`;

// Two channels encode the axis without imposing a sign. Transform the
// cut's measured curvature through the deformed UV tangent frame.
export const hairNormals=/* glsl */`
  if(hairLayer){
    // Double-sided cards can face inward on a tightly curled cut.
    // Its canopy normal points outwards on both sides of the ribbon.
    if(uCoiled&&!gl_FrontFacing)normal=-normal;
    float reliability=min(1.,length(direction)*1.87)*(uCoiled?.261:1.);
    float turn=.5*atan(direction.y,direction.x+.00001);
    vec2 along=vec2(cos(turn),sin(turn));
    vec3 thread=tbn[0]*along.x*.665+tbn[1]*along.y;
    if(dot(thread,thread)>.000001)hairAxis=normalize(thread);
    fibreStrength=reliability;
    vec3 lateral=cross(normal,hairAxis);
    float emboss=clamp((dFdx(fibreDetail)+dFdy(fibreDetail))*1.18,-.246,.246);
    normal=normalize(normal+lateral*emboss*reliability);
  }
`;
