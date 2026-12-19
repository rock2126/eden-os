// Subcutaneous colour follows the skeleton, not the atlas seams. The
// additional dermis channel packs local pigment (below .42) and bead
// heights (above .55), sharing their footprint with the pore normals.
export const skinVessels=/* glsl */`
  vec3 limb=(uCutBind*vec4(vRest,1.)).xyz;
  limb.x=abs(limb.x);
  vec3 delta=limb-uElbow;
  float elbow=1.-smoothstep(.028,.112,length(delta));
  float patella=1.-smoothstep(.044,.161,length(limb-uKnee));
  float hand=1.-smoothstep(.047,.162,length(limb-uWrist));
  vec3 ray=normalize(uWrist-uElbow);
  float palm=hand*smoothstep(.011,.073,dot(limb-uWrist,ray));
  float joints=.66*elbow+.55*patella+.23*hand+.54*palm;
  float faceSide=1.-smoothstep(.78,1.53,abs(p.x));
  float cheek=front*faceSide*exp(-6.*pow(abs(abs(p.x)-.743),2.)-9.*pow(abs(p.y+.517),2.));
  float temple=(1.-smoothstep(.61,1.22,abs(p.y-.21)))*faceSide;
  float chin=front*exp(-7.*p.x*p.x-14.*pow(abs(p.y-uMouth+.431),2.));
  float activity=uResponse.x*(.138+.41*center+.91*cheek+.23*ears+.39*chin);
  diffuseColor.rgb*=1.+vec3(.096,-.116,-.127)*(joints+activity);
  if(edgeFade>.0){
    float skinMark=texture2D(uDermis,poreUv*.83+vec2(.198,.272)).a;
    float colour=clamp(skinMark-.481,-.084,.077);
    float pigment=1.-smoothstep(.176,.429,skinMark);
    float freckles=(.19+.7*cheek+.21*center)*(1.-lip)*(.26+.79*uSeed);
    diffuseColor.rgb*=1.+edgeFade*(vec3(.367,.913,.861)*colour-
      vec3(.39,.545,.62)*pigment*freckles);
    // The local slope of the wet layer drives reflections. Fade the
    // microscopic highlights before they can shimmer at wide angles.
    float sweat=uResponse.y;
    float rain=uResponse.z;
    float forehead=smoothstep(.126,.478,p.y)*temple;
    float socketShade=1.-smoothstep(.12,.287,abs(p.y));
    float cover=1.-.89*socketShade*front*faceSide;
    float gloss=clamp(rain+.82*sweat*(.34+.417*temple+.51*forehead+.31*center+.2*cheek),0.,1.);
    wetFilm=gloss*cover*edgeFade*(1.-.87*vShelter.x);
    float dome=smoothstep(.66-.113*wetFilm,.987,skinMark);
    bead=wetFilm*dome;
    skinRelief+=.00054*bead;
    diffuseColor.rgb*=1.-.096*wetFilm-.097*bead;
    moisture=mix(moisture,1.,.667*wetFilm);
  }
`;

// Damp cloth absorbs more light at the neck, between the shoulders
// and just under the sleeves. Use the same rest frame as the cut.
export const dampThreads=/* glsl */`
  if((uResponse.y+uResponse.z)>.015 && length(vViewPosition)<9.){
    vec3 rest=(uCutBind*vec4(vRest,1.)).xyz;
    float side=abs(rest.x);
    float shoulder=side-.171;
    float underarm=1.-smoothstep(.035,.14,length(vec2(shoulder,rest.y-.31)));
    float collar=1.-smoothstep(.096,.225,length(rest-uThroat));
    float back=exp(-99.*rest.x*rest.x-24.*pow(abs(rest.y-.32),2.))*(1.-smoothstep(-.074,.035,rest.z));
    float pattern=texture2D(uDermis,vMapUv*vec2(9.13,6.85)+vec2(uSeed,.718)).b;
    float absorption=clamp(.53*underarm+.823*collar+.666*back,0.,1.);
    float reached=smoothstep(.047,.561,absorption*uResponse.y+.39*(pattern-.5));
    float caught=.44+.46*smoothstep(-.13,.34,rest.y);
    float wet=min(1.,reached+caught*uResponse.z)*(1.-smoothstep(5.61,9.,length(vViewPosition)));
    diffuseColor.rgb*=1.-wet*vec3(.314,.278,.233);
    textileRoughness=mix(textileRoughness,.427,.69*wet);
  }
`;

// A small movement of the rib cage through both skin and the shirt.
// Keep seams aligned where a collar or armhole exposes the skin.
export const chestMotion=/* glsl */`
  if(uv.y<.666667){
    vec3 rest=(uCutBind*vec4(position,1.)).xyz;
    float rib=smoothstep(.047,.226,rest.y)*(1.-smoothstep(.331,.472,rest.y))*
      (1.-smoothstep(.122,.236,abs(rest.x)));
    float front=smoothstep(-.071,.13,rest.z);
    float rise=rib*uResponse.w;
    transformed.z+=rise*(.0078*front-.002);
    transformed.y+=rise*.00336;
    transformed.x+=rise*.015*rest.x;
  }
`;
