import {Rooftop} from "./Rooftop";
import {loggias,roofGarden,officeFront,lantern,crown} from "./facadeDetails";
import { memo, useMemo } from "react";
import * as THREE from "three";
import { useAtmosphere } from "./Atmosphere";
import { MeshBuilder, randomStream, type XYZ } from "./geometry";
import { SKYLINE_BUILDINGS } from "./worldPhysics";

import { curtainMaterial } from "./glazing";
import { Surface } from "./Surface";
export { curtainMaterial } from "./glazing";

// A cut-corner footprint lets stepped towers, offices and hotels share the
// same structural grid, while retaining their original ground colliders.
function footprint(x: number, z: number, w: number, d: number, cut: number) {
  const a = w * .5, b = d * .5;
  const coords = [
    [-a+cut,b], [a-cut,b], [a,b-cut], [a,-b+cut],
    [a-cut,-b], [-a+cut,-b], [-a,-b+cut], [-a,b-cut],
  ];
  return (i: number, height: number): XYZ => [x+coords[i%8][0],height,z+coords[i%8][1]];
}

const glassColors = ["#64988f","#3e647f","#a29a89","#427478","#3f5064","#978277","#406271","#9aabbb"];
const metals = ["#c5c1b9", "#494e58", "#7e888c", "#b29d7f", "#5d676e"];
const distantTowers = () => {
  const rand = randomStream(1984);
  const towers = [];
  for (let i = 0; i < 34; i++) {
    for (let j = 0; j < 6; j++) {
      const x = (i - 16.5)*13.5;
      const z = -62-j*14;
      if (Math.abs(x)<8 || (Math.abs(x)<102 && z < -66) || rand() < .19) continue;
      const h = (7 + Math.pow(rand(), 2.18)*55) * (j===0 ? .51 : 1);
      towers.push({ x, z, w: 6+rand()*6, d: 6+rand()*6, h, neon: "#ffd59a", hasHelipad: false });
    }
  }
  return towers;
};

export function buildSkyline(distant: boolean) {
  const towers = distant ? distantTowers() : SKYLINE_BUILDINGS;
  const glass = new MeshBuilder(), steel = new MeshBuilder(), strips = new MeshBuilder(), roofs = new MeshBuilder();
  const parts={roofs,steel,strips,glass:new MeshBuilder()};
  const facade: number[] = [];
  const rand = randomStream(distant ? 2730 : 904);
  towers.forEach(({x,z,h,w,d,neon,hasHelipad}, k) => {
    const local=distant?undefined:SKYLINE_BUILDINGS[k];
    const main = !distant && x === 0;
    const hotel = !distant && z>0;
    const frame = metals[k%metals.length];
    const stone=local?.theme==="amber";
    const tint=stone?["#625040","#755e44","#836956"][k%3]:
      hotel?(x>0?"#3e746e":"#867666"):glassColors[(k*3)%glassColors.length];
    const cut = Math.min(w,d)*(main?.22:k%4===0?.16:.044);
    const warm = hotel || k%3===0 ? "#ffd6a0" : "#b0dcf8";
    const base = distant ? 0 : 3.7;
    if (!distant && !SKYLINE_BUILDINGS[k].openLobby) {
      steel.box([x,.21,z],[w+1.1,.42,d+1.1],"#696860");
      glassPodium(x,z,w,d,frame,steel,strips);
    }
    let start = base;
    const levels = main ? [.48,.77,.91,1] : hotel ? [.84,1] :
      stone&&!hasHelipad ? [.57,.85,1] :
      k%3===0 ? [.69,.916,1] : k%4===1&&h>26 ? [.74,1] : [1];
    let topW=w,topD=d;
    levels.forEach((f,level) => {
      const end = base + (h-base)*f;
      const setback=stone?.16:.113;
      const tw=topW=w*(1-level*setback),td=topD=d*(1-level*setback);
      const p = footprint(x,z,tw,td,cut);
      const floors = Math.max(1, Math.round((end-start)/(hotel?2.16:1.65+(k%4)*.13)));
      for (let i=0;i<8;i++) {
        const a = p(i,start), b = p(i+1,start), c = p(i+1,end), e = p(i,end);
        const columns = Math.max(1,Math.round(Math.hypot(a[0]-b[0],a[2]-b[2])/(.88+(k%3)*.17)));
        glass.quad(a,b,c,e,tint,columns,floors);
        const face = ((k+1)*32 + level*8+i)*(hotel?-1:1);
        facade.push(face,face,face,face);
        if (distant) continue;
        steel.beam(a,e,.067,frame,true);
        if ((i%2===1 && (k%3===0 || main)) || (level===levels.length-1 && k%4===2)) {
          strips.beam(a,e,.035,main?warm:neon,true);
        }
        if (i%2===0 && (main || k%3===1&&!stone&&!hotel)) {
          for (let j=1;j<columns;j++) {
            const cx = a[0]+(b[0]-a[0])*j/columns;
            const cz = a[2]+(b[2]-a[2])*j/columns;
            steel.box([cx,(start+end)/2,cz],[.064,end-start,.11],frame);
          }
        }
        if (main && i%2===0) {
          steel.beam(a,c,.094,"#b7bfbd",true);
          steel.beam(b,e,.094,"#b7bfbd",true);
        }
      }
      if(local&&hotel){
        loggias(parts,local,tw,td,start,end,floors,k);
        start=end;
        return;
      }
      if(local&&!main)officeFront(parts,local,tw,td,start,end,k,level);
      const step=k%2?4:6;
      for (let j=step; !distant&&!stone && j<floors; j+=step) {
        const y = start+(end-start)*j/floors;
        steel.box([x,y,z],[tw+.3,.135,td+.3],frame);
      }
      roofs.box([x,end,z],[tw+.13,.23,td+.13],frame);
      if (!distant || k%4===0) strips.box([x,end-.14,z],[tw+.16,.064,td+.16],main?"#ffe0a1":warm);
      start=end;
    });

    // Parapets, mechanical plant, antennae and obstruction lights.
    if(local&&hotel){
      roofGarden(parts,local,topW,topD);
      return;
    }
    const cap = h*.043 + .45;
    roofs.box([x,h+cap/2,z],[w*.52,cap,d*.5],frame);
    if (distant) {
      if (k%3===0) steel.box([x,h+cap+1.5,z],[.16,3,.16],"#626874");
      return;
    }
    if(local){
      if(main)lantern(parts,local,topW,topD);
      else crown(parts,local,topW,topD,cap);
    }
    for(let i=0;i<5;i++) {
      steel.box([x,h+.25+i*.26,z],[w*.55,.08,d*.53],"#424950");
      if (i<3) steel.box([x+(i-1)*1.12,h+.43,z+d*.31],[.94,.6,.64],"#99a2a4");
    }
    if (hasHelipad && !main) {
      roofs.box([x,h+cap+.09,z],[4.2,.15,4.2],"#656c6f");
      for(let i=0;i<16;i++){
        const a=i*Math.PI/8, b=(i+1)*Math.PI/8;
        steel.beam([x+1.65*Math.cos(a),h+cap+.17,z+1.65*Math.sin(a)],[x+1.65*Math.cos(b),h+cap+.17,z+1.65*Math.sin(b)],.049,"#e1dcb6",true);
      }
      for (const dx of [-.46,.46]) steel.box([x+dx,h+cap+.17,z],[.22,.02,1.72],"#f7e2a3");
      steel.box([x,h+cap+.17,z],[.8,.02,.22],"#f7e2a3");
    } else if (h>23) {
      const length = main ? 11 : 2 + rand()*4;
      steel.beam([x,h,z],[x,h+length+cap,z],.075,"#a4b0b2");
      if (main) {
        for(const side of [-1,1]) steel.beam([x+side*1.55,h+cap,z],[x,h+cap+6,z],.124,"#95abb7");
        strips.box([x,h+cap+4,z],[.18,8,.18],"#c2e9ff");
      }
      strips.box([x,h+length+cap,z],[.23,.23,.23],"#ff4623");
    }
  });
  const walls = glass.build();
  walls.setAttribute("facade",new THREE.Float32BufferAttribute(facade,1));
  return { walls, steel:steel.build(), strips:strips.build(), roofs:roofs.build(), guards:distant?null:parts.glass.build() };
}

function glassPodium(x:number,z:number,w:number,d:number,frame:string,steel:MeshBuilder,strips:MeshBuilder) {
  steel.box([x,3.55,z],[w+1.48,.35,d+1.48],frame);
  steel.box([x,3.19,z],[w+1.31,.25,d+1.31],"#31393d");
  strips.box([x,3.3,z],[w+1.36,.068,d+1.36],"#ffdcaa");
  for (const side of [-1,1]) {
    for (const axis of [0,1]) {
      const len = axis?d:w;
      const cols = Math.ceil(len/1.5);
      for(let i=0;i<=cols;i++){
        const a=(len+.93)*(i/cols-.5);
        const b=((axis?w:d)+.94)/2*side;
        steel.box([x+(axis?b:a),1.69,z+(axis?a:b)],[.176,3.35,.176],frame);
        strips.box([x+(axis?b:a)*.97,2.77,z+(axis?a:b)*.97],[.22,.22,.22],"#ffd195");
      }
    }
  }
  steel.box([x,1.68,z],[w-2.55,2.95,d-2.55],"#39444d");
}

export const Skyline = memo(function Skyline({ distant = false }: { distant?: boolean }) {
  const maps = useMemo(() => buildSkyline(distant), [distant]);
  const glass = useMemo(()=>curtainMaterial(!distant),[distant]);
  const { lights } = useAtmosphere();
  glass.lights.value = lights;
  return (
    <group name={distant?"远郊塔群":"滨海天际线"}>
      {!distant&&<Rooftop/>}
      <mesh geometry={maps.walls} material={glass.material} castShadow={!distant} receiveShadow={!distant} />
      <mesh geometry={maps.steel} castShadow={!distant} receiveShadow={!distant}>
        <Surface kind="steel" roughness={.39} metalness={.5} />
      </mesh>
      <mesh geometry={maps.roofs} castShadow={!distant} receiveShadow={!distant}>
        <Surface kind="cement" roughness={.74} metalness={.12} />
      </mesh>
      {maps.guards&&<mesh geometry={maps.guards}>
        <meshStandardMaterial vertexColors roughness={.114} metalness={.482} side={THREE.DoubleSide}
          forceSinglePass transparent opacity={.244} depthWrite={false}/>
      </mesh>}
      <mesh geometry={maps.strips}>
        <meshBasicMaterial vertexColors color={new THREE.Color().setScalar(.42+lights*2.45)} />
      </mesh>
    </group>
  );
});

/** The small frontier towers use the same glazing, with local coordinates. */
export function FrontierTower({ width, height, seed }: { width: number; height: number; seed: number }) {
  const walls = useMemo(() => {
    const p = footprint(0, 0, width, width, width*.08);
    const batch = new MeshBuilder();
    const facade: number[] = [];
    for (let i=0;i<8;i++) {
      batch.quad(p(i,0),p(i+1,0),p(i+1,height),p(i,height),glassColors[seed%glassColors.length],
        i%2===0 ? Math.round(width) : 1, Math.ceil(height/1.7));
      for (let j=0;j<4;j++) facade.push(i+seed);
    }
    const result = batch.build();
    result.setAttribute("facade",new THREE.Float32BufferAttribute(facade,1));
    return result;
  }, [width,height,seed]);
  const glass = useMemo(curtainMaterial, []);
  glass.lights.value = useAtmosphere().lights;
  return (
    <group>
      <mesh geometry={walls} material={glass.material} castShadow receiveShadow />
      <mesh position={[0,height,0]}>
        <boxGeometry args={[width+.15,.24,width+.15]} />
        <meshStandardMaterial color="#768287" />
      </mesh>
    </group>
  );
}
