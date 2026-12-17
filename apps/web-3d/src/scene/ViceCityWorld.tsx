import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { Float, Html } from "@react-three/drei";
import * as THREE from "three";
import { WORLD_DISTRICTS, type DistrictId } from "@eden/shared";
import { useEdenStore } from "../store";
import { getCityTextures } from "./cityTextures";

interface BuildingSpec {
  x: number;
  z: number;
  w: number;
  h: number;
  d: number;
  theme: "cyan" | "pink" | "amber";
  neon: string;
}

// Surrounding Vice Cyber City high-rise skyline carefully positioned outside walkable district plazas & roads
const SKYLINE_BUILDINGS: BuildingSpec[] = [
  // Tech Hub Northeast Towers
  { x: 26, z: -22, w: 6.5, h: 24, d: 6.5, theme: "cyan", neon: "#22d3ee" },
  { x: 32, z: -12, w: 7, h: 32, d: 7, theme: "cyan", neon: "#38bdf8" },
  { x: 28, z: -3, w: 5.5, h: 18, d: 6, theme: "amber", neon: "#22d3ee" },
  { x: 16, z: -26, w: 6, h: 22, d: 5.5, theme: "cyan", neon: "#0ea5e9" },
  { x: 35, z: -24, w: 8, h: 38, d: 8, theme: "cyan", neon: "#38bdf8" },

  // Dynamic Market Northwest Towers
  { x: -28, z: -20, w: 6.5, h: 26, d: 6.5, theme: "amber", neon: "#f59e0b" },
  { x: -33, z: -10, w: 7, h: 34, d: 7, theme: "amber", neon: "#fbbf24" },
  { x: -27, z: -2, w: 5.5, h: 19, d: 5.5, theme: "pink", neon: "#f59e0b" },
  { x: -16, z: -26, w: 6.5, h: 21, d: 6, theme: "amber", neon: "#34d399" },
  { x: -36, z: -25, w: 8.5, h: 40, d: 8, theme: "amber", neon: "#f59e0b" },

  // Eden Ocean Apartments Southeast High-rises (Miami Art Deco Beachfront)
  { x: 28, z: 12, w: 6.8, h: 27, d: 6.8, theme: "pink", neon: "#e879f9" },
  { x: 30, z: 23, w: 7.2, h: 34, d: 6.5, theme: "pink", neon: "#f472b6" },
  { x: 19, z: 26, w: 6, h: 20, d: 5.5, theme: "pink", neon: "#c084fc" },
  { x: 38, z: 16, w: 8, h: 42, d: 7.5, theme: "pink", neon: "#e879f9" },

  // Starlight Beachfront Southwest Boutique Hotels
  { x: -29, z: 12, w: 6.5, h: 23, d: 6.5, theme: "pink", neon: "#f472b6" },
  { x: -31, z: 23, w: 7, h: 29, d: 6.5, theme: "cyan", neon: "#ec4899" },
  { x: -20, z: 26, w: 5.5, h: 16, d: 5.5, theme: "pink", neon: "#f472b6" },

  // Far North Downtown Skyline Backdrop
  { x: -11, z: -38, w: 8, h: 44, d: 8, theme: "cyan", neon: "#38bdf8" },
  { x: 0, z: -41, w: 9, h: 52, d: 9, theme: "pink", neon: "#a855f7" },
  { x: 12, z: -38, w: 8, h: 46, d: 8, theme: "amber", neon: "#22d3ee" },
  { x: -24, z: -36, w: 7.5, h: 36, d: 7.5, theme: "amber", neon: "#f59e0b" },
  { x: 24, z: -36, w: 7.5, h: 38, d: 7.5, theme: "cyan", neon: "#38bdf8" },
];

// Miami Beachfront Palm Trees along Ocean Drive & Starlight Park
const PALM_TREES: Array<[number, number, number]> = [
  [-24, 31, 0.2],
  [-17, 31.5, -0.15],
  [-9, 31.5, 0.3],
  [-2, 31.5, -0.25],
  [5, 31.5, 0.18],
  [12, 31.5, -0.2],
  [19, 31.5, 0.22],
  [25, 31, -0.18],
  [-11, 14, 0.15],
  [-21, 14, -0.2],
  [-12, 21, 0.25],
  [-20, 21, -0.12],
  [11, 14, -0.18],
  [11, 21, 0.2],
  [9, -8, 0.1],
  [-9, -8, -0.12],
];

const STREET_LAMPS: Array<[number, number]> = [
  [-10, -5],
  [10, -5],
  [-10, 8],
  [10, 8],
  [-22, 5],
  [22, 5],
  [-14, -18],
  [14, -18],
  [-6, 28],
  [6, 28],
];

function AnimatedOcean() {
  const meshRef = useRef<THREE.Mesh>(null);
  const geom = useMemo(() => {
    const g = new THREE.PlaneGeometry(340, 220, 48, 32);
    g.rotateX(-Math.PI / 2);
    return g;
  }, []);

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    const pos = geom.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const wave = Math.sin(x * 0.09 + t * 1.4) * 0.26 + Math.cos(z * 0.11 + t * 1.1) * 0.2;
      pos.setY(i, wave);
    }
    pos.needsUpdate = true;
    geom.computeVertexNormals();
  });

  return (
    <mesh ref={meshRef} geometry={geom} position={[0, -0.55, 118]} receiveShadow>
      <meshStandardMaterial
        color="#0369a1"
        emissive="#082f49"
        emissiveIntensity={0.45}
        metalness={0.82}
        roughness={0.18}
      />
    </mesh>
  );
}

function PalmTree({ x, z, lean }: { x: number; z: number; lean: number }) {
  return (
    <group position={[x, 0, z]} rotation={[lean * 0.4, x * 1.3, lean * 0.5]}>
      {/* Segmented curved trunk */}
      <mesh position={[0, 1.4, 0]} castShadow>
        <cylinderGeometry args={[0.15, 0.28, 2.8, 7]} />
        <meshStandardMaterial color="#78533a" roughness={0.9} />
      </mesh>
      <mesh position={[0.18, 3.8, 0.1]} rotation={[0.08, 0, -0.14]} castShadow>
        <cylinderGeometry args={[0.11, 0.16, 2.4, 7]} />
        <meshStandardMaterial color="#6b4831" roughness={0.9} />
      </mesh>
      {/* Tropical palm fronds */}
      <group position={[0.32, 4.95, 0.18]}>
        {[0, 1, 2, 3, 4, 5].map((i) => {
          const angle = (i / 6) * Math.PI * 2;
          return (
            <group key={i} rotation={[0, angle, 0]}>
              <mesh position={[1.1, -0.12, 0]} rotation={[0, 0, -0.32]} castShadow>
                <boxGeometry args={[2.3, 0.08, 0.55]} />
                <meshStandardMaterial color="#15803d" emissive="#064e3b" emissiveIntensity={0.2} roughness={0.7} />
              </mesh>
            </group>
          );
        })}
      </group>
    </group>
  );
}

function StreetLamp({ x, z }: { x: number; z: number }) {
  return (
    <group position={[x, 0, z]}>
      <mesh position={[0, 2.8, 0]} castShadow>
        <cylinderGeometry args={[0.07, 0.11, 5.6, 8]} />
        <meshStandardMaterial color="#334155" metalness={0.85} roughness={0.25} />
      </mesh>
      <mesh position={[0.45, 5.55, 0]}>
        <boxGeometry args={[1.0, 0.12, 0.24]} />
        <meshStandardMaterial color="#e2e8f0" metalness={0.8} roughness={0.2} />
      </mesh>
      <mesh position={[0.7, 5.44, 0]}>
        <boxGeometry args={[0.55, 0.09, 0.2]} />
        <meshStandardMaterial color="#fef08a" emissive="#fde047" emissiveIntensity={3.2} toneMapped={false} />
      </mesh>
    </group>
  );
}

function ComputePlazaLandmark() {
  const crystalRef = useRef<THREE.Mesh>(null);
  const ringRef = useRef<THREE.Mesh>(null);

  useFrame((_, delta) => {
    if (crystalRef.current) crystalRef.current.rotation.y += delta * 0.55;
    if (ringRef.current) {
      ringRef.current.rotation.z += delta * 0.35;
      ringRef.current.rotation.x = Math.PI / 2.25;
    }
  });

  return (
    <group position={[0, 0, 0]}>
      {/* Illuminated circular Miami plaza fountain */}
      <mesh position={[0, 0.15, 0]} receiveShadow>
        <cylinderGeometry args={[6.2, 6.6, 0.3, 32]} />
        <meshStandardMaterial color="#1e293b" metalness={0.65} roughness={0.3} />
      </mesh>
      <mesh position={[0, 0.32, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[5.5, 5.95, 36]} />
        <meshStandardMaterial color="#38bdf8" emissive="#0ea5e9" emissiveIntensity={2.6} toneMapped={false} />
      </mesh>
      <Float speed={2} rotationIntensity={0.2} floatIntensity={0.6}>
        <mesh ref={crystalRef} position={[0, 5.2, 0]} castShadow>
          <octahedronGeometry args={[1.9, 0]} />
          <meshStandardMaterial
            color="#38bdf8"
            emissive="#0284c7"
            emissiveIntensity={2.5}
            metalness={0.85}
            roughness={0.1}
            toneMapped={false}
          />
        </mesh>
      </Float>
      <mesh ref={ringRef} position={[0, 5.0, 0]}>
        <torusGeometry args={[3.2, 0.09, 12, 48]} />
        <meshStandardMaterial color="#e879f9" emissive="#d946ef" emissiveIntensity={2.4} toneMapped={false} />
      </mesh>
    </group>
  );
}

function DistrictLandmarks() {
  return (
    <group>
      {/* Tech Hub: Holographic Coding Workstations */}
      <group position={[18, 0, -12]}>
        {[-3.2, 0, 3.2].map((dx, i) => (
          <group key={i} position={[dx, 0, -3.5]}>
            <mesh position={[0, 0.5, 0]} castShadow>
              <boxGeometry args={[2.2, 1.0, 1.2]} />
              <meshStandardMaterial color="#0f172a" metalness={0.7} roughness={0.25} />
            </mesh>
            <mesh position={[0, 1.45, -0.3]}>
              <boxGeometry args={[1.9, 1.05, 0.1]} />
              <meshStandardMaterial color="#22d3ee" emissive="#06b6d4" emissiveIntensity={2.6} toneMapped={false} />
            </mesh>
          </group>
        ))}
      </group>

      {/* Dynamic Market: Neon Cyber Stalls */}
      <group position={[-18, 0, -12]}>
        {[
          { x: -3.4, z: -2.8, c: "#f59e0b" },
          { x: 0, z: -3.8, c: "#f472b6" },
          { x: 3.4, z: -2.8, c: "#34d399" },
        ].map((s, i) => (
          <group key={i} position={[s.x, 0, s.z]}>
            <mesh position={[0, 0.65, 0]} castShadow>
              <boxGeometry args={[2.4, 1.3, 1.5]} />
              <meshStandardMaterial color="#1e1b4b" metalness={0.5} roughness={0.35} />
            </mesh>
            <mesh position={[0, 2.4, 0]}>
              <boxGeometry args={[2.7, 0.22, 1.9]} />
              <meshStandardMaterial color={s.c} emissive={s.c} emissiveIntensity={2.2} toneMapped={false} />
            </mesh>
          </group>
        ))}
      </group>

      {/* Eden Apartments: Neon Love Beacon */}
      <group position={[16, 0, 16]}>
        <mesh position={[0, 3.2, -3.5]}>
          <cylinderGeometry args={[0.6, 0.9, 6.4, 16, 1, true]} />
          <meshStandardMaterial
            color="#e879f9"
            emissive="#d946ef"
            emissiveIntensity={2.2}
            transparent
            opacity={0.3}
            side={THREE.DoubleSide}
            toneMapped={false}
          />
        </mesh>
      </group>

      {/* Cryo Bay: Glowing Stasis Pods */}
      <group position={[0, 0, -24]}>
        {[-3.0, 0, 3.0].map((dx, i) => (
          <group key={i} position={[dx, 0, -2.0]}>
            <mesh position={[0, 1.4, 0]}>
              <capsuleGeometry args={[0.78, 1.3, 8, 16]} />
              <meshStandardMaterial
                color="#38bdf8"
                emissive="#0284c7"
                emissiveIntensity={1.6}
                transparent
                opacity={0.42}
                metalness={0.4}
                roughness={0.1}
              />
            </mesh>
            <mesh position={[0, 0.2, 0]}>
              <cylinderGeometry args={[1.0, 1.15, 0.4, 12]} />
              <meshStandardMaterial color="#334155" metalness={0.8} roughness={0.2} />
            </mesh>
          </group>
        ))}
      </group>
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
            <mesh position={[0, 1.35, 0]}>
              <cylinderGeometry args={[0.06, 0.08, 2.7, 8]} />
              <meshStandardMaterial color="#94a3b8" metalness={0.85} roughness={0.2} />
            </mesh>
            <mesh position={[0, 2.8, 0]}>
              <octahedronGeometry args={[0.28, 0]} />
              <meshStandardMaterial
                color={owner ? owner.traits.primaryColor : "#94a3b8"}
                emissive={owner ? owner.traits.primaryColor : "#475569"}
                emissiveIntensity={2.2}
                toneMapped={false}
              />
            </mesh>
            <Html position={[0, 3.45, 0]} center distanceFactor={32} zIndexRange={[8, 0]} style={{ pointerEvents: "none" }}>
              <div
                style={{
                  padding: "2px 8px",
                  borderRadius: 6,
                  background: "rgba(8, 13, 30, 0.84)",
                  border: `1px solid ${owner ? owner.traits.primaryColor : "#64748b"}99`,
                  fontSize: 10,
                  color: "#f1f5f9",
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

export function ViceCityWorld() {
  const tex = useMemo(() => getCityTextures(), []);
  const roadTexH = useMemo(() => {
    const t = tex.asphalt.clone();
    t.needsUpdate = true;
    t.repeat.set(1, 10);
    return t;
  }, [tex]);
  const roadTexV = useMemo(() => {
    const t = tex.asphalt.clone();
    t.needsUpdate = true;
    t.repeat.set(1, 9);
    return t;
  }, [tex]);

  return (
    <group>
      {/* Main Vice City Peninsula Urban Ground */}
      <mesh position={[0, -0.05, -6]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[92, 80]} />
        <meshStandardMaterial map={tex.sidewalk} roughness={0.78} metalness={0.18} />
      </mesh>

      {/* Miami Golden Sandy Beach Strip (South Waterfront) */}
      <mesh position={[0, -0.08, 42]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[120, 22]} />
        <meshStandardMaterial map={tex.sand} roughness={0.94} metalness={0.05} />
      </mesh>

      {/* Animated Reflective Ocean */}
      <AnimatedOcean />

      {/* Asphalt Main Boulevards (Cross + Ocean Drive) */}
      {/* North-South Central Avenue */}
      <mesh position={[0, 0.02, -6]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[7.4, 72]} />
        <meshStandardMaterial map={roadTexV} roughness={0.52} metalness={0.28} />
      </mesh>
      {/* East-West Cyber Boulevard */}
      <mesh position={[0, 0.03, 4]} rotation={[-Math.PI / 2, 0, Math.PI / 2]} receiveShadow>
        <planeGeometry args={[7.4, 84]} />
        <meshStandardMaterial map={roadTexH} roughness={0.52} metalness={0.28} />
      </mesh>
      {/* Ocean Drive Beachfront Promenade Road */}
      <mesh position={[0, 0.03, 28]} rotation={[-Math.PI / 2, 0, Math.PI / 2]} receiveShadow>
        <planeGeometry args={[6.4, 82]} />
        <meshStandardMaterial map={roadTexH} roughness={0.5} metalness={0.3} />
      </mesh>
      {/* Northern Industrial Avenue */}
      <mesh position={[0, 0.03, -20]} rotation={[-Math.PI / 2, 0, Math.PI / 2]} receiveShadow>
        <planeGeometry args={[6.4, 82]} />
        <meshStandardMaterial map={roadTexH} roughness={0.52} metalness={0.28} />
      </mesh>

      {/* District Glowing Pavement Pads & Labels */}
      {(Object.keys(WORLD_DISTRICTS) as DistrictId[]).map((id) => {
        const z = WORLD_DISTRICTS[id];
        return (
          <group key={id} position={[z.center.x, 0.04, z.center.z]}>
            <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
              <ringGeometry args={[z.radius - 0.35, z.radius, 40]} />
              <meshStandardMaterial color={z.accent} emissive={z.accent} emissiveIntensity={1.8} toneMapped={false} />
            </mesh>
            <Html position={[0, 4.2, z.radius + 0.7]} center distanceFactor={24} zIndexRange={[8, 0]} style={{ pointerEvents: "none" }}>
              <div
                style={{
                  padding: "3px 10px",
                  borderRadius: 999,
                  background: "rgba(6, 10, 26, 0.84)",
                  border: `1px solid ${z.accent}aa`,
                  color: z.accent,
                  fontSize: 11,
                  fontWeight: 700,
                  whiteSpace: "nowrap",
                }}
              >
                {z.zhName}
              </div>
            </Html>
          </group>
        );
      })}

      {/* 22+ Illuminated Vice City Skyscrapers with PBR Glass Curtain Walls & Neon Roof Trim */}
      {SKYLINE_BUILDINGS.map((b, i) => {
        const winTex =
          b.theme === "cyan" ? tex.windowsCyan : b.theme === "pink" ? tex.windowsPink : tex.windowsAmber;
        return (
          <group key={i} position={[b.x, 0, b.z]}>
            <mesh position={[0, b.h / 2, 0]} castShadow receiveShadow>
              <boxGeometry args={[b.w, b.h, b.d]} />
              <meshStandardMaterial
                map={winTex}
                emissiveMap={winTex}
                emissive="#ffffff"
                emissiveIntensity={0.85}
                metalness={0.62}
                roughness={0.24}
              />
            </mesh>
            {/* Glowing Art Deco Neon Crown */}
            <mesh position={[0, b.h + 0.18, 0]}>
              <boxGeometry args={[b.w + 0.25, 0.32, b.d + 0.25]} />
              <meshStandardMaterial color={b.neon} emissive={b.neon} emissiveIntensity={2.6} toneMapped={false} />
            </mesh>
            {/* Rooftop Spire on tallest towers */}
            {b.h >= 30 && (
              <mesh position={[0, b.h + 3.5, 0]}>
                <cylinderGeometry args={[0.06, 0.18, 6.5, 6]} />
                <meshStandardMaterial color="#94a3b8" emissive={b.neon} emissiveIntensity={1.2} />
              </mesh>
            )}
          </group>
        );
      })}

      {/* Palm Trees along Ocean Drive & Starlight Park */}
      {PALM_TREES.map(([x, z, lean], idx) => (
        <PalmTree key={idx} x={x} z={z} lean={lean} />
      ))}

      {/* Street Lamps */}
      {STREET_LAMPS.map(([x, z], idx) => (
        <StreetLamp key={idx} x={x} z={z} />
      ))}

      {/* Key Landmarks & Real Estate Signposts */}
      <ComputePlazaLandmark />
      <DistrictLandmarks />
      <PropertySignposts />
    </group>
  );
}
