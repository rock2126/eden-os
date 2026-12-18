import { memo, useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { useFrame, useLoader } from "@react-three/fiber";
import * as THREE from "three";
import { MeshBuilder, randomStream, TAU, type XYZ } from "./geometry";
import { palmTrunk, palmCrown } from "./palm";
import { Surface } from "./Surface";
import { getWindForce } from "./worldPhysics";
import { useEdenStore } from "../store";

export type Tree = [x: number, y: number, z: number, scale: number];
type Species = "pine" | "oak" | "palm" | "bush";


function makePine() {
  const batch = new MeshBuilder();
  const rand = randomStream(740);
  batch.beam([0,0,0],[0,4.1,0],.093,"#604832",true);
  for (let ring=0;ring<7;ring++) {
    const y = 1+ring*.51;
    const r = 1.28-ring*.124;
    for (let i=0;i<9;i++){
      const t = i/9*TAU + ring*1.2;
      const point = (a:number,d:number,h:number):XYZ => [Math.sin(a)*d,h,Math.cos(a)*d];
      batch.quad(point(t-.55,.64*r,y+.16),point(t,r*(.83+rand()*.36),y-rand()*.42),
        point(t+.55,.64*r,y+.16), [0,y+1.2,0],
        ["#344924","#263e24","#2f4a2e","#415e32","#334728"][Math.floor(rand()*5)]);
    }
  }
  return batch.build();
}

function broadleaf(bush: boolean) {
  const branches = new MeshBuilder(), foliage = new MeshBuilder();
  const rand = randomStream(6721);
  const count = bush ? 12 : 17;
  if (!bush) branches.beam([0,-.16,0],[.05,2.49,0],.134,"#72573e");
  for (let i=0;i<count;i++) {
    const angle = TAU*i*.382;
    const radius = (.95-.87*(i/count)**1.42) * (bush ? .36 : 1.39);
    const x = Math.cos(angle)*radius, z = Math.sin(angle)*radius;
    const y = bush ? .038+rand()*.14 + .059*i/count : 1.96+i*.09+rand()*.44;
    branches.beam([0,bush?-.042:1.29+i*.066,0],[x,y,z],bush?.008:.046,"#675137",true);
    for (let j=0;j<(bush?6:13);j++) {
      const a = rand()*TAU;
      const reach = (bush?.31:.81)*Math.sqrt(rand());
      const lift = (bush?.363:.86)*(.39+rand()*.94) - .24*reach;
      const w = (bush?.17:.31)*(.78+rand()*.66);
      const tint = new THREE.Color().setScalar(.47 + .34*rand() + .47*i/count);
      const plane=a+rand()*1.17-.585;
      const dx=Math.cos(plane)*w,dz=-Math.sin(plane)*w;
      const tile = bush && j===0 ? 2+i%2 : +((i+j)%7===0);
      const u=(tile%2)*.5, v=tile<2?.5:0;
      // Bow the spray. Both strips move by the same amount at their joint.
      const p=(t:number,side:number):XYZ => [
        x+Math.sin(a)*reach*t+dx*side,y+lift*t+.26*reach*Math.sin(t*Math.PI),
        z+Math.cos(a)*reach*t+dz*side
      ];
      foliage.quad(p(0,-1),p(0,1),p(.5,1),p(.5,-1),tint,u+.496,v+.25,u+.004,v+.001);
      foliage.quad(p(.5,-1),p(.5,1),p(1,1),p(1,-1),tint,u+.496,v+.496,u+.004,v+.25);
    }
  }
  return {trunk:branches.build(),crown:foliage.build()};
}

// Instancing gives the same placement to two independent batches. In
// particular a wind gust never detaches the root of a leaf from its trunk.
function useInstances(trees: Tree[]) {
  const ref = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(()=>{
    const mesh=ref.current;
    if(!mesh) return;
    const dummy = new THREE.Object3D();
    const tint = new THREE.Color();
    const rand = randomStream(912);
    trees.forEach(([x,y,z,s],i)=>{
      dummy.position.set(x,y,z);
      dummy.rotation.y=rand()*TAU;
      dummy.scale.set(s,s*(.9+rand()*.22),s);
      dummy.updateMatrix();
      mesh.setMatrixAt(i,dummy.matrix);
      mesh.setColorAt(i,tint.setRGB(.62+rand()*.56,.69+rand()*.49,.73+rand()*.25));
    });
    mesh.instanceMatrix.needsUpdate=true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate=true;
    mesh.computeBoundingSphere();
  },[trees]);
  return ref;
}

type Wind = {value:THREE.Vector4};

function sway(shader: THREE.WebGLProgramParametersWithUniforms, wind: Wind) {
  shader.uniforms.edenWind = wind;
  shader.vertexShader = "uniform vec4 edenWind;\n" + shader.vertexShader.replace("#include <begin_vertex>", /* glsl */ `
    #include <begin_vertex>
    // Project the world breeze back into the randomly rotated instance.
    vec2 wind = vec2(dot(instanceMatrix[0].xz,edenWind.xy),dot(instanceMatrix[2].xz,edenWind.xy));
    wind /= max(.001,dot(instanceMatrix[0].xz,instanceMatrix[0].xz));
    float phase = dot(instanceMatrix[3].xz,vec2(.49,.73)) + 1.75*edenWind.z - 1.9*uv.y;
    float ripple = sin(phase+position.x) + .38*sin(phase*2.8+position.z*2.);
    float flex = edenWind.w==1. ? uv.y : fract(uv.y*2.);
    float weight = flex*flex*edenWind.w;
    transformed.xz += wind * weight * (.031+.012*ripple);
    transformed.y += length(wind) * weight * (.012*ripple+.005*sin(position.z*3.+phase));
  `);
}

type Leafy = Exclude<Species, "pine">;
const models: Partial<Record<Leafy,ReturnType<typeof broadleaf>>> = {};

function LeafyTrees({type,trees}:{type:Leafy;trees:Tree[]}) {
  const palm=type==="palm";
  const tree=models[type] ??= palm ? {trunk:palmTrunk(),crown:palmCrown()} : broadleaf(type==="bush");
  const stems = useInstances(trees);
  const leaves = useInstances(trees);
  const frond = useLoader(THREE.TextureLoader,palm?"/materials/frond.webp":"/materials/sprigs.webp");
  frond.colorSpace=THREE.SRGBColorSpace;
  frond.anisotropy=palm?4:2;
  const wind = useMemo(()=>({value:new THREE.Vector4()}),[]);
  const depth = useMemo(()=>{
    const mat=new THREE.MeshDepthMaterial({
      depthPacking:THREE.RGBADepthPacking, side:THREE.DoubleSide, map:frond, alphaTest:.41
    });
    mat.onBeforeCompile=shader=>sway(shader,wind);
    return mat;
  },[frond,wind]);
  useEffect(()=>()=>depth.dispose(),[depth]);
  useFrame(({clock})=>{
    const w=getWindForce(clock.elapsedTime,useEdenStore.getState().snapshot?.cityState?.activeWeather ?? "clear");
    wind.value.set(w.vx,w.vz,clock.elapsedTime,palm?1:type==='bush'?.071:.166);
  });
  return <>
    <instancedMesh ref={stems} args={[tree.trunk, undefined, trees.length]} castShadow receiveShadow>
      <Surface kind={palm?"palm":"bark"} side={THREE.DoubleSide} roughness={.92} bevel={0} />
    </instancedMesh>
    <instancedMesh ref={leaves} args={[tree.crown, undefined, trees.length]}
      castShadow receiveShadow customDepthMaterial={depth}>
      <meshStandardMaterial vertexColors map={frond} side={THREE.DoubleSide} shadowSide={THREE.DoubleSide}
        alphaTest={.41} roughness={.71} onBeforeCompile={shader=>{
          sway(shader,wind);
          shader.fragmentShader=shader.fragmentShader.replace("#include <opaque_fragment>", /* glsl */ `
            #if NUM_DIR_LIGHTS > 0
              // Backlighting is warmest at glancing angles through the blade.
              float transmitted = max(0.,-dot(normal,directionalLights[0].direction));
              float forward = max(0.,-dot(geometryViewDir,directionalLights[0].direction));
              outgoingLight += diffuseColor.rgb * directionalLights[0].color * vec3(1.12,.88,.43)
                * transmitted * (.083+.18*forward*forward);
            #endif
            #include <opaque_fragment>
          `);
        }}/>
    </instancedMesh>
  </>;
}

let pine: THREE.BufferGeometry | undefined;
function Pines({trees}:{trees:Tree[]}) {
  const ref = useInstances(trees);
  return <instancedMesh ref={ref} args={[pine ??= makePine(),undefined,trees.length]} receiveShadow>
    <meshStandardMaterial vertexColors roughness={.87} side={THREE.DoubleSide} />
  </instancedMesh>;
}

export const Trees = memo(function Trees({ type, trees }: { type: Species; trees: Tree[] }) {
  if (!trees.length) return null;
  return type==="pine" ? <Pines trees={trees}/> : <LeafyTrees key={type} type={type} trees={trees}/>;
});
