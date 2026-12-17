import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { useEdenStore } from "../store";
import { getWindForce } from "./worldPhysics";

interface DropSeed {
  x: number;
  y: number;
  z: number;
  speed: number;
  drift: number;
  phase: number;
}

const PARTICLE_COUNT = 320;

export function WeatherEffects() {
  const snapshot = useEdenStore((s) => s.snapshot);
  const weather = snapshot?.cityState?.activeWeather ?? "clear";

  const meshRef = useRef<THREE.InstancedMesh>(null);
  const lightningRef = useRef<THREE.PointLight>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);

  const seeds = useMemo<DropSeed[]>(() => {
    const arr: DropSeed[] = [];
    for (let i = 0; i < PARTICLE_COUNT; i++) {
      const s1 = Math.sin(i * 12.9898) * 43758.5453;
      const s2 = Math.sin(i * 78.233) * 19341.231;
      const s3 = Math.sin(i * 39.117) * 84321.11;
      const r1 = s1 - Math.floor(s1);
      const r2 = s2 - Math.floor(s2);
      const r3 = s3 - Math.floor(s3);
      arr.push({
        x: (r1 - 0.5) * 110,
        y: r2 * 44 + 2,
        z: (r3 - 0.5) * 110,
        speed: 0.7 + (i % 7) * 0.14,
        drift: ((i % 5) - 2) * 0.45,
        phase: i * 0.37,
      });
    }
    return arr;
  }, []);

  useFrame((state, delta) => {
    if (!meshRef.current || weather === "clear") return;
    const t = state.clock.elapsedTime;
    const dt = Math.min(delta, 0.05);

    const wind = getWindForce(t, weather);

    for (let i = 0; i < PARTICLE_COUNT; i++) {
      const p = seeds[i];
      if (weather === "typhoon") {
        p.y -= p.speed * 36 * dt;
        p.x += wind.vx * 0.55 * dt;
        p.z += wind.vz * 0.55 * dt;
        if (p.y < 0.2) {
          p.y = 42 + (i % 8);
          p.x = ((i * 17.3) % 110) - 55;
          p.z = ((i * 29.1) % 110) - 55;
        }
        dummy.position.set(p.x, p.y, p.z);
        dummy.rotation.set(wind.vz * 0.015, 0, -wind.vx * 0.018);
        dummy.scale.set(0.055, 1.55, 0.055);
      } else if (weather === "love_festival") {
        p.y -= p.speed * 2.4 * dt;
        if (p.y < 0.4) p.y = 36 + (i % 10);
        const swayX = p.x + Math.sin(t * 1.4 + p.phase) * 2.2;
        const swayZ = p.z + Math.cos(t * 1.1 + p.phase) * 2.2;
        dummy.position.set(swayX, p.y, swayZ);
        dummy.rotation.set(t + p.phase, t * 0.7, p.phase);
        dummy.scale.set(0.28, 0.08, 0.28);
      } else {
        // bull_market: rising golden compute sparks
        p.y += p.speed * 4.5 * dt;
        if (p.y > 42) p.y = 1.0 + (i % 4);
        dummy.position.set(p.x + Math.sin(t + p.phase) * 0.8, p.y, p.z);
        dummy.rotation.set(0, t * 2 + p.phase, 0);
        dummy.scale.set(0.16, 0.42, 0.16);
      }
      dummy.updateMatrix();
      meshRef.current.setMatrixAt(i, dummy.matrix);
    }
    meshRef.current.instanceMatrix.needsUpdate = true;

    if (lightningRef.current) {
      if (weather === "typhoon") {
        const pulse = Math.sin(t * 2.3) * Math.sin(t * 13.7);
        lightningRef.current.intensity = pulse > 0.94 ? 14 : 0;
      } else {
        lightningRef.current.intensity = 0;
      }
    }
  });

  if (weather === "clear") return null;

  const color =
    weather === "typhoon"
      ? "#67e8f9"
      : weather === "love_festival"
        ? "#f472b6"
        : "#facc15";

  return (
    <group>
      <instancedMesh ref={meshRef} args={[undefined, undefined, PARTICLE_COUNT]} frustumCulled={false}>
        <boxGeometry args={[1, 1, 1]} />
        <meshBasicMaterial color={color} transparent opacity={weather === "typhoon" ? 0.58 : 0.82} />
      </instancedMesh>
      {weather === "typhoon" && (
        <pointLight ref={lightningRef} position={[10, 42, -12]} color="#bae6fd" intensity={0} distance={180} />
      )}
    </group>
  );
}
