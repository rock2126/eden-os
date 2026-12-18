import {useFrame} from "@react-three/fiber";
import {useMemo,useRef} from "react";
import * as THREE from "three";
import type {WalkerPose} from "./pedestrians";

const {smoothstep}=THREE.MathUtils;
const bell=(d:number,w:number)=>Math.exp(-((d/w)**2));
// Model the top of the quilt in the same coordinates as the supine skeleton.
// A folded hem and three ridges follow the chest, knees and toes.
function quilt(seed:number,height:number){
  const w=42,h=58;
  const cloth=new THREE.PlaneGeometry(1,1,w,h);
  const pos=cloth.attributes.position;
  const colors=new THREE.BufferAttribute(new Float32Array(3*pos.count),3);
  const tint=new THREE.Color(["#698784","#7089a3","#bf8c67","#748174","#b9a784","#957974"][seed%6]);
  for(let i=0;i<pos.count;i++){
    const v=Math.floor(i/(w+1))/h,u=i%(w+1)/w*2-1;
    const x=u*.632,z=v*1.534-.343*height;
    const ripple=Math.sin(12*z+5*x+seed*.01);
    const offset=z+.023*Math.sin(x*10+seed)+.018*Math.cos(x*5);
    const p=offset/height;
    const knee=bell(p-.41,.176);
    const toe=bell(p-.864,.174);
    const rib=bell(p+.346,.218);
    const rise=.23+.033*height+.057*rib+.068*knee+.061*toe;
    const falloff=1-smoothstep(Math.abs(x+.016*ripple),.115+.097*rib,.526+.048*rib);
    const lump=.022*Math.cos(7*p-5*x)+.012*Math.sin(34*x+6*p+ripple)+.008*Math.sin(54*p+6*x+ripple);
    const hem=.043*bell(v-.042,.025)+.019*bell(v-.081,.018);
    const y=.046+lump*.74+falloff*(rise-.037*bell(x,.076)*knee)+hem-.058*(1-smoothstep(v,0,.019));
    pos.setXYZ(i,x,y-.171*smoothstep(v,.919,1),offset);
    const c=v<.066?new THREE.Color("#f0ead9"):tint.clone();
    c.multiplyScalar((.89+.11*Math.cos(x*26+ripple*2))*(v>.836&&v<.882||v>.913&&v<.93?1.76:1));
    colors.setXYZ(i,c.r,c.g,c.b);
  }
  cloth.setAttribute("color",colors);
  cloth.computeVertexNormals();
  return cloth;
}

export function Bedding({body,seed,height}:{body:WalkerPose;seed:number;height:number}){
  const geo=useMemo(()=>quilt(seed,height),[seed,height]);
  const mesh=useRef<THREE.Mesh>(null);
  useFrame(({clock})=>{
    if(!mesh.current)return;
    const amount=smoothstep(body.lying??0,.62,.986);
    mesh.current.visible=amount>.005;
    if(!mesh.current.visible)return;
    mesh.current.scale.set(1,.976+.014*Math.sin(1.46*clock.elapsedTime+seed),amount);
    mesh.current.position.set(0,body.seatHeight??.5,(1-amount)*1.08);
  });
  return <mesh ref={mesh} geometry={geo} visible={false} castShadow receiveShadow>
    <meshStandardMaterial vertexColors side={THREE.DoubleSide} roughness={.963}/>
  </mesh>;
}

