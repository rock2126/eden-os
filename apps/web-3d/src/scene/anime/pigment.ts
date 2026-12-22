import {lamplight} from "./lamps";
import * as T from "three";
import type {getAtmosphere} from "../Atmosphere";

export const atlasNames=["summer","ranges","ground","facades","shops","groves","tide","harbor","portraits","costume","mobility","marine","neighbors","botany","rooms","court","abyss","locks","wardrobe","wildlife","districts","companions","coast-faces","highlands","court-knit","players","fibers","woodland","tiger","muzzles","animal-faces","highland-animals","treetops","palm-leaves"] as const;
export type Light=ReturnType<typeof getAtmosphere>;

// Top two rows are guard hair and fleece. Bottom row is denim, jersey and linen.
export const fibersGLSL=/* glsl */`
  uniform sampler2D fibers;
  vec3 fiberSample(float index,vec2 p){
    vec2 cell=vec2(mod(index,3.),2.-floor(index/3.));
    vec2 uv=1.-abs(2.*fract(p*.5)-1.);
    return textureGrad(fibers,(cell+.036+.928*uv)/3.,dFdx(p)*.309,dFdy(p)*.309).rgb;
  }
`;

export const tones=/* glsl */`
  uniform vec3 skyTint, sunward;
  uniform float dusk, dark, rain;
  vec3 distanceTint(vec3 rgb,float distance){
    // The orbit radius can reach 715 m. Higher viewpoints look through
    // less of the near-ground haze; retain the original street-level mist.
    float height=max(0.,cameraPosition.y-32.);
    float density=mix(.00274,.00086,smoothstep(0.,154.,height));
    float d=distance*(density+rain*.0043);
    float loss=1.-1./(1.+d*(.248+1.42*d*d));
    return mix(rgb,skyTint,min(.98,loss));
  }
  vec3 hour(vec3 rgb){
    vec3 color=mix(rgb,rgb*vec3(1.06,.807,.78)+vec3(.041,.007,.043),dusk);
    color=mix(color,color*vec3(.729,.805,.87)+vec3(.019,.029,.062),rain);
    return mix(color,color*vec3(.225,.306,.489)+vec3(.026,.031,.07),dark);
  }
`;

// Compare the entire plant with the segment between the camera and the
// subject. The subject can be off-centre when an inspector is open.
export const sightLine=/* glsl */`
  uniform vec4 sightRay; // unit direction and subject distance
  float canopyVisibility(vec3 root,float h){
    if(sightRay.w<.01)return 1.;
    float radius=.671*h;
    vec3 offset=root+vec3(0.,.51*h,0.)-cameraPosition;
    float along=dot(offset,sightRay.xyz);
    float between=smoothstep(-radius-.23,-.47*radius,along)
      *(1.-smoothstep(sightRay.w,sightRay.w+.19*radius,along));
    float width=radius+clamp(.21*along,.186,1.35);
    float gap=length(offset-along*sightRay.xyz);
    return 1.-between*(1.-smoothstep(width,width+.177*radius+.105,gap));
  }
`;
const vertex=/* glsl */`
  ${sightLine}
  attribute vec4 paint;
  uniform vec3 sunward;
  uniform float time,rain;
  varying vec4 vPaint;
  varying float leafVisibility;
  varying vec3 point;
  varying vec2 st;
  varying float light;
  void main(){
    vec4 p=vec4(position,1.);
    vec3 n=normal;
    #ifdef USE_INSTANCING
      p=instanceMatrix*p;
      n=mat3(instanceMatrix)*normal;
    #endif
    point=(modelMatrix*p).xyz;
    light=dot(normalize(mat3(modelMatrix)*n),sunward);
    leafVisibility=1.;
    if((paint.w>=17.&&paint.w<21.)||(paint.w>=32.&&paint.w<41.)||paint.w>=92.){
      point.x-=normal.x;
      float away=distance(cameraPosition.xz,point.xz);
      float width=clamp(.59*normal.z,paint.w>37.&&paint.w<92. ? 1.19 : .28,5.86);
      leafVisibility=smoothstep(.483*width,width,away);
      vec3 base=point-vec3(0.,normal.z*(uv.y-.018),0.);
      leafVisibility*=canopyVisibility(base,normal.z);
      if(paint.w<21.||paint.w==32.){
        // Match the physical crown's fade about its root, not each leaf.
        vec3 root=point-vec3(0.,normal.z*(uv.y-.438),0.);
        float end=clamp(6.78*normal.z,12.,54.);
        leafVisibility*=smoothstep(.735*end,end,distance(cameraPosition,root));
      }
      if(leafVisibility<.012){
        gl_Position=vec4(2.,2.,2.,1.);
        return;
      }
      // Use one visibility decision per plant before moving its tips.
      if(paint.w>=92.&&paint.w<98.){
        point.x+=.126*normal.z*uv.y*uv.y*sin(.83*point.x+.234*point.z+2.472*time);
      }
      // Tilt about the planted base on steep views. The crown bends
      // in world space, independently of the camera's orbit.
      vec3 right=vec3(viewMatrix[0].x,viewMatrix[1].x,viewMatrix[2].x);
      vec3 up=vec3(viewMatrix[0].y,viewMatrix[1].y,viewMatrix[2].y);
      vec3 vertical=vec3(0.,1.,0.);
      float tilt=.68*(1.-smoothstep(.15,.94,up.y));
      vec3 stem=normalize(mix(vertical,up,tilt));
      if(paint.w<21.){
        float phase=.36*point.x+.19*point.z+time*1.42;
        float wind=(sin(phase)+.31*sin(2.18*phase))*(.009+.016*rain);
        point.xz+=vec2(1.,.34)*normal.z*wind*uv.y*uv.y;
        point+=normalize(cross(right,stem))*normal.y;
      }
      point+=right*normal.x+(stem-vertical)*(normal.z*uv.y);
      light=.55;
    }
    st=uv;
    vPaint=paint;
    gl_Position=projectionMatrix*viewMatrix*vec4(point,1.);
  }
`;
const fragment=/* glsl */`
  ${tones}
  ${lamplight}
  uniform sampler2D groundMap,fronts,shops,trees,boats,tide;
  uniform sampler2D botany,rooms,mobility,marine,costume,wildlife,districts,highlands,woodland;
  uniform float immersed;
  uniform float time;
  varying vec4 vPaint;
  varying float leafVisibility;
  varying vec3 point;
  varying vec2 st;
  varying float light;
  vec4 tile(sampler2D sheet,float i,vec2 grid,vec2 local){
    vec2 cell=vec2(mod(i,grid.x),grid.y-1.-floor(i/grid.x));
    vec2 edge=clamp(.006+.43*fwidth(local),.009,.097);
    vec2 p=cell+mix(edge,1.-edge,fract(local));
    return textureGrad(sheet,p/grid,dFdx(local)/grid,dFdy(local)/grid);
  }
  // Keep atlas coordinates inside one cell, even at a mirrored seam.
  // Gradients come from the continuous coordinates before folding.
  vec3 terrainTile(sampler2D sheet,float i,vec2 local){
    vec2 cell=vec2(mod(i,3.),2.-floor(i/3.));
    vec2 uv=1.-abs(2.*fract(local*.5)-1.);
    vec2 p=(cell+.021+.958*uv)/3.;
    return textureGrad(sheet,p,dFdx(local)*.319,dFdy(local)*.319).rgb;
  }
  float foliage(float alpha,float threshold){
    #ifdef ALPHA_TO_COVERAGE
      float edge=clamp(fwidth(alpha)*.5,.012,.24);
      return smoothstep(threshold-edge,threshold+edge,alpha)*leafVisibility;
    #else
      return step(threshold,alpha)*leafVisibility;
    #endif
  }
  float random(vec2 p){return fract(52.982*fract(dot(p,vec2(.06711,.005838))));}
  void main(){
    float coverage=1.;
    float k=floor(vPaint.a+.5);
    float d=length(cameraPosition-point);
    vec3 c=vPaint.rgb;
    float shade=.51+.206*smoothstep(-.78,-.12,light)+.253*smoothstep(.006,.239,light);
    shade+=.076*max(.0,light);
    float lamp=0.;
    if(k<9.) {
      vec3 paving=k<1.5?terrainTile(groundMap,k,st):tile(groundMap,k,vec2(3.),st).rgb;
      if(k<.5&&point.y<1.485&&point.z>36.){
        float coast=smoothstep(.026,1.456,point.y+.21*paving.g);
        paving=mix(terrainTile(groundMap,1.,st),paving,coast);
      }
      if(k==1.&&d<42.){
        vec3 grain=terrainTile(groundMap,1.,mat2(.8,.6,-.6,.8)*st*3.718);
        paving=mix(paving,grain,.593*(1.-smoothstep(3.,19.,d)));
        float tideLine=point.y+.413+.049*sin(1.27*time+.145*point.x);
        float damp=1.-smoothstep(-.121,.144,tideLine);
        paving*=mix(vec3(1.),vec3(.787,.771,.763),damp);
        paving+=vec3(.083,.116,.165)*damp;
      }
      if(k<.5&&d<18.){
        vec3 grass=terrainTile(highlands,7.,point.xz*.492);
        paving=mix(paving,grass, .594*(1.-smoothstep(5.,18.,d)));
      }
      // Keep broad painted colour masses legible through the fine grain.
      if(k<1.5){
        float wash=.5+.25*sin(dot(point.xz,vec2(.81,.49)))+.25*sin(dot(point.xz,vec2(-.31,.77)));
        vec3 paper=k<.5?vec3(.54,.722,.374):vec3(1.,.859,.709);
        paving=mix(paving,paper,.137+.123*wash);
      }else if(k==3.){
        paving=mix(paving,vec3(.794,.545,.375),.274);
      }
      c*=mix(paving,vec3(dot(paving,vec3(.29,.545,.165))),.108);
    }else if(k<13.){
      vec3 wall=tile(fronts,k-9.,vec2(4.,1.),st).rgb;
      float window=smoothstep(.084,.234,wall.b-wall.r);
      vec2 room=floor(st*vec2(3.,6.));
      float lit=random(room+floor(.072*point.xz));
      lamp=window*smoothstep(.453,.525,lit)*(.649+.287*lit);
      // Break up the repeated glass with broad sky reflections and
      // warm curtains. Keep the effect stable as the camera moves.
      float sky=.5+.5*sin(.31*point.y+.14*(point.x+point.z));
      vec3 glazing=mix(vec3(.91,.963,1.06),vec3(1.095,1.048,.982),sky);
      glazing=mix(glazing,vec3(1.13,1.018,.89),smoothstep(.81,.96,lit));
      c*=wall*mix(vec3(1.),glazing,window*(1.-dark));
      c*=mix(.84,1.,smoothstep(.2,4.,point.y));
    }else if(k<17.){
      c*=tile(shops,k-13.,vec2(2.),st).rgb;
      lamp=smoothstep(.42,.865,c.r)*.72;
    }else if(k<21.){
      // The silhouettes in groves.webp overlap horizontally at different
      // heights. Split at the transparent gaps, keeping UVs affine so
      // the fronds cannot stretch or borrow another tree's lower branches.
      vec2 bounds=k<17.5?vec2(8.,365.):k<18.5?vec2(340.,817.):
        k<19.5?vec2(817.,1110.):vec2(1094.,1536.);
      float x=mix(bounds.x,bounds.y,st.x);
      float palmEdge=mix(330.,365.,smoothstep(.428,.45,st.y));
      float pineEdge=mix(1115.,1094.,smoothstep(.44,.49,st.y));
      vec4 tree=texture2D(trees,vec2(x/1536.,st.y));
      coverage=foliage(tree.a,.403);
      if((k<17.5&&x>palmEdge)||(k==18.&&x<palmEdge)||
         (k==19.&&x>pineEdge)||(k==20.&&x<pineEdge))coverage=0.;
      // Cool the sheltered lower leaves and keep sunlit tips warm.
      float crown=smoothstep(.26,.91,st.y+.16*tree.g);
      shade=.853+.191*crown;
      vec3 leaf=mix(tree.rgb,vec3(.347,.58,.421),.115*smoothstep(.01,.18,tree.g-tree.r));
      c*=leaf*mix(vec3(.877,.958,1.105),vec3(1.029,1.,.954),crown);
    }else if(k<25.){
      vec4 ship=tile(boats,k-21.,vec2(2.),st);
      if(k<23.&&ship.a<.44)discard;
      vec3 waterline=k<24.?vec3(.51,.15,.116):vec3(.98,.68,.18);
      c*=k<23.?ship.rgb:mix(waterline,ship.rgb,smoothstep(.42,.84,ship.a));
      shade=.942;
      lamp=.37*smoothstep(.71,.89,c.r);
    }else if(k==26.){
      lamp=1.;
    }else if(k>=32.&&k<41.){
      vec4 plant=tile(botany,k-32.,vec2(3.),st);
      coverage=foliage(plant.a,.42);
      shade=.871+.177*st.y;
      c*=plant.rgb;
    }else if(k>=41.&&k<47.){
      c*=tile(rooms,k-41.,vec2(2.,3.),st).rgb;
      shade=.988;
      lamp=(k==41.?.47:.18)*smoothstep(.53,.863,c.r);
    }else if(k>=47.&&k<53.){
      vec4 vehicle=tile(mobility,k-47.,vec2(2.,3.),st);
      // Cars have a solid shell under the print. Train end panels still
      // use their transparent contour, including the space under the cab.
      if(k>=51.&&vehicle.a<.42)discard;
      c=k<51.?mix(c,vehicle.rgb,smoothstep(.42,.84,vehicle.a)):c*vehicle.rgb;
      shade=.941;
    }else if(k>=53.&&k<59.){
      vec4 animal=tile(marine,k-53.,vec2(2.,3.),st);
      c*=mix(vec3(1.),animal.rgb,animal.a);
      shade=.795+.232*light;
    }else if(k==59.){
      c*=.54+.534*tile(costume,0.,vec2(3.),st).r;
    }else if(k==60.){
      vec2 space=abs(fract(st)-.5)/max(fwidth(st),vec2(.014));
      if(min(space.x,space.y)>.64)discard;
    }else if(k==61.){
      c*=terrainTile(groundMap,1.,st);
      c+=vec3(.13,.28,.2)*texture2D(tide,st*.53).r;
    }else if(k>=63.&&k<=65.){
      c*=tile(wildlife,k-63.,vec2(2.),st).rgb;
      shade=.797+.245*max(.0,light);
    }else if(k>=66.&&k<74.){
      vec3 facade=tile(districts,k-66.,vec2(4.,2.),st).rgb;
      vec2 room=floor(st*vec2(2.,3.));
      float warm=random(room+floor(.09*point.xz));
      lamp=(smoothstep(.085,.26,facade.b-facade.r)*.72+smoothstep(.12,.43,facade.r-facade.b)*.53)
        *smoothstep(.184,.561,warm);
      c*=facade;
    }else if(k>=89.&&k<=91.){
      vec3 turf=terrainTile(highlands,k-83.,st);
      if(k==90.&&d<36.){
        vec3 close=terrainTile(highlands,7.,mat2(.8,.6,-.6,.8)*point.xz*vec2(.447,.395));
        turf=mix(turf,close,.56*(1.-smoothstep(8.,36.,d)));
      }
      c*=turf;
    }else if(k>=92.&&k<101.){
      vec4 bush=tile(woodland,k-92.,vec2(3.),st).rgba;
      coverage=foliage(bush.a,.437);
      shade=.775+.236*st.y;
      c*=bush.rgb;
    }else if(k==31.){
      gl_FragColor=vec4(.073,.166,.389,c.r*(1.-.76*dark));
      return;
    }else if(k==27.){
      float alpha=1.-smoothstep(.258,1.,length(st*2.-1.));
      gl_FragColor=vec4(.088,.114,.261,alpha*c.r*(1.-.44*dark));
      return;
    }else if(k==28.){
      c*=texture2D(tide,st).rgb;
      shade=1.;
    }else if(k==29.){
      shade=1.;
    }else if(k==30.){
      vec3 glazed=tile(fronts,1.,vec2(4.,1.),st).rgb;
      c*=mix(vec3(.13,.29,.42),glazed,.65);
      lamp=.77;
    }
    vec3 under=vec3(.074,.118,.244);
    vec3 tinted=mix(under,c,min(shade,1.))*max(1.,shade);
    tinted*=mix(vec3(.856,.896,1.),vec3(1.012,.995,.948),smoothstep(-.42,.48,light));
    vec3 rgb=localLight(tinted,point);
    rgb=mix(rgb,vec3(1.,.789,.475)*mix(c,vec3(1.),.84),
      lamp*min(1.,dark+.635*dusk+.27*rain));
    if(immersed>.5){
      float haze=1.-exp(-.077*d);
      rgb=mix(rgb*vec3(.87,1.,1.),vec3(.025,.321,.564),haze);
    }else{
      rgb=distanceTint(rgb,d);
      // Beyond the shallows, fade the finite sand and reef beds into the
      // same backdrop seen through open water. Keep dive views intact.
      if(k<2.||k==61.)rgb=mix(rgb,skyTint,smoothstep(1.28,4.84,-point.y));
    }
    #ifdef ALPHA_TO_COVERAGE
      if(coverage<=0.)discard;
      gl_FragColor=vec4(rgb,coverage);
    #else
      if(coverage<1.&&coverage<=random(gl_FragCoord.xy))discard;
      gl_FragColor=vec4(rgb,1.);
    #endif
  }
`;

export function palette(maps:T.Texture[],multisampled=false){
  const [summer,ranges,groundMap,fronts,shops,trees,tide,boats,portraits,costume,mobility,marine,neighbors,botany,rooms,pitch,abyss,locks,wardrobe,wildlife,districts,companions,coastFaces,highlands,courtKnit,players,fibers,woodland,tiger,muzzles,animalFaces,profiles,treetops,fronds]=maps;
  for(const t of maps){
    t.colorSpace=T.NoColorSpace;
    t.anisotropy=2;
  }
  // Grazing angles along roads and walls need a longer sampling footprint.
  for(const t of [portraits,companions,highlands,tiger,muzzles,trees,botany,woodland,animalFaces,profiles,treetops,fronds])t.anisotropy=4;
  for(const t of [groundMap,fronts,districts,shops])t.anisotropy=8;
  tide.wrapS=tide.wrapT=T.MirroredRepeatWrapping;
  summer.wrapS=ranges.wrapS=abyss.wrapS=T.MirroredRepeatWrapping;
  const u={
    summer:{value:summer},ranges:{value:ranges},groundMap:{value:groundMap},fronts:{value:fronts},
    shops:{value:shops},trees:{value:trees},tide:{value:tide},boats:{value:boats},
    portraits:{value:portraits},costume:{value:costume},mobility:{value:mobility},marine:{value:marine},neighbors:{value:neighbors},botany:{value:botany},
    districts:{value:districts},companions:{value:companions},coastFaces:{value:coastFaces},highlands:{value:highlands},courtKnit:{value:courtKnit},players:{value:players},fibers:{value:fibers},woodland:{value:woodland},tigerMap:{value:tiger},muzzles:{value:muzzles},
    animalFaces:{value:animalFaces},profiles:{value:profiles},treetops:{value:treetops},fronds:{value:fronds},
    wildlife:{value:wildlife},locks:{value:locks},wardrobe:{value:wardrobe},
    abyss:{value:abyss},rooms:{value:rooms},pitch:{value:pitch},
    sightRay:{value:new T.Vector4(0,0,0,0)},
    washA:{value:new T.Vector4()},washB:{value:new T.Vector4()},
    sunward:{value:new T.Vector3(.679,.713,-.109).normalize()},skyTint:{value:new T.Vector3(.657,.838,.978)},
    dark:{value:0},dusk:{value:0},rain:{value:0},time:{value:0},immersed:{value:0},
  };
  const solid=new T.ShaderMaterial({uniforms:u,vertexShader:vertex,fragmentShader:fragment,
    side:T.DoubleSide,toneMapped:false,name:"Eden / painted city"});
  solid.alphaToCoverage=multisampled;
  const shade=new T.ShaderMaterial({uniforms:u,vertexShader:vertex,fragmentShader:fragment,side:T.DoubleSide,
    transparent:true,depthWrite:false,toneMapped:false,name:"Eden / contact"});
  shade.forceSinglePass=true;
  const dome=new T.ShaderMaterial({uniforms:u,vertexShader:skyVertex,fragmentShader:skyFragment,
    side:T.BackSide,depthWrite:false,toneMapped:false,name:"Eden / sky"});
  const sea=new T.ShaderMaterial({uniforms:u,vertexShader:seaVertex,fragmentShader:seaFragment,
    side:T.DoubleSide,transparent:true,depthWrite:true,toneMapped:false,name:"Eden / currents"});
  sea.forceSinglePass=true;
  function apply(state:Light){
    u.dark.value=Number(state.night);
    u.dusk.value=Number(state.sunset);
    u.rain.value=Number(state.storm);
    u.skyTint.value.set(...(state.night?[.089,.146,.309]:state.storm?[.532,.657,.739]:
      state.sunset?[.94,.671,.622]:[.657,.838,.978]) as [number,number,number]);
  }
  return {u,solid,shade,dome,sea,apply,dispose(){for(const m of [solid,shade,dome,sea])m.dispose()}};
}
export type Palette=ReturnType<typeof palette>;

const skyVertex=/* glsl */`
  varying vec3 ray;
  void main(){
    ray=position;
    gl_Position=(projectionMatrix*vec4(mat3(viewMatrix)*position,1.)).xyww;
  }
`;
const skyFragment=/* glsl */`
  ${tones}
  uniform sampler2D summer,ranges,abyss;
  uniform float time,immersed;
  varying vec3 ray;
  void main(){
    vec3 dir=normalize(ray);
    float a=atan(dir.x,-dir.z)/3.14159265+.617;
    float b=asin(dir.y);
    // Lower the painted horizon with altitude, including the sky itself.
    float ground=asin(clamp(cameraPosition.y/2200.,0.,.99));
    vec2 uv=vec2(a+time*.000821,clamp((b+ground+.047)*1.99,0.,1.));
    vec3 rgb=texture2D(summer,uv).rgb;
    rgb=mix(rgb,vec3(.015,.34,.74),smoothstep(.39,.53,b+ground));
    if(dusk>.5){
      float depth=smoothstep(.19,.82,rgb.r);
      vec3 evening=mix(vec3(.926,.565,.487),vec3(.377,.367,.733),smoothstep(.0,.732,b));
      vec3 clouds=mix(vec3(.904,.589,.713),vec3(1.,.893,.621),depth);
      float sun=max(0.,dot(dir,normalize(vec3(-.87,.207,-.73))));
      rgb=mix(evening,clouds,smoothstep(.12,.77,rgb.r));
      rgb+=vec3(.37,.28,.132)*pow(sun,8.)+vec3(.17,.34,.32)*pow(sun,263.);
      rgb=mix(rgb,vec3(1.,1.,.926),smoothstep(.99936,.99946,sun));
    }else if(dark>.5){
      float moon=max(.0,dot(dir,normalize(vec3(.14,.301,-.69))));
      vec2 p=vec2(a*710.,b*211.);
      float id=fract(sin(dot(floor(p),vec2(23.8,11.7)))*523.13);
      float star=step(.988,id)*(1.-smoothstep(.0,.24,length(fract(p)-.5)));
      rgb=rgb*vec3(.128,.193,.337)+vec3(.016,.039,.085);
      rgb+=vec3(.519,.693,.967)*(.827*star+.322*pow(moon,33.)+smoothstep(.99928,.99943,moon));
    }else if(rain>.5)rgb=vec3(.294,.343,.419)+rgb.g*.387;
    vec4 hills=texture2D(ranges,vec2(a+.157,(b+ground+.022)*5.318));
    float shore=smoothstep(-.358,.421,-dir.z+.168*dir.x);
    vec3 mountain=mix(hour(hills.rgb),skyTint,.49+.116*rain);
    float ridge=smoothstep(-.022,.013,b+ground)*(1.-smoothstep(.139,.159,b+ground));
    // At survey height the real peaks sit below the horizon. Let the
    // ground-level painted ridge fade out before it becomes a floating strip.
    ridge*=1.-smoothstep(58.,166.,cameraPosition.y);
    rgb=mix(rgb,mountain,hills.a*shore*ridge);
    rgb=mix(skyTint,rgb,smoothstep(0.,.044,b+ground));
    if(immersed>.5){
      float glow=pow(max(.0,dot(dir,normalize(vec3(.152,.616,-.75)))),7.);
      float shaft=texture2D(summer,vec2(a*1.4+time*.004,.37+.18*dir.y)).r;
      rgb=mix(vec3(.016,.106,.283),vec3(.064,.589,.813),smoothstep(-.51,.64,dir.y));
      rgb+=vec3(.147,.25,.277)*glow*shaft;
      vec3 distanceWater=texture2D(abyss,vec2(a+.08,.483+.927*b)).rgb;
      float depth=smoothstep(-.65,.068,dir.y);
      rgb=mix(rgb,distanceWater,.851*depth+.128);
      rgb=hour(rgb);
    }
    gl_FragColor=vec4(rgb,1.);
  }
`;
const seaVertex=/* glsl */`
  uniform float time,rain;
  varying vec3 point;
  varying float crest;
  void main(){
    point=(modelMatrix*vec4(position,1.)).xyz;
    // Keep the near grid fixed to the wave simulation. Stretch only the
    // outer rings beyond the 2200 m far plane, even in a full map orbit.
    vec2 offset=point.xz-modelMatrix[3].xz;
    vec2 rim=max(abs(offset)-vec2(720.,590.),vec2(0.));
    point.xz+=sign(offset)*rim*rim*vec2(.044,.06);
    float t=time*mix(1.15,1.85,rain);
    crest=sin(dot(point.xz,vec2(.085,.03))+t)+.75*cos(dot(point.xz,vec2(-.025,.105))+.82*t)
          +.28*sin(dot(point.xz,vec2(.16,-.16))+1.4*t);
    point.y+=min(.58,crest*mix(.22,.56,rain));
    gl_Position=projectionMatrix*viewMatrix*vec4(point,1.);
  }
`;
const seaFragment=/* glsl */`
  ${tones}
  uniform sampler2D tide;
  uniform vec4 washA,washB;
  uniform float time,immersed;
  float trail(vec2 p,vec4 w){
    float d=length(p-w.xy)/max(.01,w.z);
    return w.w*(1.-smoothstep(.03,1.81,abs(d-2.1)));
  }
  varying vec3 point;
  varying float crest;
  void main(){
    vec2 p=point.xz;
    vec3 view=cameraPosition-point;
    float d=length(view);
    view/=max(.01,d);
    vec3 surface=texture2D(tide,p*vec2(.048,.063)+vec2(.006,-.017)*time).rgb;
    float ribbon=texture2D(tide,(p+vec2(-.052,.314)*time)*.157).g;
    float shallow=(1.-smoothstep(51.,81.,p.y))*smoothstep(-47.,-29.,p.x);
    float wash=p.y-50.7+1.07*sin(.23*p.x)+.838*sin(time+p.x*.058)-ribbon*2.4;
    float foam=(1.-smoothstep(.09,.83,abs(wash)))*smoothstep(-32.,-29.,p.x)*(1.-smoothstep(45.,52.,p.x));
    float glints=smoothstep(.793,.984,surface.r+.127*ribbon);
    vec3 water=surface*vec3(.84,.907,.986)+vec3(.045,.12,.08)*shallow;
    water+=vec3(.047,.054,.063)*(crest*.39+ribbon-.49);
    water=hour(water);
    float track=pow(max(.0,dot(normalize(view.xz),normalize(vec2(.87,.73)))),49.);
    water=mix(water,vec3(1.,.635,.467),dusk*(.22+.31*track));
    water+=vec3(1.,.855,.663)*track*step(.751,ribbon-.11*crest)*(.36*dusk+.128*dark);
    water=mix(water,vec3(.976,1.,1.),clamp(glints+.954*foam,0.,1.)*(1.-.59*dark));
    float washFoam=trail(p,washA)+trail(p,washB);
    water+=vec3(.575,.644,.68)*washFoam*smoothstep(.431,.906,ribbon);
    if(immersed>.5){
      float sun=pow(max(0.,dot(-view,normalize(vec3(.28,.867,-.42)))),14.);
      water=mix(vec3(.034,.457,.693),surface,.542)+vec3(.513,.377,.333)*(sun+.203*ribbon);
    }
    float farAway=smoothstep(.58,.98,1.-abs(view.y))*.43;
    farAway=mix(farAway,1.,smoothstep(1450.,2180.,d));
    float nearWater=(1.-smoothstep(8.,32.,d))*min(1.,abs(view.y)*2.);
    float alpha=immersed>.5?1.:1.-mix(.264,.487,shallow)*nearWater;
    if(immersed>.5){
      alpha=1.-smoothstep(9.,63.,d);
      water=mix(water,vec3(.041,.409,.666),smoothstep(6.,41.,d));
      gl_FragColor=vec4(hour(water),alpha);
    }else gl_FragColor=vec4(mix(distanceTint(water,d*.78),skyTint,farAway),alpha);
  }
`;
