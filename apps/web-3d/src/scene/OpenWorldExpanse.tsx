import { useRef,useMemo } from "react";
import { useFrame } from "@react-three/fiber";
import { Html } from "@react-three/drei";
import * as THREE from "three";
import { useEdenStore } from "../store";
import { Landscape, IslandTerrain } from "./Landscape";
import { ISLANDS } from "./terrain";
import { GrandSuspensionBridge, IslandCauseway } from "./Bridges";

import { Observatory,SouthernLighthouse } from "./Landmarks";
import { Gantry } from "./Port";
import { Skyline } from "./Skyline";
import { useCityTextures } from "./cityTextures";
import { MeshBuilder,ground } from "./geometry";
import { getWindForce } from "./worldPhysics";

/** Animated Wind Turbine whose rotor speed responds dynamically to EdenOS live wind force! */
function WindTurbine({ position, height = 26 }: { position: [number, number, number]; height?: number }) {
  const rotorRef = useRef<THREE.Group>(null);
  useFrame(({ clock }, delta) => {
    if (!rotorRef.current) return;
    const weather = useEdenStore.getState().snapshot?.cityState?.activeWeather ?? "clear";
    const wind = getWindForce(clock.getElapsedTime(), weather);
    const speed = 0.75 + wind.speedMs * 0.24;
    rotorRef.current.rotation.z -= Math.min(0.05, delta) * speed;
  });

  return (
    <group position={position}>
      <mesh position={[0, height / 2, 0]}>
        <cylinderGeometry args={[0.35, 0.72, height, 10]} />
        <meshStandardMaterial color="#e2e8f0" roughness={0.4} metalness={0.3} />
      </mesh>
      <mesh position={[0, height, 0.55]}>
        <boxGeometry args={[1.1, 1.0, 2.2]} />
        <meshStandardMaterial color="#f8fafc" roughness={0.35} />
      </mesh>
      <group ref={rotorRef} position={[0, height, 1.75]}>
        {[0, 1, 2].map((idx) => (
          <group key={idx} rotation={[0, 0, (idx * Math.PI * 2) / 3]}>
            <mesh position={[0, 4.8, 0]}>
              <boxGeometry args={[0.45, 9.6, 0.14]} />
              <meshStandardMaterial color="#f8fafc" roughness={0.3} />
            </mesh>
          </group>
        ))}
        <mesh>
          <sphereGeometry args={[0.62, 10, 10]} />
          <meshStandardMaterial color="#f7f7e7" metalness={.26} roughness={.57} />
        </mesh>
      </group>
    </group>
  );
}

function Highway({length,width}:{length:number;width:number}){
  const tex=useCityTextures();
  const {asphalt,details}=useMemo(()=>{
    const mesh=new MeshBuilder();
    for (const side of [-1,1]){
      mesh.box([side*.103,.008,0],[.082,.012,length],"#e9a53b")
        .box([side*(width/2-.27),.008,0],[.097,.012,length],"#ececdb");
      for(let z=3-length/2;z<length/2-2;z+=7){
        mesh.box([side*width*.255,.008,z],[.087,.012,2.97],"#e8e6dd");
        mesh.box([side*(width/2-.51),.018,z],[.104,.026,.24],"#fff6dd");
      }
    }
    return {asphalt:ground(width,length,4.5),details:mesh.build()};
  },[length,width]);
  return <>
    <mesh position={[0,-.126,0]} receiveShadow>
      <boxGeometry args={[width,.24,length]}/>
      <meshStandardMaterial color="#716f68"/>
    </mesh>
    <mesh geometry={asphalt} receiveShadow>
      <meshStandardMaterial map={tex.asphalt} normalMap={tex.asphaltNormal} roughnessMap={tex.asphaltRough} roughness={.81}/>
    </mesh>
    <mesh geometry={details} receiveShadow><meshStandardMaterial vertexColors roughness={.58}/></mesh>
  </>;
}

export function OpenWorldExpanse() {
  const showLabels = useEdenStore((s) => s.showLabels);
  const flyToPoint = useEdenStore((s) => s.flyToPoint);
  const tex = useCityTextures();
  const wharf=useMemo(()=>ground(155,165,5),[]);

  return (
    <group>


      <Landscape />

      {/* Northern Starlight Observatory Dome */}
      <group
        position={[-28, 0.2, -172]}
        onClick={(e) => {
          if (useEdenStore.getState().gamePhase === "playing") {
            e.stopPropagation();
            flyToPoint(-28, -172, "北境星穹天文台", 24);
          }
        }}
      >
        <Observatory />
        {showLabels && (
          <Html position={[0, 22, 0]} center zIndexRange={[8, 0]} style={{ pointerEvents: "none" }}>
            <div className="agent-tag" style={{ borderColor: "#38bdf8" }}>🔭 北境星穹天文台</div>
          </Html>
        )}
      </group>

      {/* 4. Western Outer Deep-Sea Industrial Archipelago (x: -230 -> -390) */}
      <group
        position={[-305, 0, 12]}
        onClick={(e) => {
          if (useEdenStore.getState().gamePhase === "playing") {
            e.stopPropagation();
            flyToPoint(-305, 12, "西岸深水能源群岛", 28);
          }
        }}
      >
        <mesh position={[0, -0.3, 0]} receiveShadow>
          <boxGeometry args={[155, 2.184, 165]} />
          <meshStandardMaterial color="#565a61" roughness={.86} />
        </mesh>
        <mesh geometry={wharf} position={[0,.8,0]} receiveShadow>
          <meshStandardMaterial map={tex.sidewalk} normalMap={tex.sidewalkNormal} color="#beb9b4" roughness={.74} />
        </mesh>
        {/* Port Gantry Cranes */}
        {[-42, -17, 26, 52].map(z=><group key={z} position={[68,.8,z]} rotation={[0,Math.PI,0]} scale={1.45}><Gantry /></group>)}
        {showLabels && (
          <Html position={[0, 26, 0]} center zIndexRange={[8, 0]} style={{ pointerEvents: "none" }}>
            <div className="agent-tag" style={{ borderColor: "#f59e0b" }}>🚢 西岸深水能源群岛</div>
          </Html>
        )}
      </group>

      {/* 5. 4-Way Grand Open-World Expressways & Cable-Stayed Bridge */}
      <group position={[0,.2,-190]}><Highway length={285} width={10.5}/></group>
      <group position={[190,.2,12]} rotation={[0,Math.PI/2,0]}><Highway length={280} width={9.6}/></group>

      <IslandCauseway />

      {/* Grand Western Cable-Stayed Suspension Bridge */}
      <GrandSuspensionBridge />

      {/* 6. Southern Tropical Coral Atolls & Grand Rotating Lighthouse */}
      {ISLANDS.map((isl) => (
        <group
          key={isl.name}
          position={[isl.x, 0, isl.z]}
          onClick={(e) => {
            if (useEdenStore.getState().gamePhase === "playing") {
              e.stopPropagation();
              flyToPoint(isl.x, isl.z, isl.name, 22);
            }
          }}
        >
          <IslandTerrain island={isl} />
          {showLabels && (
            <Html position={[0, 12, 0]} center zIndexRange={[8, 0]} style={{ pointerEvents: "none" }}>
              <div className="agent-tag" style={{ borderColor: "#f472b6" }}>🏝️ {isl.name}</div>
            </Html>
          )}
        </group>
      ))}
      <SouthernLighthouse />

      {/* 7. Dynamic Wind Farm Turbines (Eastern Highlands + Western Offshore) */}
      {[
        [140, 0, -20],
        [178, 0, -32],
        [218, 0, -18],
        [258, 0, -34],
        [-210, -0.5, 86],
        [-242, -0.5, 114],
        [-176, -0.5, 110],
      ].map(([wx, wy, wz], idx) => (
        <WindTurbine key={idx} position={[wx, wy, wz]} height={idx >= 4 ? 30 : 25} />
      ))}

      {/* 10. Animated Strait Cargo Ships, GPU Forests & Satellite Skylines */}


      <Skyline distant />
    </group>
  );
}
