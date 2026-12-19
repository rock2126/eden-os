import {beforeCut} from "./ShotPreparation";
import {ReflectionSchedule,restrictReflection,restoreReflection} from "./reflection";
import { useEffect, useMemo, useRef } from "react";
import { useFrame, useLoader, useThree } from "@react-three/fiber";
import { Reflector } from "three/examples/jsm/objects/Reflector.js";
import * as THREE from "three";
import { Boulevards } from "./Boulevards";
import { useAtmosphere } from "./Atmosphere";
import { useCityTextures } from "./cityTextures";
import { marineLife } from "./marineLife";
import { shoreDepth } from "./coastLayout";
import { waveParameters } from "./worldPhysics";

// A single obliquely clipped reflection pass for the whole bay. Wave displacement
// follows getOceanWaveHeight, including the frequency and amplitude used by boats.
const oceanShader = {
  name: "TidalWater",
  uniforms: {
    tDiffuse: {value:null}, color: {value:null}, textureMatrix: {value:null},
    ripples: {value:null}, time: {value:0}, amplitude: {value:0}, sun: {value:null},
    tint: {value:null}, sky: {value:null}, strength: {value:0}, density: {value:0},
    storm: {value:false}, night: {value:false},
    shoreBed:{value:null}, bedUV:{value:null},
    lagoon:{value:null}, seeBelow:{value:false}, backA:{value:null},backB:{value:null},washA:{value:null},washB:{value:null},
  },
  vertexShader: /* glsl */ `
    uniform mat4 textureMatrix;
    uniform float time, amplitude;
    varying vec3 vWorld;
    varying vec2 vSlope;
    varying vec4 vMirror, vScreen;

    void main() {
      vec2 p = vec2(position.x,-position.y)+modelMatrix[3].xz;
      float a = dot(p,vec2(.085,.03))+time;
      float b = dot(p,vec2(-.025,.105))+time*.82;
      float c = dot(p,vec2(.16,-.16))+time*1.4;
      float h = (sin(a) + cos(b)*.75 + sin(c)*.28)*amplitude;
      vSlope = amplitude * (vec2(.085,.03)*cos(a) - vec2(-.025,.105)*sin(b)*.75 + vec2(.16,-.16)*cos(c)*.28);
      float rest=-.7-modelMatrix[3].y;
      vec3 displaced = position + vec3(0.,0.,min(.58,h)+rest);
      vWorld = (modelMatrix*vec4(displaced,1.)).xyz;
      vMirror = textureMatrix*vec4(position+vec3(0.,0.,rest),1.);
      gl_Position = projectionMatrix*viewMatrix*vec4(vWorld,1.);
      vScreen=gl_Position;
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse, ripples;
    uniform float time, amplitude, strength, density;
    uniform vec3 sun, tint, sky;
    uniform bool storm, night, seeBelow;
    uniform sampler2D lagoon, shoreBed;
    uniform vec4 bedUV;
    uniform vec4 backA, backB, washA, washB;
    float blowWash(vec2 p,vec4 back,vec4 wash,float swirl){
      if(wash.w<.01)return 0.;
      vec2 d=p-back.xy;
      vec2 h=vec2(sin(back.z),cos(back.z));
      vec2 q=vec2(dot(d,h.yx*vec2(1.,-1.)),dot(d,h))/wash.z;
      float ring=length(q*vec2(1.,.368));
      float foam=(1.-smoothstep(.12,1.3,abs(ring-1.47+.34*swirl)))*.772;
      d=(p-wash.xy)/wash.z;
      float astern=-dot(h,d);
      float trailing=abs(dot(d,h.yx*vec2(1.,-1.)));
      foam+=.36*smoothstep(-2.,4.,astern)*(1.-smoothstep(4.,16.,astern))*
        (1.-smoothstep(.0,1.32,abs(trailing-1.04-.131*astern+swirl*.41)));
      return foam*wash.w;
    }
    varying vec3 vWorld;
    varying vec2 vSlope;
    varying vec4 vMirror, vScreen;

    void main() {
      vec2 p = vWorld.xz;
      vec3 view = cameraPosition-vWorld;
      float dist = length(view);
      view /= max(dist,.001);
      vec2 gust = vec2(.17,.32)*time;
      vec3 a = texture2D(ripples,(p+gust)/18.).xyz-.5;
      vec3 b = texture2D(ripples,(p.yx-vec2(.32,-.11)*time)/8.).xyz-.5;
      vec3 c = texture2D(ripples,(p+gust*.65)/3.6).xyz-.5;
      vec2 slopes = vSlope + (a.xy+.54*b.yx+.38*c.xy)*(.205+amplitude*.46);
      vec3 n = normalize(vec3(-slopes.x,1.,-slopes.y));
      float ndv = clamp(dot(n,view),0.,1.);
      float fresnel = .08 + .92*pow(1.-ndv,3.7);
      vec2 uv = vMirror.xy/vMirror.w;
      vec2 warp = slopes * vec2(.10,.32)*clamp(55./dist,.22,1.);
      vec3 reflected = texture2D(tDiffuse,clamp(uv+warp, .003, .997)).rgb;
      float shore = smoothstep(-38.,-35.,p.x)*(1.-smoothstep(45.,49.,p.x));
      float shallows = shore*(1.-smoothstep(47.,63.,p.y + a.b*3.));
      vec3 deep = mix(vec3(.008,.069,.104),vec3(.029,.249,.235),shallows);
      if(storm) deep *= vec3(.79,.62,.63);
      if(night) deep *= .14;
      vec3 water = mix(deep, reflected*vec3(.86,.93,1.), .24+.73*fresnel);
      if(seeBelow) {
        vec2 uvScreen=.5+.5*vScreen.xy/vScreen.w;
        vec2 distortion=slopes*vec2(.083,.144)*clamp(10./dist,.29,1.);
        vec4 beneath=texture2D(lagoon,clamp(uvScreen+distortion,.001,.999));
        float clarity=(1.-fresnel)*(storm?.48:.88);
        water=mix(water,beneath.rgb,clarity*beneath.a);
        float swirl=(a.y+.55*b.x+c.y)*2.;
        float wash=blowWash(p,backA,washA,swirl)+blowWash(p,backB,washB,swirl);
        water+=vec3(.62,.733,.741)*wash*smoothstep(-.29,.57,swirl)*(night?.11:1.);
      }
      // A rough sun trail broadens with the slope distribution at grazing angles.
      vec3 h = normalize(view+sun);
      float nh = max(0.,dot(n,h));
      float shine = pow(nh,storm?260.:780.)*3.6 + pow(nh,95.)*.15;
      water += tint*strength*shine*clamp(1.15-ndv,.15,1.);
      float breaker = abs(p.y-50.4 + vWorld.y*3.5 + sin(p.x*.52+time)*.32 + a.z*2.5);
      float froth = (1.-smoothstep(.0,1.42,breaker))*shore*smoothstep(-.11,.21,c.z+b.z);
      water += mix(vec3(.57,.69,.68),vec3(.05,.095,.14),float(night))*froth;
      // Let nearby rocks, sand and feet show through the breaking wave.
      // The optical path length grows with water depth and viewing angle.
      float transmission=0.;
      if(shore>0. && p.y>33. && p.y<57.) {
        float bed=-2.*texture2D(shoreBed,p*bedUV.xy+bedUV.zw).r;
        float depth=max(0.,vWorld.y-bed);
        float path=depth*inversesqrt(.438+.562*ndv*ndv);
        float film=1.-smoothstep(.012,.14,depth);
        float lace=film*smoothstep(-.04,.18,a.r+b.g+c.b*.6);
        float tintLevel=night?.08:storm?.58:1.;
        vec3 foam=vec3(.68,.8,.78)*tintLevel;
        water=mix(water,foam,.62*lace);
        transmission=shore*(1.-fresnel)*(1.-.83*lace)*(1.-.63*froth)*
          exp(-path*(storm?4.45:2.09))*(1.-smoothstep(.72,1.14,depth));
      }
      float fog = 1.-exp(-pow(density*dist,2.));
      gl_FragColor = vec4(mix(water,sky,fog),1.-transmission);
    }
  `,
};

export function WaterfrontSurfaces({west=false}:{west?:boolean}) {
  const surfaces = useRef<THREE.Group>(null);
  const small = useThree((s) => s.size.width < 820);
  const light = useAtmosphere();
  const rippleMap = useLoader(THREE.TextureLoader, "/materials/ripples.webp");
  const camera=useThree(s=>s.camera);
  const atlas=useLoader(THREE.TextureLoader,"/materials/lagoon.webp");
  const maps=useCityTextures();
  const sea=useMemo(()=>marineLife(atlas,rippleMap,small,maps),[atlas,rippleMap,small,maps]);
  useEffect(()=>()=>sea.dispose(camera),[sea,camera]);
  const surface = useMemo(() => {
    const n = small ? 136 : 204;
    const geometry = new THREE.PlaneGeometry(2, 2, n, n);
    const v = geometry.attributes.position;
    // Retain fine waves around the coast and a continuous plane to the horizon.
    const expand = (x: number) => 102*x + 188*x**5 + 1310*x**17;
    for (let i=0; i<v.count; i++) v.setXY(i,expand(v.getX(i)),expand(v.getY(i)));
    const mirror = new Reflector(geometry, {
      textureWidth: small ? 384 : 896, textureHeight: small ? 448 : 512,
      clipBias: .001, multisample: 0, shader: oceanShader,
    });
    const depth=shoreDepth();
    const material=mirror.material as THREE.ShaderMaterial;
    material.uniforms.shoreBed.value=depth.map;
    material.uniforms.bedUV.value=depth.uv;
    material.transparent=true;
    mirror.rotation.x = -Math.PI/2;
    mirror.position.y = .03;
    mirror.renderOrder = -2;
    mirror.raycast = () => {};
    const drawMirror = mirror.onBeforeRender;
    const schedule=new ReflectionSchedule();
    const hidden:THREE.Object3D[]=[];
    // Wet streets need this frame's planar texture before opaque geometry
    // is drawn. The water itself blends over the sand later. A zero-count
    // child keeps the same single reflection pass and hides with its parent.
    const hook=new THREE.Mesh(new THREE.BufferGeometry(),new THREE.MeshBasicMaterial());
    hook.geometry.setDrawRange(0,0);
    hook.frustumCulled=false;
    hook.renderOrder=-2;
    mirror.add(hook);
    mirror.onBeforeRender=()=>{};
    hook.onBeforeRender = function (renderer, scene, camera, _g, _m, group) {
      sea.draw(renderer,camera);
      if(!schedule.due(camera,mirror.position,small))return;
      // The boulevards sample this texture themselves. In particular,
      // never turn them on when the street layer was already hidden.
      const streets=surfaces.current;
      const shown=streets?.visible;
      if(streets)streets.visible=false;
      try {
        restrictReflection(scene,camera,hidden);
        drawMirror.call(mirror, renderer, scene, camera, geometry, material, group);
      } finally {
        restoreReflection(hidden);
        if(streets)streets.visible=!!shown;
      }
    };
    const dispose=mirror.dispose.bind(mirror);
    mirror.dispose=()=>{
      hook.geometry.dispose();
      hook.material.dispose();
      depth.map.dispose();
      dispose();
    };
    return mirror;
  }, [small,sea]);
  useEffect(() => () => {
    surface.geometry.dispose();
    surface.dispose();
  }, [surface]);

  rippleMap.wrapS = rippleMap.wrapT = THREE.RepeatWrapping;
  const u = (surface.material as THREE.ShaderMaterial).uniforms;
  u.ripples.value = rippleMap;
  u.sun.value = light.sun;
  u.tint.value = light.sunColor;
  u.sky.value = light.haze;
  u.density.value = light.density;
  u.strength.value = light.strength;
  u.night.value = light.night;
  u.storm.value = light.storm;
  const { amp, freq } = waveParameters(light.storm ? "typhoon" : "clear");
  u.amplitude.value = amp;
  u.lagoon.value=sea.texture;
  u.backA.value=sea.pod[0].back;u.washA.value=sea.pod[0].wash;
  u.backB.value=sea.pod[1].back;u.washB.value=sea.pod[1].wash;
  useFrame(({clock,gl,camera})=>{
    // Re-centre the finely tessellated patch around the viewer, including
    // beyond the outer islands. The waves themselves stay fixed in world space.
    surface.position.x=8*Math.round(camera.position.x/8);
    surface.position.z=8*Math.round(camera.position.z/8);
    // Road datum inland, mean water level on the foreshore. Previously
    // the reflection clip plane removed the bottom 73 cm of every wader.
    surface.position.y=west?-.7:.03-.73*THREE.MathUtils.smoothstep(camera.position.z,28,38);
    u.time.value=clock.elapsedTime*freq;
    u.seeBelow.value=sea.advance(clock.elapsedTime,gl,camera,light,amp,freq);
  });

  const mirror = useMemo(() => ({
    texture: surface.getRenderTarget().texture,
    projection: u.textureMatrix.value as THREE.Matrix4,
    origin: surface.position,
  }), [surface,u]);
  return (
    <>
      <primitive object={sea.group} userData={beforeCut}/>
      <primitive object={surface} />
      <group visible={!west}><Boulevards mirror={mirror} surfaces={surfaces} /></group>
    </>
  );
}
