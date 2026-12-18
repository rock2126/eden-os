import * as THREE from "three";
import { SKYLINE_BUILDINGS } from "./worldPhysics";

// Coarse single-bounce skyline reflections. Use the actual nearby building
// envelopes so silhouettes move correctly across panes when walking past.
const minimum = SKYLINE_BUILDINGS.map(b=>new THREE.Vector3(b.x-b.w/2,.16,b.z-b.d/2));
const maximum = SKYLINE_BUILDINGS.map(b=>new THREE.Vector3(b.x+b.w/2,b.h,b.z+b.d/2));
let rooms: THREE.Texture | undefined;
function roomAtlas() {
  if (!rooms) {
    rooms = new THREE.TextureLoader().load("/materials/interiors.webp");
    rooms.colorSpace = THREE.SRGBColorSpace;
    rooms.anisotropy = 4;
  }
  return rooms;
}

// A room spans two adjacent panes. Both panes use the same light switch,
// projection and curtains. The blind can be drawn independently on each.
const windows = /* glsl */ `
  vec2 pane = floor(vWindow.xy);
  vec2 st = fract(vWindow.xy);
  vec2 aa = clamp(fwidth(vWindow.xy),vec2(.001),vec2(.45));
  vec2 edge = min(st,1.-st);
  float seed = edenHash(vec2(vWindow.z,1.));
  float floorRand = edenHash(vec2(vWindow.z,pane.y));
  vec2 suite = vec2(floor(pane.x*.5),pane.y + 13.*vWindow.z);
  float room = edenHash(suite);
  float r = edenHash(pane+vWindow.zz);
  float band = mix(.10,.235,seed);
  vec2 bars = smoothstep(vec2(.022,.032)-aa*.5,vec2(.022,.032)+aa*.5,edge);
  float glass = bars.x*bars.y*smoothstep(band-aa.y*.5,band+aa.y*.5,st.y);
  vec3 view = normalize(vViewPosition);
  vec3 up = mat3(viewMatrix) * vec3(0.,1.,0.);
  vec3 right = cross(up,normal);
  float incidence = max(.001,dot(normal,view));
  vec3 ray = vec3(-dot(right,view)*.77,-dot(up,view),incidence*1.25);
  vec3 origin = vec3(fract(vWindow.x*.5),clamp((st.y-band)/(1.-band),0.,1.),0.);
  // Intersect the ray with a unit box behind the glazing. Project the
  // wall or ceiling hit back to the atlas's straight-on capture point.
  vec3 farT = (step(0.,ray)-origin)/(ray+mix(vec3(-.00001),vec3(.00001),step(0.,ray)));
  float depth = min(min(farT.x,farT.y),farT.z);
  vec3 hit = origin+depth*ray;
  vec2 wall = .5+(hit.xy-.5)/(1.+.247*hit.z);
  float choice = edenHash(suite+vec2(3.27,4.53));
  float office = step(.68,seed)*step(0.,vWindow.z);
  float tile = mix(floor(6.*choice),6.+floor(choice*3.),office);
  if(vWindow.z<0. && tile==3.)tile=8.;
  if (edenHash(suite+27.3)>.5) wall.x=1.-wall.x;
  vec2 roomAA = vec2(.5,1.21)*aa;
  vec2 inset = min(vec2(.22),.013+roomAA*1.27);
  vec2 coord = (vec2(mod(tile,3.),2.-floor(tile/3.))+clamp(wall,inset,1.-inset))/3.;
  vec2 deriv = vec2(.5,1.21)*vWindow.xy/3.;
  vec3 contents = textureGrad(uRooms,coord,dFdx(deriv),dFdy(deriv)).rgb;
  vec3 daylight = vec3(.81,1.02,1.39);
  vec3 glowTint = mix(vec3(1.12,.97,.85),vec3(.64,1.09,1.85),step(.712,fract(seed+room*.4))*.86+office*.14);
  float occupied = step(.796-.382*uLights,room*.72+floorRand*.28);
  float occlusion = mix(.53,1.,smoothstep(.01,.64,hit.z));
  float reveal = smoothstep(.034,.29,incidence);
  float sunlit = 1.-smoothstep(.35,.99,uLights);
  float lamp = occupied*uLights*mix(.98,2.76,edenHash(suite+vec2(5.2,9.2)));
  vec3 interior = contents * (glowTint*lamp+(.06+.128*floorRand)*sunlit*daylight);
  // Venetian blinds on offices and fabric drapes on apartments. Fade the
  // fine folds and slats before they alias into moving horizontal lines.
  float lowered = step(.61,r)*smoothstep(.25+.53*room-aa.y,.27+.53*room+aa.y,st.y);
  float slats = .12*cos(223.*st.y)*(1.-smoothstep(.006,.027,aa.y));
  float folds = .32*cos(87.*origin.x+.46*sin(origin.x*149.))*(1.-smoothstep(.013,.067,aa.x));
  float margin = min(origin.x,1.-origin.x);
  float fabric = (1.-office)*(1.-smoothstep(.031+.14*room,.048+.14*room,margin));
  interior = mix(interior,glowTint*(.154+slats*.51)*(.38*sunlit+.68*lamp),lowered);
  interior = mix(interior,glowTint*(.17+folds*.34)*(.32*sunlit+.68*lamp),fabric);
  float panel = smoothstep(band-.027,band,st.y)*(1.-smoothstep(band,band+.034,st.y));
  vec3 revealTint = mix(vec3(.22,.31,.39),vec3(.58,.55,.52),seed);
  diffuseColor.rgb = mix(mix(diffuseColor.rgb*.224,revealTint,1.-bars.x*bars.y),
    diffuseColor.rgb*(.62+.52*r),glass);
  diffuseColor.rgb *= mix(.53,1.,smoothstep(.0,17.,vWindow.w));
  metalnessFactor = mix(.57,.72,glass);
  roughnessFactor = mix(.43,.068+r*.062,glass);
  vec2 bevel = (1.-smoothstep(vec2(.002),vec2(.016),abs(edge-vec2(.022,.032))))*sign(st-.5)
    *(1.-smoothstep(vec2(.008),vec2(.048),aa));
  normal = normalize(normal + ((st.x-.5)*.017+(r-.5)*.016+bevel.x*.148)*right
                            + ((st.y-.5)*.019+(room-.5)*.012+bevel.y*.148)*up);
  totalEmissiveRadiance = interior*occlusion*glass*reveal + revealTint*panel*.062*sunlit;
`;

const common = /* glsl */ `
  varying vec4 vWindow;
  varying vec3 vPanePosition;
  uniform float uLights;
  uniform sampler2D uRooms;
  #ifdef CITY_BLOCKS
    uniform vec3 uMin[CITY_BLOCKS],uMax[CITY_BLOCKS];
  #endif
  float edenHash(vec2 p) {
    vec3 h=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
    h+=dot(h,h.yzx+33.33);
    return fract((h.x+h.y)*h.z);
  }
`;

const reflection = /* glsl */ `
  #ifdef CITY_BLOCKS
    vec3 worldNormal = inverseTransformDirection(normal,viewMatrix);
    vec3 reflected = reflect(normalize(vPanePosition-cameraPosition),worldNormal);
    vec3 invRay = 1./(reflected+mix(vec3(-.00001),vec3(.00001),step(0.,reflected)));
    float nearest = 88.;
    vec3 side = vec3(0.);
    float amount = .32+.39*pow(1.-incidence,3.);
    if(glass>.0 && length(vViewPosition)<110.) {
      for(int i=0;i<CITY_BLOCKS;i++) {
        vec3 start = (uMin[i]-vPanePosition)*invRay;
        vec3 end = (uMax[i]-vPanePosition)*invRay;
        vec3 lo = min(start,end), hi = max(start,end);
        float enter = max(max(lo.x,lo.y),lo.z);
        float leave = min(min(hi.x,hi.y),hi.z);
        // Rays start inside the coarse envelope of their own tower.
        if(enter>.085 && enter<nearest && enter<leave) {
          nearest = enter;
          side = step(vec3(enter),lo);
        }
      }
    }
    vec3 skylineHit = vPanePosition+reflected*nearest;
    vec2 opposite = vec2(dot(side.xz,skylineHit.zx)*.78,skylineHit.y*.515);
    vec2 sideAA = min(vec2(.28),fwidth(opposite));
    vec2 sides = smoothstep(vec2(.031,.095)-sideAA,vec2(.058,.12)+sideAA,abs(fract(opposite+.5)-.5));
    float mullions = sides.x*sides.y;
    float litRoom = smoothstep(.63,.7,edenHash(floor(opposite*.94)));
    vec3 skyline = mix(vec3(.008,.013,.023),vec3(.097,.142,.186),sunlit);
    skyline *= (1.-mullions*.48)*(.61+.38*side.z+.31*side.y);
    skyline += vec3(.428,.315,.23)*uLights*litRoom*mullions;
    float facing = (1.-smoothstep(58.,88.,nearest))*(1.-smoothstep(75.,110.,length(vViewPosition)));
    vec3 env = outgoingLight-totalEmissiveRadiance;
    vec3 bounce = mix(env,skyline,glass*amount*facing);
    // A low horizon reads through tinted glass even on an unlit floor.
    float horizon = 1.-smoothstep(.0,.63,abs(reflected.y));
    bounce += vec3(.021,.042,.066)*horizon*glass*(1.-.63*facing)*(.12+.88*sunlit);
    outgoingLight = bounce+totalEmissiveRadiance;
  #endif
  #include <opaque_fragment>
`;

export function curtainMaterial(local=false) {
  const material = new THREE.MeshStandardMaterial({vertexColors:true});
  if (local) material.defines={...material.defines,CITY_BLOCKS:minimum.length};
  const lights = {value:0};
  const atlas = {value:roomAtlas()};
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms,{uLights:lights,uRooms:atlas});
    if (local) Object.assign(shader.uniforms,{uMin:{value:minimum},uMax:{value:maximum}});
    shader.vertexShader = `varying vec4 vWindow;
      varying vec3 vPanePosition;
      attribute float facade;\n` + shader.vertexShader.replace(
        "#include <begin_vertex>",`
          #include <begin_vertex>
          vWindow=vec4(uv,facade,position.y);
          vPanePosition=(modelMatrix*vec4(position,1.)).xyz;
        `);
    shader.fragmentShader = common+shader.fragmentShader
      .replace("#include <emissivemap_fragment>",windows)
      .replace("#include <opaque_fragment>",reflection);
  };
  return {material,lights};
}
