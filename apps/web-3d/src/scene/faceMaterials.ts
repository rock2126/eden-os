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
  designer:20,
  director:4,
  fern:17,
  harbor:16,
  iris:22,
  journal:12,
  lake:15,
  maker:18,
  ochre:21,
  orchid:14,
  pearl:2,
  runner:8,
  student:11,
  timber:6,
  willow:23,
  writer:19,
  maris:24,dune:25,coral:26,lagoon:27,
};
export const portraitTile=(model:string)=>sources[model]??-1;

// Iris pigment is inherited independently of clothing and hairstyles.
export const irisTint=(model:string)=>["bay","journal","maker","dawn"].includes(model)?"#4f6973":
  ["broker","designer","maker"].includes(model)?"#5e6948":"#54392a";

export const cornea=/* glsl */`
  // In bind space the corneal apex sits at z=0. The orbital rim is
  // another UV island, so this pattern follows the moving eyeball only.
  vec3 orbital=(vRest-uEyes.xyz)/uEyes.w;
  vec2 local=orbital.xy-vec2(.5*sign(orbital.x),-.004);
  float r=length(local)*.914;
  float aa=clamp(.67*fwidth(r),.003,.031);
  float a=atan(local.y,local.x+.00001);
  float radial=.113*cos(53.*a+126.*r)+.10*sin(123.*a-113.*r)+.194*sin(21.*a);
  vec3 pigment=uIris*(.91+radial*(1.-smoothstep(.003,.008,aa)));
  pigment+=vec3(.062,.023,.005)*exp(-pow(abs(r-.053)*65.,2.));
  pigment=mix(pigment,vec3(.012,.009,.008),smoothstep(.066,.091,r));
  float pupil=.036+clamp((uFill-.068)*.088,.0,.018);
  pigment=mix(vec3(.002,.0018,.002),pigment,smoothstep(pupil-aa,pupil+.003+aa,r));
  vec3 white=mix(vec3(.416,.399,.371),vec3(.254,.174,.165),smoothstep(.088,.24,r));
  diffuseColor.rgb=mix(pigment,white,smoothstep(.091-aa,.092+aa,r));
  vec2 socketPos=vFace.xy-vec2(.50*sign(vFace.x),-.008);
  float shade=1.-smoothstep(-.044,.082,socketPos.y+.69*socketPos.x*socketPos.x);
  diffuseColor.rgb*=mix(.115,.826,shade)*(1.-.41*smoothstep(.089,.204,r));
`;
