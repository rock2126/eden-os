import { useMemo, useEffect, type RefObject } from "react";
import * as THREE from "three";
import { useAtmosphere } from "./Atmosphere";
import { useCityTextures } from "./cityTextures";
import { MeshBuilder, ground, type XYZ } from "./geometry";
import { beachHeight } from "./terrain";
import { SKYLINE_BUILDINGS } from "./worldPhysics";
import { Trees, type Tree } from "./Vegetation";

import {streets,lamps,planterRows} from "./streetLayout";

function buildStreets() {
  const paint = new MeshBuilder(), road = new MeshBuilder(), curb = new MeshBuilder();
  const cream = "#e7e0cb";
  for(const [axis,center,width,from,to] of streets) {
    const horizontal = axis==="x";
    const y = horizontal ? .032 : .014;
    const w = width*.5;
    const at = (u:number,v:number,h:number):XYZ => horizontal ? [u,h,center+v] : [center+v,h,u];
    const line = (u:number,v:number,len:number,size:number,col:string) =>
      paint.box(at(u,v,.044),horizontal ? [len,.009,size] : [size,.009,len],col);
    const junction = (u:number,extra=0) => streets.some(([other,c,d,a,b])=>
      other!==axis && center>=a-w && center<=b+w && Math.abs(u-c)<d/2+extra);
    const clear = (u:number) => Math.hypot(...(horizontal ? [u,center] : [center,u]))>10.4 && !junction(u,1);
    if(horizontal) {
      road.quad(at(from,w,y),at(to,w,y),at(to,-w,y),at(from,-w,y),"white",(to-from)/4,width/4);
    } else {
      road.quad(at(to,-w,y),at(to,w,y),at(from,w,y),at(from,-w,y),"white",width/4,(to-from)/4);
    }
    for(let u=from+.45;u<to;u+=.9) {
      if(!clear(u)) continue;
      if(!horizontal&&center===20&&u>17.3)continue;
      for(const side of [-1,1]) {
        const edge = (w+.06)*side;
        curb.box(at(u,edge,.039),horizontal ? [.89,.17,.2] : [.2,.17,.89],"#99988e");
        line(u,(w-.22)*side,.9,.066,cream);
        line(u,.093*side,.9,.065,"#daa957");
      }
    }
    for(const [other,c,d,a,b] of streets) {
      if(other===axis || center<a-w || center>b+w || (c===17.67&&axis==="x")) continue;
      for(const side of [-1,1]){
        const u=c+side*(d/2+1.27);
        if (u<from+.91 || u>to-.91 || Math.hypot(u,center)<10.62) continue;
        const count=Math.floor(width/.61);
        for(let i=0;i<count;i++) line(u,(i-(count-1)*.5)*.59,1.78,.315,cream);
        line(u+side*1.42, w*.5*side,w-.06,.17,cream);
      }
    }
  }
  // A paved circulatory lane around the raised square, with dashed yield marks.
  for(let i=0;i<128;i++){
    const a=i*Math.PI/64,b=(i+1)*Math.PI/64;
    const p=(r:number,t:number,h=.053):XYZ=>[Math.sin(t)*r,h,Math.cos(t)*r];
    road.quad(p(10.22,a),p(10.22,b),p(6.21,b),p(6.21,a),"white",.1,.97);
    paint.quad(p(6.85,a,.061),p(6.85,b,.061),p(6.78,b,.061),p(6.78,a,.061),"#f1bb67");
    if(i%4<2)paint.quad(p(9.78,a,.061),p(9.78,b,.061),p(9.68,b,.061),p(9.68,a,.061),cream);
  }
  return { road:road.build(), paint:paint.build(), curb:curb.build() };
}

// Bake static contact shading and lamp footprints into a local two-channel map.
// Red is ambient occlusion, green is irradiance from the lamp housings.
function pavementLightMap() {
  const canvas=document.createElement("canvas");
  canvas.width=canvas.height=1024;
  const ctx=canvas.getContext("2d")!;
  ctx.setTransform(8,0,0,8,512,512);
  ctx.fillStyle="#f00";
  ctx.fillRect(-64,-64,128,128);
  ctx.shadowColor="black";
  ctx.shadowBlur=22;
  ctx.fillStyle="black";
  for(const {x,z,w,d} of SKYLINE_BUILDINGS) ctx.fillRect(x-w/2-.51,z-d/2-.51,w+1.02,d+1.02);
  ctx.shadowBlur=7;
  for(const [x,z] of lamps) ctx.fillRect(x-.23,z-.23,.46,.46);
  ctx.shadowBlur=0;
  ctx.globalCompositeOperation="lighter";
  for(const [x,z] of lamps) {
    const r=6.75;
    const hot = x - Math.sign(x)*.72;
    const spread=ctx.createRadialGradient(hot,z,.2,hot,z,r);
    spread.addColorStop(0,"#00fc00");
    spread.addColorStop(.45,"#006300");
    spread.addColorStop(.78,"#001800");
    spread.addColorStop(1,"#000000");
    ctx.fillStyle=spread;
    ctx.fillRect(hot-r,z-r,2*r,2*r);
  }
  const map=new THREE.CanvasTexture(canvas);
  map.flipY=false;
  return map;
}

type Reflections = { texture: THREE.Texture; projection: THREE.Matrix4 };

function useRoadMaterial(asphalt:boolean, reflection: Reflections, radiance:THREE.Texture) {
  const t = useCityTextures();
  const light = useAtmosphere();
  const compiled = useMemo(()=>{
    const mat = new THREE.MeshStandardMaterial({
      map: asphalt?t.asphalt:t.sidewalk, normalMap:asphalt?t.asphaltNormal:t.sidewalkNormal,
      roughnessMap:asphalt?t.asphaltRough:t.sidewalkRough, normalScale:new THREE.Vector2(.54,.54),
      color:asphalt?"#c7c9ce":"#b9bdc3",
    });
    const wetness = {value:0};
    const lights = {value:0};
    mat.onBeforeCompile=(shader)=>{
      Object.assign(shader.uniforms,{
        uMirror:{value:reflection.texture}, uProjection:{value:reflection.projection},
        uRadiance:{value:radiance}, uWetness:wetness, uLights:lights,
      });
      shader.vertexShader = "varying vec3 vStreet;\n"+shader.vertexShader.replace("#include <begin_vertex>",`
        #include <begin_vertex>
        vStreet = (modelMatrix * vec4(position,1.)).xyz;
      `);
      shader.fragmentShader = /* glsl */ `
        uniform sampler2D uMirror, uRadiance;
        uniform float uWetness, uLights;
        uniform mat4 uProjection;
        varying vec3 vStreet;
      `+shader.fragmentShader.replace("#include <opaque_fragment>",/* glsl */ `
        vec2 light = texture2D(uRadiance,vStreet.xz/128.+.5).rg;
        vec4 mirrored = uProjection * vec4(vStreet.x,-vStreet.z,0.,1.);
        vec2 lookup = mirrored.xy / mirrored.w;
        vec2 slope = texture2D(normalMap, vNormalMapUv).rg-.5;
        float valley = texture2D(roughnessMap,vRoughnessMapUv*.19).g;
        float pooling = smoothstep(.35,.83,1.-valley*.84+slope.y*.24+uWetness*.46);
        float wet = uWetness * mix(.14,1.,pooling);
        vec2 delta = slope * vec2(.042,.23)*(1.-.84*wet);
        vec3 reflection = texture2D(uMirror,clamp(lookup+delta,.003,.997)).rgb;
        float grazing = 1.-max(0.,dot(geometryNormal,geometryViewDir));
        outgoingLight = outgoingLight * (1.-.38*wet) * (.24+.76*light.r);
        outgoingLight += vec3(1.,.56,.29) * (.035+diffuseColor.rgb*1.5) * light.g * uLights;
        outgoingLight += reflection * wet * (.07+.58*pow(grazing,2.));
        #include <opaque_fragment>
      `);
    };
    return {mat,wetness,lights};
  },[asphalt,t,reflection,radiance]);
  compiled.wetness.value = light.storm?1:light.night?.28:light.sunset?.19:.02;
  compiled.lights.value=light.lights;
  return compiled.mat;
}

function streetDetails() {
  const objects = new MeshBuilder(), emitters = new MeshBuilder();
  const shrubs:Tree[] = [];
  const steel="#424958", warm="#ffce89";
  for(const [x,z] of lamps) {
    const offset = -Math.sign(x);
    objects.beam([x,0,z],[x,4.6,z],.076,steel);
    objects.beam([x,0,z],[x,.52,z],.143,steel);
    objects.beam([x,4,z],[x+offset*.67,4.74,z],.043,steel);
    objects.beam([x,4.58,z],[x+offset*.92,4.79,z],.065,steel);
    objects.box([x+offset*.96,4.77,z],[.7,.16,.29],steel);
    emitters.box([x+offset*.96,4.67,z],[.6,.056,.23],warm);
    emitters.box([x,.62,z],[.17,.086,.17],warm);
  }
  for (let x=-32;x<45;x+=8) {
    objects.box([x,.19,33.3],[3.6,.44,1.2],"#b7ad98");
    objects.box([x,.4,33.3],[3.34,.07,.97],"#493a2a");
    for(let j=-2;j<=2;j++) shrubs.push([x+j*.68,.4,33.3,.71]);
    // Timber sea-facing benches.
    for(let j=0;j<4;j++) objects.box([x+1.5,.45,35+j*.135],[2.3,.075,.11],"#9a6941");
    for (const dx of [.65,2.35]) objects.box([x+dx,.2,35.2],[.09,.49,.52],steel);
  }
  for (const side of [-1,1]) {
    for (const z of planterRows) {
      const x=5.59*side;
      objects.box([x,.19,z],[1.37,.44,2.7],"#8e8b7f");
      for(let j=-1;j<=1;j++) shrubs.push([x,.35,z+j*.8,.95]);
      emitters.box([x-.69*side,.25,z],[.03,.05,2.23],warm);
    }
  }
  return {objects:objects.build(),lights:emitters.build(),shrubs};
}

export function Boulevards({ mirror, surfaces }: { mirror: Reflections; surfaces:RefObject<THREE.Group> }) {
  const pavement = useMemo(()=>ground(115,84,3.8).translate(-4.5,-.034,-8),[]);
  const beach = useMemo(()=>{
    const geometry = ground(130,26,6.3,118,26).translate(3,0,46);
    const p=geometry.attributes.position;
    for(let i=0;i<p.count;i++) p.setY(i,beachHeight(p.getX(i),p.getZ(i)));
    geometry.computeVertexNormals();
    return geometry;
  },[]);
  const { sand,sandNormal }=useCityTextures();
  const { lights,storm }=useAtmosphere();
  const lightMap = useMemo(pavementLightMap,[]);
  useEffect(()=>()=>lightMap.dispose(),[lightMap]);
  const roads = useMemo(buildStreets,[]);
  const details = useMemo(streetDetails,[]);
  const asphalt = useRoadMaterial(true,mirror,lightMap);
  const tiles = useRoadMaterial(false,mirror,lightMap);
  return (
    <group>
      <group ref={surfaces}>
        <mesh geometry={pavement} material={tiles} receiveShadow />
        <mesh geometry={roads.road} material={asphalt} receiveShadow />
      </group>
      <mesh geometry={beach} receiveShadow>
        <meshStandardMaterial map={sand} normalMap={sandNormal} roughness={storm?.45:.91}
          color={new THREE.Color().setRGB(1.56,1.48,1.32)} />
      </mesh>
      <mesh geometry={roads.curb} receiveShadow><meshStandardMaterial vertexColors roughness={.84}/></mesh>
      <mesh geometry={roads.paint} receiveShadow><meshStandardMaterial vertexColors roughness={.56} /></mesh>
      <mesh geometry={details.objects} castShadow receiveShadow>
        <meshStandardMaterial vertexColors metalness={.25} roughness={.61} />
      </mesh>
      <mesh geometry={details.lights}>
        <meshBasicMaterial vertexColors color={new THREE.Color().setScalar(.66+lights*4.1)} />
      </mesh>
      <Trees type="bush" trees={details.shrubs} />
    </group>
  );
}
