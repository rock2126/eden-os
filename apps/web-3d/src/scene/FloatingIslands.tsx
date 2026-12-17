import { useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { Html, Float } from "@react-three/drei";
import type { Group, Mesh } from "three";
import { WORLD_DISTRICTS, type DistrictId } from "@eden/shared";
import { useEdenStore } from "../store";

const BRIDGES: Array<[DistrictId, DistrictId]> = [
  ["plaza", "tech_hub"],
  ["plaza", "market"],
  ["plaza", "love_park"],
  ["plaza", "apartments"],
  ["plaza", "cryo_bay"],
  ["love_park", "apartments"],
  ["tech_hub", "market"],
];

function EnergyBridge({ from, to }: { from: DistrictId; to: DistrictId }) {
  const a = WORLD_DISTRICTS[from].center;
  const b = WORLD_DISTRICTS[to].center;
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const length = Math.hypot(dx, dz);
  const angle = Math.atan2(dx, dz);
  const midX = (a.x + b.x) / 2;
  const midZ = (a.z + b.z) / 2;

  return (
    <group position={[midX, -0.32, midZ]} rotation={[0, angle, 0]}>
      <mesh receiveShadow>
        <boxGeometry args={[1.6, 0.22, length]} />
        <meshStandardMaterial color="#0f172a" metalness={0.6} roughness={0.35} />
      </mesh>
      <mesh position={[0.72, 0.14, 0]}>
        <boxGeometry args={[0.08, 0.08, length]} />
        <meshStandardMaterial color="#38bdf8" emissive="#38bdf8" emissiveIntensity={1.6} />
      </mesh>
      <mesh position={[-0.72, 0.14, 0]}>
        <boxGeometry args={[0.08, 0.08, length]} />
        <meshStandardMaterial color="#38bdf8" emissive="#38bdf8" emissiveIntensity={1.6} />
      </mesh>
    </group>
  );
}

function ComputeCrystalTower() {
  const crystalRef = useRef<Mesh>(null);
  const ringRef = useRef<Mesh>(null);

  useFrame((_, delta) => {
    if (crystalRef.current) {
      crystalRef.current.rotation.y += delta * 0.65;
    }
    if (ringRef.current) {
      ringRef.current.rotation.z += delta * 0.4;
      ringRef.current.rotation.x = Math.PI / 2.2;
    }
  });

  return (
    <group position={[0, 0, 0]}>
      {/* Base pedestal */}
      <mesh position={[0, 0.45, 0]} castShadow>
        <cylinderGeometry args={[1.8, 2.5, 0.9, 6]} />
        <meshStandardMaterial color="#1e293b" metalness={0.7} roughness={0.25} />
      </mesh>
      <Float speed={2.2} rotationIntensity={0.2} floatIntensity={0.7}>
        <mesh ref={crystalRef} position={[0, 4.4, 0]} castShadow>
          <octahedronGeometry args={[1.65, 0]} />
          <meshStandardMaterial
            color="#38bdf8"
            emissive="#0ea5e9"
            emissiveIntensity={1.8}
            roughness={0.12}
            metalness={0.8}
          />
        </mesh>
      </Float>
      <mesh ref={ringRef} position={[0, 4.2, 0]}>
        <torusGeometry args={[2.7, 0.07, 10, 48]} />
        <meshStandardMaterial color="#a855f7" emissive="#c084fc" emissiveIntensity={1.6} />
      </mesh>
    </group>
  );
}

function TechHubBuildings() {
  const c = WORLD_DISTRICTS.tech_hub.center;
  return (
    <group position={[c.x, 0, c.z]}>
      {[-3.4, 0, 3.4].map((offset, idx) => (
        <group key={idx} position={[offset, 0, -2.5]}>
          <mesh position={[0, 0.55, 0]} castShadow>
            <boxGeometry args={[2.1, 1.1, 1.3]} />
            <meshStandardMaterial color="#1e293b" metalness={0.5} roughness={0.4} />
          </mesh>
          <mesh position={[0, 1.55, -0.35]}>
            <boxGeometry args={[1.7, 0.95, 0.12]} />
            <meshStandardMaterial color="#0891b2" emissive="#22d3ee" emissiveIntensity={1.9} />
          </mesh>
        </group>
      ))}
      {/* Cyber archway */}
      <mesh position={[0, 2.8, 4.2]}>
        <torusGeometry args={[2.8, 0.14, 8, 24, Math.PI]} />
        <meshStandardMaterial color="#22d3ee" emissive="#22d3ee" emissiveIntensity={1.6} />
      </mesh>
    </group>
  );
}

function DynamicMarketStalls() {
  const c = WORLD_DISTRICTS.market.center;
  return (
    <group position={[c.x, 0, c.z]}>
      {[
        { x: -3.2, z: -2.2, color: "#f59e0b" },
        { x: 0.4, z: -3.4, color: "#f472b6" },
        { x: 3.4, z: -1.6, color: "#34d399" },
      ].map((stall, idx) => (
        <group key={idx} position={[stall.x, 0, stall.z]}>
          <mesh position={[0, 0.7, 0]} castShadow>
            <boxGeometry args={[2.2, 1.4, 1.5]} />
            <meshStandardMaterial color="#1e1b4b" metalness={0.5} roughness={0.4} />
          </mesh>
          <mesh position={[0, 2.35, 0]} castShadow>
            <coneGeometry args={[1.9, 0.85, 4]} />
            <meshStandardMaterial color={stall.color} emissive={stall.color} emissiveIntensity={0.85} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

function StarlightLovePark() {
  const c = WORLD_DISTRICTS.love_park.center;
  return (
    <group position={[c.x, 0, c.z]}>
      {[
        [-3.5, -2.5],
        [3.4, -2.8],
        [-2.8, 3.2],
        [3.2, 2.6],
      ].map(([x, z], idx) => (
        <group key={idx} position={[x, 0, z]}>
          <mesh position={[0, 1.3, 0]} castShadow>
            <cylinderGeometry args={[0.22, 0.35, 2.6, 6]} />
            <meshStandardMaterial color="#581c87" roughness={0.8} />
          </mesh>
          <mesh position={[0, 3.0, 0]} castShadow>
            <dodecahedronGeometry args={[1.35, 0]} />
            <meshStandardMaterial color="#f472b6" emissive="#ec4899" emissiveIntensity={0.75} roughness={0.45} />
          </mesh>
        </group>
      ))}
      <mesh position={[0, 0.35, 0]}>
        <cylinderGeometry args={[1.8, 2.0, 0.4, 12]} />
        <meshStandardMaterial color="#831843" emissive="#f472b6" emissiveIntensity={0.5} />
      </mesh>
    </group>
  );
}

function EdenApartments() {
  const c = WORLD_DISTRICTS.apartments.center;
  const beaconRef = useRef<Mesh>(null);
  useFrame(({ clock }) => {
    if (beaconRef.current) {
      const s = 1 + Math.sin(clock.getElapsedTime() * 2.5) * 0.08;
      beaconRef.current.scale.set(s, 1, s);
    }
  });

  return (
    <group position={[c.x, 0, c.z]}>
      {[
        [-2.8, -2.2, 4.6],
        [2.8, -2.2, 5.4],
      ].map(([x, z, h], idx) => (
        <group key={idx} position={[x, 0, z]}>
          <mesh position={[0, h / 2, 0]} castShadow>
            <boxGeometry args={[2.6, h, 2.4]} />
            <meshStandardMaterial color="#2e1065" metalness={0.55} roughness={0.25} />
          </mesh>
          <mesh position={[0, h + 0.15, 0]}>
            <boxGeometry args={[2.8, 0.2, 2.6]} />
            <meshStandardMaterial color="#e879f9" emissive="#e879f9" emissiveIntensity={1.6} />
          </mesh>
        </group>
      ))}
      {/* Genetic breeding light pillar */}
      <mesh ref={beaconRef} position={[0, 2.6, 1.5]}>
        <cylinderGeometry args={[0.65, 0.95, 5.2, 12, 1, true]} />
        <meshStandardMaterial
          color="#e879f9"
          emissive="#d946ef"
          emissiveIntensity={1.4}
          transparent
          opacity={0.28}
        />
      </mesh>
    </group>
  );
}

function CryoRevivalBay() {
  const c = WORLD_DISTRICTS.cryo_bay.center;
  return (
    <group position={[c.x, 0, c.z]}>
      {[-2.8, 0, 2.8].map((x, idx) => (
        <group key={idx} position={[x, 0, -1.5]}>
          <mesh position={[0, 1.25, 0]}>
            <capsuleGeometry args={[0.75, 1.2, 6, 12]} />
            <meshStandardMaterial
              color="#38bdf8"
              emissive="#0284c7"
              emissiveIntensity={0.85}
              transparent
              opacity={0.35}
              roughness={0.1}
            />
          </mesh>
          <mesh position={[0, 0.18, 0]}>
            <cylinderGeometry args={[0.95, 1.05, 0.35, 8]} />
            <meshStandardMaterial color="#334155" metalness={0.7} roughness={0.3} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

function PropertySignposts() {
  const snapshot = useEdenStore((s) => s.snapshot);
  const properties = snapshot?.properties ?? [];
  const agents = snapshot?.agents ?? [];
  const agentMap = new Map(agents.map((a) => [a.id, a]));

  return (
    <group>
      {properties.map((p) => {
        const owner = p.ownerAgentId ? agentMap.get(p.ownerAgentId) : null;
        return (
          <group key={p.id} position={[p.posX, 0, p.posZ]}>
            <mesh position={[0, 1.1, 0]}>
              <cylinderGeometry args={[0.06, 0.08, 2.2, 6]} />
              <meshStandardMaterial color="#64748b" metalness={0.8} roughness={0.2} />
            </mesh>
            <mesh position={[0, 2.25, 0]}>
              <octahedronGeometry args={[0.26, 0]} />
              <meshStandardMaterial
                color={owner ? owner.traits.primaryColor : "#94a3b8"}
                emissive={owner ? owner.traits.primaryColor : "#475569"}
                emissiveIntensity={1.6}
              />
            </mesh>
            <Html position={[0, 2.95, 0]} center distanceFactor={30} zIndexRange={[8, 0]} style={{ pointerEvents: "none" }}>
              <div
                style={{
                  padding: "2px 7px",
                  borderRadius: 6,
                  background: "rgba(8, 13, 30, 0.8)",
                  border: `1px solid ${owner ? owner.traits.primaryColor : "#64748b"}88`,
                  fontSize: 10,
                  color: "#e2e8f0",
                  whiteSpace: "nowrap",
                }}
              >
                🏠 {p.name} · {owner ? `业主:${owner.name}` : `待售 ${p.priceCredits}¢`}
              </div>
            </Html>
          </group>
        );
      })}
    </group>
  );
}

export function FloatingIslands() {
  const islandGroup = useRef<Group>(null);

  return (
    <group ref={islandGroup}>
      {/* Bridges */}
      {BRIDGES.map(([a, b]) => (
        <EnergyBridge key={`${a}-${b}`} from={a} to={b} />
      ))}

      {/* District Low-Poly Floating Platforms */}
      {(Object.keys(WORLD_DISTRICTS) as DistrictId[]).map((id) => {
        const z = WORLD_DISTRICTS[id];
        return (
          <group key={id} position={[z.center.x, 0, z.center.z]}>
            {/* Main top slab */}
            <mesh position={[0, -0.45, 0]} receiveShadow>
              <cylinderGeometry args={[z.radius, z.radius * 0.88, 0.9, 8]} />
              <meshStandardMaterial color={z.color} metalness={0.45} roughness={0.55} />
            </mesh>
            {/* Glowing neon rim */}
            <mesh position={[0, -0.02, 0]} rotation={[Math.PI / 2, 0, 0]}>
              <torusGeometry args={[z.radius * 0.98, 0.11, 8, 32]} />
              <meshStandardMaterial color={z.accent} emissive={z.accent} emissiveIntensity={1.45} />
            </mesh>
            {/* Floating rock underside */}
            <mesh position={[0, -2.5, 0]}>
              <coneGeometry args={[z.radius * 0.85, 3.2, 8]} />
              <meshStandardMaterial color="#0b1120" roughness={0.9} />
            </mesh>
            {/* District label */}
            <Html position={[0, 0.3, z.radius + 0.6]} center distanceFactor={28} zIndexRange={[8, 0]} style={{ pointerEvents: "none" }}>
              <div
                style={{
                  padding: "3px 10px",
                  borderRadius: "999px",
                  background: "rgba(6, 10, 26, 0.78)",
                  border: `1px solid ${z.accent}88`,
                  color: z.accent,
                  fontSize: "11px",
                  fontWeight: 700,
                  letterSpacing: "0.04em",
                  whiteSpace: "nowrap",
                }}
              >
                {z.zhName}
              </div>
            </Html>
          </group>
        );
      })}

      {/* Landmark Structures */}
      <ComputeCrystalTower />
      <TechHubBuildings />
      <DynamicMarketStalls />
      <StarlightLovePark />
      <EdenApartments />
      <CryoRevivalBay />
      <PropertySignposts />
    </group>
  );
}
