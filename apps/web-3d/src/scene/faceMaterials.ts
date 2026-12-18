// Column and row in the high-resolution atlas baked by scripts/face-atlas.mjs.
const sources:Record<string,number>={
  architect:3,
  artist:10,
  atlas:1,
  bay:5,
  broker:13,
  courier:9,
  cove:0,
  dawn:7,
  designer:12,
  director:4,
  fern:11,
  harbor:11,
  iris:8,
  journal:12,
  lake:15,
  maker:13,
  ochre:12,
  orchid:14,
  pearl:2,
  runner:8,
  student:11,
  timber:6,
  willow:8,
  writer:9,
};
export const portraitTile=(model:string)=>sources[model]??-1;

// Iris pigment is inherited independently of clothing and hairstyles.
export const irisTint=(model:string)=>["bay","journal","maker","dawn"].includes(model)?"#4f6973":
  ["broker","designer","ochre"].includes(model)?"#5e6948":"#54392a";

export const cornea=/* glsl */`
  // In bind space the corneal apex sits at z=0. The orbital rim is
  // another UV island, so this pattern follows the moving eyeball only.
  vec3 orbital=(vRest-uEyes.xyz)/uEyes.w;
  vec2 local=orbital.xy-vec2(.5*sign(orbital.x),-.004);
  float r=length(local)*.914;
  float aa=clamp(.67*fwidth(r),.003,.031);
  float a=atan(local.y,local.x);
  float radial=.113*cos(53.*a+126.*r)+.10*sin(123.*a-113.*r)+.194*sin(21.*a);
  vec3 pigment=uIris*(.91+radial*(1.-smoothstep(.003,.008,aa)));
  pigment+=vec3(.062,.023,.005)*exp(-pow(abs(r-.053)*65.,2.));
  pigment=mix(pigment,vec3(.012,.009,.008),smoothstep(.066,.091,r));
  pigment=mix(vec3(.003,.002,.002),pigment,smoothstep(.038-aa,.041+aa,r));
  vec3 white=mix(vec3(.472,.451,.417),vec3(.32,.219,.208),smoothstep(.088,.24,r));
  diffuseColor.rgb=mix(pigment,white,smoothstep(.091-aa,.092+aa,r));
  float shade=1.-smoothstep(-.048,.07,local.y+.74*local.x*local.x);
  diffuseColor.rgb*=mix(.17,.84,shade)*(1.-.41*smoothstep(.089,.204,r));
  float catchlight=length(local-vec2(-.039,.024));
  diffuseColor.rgb+=vec3(.94,.97,1.)*(1.-smoothstep(.002,.016+aa,catchlight))*.95;
  diffuseColor.rgb+=vec3(.18,.16,.143)*(1.-smoothstep(.001,.009+aa,length(local-vec2(.049,-.025))));
`;
