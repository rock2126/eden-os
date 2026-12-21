import {skinVessels} from "./perspiration";
import {hairNormals} from "./groom";
// Conformal lighting fields come from scripts/bake-shelter.mjs. All four
// channels are attached to the animation mesh, including the distant LOD.
export const frameVertex=/* glsl */`
  attribute vec4 _shelter;
  varying vec4 vShelter;
`;

export const opticalNormal=/* glsl */`
  vShelter=_shelter;
  if(uCoiled&&uv.x<.5&&uv.y>.66667){
    vec3 radial=(position-uEyes.xyz)/uEyes.w-vec3(0.,.262,-1.29);
    objectNormal=normalize(mix(normalize(radial),objectNormal,.176));
  }
  if(uv.x>.75&&uv.x<.875&&uv.y>.66667&&uv.y<.83333){
    vec3 centre=(position-uEyes.xyz)/uEyes.w;
    vec3 cornea=centre-vec3(.496*sign(centre.x),-.005,-.155);
    vec2 fixation=uGaze-vec2(sign(centre.x)*uVergence,0.);
      vec2 c=cos(fixation),s=sin(fixation);
    cornea.xz=mat2(c.x,-s.x,s.x,c.x)*cornea.xz;
    cornea.yz=mat2(c.y,-s.y,s.y,c.y)*cornea.yz;
    objectNormal=normalize(cornea);
  }
`;

export const anatomy=/* glsl */`
  varying vec4 vShelter;
  uniform sampler2D uDermis,uFibre;
  uniform vec4 uRoots;
  uniform float uFocus;
  uniform bool uCoiled;
  vec2 direction=vec2(.0);
  float fibreDetail=.0,fibreStrength=.0;
  uniform float uSeed;
  uniform vec4 uResponse;
  uniform vec3 uElbow,uWrist,uKnee,uThroat;
  float wetFilm=0.,bead=0.;
  vec3 irisScatter=vec3(.0);
  float eyeCover=1.,eyeFlash=0.,tearLine=0.,skinRelief=0.;
  vec3 surfaceGradient(vec3 pos,vec3 n,float height,float limit){
    vec3 du=dFdx(pos),dv=dFdy(pos);
    vec3 across=cross(dv,n),along=cross(n,du);
    float det=dot(du,across);
    vec3 grad=sign(det)*(dFdx(height)*across+dFdy(height)*along)/max(1.e-10,abs(det));
    return normalize(n-grad*min(1.,limit/max(1.e-6,length(grad))));
  }
  float furrow(float d){
    return exp(-d*d)-.364*exp(-.69*(d-1.41)*(d-1.41));
  }
  bool skinLayer=false,eyeLayer=false,hairLayer=false,clothLayer=false;
  float moisture=.0,lip=.0,poreGain=.0,translucent=.0;
  vec3 grain=vec3(.5),hairAxis=vec3(0.,1.,0.);
`;

export const complexion=/* glsl */`
  skinLayer=true;
  vec2 poreUv=vMapUv*vec2(23.7,17.775)+vec2(uSeed,.71*uSeed);
  vec2 pixel=fwidth(poreUv)*512.;
  poreGain=(1.-smoothstep(1.75,6.55,max(pixel.x,pixel.y)))*
    (1.-smoothstep(2.05,4.55,length(vViewPosition)));
  if(poreGain>.001){
    grain=texture2D(uDermis,poreUv).rgb;
    vec3 more=texture2D(uDermis,poreUv*.37+vec2(.472,.075)).rgb;
    grain=grain*.77+more*.23;
  }
  float front=smoothstep(-.52,-.164,p.z);
  float center=exp(-5.*p.x*p.x-1.53*pow(abs(p.y+.29),2.))*front;
  vec2 mouth=vec2(p.x,(p.y-uMouth)+.016-.054*abs(p.x));
  lip=(1.-smoothstep(.76,1.07,length(mouth*vec2(2.58,6.43))))*front;
  float bags=exp(-21.*socket.x*socket.x-122.*pow(abs(socket.y+.109),2.))*front;
  float wet=exp(-.36*pow(abs(socket.x)*3.96,4.)-1650.*pow(abs(curved+.016),2.))*front;
  moisture=clamp(.93*center+.32*bags+.77*lip+.81*wet,0.,1.);
  vec3 flushed=vec3(.107,-.045,-.041);
  float ears=smoothstep(.97,1.26,abs(p.x))*(1.-smoothstep(.39,.82,abs(p.y+.28)));
  float fingers=smoothstep(4.,7.,-p.y);
  translucent=max(.51*fingers,ears*.87)+.021;
  float warmth=.61*ears+.57*center+.44*bags+.35*lip;
  diffuseColor.rgb*=vec3(1.,.986,.976)+flushed*warmth;
  vec2 tilePos=vMapUv*vec2(4096.,3072.)-vec2(1504.,800.);
  float margin=abs(tilePos.y-258.32);
  float corner=(margin-66.)/21.;
  float lashMask=front*smoothstep(41.,59.,margin)*(1.-smoothstep(84.,91.,margin));
  float upperLine=tilePos.x-(202.5+3.7*corner*corner);
  float lowerLine=tilePos.x-(221.5-4.1*corner*corner);
  float edgeFade=1.-smoothstep(1.6,6.,length(vViewPosition));
  float top=exp(-.118*upperLine*upperLine);
  float base=exp(-.183*lowerLine*lowerLine);
  diffuseColor.rgb*=1.-lashMask*edgeFade*(top*.764+base*.236);
  moisture=max(moisture,base*lashMask*.84);
  // Soft tissue gathers beside the mouth and at the outer eye when
  // the cheek rises. These are relief heights in metres, evaluated on
  // the undeformed face to keep them registered while talking.
  if(edgeFade>.0&&front>.0&&abs(p.x)<1.265&&abs(p.y)<1.76){
    float ax=abs(p.x),lift=max(0.,uFeeling.x);
    float incline=(p.y-uMouth)*2.26;
    float line=.455+.051*lift-.093*incline-.128*incline*incline;
    float path=(ax-line)*24.6;
    float side=smoothstep(-.273,.017,incline)*(1.-smoothstep(.68,1.028,incline));
    float fold=side*(.183+.73*lift+.119*uSpeech)*furrow(path);
    float cornerMask=smoothstep(.675,.79,ax)*(1.-smoothstep(.83,1.167,ax));
    float crease=cornerMask*(lift+.47*uFeeling.z)*(
      furrow(53.*(p.y+.049+.281*(ax-.69)))+.54*furrow(66.*(p.y+.116+.54*(ax-.69))));
    float brow=pow(max(0.,-uFeeling.y),.8)*smoothstep(.01,.16,p.y)*(1.-smoothstep(.273,.525,p.y));
    float frown=brow*furrow((ax-.072-.154*p.y)*39.);
    float lipDetail=lip*exp(-1.8*ax)*sin(215.*p.x+.72*sin(77.*p.x+7.*p.y))*
      (1.-smoothstep(.004,.017,fwidth(p.x)));
    float raised=front*edgeFade*(.388*fold+.142*crease+.293*frown+.014*lipDetail);
    skinRelief=-.001*raised;
    diffuseColor.rgb*=1.-.249*max(.0,raised);
    moisture=clamp(moisture+.073*lipDetail+.057*uSpeech*lip,.0,1.);
  }
  // Vary the vascular tint on a longer scale than the pore normals.
  diffuseColor.rgb*=1.+vec3(.203,.258,.274)*(grain.b-.503)*poreGain;
  ${skinVessels}
`;

export const dermalNormal=/* glsl */`
  #ifdef USE_NORMALMAP_TANGENTSPACE
    if(skinLayer && poreGain>.0){
      vec2 pores=(grain.rg-.50196)*.527*poreGain*(1.-.54*lip);
      normal=normalize(normal+tbn*vec3(pores,0.));
    }
    if(skinLayer&&length(vViewPosition)<6.){
      normal=surfaceGradient(-vViewPosition,normal,skinRelief,.224+.374*bead);
    }
    ${hairNormals}
  #endif
`;

// Smooth the diffuse terminator by wavelength. Retain Three's shadowed
// incident colour, environment map, attenuation and energy-conserving GGX.
// Thin regions (ear, fingers) receive a warm transmitted lobe from behind.
export const tissueLighting=/* glsl */`
  void residentLight(const in IncidentLight light,const in vec3 pos,const in vec3 n,
    const in vec3 eye,const in vec3 clearcoat,const in PhysicalMaterial material,
    inout ReflectedLight outputLight){
    RE_Direct_Physical(light,pos,n,eye,clearcoat,material,outputLight);
    float incidence=dot(n,light.direction);
    if(skinLayer){
      vec3 reach=vec3(.305,.147,.093);
      vec3 scattering=clamp((incidence+reach)/(1.+reach),0.,1.);
      vec3 softened=scattering-max(incidence,0.);
      float back=smoothstep(-.07,.89,-incidence)*vShelter.g;
      float direction=.24+.76*max(0.,-dot(eye,light.direction));
      vec3 transmitted=vec3(1.,.243,.127)*back*direction*.738*translucent;
      outputLight.directDiffuse+=light.color*RECIPROCAL_PI*material.diffuseColor*
        (.79*softened+transmitted);
    }else if(hairLayer){
      float cone=abs(dot(hairAxis,normalize(eye+light.direction)));
      float ribbon=exp(-58.*pow(abs(cone-.114),2.));
      float broad=exp(-14.*pow(abs(cone+.215),2.));
      outputLight.directSpecular+=light.color*max(0.,incidence)*fibreStrength*
        (vec3(.021,.018,.016)*ribbon+(.009+.11*material.diffuseColor)*broad);
    }
  }

  #undef RE_Direct
  #define RE_Direct residentLight
`;

export const finishResponse=/* glsl */`
  if(skinLayer){
    material.specularColor=vec3(mix(.026,.041,moisture)+.031*bead);
  }else if(eyeLayer){
    material.roughness=clamp(.117+.26*geometryRoughness,.116,.261);
    material.specularColor=vec3(.022)*(.46+.54*eyeCover);
  }else if(hairLayer){
    material.specularColor=vec3(uCoiled?.009:.015)*(1.+.54*uResponse.z);
  }
`;

export const occlusion=/* glsl */`
  // Suppress the grazing highlight inside the mouth cavity.
  float lining=skinLayer?smoothstep(337.,347.,vMapUv.x*4096.-1504.)*
    (1.-smoothstep(363.,369.,vMapUv.x*4096.-1504.))*
    (1.-smoothstep(.319,.466,abs(vFace.x)))*smoothstep(-.43,-.043,vFace.z):.0;
  float broad=vShelter.x;
  float fine=vShelter.z;
  // Cutout cards enclose one another. Their contact loss is weaker than
  // the occlusion of a seam or a fold in opaque cloth.
  float skylight=clothLayer&&uCut>.5?broad*.52:vShelter.w;
  float strength=hairLayer?.46:eyeLayer?.52:skinLayer?.94:1.;
  float bounce=clamp(1.-strength*(.84*broad+.49*skylight+.51*fine),.116,1.);
  float contact=clamp(1.-strength*(.394*broad+.593*fine),.255,1.);
  reflectedLight.indirectDiffuse*=bounce;
  reflectedLight.indirectSpecular*=bounce*mix(1.,bounce,.39)*(1.-lining);
  reflectedLight.directDiffuse*=contact;
  reflectedLight.directSpecular*=contact*(1.-lining);
  reflectedLight.indirectDiffuse+=diffuseColor.rgb*uFill*bounce;
  reflectedLight.directDiffuse*=1.-.80*lining;
  reflectedLight.indirectDiffuse*=1.-.46*lining;
  vec3 V=normalize(vViewPosition);
  #if NUM_DIR_LIGHTS > 0
    // A broad patch of sky opposite the sun, with a warmer horizon at
    // dusk. Evaluate after direct shadows: the sky is still visible on
    // the unlit side of a face. The shelter bake masks the eye sockets,
    // nostrils, hairline and inside of a sleeve.
    if((skinLayer||clothLayer||hairLayer)&&length(vViewPosition)<14.){
      vec3 key=inverseTransformDirection(directionalLights[0].direction,viewMatrix);
      vec3 worldN=inverseTransformDirection(normal,viewMatrix);
      vec3 R=inverseTransformDirection(reflect(-V,normal),viewMatrix);
      float daylight=smoothstep(.45,2.31,directionalLights[0].color.r);
      float dusk=(1.-smoothstep(.2,.56,key.y))*daylight;
      vec3 skylobe=normalize(vec3(-key.x,.83,-key.z));
      vec3 horizon=normalize(vec3(.92*key.z,.41,-.92*key.x));
      float exposure=mix(.38,1.,daylight)*(1.-smoothstep(8.,14.,length(vViewPosition)));
      float openSky=exposure*bounce*(1.-lining);
      vec3 skylightColor=mix(vec3(.54,.709,1.),vec3(1.,.862,.729),dusk);
      float broadSky=pow(max(.0,dot(worldN,skylobe)*.73+.27),2.);
      float cheek=pow(max(.0,dot(R,horizon)),8.);
      float lobe=pow(max(.0,dot(R,skylobe)),6.);
      float fresnel=pow(1.-clamp(dot(normal,V),0.,1.),4.);
      if(skinLayer){
        float skinOpen=.67*bounce+.33*contact;
        float glisten=pow(max(0.,dot(R,skylobe)),22.)+.49*pow(max(0.,dot(R,horizon)),34.);
        float reflected=(.013+.021*moisture+.118*fresnel)*(.52*lobe+.79*cheek)
          +(.081*wetFilm+.476*bead)*glisten;
        reflectedLight.indirectSpecular+=vec3(.87,.93,1.)*reflected*skinOpen*exposure*(1.-lining);
        reflectedLight.indirectDiffuse+=diffuseColor.rgb*openSky*skylightColor*
          (.055+.196*broadSky+.071*dusk);
      }else if(clothLayer){
        reflectedLight.indirectDiffuse+=diffuseColor.rgb*skylightColor*openSky*(.023+.142*broadSky);
        reflectedLight.indirectSpecular+=skylightColor*openSky*((.019+.055*fresnel)*lobe+.008*cheek);
      }else{
        float hairRim=pow(max(.0,dot(R,key)),3.);
        reflectedLight.indirectSpecular+=openSky*(.014*skylightColor*lobe+
          .116*hairRim*(.17+fresnel)*vec3(1.,.721,.513)*daylight);
      }
    }
  #endif
  if(eyeLayer){
    // A reflection of the upper sky, expressed in world space. With head
    // motion the highlight slides across a convex cornea independent of
    // the rotating iris. Direct lamps use the real GGX highlight above.
    vec3 reflected=inverseTransformDirection(reflect(-V,normal),viewMatrix);
    float horizon=smoothstep(.073,.442,reflected.y);
    float sky=pow(max(0.,reflected.y),2.);
    float dim=(1.-min(.75,(uFill-.06)*4.1))*smoothstep(.07,.731,eyeCover);
    vec3 skyDir=normalize(vec3(-.43,.56,.71));
    float dome=length(reflected-skyDir);
    float broadening=min(.169,fwidth(dome));
    vec3 lobe=reflect(-V,normal);
    vec3 windowDir=normalize(vec3(-.326,.274,1.));
    float windowDistance=length(lobe-windowDir);
    float glint=1.-smoothstep(.049,.128+.68*broadening,windowDistance);
    float bounceLight=length(lobe-normalize(vec3(.536,-.182,1.)));
    float lower=1.-smoothstep(.026,.076+.47*broadening,bounceLight);
    float catchlight=.18+.82*dim;
    reflectedLight.indirectSpecular+=vec3(.73,.812,.969)*catchlight*
      (.73*glint+(1.-smoothstep(.034,.135+broadening,dome))*.38);
    reflectedLight.indirectSpecular+=vec3(.394,.319,.291)*lower*dim;
    reflectedLight.indirectSpecular+=vec3(.629,.707,.799)*eyeFlash*(.476+.524*dim);
    reflectedLight.indirectDiffuse+=irisScatter*(.46+.54*dim);
    reflectedLight.indirectSpecular+=mix(vec3(.011,.015,.023),vec3(.059,.086,.135),sky)*
      horizon*bounce*dim;
    reflectedLight.indirectSpecular+=vec3(.164,.159,.157)*tearLine*dim;
  }else if(skinLayer&&vFace.y>-2.4&&vMapUv.y>.574&&vMapUv.y<.659&&vMapUv.x>.377&&vMapUv.x<.462){
    // A separate island lines the palate, nostrils and inside of the
    // cheeks. These surfaces receive only indirect light.
    reflectedLight.indirectDiffuse=vec3(.016,.0023,.0021)*(.402+bounce);
    reflectedLight.directDiffuse=vec3(0.);
    reflectedLight.directSpecular=vec3(0.);
    reflectedLight.indirectSpecular=vec3(0.);
  }else if(skinLayer||clothLayer){
    float fuzz=pow(clamp(1.-dot(V,normal),0.,1.),3.4);
    float amount=skinLayer?.073*(1.-moisture):.127;
    reflectedLight.indirectSpecular+=sqrt(max(vec3(.0),diffuseColor.rgb))*fuzz*amount*bounce*(1.-lining);
  }
`;
