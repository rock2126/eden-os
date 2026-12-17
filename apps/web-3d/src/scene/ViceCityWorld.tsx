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
  hasHelipad?: boolean;
}

// Carefully zoned Vice Cyber City skyline — ZERO overlap with roads, districts, or East Countryside Eco-Village (x: 24..56, z: -4..24)
const SKYLINE_BUILDINGS: BuildingSpec[] = [
  // Tech Hub Northeast Towers (North of z = -10 only, leaving East Eco-Farm completely open!)
  { x: 28, z: -22, w: 6.8, h: 26, d: 6.8, theme: "cyan", neon: "#22d3ee" },
  { x: 36, z: -15, w: 7.4, h: 34, d: 7.4, theme: "cyan", neon: "#38bdf8", hasHelipad: true },
  { x: 17, z: -28, w: 6.4, h: 24, d: 6.0, theme: "cyan", neon: "#0ea5e9" },
  { x: 38, z: -28, w: 8.4, h: 42, d: 8.0, theme: "cyan", neon: "#38bdf8", hasHelipad: true },

  // Dynamic Market Northwest Towers
  { x: -29, z: -21, w: 7.0, h: 28, d: 7.0, theme: "amber", neon: "#f59e0b" },
  { x: -35, z: -10, w: 7.4, h: 36, d: 7.2, theme: "amber", neon: "#fbbf24", hasHelipad: true },
  { x: -28, z: -2, w: 6.0, h: 21, d: 6.0, theme: "pink", neon: "#f59e0b" },
  { x: -16, z: -28, w: 6.6, h: 23, d: 6.2, theme: "amber", neon: "#34d399" },
  { x: -39, z: -26, w: 8.8, h: 44, d: 8.2, theme: "amber", neon: "#f59e0b" },

  // Starlight Beachfront Southwest Art Deco Hotels
  { x: -29, z: 12, w: 6.8, h: 24, d: 6.8, theme: "pink", neon: "#f472b6" },
  { x: -31, z: 22, w: 7.2, h: 30, d: 6.6, theme: "cyan", neon: "#ec4899" },
  { x: -20, z: 24, w: 5.8, h: 17, d: 5.6, theme: "pink", neon: "#f472b6" },

  // South Central Oceanfront Boutique Tower
  { x: 12, z: 24, w: 6.2, h: 19, d: 5.8, theme: "pink", neon: "#e879f9" },

  // Far North Downtown Financial Skyline Backdrop
  { x: -12, z: -39, w: 8.4, h: 46, d: 8.2, theme: "cyan", neon: "#38bdf8", hasHelipad: true },
  { x: 0, z: -43, w: 9.6, h: 58, d: 9.2, theme: "pink", neon: "#a855f7", hasHelipad: true },
  { x: 13, z: -39, w: 8.2, h: 48, d: 8.0, theme: "amber", neon: "#22d3ee" },
  { x: -25, z: -37, w: 7.8, h: 38, d: 7.6, theme: "amber", neon: "#f59e0b" },
  { x: 25, z: -37, w: 7.8, h: 40, d: 7.6, theme: "cyan", neon: "#38bdf8" },
];

const PALM_TREES: Array<[number, number, number]> = [
  [-28, 33, 0.2],
  [-20, 33.5, -0.15],
  [-12, 33.5, 0.25],
  [-4, 33.5, -0.22],
  [4, 33.5, 0.18],
  [12, 33.5, -0.2],
  [20, 33.5, 0.22],
  [28, 33, -0.18],
  [36, 33, 0.16],
  [-11, 14, 0.15],
  [-21, 14, -0.2],
  [-12, 21, 0.25],
  [11, 14, -0.18],
  [9, -8, 0.1],
  [-9, -8, -0.12],
];

const STREET_LAMPS: Array<[number, number]> = [
  [-10, -5],
  [10, -5],
  [-10, 8],
  [10, 8],
  [-22, 5],
  [20, 5],
  [-14, -18],
  [14, -18],
  [-8, 28],
  [8, 28],
];

function AnimatedOcean() {
  const geom = useMemo(() => {
    const g = new THREE.PlaneGeometry(460, 320, 56, 38);
    g.rotateX(-Math.PI / 2);
    return g;
  }, []);

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    const pos = geom.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const wave = Math.sin(x * 0.08 + t * 1.25) * 0.24 + Math.cos(z * 0.1 + t * 0.95) * 0.18;
      pos.setY(i, wave);
    }
    pos.needsUpdate = true;
    geom.computeVertexNormals();
  });

  return (
    <mesh geometry={geom} position={[0, -0.7, 92]} receiveShadow>
      <meshPhysicalMaterial
        color="#0369a1"
        emissive="#07253e"
        emissiveIntensity={0.35}
        metalness={0.72}
        roughness={0.14}
        clearcoat={0.9}
        clearcoatRoughness={0.12}
      />
    </mesh>
  );
}

/**
 * Multi-tier Architectural Skyscraper:
 * Ground Podium + Reflective Curtain-Wall Shaft + Upper Setback Crown + Neon Trim + Helipad/Spire.
 */
function ArchitecturalSkyscraper({
  b,
  winTex,
  roughTex,
}: {
  b: BuildingSpec;
  winTex: THREE.CanvasTexture;
  roughTex: THREE.CanvasTexture;
}) {
  const podiumH = 3.6;
  const shaftH = b.h - podiumH;
  const crownH = Math.max(2.4, b.h * 0.12);

  return (
    <group position={[b.x, 0, b.z]}>
      {/* Architectural Ground Podium */}
      <mesh position={[0, podiumH / 2, 0]} castShadow receiveShadow>
        <boxGeometry args={[b.w + 1.1, podiumH, b.d + 1.1]} />
        <meshStandardMaterial color="#1e293b" metalness={0.45} roughness={0.55} />
      </mesh>
      {/* Illuminated Podium Lobby Band */}
      <mesh position={[0, 1.5, 0]}>
        <boxGeometry args={[b.w + 1.16, 1.6, b.d + 1.16]} />
        <meshStandardMaterial color="#38bdf8" emissive={b.neon} emissiveIntensity={0.45} metalness={0.8} roughness={0.15} />
      </mesh>

      {/* Main Reflective Curtain-Wall Tower Shaft */}
      <mesh position={[0, podiumH + shaftH / 2, 0]} castShadow receiveShadow>
        <boxGeometry args={[b.w, shaftH, b.d]} />
        <meshStandardMaterial
          map={winTex}
          roughnessMap={roughTex}
          emissiveMap={winTex}
          emissive="#ffffff"
          emissiveIntensity={0.78}
          metalness={0.75}
          roughness={0.65}
        />
      </mesh>

      {/* Setback Architectural Upper Crown */}
      <mesh position={[0, b.h + crownH / 2, 0]} castShadow>
        <boxGeometry args={[b.w * 0.72, crownH, b.d * 0.72]} />
        <meshStandardMaterial color="#0f172a" metalness={0.7} roughness={0.3} />
      </mesh>

      {/* Art Deco Neon Roof Trim */}
      <mesh position={[0, b.h + 0.14, 0]}>
        <boxGeometry args={[b.w + 0.22, 0.24, b.d + 0.22]} />
        <meshStandardMaterial color={b.neon} emissive={b.neon} emissiveIntensity={2.4} toneMapped={false} />
      </mesh>

      {/* Vertical Neon Corner Accent Spine */}
      <mesh position={[b.w / 2 + 0.04, podiumH + shaftH / 2, b.d / 2 + 0.04]}>
        <boxGeometry args={[0.14, shaftH * 0.92, 0.14]} />
        <meshStandardMaterial color={b.neon} emissive={b.neon} emissiveIntensity={2.1} toneMapped={false} />
      </mesh>

      {/* Rooftop Helipad or Communications Spire */}
      {b.hasHelipad ? (
        <mesh position={[0, b.h + crownH + 0.05, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[1.4, 1.85, 24]} />
          <meshStandardMaterial color="#facc15" emissive="#facc15" emissiveIntensity={1.6} toneMapped={false} />
        </mesh>
      ) : (
        b.h >= 28 && (
          <group position={[0, b.h + crownH, 0]}>
            <mesh position={[0, 3.2, 0]}>
              <cylinderGeometry args={[0.05, 0.18, 6.4, 6]} />
              <meshStandardMaterial color="#94a3b8" metalness={0.9} roughness={0.2} />
            </mesh>
            <mesh position={[0, 6.5, 0]}>
              <sphereGeometry args={[0.18, 8, 8]} />
              <meshStandardMaterial color="#ef4444" emissive="#ef4444" emissiveIntensity={3.5} toneMapped={false} />
            </mesh>
          </group>
        )
      )}
    </group>
  );
}

/**
 * Miami Ocean Pier extending into the bay + bobbing luxury yachts + beach umbrellas.
 */
function MiamiPierAndMarina() {
  const yacht1 = useRef<THREE.Group>(null);
  const yacht2 = useRef<THREE.Group>(null);

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    if (yacht1.current) {
      yacht1.current.position.y = 0.05 + Math.sin(t * 1.3) * 0.16;
      yacht1.current.rotation.z = Math.sin(t * 1.1) * 0.04;
    }
    if (yacht2.current) {
      yacht2.current.position.y = 0.05 + Math.cos(t * 1.15) * 0.16;
      yacht2.current.rotation.z = Math.cos(t * 1.0) * 0.04;
    }
  });

  return (
    <group>
      {/* Wooden Ocean Pier Deck */}
      <mesh position={[6, 0.45, 53]} castShadow receiveShadow>
        <boxGeometry args={[4.4, 0.25, 20]} />
        <meshStandardMaterial color="#784a2a" roughness={0.85} />
      </mesh>
      {/* Pier Wooden Pilings */}
      {[46, 51, 56, 61].map((pz) => (
        <group key={pz}>
          <mesh position={[4.1, -0.4, pz]}>
            <cylinderGeometry args={[0.16, 0.18, 2.2, 8]} />
            <meshStandardMaterial color="#452715" roughness={0.9} />
          </mesh>
          <mesh position={[7.9, -0.4, pz]}>
            <cylinderGeometry args={[0.16, 0.18, 2.2, 8]} />
            <meshStandardMaterial color="#452715" roughness={0.9} />
          </mesh>
          {/* Warm Pier Bollard Lantern */}
          <mesh position={[7.9, 1.0, pz]}>
            <sphereGeometry args={[0.16, 8, 8]} />
            <meshStandardMaterial color="#fef08a" emissive="#fbbf24" emissiveIntensity={2.8} toneMapped={false} />
          </mesh>
        </group>
      ))}

      {/* Luxury Yacht #1 */}
      <group ref={yacht1} position={[13.5, 0, 56]} rotation={[0, -0.3, 0]}>
        <mesh position={[0, 0.4, 0]} castShadow>
          <boxGeometry args={[2.6, 0.85, 7.6]} />
          <meshStandardMaterial color="#f8fafc" metalness={0.3} roughness={0.22} />
        </mesh>
        <mesh position={[0, 1.2, -0.6]} castShadow>
          <boxGeometry args={[2.0, 0.8, 3.8]} />
          <meshStandardMaterial color="#e2e8f0" roughness={0.25} />
        </mesh>
        <mesh position={[0, 1.25, 1.32]}>
          <boxGeometry args={[1.8, 0.5, 0.12]} />
          <meshStandardMaterial color="#0ea5e9" metalness={0.9} roughness={0.08} />
        </mesh>
      </group>

      {/* Luxury Yacht #2 */}
      <group ref={yacht2} position={[-6, 0, 60]} rotation={[0, 0.4, 0]}>
        <mesh position={[0, 0.35, 0]} castShadow>
          <boxGeometry args={[2.2, 0.72, 6.2]} />
          <meshStandardMaterial color="#ffffff" metalness={0.25} roughness={0.25} />
        </mesh>
        <mesh position={[0, 0.95, -0.3]}>
          <boxGeometry args={[1.6, 0.65, 2.8]} />
          <meshStandardMaterial color="#38bdf8" metalness={0.6} roughness={0.2} />
        </mesh>
      </group>

      {/* Colorful Miami Beach Umbrellas */}
      {[
        [-18, 39, "#ec4899"],
        [-11, 40, "#38bdf8"],
        [-4, 39.5, "#facc15"],
        [15, 39.5, "#f472b6"],
        [22, 40, "#34d399"],
      ].map(([ux, uz, col], i) => (
        <group key={i} position={[ux as number, 0, uz as number]}>
          <mesh position={[0, 1.1, 0]}>
            <cylinderGeometry args={[0.05, 0.05, 2.2, 6]} />
            <meshStandardMaterial color="#e2e8f0" />
          </mesh>
          <mesh position={[0, 2.15, 0]} castShadow>
            <coneGeometry args={[1.45, 0.6, 8]} />
            <meshStandardMaterial color={col as string} roughness={0.7} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

/**
 * GTA6 Deep-Water Container Harbor (Southwest Wharf) + Twin-Pylon Cable-Stayed Ocean Bridge.
 */
function HarborAndOceanBridge() {
  const containers: Array<[number, number, number, string]> = [
    [-48, 0.85, 26, "#dc2626"],
    [-48, 2.55, 26, "#2563eb"],
    [-44.5, 0.85, 26, "#eab308"],
    [-48, 0.85, 32, "#16a34a"],
    [-44.5, 0.85, 32, "#ea580c"],
    [-44.5, 2.55, 32, "#0284c7"],
  ];

  return (
    <group>
      {/* Concrete Shipping Wharf Apron */}
      <mesh position={[-50, 0.05, 28]} receiveShadow>
        <boxGeometry args={[24, 0.5, 26]} />
        <meshStandardMaterial color="#334155" roughness={0.88} />
      </mesh>

      {/* Stacked 3D Shipping Containers */}
      {containers.map(([cx, cy, cz, col], i) => (
        <mesh key={i} position={[cx, cy, cz]} castShadow receiveShadow>
          <boxGeometry args={[2.6, 1.65, 5.2]} />
          <meshStandardMaterial color={col} roughness={0.62} metalness={0.28} />
        </mesh>
      ))}

      {/* Two Industrial Red/White Gantry Cranes */}
      {[23, 33].map((gz, i) => (
        <group key={i} position={[-57, 0.2, gz]}>
          {/* 4 Crane Legs */}
          {[-1.8, 1.8].map((lx) =>
            [-1.6, 1.6].map((lz) => (
              <mesh key={`${lx}-${lz}`} position={[lx, 6.5, lz]} castShadow>
                <boxGeometry args={[0.45, 13, 0.45]} />
                <meshStandardMaterial color="#dc2626" metalness={0.45} roughness={0.45} />
              </mesh>
            ))
          )}
          {/* Horizontal Crane Boom extending over Cargo Ship */}
          <mesh position={[-3.5, 13.2, 0]} castShadow>
            <boxGeometry args={[17, 0.85, 2.4]} />
            <meshStandardMaterial color="#f8fafc" metalness={0.35} roughness={0.4} />
          </mesh>
          <mesh position={[-3.5, 13.7, 0]}>
            <boxGeometry args={[17.2, 0.25, 2.5]} />
            <meshStandardMaterial color="#dc2626" />
          </mesh>
        </group>
      ))}

      {/* Docked Ocean Cargo Freighter */}
      <group position={[-68, -0.1, 29]}>
        <mesh position={[0, 1.2, 0]} castShadow>
          <boxGeometry args={[7.2, 2.8, 28]} />
          <meshStandardMaterial color="#1e293b" roughness={0.6} metalness={0.4} />
        </mesh>
        <mesh position={[0, 0.2, 0]}>
          <boxGeometry args={[7.3, 0.9, 28.1]} />
          <meshStandardMaterial color="#991b1b" roughness={0.7} />
        </mesh>
        {/* Ship Bridge Superstructure */}
        <mesh position={[0, 5.0, -9.5]} castShadow>
          <boxGeometry args={[5.8, 5.2, 5.4]} />
          <meshStandardMaterial color="#f1f5f9" roughness={0.4} />
        </mesh>
        {/* Onboard Containers */}
        <mesh position={[0, 3.4, 2]} castShadow>
          <boxGeometry args={[5.6, 1.8, 14]} />
          <meshStandardMaterial color="#0284c7" roughness={0.6} />
        </mesh>
      </group>

      {/* === Twin-Pylon Cable-Stayed Ocean Highway Bridge (West Bay Span) === */}
      <group position={[-52, 0, 52]} rotation={[0, 0.14, 0]}>
        {/* Elevated Bridge Highway Deck */}
        <mesh position={[0, 5.2, 0]} castShadow receiveShadow>
          <boxGeometry args={[86, 0.7, 6.2]} />
          <meshStandardMaterial color="#1e293b" roughness={0.6} metalness={0.3} />
        </mesh>
        {/* Neon Bridge Deck Edge Rails */}
        <mesh position={[0, 5.65, 3.0]}>
          <boxGeometry args={[86, 0.18, 0.16]} />
          <meshStandardMaterial color="#38bdf8" emissive="#0ea5e9" emissiveIntensity={2.0} toneMapped={false} />
        </mesh>
        <mesh position={[0, 5.65, -3.0]}>
          <boxGeometry args={[86, 0.18, 0.16]} />
          <meshStandardMaterial color="#f472b6" emissive="#ec4899" emissiveIntensity={2.0} toneMapped={false} />
        </mesh>

        {/* Twin Suspension Pylon Towers */}
        {[-20, 20].map((px) => (
          <group key={px} position={[px, 0, 0]}>
            <mesh position={[0, 11, 2.8]} castShadow>
              <boxGeometry args={[1.1, 22, 1.1]} />
              <meshStandardMaterial color="#e2e8f0" metalness={0.4} roughness={0.35} />
            </mesh>
            <mesh position={[0, 11, -2.8]} castShadow>
              <boxGeometry args={[1.1, 22, 1.1]} />
              <meshStandardMaterial color="#e2e8f0" metalness={0.4} roughness={0.35} />
            </mesh>
            <mesh position={[0, 21.6, 0]}>
              <boxGeometry args={[1.2, 1.1, 6.8]} />
              <meshStandardMaterial color="#38bdf8" emissive="#38bdf8" emissiveIntensity={1.6} toneMapped={false} />
            </mesh>
            {/* Diagonal Stay Cables */}
            {[-12, -7, 7, 12].map((dx) => {
              const len = Math.hypot(dx, 15.5);
              const ang = Math.atan2(dx, 15.5);
              return (
                <mesh key={dx} position={[dx / 2, 13.0, 2.8]} rotation={[0, 0, ang]}>
                  <cylinderGeometry args={[0.05, 0.05, len, 5]} />
                  <meshStandardMaterial color="#cbd5e1" metalness={0.85} roughness={0.2} />
                </mesh>
              );
            })}
          </group>
        ))}
      </group>
    </group>
  );
}

function PalmTree({ x, z, lean }: { x: number; z: number; lean: number }) {
  return (
    <group position={[x, 0, z]} rotation={[lean * 0.4, x * 1.3, lean * 0.5]}>
      <mesh position={[0, 1.4, 0]} castShadow>
        <cylinderGeometry args={[0.15, 0.28, 2.8, 7]} />
        <meshStandardMaterial color="#78533a" roughness={0.9} />
      </mesh>
      <mesh position={[0.18, 3.8, 0.1]} rotation={[0.08, 0, -0.14]} castShadow>
        <cylinderGeometry args={[0.11, 0.16, 2.4, 7]} />
        <meshStandardMaterial color="#6b4831" roughness={0.9} />
      </mesh>
      <group position={[0.32, 4.95, 0.18]}>
        {[0, 1, 2, 3, 4, 5].map((i) => {
          const angle = (i / 6) * Math.PI * 2;
          return (
            <group key={i} rotation={[0, angle, 0]}>
              <mesh position={[1.1, -0.12, 0]} rotation={[0, 0, -0.32]} castShadow>
                <boxGeometry args={[2.3, 0.08, 0.55]} />
                <meshStandardMaterial color="#15803d" emissive="#064e3b" emissiveIntensity={0.18} roughness={0.7} />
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
        <cylinderGeometry args={[0.06, 0.1, 5.6, 8]} />
        <meshStandardMaterial color="#334155" metalness={0.85} roughness={0.25} />
      </mesh>
      <mesh position={[0.45, 5.55, 0]}>
        <boxGeometry args={[1.0, 0.11, 0.22]} />
        <meshStandardMaterial color="#e2e8f0" metalness={0.8} roughness={0.2} />
      </mesh>
      <mesh position={[0.7, 5.44, 0]}>
        <boxGeometry args={[0.52, 0.08, 0.18]} />
        <meshStandardMaterial color="#fef08a" emissive="#fde047" emissiveIntensity={3.0} toneMapped={false} />
      </mesh>
    </group>
  );
}

function ComputePlazaLandmark() {
  const crystalRef = useRef<THREE.Mesh>(null);
  const ringRef = useRef<THREE.Mesh>(null);

  useFrame((_, delta) => {
    if (crystalRef.current) crystalRef.current.rotation.y += delta * 0.5;
    if (ringRef.current) {
      ringRef.current.rotation.z += delta * 0.3;
      ringRef.current.rotation.x = Math.PI / 2.25;
    }
  });

  return (
    <group position={[0, 0, 0]}>
      <mesh position={[0, 0.15, 0]} receiveShadow>
        <cylinderGeometry args={[6.2, 6.6, 0.3, 36]} />
        <meshStandardMaterial color="#1e293b" metalness={0.65} roughness={0.28} />
      </mesh>
      <mesh position={[0, 0.32, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[5.5, 5.95, 36]} />
        <meshStandardMaterial color="#38bdf8" emissive="#0ea5e9" emissiveIntensity={2.4} toneMapped={false} />
      </mesh>
      <Float speed={1.8} rotationIntensity={0.18} floatIntensity={0.55}>
        <mesh ref={crystalRef} position={[0, 5.2, 0]} castShadow>
          <octahedronGeometry args={[1.85, 0]} />
          <meshStandardMaterial
            color="#38bdf8"
            emissive="#0284c7"
            emissiveIntensity={2.3}
            metalness={0.88}
            roughness={0.1}
            toneMapped={false}
          />
        </mesh>
      </Float>
      <mesh ref={ringRef} position={[0, 5.0, 0]}>
        <torusGeometry args={[3.15, 0.08, 12, 48]} />
        <meshStandardMaterial color="#e879f9" emissive="#d946ef" emissiveIntensity={2.2} toneMapped={false} />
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
              <meshStandardMaterial color="#22d3ee" emissive="#06b6d4" emissiveIntensity={2.3} toneMapped={false} />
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
              <boxGeometry args={[2.7, 0.2, 1.9]} />
              <meshStandardMaterial color={s.c} emissive={s.c} emissiveIntensity={2.0} toneMapped={false} />
            </mesh>
          </group>
        ))}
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
                emissiveIntensity={1.5}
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

function PropertySignposts({ showLabels }: { showLabels: boolean }) {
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
            <mesh position={[0, 1.25, 0]}>
              <cylinderGeometry args={[0.05, 0.07, 2.5, 8]} />
              <meshStandardMaterial color="#94a3b8" metalness={0.85} roughness={0.2} />
            </mesh>
            <mesh position={[0, 2.6, 0]}>
              <octahedronGeometry args={[0.24, 0]} />
              <meshStandardMaterial
                color={owner ? owner.traits.primaryColor : "#94a3b8"}
                emissive={owner ? owner.traits.primaryColor : "#475569"}
                emissiveIntensity={2.0}
                toneMapped={false}
              />
            </mesh>
            {showLabels && (
              <Html position={[0, 3.25, 0]} center distanceFactor={34} zIndexRange={[8, 0]} style={{ pointerEvents: "none" }}>
                <div className="agent-tag" style={{ fontSize: 10 }}>
                  {p.name} · {owner ? owner.name : `${p.priceCredits}¢`}
                </div>
              </Html>
            )}
          </group>
        );
      })}
    </group>
  );
}

export function ViceCityWorld() {
  const showLabels = useEdenStore((s) => s.showLabels);
  const tex = useMemo(() => getCityTextures(), []);
  const roadTexH = useMemo(() => {
    const t = tex.asphalt.clone();
    t.needsUpdate = true;
    t.repeat.set(1, 12);
    return t;
  }, [tex]);
  const roadTexV = useMemo(() => {
    const t = tex.asphalt.clone();
    t.needsUpdate = true;
    t.repeat.set(1, 10);
    return t;
  }, [tex]);

  return (
    <group>
      {/* Main Vice Cyber City Urban Peninsula Ground (120m x 88m) */}
      <mesh position={[0, -0.05, -6]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[124, 88]} />
        <meshStandardMaterial map={tex.sidewalk} roughness={0.8} metalness={0.14} />
      </mesh>

      {/* Miami Golden Sandy Beach Strip (South Waterfront) */}
      <mesh position={[4, -0.08, 43]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[136, 20]} />
        <meshStandardMaterial map={tex.sand} roughness={0.95} metalness={0.04} />
      </mesh>

      {/* Animated Reflective Ocean */}
      <AnimatedOcean />

      {/* Asphalt Main Boulevards */}
      <mesh position={[0, 0.02, -6]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[7.4, 78]} />
        <meshStandardMaterial map={roadTexV} roughness={0.48} metalness={0.28} />
      </mesh>
      <mesh position={[0, 0.03, 4]} rotation={[-Math.PI / 2, 0, Math.PI / 2]} receiveShadow>
        <planeGeometry args={[7.4, 96]} />
        <meshStandardMaterial map={roadTexH} roughness={0.48} metalness={0.28} />
      </mesh>
      <mesh position={[0, 0.03, 28]} rotation={[-Math.PI / 2, 0, Math.PI / 2]} receiveShadow>
        <planeGeometry args={[6.4, 104]} />
        <meshStandardMaterial map={roadTexH} roughness={0.46} metalness={0.3} />
      </mesh>
      <mesh position={[0, 0.03, -20]} rotation={[-Math.PI / 2, 0, Math.PI / 2]} receiveShadow>
        <planeGeometry args={[6.4, 92]} />
        <meshStandardMaterial map={roadTexH} roughness={0.48} metalness={0.28} />
      </mesh>
      {/* East Rural Connector Highway */}
      <mesh position={[22, 0.02, 8]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[5.2, 46]} />
        <meshStandardMaterial map={roadTexV} roughness={0.55} metalness={0.22} />
      </mesh>

      {/* District Subtle Glowing Pavement Pads (Labels shown ONLY when showLabels is toggled on) */}
      {(Object.keys(WORLD_DISTRICTS) as DistrictId[]).map((id) => {
        const z = WORLD_DISTRICTS[id];
        return (
          <group key={id} position={[z.center.x, 0.04, z.center.z]}>
            <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
              <ringGeometry args={[z.radius - 0.25, z.radius, 48]} />
              <meshStandardMaterial color={z.accent} emissive={z.accent} emissiveIntensity={1.4} transparent opacity={0.65} toneMapped={false} />
            </mesh>
            {showLabels && (
              <Html position={[0, 4.2, z.radius + 0.7]} center distanceFactor={28} zIndexRange={[8, 0]} style={{ pointerEvents: "none" }}>
                <div className="agent-tag" style={{ borderColor: `${z.accent}aa`, color: z.accent }}>
                  {z.zhName}
                </div>
              </Html>
            )}
          </group>
        );
      })}

      {/* Multi-Tier Architectural Skyscrapers */}
      {SKYLINE_BUILDINGS.map((b, i) => {
        const winTex =
          b.theme === "cyan" ? tex.windowsCyan : b.theme === "pink" ? tex.windowsPink : tex.windowsAmber;
        return <ArchitecturalSkyscraper key={i} b={b} winTex={winTex} roughTex={tex.windowRoughness} />;
      })}

      {/* Miami Beachfront Palm Trees & Street Lamps */}
      {PALM_TREES.map(([x, z, lean], idx) => (
        <PalmTree key={idx} x={x} z={z} lean={lean} />
      ))}
      {STREET_LAMPS.map(([x, z], idx) => (
        <StreetLamp key={idx} x={x} z={z} />
      ))}

      {/* Ocean Pier, Luxury Yachts, Deep-Water Container Port & Twin-Pylon Ocean Bridge */}
      <MiamiPierAndMarina />
      <HarborAndOceanBridge />

      {/* Key Landmarks & Real Estate Markers */}
      <ComputePlazaLandmark />
      <DistrictLandmarks />
      <PropertySignposts showLabels={showLabels} />
    </group>
  );
}
