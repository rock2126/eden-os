// All underwater subjects share the same projected pool of light, including
// when seen through the refracting water surface. Units are linear scene RGB.
export const seaLight=/* glsl */`
  uniform float uTime, uAmp, uFreq, uDay, uDusk;
  uniform vec3 uTint, uSun;
  uniform sampler2D uLagoon, uRipples;
  float surfaceHeight(vec2 p) {
    float t=uTime*uFreq;
    return -.70+min(.58,uAmp*(sin(dot(p,vec2(.085,.03))+t)
      +.75*cos(dot(p,vec2(-.025,.105))+.82*t)+.28*sin(dot(p,vec2(.16,-.16))+1.4*t)));
  }
  vec3 subsun(){
    return normalize(vec3(uSun.x*.54,.87,uSun.z*.54));
  }
  vec3 suspended(vec3 ray,float depth){
    vec3 s=subsun();
    float v=pow(max(0.,dot(ray,s)),7.);
    float sky=pow(.5+.5*ray.y,2.);
    vec3 fog=mix(vec3(.0016,.024,.053),vec3(.014,.263,.354),sky);
    fog+=vec3(.003,.053,.061)*exp(-depth*.094);
    fog+=vec3(.11,.237,.259)*v;
    return fog*mix(.135,1.,uDay)*exp(-depth*.048);
  }
  // Integrate the light intercepted by suspended particles along the eye ray.
  // Subtracting the tilt of the refracted sunlight keeps each shaft aligned
  // in world space for close tracking shots and for the distant background.
  vec3 shafts(vec3 ray,float lengthInWater){
    if(cameraPosition.y>-.31)return vec3(0.);
    vec3 sl=subsun();
    vec2 tilt=sl.xz/sl.y;
    vec2 top=cameraPosition.xz+(-.7-cameraPosition.y)*tilt;
    vec2 uv=top*.062+vec2(.006,.009)*uTime;
    vec2 stepUV=(ray.xz-ray.y*tilt)*.062;
    float gleam=0.,sum=0.;
    float maxD=min(lengthInWater,19.);
    for(int i=0;i<8;i++){
      float d=(float(i)+.41)*maxD*.125;
      vec3 sampleLight=texture2D(uLagoon,uv+stepUV*d).rgb;
      float strength=pow(smoothstep(.394,.929,sampleLight.g),2.);
      float glow=strength*(.56+1.65*sampleLight.r);
      sum+=glow;
      gleam+=glow*exp(-.066*d);
    }
    float facing=max(0.,.39+dot(ray,sl)*.61);
    float path=1.-exp(-.117*lengthInWater);
    float a=(gleam*.052+sum*.004)*(.27+.96*facing*facing)*path;
    return vec3(.226,.598,.62)*a*uDay;
  }
  vec3 scatter(vec3 c,vec3 p){
    vec3 eye=cameraPosition-p;
    float d=length(eye);
    float path=max(0.,-(p.y+.7))/max(.001,eye.y);
    float waterPath=d*(cameraPosition.y<-.31?1.:min(1.,path));
    vec3 fog=suspended(-eye/d,max(0.,-.5*(p.y+min(-.7,cameraPosition.y))-1.));
    return mix(fog,c,exp(-waterPath*vec3(.099,.053,.049)))+shafts(-eye/d,waterPath);
  }
  float caustic(vec3 p){
    vec2 q=p.xz-p.y*subsun().xz;
    vec2 t=uTime*vec2(.022,.027);
    vec2 drift=texture2D(uLagoon,.084*q+t*.4).gb-.5;
    float a=texture2D(uLagoon,.192*q+.11*drift-t*.38).r;
    float b=texture2D(uLagoon,.141*q.yx+.05*drift+t*.53).r;
    return a*b*5.9+.53*max(a,b);
  }
  vec3 litInWater(vec3 base,vec3 p,vec3 n,float shine){
    vec3 eye=normalize(cameraPosition-p);
    float d=max(0.,-.7-p.y);
    vec3 dir=subsun();
    float diffuse=max(0.,dot(dir,n));
    float sheen=pow(max(0.,dot(normalize(dir+eye),n)),21.)*shine;
    vec3 direct=mix(vec3(.81,1.04,1.),vec3(1.01,.91,.74),uDusk);
    vec3 color=base*(vec3(.295,.46,.52)*(.8+.31*n.y)+.24);
    color+=(base*diffuse+.75*sheen)*direct*(.51+1.81*caustic(p));
    color*=mix(.157,1.,uDay)*exp(-d*vec3(.115,.05,.044));
    return scatter(color,p);
  }
`;

export const whaleVertex=/* glsl */`
  uniform mat4 bones[33];
  uniform float uTime;
  attribute vec4 surface;
  varying vec3 vWorld,vNormal,vBody;
  varying vec4 vData;
  void main(){
    vec3 p=position, n=normal;
    float pivot=p.z;
    if (surface.z==2.){
      // Each pectoral rows through a different arc. Its root follows the shoulder.
      float a=sign(p.x)*(.204*sin(.772*uTime+sign(p.x)*.41)-.064)*smoothstep(.0,.356,surface.w);
      float c=cos(a),s=sin(a);
      mat2 r=mat2(c,s,-s,c);
      vec2 root=vec2(sign(p.x)*1.108,-.54);
      p.xy=root+r*(p.xy-root); n.xy=r*n.xy;
      pivot=mix(p.z,1.83,smoothstep(0.,.253,surface.w));
    }
    if(surface.z==3.)p.y+=.104*sin(uTime*1.227-3.7)*surface.x*surface.x;
    float joint=clamp(pivot*2.+16.,0.,31.999);
    int i=int(joint);
    mat4 m=modelMatrix*(bones[i]*(1.-fract(joint))+bones[i+1]*fract(joint));
    vWorld=(m*vec4(p,1.)).xyz;
    vNormal=normalize(mat3(m)*n);
    vBody=position;vData=surface;
    gl_Position=projectionMatrix*viewMatrix*vec4(vWorld,1.);
  }
`;

export const whaleFragment=seaLight+/* glsl */`
  uniform float pattern;
  varying vec3 vWorld,vNormal,vBody;
  varying vec4 vData;
  void main(){
    vec3 V=normalize(cameraPosition-vWorld);
    float code=vData.z;
    vec2 uv=vec2(vBody.z,vBody.x*.58+vBody.y*.674)+pattern*.271;
    vec3 marks=texture2D(uLagoon,uv*.173).rgb;
    vec3 fine=texture2D(uLagoon,uv*.728).rgb;
    float weathering=marks.y-.5+(fine.y-.5)*.44;
    vec3 n=normalize(vNormal+.076*(fine.bgr-vec3(.5,.5,.186))+.024*(marks.bgr-.37));
    float gloss=.51;
    vec3 dark=vec3(.019,.027,.036)*(.823+1.19*marks.y);
    vec3 cream=vec3(.674,.715,.722)*(.81+.26*fine.g);
    vec3 base=dark;
    if(code<.5){
      float top=vData.y;
      float edge=.56+.17*pattern+.12*sin(vBody.z*1.018+1.7*pattern)+.49*weathering;
      float white=smoothstep(edge,edge+.072,-top)*smoothstep(-4.31,-1.36,vBody.z-2.5*weathering);
      float mouth=smoothstep(2.38,2.79,vBody.z)*(1.-smoothstep(.008,.053,abs(top)));
      float rib=pow(.5+.5*cos(62.*atan(vData.x,top)),3.)*white;
      base=mix(base,cream*(.96-.323*rib),white)*(1.-.78*mouth);
      base+=.026*smoothstep(.675,.82,fine.g)*smoothstep(.45,.71,marks.g);
    } else if(code>1.5&&code<3.5){
      float edge=code<2.5?smoothstep(.13,.23,vData.x+.33*weathering+.214*vData.y):
        smoothstep(.04,.1,-vNormal.y-.47+weathering*.79-.62*vData.x);
      base=mix(dark,cream,edge*(1.-.79*smoothstep(.775,.915,fine.g)));
    }else if(code>5.5){
      base=vec3(.35,.335,.266)*(.52+marks.b);
    }else if(code>3.5){
      base=code<4.5?vec3(.121,.066,.035):vec3(.002);
      gloss=2.68;
    }
    vec3 glint=normalize(V+uSun);
    float spec=.067*pow(max(0.,dot(n,glint)),12.)+
               1.51*pow(max(0.,dot(n,glint)),174.);
    float water=surfaceHeight(vWorld.xz);
    float rim=pow(1.-max(.0,dot(n,V)),3.);
    vec3 c=litInWater(base,vWorld,n,gloss)+vec3(.026,.058,.064)*rim;
    if(vWorld.y>water&&cameraPosition.y>-.32){
      float ndl=max(0.,dot(n,uSun));
      vec3 reflected=reflect(-V,n);
      float horizon=smoothstep(-.145,.27,reflected.y);
      vec3 sky=mix(vec3(.014,.073,.111),mix(vec3(.35,.59,.82),vec3(.38,.209,.153),uDusk),horizon);
      c=base*(vec3(.344,.405,.481)+uTint*(.183+1.14*ndl))+uTint*spec*gloss;
      c+=sky*(.067+.66*rim);
      c*=mix(.12,1.,uDay);
      c+=vec3(.62,.76,.83)*(1.-smoothstep(0.,.101,vWorld.y-water))*fine.b;
    }
    gl_FragColor=vec4(c,1.);
  }
`;
export const deepSkyVertex=/* glsl */`
  varying vec3 ray;
  void main(){
    ray=position;
    gl_Position=(projectionMatrix*vec4(mat3(viewMatrix)*position,1.)).xyww;
  }
`;

export const deepSkyFragment=seaLight+/* glsl */`
  varying vec3 ray;
  void main(){
    if(cameraPosition.y>-.31) discard;
    vec3 dir=normalize(ray);
    float d=max(0.,-.7-cameraPosition.y);
    vec3 fog=suspended(dir,d);
    vec3 c=fog;
    if(dir.y>.014) {
      // View through Snell's window from below. At grazing incidence the
      // underside of the wave is a mirror instead of a clear view of the sky.
      float path=d/max(.032,dir.y);
      vec3 hit=cameraPosition+path*dir;
      for(int i=0;i<2;i++){
        path=max(.01,surfaceHeight(hit.xz)-cameraPosition.y)/max(.032,dir.y);
        hit=cameraPosition+path*dir;
      }
      vec2 uv=hit.xz;
      vec2 rippleA=texture2D(uRipples,.038*uv+uTime*vec2(.014,.007)).xy-.5;
      vec2 rippleB=texture2D(uRipples,.14*uv.yx-uTime*.015).xy-.5;
      vec2 rippleC=texture2D(uRipples,.362*uv+uTime*.023).xy-.5;
      vec2 r=(rippleA+.51*rippleB+.24*rippleC)*.548;
      vec3 n=normalize(vec3(r.x,-1.,r.y));
      vec3 skyRay=refract(dir,n,1.333);
      float window=smoothstep(.03,.65,length(skyRay));
      float light=pow(max(0.,dot(uSun,skyRay)),32.);
      float streaks=.37+1.64*length(rippleA)+.62*length(rippleB);
      vec3 skyColor=mix(vec3(.221,.626,.658),vec3(.659,.69,.621),uDusk);
      vec3 lightColor=mix(vec3(.81,.94,1.),vec3(1.,.717,.392),uDusk);
      vec3 reflected=suspended(reflect(dir,n),d)*(.57+.51*streaks);
      vec3 above=(skyColor*streaks+lightColor*(2.94*light+5.3*pow(light,26.)))*mix(.068,1.,uDay);
      vec3 transmission=exp(-path*vec3(.13,.067,.058));
      c=mix(fog,mix(reflected,above,window),transmission);
      c+=fog*pow(max(0.,dot(dir,subsun())),15.)*.832;
      c=mix(fog,c,smoothstep(.034,.277,dir.y));
    }
    c+=shafts(dir,dir.y>.01?min(42.,d/dir.y):42.);
    gl_FragColor=vec4(c,1.);
  }
`;

export const siltVertex=/* glsl */`
  uniform float uTime,px;
  varying float alpha;
  void main(){
    float scale=position.y;
    vec3 p=position*vec3(25.,22.,25.);
    p.x+=.116*uTime+.18*sin(scale*13.+uTime*.656);
    p.y+=.048*uTime+.139*sin(uTime*.81+position.x*64.);
    p.z+=.102*sin(scale*8.+uTime*.66);
    vec3 offset=mod(p-cameraPosition+12.5,25.)-12.5;
    vec4 v=viewMatrix*vec4(cameraPosition+offset,1.);
    gl_Position=projectionMatrix*v;
    float d=length(offset);
    float diameter=px*(.0035+.014*scale)/max(1.1,-v.z);
    alpha=(1.-smoothstep(5.,12.,d))*smoothstep(.061,.683,d)*min(1.,diameter)*(.21+.53*position.x);
    gl_PointSize=clamp(diameter,1.,16.);
  }
`;

export const siltFragment=/* glsl */`
  varying float alpha;
  void main(){
    gl_FragColor=vec4(.714,.94,1.,alpha*(1.-smoothstep(.076,.48,length(gl_PointCoord-.5))));
  }
`;

export const plumeVertex=/* glsl */`
  uniform float uTime,px,life,size;
  uniform vec3 source;
  uniform vec2 velocity;
  varying float alpha;
  varying vec3 puff;
  attribute vec3 variation;
  void main(){
    float t=max(0.,life-position.x*.87);
    // Air and droplets separate as the warm plume cools. The initial jet
    // retains the velocity at the blowhole while the mist drifts downwind.
    float mist=step(.235,variation.x);
    float speed=9.8+variation.y*4.7;
    float climb=1.-exp(-2.63*t);
    float y=mix(t*(speed*.734-4.9*t),.365*climb*speed-t*t*.39,mist);
    vec2 lateral=position.yz*(.16*climb+.681*t+.061)+vec2(.63,-.19)*t*t;
    lateral+=velocity*(position.x*.87+.164*climb)/size;
    vec3 p=source+vec3(lateral.x,y,lateral.y)*size;
    vec4 v=viewMatrix*vec4(p,1.);
    gl_Position=projectionMatrix*v;
    float spread=mix(.047,mix(.17,.703,variation.z)*(.39+climb*.41+t*.71),mist);
    gl_PointSize=clamp(px*spread*size/max(1.,-v.z),1.,218.);
    alpha=smoothstep(.0,.061,t)*(1.-smoothstep(.34,1.61+variation.y*.81,t));
    alpha*=smoothstep(-.639,-.43,p.y)*mix(.87,.142,mist);
    puff=vec3(mist,variation.x,variation.z);
  }
`;
export const plumeFragment=/* glsl */`
  uniform float uDay,uDusk;
  varying float alpha;
  varying vec3 puff;
  void main(){
    float d=length(gl_PointCoord-.5);
    float a=alpha*(1.-smoothstep(.017,.489,d));
    vec3 c=mix(vec3(.891,1.03,1.17),vec3(2.47,1.43,.889),uDusk)*mix(.13,1.,uDay);
    gl_FragColor=vec4(c*mix(1.49,1.,puff.x),a);
  }
`;
