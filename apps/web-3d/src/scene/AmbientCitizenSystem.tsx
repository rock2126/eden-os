import { useMemo, useRef, useEffect } from "react";
import { useFrame } from "@react-three/fiber";
import { Html } from "@react-three/drei";
import * as THREE from "three";
import { residentModels, residentSeed,wardrobe } from "../residents";
import { Resident } from "./Resident";
import {temperament} from "./trafficRules";
import { getGroundHeight } from "./worldPhysics";
import { distance,livePedestrians,makePose,takeStep,type FootPoint,type Walkways } from "./pedestrians";
import { useEdenStore } from "../store";

interface AmbientCitizen {
  id: string;
  errand: "walk" | "jog" | "shopping";
  route: Array<[number, number]>;
  speed: number;
  phase: number;
  outfit: string;
}

export const AMBIENT_CITIZEN_COUNT = 30;

const ACTIVITY = {
  walk: "步行",
  jog: "跑步",
  shopping: "购物归来",
};

const ROUTES: Array<Array<[number, number]>> = [
  [[-31,-15],[-9,-15],[-6,-14],[-5,-5],[-8,-2],[-22,-2],[-23,-14]],
  [[-26,9],[-7,9],[-5,11],[-5,18],[-23,18],[-26,15]],
  [[-22,17.8],[-5,17.8],[-5,24],[-25,24],[-25,19]],
  [[-5.4,-33],[-5.4,-8],[-6.4,-2.5],[-5.8,6],[-5.4,24]],
  [[6,-29],[5.5,-6],[6.6,2],[5.8,16],[6.1,23]],
  [[23.9,-19],[24.6,-4],[23.8,10],[23.7,19]],
  [[25.6,20],[32,20],[39,18.66],[45,18],[45,23],[26,23]],
  [[-32,32.6],[-22,32.6],[-10,32.5],[2,32.5],[16,32.5],[34,32.5]],
];

const OUTFITS = ["#2563eb", "#db2777", "#059669", "#ea580c", "#7c3aed", "#334155", "#b45309"];
function seeded(value: string, index: number): number {
  return (residentSeed(`${value}:${index}`) % 1000) / 1000;
}

function createCitizens(): AmbientCitizen[] {
  return Array.from({ length: AMBIENT_CITIZEN_COUNT }, (_, index) => {
    const errand = index % 7===2?"jog":index%4===1?"shopping":"walk";
    const points = ROUTES[index % ROUTES.length];
    // Walk back over the same footpath instead of cutting across a block.
    const route=[...points,...points.slice(1,-1).reverse()];
    const salt = `citizen-${index}`;
    return {
      id: salt,
      errand,
      route,
      speed: errand==="jog"?2.5: .91+seeded(salt,1)*.67,
      phase: seeded(salt, 2) * 8,
      outfit: OUTFITS[Math.floor(seeded(salt, 5) * OUTFITS.length)],
    };
  });
}

function AmbientCitizenAvatar({citizen,index,layout}:{citizen:AmbientCitizen;index:number;layout:Walkways}){
  const groupRef=useRef<THREE.Group>(null);

  const look=useMemo(()=>wardrobe(residentSeed(citizen.id),residentModels[(index*5+7)%residentModels.length],citizen.outfit,"#b3ad9e"),[citizen,index]);
  const isFeatured=index%6===0;
  const showLabels=useEdenStore(s=>s.showLabels);
  const speed=useRef(citizen.speed);
  const journey=useMemo(()=>{
    const stops=citizen.route.map(([x,z])=>layout.nearest({x,z},true));
    const points:FootPoint[]= [stops[0]];
    for(const stop of [...stops.slice(1),stops[0]])points.push(...layout.route(points[points.length-1],stop));
    const lengths=points.slice(1).map((p,i)=>distance(p,points[i]));
    let progress=lengths.reduce((sum,n)=>sum+n,0)*(citizen.phase%1);
    let i=0;
    while(progress>lengths[i]&&i<lengths.length-1)progress-=lengths[i++];
    const a=points[i],b=points[i+1]??a,t=progress/Math.max(lengths[i]||0,.001);
    const body=makePose({x:a.x+(b.x-a.x)*t,z:a.z+(b.z-a.z)*t},Math.atan2(b.x-a.x,b.z-a.z),temperament(citizen.id));
    body.habits.urgency=citizen.errand==="jog"?.42:.12+(look.seed%47)/100;
    body.groundAt=(x,z)=>{
      const world=useEdenStore.getState().snapshot;
      return getGroundHeight(x,z,world?.farmPlots,world?.mapSectors);
    };
    const walker={current:body};
    return {body,walker,loop:points.slice(1),path:points.slice(i+1)};
  },[citizen,layout]);
  useEffect(()=>{
    livePedestrians.set(citizen.id,journey.body);
    return ()=>{livePedestrians.delete(citizen.id);};
  },[citizen,journey]);
  useFrame(({clock},delta)=>{
    const obj=groupRef.current;
    if(!obj)return;
    const {body,path,loop}=journey;
    if(!path.length)path.push(...loop);
    takeStep(body,path,citizen.speed,Math.min(.066,delta),layout,clock.elapsedTime);
    const state=useEdenStore.getState().snapshot;
    const y=getGroundHeight(body.x,body.z,state?.farmPlots,state?.mapSectors);
    body.y=THREE.MathUtils.damp(body.y,y,21,delta);
    body.looking=body.wait?.49*Math.sin(clock.elapsedTime*2.34+index):body.turnRate*.097;
    body.effort=citizen.errand==="jog"?1:0;
    speed.current=body.speed;
    obj.rotation.y=body.yaw;
    obj.position.set(body.x,body.y+.005,body.z);
  },-1);
  return (
    <group ref={groupRef}>
      <Resident walker={journey.walker} appearance={look} speed={speed} activity={citizen.errand==="shopping"?"carry":"idle"}/>
      {isFeatured && showLabels && (
        <Html position={[0, 2.1, 0]} center zIndexRange={[4, 0]} style={{ pointerEvents: "none" }}>
          <div className="ambient-citizen-tag">
            <span>过路行人</span>
            <span>{ACTIVITY[citizen.errand]}</span>
          </div>
        </Html>
      )}
    </group>
  );
}

function SocialSignals() {
  const snapshot = useEdenStore((s) => s.snapshot);
  const agents = snapshot?.agents ?? [];
  const pairs = useMemo(() => {
    const candidates = agents.filter((agent) => agent.status === "dating" || agent.status === "intimate");
    return candidates.slice(0, 3).map((agent, index) => ({ agent, index }));
  }, [agents]);

  return (
    <group>
      {pairs.map(({ agent, index }) => (
        <SocialSignal id={agent.id} key={agent.id} x={agent.position.x} z={agent.position.z} color={index % 2 === 0 ? "#f472b6" : "#c084fc"} />
      ))}
    </group>
  );
}

function SocialSignal({ id,x, z, color }: { id:string;x: number; z: number; color: string }) {
  const ref = useRef<THREE.Mesh>(null);
  useFrame(({ clock }) => {
    if (!ref.current) return;
    const t = clock.getElapsedTime();
    const pos=livePedestrians.get(id);
    ref.current.position.set(pos?.x??x,2.12+(pos?.y??0)+Math.sin(t*2.4+x)*.08,pos?.z??z);
    ref.current.rotation.y = t * 1.4;
    const scale = 1 + Math.sin(t * 3 + z) * 0.12;
    ref.current.scale.setScalar(scale);
  });
  return (
    <mesh ref={ref} position={[x, 2.1, z]}>
      <octahedronGeometry args={[0.16, 0]} />
      <meshStandardMaterial color={color} emissive={color} emissiveIntensity={2.5} toneMapped={false} />
    </mesh>
  );
}

export function AmbientCitizenSystem({layout}:{layout:Walkways}) {
  const citizens = useMemo(createCitizens, []);
  const showLabels=useEdenStore(s=>s.showLabels);
  return (
    <group name="ambient-citizen-life">
      {citizens.map((citizen, index) => (
        <AmbientCitizenAvatar key={citizen.id} citizen={citizen} index={index} layout={layout}/>
      ))}
      {showLabels&&<SocialSignals />}
    </group>
  );
}
