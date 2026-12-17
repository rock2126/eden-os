import { useMemo, useRef, type ComponentRef } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { OrbitControls, Stars, Line } from "@react-three/drei";
import * as THREE from "three";
import { useEdenStore } from "../store";
import { FloatingIslands } from "./FloatingIslands";
import { AgentAvatar } from "./AgentAvatar";
import { ParticleEffects } from "./ParticleEffects";

function CameraController() {
  const controlsRef = useRef<ComponentRef<typeof OrbitControls>>(null);
  const { camera } = useThree();
  const snapshot = useEdenStore((s) => s.snapshot);
  const selectedAgentId = useEdenStore((s) => s.selectedAgentId);
  const followCamera = useEdenStore((s) => s.followCamera);
  const prevFollow = useRef(followCamera);
  const resettingOverview = useRef(false);

  const desiredTarget = useMemo(() => new THREE.Vector3(0, 1, 0), []);
  const desiredCam = useMemo(() => new THREE.Vector3(28, 26, 36), []);

  useFrame((_, delta) => {
    if (!controlsRef.current) return;

    if (prevFollow.current && !followCamera) {
      resettingOverview.current = true;
    }
    prevFollow.current = followCamera;

    if (followCamera && selectedAgentId && snapshot) {
      resettingOverview.current = false;
      const targetAgent = snapshot.agents.find((a) => a.id === selectedAgentId);
      if (targetAgent) {
        desiredTarget.set(targetAgent.position.x, 1.5, targetAgent.position.z);
        desiredCam.set(targetAgent.position.x + 8.5, 7.5, targetAgent.position.z + 10.5);
        controlsRef.current.target.lerp(desiredTarget, Math.min(1, delta * 3));
        camera.position.lerp(desiredCam, Math.min(1, delta * 2.5));
        controlsRef.current.update();
      }
    } else if (resettingOverview.current) {
      desiredTarget.set(0, 1, 0);
      desiredCam.set(28, 26, 36);
      controlsRef.current.target.lerp(desiredTarget, Math.min(1, delta * 3.5));
      camera.position.lerp(desiredCam, Math.min(1, delta * 3));
      controlsRef.current.update();
      if (camera.position.distanceTo(desiredCam) < 0.6) {
        resettingOverview.current = false;
      }
    }
  });

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      enableDamping
      dampingFactor={0.07}
      minDistance={8}
      maxDistance={85}
      maxPolarAngle={Math.PI / 2.1}
    />
  );
}

function EventBeams() {
  const snapshot = useEdenStore((s) => s.snapshot);
  const events = snapshot?.recentEvents ?? [];
  const beamEvents = events.slice(0, 6).filter((e) => e.targetPosition);

  return (
    <group>
      {beamEvents.map((evt) => {
        const start = new THREE.Vector3(evt.position.x, 2.2, evt.position.z);
        const end = new THREE.Vector3(evt.targetPosition!.x, 2.2, evt.targetPosition!.z);
        const mid = start.clone().add(end).multiplyScalar(0.5);
        mid.y += 4.5;
        const curve = new THREE.QuadraticBezierCurve3(start, mid, end);
        const points = curve.getPoints(18);
        const color =
          evt.type === "romance" || evt.type === "birth"
            ? "#f472b6"
            : evt.type === "trade"
              ? "#facc15"
              : "#38bdf8";

        return <Line key={evt.id} points={points} color={color} lineWidth={2.2} transparent opacity={0.75} />;
      })}
    </group>
  );
}

function getSkyTheme(mode: "auto" | "day" | "sunset" | "night", worldHour: number) {
  const effective =
    mode !== "auto"
      ? mode
      : worldHour >= 7 && worldHour < 16
        ? "day"
        : worldHour >= 16 && worldHour < 20
          ? "sunset"
          : "night";

  if (effective === "day") {
    return { bg: "#0f2247", fog: "#0f2247", ambient: 0.92, sunColor: "#fef9c3", sunPos: [26, 42, 22] as [number, number, number] };
  }
  if (effective === "sunset") {
    return { bg: "#1c1238", fog: "#1c1238", ambient: 0.72, sunColor: "#fda4af", sunPos: [-28, 18, 24] as [number, number, number] };
  }
  return { bg: "#050816", fog: "#050816", ambient: 0.58, sunColor: "#cbd5e1", sunPos: [22, 36, 18] as [number, number, number] };
}

export function EdenWorldCanvas() {
  const snapshot = useEdenStore((s) => s.snapshot);
  const agents = snapshot?.agents ?? [];
  const worldHour = snapshot?.stats.worldTimeHour ?? 22;
  const dayNightMode = useEdenStore((s) => s.dayNightMode);
  const selectedAgentId = useEdenStore((s) => s.selectedAgentId);
  const selectAgent = useEdenStore((s) => s.selectAgent);

  const sky = getSkyTheme(dayNightMode, worldHour);

  return (
    <Canvas
      shadows
      camera={{ position: [28, 26, 36], fov: 46, near: 0.5, far: 300 }}
      style={{ width: "100%", height: "100%" }}
      onPointerMissed={() => selectAgent(null, false)}
    >
      <color attach="background" args={[sky.bg]} />
      <fog attach="fog" args={[sky.fog, 55, 145]} />

      <ambientLight intensity={sky.ambient} color="#cbd5e1" />
      <directionalLight position={sky.sunPos} intensity={1.4} color={sky.sunColor} castShadow />
      <pointLight position={[0, 12, 0]} intensity={2.2} distance={48} color="#38bdf8" />
      <pointLight position={[-16, 8, 16]} intensity={1.6} distance={32} color="#f472b6" />
      <pointLight position={[18, 8, -12]} intensity={1.5} distance={32} color="#22d3ee" />

      <Stars radius={95} depth={45} count={2600} factor={3.5} saturation={0.3} fade speed={0.8} />

      <FloatingIslands />
      <EventBeams />
      <ParticleEffects />

      {agents.map((agent) => (
        <AgentAvatar
          key={agent.id}
          agent={agent}
          isSelected={agent.id === selectedAgentId}
          onSelect={(id) => selectAgent(id, true)}
        />
      ))}

      <CameraController />
    </Canvas>
  );
}
