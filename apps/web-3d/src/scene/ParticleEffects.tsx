import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { useEdenStore } from "../store";

/**
 * Renders 3D celebratory & social particle effects driven by recent world events:
 * - tip / bounty_done : rising golden coin aura rings
 * - romance           : pulsing pink heart rings
 * - birth             : towering purple DNA double-helix beacon pillar
 * - browse            : cyan orbital radar ring
 */
export function ParticleEffects() {
  const snapshot = useEdenStore((s) => s.showLabels && s.cameraMode==="orbit" ? s.snapshot : null);
  const activeEffects = useMemo(() => (snapshot?.recentEvents ?? []).slice(0, 8), [snapshot]);

  return (
    <group>
      {activeEffects.map((evt) => {
        if (evt.type === "birth") {
          return <BirthHelixPillar key={evt.id} x={evt.position.x} z={evt.position.z} />;
        }
        if (evt.type === "tip" || evt.type === "bounty_done") {
          return <GoldCoinShower key={evt.id} x={evt.position.x} z={evt.position.z} />;
        }
        if (evt.type === "romance") {
          return <RomancePulseRing key={evt.id} x={evt.position.x} z={evt.position.z} />;
        }
        if (evt.type === "browse") {
          return <BrowserRadarRing key={evt.id} x={evt.position.x} z={evt.position.z} />;
        }
        return null;
      })}
    </group>
  );
}

function BirthHelixPillar({ x, z }: { x: number; z: number }) {
  const groupRef = useRef<THREE.Group>(null);
  const beads = useMemo(() => Array.from({ length: 14 }, (_, i) => i), []);

  useFrame(({ clock }) => {
    if (groupRef.current) {
      groupRef.current.rotation.y = clock.getElapsedTime() * 1.4;
    }
  });

  return (
    <group ref={groupRef} position={[x, 0, z]}>
      <mesh position={[0, 4.5, 0]}>
        <cylinderGeometry args={[0.25, 0.9, 9, 12, 1, true]} />
        <meshStandardMaterial
          color="#e879f9"
          emissive="#d946ef"
          emissiveIntensity={1.6}
          transparent
          opacity={0.22}
          side={THREE.DoubleSide}
        />
      </mesh>
      {beads.map((i) => {
        const y = 0.6 + i * 0.55;
        const a = i * 0.65;
        return (
          <group key={i}>
            <mesh position={[Math.cos(a) * 0.85, y, Math.sin(a) * 0.85]}>
              <sphereGeometry args={[0.13, 8, 8]} />
              <meshStandardMaterial color="#f0abfc" emissive="#e879f9" emissiveIntensity={2.2} />
            </mesh>
            <mesh position={[Math.cos(a + Math.PI) * 0.85, y, Math.sin(a + Math.PI) * 0.85]}>
              <sphereGeometry args={[0.13, 8, 8]} />
              <meshStandardMaterial color="#38bdf8" emissive="#22d3ee" emissiveIntensity={2.2} />
            </mesh>
          </group>
        );
      })}
    </group>
  );
}

function GoldCoinShower({ x, z }: { x: number; z: number }) {
  const groupRef = useRef<THREE.Group>(null);
  const coins = useMemo(
    () =>
      Array.from({ length: 8 }, (_, i) => ({
        angle: (i / 8) * Math.PI * 2,
        radius: 0.7 + (i % 3) * 0.35,
        phase: i * 0.55,
      })),
    []
  );

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    if (!groupRef.current) return;
    groupRef.current.children.forEach((child, idx) => {
      const c = coins[idx];
      if (!c) return;
      const y = ((t * 1.4 + c.phase) % 3.4) + 0.6;
      child.position.set(
        Math.cos(c.angle + t * 0.9) * c.radius,
        y,
        Math.sin(c.angle + t * 0.9) * c.radius
      );
      child.rotation.y = t * 4;
    });
  });

  return (
    <group ref={groupRef} position={[x, 0, z]}>
      {coins.map((_, idx) => (
        <mesh key={idx}>
          <cylinderGeometry args={[0.16, 0.16, 0.05, 10]} />
          <meshStandardMaterial color="#facc15" emissive="#eab308" emissiveIntensity={2.1} metalness={0.8} roughness={0.2} />
        </mesh>
      ))}
    </group>
  );
}

function RomancePulseRing({ x, z }: { x: number; z: number }) {
  const ringRef = useRef<THREE.Mesh>(null);
  useFrame(({ clock }) => {
    if (!ringRef.current) return;
    const t = clock.getElapsedTime() * 1.6;
    const s = 0.8 + ((t % 1.4) / 1.4) * 1.8;
    ringRef.current.scale.set(s, s, 1);
    ringRef.current.position.y = 0.5 + (t % 1.4) * 1.8;
  });

  return (
    <mesh ref={ringRef} position={[x, 1.2, z]} rotation={[Math.PI / 2, 0, 0]}>
      <torusGeometry args={[0.9, 0.06, 8, 24]} />
      <meshStandardMaterial color="#f472b6" emissive="#ec4899" emissiveIntensity={2.2} transparent opacity={0.75} />
    </mesh>
  );
}

function BrowserRadarRing({ x, z }: { x: number; z: number }) {
  const ringRef = useRef<THREE.Mesh>(null);
  useFrame(({ clock }) => {
    if (!ringRef.current) return;
    const t = clock.getElapsedTime() * 2;
    ringRef.current.rotation.z = t;
    const s = 1 + Math.sin(t) * 0.25;
    ringRef.current.scale.set(s, s, 1);
  });

  return (
    <mesh ref={ringRef} position={[x, 2.2, z]} rotation={[Math.PI / 2, 0, 0]}>
      <torusGeometry args={[1.1, 0.045, 6, 6]} />
      <meshStandardMaterial color="#22d3ee" emissive="#06b6d4" emissiveIntensity={2.0} transparent opacity={0.7} />
    </mesh>
  );
}
