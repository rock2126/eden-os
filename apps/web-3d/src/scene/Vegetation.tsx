import { memo, useLayoutEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { MeshBuilder, randomStream, TAU, type XYZ } from "./geometry";
import { getWindForce } from "./worldPhysics";
import { useEdenStore } from "../store";

export type Tree = [x: number, y: number, z: number, scale: number];
type Species = "pine" | "oak" | "palm" | "bush";
const leafTints = ["#537431","#739245","#405d2e","#748543","#889c45"];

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

function makeOak(bush: boolean) {
  const b = new MeshBuilder();
  const rand=randomStream(6721);
  if (!bush) b.beam([0,0,0],[.05,2.12,0],.126,"#5c4938");
  const branches = bush ? 8 : 14;
  for(let i=0;i<branches;i++){
    const angle = TAU*i*.382;
    const radius = (.92-.84*i/branches) * (bush ? .58 : 1.56);
    const x = Math.cos(angle)*radius, z = Math.sin(angle)*radius;
    const y = bush ? .37+rand()*.25 : 2.14+i*.115+rand()*.49;
    if (!bush) b.beam([0,1.28+i*.067,0],[x,y,z],.052,"#65543f",true);
    const base = new THREE.Color(leafTints[i%5]);
    for(let j=0; j<(bush?19:32);j++) {
      const a = rand()*TAU, r = (bush?.32:.79)*Math.sqrt(rand());
      const px=x+Math.sin(a)*r, pz=z+Math.cos(a)*r;
      const h=y+(rand()-.5)*(bush?.44:1.05);
      const w=(.18+rand()*.22)*(bush?.47:1);
      const dx=Math.cos(a)*w,dz=Math.sin(a)*w;
      const col = base.clone().multiplyScalar(.36+rand()*.4+Math.max(0,h-y)*1.1);
      b.quad([px-dx,h,pz-dz],[px-dz,h+w*.49,pz+dx],[px+dx,h+w*.52,pz+dz],[px+dz,h-w*.6,pz-dx],col);
    }
  }
  return b.build();
}

function makePalm() {
  const rand = randomStream(136);
  const b = new MeshBuilder();
  const trunk = (f:number):XYZ => [f*f*.51-.24*f,5.25*f,.45*f*f];
  for(let i=0;i<20;i++){
    b.beam(trunk(i/20),trunk((i+1)/20),.184-.078*i/20,i%2 ? "#85644b" : "#785a46");
  }
  const [x,y,z] = trunk(1);
  for(let i=0;i<18;i++){
    const t = i*2.4;
    const len = 2.85+rand()*.44-i*.053;
    const lift = .42+i/18*.96;
    const radial = Math.min(1,1.44-i*.043);
    const shade = new THREE.Color(leafTints[i%5]).multiplyScalar(.5+i*.036);
    const frond = (f:number,lateral=0,drop=0):XYZ => [
      x+Math.cos(t)*f*len*radial+Math.sin(t)*lateral,
      y+(lift*f-f*f*.94)*len-drop,
      z+Math.sin(t)*f*len*radial-Math.cos(t)*lateral,
    ];
    for(let j=0;j<13;j++){
      const f=j/13;
      const w=.4*Math.sin(Math.PI*Math.pow(f+.02,.74)) + .04;
      b.quad(frond(f,-.027),frond(f,.027),frond(f+.09,.022),frond(f+.09,-.022),"#7a7738");
      for(const side of [-1,1]){
        const tip=w*(.94+rand()*.38)*side;
        b.quad(frond(f),frond(f+.17,tip,w*.75),frond(f+.2,tip*.8,w*.7),frond(f+.103),
          shade.clone().multiplyScalar(.68+rand()*.57));
      }
    }
  }
  return b.build();
}

const models: Partial<Record<Species, THREE.BufferGeometry>> = {};
function treeGeometry(type:Species) {
  return models[type] ??= type==="palm" ? makePalm() : type==="pine" ? makePine() : makeOak(type==="bush");
}

/** Each stand is one instanced draw. The palm crown flexes about its trunk, even at rest. */
export const Trees = memo(function Trees({ type, trees }: { type: Species; trees: Tree[] }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const wind = useMemo(()=>({value:new THREE.Vector3()}),[]);
  const material = useMemo(()=>{
    const mat = new THREE.MeshStandardMaterial({ vertexColors:true, roughness:.87, side:THREE.DoubleSide });
    mat.shadowSide = THREE.DoubleSide;
    if(type==="palm") mat.onBeforeCompile = (shader)=>{
      shader.uniforms.edenWind=wind;
      shader.vertexShader = "uniform vec3 edenWind;\n"+shader.vertexShader.replace("#include <begin_vertex>",/* glsl */ `
        #include <begin_vertex>
        float phase = instanceMatrix[3].x*.49 + instanceMatrix[3].z + edenWind.z*2.1;
        transformed.xz += edenWind.xy * pow(max(0.,position.y)*.2,2.)*(.038+.018*sin(phase+position.x));
      `);
    };
    return mat;
  },[type,wind]);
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
  useFrame(({clock})=>{
    if(type!=="palm") return;
    const w=getWindForce(clock.elapsedTime,useEdenStore.getState().snapshot?.cityState?.activeWeather ?? "clear");
    wind.value.set(w.vx,w.vz,clock.elapsedTime);
  });
  if (!trees.length) return null;
  return <instancedMesh ref={ref} args={[treeGeometry(type),material,trees.length]} castShadow={type!=="pine"} receiveShadow />;
});
