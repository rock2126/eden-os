import { useEffect, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { CuboidCollider, RigidBody, type RapierRigidBody } from "@react-three/rapier";
import * as THREE from "three";
import { useEdenStore } from "../store";
import { LIVE_VEHICLES } from "./worldPhysics";

interface CarSpec {
  id: string;
  color: string;
  underglow: string;
  axis: "x" | "z";
  laneCoord: number;
  dir: 1 | -1;
  maxSpeed: number;
  startOffset: number;
  span: number;
}

const WHEEL_RADIUS = 0.26;

const TRAFFIC_CARS: CarSpec[] = [
  { id: "c1", color: "#ec4899", underglow: "#f472b6", axis: "x", laneCoord: 26.5, dir: 1, maxSpeed: 9.5, startOffset: -30, span: 78 },
  { id: "c2", color: "#06b6d4", underglow: "#22d3ee", axis: "x", laneCoord: 29.5, dir: -1, maxSpeed: 11.2, startOffset: 24, span: 78 },
  { id: "c3", color: "#f59e0b", underglow: "#fbbf24", axis: "x", laneCoord: 2.5, dir: 1, maxSpeed: 10.4, startOffset: -10, span: 80 },
  { id: "c4", color: "#8b5cf6", underglow: "#c084fc", axis: "x", laneCoord: 5.5, dir: -1, maxSpeed: 8.8, startOffset: 15, span: 80 },
  { id: "c5", color: "#10b981", underglow: "#34d399", axis: "x", laneCoord: -18.5, dir: 1, maxSpeed: 12.0, startOffset: -20, span: 78 },
  { id: "c6", color: "#ef4444", underglow: "#fb7185", axis: "x", laneCoord: -21.5, dir: -1, maxSpeed: 9.2, startOffset: 18, span: 78 },
  { id: "c7", color: "#38bdf8", underglow: "#38bdf8", axis: "z", laneCoord: -1.8, dir: 1, maxSpeed: 10.0, startOffset: -24, span: 68 },
  { id: "c8", color: "#facc15", underglow: "#fde047", axis: "z", laneCoord: 1.8, dir: -1, maxSpeed: 11.5, startOffset: 20, span: 68 },
  { id: "c9", color: "#22c55e", underglow: "#4ade80", axis: "z", laneCoord: 21.2, dir: 1, maxSpeed: 8.2, startOffset: -18, span: 62 },
  { id: "c10", color: "#fb923c", underglow: "#fdba74", axis: "z", laneCoord: 22.8, dir: -1, maxSpeed: 7.6, startOffset: 16, span: 62 },
];

/**
 * Physically-Grounded Autonomous Vehicle:
 * - Mathematically synced rotating wheels (omega = v / R)
 * - Dynamic suspension bounce + braking nose-dive pitch
 * - Collision-avoidance braking for FPS player, AI residents, and crossing vehicles at intersections
 * - Adaptive brake-light luminance surge when decelerating
 */
function CyberSportsCar({ car }: { car: CarSpec }) {
  const rootRef = useRef<THREE.Group>(null);
  const chassisRef = useRef<THREE.Group>(null);
  const rbRef = useRef<RapierRigidBody>(null);
  const brakeMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const wheelRefs = useRef<Array<THREE.Mesh | null>>([]);
  const quat = useRef(new THREE.Quaternion());
  const euler = useRef(new THREE.Euler());

  const posAlong = useRef(car.startOffset);
  const speed = useRef(car.maxSpeed * 0.7);
  const wheelSpin = useRef(0);
  // Real Hooke's-law spring-damper suspension state (heave & pitch)
  const suspY = useRef(0);
  const suspVelY = useRef(0);
  const pitchAngle = useRef(0);
  const pitchVel = useRef(0);

  useEffect(() => {
    return () => {
      LIVE_VEHICLES.delete(car.id);
    };
  }, [car.id]);

  useFrame(({ clock }, delta) => {
    if (!rootRef.current) return;
    const dt = Math.min(0.05, delta);
    const t = clock.getElapsedTime();
    const half = car.span / 2;

    const x = car.axis === "x" ? posAlong.current : car.laneCoord;
    const z = car.axis === "x" ? car.laneCoord : posAlong.current;
    const fx = car.axis === "x" ? car.dir : 0;
    const fz = car.axis === "z" ? car.dir : 0;

    // Look ahead for FPS player, AI agents, and crossing intersection vehicles
    let mustYield = false;
    const state = useEdenStore.getState();

    // 1. Yield to First-Person Human Observer crossing the street
    if (state.cameraMode === "first_person") {
      const dx = state.playerPose.x - x;
      const dz = state.playerPose.z - z;
      const ahead = dx * fx + dz * fz;
      const lateral = Math.abs(dx * -fz + dz * fx);
      if (ahead > 1.0 && ahead < 7.2 && lateral < 1.9) {
        mustYield = true;
      }
    }

    // 2. Yield to AI Residents crossing road
    if (!mustYield && state.snapshot) {
      for (const a of state.snapshot.agents) {
        if (a.status === "hibernated") continue;
        const dx = a.position.x - x;
        const dz = a.position.z - z;
        const ahead = dx * fx + dz * fz;
        const lateral = Math.abs(dx * -fz + dz * fx);
        if (ahead > 1.2 && ahead < 6.0 && lateral < 1.5) {
          mustYield = true;
          break;
        }
      }
    }

    // 3. Yield to perpendicular crossing vehicles or slower car directly ahead
    if (!mustYield) {
      for (const [otherId, other] of LIVE_VEHICLES) {
        if (otherId === car.id) continue;
        const dx = other.x - x;
        const dz = other.z - z;
        const ahead = dx * fx + dz * fz;
        const lateral = Math.abs(dx * -fz + dz * fx);
        if (ahead > 1.5 && ahead < 8.0 && lateral < 2.3) {
          // Tie-breaker by ID so two cars never deadlock at an intersection
          if (other.speed > 0.5 || car.id > otherId) {
            mustYield = true;
            break;
          }
        }
      }
    }

    // Typhoon rain slightly lowers top cruising speed (real wet-road caution)
    const isRain = state.snapshot?.cityState?.activeWeather === "typhoon";
    const targetSpeed = mustYield ? 0 : car.maxSpeed * (isRain ? 0.72 : 1.0);
    const accelRate = targetSpeed < speed.current ? 18.0 : 6.2;
    const prevSpeed = speed.current;

    if (speed.current < targetSpeed) {
      speed.current = Math.min(targetSpeed, speed.current + accelRate * dt);
    } else {
      speed.current = Math.max(targetSpeed, speed.current - accelRate * dt);
    }

    const linearAccel = (speed.current - prevSpeed) / Math.max(0.001, dt);
    const braking = mustYield || linearAccel < -2.0;

    posAlong.current += speed.current * car.dir * dt;
    if (posAlong.current > half) posAlong.current = -half;
    if (posAlong.current < -half) posAlong.current = half;

    const nx = car.axis === "x" ? posAlong.current : car.laneCoord;
    const nz = car.axis === "x" ? car.laneCoord : posAlong.current;

    LIVE_VEHICLES.set(car.id, {
      id: car.id,
      x: nx,
      z: nz,
      vx: fx * speed.current,
      vz: fz * speed.current,
      speed: speed.current,
    });

    const yaw =
      car.axis === "x" ? (car.dir === 1 ? Math.PI / 2 : -Math.PI / 2) : car.dir === 1 ? 0 : Math.PI;
    rootRef.current.position.set(nx, 0.34, nz);
    rootRef.current.rotation.y = yaw;

    // Sync WASM Rapier rigid-body chassis collider so vehicles can physically bump dynamic props
    if (rbRef.current) {
      rbRef.current.setNextKinematicTranslation({ x: nx, y: 0.45, z: nz });
      euler.current.set(0, yaw, 0);
      quat.current.setFromEuler(euler.current);
      rbRef.current.setNextKinematicRotation(quat.current);
    }

    // Hooke's-law spring-damper chassis suspension (F = -k * x - c * v)
    const roadBump = speed.current > 0.5 ? Math.sin(t * 19 + car.laneCoord * 2.1) * 0.018 : 0;
    const springK = 85;
    const dampC = 11.5;
    const heaveForce = -springK * (suspY.current - roadBump) - dampC * suspVelY.current;
    suspVelY.current += heaveForce * dt;
    suspY.current += suspVelY.current * dt;

    const targetPitch = braking ? 0.052 : linearAccel > 1.5 ? -0.032 : 0;
    const pitchForce = -95 * (pitchAngle.current - targetPitch) - 12 * pitchVel.current;
    pitchVel.current += pitchForce * dt;
    pitchAngle.current += pitchVel.current * dt;

    if (chassisRef.current) {
      chassisRef.current.position.y = suspY.current;
      chassisRef.current.rotation.x = pitchAngle.current;
    }

    // Real angular wheel spin: dTheta = (v * dt) / R
    wheelSpin.current += (speed.current * dt) / WHEEL_RADIUS;
    for (const w of wheelRefs.current) {
      if (w) w.rotation.x = wheelSpin.current;
    }

    // Brake light glow flare when yielding
    if (brakeMatRef.current) {
      brakeMatRef.current.emissiveIntensity = braking ? 7.5 : 3.2;
    }
  });

  return (
    <>
      <RigidBody ref={rbRef} type="kinematicPosition" colliders={false} position={[0, -10, 0]}>
        <CuboidCollider args={[0.76, 0.38, 1.65]} />
      </RigidBody>
      <group ref={rootRef}>
      <group ref={chassisRef}>
        {/* Sleek low-slung supercar chassis */}
        <mesh position={[0, 0.16, 0]} castShadow>
          <boxGeometry args={[1.45, 0.42, 3.2]} />
          <meshPhysicalMaterial
            color={car.color}
            metalness={0.78}
            roughness={0.16}
            clearcoat={0.9}
            clearcoatRoughness={0.1}
          />
        </mesh>
        {/* Tinted aerodynamic cabin */}
        <mesh position={[0, 0.48, -0.15]} castShadow>
          <boxGeometry args={[1.18, 0.34, 1.55]} />
          <meshPhysicalMaterial color="#0f172a" metalness={0.92} roughness={0.08} clearcoat={1} />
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
        {/* Dynamic Brake Taillight Bar */}
        <mesh position={[0, 0.2, -1.62]}>
          <boxGeometry args={[1.32, 0.11, 0.06]} />
          <meshStandardMaterial
            ref={brakeMatRef}
            color="#ef4444"
            emissive="#ff1e42"
            emissiveIntensity={3.2}
            toneMapped={false}
          />
        </mesh>
        {/* Underglow neon strip */}
        <mesh position={[0, -0.06, 0]}>
          <boxGeometry args={[1.25, 0.05, 2.6]} />
          <meshStandardMaterial color={car.underglow} emissive={car.underglow} emissiveIntensity={2.3} toneMapped={false} />
        </mesh>
      </group>

      {/* 4 Physically Rotating Wheels */}
      {(
        [
          [-0.72, -0.04, 0.95],
          [0.72, -0.04, 0.95],
          [-0.72, -0.04, -0.95],
          [0.72, -0.04, -0.95],
        ] as const
      ).map(([wx, wy, wz], idx) => (
        <group key={idx} position={[wx, wy, wz]}>
          <mesh
            ref={(el) => {
              wheelRefs.current[idx] = el;
            }}
          >
            <mesh rotation={[0, 0, Math.PI / 2]}>
              <cylinderGeometry args={[WHEEL_RADIUS, WHEEL_RADIUS, 0.22, 14]} />
              <meshStandardMaterial color="#111827" roughness={0.85} />
            </mesh>
            {/* Rim spoke accent so real rotation is visibly crisp */}
            <mesh position={[wx < 0 ? -0.115 : 0.115, 0, 0]}>
              <boxGeometry args={[0.02, 0.34, 0.06]} />
              <meshStandardMaterial color="#cbd5e1" metalness={0.9} roughness={0.2} />
            </mesh>
          </mesh>
        </group>
      ))}
      </group>
    </>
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
