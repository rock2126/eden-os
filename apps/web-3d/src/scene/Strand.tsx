import {useEffect,useMemo} from "react";
import {useFrame,useLoader} from "@react-three/fiber";
import * as THREE from "three";
import {useAtmosphere} from "./Atmosphere";
import {benches} from "@eden/shared";
import {shoreMesh,umbrellas,beachBalls} from "./coastLayout";
import {useCityTextures} from "./cityTextures";
import {waveParameters} from "./worldPhysics";

// Low-frequency occlusion on loose sand is strongest under the
// furniture. Bake the static footprints only once for all camera angles.
function beachAmbient(){
  const canvas=document.createElement("canvas");
  canvas.width=2048;canvas.height=384;
  const c=canvas.getContext("2d")!;
  c.setTransform(25.6,0,0,25.6,34*25.6,-31*25.6);
  c.fillStyle="white";
  c.fillRect(-34,31,80,15);
  function dim(x:number,z:number,w:number,d:number,blur:number,a:number){
    c.shadowBlur=blur;
    c.shadowColor="black";
    c.fillStyle="rgba(0,0,0,"+a+")";
    c.fillRect(x-w/2,z-d/2,w,d);
  }
  for(const {x,z} of umbrellas){
    dim(x,z,.22,.22,6,.87);
    dim(x,z+1.077,.358,.358,8,.42);
    for(const side of [-1,1]){
      const cx=x+side*.923;
      dim(cx,z+.608,.784,1.93,14,.289);
      for(const u of [-.359,.359])for(const dz of [-.133,1.411])dim(cx+u,z+dz,.113,.112,4,.74);
    }
  }
  for(const b of benches)if(b.venue==="coast"){
    dim(b.x,b.z,2.09,.496,12,.23);
    for(const s of [-1,1])dim(b.x+.839*s,b.z,.146,.58,4,.68);
  }
  const texture=new THREE.CanvasTexture(canvas);
  texture.flipY=false;
  return texture;
}

const shade=/* glsl */`
  float shadeMap=texture2D(beachOcclusion,(vBeach.xz+vec2(34.,-31.))/vec2(80.,15.)).r;
  float ao=.168+.832*shadeMap;
  for(int i=0;i<5;i++){
    vec4 ball=beachBalls[i];
    vec3 fromBall=ball.xyz-vBeach;
    float clearance=max(0.,fromBall.y-ball.w);
    float rad=ball.w+.51*clearance;
    float cover=dot(fromBall.xz,fromBall.xz)/max(rad*rad,.00001);
    float contact=exp(-cover*3.)*.77+exp(-cover*.81)*.19;
    ao*=1.-contact*exp(-6.1*clearance)*step(.001,ball.w);
  }
  outgoingLight*=ao;
`;

const maps=["dunes","dunes-n","wash","wash-n"].map(file=>"/materials/"+file+".webp");
// The water level here matches the displacement in Ocean. The thin film
// draining between waves darkens the upper foreshore long after each crest.
const tint=/* glsl */`
  vec2 p=vBeach.xz;
  float a=dot(p,vec2(.085,.03))+uTime;
  float b=dot(p,vec2(-.025,.105))+uTime*.82;
  float c=dot(p,vec2(.16,-.16))+uTime*1.4;
  float water=min(.58,(sin(a)+cos(b)*.75+sin(c)*.28)*uAmp)-.7;
  vec2 grains=p*.535;
  vec2 wetUv=mat2(.867,.498,-.498,.867)*p*.39;
  vec3 sand=texture2D(drySand,grains).rgb;
  vec3 bed=texture2D(wetSand,wetUv).rgb;
  float breakup=texture2D(map,p*.053).r-.227;
  float sandMix=smoothstep(-.091,.101,breakup+(bed.g-.123)*.74);
  float above=vBeach.y-water+.068*breakup;
  float wash=1.-smoothstep(-.008,.122,above);
  float tide=1.-smoothstep(-.63,-.276,vBeach.y+breakup*.43);
  float damp=max(uRain,max(tide,wash));
  float dry=1.-smoothstep(-.217,-.035,vBeach.y);
  vec3 drift=mix(sand*vec3(1.61,1.55,1.51),diffuseColor.rgb*1.73,.117+.316*sandMix);
  vec3 minerals=texture2D(map,mat2(.79,-.614,.614,.79)*p*.379).rgb;
  drift=mix(drift,minerals*vec3(1.41,1.34,1.34),.14+.12*(1.-dry));
  vec3 soaked=mix(drift*.67,bed*vec3(1.62,1.55,1.39),.72);
  diffuseColor.rgb=mix(drift,soaked,damp)*(1.-.269*wash);
  float ripple=sin(p.y*26.+sin(p.x*1.63)*1.33+breakup*8.);
  diffuseColor.rgb*=1.+.028*ripple*dry;
`;
const normalPatch=/* glsl */`
  vec3 grit=texture2D(dryNormals,grains).xyz*2.-1.;
  vec3 rippleN=texture2D(wetNormals,wetUv).xyz*2.-1.;
  vec3 detail=mix(grit,mapN,.095+.294*sandMix);
  detail=mix(detail,rippleN,.74*damp);
  detail.xy*=.56-.4*wash;
  normal=normalize(tbn*detail);
`;

export function Strand(){
  const {sand,sandNormal}=useCityTextures();
  const {storm}=useAtmosphere();
  const [dry,dryN,wet,wetN]=useLoader(THREE.TextureLoader,maps);
  const beach=useMemo(shoreMesh,[]);
  const data=useMemo(()=>{
    for(const t of [dry,dryN,wet,wetN]){
      t.wrapS=t.wrapT=THREE.RepeatWrapping;
      t.anisotropy=8;
    }
    dry.colorSpace=wet.colorSpace=THREE.SRGBColorSpace;
    const occlusion=beachAmbient();
    const uniforms={
      beachOcclusion:{value:occlusion},beachBalls:{value:beachBalls},
      drySand:{value:dry},wetSand:{value:wet},dryNormals:{value:dryN},wetNormals:{value:wetN},
      uRain:{value:0},uAmp:{value:0},uTime:{value:0}
    };
    const material=new THREE.MeshStandardMaterial({map:sand,normalMap:sandNormal});
    material.onBeforeCompile=shader=>{
      Object.assign(shader.uniforms,uniforms);
      shader.vertexShader="varying vec3 vBeach;\n"+shader.vertexShader.replace("#include <begin_vertex>",
        "#include <begin_vertex>\n vBeach=position;");
      shader.fragmentShader=`varying vec3 vBeach;
        uniform vec4 beachBalls[5];
        uniform sampler2D beachOcclusion,drySand,wetSand,dryNormals,wetNormals;
        uniform float uRain,uAmp,uTime;
      `+shader.fragmentShader
        .replace("#include <map_fragment>","#include <map_fragment>\n"+tint)
        .replace("#include <roughnessmap_fragment>",`#include <roughnessmap_fragment>
          roughnessFactor=mix(.89+.08*breakup,.41,damp)-.251*wash;`)
        .replace("#include <normal_fragment_maps>","#include <normal_fragment_maps>\n"+normalPatch)
        .replace("#include <opaque_fragment>",shade+`float bubbles=(1.-smoothstep(.011,.082,abs(above-.012)));
          outgoingLight+=vec3(.53,.679,.685)*bubbles*smoothstep(.18,.34,sand.g+breakup)*min(1.,length(outgoingLight)*3.5);
          #include <opaque_fragment>`);
    };
    return {material,uniforms,occlusion};
  },[sand,sandNormal,dry,dryN,wet,wetN]);
  useEffect(()=>()=>{data.material.dispose();data.occlusion.dispose();},[data]);
  const {amp,freq}=waveParameters(storm?"typhoon":"clear");
  data.uniforms.uRain.value=storm?.88:0;
  data.uniforms.uAmp.value=amp;
  useFrame(({clock})=>{data.uniforms.uTime.value=clock.elapsedTime*freq;});
  return <mesh geometry={beach} material={data.material} receiveShadow/>;
}
