import {StreetDetail} from "./StreetDetail";
import { useMemo, useRef } from "react";
import { Html } from "@react-three/drei";
import { CuboidCollider, RigidBody, type RapierRigidBody } from "@react-three/rapier";
import * as THREE from "three";
import { BIOME_META, type MapSectorRecord } from "@eden/shared";
import { useEdenStore } from "../store";
import { Trees, type Tree } from "./Vegetation";
import { FrontierTower } from "./Skyline";
import { useCityTextures } from "./cityTextures";
import { ContainerYard, GardenPool, HarborLight, Quarry, type Feature } from "./FrontierSites";
import { Observatory } from "./Landmarks";
import { ground, MeshBuilder, type XYZ } from "./geometry";
import { distanceToHighway,frontierHeight,getSectorBridgeGeometry } from "./worldPhysics";

function seededRandom(seed: number, step: number): number {
  const x = Math.sin(seed * 0.017 + step * 12.9898) * 43758.5453;
  return x - Math.floor(x);
}

function FrontierPhysicsOrb({ pos, color }: { pos: [number, number, number]; color: string }) {
  const rbRef = useRef<RapierRigidBody>(null);
  return (
    <RigidBody ref={rbRef} position={pos} colliders="ball" mass={0.5} restitution={0.82} friction={0.45}>
      <mesh
        castShadow
        onClick={(e) => {
          if (useEdenStore.getState().gamePhase === "playing") {
            e.stopPropagation();
            rbRef.current?.applyImpulse({ x: (Math.random() - 0.5) * 5, y: 5.4, z: (Math.random() - 0.5) * 5 }, true);
          }
        }}
      >
        <sphereGeometry args={[0.45, 16, 16]} />
        <meshPhysicalMaterial color={color} roughness={.37} metalness={.22} clearcoat={.54} />
      </mesh>
    </RigidBody>
  );
}

function ProceduralSectorIsland({
  sector,
  showLabels,
}: {
  sector: MapSectorRecord;
  showLabels: boolean;
}) {
  const tex = useCityTextures();
  const flyToPoint = useEdenStore((s) => s.flyToPoint);
  const meta = BIOME_META[sector.biome] ?? BIOME_META.eco_valley;
  const sectors = useEdenStore(s=>s.snapshot?.mapSectors);
  const bridge = sectors && getSectorBridgeGeometry(sector,sectors);

  // Deterministic procedural placements inside the 34m x 34m sector
  const features = useMemo(() => {
    const list: Feature[] = [];
    const count = Math.max(3, Math.min(7, sector.buildingsCount));
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2 + seededRandom(sector.seed, i + 1) * 0.6;
      const dist = 6.5 + seededRandom(sector.seed, i + 11) * 6.5;
      if(distanceToHighway(sector.centerX+Math.cos(angle)*dist,sector.centerZ+Math.sin(angle)*dist)<3.2)continue;
      list.push({
        x: Math.cos(angle) * dist,
        z: Math.sin(angle) * dist,
        h: 4.5 + seededRandom(sector.seed, i + 23) * 14,
        w: 2.6 + seededRandom(sector.seed, i + 37) * 2.4,
        rot: seededRandom(sector.seed, i + 51) * Math.PI,
      });
    }
    return list;
  }, [sector.centerX,sector.centerZ,sector.seed, sector.buildingsCount]);

  const grove = useMemo<Tree[]>(()=>features.map(f => [f.x,0,f.z,.7+f.w*.097]),[features]);
  const wooded = ["coastal_archipelago","eco_valley","highland_park"].includes(sector.biome);
  const groundMap =
    sector.biome === "eco_valley" || sector.biome === "highland_park"
      ? tex.grass
      : sector.biome === "coastal_archipelago"
        ? tex.sand
        : tex.sidewalk;
  const groundNormal =
    sector.biome === "eco_valley" || sector.biome === "highland_park"
      ? tex.grassNormal
      : sector.biome === "coastal_archipelago"
        ? tex.sandNormal
        : tex.sidewalkNormal;

  const {centerX,centerZ,elevation,size,biome}=sector;
  const half=size*.5;
  const {deck,edge}=useMemo(()=>{
    const natural=biome==="coastal_archipelago"||biome==="highland_park"||biome==="eco_valley";
    const geo=ground(size,size,biome==="coastal_archipelago"?6.6:natural?23:4.85,34,34);
    const p=geo.attributes.position;
    for(let i=0;i<p.count;i++){
      const x=p.getX(i),z=p.getZ(i);
      p.setY(i,frontierHeight(x+centerX,z+centerZ,sector));
    }
    geo.computeVertexNormals();
    // Retaining faces follow the actual rim, including the lowered corners
    // and approaches cut by highway decks.
    const bank=new MeshBuilder();
    for (const sign of [-1,1])for(const axis of [0,1]){
      const point=(n:number,bottom=false):XYZ=>{
        const a=(n/34-.5)*size;
        const x=axis?half*sign:a,z=axis?a:half*sign;
        return [x,bottom?-1.4:frontierHeight(x+centerX,z+centerZ,sector),z];
      };
      for(let i=0;i<34;i++)bank.quad(point(i,true),point(i+1,true),point(i+1),point(i),"#bebebb",.41,.6);
    }
    return {deck:geo,edge:bank.build()};
  },[centerX,centerZ,elevation,size,biome]);
  const central=distanceToHighway(centerX,centerZ)>4.1;
  const span=useMemo(()=>bridge?ground(5.4,bridge.length,4):null,[bridge?.length]);

  return (
    <group>
      {/* Physical Connecting Highway Bridge back to Eden City Core */}
      {bridge && <group position={[bridge.midX, bridge.midY-.16, bridge.midZ]} rotation={[bridge.pitch, bridge.angleY, 0, "YXZ"]}>
        <RigidBody type="fixed" colliders="cuboid">
          <mesh receiveShadow castShadow>
            <boxGeometry args={[5.4, 0.3, bridge.length]} />
            <meshStandardMaterial color="#777873" />
          </mesh>
        </RigidBody>
        {span && <mesh geometry={span} position={[0,.16,0]} receiveShadow>
            <meshStandardMaterial
              map={tex.asphalt}
              normalMap={tex.asphaltNormal}
              roughness={0.5}
              metalness={0.25}
            />
          </mesh>}
        {[-1, 1].map(side => (
          <mesh key={side} position={[side*2.65, 0.28, 0]}>
            <boxGeometry args={[0.14, 0.24, bridge.length]} />
            <meshStandardMaterial color="#8d9498" metalness={.35} />
          </mesh>
        ))}
      </group>}

      {/* Main Procedural Sector Terrain Island + Fixed Rapier Collider */}
      <group
        position={[sector.centerX, 0, sector.centerZ]}
        onClick={(e) => {
          const st = useEdenStore.getState();
          if (st.gamePhase === "playing" && st.cameraMode !== "first_person") {
            e.stopPropagation();
            flyToPoint(sector.centerX, sector.centerZ, sector.name, 16);
          }
        }}
      >
        <RigidBody type="fixed" colliders={false}>
          <CuboidCollider args={[half, Math.max(0.25, sector.elevation / 2 + 0.35), half]} position={[0, sector.elevation / 2 - 0.35, 0]} />
        </RigidBody>

        <mesh geometry={edge} receiveShadow>
          <meshStandardMaterial map={wooded?tex.rock:tex.concreteWall} color="#a2a4a0" side={THREE.DoubleSide} roughness={.93}/>
        </mesh>
        <mesh geometry={deck} receiveShadow>
          <meshStandardMaterial
            map={biome==="crystal_mesa"?tex.rock:groundMap}
            normalMap={biome==="crystal_mesa"?undefined:groundNormal}
            normalScale={new THREE.Vector2(.74,.74)}
            roughness={.88}
          />
        </mesh>

        {/* Glowing Frontier Perimeter Ring */}
        {showLabels && <mesh position={[0, sector.elevation + 0.04, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[half - 1.2, half - 0.85, 48]} />
          <meshStandardMaterial color={meta.accent} emissive={meta.accent} emissiveIntensity={1.6} toneMapped={false} />
        </mesh>}

        {/* Central Biome Signature Landmark */}
        <group position={[0, sector.elevation, 0]}>
          {biome==="industrial_port" && <ContainerYard sector={sector}/>}
          {biome==="crystal_mesa" && <Quarry features={features} seed={sector.seed}/>}
          {central && biome==="highland_park" && <group scale={.274}><Observatory/></group>}
          {central && biome==="coastal_archipelago" && <HarborLight/>}
          {central && biome==="eco_valley" && <GardenPool/>}
          {central && biome==="cyber_district" && <FrontierTower width={3.4} height={6.4} seed={sector.seed}/>}
          {wooded && <StreetDetail x={centerX} z={centerZ} mirror={92}><Trees type={biome==="coastal_archipelago"?"palm":"oak"} trees={grove}/></StreetDetail>}
          {biome==="cyber_district" && features.map((f,idx)=>(
            <group key={idx} position={[f.x,0,f.z]} rotation={[0,f.rot,0]}>
              <FrontierTower width={f.w} height={f.h} seed={sector.seed+idx}/>
            </group>
          ))}
        </group>

        {/* 2 Live Pushable/Clickable WASM Physics Orbs on Every New Sector */}
        <FrontierPhysicsOrb pos={[-3.2, sector.elevation + 1.2, 3.5]} color={meta.accent} />
        <FrontierPhysicsOrb pos={[3.5, sector.elevation + 1.4, -2.8]} color="#facc15" />

        {/* Frontier Territory Floating Signpost (always visible on hover/toggle) */}
        {showLabels && (
          <Html position={[0, sector.elevation + 7.2, 0]} center zIndexRange={[8, 0]} style={{ pointerEvents: "none" }}>
            <div className="agent-tag" style={{ borderColor: meta.accent, fontSize: 10 }}>
              {meta.emoji} {sector.name} · 先驱 {sector.pioneerName ?? "AI"}
            </div>
          </Html>
        )}
      </group>
    </group>
  );
}

const EMPTY_SECTORS: MapSectorRecord[] = [];

export function ProceduralFrontier3D() {
  const mapSectors = useEdenStore((s) => s.snapshot?.mapSectors) ?? EMPTY_SECTORS;
  const showLabels = useEdenStore((s) => s.showLabels);

  if (mapSectors.length === 0) return null;

  return (
    <group>
      {mapSectors.map((sector) => (
        <ProceduralSectorIsland key={sector.id} sector={sector} showLabels={showLabels} />
      ))}
    </group>
  );
}
