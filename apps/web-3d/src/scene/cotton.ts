// The fitted jersey and trousers occupy two different material panels.
// Sleeve distance and neckline are measured along the cut before skinning.
export const secondFabric=/* glsl */`
  vec3 clothPoint=(uCutBind*vec4(vRest,1.)).xyz;
  float chest=step(.25,vShelter.g);
  float neck=smoothstep(.503,.995,vShelter.g);
  float fromCuff=vShelter.w*.11;
  float boundary=max(neck,1.-smoothstep(.0064,.0091,fromCuff));
  float seam=1.-smoothstep(.0003,.0017,abs(fromCuff-.011));
  float gather=sin(clothPoint.x*191.+sin(clothPoint.y*39.)+3.*uSeed);
  float tension=sin(81.*clothPoint.y+12.*clothPoint.x+.31*gather+1.8*sin(clothPoint.x*17.));
  vec3 dye=mix(uOutfit,uAccent,.188+.193*uSeed);
  vec3 dark=vec3(.03,.045,.067);
  vec3 trim=vec3(.713,.641,.539);
  vec3 leg=mix(dark,vec3(.084,.123,.139),uSeed);
  vec3 top=mix(vec3(.201,.296,.257),dye,.29);
  if(uCut<1.5){
    // Washed cotton. Keep a little of both parental colours. The fine
    // heather is different from the ribbing around the neck and sleeves.
    top=mix(vec3(.516,.489,.454),dye,.48)+vec3(.027,.011,.012);
    top=mix(top,top.bgr,.16*step(.5,uSeed));
    trim=top*.53;
    leg=top*.67;
    float warp=clothPoint.y*616.+sin(clothPoint.x*142.);
    float marle=sin(warp)*sin(clothPoint.x*413.)*.056;
    top*=1.+marle*(1.-smoothstep(.91,3.1,fwidth(warp)));
    float line=clothPoint.y*72.+.06*gather;
    float stripe=smoothstep(.922,.991,sin(line))*(1.-smoothstep(.113,1.14,fwidth(line)));
    top*=1.-stripe*.132*step(.41,uSeed);
  }else if(uCut<2.5){
    top=mix(vec3(.169,.238,.086),vec3(.423,.299,.126),uSeed);
    trim=vec3(.079,.102,.027);
  }else if(uCut<3.5){
    top=mix(vec3(.153,.076,.051),vec3(.286,.167,.064),uSeed);
    trim=dark;
  }else if(uCut<4.5){
    top=vec3(.775,.73,.639);
    trim=vec3(.167,.047,.031);
    leg=dark*.51;
  }else if(uCut<5.5){
    top=mix(dye,vec3(.62,.544,.427),.52);
  }else if(uCut<6.5){
    top=mix(vec3(.042,.231,.215),vec3(.116,.212,.34),uSeed);
    trim=top*.57;
    leg=top*.86;
  }else if(uCut<7.5){
    top=mix(vec3(.256,.064,.047),dye,.36);
  }else if(uCut<8.5){
    top=mix(vec3(.034,.031,.024),dye,.05);
    trim=vec3(.327,.208,.113);
  }else if(uCut<9.5){
    // Nautical jersey with two thin brass stripes at each sleeve.
    top=vec3(.811,.786,.697);
    trim=vec3(.017,.042,.074);
    leg=vec3(.018,.038,.068);
    float tape=1.-smoothstep(.001,.0026,min(abs(fromCuff-.018),abs(fromCuff-.025)));
    top=mix(top,vec3(.473,.279,.063),tape*(1.-neck));
  }else{
    vec3 madder=mix(dye,uOutfit,.71);
    top=mix(vec3(.72,.637,.501),madder,.814);
    trim=mix(vec3(.622,.54,.381),top,.47);
    leg=mix(vec3(.691,.601,.455),vec3(.047,.088,.121),uSeed);
  }
  float binding=sin((clothPoint.x+clothPoint.z*.671)*1094.);
  vec3 cotton=mix(leg,top,chest);
  cotton=mix(cotton,trim*(1.+binding*.071),boundary*chest);
  float fold=1.-smoothstep(.055,.251,abs(clothPoint.y+.013));
  float creases=1.-.211*seam+.057*tension*fold+.025*gather*fold;
  diffuseColor=vec4(cotton*creases,1.);
`;
