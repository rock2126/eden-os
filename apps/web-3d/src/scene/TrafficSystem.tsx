import { useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";

interface CarSpec {
  id: string;
  color: string;
  underglow: string;
  axis: "x" | "z";
  laneCoord: number;
  dir: 1 | -1;
  speed: number;
  startOffset: number;
  span: number;
}

const TRAFFIC_CARS: CarSpec[] = [
  { id: "c1", color: "#ec4899", underglow: "#f472b6", axis: "x", laneCoord: 26.5, dir: 1, speed: 9.5, startOffset: -30, span: 78 },
  { id: "c2", color: "#06b6d4", underglow: "#22d3ee", axis: "x", laneCoord: 29.5, dir: -1, speed: 11.2, startOffset: 24, span: 78 },
  { id: "c3", color: "#f59e0b", underglow: "#fbbf24", axis: "x", laneCoord: 2.5, dir: 1, speed: 10.4, startOffset: -10, span: 80 },
  { id: "c4", color: "#8b5cf6", underglow: "#c084fc", axis: "x", laneCoord: 5.5, dir: -1, speed: 8.8, startOffset: 15, span: 80 },
  { id: "c5", color: "#10b981", underglow: "#34d399", axis: "x", laneCoord: -18.5, dir: 1, speed: 12.0, startOffset: -20, span: 78 },
  { id: "c6", color: "#ef4444", underglow: "#fb7185", axis: "x", laneCoord: -21.5, dir: -1, speed: 9.2, startOffset: 18, span: 78 },
  { id: "c7", color: "#38bdf8", underglow: "#38bdf8", axis: "z", laneCoord: -1.8, dir: 1, speed: 10.0, startOffset: -24, span: 68 },
  { id: "c8", color: "#facc15", underglow: "#fde047", axis: "z", laneCoord: 1.8, dir: -1, speed: 11.5, startOffset: 20, span: 68 },
  // Countryside <-> City Commuter Vehicles (connecting Downtown CBD and East Eco-Village)
  { id: "c9", color: "#22c55e", underglow: "#4ade80", axis: "z", laneCoord: 21.2, dir: 1, speed: 8.2, startOffset: -18, span: 62 },
  { id: "c10", color: "#fb923c", underglow: "#fdba74", axis: "z", laneCoord: 22.8, dir: -1, speed: 7.6, startOffset: 16, span: 62 },
];

function CyberSportsCar({ car }: { car: CarSpec }) {
  const ref = useRef<THREE.Group>(null);

  useFrame(({ clock }) => {
    if (!ref.current) return;
    const t = clock.getElapsedTime();
    const half = car.span / 2;
    const raw = (car.startOffset + t * car.speed * car.dir + half * 100) % car.span;
    const pos = raw - half;

    if (car.axis === "x") {
      ref.current.position.set(pos, 0.36, car.laneCoord);
      ref.current.rotation.y = car.dir === 1 ? Math.PI / 2 : -Math.PI / 2;
    } else {
      ref.current.position.set(car.laneCoord, 0.36, pos);
      ref.current.rotation.y = car.dir === 1 ? 0 : Math.PI;
    }
  });

  return (
    <group ref={ref}>
      {/* Sleek low-slung supercar chassis */}
      <mesh position={[0, 0.16, 0]} castShadow>
        <boxGeometry args={[1.45, 0.42, 3.2]} />
        <meshStandardMaterial color={car.color} metalness={0.82} roughness={0.18} />
      </mesh>
      {/* Tinted aerodynamic cabin */}
      <mesh position={[0, 0.48, -0.15]} castShadow>
        <boxGeometry args={[1.18, 0.34, 1.55]} />
        <meshStandardMaterial color="#0f172a" metalness={0.95} roughness={0.08} />
      </mesh>
      {/* Bright white headlights */}
      <mesh position={[-0.45, 0.18, 1.62]}>
        <boxGeometry args={[0.32, 0.12, 0.06]} />
        <meshStandardMaterial color="#ffffff" emissive="#fef9c3" emissiveIntensity={4.0} toneMapped={false} />
      </mesh>
      <mesh position={[0.45, 0.18, 1.62]}>
        <boxGeometry args={[0.32, 0.12, 0.06]} />
        <meshStandardMaterial color="#ffffff" emissive="#fef9c3" emissiveIntensity={4.0} toneMapped={false} />
      </mesh>
      {/* Full-width GTA cyber neon taillight bar */}
      <mesh position={[0, 0.2, -1.62]}>
        <boxGeometry args={[1.32, 0.11, 0.06]} />
        <meshStandardMaterial color="#ef4444" emissive="#ff1e42" emissiveIntensity={4.2} toneMapped={false} />
      </mesh>
      {/* Underglow neon strip */}
      <mesh position={[0, -0.06, 0]}>
        <boxGeometry args={[1.25, 0.05, 2.6]} />
        <meshStandardMaterial color={car.underglow} emissive={car.underglow} emissiveIntensity={2.5} toneMapped={false} />
      </mesh>
      {/* 4 Wheels */}
      {[
        [-0.72, -0.04, 0.95],
        [0.72, -0.04, 0.95],
        [-0.72, -0.04, -0.95],
        [0.72, -0.04, -0.95],
      ].map(([wx, wy, wz], idx) => (
        <mesh key={idx} position={[wx, wy, wz]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.26, 0.26, 0.2, 12]} />
          <meshStandardMaterial color="#111827" roughness={0.85} />
        </mesh>
      ))}
    </group>
  );
}

export function TrafficSystem() {
  return (
    <group>
      {TRAFFIC_CARS.map((car) => (
        <CyberSportsCar key={car.id} car={car} />
      ))}
    </group>
  );
}
