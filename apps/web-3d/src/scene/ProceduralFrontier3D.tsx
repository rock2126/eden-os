import { useMemo, useRef } from "react";
import { Float, Html } from "@react-three/drei";
import { CuboidCollider, RigidBody, type RapierRigidBody } from "@react-three/rapier";
import * as THREE from "three";
import { BIOME_META, type MapSectorRecord } from "@eden/shared";
import { useEdenStore } from "../store";
import { getCityTextures } from "./cityTextures";
import { getSectorBridgeGeometry } from "./worldPhysics";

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
        <meshPhysicalMaterial color={color} emissive={color} emissiveIntensity={0.65} roughness={0.18} clearcoat={0.9} />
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
  const tex = useMemo(() => getCityTextures(), []);
  const flyToPoint = useEdenStore((s) => s.flyToPoint);
  const meta = BIOME_META[sector.biome] ?? BIOME_META.eco_valley;
  const bridge = useMemo(() => getSectorBridgeGeometry(sector), [sector]);

  // Deterministic procedural placements inside the 34m x 34m sector
  const features = useMemo(() => {
    const list: Array<{ x: number; z: number; h: number; w: number; rot: number }> = [];
    const count = Math.max(3, Math.min(7, sector.buildingsCount));
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2 + seededRandom(sector.seed, i + 1) * 0.6;
      const dist = 6.5 + seededRandom(sector.seed, i + 11) * 6.5;
      list.push({
        x: Math.cos(angle) * dist,
        z: Math.sin(angle) * dist,
        h: 4.5 + seededRandom(sector.seed, i + 23) * 14,
        w: 2.6 + seededRandom(sector.seed, i + 37) * 2.4,
        rot: seededRandom(sector.seed, i + 51) * Math.PI,
      });
    }
    return list;
  }, [sector.seed, sector.buildingsCount]);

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

  const half = sector.size / 2;

  return (
    <group>
      {/* Physical Connecting Highway Bridge back to Eden City Core */}
      <group position={[bridge.midX, bridge.elevation * 0.5, bridge.midZ]} rotation={[0, bridge.angleY, 0]}>
        <RigidBody type="fixed" colliders="cuboid">
          <mesh receiveShadow castShadow>
            <boxGeometry args={[5.4, 0.32, bridge.length]} />
            <meshStandardMaterial
              map={tex.asphalt}
              normalMap={tex.asphaltNormal}
              roughness={0.5}
              metalness={0.25}
            />
          </mesh>
        </RigidBody>
        {/* Glowing Side Rails */}
        <mesh position={[-2.65, 0.28, 0]}>
          <boxGeometry args={[0.14, 0.24, bridge.length]} />
          <meshStandardMaterial color={meta.accent} emissive={meta.accent} emissiveIntensity={1.9} toneMapped={false} />
        </mesh>
        <mesh position={[2.65, 0.28, 0]}>
          <boxGeometry args={[0.14, 0.24, bridge.length]} />
          <meshStandardMaterial color={meta.accent} emissive={meta.accent} emissiveIntensity={1.9} toneMapped={false} />
        </mesh>
      </group>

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

        {/* Terraced Biome Ground Slab */}
        <mesh position={[0, sector.elevation / 2 - 0.35, 0]} receiveShadow castShadow>
          <boxGeometry args={[sector.size, sector.elevation + 0.7, sector.size]} />
          <meshStandardMaterial
            map={groundMap}
            normalMap={groundNormal}
            normalScale={new THREE.Vector2(0.85, 0.85)}
            color={sector.biome === "crystal_mesa" ? "#3b2c66" : "#ffffff"}
            roughness={sector.biome === "crystal_mesa" ? 0.55 : 0.86}
            metalness={sector.biome === "crystal_mesa" ? 0.28 : 0.08}
          />
        </mesh>

        {/* Glowing Frontier Perimeter Ring */}
        <mesh position={[0, sector.elevation + 0.04, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[half - 1.2, half - 0.85, 48]} />
          <meshStandardMaterial color={meta.accent} emissive={meta.accent} emissiveIntensity={1.6} toneMapped={false} />
        </mesh>

        {/* Central Biome Signature Landmark */}
        <group position={[0, sector.elevation, 0]}>
          {sector.biome === "crystal_mesa" && (
            <Float speed={1.5} floatIntensity={0.6}>
              <mesh position={[0, 4.6, 0]} castShadow>
                <octahedronGeometry args={[2.1, 0]} />
                <meshStandardMaterial color="#e879f9" emissive="#c026d3" emissiveIntensity={2.4} metalness={0.85} roughness={0.12} toneMapped={false} />
              </mesh>
            </Float>
          )}
          {sector.biome === "highland_park" && (
            <mesh position={[0, 2.2, 0]} castShadow>
              <sphereGeometry args={[3.4, 20, 14, 0, Math.PI * 2, 0, Math.PI / 2]} />
              <meshPhysicalMaterial color="#a7f3d0" transparent opacity={0.48} roughness={0.08} metalness={0.12} clearcoat={1} />
            </mesh>
          )}
          {sector.biome === "coastal_archipelago" && (
            <group>
              <mesh position={[0, 4.5, 0]} castShadow>
                <cylinderGeometry args={[0.85, 1.35, 9, 12]} />
                <meshStandardMaterial color="#f8fafc" roughness={0.5} />
              </mesh>
              <mesh position={[0, 9.4, 0]}>
                <sphereGeometry args={[0.95, 12, 12]} />
                <meshStandardMaterial color="#fef08a" emissive="#facc15" emissiveIntensity={3.2} toneMapped={false} />
              </mesh>
            </group>
          )}
          {sector.biome === "eco_valley" && (
            <mesh position={[0, 0.06, 0]} rotation={[-Math.PI / 2, 0, 0]}>
              <circleGeometry args={[4.2, 24]} />
              <meshPhysicalMaterial color="#0284c7" roughness={0.12} metalness={0.6} clearcoat={1} />
            </mesh>
          )}
          {sector.biome === "cyber_district" && (
            <mesh position={[0, 3.2, 0]} castShadow>
              <boxGeometry args={[3.4, 6.4, 3.4]} />
              <meshStandardMaterial map={tex.windowsCyan} normalMap={tex.windowNormal} emissiveMap={tex.windowsCyan} emissive="#ffffff" emissiveIntensity={0.85} metalness={0.75} />
            </mesh>
          )}
          {sector.biome === "industrial_port" && (
            <group>
              {[-2.2, 2.2].map((sx) => (
                <mesh key={sx} position={[sx, 1.1, 0]} rotation={[-0.35, 0, 0]} castShadow>
                  <boxGeometry args={[3.2, 0.14, 4.2]} />
                  <meshStandardMaterial color="#1d4ed8" metalness={0.85} roughness={0.18} />
                </mesh>
              ))}
            </group>
          )}

          {/* Procedurally Generated Surrounding Architecture / Trees / Crystals */}
          {features.map((f, idx) => (
            <group key={idx} position={[f.x, 0, f.z]} rotation={[0, f.rot, 0]}>
              {sector.biome === "cyber_district" ? (
                <group>
                  <mesh position={[0, f.h / 2, 0]} castShadow receiveShadow>
                    <boxGeometry args={[f.w, f.h, f.w]} />
                    <meshStandardMaterial
                      map={idx % 2 === 0 ? tex.windowsCyan : tex.windowsPink}
                      normalMap={tex.windowNormal}
                      emissiveMap={idx % 2 === 0 ? tex.windowsCyan : tex.windowsPink}
                      emissive="#ffffff"
                      emissiveIntensity={0.75}
                      metalness={0.72}
                    />
                  </mesh>
                  <mesh position={[0, f.h + 0.14, 0]}>
                    <boxGeometry args={[f.w + 0.18, 0.22, f.w + 0.18]} />
                    <meshStandardMaterial color={meta.accent} emissive={meta.accent} emissiveIntensity={2.0} toneMapped={false} />
                  </mesh>
                </group>
              ) : sector.biome === "crystal_mesa" ? (
                <mesh position={[0, f.h * 0.25, 0]} castShadow>
                  <coneGeometry args={[f.w * 0.48, f.h * 0.55, 6]} />
                  <meshStandardMaterial color="#a855f7" emissive="#e879f9" emissiveIntensity={1.5} roughness={0.2} metalness={0.6} toneMapped={false} />
                </mesh>
              ) : sector.biome === "industrial_port" ? (
                <mesh position={[0, 1.0, 0]} castShadow>
                  <boxGeometry args={[f.w, 2.0, f.w * 1.6]} />
                  <meshStandardMaterial color={idx % 2 === 0 ? "#ea580c" : "#0284c7"} roughness={0.55} metalness={0.35} />
                </mesh>
              ) : (
                // Eco Valley / Highland Park / Archipelago lush trees + cabins
                <group>
                  <mesh position={[0, 1.4, 0]} castShadow>
                    <cylinderGeometry args={[0.18, 0.28, 2.8, 7]} />
                    <meshStandardMaterial color="#78350f" roughness={0.9} />
                  </mesh>
                  <mesh position={[0, 3.2, 0]} castShadow>
                    <dodecahedronGeometry args={[1.45, 1]} />
                    <meshStandardMaterial color={sector.biome === "coastal_archipelago" ? "#16a34a" : "#15803d"} roughness={0.82} />
                  </mesh>
                </group>
              )}
            </group>
          ))}
        </group>

        {/* 2 Live Pushable/Clickable WASM Physics Orbs on Every New Sector */}
        <FrontierPhysicsOrb pos={[-3.2, sector.elevation + 1.2, 3.5]} color={meta.accent} />
        <FrontierPhysicsOrb pos={[3.5, sector.elevation + 1.4, -2.8]} color="#facc15" />

        {/* Frontier Territory Floating Signpost (always visible on hover/toggle) */}
        {showLabels && (
          <Html position={[0, sector.elevation + 7.2, 0]} center distanceFactor={36} zIndexRange={[8, 0]} style={{ pointerEvents: "none" }}>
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
