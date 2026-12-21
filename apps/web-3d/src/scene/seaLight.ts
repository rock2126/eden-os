// Single-pass illustrated underwater light, measured in world metres.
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
    vec3 c=mix(vec3(.013,.12,.332),vec3(.106,.685,.802),smoothstep(-.6,.8,ray.y));
    return c*mix(.38,1.,uDay)*exp(-.012*depth);
  }
  vec3 shafts(vec3 ray,float reach){
    vec2 q=(cameraPosition.xz+ray.xz*min(reach,15.))*.071;
    float rayfield=texture2D(uLagoon,q+vec2(0.,uTime*.008)).x;
    return vec3(.196,.434,.536)*rayfield*max(.0,ray.y)*uDay;
  }
  vec3 litInWater(vec3 base,vec3 p,vec3 n,float gloss){
    vec3 light=subsun();
    vec3 ray=normalize(p-cameraPosition);
    float rim=pow(max(0.,dot(reflect(light,n),ray)),23.);
    float sun=smoothstep(-.19,.193,dot(n,light));
    vec3 body=base*mix(vec3(.653,.751,.834),vec3(1.,.993,.973),sun);
    float mark=texture2D(uLagoon,p.xz*.153+vec2(.011,.043)*uTime).r;
    body+=vec3(.043,.128,.162)*mark+gloss*rim;
    float depth=max(0.,-.7-p.y);
    float lightness=.356+.644*uDay;
    body*=lightness*exp(-depth*vec3(.036,.017,.009));
    float d=distance(cameraPosition,p);
    return mix(body,suspended(ray,depth),1.-exp(-.032*d));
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
  uniform sampler2D fauna;
  varying vec3 vWorld,vNormal,vBody;
  varying vec4 vData;
  void main(){
    vec3 V=normalize(cameraPosition-vWorld);
    vec3 n=normalize(vNormal);
    float code=vData.z;
    float h=vData.y;
    vec2 p=clamp(vec2(.495-vBody.z*.065,.626+vBody.y*.137),.042,.951);
    vec4 tex=texture2D(fauna,(p+vec2(0.,2.))/vec2(2.,3.));
    // The atlas contains an illustrated eye forward of the modelled eye.
    // Keep its speckled flank and shade the rostrum from the real surface.
    float rostrum=smoothstep(1.19,2.81,vBody.z);
    vec3 skin=mix(vec3(.081,.176,.308),vec3(.286,.396,.537),smoothstep(-.17,.86,h));
    vec3 base=mix(skin,tex.rgb,tex.a*.934*(1.-rostrum));
    if(code<.5){
      float white=smoothstep(.35,.484,-h)*smoothstep(-4.3,-1.3,vBody.z);
      float fold=.913+.085*cos(51.*atan(vData.x,h));
      base=mix(base,vec3(.827,.893,.905)*fold,white);
      base*=1.-.546*smoothstep(2.34,2.81,vBody.z)*(1.-smoothstep(.006,.042,abs(h)));
    }else if(code==2.||code==3.){
      base=mix(vec3(.106,.242,.412),vec3(.861,.916,.93),smoothstep(.036,.12,vData.x+.25*vData.y));
    }else if(code>=4.)base=code==4.?vec3(.685,.549,.382):code==5.?vec3(.011,.021,.032):vec3(.633,.732,.789);
    float water=surfaceHeight(vWorld.xz);
    float fresnel=1.-abs(dot(n,V));
    vec3 c=litInWater(base,vWorld,n,.162);
    if(vWorld.y>water&&cameraPosition.y>-.7){
      c=base*(.761+.419*smoothstep(.1,.255,dot(n,uSun)));
      c+=vec3(.125,.236,.353)*fresnel;
      c+=vec3(.75,.83,.79)*(1.-smoothstep(.0,.073,vWorld.y-water));
      c*=.373+.627*uDay;
    }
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
