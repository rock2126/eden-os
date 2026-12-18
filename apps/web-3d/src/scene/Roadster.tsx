import {wheelFit} from "./steering";
import {useMemo,useRef} from "react";
import {useFrame} from "@react-three/fiber";
import * as THREE from "three";
import {useAtmosphere} from "./Atmosphere";
import {MeshBuilder,type XYZ} from "./geometry";
import {driverSeat,roadster,knobAngle} from "./driving";
import {VehicleShadow} from "./Vehicles";

const rim="#cbd3d1",ink="#10191c",leather="#ab5830",trim="#d39461",seam="#43281d";
const hinge=.568,halfWidth=.868,axle=1.337,radius=.327;
const {smoothstep}=THREE.MathUtils;
const shellWidth=(z:number)=>halfWidth+.029*Math.sin(z*2.45)**2-.172*smoothstep(Math.abs(z),1.62,2.17);
const shoulder=(z:number)=>.822+.051*Math.sin(z*1.22)**2-.196*smoothstep(Math.abs(z),1.32,2.31);
const arch=(z:number)=>Math.abs(Math.abs(z)-axle);

type PointFn=(u:number,v:number)=>XYZ;
function panels(patches:{shape:PointFn;nu:number;nv:number}[]){
  const positions:number[]=[],indices:number[]=[];
  for(const {shape,nu,nv} of patches){
    const base=positions.length/3;
    for(let i=0;i<=nu;i++)for(let j=0;j<=nv;j++){
      positions.push(...shape(i/nu,j/nv));
      const t=base+i*(nv+1)+j;
      if(i&&j)indices.push(t-nv-2,t-1,t,t-nv-2,t,t-nv-1);
    }
  }
  const model=new THREE.BufferGeometry();
  model.setAttribute("position",new THREE.Float32BufferAttribute(positions,3));
  model.setIndex(indices);
  model.computeVertexNormals();
  return model;
}

// The side panel is split at the actual hinges. The driver can pass through
// its opening. Headrests, the windscreen and wheel have their own clearances.
function bodywork(door=false){
  const shapes:Parameters<typeof panels>[0]=[];
  for(const s of [-1,1]){
    if(door&&s===1)continue;
    const ranges=door?[[-.765,hinge]]:s<0?[[-2.107,-.775],[hinge+.006,2.118]]:[[-2.107,2.118]];
    for(const [z0,z1] of ranges)shapes.push({nu:Math.ceil(42*(z1-z0)),nv:15,shape:(u,v)=>{
      const z=z0+(z1-z0)*u;
      const opening=arch(z),top=shoulder(z);
      const bottom=.194+.13*(1-smoothstep(opening,.37,.409))+Math.sqrt(Math.max(0,.387**2-opening**2));
      const x=s*(shellWidth(z)-.075*(1-v)**3-.106*v**8+.014*Math.sin(v*5));
      return [x+(door?halfWidth:0),bottom+(top-bottom)*v,z-(door?hinge:0)];
    }});
    if(door)continue;
    shapes.push({nu:30,nv:28,shape:(u,v)=>{
      const z=s*((s<0?.786:.625)+(s<0?1.34:1.52)*u);
      const x=(v*2-1)*(shellWidth(z)-.119);
      return [x,shoulder(z)+(.023+.028*Math.sin(Math.PI*u))*Math.sin(v*Math.PI)+
        .014*Math.cos(18*x)*Math.sin(u*Math.PI),z];
    }});
    shapes.push({nu:20,nv:30,shape:(u,v)=>{
      const z=s*(2.11+.057*Math.sin(u*Math.PI)-.068*(v*2-1)**4);
      return [(v*2-1)*(.684+.064*Math.sin(u*Math.PI)-.046*u**8),.20+u*(shoulder(z)-.185),z];
    }});
  }
  return panels(shapes);
}

function details(){
  const cabin=new MeshBuilder(),metal=new MeshBuilder(),lining=new MeshBuilder(),glass=new MeshBuilder();
  cabin.box([0,driverSeat.footwell.height-.057,0],[1.5,.114,1.94],ink);
  cabin.box([0,.485,-1.354],[1.32,.578,1.26],ink);
  cabin.box([0,.435,1.414],[1.31,.492,1.252],ink);
  cabin.box([0,.715,.585],[1.58,.178,.246],"#222a29",[-.147,0,0]);
  cabin.box([0,.638,.493],[1.511,.059,.115],"#865137",[.16,0,0]);
  cabin.box([0,.352,-.025],[.192,.24,1.08],seam);
  cabin.box([0,.48,-.22],[.168,.064,.51],leather);
  cabin.box([0,.477,.185],[.135,.021,.203],ink);
  metal.beam([0,.477,.22],[0,.594,.165],.015,rim);
  cabin.ellipsoid([0,.594,.165],[.034,.038,.031],ink);
  metal.beam([driverSeat.x,wheelFit.height,driverSeat.z+wheelFit.depth],[driverSeat.x,.748,.562],.042,ink);
  cabin.box([0,.711,.447],[.252,.11,.024],ink);
  cabin.box([0,.711,.432],[.234,.096,.012],"#566a6e");
  cabin.box([0,1.227,.241],[.241,.069,.043],ink);
  metal.beam([0,1.288,.296],[0,1.22,.245],.012,rim);
  glass.quad([-.753,.814,.725],[.753,.814,.725],[.659,1.319,.287],[-.659,1.319,.287],"#91c0bc");
  metal.beam([-.659,1.319,.287],[.659,1.319,.287],.019,rim);
  const pillar=[-.723,.815,.729] as XYZ;
  for(const s of [-1,1]){
    const seat=s*.392;
    metal.beam([pillar[0]*s,pillar[1],pillar[2]],[s*.659,1.319,.287],.024,rim);
    metal.beam([s*.828,.784,.489],[s*.966,.861,.406],.018,rim);
    cabin.ellipsoid([s*.977,.874,.404],[.113,.057,.068],ink);
    metal.ellipsoid([s*.977,.875,.371],[.092,.043,.043],rim);
    cabin.box([seat,.299,-.076],[.515,.104,.527],seam);
    cabin.ellipsoid([seat,.335,-.076],[.298,.072,.299],leather);
    cabin.box([seat,.686,-.438],[.47,.667,.123],leather,[-.146,0,0]);
    for(let k=-3;k<=3;k++){
      cabin.box([seat+k*.045,.681,-.376],[.042,.592,.018],k%2?"#bb693a":"#b76337",[-.146,0,0]);
    }
    for(const edge of [-1,1]){
      cabin.ellipsoid([seat+.211*edge,.667,-.391],[.079,.354,.097],leather,[-.146,0,0]);
      cabin.ellipsoid([seat+.22*edge,.343,-.067],[.065,.087,.299],leather);
      metal.beam([seat+edge*.082,.932,-.481],[seat+edge*.082,1.12,-.504],.012,rim);
    }
    cabin.ellipsoid([seat,1.087,-.511],[.174,.126,.092],leather);
    for(const z of [-axle,axle]){
      // Inside the wheel wells, retain a recess instead of wrapping the tyre.
      for(let i=0;i<18;i++){
        const a=i/18*Math.PI,b=(i+1)/18*Math.PI;
        const pt=(t:number,x:number):XYZ=>[x*s,radius+.379*Math.sin(t),z+.379*Math.cos(t)];
        cabin.quad(pt(a,.647),pt(a,.882),pt(b,.882),pt(b,.647),ink);
      }
    }
    cabin.box([.805*s,.213,-.04],[.064,.066,1.94],ink);
    metal.box([.831*s,.237,-.04],[.027,.013,1.92],rim);
    if(s>0){
      cabin.box([.784,.544,-.118],[.106,.521,1.314],ink);
      cabin.box([.723,.611,-.108],[.04,.247,1.26],leather);
      metal.box([.893,.736,-.517],[.024,.025,.188],rim);
    }
    cabin.ellipsoid([s*.538,.594,2.115],[.188,.083,.055],ink,[0,s*.24,.104*s]);
    cabin.ellipsoid([s*.483,.56,-2.128],[.237,.059,.039],"#551c21");
    metal.beam([.223*s,.238,-2.053],[s*.223,.238,-2.202],.054,rim);
    cabin.beam([.223*s,.238,-2.195],[s*.223,.238,-2.209],.042,ink);
  }
  cabin.ellipsoid([0,.421,2.167],[.448,.131,.041],ink);
  for(let i=-3;i<=3;i++)metal.beam([-.384+i*i*.012,.42+i*.031,2.195],[.384-i*i*.012,.42+i*.031,2.195],.006,rim);
  metal.ellipsoid([0,.635,2.145],[.053,.029,.015],rim);
  cabin.box([0,.404,-2.17],[.463,.11,.012],"#252d34");
  metal.box([0,.407,-2.177],[.432,.085,.014],"#d8d7cb");
  for(let k=-4;k<=4;k++)cabin.box([k*.041,.406,-2.187],[k%2?.022:.019,.057,.004],ink);
  lining.box([.069,.531,-.657],[.076,.532,1.29],ink);
  lining.box([.119,.61,-.648],[.044,.244,1.234],leather);
  lining.box([.149,.562,-.665],[.055,.055,.53],trim);
  lining.box([-.024,.736,-1.069],[.032,.024,.173],rim);
  return {cabin:cabin.build(),lining:lining.build(),metal:metal.build(),glass:glass.build(),body:bodywork(),door:bodywork(true)};
}


function wheel(){
  const steel=new MeshBuilder();
  steel.beam([-.089,0,0],[.089,0,0],.207,"#465053");
  for(const s of [-1,1]){
    for(let i=0;i<12;i++){
      const a=i*Math.PI/6,t=a+.133;
      steel.beam([.106*s,.062*Math.cos(a),.062*Math.sin(a)],[.096*s,.217*Math.cos(t),.217*Math.sin(t)],.014,rim,true);
    }
    steel.beam([.091*s,0,0],[.117*s,0,0],.057,rim);
    steel.beam([.116*s,0,0],[.12*s,0,0],.037,ink);
  }
  return steel.build();
}

// Rounded tread with a raised shoulder and recessed sidewall.
function tyre(){
  const yz=[[.202,-.089],[.238,-.106],[.269,-.113],[.301,-.105],[.321,-.097],
    [.327,-.08],[.327,-.046],[.316,-.042],[.327,-.038],[.327,.038],[.316,.042],
    [.327,.046],[.327,.08],[.321,.097],[.301,.105],[.269,.113],[.238,.106],[.202,.089]];
  const g=new THREE.LatheGeometry(yz.map(([a,b])=>new THREE.Vector2(a,b)),48);
  g.rotateZ(Math.PI/2);
  return g;
}

export function Roadster(){
  const data=useMemo(()=>({...details(),rim:wheel(),tyre:tyre()}),[]);
  const door=useRef<THREE.Group>(null),hull=useRef<THREE.Group>(null),wheelNodes=useRef<THREE.Group>(null);
  const wheelRef=useRef<THREE.Group>(null);
  const brakes=useMemo(()=>new THREE.MeshStandardMaterial({color:"#a00905",emissive:"#ff1503"}),[]);
  const turn=useRef<THREE.Group>(null);
  const {lights}=useAtmosphere();
  useFrame(({clock})=>{
    const {steer,acceleration,distance,speed}=roadster.car.motion;
    if(!door.current||!wheelNodes.current||!hull.current||!wheelRef.current)return;
    door.current.rotation.y=roadster.door*1.072;
    wheelRef.current.rotation.z=knobAngle();
    for(const wheel of wheelNodes.current.children)
      wheel.rotation.set(distance/radius,wheel.position.z>0?steer:0,0,"YXZ");
    hull.current.rotation.set(roadster.attitude.pitch,0,roadster.attitude.roll,"YXZ");
    brakes.emissiveIntensity=lights*.75+
      (roadster.driver&&(speed<.1||acceleration<-1.42)?2.67:.12);
    if(turn.current){
      const directed=roadster.stage==="leaving"||roadster.stage==="tour"&&Math.abs(steer)>.23;
      turn.current.visible=directed&&clock.elapsedTime%1<.52;
      turn.current.scale.x=roadster.stage==="leaving"||steer>0?1:-1;
    }
  });
  const paint=<meshPhysicalMaterial roughness={.209} clearcoat={1} clearcoatRoughness={.086}
    metalness={.58} color="#196567" side={THREE.DoubleSide}/>;
  return <group name="Baie • open two-seater">
    <VehicleShadow/>
    <group ref={hull}>
      <mesh castShadow receiveShadow geometry={data.body}>{paint}</mesh>
      <group ref={door} position={[-halfWidth,0,hinge]}>
        <mesh castShadow receiveShadow geometry={data.door}>{paint}</mesh>
        <mesh geometry={data.lining}><meshStandardMaterial vertexColors roughness={.53}/></mesh>
      </group>
      <mesh geometry={data.cabin} castShadow receiveShadow><meshStandardMaterial vertexColors roughness={.62} side={THREE.DoubleSide}/></mesh>
      <mesh geometry={data.metal} receiveShadow><meshStandardMaterial vertexColors metalness={.82} roughness={.19}/></mesh>
      <mesh geometry={data.glass}>
        <meshPhysicalMaterial color="#adcbc9" transparent opacity={.19} clearcoat={1} envMapIntensity={1.3}
          side={THREE.DoubleSide} roughness={.058} depthWrite={false}/>
      </mesh>
      <group position={[driverSeat.x,wheelFit.height,driverSeat.z+wheelFit.depth]} rotation={[wheelFit.tilt,0,0]}>
        <group ref={wheelRef}>
          <mesh><torusGeometry args={[wheelFit.radius,wheelFit.tube,10,42]}/><meshStandardMaterial color="#1d2324"/></mesh>
          <mesh scale={[1,.84,.47]}><sphereGeometry args={[.068,18,12]}/><meshStandardMaterial color="#343739"/></mesh>
          {[0,Math.PI,-Math.PI/2].map(t=><group rotation={[0,0,t]} key={t}>
            <mesh position={[.114,0,0]}><boxGeometry args={[.126,.027,.016]}/><meshStandardMaterial color={rim} metalness={.7} roughness={.27}/></mesh>
          </group>)}
        </group>
      </group>
      {[-1,1].map(s=><group key={s}>
        <mesh position={[s*.517,.595,2.146]} scale={[.151,.04,.025]} rotation={[0,s*.26,s*.105]}>
          <sphereGeometry args={[1,20,9]}/>
          <meshStandardMaterial color="#e9f4ff" emissive="#ffefdc" emissiveIntensity={lights*2.5+.3}/>
        </mesh>
        <mesh position={[s*.443,.558,-2.16]} scale={[.193,.027,.016]} material={brakes}>
          <sphereGeometry args={[1,20,9]}/>
        </mesh>
      </group>)}
      <group ref={turn}>
        {[-1,1].map(s=><mesh position={[.671,.545,2.114*s]} key={s}>
          <sphereGeometry args={[.031,12,8]}/><meshBasicMaterial color="#ffac19" toneMapped={false}/>
        </mesh>)}
      </group>
    </group>
    <group ref={wheelNodes}>
      {[-1,1].flatMap(s=>[-axle,axle].map(z=>
        <group key={s+"-"+z} position={[s*.758,radius,z]}>
          <mesh geometry={data.tyre} castShadow><meshStandardMaterial color="#181d1d" roughness={.78} side={THREE.DoubleSide}/></mesh>
          <mesh geometry={data.rim}><meshStandardMaterial vertexColors roughness={.234} metalness={.7}/></mesh>
        </group>))}
    </group>
  </group>;
}

