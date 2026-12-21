import {Surface} from "./Surface";
import {hotelBed} from "@eden/shared";
import {useFrame} from "@react-three/fiber";
import {useMemo,useRef} from "react";
import * as THREE from "three";
import {livePedestrians,type WalkerPose} from "./pedestrians";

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
    const x=u*.632,z=v*1.587-.334*height;
    const ripple=Math.sin(12*z+5*x+seed*.01);
    const offset=z+.023*Math.sin(x*10+seed)+.018*Math.cos(x*5);
    const p=offset/height;
    const knee=bell(p-.41,.176);
    const toe=bell(p-.864,.174);
    const rib=bell(p+.346,.218);
    const rise=.271+.03*height+.069*rib+.034*knee+.026*toe;
    const falloff=1-smoothstep(Math.abs(x+.016*ripple),.115+.097*rib,.526+.048*rib);
    const lump=.022*Math.cos(7*p-5*x)+.012*Math.sin(34*x+6*p+ripple)+.008*Math.sin(54*p+6*x+ripple);
    const hem=.043*bell(v-.042,.025)+.019*bell(v-.081,.018);
    const y=.046+lump*.74+falloff*(rise-.037*bell(x,.076)*knee)+hem-.058*(1-smoothstep(v,0,.019));
    pos.setXYZ(i,x,y-.171*smoothstep(v,.96,1),offset);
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
    mesh.current.visible=amount>.005&&!body.seatId?.startsWith("hotel/");
    if(!mesh.current.visible)return;
    mesh.current.scale.set(1,.976+.014*Math.sin(1.46*clock.elapsedTime+seed),amount);
    mesh.current.position.set(0,body.seatHeight??.5,(1-amount)*1.08);
  });
  return <mesh ref={mesh} geometry={geo} visible={false} castShadow receiveShadow>
    <Surface kind="cotton" room="quilt" side={THREE.DoubleSide} roughness={.963} bevel={0} span={.266}/>
  </mesh>;
}


function sharedQuilt(edge:string){
  const g=new THREE.PlaneGeometry(1,1,78,69);
  const pos=g.attributes.position,colors=new THREE.BufferAttribute(new Float32Array(pos.count*3),3);
  const main=new THREE.Color("#d8c9b1"),binding=new THREE.Color(edge);
  const peaks=[pos.clone(),pos.clone(),pos.clone(),pos.clone()];
  for(let i=0;i<pos.count;i++){
    const u=pos.getX(i)*2,v=.5-pos.getY(i);
    const x=u*1.29,z=v*1.662-.346+.017*Math.sin(x*12+2);
    const ridge=bell(v-.049,.032),skirt=smoothstep(Math.abs(x),1.116,1.289);
    const hem=bell(v-.075,.009)+bell(v-.925,.009);
    const waves=.008*Math.cos(x*16+Math.sin(z*6))+.006*Math.sin(z*22+Math.cos(x*14));
    const y=.056+waves+.028*ridge+.012*hem-.218*skirt-.214*smoothstep(z,1.19,1.3);
    const depth=.291+.049*bell(z+.234,.251)+.017*bell(z-.42,.263)+.021*bell(z-.935,.214);
    const shift=Math.sin(z*3.81+x*18);
    const r=Math.abs(x+.026*shift);
    const w=1-smoothstep(Math.abs(r-hotelBed.offset),.203,.621);
    const rise=(w*depth+.014*Math.sin(22*x+8*z+shift))*(1-skirt);
    const drape=.012*Math.cos(58*x+3*shift)+.007*Math.sin(37*z-9*x);
    const f=smoothstep(x,-.129,.129);
    peaks[0].setXYZ(i,0,(rise+drape)*(1-f),-.007*(1-f));
    peaks[1].setXYZ(i,0,(rise+drape)*f,.016*f);
    peaks[2].setXYZ(i,0,(1-smoothstep(r,.034,.385))*.108,0);
    const together=(1-smoothstep(r,.357,.734))*(depth+.063)+drape;
    peaks[3].setXYZ(i,0,together-rise-drape-peaks[2].getY(i),.262*(1-smoothstep(v,0,.62)));
    pos.setXYZ(i,x,y,z);
    const c=(v>.693&&v<.904||hem>.51?binding:main).clone();
    const line=.049*Math.sin((x+z)*59)*Math.sin((x-z)*59);
    c.multiplyScalar((.914+line+.082*shift)*(.95+.22*hem));
    colors.setXYZ(i,c.r,c.g,c.b);
  }
  g.setAttribute("color",colors);
  g.computeVertexNormals();
  g.morphTargetsRelative=true;
  g.morphAttributes.position=peaks;
  g.morphAttributes.normal=peaks.map((p,index)=>{
    const copy=new THREE.BufferGeometry();
    const attr=pos.clone();
    for(let i=0;i<pos.count;i++)attr.setXYZ(i,pos.getX(i),pos.getY(i)+p.getY(i),pos.getZ(i)+p.getZ(i));
    copy.setIndex(g.index);
    copy.setAttribute("position",attr);
    copy.computeVertexNormals();
    const n=copy.attributes.normal,rest=g.attributes.normal;
    for(let i=0;i<pos.count;i++){
      const scale=index===2?.63:1;
      n.setXYZ(i,(n.getX(i)-rest.getX(i))*scale,(n.getY(i)-rest.getY(i))*scale,(n.getZ(i)-rest.getZ(i))*scale);
    }
    return n;
  });
  return g;
}

export function DoubleBedding({room,edge}:{room:string;edge:string}){
  const geometry=useMemo(()=>sharedQuilt(edge),[edge]);
  const sheet=useRef<THREE.Mesh>(null);
  const stop="hotel/"+room+"/sleep/";
  useFrame(({clock})=>{
    const influence=sheet.current?.morphTargetInfluences;
    if(!influence)return;
    let left=0,right=0,embrace=0;
    for(const p of livePedestrians.values()){
      if(p.seatId===stop+"-1")left=p.lying??0;
      if(p.seatId===stop+"1")right=p.lying??0;
      if(p.seatId?.startsWith(stop))embrace=Math.max(embrace,Math.abs(p.embrace??0));
    }
    influence[0]=smoothstep(left,.41,.978)*(1+.014*Math.sin(1.57*clock.elapsedTime));
    influence[1]=smoothstep(right,.41,.978)*(1+.016*Math.sin(1.39*clock.elapsedTime+.534));
    influence[2]=Math.min(left,right);
    influence[3]=embrace;
  });
  return <mesh ref={sheet} args={[geometry]} castShadow receiveShadow
    position={[0,hotelBed.height,hotelBed.z-.051]}>
    <Surface kind="cotton" room="quilt" side={THREE.DoubleSide} roughness={.95} bevel={0} span={.266}/>
  </mesh>;
}
