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
  vec3 orbital=(vRest-uEyes.xyz)/uEyes.w;
  float side=sign(orbital.x);
  vec2 local=orbital.xy-vec2(.5*side,-.004);
  // Put the camera in the rotating eye frame. Refract its ray through
  // a shallow spherical cap, then meet the iris below the clear surface.
  vec2 fixation=uGaze-vec2(side*uVergence,0.);
  vec2 c=cos(fixation),s=sin(fixation);
  vec3 viewer=normalize(uEyeView-vFace);
  viewer.yz=mat2(c.y,s.y,-s.y,c.y)*viewer.yz;
  viewer.xz=mat2(c.x,s.x,-s.x,c.x)*viewer.xz;
  float cap=sqrt(max(.0016,.163*.163-dot(local,local)));
  vec3 transmitted=refract(-viewer,normalize(vec3(local,cap)),.741);
  vec2 iris=local+transmitted.xy*max(0.,cap-.132)/max(.21,-transmitted.z);
  float r=length(iris);
  float aa=clamp(.59*fwidth(r),.0017,.033);
  float a=atan(iris.y,iris.x+.00001);
  float spokes=cos(83.*a+5.*sin(16.*a+23.*r)+62.*r);
  float striae=spokes*.14+.138*sin(143.*a-136.*r)+.207*sin(27.*a+32.*r);
  vec3 pigment=uIris*(.792+striae*(1.-smoothstep(.002,.009,aa)));
  float pupil=.035+clamp((uFill-.068)*.096,.0,.019);
  float centre=exp(-pow(abs(r-pupil-.014)*75.,2.));
  pigment+=vec3(.063,.024,.009)*centre;
  // Light that passes through the cornea favours the far iris wall.
  pigment*=1.-3.73*iris.y+.093*sin(11.*a+.4);
  pigment=mix(pigment,vec3(.011,.008,.007),smoothstep(.076,.095,r));
  pigment=mix(vec3(.002,.0018,.002),pigment,smoothstep(pupil-aa,pupil+.002+aa,r));
  vec3 white=mix(vec3(.358,.337,.313),vec3(.264,.151,.137),smoothstep(.096,.225,r));
  diffuseColor.rgb=mix(pigment,white,smoothstep(.095-aa,.097+aa,r));

  float x=abs(vFace.x)-.5;
  vec3 curve=vec3(1.,x,x*x);
  float hi=dot(curve,uUpper),lo=dot(curve,uLower);
  float mh=hi+trackLid(vec2(vFace.x,hi),uGaze).x+.007;
  float ml=lo+trackLid(vec2(vFace.x,lo),uGaze).x-.005;
  float fold=-.051+.034*pow(clamp(abs(x)*3.94,0.,1.),2.)+.018*x;
  float closing=uBlink+(1.-uBlink)*uFeeling.z;
  float up=mix(mh,fold,closing)-vFace.y;
  float down=vFace.y-mix(ml,fold,closing);
  float corner=smoothstep(.116,.216,abs(x));
  float topLight=smoothstep(-.006,.098,up);
  float rim=smoothstep(-.005,.031,down);
  eyeCover=mix(.252,.952,topLight)*mix(.61,1.,rim)*(1.-.49*corner);
  diffuseColor.rgb*=eyeCover;
  // Soft bounce from below the brim through the curved iris stroma.
  // The lower rim remains readable when the upper lid shades the pupil.
  float rimLight=(1.-smoothstep(.077,.098,r))*smoothstep(pupil-.003,pupil+.014,r);
  float caustic=exp(-pow(abs(r-.062)*49.,2.))*smoothstep(-.013,.062,-iris.y);
  irisScatter=eyeCover*(rimLight*(.184+.395*caustic)*pigment+.042*diffuseColor.rgb);
  // The cornea is smaller than the polygonal globe. Intersect a lens
  // half-vector in local eye space to preserve a soft catchlight below
  // a visor, including when gaze and camera move in opposite directions.
  vec2 spark=.163*normalize(viewer+normalize(vec3(-.412,.115,1.))).xy;
  float beam=length((local-spark)*vec2(.83,1.));
  float falloff=1.-smoothstep(.0046,.0115+aa,beam);
  eyeFlash=falloff*smoothstep(.0,.014,min(up,down))*(1.-corner)
    *(.009/(.009+aa))*(1.-smoothstep(.52,.89,closing));
  // A moist lower edge catches a thin band of skylight. Fade towards
  // both corners, at a blink, and once the line becomes sub-pixel.
  float gap=abs(down-.008);
  float pixel=clamp(fwidth(vFace.y),.001,.067);
  tearLine=(1.-smoothstep(.0021,.0048+pixel,gap))*(1.-corner)*(1.-closing)
    *(.0045/(.0045+pixel))*(.72+.28*sin(x*55.+1.));
`;
