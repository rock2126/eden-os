import {pillowHeight,pillowCenter} from "./pillowContact";
import {useLayoutEffect,useMemo,useRef} from "react";
import {useFrame} from "@react-three/fiber";
import {hotelBed} from "@eden/shared";
import * as THREE from "three";
import {Surface} from "./Surface";
import {livePedestrians} from "./pedestrians";
import {suite} from "./residentJourney";

const {sin,cos,abs,exp}=Math;
const {smoothstep}=THREE.MathUtils;
const bell=(d:number,w:number)=>exp(-((d/w)**2));

// Closed, two-sided fabric shell. The sides flatten into a sewn flange.
// A second position, colour and normal field represents a loaded pillow.
export function makePillow(){
  const w=46,h=32;
  const faces:number[]=[],uv:number[]=[],rest:number[]=[],compressed:number[]=[],dye:number[]=[],shadow:number[]=[];
  for(const top of [1,-1]){
    const base=rest.length/3;
    for(let j=0;j<=h;j++)for(let i=0;i<=w;i++){
      const u=-cos(Math.PI*i/w),v=-cos(Math.PI*j/h);
      const x=u*(.426-.012*abs(v)**10-.011*(1-v*v));
      const z=v*(.273-.018*abs(u)**8-.009*(1-u*u));
      const edge=Math.min((1-abs(u))*.426,(1-abs(v))*.273);
      const seam=bell(edge-.009,.0065);
      const corner=abs(u*v);
      const gathered=sin(75*x+31*z+1.4*sin(39*z))*cos(26*x+78*z+sin(x*37));
      const folds=(.0035+.0067*corner)*gathered+.0034*sin(63*z-11*x)*cos(35*x);
      const y=pillowHeight(x,z,top,0);
      rest.push(x,y,z);
      const r=Math.hypot(x,(z-.022)*1.123);
      const a=Math.atan2(z-.022,x);
      const press=bell(r,.155)*smoothstep(edge,0,.054);
      const roll=bell(r-.168,.09)*smoothstep(edge,0,.034);
      const pleat=.0059*cos(19*a+.72*sin(7*a)+14*r)+.0036*sin(11*a+8.1*r);
      compressed.push(x,pillowHeight(x,z,top,1),z);
      const shade=(.83+.17*smoothstep(edge,.004,.041))*(1.-.316*seam)*(top===1?1:.59);
      const tint=1+folds*5.7;
      const contact=top===1?1-.873*bell(r,.133)-.064*press+roll*pleat*8:1;
      for(const k of [.731,.681,.577]){
        dye.push(k*shade*tint);
        shadow.push(k*shade*tint*contact);
      }
      uv.push(i/w,j/h);
      if(i&&j){
        const d=base+j*(w+1)+i,b=d-w-1,c=d-1,a=b-1;
        if(top===1)faces.push(a,c,b,c,d,b);
        else faces.push(a,b,c,c,b,d);
      }
    }
  }
  const rim:number[]=[];
  for(let i=0;i<w;i++)rim.push(i);
  for(let i=0;i<h;i++)rim.push(i*(w+1)+w);
  for(let i=w;i>0;i--)rim.push(h*(w+1)+i);
  for(let i=h;i>0;i--)rim.push(i*(w+1));
  const side=(w+1)*(h+1);
  rim.forEach((a,i)=>{
    const b=rim[(i+1)%rim.length];
    faces.push(a,b,a+side,a+side,b,b+side);
  });
  const shell=(pts:number[],rgb:number[])=>{
    const g=new THREE.BufferGeometry();
    g.setAttribute("position",new THREE.Float32BufferAttribute(pts,3));
    g.setAttribute("color",new THREE.Float32BufferAttribute(rgb,3));
    g.setIndex(faces);
    g.computeVertexNormals();
    return g;
  };
  const pillow=shell(rest,dye);
  pillow.setAttribute("uv",new THREE.Float32BufferAttribute(uv,2));
  const load=shell(compressed,shadow);
  for(const key of ["position","color","normal"] as const)pillow.morphAttributes[key]=[load.attributes[key] as THREE.BufferAttribute];
  return pillow;
}

export function Pillows({room,floors=1}:{room?:string;floors?:number}){
  const pillows=useMemo(()=>{
    if(room)return [-1,1].map(side=>({
      at:new THREE.Vector3(side*hotelBed.offset,hotelBed.height,hotelBed.z-pillowCenter(true)),
      yaw:0,id:`hotel/${room}/sleep/${side}`,
    }));
    return Array.from({length:floors*4},(_,i)=>{
      const {number,y,bed,wing}=suite(i+1);
      return {at:new THREE.Vector3(bed.x,y+bed.height,bed.z+wing*pillowCenter(false)),yaw:bed.yaw,id:number};
    });
  },[room,floors]);
  const profile=useMemo(()=>new THREE.Mesh(makePillow()),[]);
  const mesh=useRef<THREE.InstancedMesh>(null);
  const rows=useMemo(()=>pillows.map(({at,yaw})=>new THREE.Matrix4().makeRotationY(yaw).setPosition(at)),[pillows]);
  const cache=useMemo(()=>({
    local:new THREE.Vector3(),indices:new Int32Array(pillows.length),weights:new Float32Array(pillows.length),
  }),[pillows]);
  useLayoutEffect(()=>{
    const batch=mesh.current!;
    batch.count=pillows.length;
    rows.forEach((matrix,i)=>{
      batch.setMatrixAt(i,matrix);
      profile.morphTargetInfluences![0]=0;
      batch.setMorphAt(i,profile);
    });
    batch.computeBoundingSphere();
    batch.instanceMatrix.needsUpdate=true;
    batch.morphTexture!.needsUpdate=true;
    cache.indices.fill(-1);
    cache.weights.fill(0);
  },[rows,cache,profile]);
  useFrame(({camera})=>{
    const batch=mesh.current;
    if(!batch)return;
    const {local,indices,weights}=cache;
    batch.worldToLocal(local.copy(camera.position));
    // Keep a conservative bound covering every bed. Compact the live rows
    // together with their morph weights so changing floors cannot transfer
    // someone's head imprint to the next apartment.
    let count=0,swapped=false,changed=false;
    for(let i=0;i<pillows.length;i++){
      const {id,at}=pillows[i];
      if(local.distanceToSquared(at)>16*16||!room&&Math.abs(local.y-at.y)>2.68)continue;
      let weight=0;
      let embrace=0;
      for(const p of livePedestrians.values()){
        if(p.lying&&(room?p.seatId===id:p.apartment===id)){
          weight=smoothstep(p.lying,.84,.986);
          embrace=p.embrace??0;
          break;
        }
      }
      const slot=count++;
      if(room){
        rows[i].elements[12]=at.x+.156*embrace;
        rows[i].elements[0]=1-.16*Math.abs(embrace);
        batch.setMatrixAt(slot,rows[i]);
        swapped=true;
      }
      if(indices[slot]!==i){
        batch.setMatrixAt(slot,rows[i]);
        indices[slot]=i;
        swapped=true;
      }
      if(weight===weights[slot])continue;
      weights[slot]=weight;
      profile.morphTargetInfluences![0]=weight;
      batch.setMorphAt(slot,profile);
      changed=true;
    }
    batch.visible=count>0;
    batch.count=count;
    if(swapped)batch.instanceMatrix.needsUpdate=true;
    if(changed)batch.morphTexture!.needsUpdate=true;
  });
  return <instancedMesh ref={mesh} args={[profile.geometry,undefined,pillows.length]} castShadow receiveShadow>
    <Surface kind="cotton" roughness={.92} bevel={0} span={.253} relief={.51} side={THREE.DoubleSide}/>
  </instancedMesh>;
}
