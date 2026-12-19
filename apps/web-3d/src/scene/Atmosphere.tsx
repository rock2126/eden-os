import { createContext, memo, useContext, useMemo, useRef, type ReactNode } from "react";
import {terrace,terraceY} from "./terraceRoute";
import { Environment } from "@react-three/drei";
import { useFrame,useLoader } from "@react-three/fiber";
import type { MacroWeather } from "@eden/shared";
import * as THREE from "three";
import { useEdenStore, type DayNightMode } from "../store";

export function getAtmosphere(mode: DayNightMode, hour: number, weather: MacroWeather) {
  const time = mode === "auto" ? ((hour % 24) + 24) % 24 : { day: 13.4, sunset: 17.5, night: 23 }[mode];
  const angle = ((time - 6) / 12) * Math.PI;
  const night = time < 5.5 || time >= 19.5;
  const dusk = !night && (time < 7.5 || time >= 16.5);
  const storm = weather === "typhoon";
  const sunset = dusk && !storm;
  const elevation = night ? 0.4 : dusk ? 0.155 : Math.max(0.35, Math.sin(angle) * 0.9);
  const bearing = night ? -0.86 : Math.cos(angle) * .92;
  const sun = new THREE.Vector3(Math.sin(bearing) * Math.cos(elevation), Math.sin(elevation), -Math.cos(bearing) * Math.cos(elevation));
  const haze = night ? "#273857" : storm ? "#78899a" : dusk ? "#8d8fa4" : "#b5d2e9";
  return {
    sun, night, storm, sunset,
    sky: storm || night ? "rain" : dusk ? "dusk" : "day",
    haze: new THREE.Color(weather === "love_festival" ? (night ? "#503051" : "#e5a4b9") : haze),
    density: storm ? 0.0062 : night ? 0.0039 : dusk ? 0.00285 : 0.00285,
    sunColor: new THREE.Color(night ? "#91bfff" : storm ? "#d1e0f1" : dusk ? "#ffbc7e" : "#fff0db"),
    strength: night ? 0.52 : storm ? 0.65 : dusk ? 4.25 : 3.6,
    lights: night ? 1 : storm ? 0.62 : dusk ? 0.7 : 0.04,
  };
}

type Lighting = ReturnType<typeof getAtmosphere>;
const SkyContext = createContext<Lighting>(getAtmosphere("sunset", 18, "clear"));
export const useAtmosphere = () => useContext(SkyContext);

const skyVertex = /* glsl */ `
  varying vec3 ray;
  void main() {
    ray = position;
    // At optical infinity. Only camera rotation affects the sky.
    gl_Position = (projectionMatrix * vec4(mat3(viewMatrix) * position, 1.)).xyww;
  }
`;

const skyFragment = /* glsl */ `
  varying vec3 ray;
  uniform sampler2D panorama;
  uniform vec3 sun, haze;
  uniform bool night, sunset, storm;
  void main() {
    vec3 dir = normalize(ray);
    float angle = atan(dir.x, -dir.z) - atan(sun.x, -sun.z);
    float y = asin(clamp(dir.y, 0., 1.)) * 0.63661977;
    // Source sun is at 60% of the panorama, elevation 48 degrees in daytime.
    if(!sunset && !night && !storm) y = pow(y, log(.534) / log(asin(sun.y)*.63661977));
    vec3 enc = texture2D(panorama, vec2(.6 + angle * .15915494, max(.001, y))).rgb;
    vec3 hdr = min(enc / max(vec3(.003), 1. - enc), vec3(10.));
    float nearSun = max(0., dot(dir,sun));
    float horizon = pow(1.-max(dir.y,0.), 5.);
    vec3 col = hdr * vec3(.84, 1.04, 1.3);
    if (night) {
      col = vec3(.005,.012,.034) + hdr*vec3(.009,.014,.028);
      col += haze * horizon * .9;
      if (!storm) {
        col += vec3(.19,.29,.42) * pow(nearSun, 240.) + vec3(2.8,3.4,4.) * smoothstep(.99993,.99996,nearSun);
        vec2 grid = vec2(atan(dir.x,dir.z), asin(dir.y)) * 220.;
        float h = fract(sin(dot(floor(grid),vec2(12.9898,78.233))) * 43758.5453);
        col += vec3(smoothstep(.994,1.,h) * (1. - smoothstep(.03,.25,length(fract(grid)-.5)))) * (1.-horizon);
      }
    } else if (storm) {
      col = hdr*vec3(.25,.32,.42);
    } else if (sunset) {
      float dusk = clamp(.88*horizon + pow(nearSun,6.)*.58, 0., 1.);
      col = pow(hdr,vec3(1.065)) * mix(vec3(.072,.14,.25),vec3(.40,.113,.034),dusk);
      col += vec3(.31,.065,.011)*pow(nearSun,36.);
      col += vec3(10.,6.,3.)*smoothstep(.99991,.99997,nearSun);
    }
    col = mix(haze, col, smoothstep(-.05,.04,dir.y));
    col = mix(haze * .16, col, smoothstep(-.23, .0, dir.y));
    gl_FragColor = vec4(col, 1.);
  }
`;

// Keep one shadow pass. Frame the street in front of a walking camera,
// then enlarge coverage for aerial shots. Align the projection to the
// light's pixel grid so contact edges stay still during a slow pan.
function Sunlight({light,small}:{light:Lighting;small:boolean}){
  const lamp=useRef<THREE.DirectionalLight>(null);
  const pixels=small?1024:2048;
  const target=useMemo(()=>new THREE.Object3D(),[]);
  const {forward,x,y}=useMemo(()=>{
    const x=new THREE.Vector3(light.sun.z,0,-light.sun.x).normalize();
    return {x,y:new THREE.Vector3().crossVectors(light.sun,x),forward:new THREE.Vector3()};
  },[light]);
  useFrame(({camera})=>{
    const key=lamp.current;
    if(!key)return;
    const {shadow}=key;
    const ortho=shadow.camera;
    const eye=camera.position;
    const above=eye.y-terraceY;
    const onDeck=above>0&&above<5&&Math.abs(eye.x-terrace.x)<5&&Math.abs(eye.z-terrace.z)<6;
    const height=Math.max(0,onDeck?above:eye.y);
    const {cameraMode,scenicView}=useEdenStore.getState();
    // A few millimetres per texel resolve the webbed feet on the buoy
    // and individual flight feathers on the bird as it banks.
    const close=cameraMode==="tour"&&scenicView==="gulls";
    const span=close?3.9:Math.min(175,Math.max(17,Math.ceil((height*2.28+14)/4)*4));
    const texel=2*span/pixels;
    if(span!==ortho.right){
      ortho.top=ortho.right=span;
      ortho.left=ortho.bottom=-span;
      ortho.updateProjectionMatrix();
      shadow.normalBias=Math.min(.059,texel*.84);
      shadow.bias=close?-.000003:-Math.min(.00014,.000015+texel*.00084);
    }
    const p=target.position.copy(camera.position);
    camera.getWorldDirection(forward);
    p.addScaledVector(forward,Math.min(span*.74,(height+10)/Math.max(.19,-forward.y)));
    for(const axis of [x,y]){
      const step=p.dot(axis)/texel;
      p.addScaledVector(axis,(Math.round(step)-step)*texel);
    }
    key.position.copy(p).addScaledVector(light.sun,248);
    target.updateMatrixWorld();
  });
  return <>
    <primitive object={target}/>
    <directionalLight ref={lamp} target={target} color={light.sunColor} castShadow
      intensity={light.strength} shadow-mapSize-width={pixels} shadow-mapSize-height={pixels}
      shadow-camera-near={.5} shadow-camera-far={498}/>
  </>;
}

const SkyLighting = memo(function SkyLighting({ light, small }: { light: Lighting; small: boolean }) {
  const maps = useLoader(THREE.TextureLoader, ["/materials/dusk.webp", "/materials/day.webp", "/materials/rain.webp"]);
  const uniforms = useMemo(() => ({
    panorama: { value: maps[0] }, sun: { value: new THREE.Vector3() }, haze: { value: new THREE.Color() },
    night: { value: false }, sunset: { value: false }, storm: { value: false },
  }), [maps]);
  // Three keeps references to the compiled uniforms across time-of-day changes.
  uniforms.panorama.value = light.sky === "dusk" ? maps[0] : light.sky === "day" ? maps[1] : maps[2];
  uniforms.panorama.value.wrapS = THREE.RepeatWrapping;
  uniforms.sun.value.copy(light.sun);
  uniforms.haze.value.copy(light.haze);
  uniforms.night.value = light.night;
  uniforms.sunset.value = light.sunset;
  uniforms.storm.value = light.storm;

  const sky = (
    <mesh frustumCulled={false} renderOrder={100}>
      <sphereGeometry args={[1, 40, 24]} />
      <shaderMaterial vertexShader={skyVertex} fragmentShader={skyFragment} uniforms={uniforms}
        depthWrite={false} side={THREE.BackSide} />
    </mesh>
  );

  return (
    <>
      <fogExp2 attach="fog" args={[light.haze, light.density]} />
      {sky}
      <Environment key={light.sky+(light.night?"-night":"")} resolution={small ? 128 : 256} frames={1} environmentIntensity={light.night ? 0.9 : 0.65}>
        {sky}
      </Environment>
      <hemisphereLight args={[light.night ? "#88b1ef" : "#d2e4ff", light.sunset ? "#d59778" : "#9a897e",
        light.night ? 0.38 : light.storm ? 0.82 : light.sunset ? 0.68 : 0.75]} />
      <Sunlight light={light} small={small}/>
    </>
  );
});

export function Atmosphere({ small, children }: { small: boolean; children: ReactNode }) {
  const mode = useEdenStore((s) => s.dayNightMode);
  const hour = useEdenStore((s) => s.dayNightMode === "auto" ? s.snapshot?.stats.worldTimeHour ?? 18 : 0);
  const weather = useEdenStore((s) => s.snapshot?.cityState?.activeWeather ?? "clear");
  const light = useMemo(() => getAtmosphere(mode, hour, weather), [mode, hour, weather]);
  return (
    <SkyContext.Provider value={light}>
      <SkyLighting light={light} small={small} />
      {children}
    </SkyContext.Provider>
  );
}
