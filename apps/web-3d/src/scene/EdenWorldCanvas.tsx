import { useMemo, useRef, type ComponentRef } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Line, OrbitControls, Sky, Stars } from "@react-three/drei";
import { Bloom, EffectComposer } from "@react-three/postprocessing";
import * as THREE from "three";
import { useEdenStore } from "../store";
import { ViceCityWorld } from "./ViceCityWorld";
import { TrafficSystem } from "./TrafficSystem";
import { AgentAvatar } from "./AgentAvatar";
import { ParticleEffects } from "./ParticleEffects";
import { WeatherEffects } from "./WeatherEffects";
import { EcoFarmAndBuilds3D } from "./EcoFarmAndBuilds3D";
import { FirstPersonController } from "./FirstPersonController";

function OrbitAndFollowController() {
  const controlsRef = useRef<ComponentRef<typeof OrbitControls>>(null);
  const { camera } = useThree();
  const snapshot = useEdenStore((s) => s.snapshot);
  const selectedAgentId = useEdenStore((s) => s.selectedAgentId);
  const cameraMode = useEdenStore((s) => s.cameraMode);
  const prevMode = useRef(cameraMode);
  const resettingOverview = useRef(false);

  const desiredTarget = useMemo(() => new THREE.Vector3(0, 2, 0), []);
  const desiredCam = useMemo(() => new THREE.Vector3(26, 22, 40), []);

  useFrame((_, delta) => {
    if (cameraMode === "first_person" || !controlsRef.current) return;

    if (prevMode.current !== "orbit" && cameraMode === "orbit") {
      resettingOverview.current = true;
    }
    prevMode.current = cameraMode;

    if (cameraMode === "follow" && selectedAgentId && snapshot) {
      resettingOverview.current = false;
      const targetAgent = snapshot.agents.find((a) => a.id === selectedAgentId);
      if (targetAgent) {
        desiredTarget.set(targetAgent.position.x, 1.5, targetAgent.position.z);
        desiredCam.set(targetAgent.position.x + 6.5, 4.8, targetAgent.position.z + 8.5);
        controlsRef.current.target.lerp(desiredTarget, Math.min(1, delta * 3));
        camera.position.lerp(desiredCam, Math.min(1, delta * 2.6));
        controlsRef.current.update();
      }
    } else if (resettingOverview.current) {
      desiredTarget.set(0, 2, 0);
      desiredCam.set(26, 22, 40);
      controlsRef.current.target.lerp(desiredTarget, Math.min(1, delta * 3.5));
      camera.position.lerp(desiredCam, Math.min(1, delta * 3));
      controlsRef.current.update();
      if (camera.position.distanceTo(desiredCam) < 0.8) {
        resettingOverview.current = false;
      }
    }
  });

  if (cameraMode === "first_person") return null;

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      enableDamping
      dampingFactor={0.07}
      minDistance={6}
      maxDistance={105}
      maxPolarAngle={Math.PI / 2.06}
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

        return <Line key={evt.id} points={points} color={color} lineWidth={2.2} transparent opacity={0.8} />;
      })}
    </group>
  );
}

function getAtmosphere(mode: "auto" | "day" | "sunset" | "night", worldHour: number) {
  const effective =
    mode !== "auto"
      ? mode
      : worldHour >= 7 && worldHour < 16
        ? "day"
        : worldHour >= 16 && worldHour < 20
          ? "sunset"
          : "night";

  if (effective === "day") {
    return {
      effective,
      bg: "#38bdf8",
      fog: "#7dd3fc",
      ambient: 0.95,
      hemiSky: "#bae6fd",
      hemiGround: "#334155",
      sunColor: "#fffbeb",
      sunIntensity: 1.9,
      sunPos: [45, 58, 35] as [number, number, number],
      bloomIntensity: 0.35,
    };
  }
  if (effective === "sunset") {
    return {
      effective,
      bg: "#2a123d",
      fog: "#4c1d4f",
      ambient: 0.68,
      hemiSky: "#f472b6",
      hemiGround: "#1e1b4b",
      sunColor: "#fb923c",
      sunIntensity: 1.85,
      sunPos: [-60, 14, 70] as [number, number, number],
      bloomIntensity: 0.68,
    };
  }
  return {
    effective,
    bg: "#05091a",
    fog: "#0b1126",
    ambient: 0.52,
    hemiSky: "#38bdf8",
    hemiGround: "#0f172a",
    sunColor: "#93c5fd",
    sunIntensity: 0.85,
    sunPos: [30, 42, -30] as [number, number, number],
    bloomIntensity: 0.82,
  };
}

export function EdenWorldCanvas() {
  const snapshot = useEdenStore((s) => s.snapshot);
  const agents = snapshot?.agents ?? [];
  const worldHour = snapshot?.stats.worldTimeHour ?? 18;
  const activeWeather = snapshot?.cityState?.activeWeather ?? "clear";
  const dayNightMode = useEdenStore((s) => s.dayNightMode);
  const selectedAgentId = useEdenStore((s) => s.selectedAgentId);
  const selectAgent = useEdenStore((s) => s.selectAgent);

  const baseAtmo = getAtmosphere(dayNightMode, worldHour);
  const atmo =
    activeWeather === "typhoon"
      ? { ...baseAtmo, bg: "#0c192c", fog: "#1e293b", sunIntensity: 0.45, ambient: 0.42 }
      : activeWeather === "love_festival"
        ? { ...baseAtmo, fog: "#5b1a54", bloomIntensity: Math.max(baseAtmo.bloomIntensity, 0.85) }
        : baseAtmo;

  return (
    <Canvas
      shadows
      dpr={[1, 2]}
      gl={{
        antialias: true,
        toneMapping: THREE.ACESFilmicToneMapping,
        toneMappingExposure: 1.12,
      }}
      camera={{ position: [26, 22, 40], fov: 50, near: 0.25, far: 380 }}
      style={{ width: "100%", height: "100%" }}
      onPointerMissed={() => {
        if (useEdenStore.getState().cameraMode !== "first_person") {
          selectAgent(null, false);
        }
      }}
    >
      <color attach="background" args={[atmo.bg]} />
      <fog attach="fog" args={[atmo.fog, 68, 220]} />

      {atmo.effective !== "night" && (
        <Sky
          distance={350}
          sunPosition={atmo.sunPos}
          inclination={atmo.effective === "sunset" ? 0.49 : 0.6}
          azimuth={0.25}
          turbidity={atmo.effective === "sunset" ? 10 : 4}
          rayleigh={atmo.effective === "sunset" ? 3.2 : 1.2}
        />
      )}

      {atmo.effective !== "day" && (
        <Stars radius={125} depth={55} count={2600} factor={3.6} saturation={0.35} fade speed={0.6} />
      )}

      <ambientLight intensity={atmo.ambient} color="#e2e8f0" />
      <hemisphereLight args={[atmo.hemiSky, atmo.hemiGround, 0.72]} />
      <directionalLight
        position={atmo.sunPos}
        intensity={atmo.sunIntensity}
        color={atmo.sunColor}
        castShadow
        shadow-mapSize-width={1024}
        shadow-mapSize-height={1024}
        shadow-camera-left={-55}
        shadow-camera-right={55}
        shadow-camera-top={55}
        shadow-camera-bottom={-55}
      />
      <pointLight position={[0, 12, 0]} intensity={2.4} distance={50} color="#38bdf8" />
      <pointLight position={[-16, 10, 16]} intensity={2.0} distance={40} color="#f472b6" />
      <pointLight position={[18, 10, -12]} intensity={1.8} distance={40} color="#22d3ee" />

      <ViceCityWorld />
      <EcoFarmAndBuilds3D />
      <TrafficSystem />
      <EventBeams />
      <ParticleEffects />
      <WeatherEffects />

      {agents.map((agent) => (
        <AgentAvatar
          key={agent.id}
          agent={agent}
          isSelected={agent.id === selectedAgentId}
          onSelect={(id) => selectAgent(id, true)}
        />
      ))}

      <OrbitAndFollowController />
      <FirstPersonController />

      <EffectComposer multisampling={0}>
        <Bloom mipmapBlur intensity={atmo.bloomIntensity} luminanceThreshold={1.08} />
      </EffectComposer>
    </Canvas>
  );
}
