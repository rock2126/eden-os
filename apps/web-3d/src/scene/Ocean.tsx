import { useEffect, useMemo, useRef } from "react";
import { useFrame, useLoader, useThree } from "@react-three/fiber";
import { Reflector } from "three/examples/jsm/objects/Reflector.js";
import * as THREE from "three";
import { Boulevards } from "./Boulevards";
import { useAtmosphere } from "./Atmosphere";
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
  },
  vertexShader: /* glsl */ `
    uniform mat4 textureMatrix;
    uniform float time, amplitude;
    varying vec3 vWorld;
    varying vec2 vSlope;
    varying vec4 vMirror;

    void main() {
      vec2 p = vec2(position.x,-position.y);
      float a = dot(p,vec2(.085,.03))+time;
      float b = dot(p,vec2(-.025,.105))+time*.82;
      float c = dot(p,vec2(.16,-.16))+time*1.4;
      float h = (sin(a) + cos(b)*.75 + sin(c)*.28)*amplitude;
      vSlope = amplitude * (vec2(.085,.03)*cos(a) - vec2(-.025,.105)*sin(b)*.75 + vec2(.16,-.16)*cos(c)*.28);
      vec3 displaced = position + vec3(0.,0.,min(.58,h)-.73);
      vWorld = (modelMatrix*vec4(displaced,1.)).xyz;
      vMirror = textureMatrix*vec4(position+vec3(0.,0.,-.73),1.);
      gl_Position = projectionMatrix*viewMatrix*vec4(vWorld,1.);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse, ripples;
    uniform float time, amplitude, strength, density;
    uniform vec3 sun, tint, sky;
    uniform bool storm, night;
    varying vec3 vWorld;
    varying vec2 vSlope;
    varying vec4 vMirror;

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
      // A rough sun trail broadens with the slope distribution at grazing angles.
      vec3 h = normalize(view+sun);
      float nh = max(0.,dot(n,h));
      float shine = pow(nh,storm?260.:780.)*3.6 + pow(nh,95.)*.15;
      water += tint*strength*shine*clamp(1.15-ndv,.15,1.);
      float breaker = abs(p.y-50.4 + vWorld.y*3.5 + sin(p.x*.52+time)*.32 + a.z*2.5);
      float froth = (1.-smoothstep(.0,1.42,breaker))*shore*smoothstep(-.11,.21,c.z+b.z);
      water += mix(vec3(.57,.69,.68),vec3(.05,.095,.14),float(night))*froth;
      float fog = 1.-exp(-pow(density*dist,2.));
      gl_FragColor = vec4(mix(water,sky,fog),1.);
    }
  `,
};

export function WaterfrontSurfaces() {
  const surfaces = useRef<THREE.Group>(null);
  const small = useThree((s) => s.size.width < 820);
  const light = useAtmosphere();
  const rippleMap = useLoader(THREE.TextureLoader, "/materials/ripples.webp");
  const surface = useMemo(() => {
    const n = small ? 112 : 208;
    const geometry = new THREE.PlaneGeometry(2, 2, n, n);
    const v = geometry.attributes.position;
    // Retain fine waves around the coast and a continuous plane to the horizon.
    const expand = (x: number) => 180*x + 1420*x**9;
    for (let i=0; i<v.count; i++) v.setXY(i,expand(v.getX(i)),expand(v.getY(i)));
    const mirror = new Reflector(geometry, {
      textureWidth: small ? 384 : 896, textureHeight: small ? 448 : 512,
      clipBias: .001, multisample: 0, shader: oceanShader,
    });
    mirror.rotation.x = -Math.PI/2;
    mirror.position.y = .03;
    mirror.renderOrder = -2;
    mirror.raycast = () => {};
    const drawMirror = mirror.onBeforeRender;
    const last = new THREE.Matrix4();
    let frame = 0;
    mirror.onBeforeRender = function (renderer, scene, camera, ...rest) {
      // Still camera reflections need only track moving ships and lights.
      if (last.equals(camera.matrixWorld) && ++frame % (small ? 5 : 3) !== 0) return;
      last.copy(camera.matrixWorld);
      // These near-coplanar materials sample the mirror themselves.
      if (surfaces.current) surfaces.current.visible = false;
      try {
        drawMirror.call(this, renderer, scene, camera, ...rest);
      } finally {
        if (surfaces.current) surfaces.current.visible = true;
      }
    };
    return mirror;
  }, [small]);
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
  useFrame(({ clock }) => { u.time.value = clock.elapsedTime * freq; });

  const mirror = useMemo(() => ({
    texture: surface.getRenderTarget().texture,
    projection: u.textureMatrix.value as THREE.Matrix4,
  }), [surface,u]);
  return (
    <>
      <primitive object={surface} />
      <Boulevards mirror={mirror} surfaces={surfaces} />
    </>
  );
}
