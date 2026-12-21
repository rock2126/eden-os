import { useMemo, useRef, useEffect } from "react";
import { useFrame } from "@react-three/fiber";
import { Html } from "@react-three/drei";
import * as THREE from "three";
import { residentModels, residentSeed,wardrobe } from "../residents";
import { Resident } from "./Resident";
import {createCitizens,ambientJourney,type AmbientCitizen} from "./ambientRoutes";
export {AMBIENT_CITIZEN_COUNT} from "./ambientRoutes";
import { getGroundHeight } from "./worldPhysics";
import { livePedestrians,takeStep,type Walkways } from "./pedestrians";
import { useEdenStore } from "../store";

const ACTIVITY = {
  walk: "步行",
  jog: "跑步",
  shopping: "购物归来",
};

function AmbientCitizenAvatar({citizen,index,layout}:{citizen:AmbientCitizen;index:number;layout:Walkways}){
  const groupRef=useRef<THREE.Group>(null);

  const look=useMemo(()=>wardrobe(residentSeed(citizen.id),residentModels[(index*5+7)%residentModels.length],citizen.outfit,"#b3ad9e"),[citizen,index]);
  const isFeatured=index%6===0;
  const showLabels=useEdenStore(s=>s.showLabels);
  const speed=useRef(citizen.speed);
  const journey=useMemo(()=>{
    const journey=ambientJourney(citizen,layout,look.seed);
    journey.body.groundAt=(x,z)=>{
      const world=useEdenStore.getState().snapshot;
      return getGroundHeight(x,z,world?.farmPlots,world?.mapSectors);
    };
    return journey;
  },[citizen,layout,look.seed]);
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
    body.looking=body.wait?.49*Math.sin(clock.elapsedTime*2.34+index):body.turnRate*.063+(body.cornerLook??0);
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
