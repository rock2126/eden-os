import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { Html } from "@react-three/drei";
import * as THREE from "three";
import { useEdenStore } from "../store";

interface AmbientCitizen {
  id: string;
  role: "commuter" | "vendor" | "jogger" | "courier" | "farmer" | "musician" | "student";
  route: Array<[number, number]>;
  speed: number;
  phase: number;
  skin: string;
  hair: string;
  outfit: string;
  accent: string;
  bag: boolean;
  hat: boolean;
}

export const AMBIENT_CITIZEN_COUNT = 30;

const ROLE_META: Record<AmbientCitizen["role"], { label: string; icon: string }> = {
  commuter: { label: "通勤中", icon: "🚶" },
  vendor: { label: "摊位营业", icon: "🛍️" },
  jogger: { label: "晨跑中", icon: "🏃" },
  courier: { label: "配送中", icon: "📦" },
  farmer: { label: "照看农场", icon: "🌱" },
  musician: { label: "街头演出", icon: "🎵" },
  student: { label: "去上课", icon: "📚" },
};

const ROUTES: Array<Array<[number, number]>> = [
  [[-25, -8], [-12, -7], [0, -3], [12, -7], [25, -5]],
  [[-26, 4], [-16, 8], [-5, 6], [8, 8], [20, 5]],
  [[-22, 18], [-14, 16], [-4, 19], [7, 17], [17, 16]],
  [[-7, -27], [-6, -16], [-7, -6], [-4, 5], [-2, 19]],
  [[9, -28], [8, -17], [11, -6], [10, 6], [12, 19]],
  [[26, -8], [28, 2], [32, 10], [38, 14], [45, 18]],
  [[22, 20], [30, 18], [39, 13], [46, 8], [52, 13]],
  [[-32, 28], [-22, 30], [-10, 29], [2, 30], [14, 28]],
];

const ROLES: AmbientCitizen["role"][] = ["commuter", "vendor", "jogger", "courier", "farmer", "musician", "student"];
const SKINS = ["#f1c7a5", "#d99b72", "#b96f4f", "#f5d7bc", "#8e523d"];
const HAIRS = ["#171321", "#3b241b", "#7c3f20", "#d6a756", "#dbeafe", "#4c1d95"];
const OUTFITS = ["#2563eb", "#db2777", "#059669", "#ea580c", "#7c3aed", "#334155", "#b45309"];
const ACCENTS = ["#22d3ee", "#facc15", "#fb7185", "#4ade80", "#c084fc"];

function hashString(value: string): number {
  let hash = 2166136261;
  for (let i = 0; i < value.length; i++) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function seeded(value: string, index: number): number {
  return (hashString(`${value}:${index}`) % 1000) / 1000;
}

function createCitizens(): AmbientCitizen[] {
  return Array.from({ length: AMBIENT_CITIZEN_COUNT }, (_, index) => {
    const role = ROLES[index % ROLES.length];
    const route = ROUTES[index % ROUTES.length];
    const salt = `citizen-${index}`;
    return {
      id: salt,
      role,
      route,
      speed: 0.8 + seeded(salt, 1) * 0.8,
      phase: seeded(salt, 2) * 8,
      skin: SKINS[Math.floor(seeded(salt, 3) * SKINS.length)],
      hair: HAIRS[Math.floor(seeded(salt, 4) * HAIRS.length)],
      outfit: OUTFITS[Math.floor(seeded(salt, 5) * OUTFITS.length)],
      accent: ACCENTS[Math.floor(seeded(salt, 6) * ACCENTS.length)],
      bag: seeded(salt, 7) > 0.54,
      hat: role === "farmer" || role === "vendor" || seeded(salt, 8) > 0.86,
    };
  });
}

function routePosition(citizen: AmbientCitizen, elapsed: number): { x: number; z: number; yaw: number } {
  const routeLength = citizen.route.length;
  const progress = (elapsed * citizen.speed * 0.085 + citizen.phase) % routeLength;
  const segment = Math.floor(progress);
  const local = progress - segment;
  const from = citizen.route[segment];
  const to = citizen.route[(segment + 1) % routeLength];
  const x = THREE.MathUtils.lerp(from[0], to[0], local);
  const z = THREE.MathUtils.lerp(from[1], to[1], local);
  return { x, z, yaw: Math.atan2(to[0] - from[0], to[1] - from[1]) };
}

function AmbientCitizenAvatar({ citizen, index }: { citizen: AmbientCitizen; index: number }) {
  const groupRef = useRef<THREE.Group>(null);
  const leftLegRef = useRef<THREE.Group>(null);
  const rightLegRef = useRef<THREE.Group>(null);
  const leftArmRef = useRef<THREE.Group>(null);
  const rightArmRef = useRef<THREE.Group>(null);
  const bodyRef = useRef<THREE.Group>(null);
  const meta = ROLE_META[citizen.role];
  const isFeatured = index % 6 === 0;
  const showLabels = useEdenStore((s) => s.showLabels);

  useFrame(({ clock }, delta) => {
    if (!groupRef.current) return;
    const t = clock.getElapsedTime();
    const next = routePosition(citizen, t);
    const current = groupRef.current.position;
    const previousX = current.x;
    const previousZ = current.z;
    current.x = THREE.MathUtils.damp(current.x, next.x, 4.8, delta);
    current.z = THREE.MathUtils.damp(current.z, next.z, 4.8, delta);
    groupRef.current.rotation.y = THREE.MathUtils.damp(groupRef.current.rotation.y, next.yaw, 5.5, delta);

    const moving = Math.hypot(current.x - previousX, current.z - previousZ) > 0.002;
    const gait = moving ? Math.sin(t * (7 + citizen.speed * 2) + citizen.phase) : Math.sin(t * 1.8 + citizen.phase) * 0.08;
    const workingPose = citizen.role === "vendor" || citizen.role === "musician";
    if (leftLegRef.current) leftLegRef.current.rotation.x = moving ? gait * 0.52 : 0;
    if (rightLegRef.current) rightLegRef.current.rotation.x = moving ? -gait * 0.52 : 0;
    if (leftArmRef.current) leftArmRef.current.rotation.x = workingPose ? Math.sin(t * 3.5 + citizen.phase) * 0.25 - 0.35 : -gait * 0.38;
    if (rightArmRef.current) rightArmRef.current.rotation.x = workingPose ? Math.cos(t * 3.5 + citizen.phase) * 0.25 - 0.35 : gait * 0.38;
    if (bodyRef.current) {
      bodyRef.current.position.y = 0.03 + Math.abs(Math.sin(t * 7 + citizen.phase)) * (moving ? 0.035 : 0.008);
      bodyRef.current.rotation.z = Math.sin(t * 1.4 + citizen.phase) * 0.018;
    }
  });

  const initial = routePosition(citizen, citizen.phase);

  return (
    <group ref={groupRef} position={[initial.x, 0, initial.z]}>
      <mesh position={[0, 0.035, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.22, 12]} />
        <meshBasicMaterial color="#020617" transparent opacity={0.22} depthWrite={false} />
      </mesh>
      <group ref={bodyRef}>
        <group ref={leftLegRef} position={[-0.075, 0.42, 0]}>
          <mesh position={[0, -0.19, 0]} castShadow>
            <capsuleGeometry args={[0.045, 0.25, 4, 7]} />
            <meshStandardMaterial color="#182235" roughness={0.75} />
          </mesh>
        </group>
        <group ref={rightLegRef} position={[0.075, 0.42, 0]}>
          <mesh position={[0, -0.19, 0]} castShadow>
            <capsuleGeometry args={[0.045, 0.25, 4, 7]} />
            <meshStandardMaterial color="#182235" roughness={0.75} />
          </mesh>
        </group>
        <mesh position={[0, 0.62, 0]} castShadow>
          <capsuleGeometry args={[0.13, 0.28, 5, 8]} />
          <meshStandardMaterial color={citizen.outfit} roughness={0.6} />
        </mesh>
        <group ref={leftArmRef} position={[-0.16, 0.72, 0]}>
          <mesh position={[0, -0.13, 0]}>
            <capsuleGeometry args={[0.04, 0.2, 4, 7]} />
            <meshStandardMaterial color={citizen.outfit} roughness={0.62} />
          </mesh>
        </group>
        <group ref={rightArmRef} position={[0.16, 0.72, 0]}>
          <mesh position={[0, -0.13, 0]}>
            <capsuleGeometry args={[0.04, 0.2, 4, 7]} />
            <meshStandardMaterial color={citizen.outfit} roughness={0.62} />
          </mesh>
        </group>
        <group position={[0, 0.99, 0]}>
          <mesh castShadow>
            <sphereGeometry args={[0.115, 10, 10]} />
            <meshStandardMaterial color={citizen.skin} roughness={0.7} />
          </mesh>
          <mesh position={[0, 0.045, -0.015]}>
            <sphereGeometry args={[0.12, 9, 7, 0, Math.PI * 2, 0, Math.PI * 0.55]} />
            <meshStandardMaterial color={citizen.hair} roughness={0.65} />
          </mesh>
          {citizen.hat && (
            <mesh position={[0, 0.11, 0]}>
              <cylinderGeometry args={[0.15, 0.12, 0.055, 10]} />
              <meshStandardMaterial color={citizen.accent} roughness={0.45} />
            </mesh>
          )}
        </group>
        {citizen.bag && (
          <mesh position={[0.15, 0.62, -0.11]}>
            <boxGeometry args={[0.11, 0.2, 0.08]} />
            <meshStandardMaterial color={citizen.accent} roughness={0.62} />
          </mesh>
        )}
        {citizen.role === "musician" && (
          <mesh position={[0, 0.73, 0.16]} rotation={[0.35, 0, 0]}>
            <boxGeometry args={[0.16, 0.08, 0.05]} />
            <meshStandardMaterial color="#facc15" emissive="#f59e0b" emissiveIntensity={0.8} />
          </mesh>
        )}
        {citizen.role === "courier" && (
          <mesh position={[0, 0.72, 0.13]}>
            <boxGeometry args={[0.2, 0.16, 0.12]} />
            <meshStandardMaterial color="#facc15" emissive="#f59e0b" emissiveIntensity={0.5} />
          </mesh>
        )}
      </group>
      {isFeatured && showLabels && (
        <Html position={[0, 1.38, 0]} center zIndexRange={[4, 0]} style={{ pointerEvents: "none" }}>
          <div className="ambient-citizen-tag">
            <span>{meta.icon}</span>
            <span>{meta.label}</span>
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
        <SocialSignal key={agent.id} x={agent.position.x} z={agent.position.z} color={index % 2 === 0 ? "#f472b6" : "#c084fc"} />
      ))}
    </group>
  );
}

function SocialSignal({ x, z, color }: { x: number; z: number; color: string }) {
  const ref = useRef<THREE.Mesh>(null);
  useFrame(({ clock }) => {
    if (!ref.current) return;
    const t = clock.getElapsedTime();
    ref.current.position.y = 2.1 + Math.sin(t * 2.4 + x) * 0.18;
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

export function AmbientCitizenSystem() {
  const citizens = useMemo(createCitizens, []);
  return (
    <group name="ambient-citizen-life">
      {citizens.map((citizen, index) => (
        <AmbientCitizenAvatar key={citizen.id} citizen={citizen} index={index} />
      ))}
      <SocialSignals />
    </group>
  );
}
