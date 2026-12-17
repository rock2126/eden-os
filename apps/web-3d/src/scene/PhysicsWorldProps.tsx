import { useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { CuboidCollider, CylinderCollider, RigidBody, type RapierRigidBody } from "@react-three/rapier";
import type { BuiltStructureRecord } from "@eden/shared";
import * as THREE from "three";
import { useEdenStore } from "../store";
import { getCityTextures } from "./cityTextures";
import { ENTERABLE_INTERIORS, SKYLINE_BUILDINGS } from "./worldPhysics";

interface CrateSpec {
  id: string;
  pos: [number, number, number];
  size: [number, number, number];
  color: string;
  emissive?: string;
}

interface BallSpec {
  id: string;
  pos: [number, number, number];
  radius: number;
  color: string;
  emissive?: string;
}

interface BarrelSpec {
  id: string;
  pos: [number, number, number];
  color: string;
}

const PUSHABLE_CRATES: CrateSpec[] = [
  { id: "crate-1", pos: [-5.2, 0.45, 9.5], size: [0.85, 0.85, 0.85], color: "#b45309" },
  { id: "crate-2", pos: [-4.2, 0.45, 9.8], size: [0.85, 0.85, 0.85], color: "#92400e" },
  { id: "crate-3", pos: [-4.7, 1.32, 9.65], size: [0.78, 0.78, 0.78], color: "#d97706" },
  { id: "crate-4", pos: [7.6, 0.42, -6.5], size: [0.8, 0.8, 0.8], color: "#1e293b", emissive: "#38bdf8" },
  { id: "crate-5", pos: [8.5, 0.42, -6.2], size: [0.8, 0.8, 0.8], color: "#1e293b", emissive: "#22d3ee" },
  { id: "crate-6", pos: [24.2, 0.42, 13.5], size: [0.82, 0.82, 0.82], color: "#ca8a04" },
  { id: "crate-7", pos: [24.3, 0.42, 14.5], size: [0.82, 0.82, 0.82], color: "#16a34a" },
];

const BOUNCY_BALLS: BallSpec[] = [
  { id: "ball-1", pos: [-6.5, 1.2, 37.5], radius: 0.48, color: "#ec4899", emissive: "#db2777" },
  { id: "ball-2", pos: [2.5, 1.4, 38.2], radius: 0.46, color: "#38bdf8", emissive: "#0284c7" },
  { id: "ball-3", pos: [11.0, 1.2, 37.8], radius: 0.5, color: "#facc15", emissive: "#eab308" },
  { id: "ball-4", pos: [-14.0, 1.2, 38.5], radius: 0.46, color: "#34d399", emissive: "#059669" },
  { id: "ball-5", pos: [4.8, 1.2, 8.2], radius: 0.42, color: "#a855f7", emissive: "#9333ea" },
  // Inside Starlight Cafe doorway so player can kick it inside the furnished room!
  { id: "ball-6", pos: [-11.0, 0.9, 15.6], radius: 0.34, color: "#fb923c", emissive: "#ea580c" },
];

const ROLLING_BARRELS: BarrelSpec[] = [
  { id: "bar-1", pos: [38.2, 0.55, 13.5], color: "#92400e" },
  { id: "bar-2", pos: [38.3, 0.55, 14.6], color: "#78350f" },
  { id: "bar-3", pos: [-41.0, 0.55, 25.0], color: "#0284c7" },
  { id: "bar-4", pos: [-41.2, 0.55, 26.2], color: "#dc2626" },
];

function PushableCrate({ spec, woodTex, woodNormal }: { spec: CrateSpec; woodTex: THREE.CanvasTexture; woodNormal: THREE.CanvasTexture }) {
  const rbRef = useRef<RapierRigidBody>(null);
  const kickCrate = () => {
    const rb = rbRef.current;
    if (!rb) return;
    rb.applyImpulse({ x: (Math.random() - 0.5) * 4.5, y: 4.2, z: (Math.random() - 0.5) * 4.5 }, true);
    rb.applyTorqueImpulse({ x: (Math.random() - 0.5) * 1.6, y: 0.8, z: (Math.random() - 0.5) * 1.6 }, true);
  };

  return (
    <RigidBody
      ref={rbRef}
      position={spec.pos}
      colliders="cuboid"
      mass={1.4}
      restitution={0.22}
      friction={0.75}
      linearDamping={0.45}
      angularDamping={0.55}
    >
      <mesh
        castShadow
        receiveShadow
        onClick={(e) => {
          if (useEdenStore.getState().gamePhase === "playing") {
            e.stopPropagation();
            kickCrate();
          }
        }}
      >
        <boxGeometry args={spec.size} />
        <meshStandardMaterial
          map={spec.emissive ? undefined : woodTex}
          normalMap={spec.emissive ? undefined : woodNormal}
          color={spec.color}
          emissive={spec.emissive ?? "#000000"}
          emissiveIntensity={spec.emissive ? 0.55 : 0}
          roughness={spec.emissive ? 0.35 : 0.78}
          metalness={spec.emissive ? 0.55 : 0.08}
        />
      </mesh>
    </RigidBody>
  );
}

function BouncyBall({ spec }: { spec: BallSpec }) {
  const rbRef = useRef<RapierRigidBody>(null);
  const kickBall = () => {
    const rb = rbRef.current;
    if (!rb) return;
    rb.applyImpulse({ x: (Math.random() - 0.5) * 5.2, y: 5.5, z: (Math.random() - 0.5) * 5.2 }, true);
  };

  return (
    <RigidBody
      ref={rbRef}
      position={spec.pos}
      colliders="ball"
      mass={0.45}
      restitution={0.84}
      friction={0.4}
      linearDamping={0.35}
      angularDamping={0.35}
    >
      <mesh
        castShadow
        receiveShadow
        onClick={(e) => {
          if (useEdenStore.getState().gamePhase === "playing") {
            e.stopPropagation();
            kickBall();
          }
        }}
      >
        <sphereGeometry args={[spec.radius, 18, 18]} />
        <meshPhysicalMaterial
          color={spec.color}
          emissive={spec.emissive ?? "#000000"}
          emissiveIntensity={0.45}
          roughness={0.22}
          metalness={0.12}
          clearcoat={0.9}
        />
      </mesh>
    </RigidBody>
  );
}

function RollingBarrel({ spec }: { spec: BarrelSpec }) {
  const rbRef = useRef<RapierRigidBody>(null);
  const bump = () => {
    const rb = rbRef.current;
    if (!rb) return;
    rb.applyImpulse({ x: (Math.random() - 0.5) * 4.0, y: 3.4, z: (Math.random() - 0.5) * 4.0 }, true);
    rb.applyTorqueImpulse({ x: 1.5, y: 0.4, z: -1.2 }, true);
  };

  return (
    <RigidBody
      ref={rbRef}
      position={spec.pos}
      colliders={false}
      mass={1.8}
      restitution={0.32}
      friction={0.62}
      linearDamping={0.4}
      angularDamping={0.4}
    >
      <CylinderCollider args={[0.48, 0.36]} />
      <mesh
        castShadow
        receiveShadow
        onClick={(e) => {
          if (useEdenStore.getState().gamePhase === "playing") {
            e.stopPropagation();
            bump();
          }
        }}
      >
        <cylinderGeometry args={[0.36, 0.36, 0.96, 14]} />
        <meshStandardMaterial color={spec.color} roughness={0.62} metalness={0.25} />
      </mesh>
    </RigidBody>
  );
}

function FirstPersonPhysicsPusher() {
  const rbRef = useRef<RapierRigidBody>(null);
  const { camera } = useThree();

  useFrame(() => {
    const rb = rbRef.current;
    if (!rb) return;
    const st = useEdenStore.getState();
    if (st.gamePhase === "playing" && st.cameraMode === "first_person") {
      rb.setNextKinematicTranslation({
        x: camera.position.x,
        y: Math.max(0.55, camera.position.y - 0.85),
        z: camera.position.z,
      });
    } else {
      rb.setNextKinematicTranslation({ x: 0, y: -20, z: 0 });
    }
  });

  return (
    <RigidBody ref={rbRef} type="kinematicPosition" colliders={false} position={[0, -20, 0]}>
      <CuboidCollider args={[0.46, 0.82, 0.46]} />
    </RigidBody>
  );
}

/**
 * Full-World WASM Rapier Physics Shell:
 * - Wide terrain slab + Starlight Pier + Central Plaza Dais
 * - All 18 Skyscrapers + 3 Hollow Open-Door Interiors (balls & crates bounce right inside rooms!)
 * - Countryside Red Barn, Silo, Pickup Truck, Harbor Containers, and all dynamically built 3D Houses
 * - Pushable crates, rolling barrels & bouncy beach balls across City, Beach, Harbor & Eco-Farm
 */
const EMPTY_STRUCTURES: BuiltStructureRecord[] = [];

export function PhysicsWorldProps() {
  const tex = useMemo(() => getCityTextures(), []);
  const builtStructures = useEdenStore((s) => s.snapshot?.builtStructures) ?? EMPTY_STRUCTURES;

  return (
    <group>
      {/* Comprehensive Fixed World Colliders */}
      <RigidBody type="fixed" colliders={false}>
        {/* Vast Open-World Base Ground Plane (1,500m x 1,500m) */}
        <CuboidCollider args={[750, 0.5, 750]} position={[0, -0.5, 0]} />
        {/* Starlight Wooden Pier Deck */}
        <CuboidCollider args={[2.2, 0.25, 10]} position={[6, 0.35, 53]} />
        {/* Central Plaza Raised Dais */}
        <CylinderCollider args={[0.15, 6.4]} position={[0, 0.15, 0]} />
        {/* Countryside Barn, Silo, Pickup Truck & Harbor Containers */}
        <CuboidCollider args={[2.35, 2.5, 2.65]} position={[41.5, 2.5, 11.5]} />
        <CuboidCollider args={[1.1, 4.0, 1.1]} position={[44.7, 4.0, 10.3]} />
        <CuboidCollider args={[1.3, 0.9, 1.8]} position={[36.2, 0.9, 18.8]} />
        <CuboidCollider args={[3.2, 1.8, 5.8]} position={[-46.2, 1.8, 29.0]} />

        {/* All 18 Skyscrapers */}
        {SKYLINE_BUILDINGS.map((b, i) => (
          <CuboidCollider
            key={`sky-${i}`}
            args={[(b.w + 1.1) / 2, b.h / 2, (b.d + 1.1) / 2]}
            position={[b.x, b.h / 2, b.z]}
          />
        ))}

        {/* Hollow Open-Door Interior Walls (allows physics props to enter & bounce inside rooms!) */}
        {ENTERABLE_INTERIORS.map((spec) => {
          const hw = spec.w / 2;
          const hd = spec.d / 2;
          const wingW = (spec.w - spec.doorWidth) / 2;
          const hh = spec.h / 2;
          return (
            <group key={spec.id}>
              {/* Floor slab */}
              <CuboidCollider args={[hw, 0.07, hd]} position={[spec.cx, 0.07, spec.cz]} />
              {/* Back, Left, Right walls */}
              <CuboidCollider args={[hw, hh, 0.14]} position={[spec.cx, hh + 0.14, spec.cz - hd]} />
              <CuboidCollider args={[0.14, hh, hd]} position={[spec.cx - hw, hh + 0.14, spec.cz]} />
              <CuboidCollider args={[0.14, hh, hd]} position={[spec.cx + hw, hh + 0.14, spec.cz]} />
              {/* Front-left & Front-right doorway wings */}
              <CuboidCollider args={[wingW / 2, hh, 0.14]} position={[spec.cx - hw + wingW / 2, hh + 0.14, spec.cz + hd]} />
              <CuboidCollider args={[wingW / 2, hh, 0.14]} position={[spec.cx + hw - wingW / 2, hh + 0.14, spec.cz + hd]} />
            </group>
          );
        })}

        {/* Dynamically Built Custom 3D Houses */}
        {builtStructures.map((b) => (
          <CuboidCollider key={b.id} args={[2.65, 2.2, 2.35]} position={[b.posX, 2.2, b.posZ]} />
        ))}
      </RigidBody>

      <FirstPersonPhysicsPusher />

      {PUSHABLE_CRATES.map((crate) => (
        <PushableCrate key={crate.id} spec={crate} woodTex={tex.woodFloor} woodNormal={tex.woodNormal} />
      ))}

      {BOUNCY_BALLS.map((ball) => (
        <BouncyBall key={ball.id} spec={ball} />
      ))}

      {ROLLING_BARRELS.map((barrel) => (
        <RollingBarrel key={barrel.id} spec={barrel} />
      ))}
    </group>
  );
}
