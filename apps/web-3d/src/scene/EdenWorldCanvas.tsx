import { useEffect, useMemo, useRef, useState, type ComponentRef } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import {
  AdaptiveDpr,
  AdaptiveEvents,
  Environment,
  Lightformer,
  Line,
  OrbitControls,
  PerformanceMonitor,
  Sky,
  Stars,
} from "@react-three/drei";
import { Bloom, EffectComposer, Vignette } from "@react-three/postprocessing";
import * as THREE from "three";
import { CAMERA_PRESETS, useEdenStore } from "../store";
import { ViceCityWorld } from "./ViceCityWorld";
import { EcoFarmAndBuilds3D } from "./EcoFarmAndBuilds3D";
import { TrafficSystem } from "./TrafficSystem";
import { AgentAvatar } from "./AgentAvatar";
import { ParticleEffects } from "./ParticleEffects";
import { WeatherEffects } from "./WeatherEffects";
import { FirstPersonController } from "./FirstPersonController";
import { AmbientCitizenSystem } from "./AmbientCitizenSystem";

function OrbitAndFollowController() {
  const controlsRef = useRef<ComponentRef<typeof OrbitControls>>(null);
  const { camera } = useThree();
  const snapshot = useEdenStore((s) => s.snapshot);
  const selectedAgentId = useEdenStore((s) => s.selectedAgentId);
  const cameraMode = useEdenStore((s) => s.cameraMode);
  const cameraPreset = useEdenStore((s) => s.cameraPreset);
  const cameraFlyNonce = useEdenStore((s) => s.cameraFlyNonce);

  const isFlying = useRef(false);
  const desiredTarget = useMemo(() => new THREE.Vector3(2, 4, 2), []);
  const desiredCam = useMemo(() => new THREE.Vector3(34, 34, 62), []);

  // Trigger smooth cinematic fly-to whenever the user selects a TopBar preset
  useEffect(() => {
    const preset = CAMERA_PRESETS[cameraPreset];
    if (!preset) return;
    desiredCam.set(...preset.pos);
    desiredTarget.set(...preset.target);
    isFlying.current = true;
  }, [cameraPreset, cameraFlyNonce, desiredCam, desiredTarget]);

  useFrame((_, delta) => {
    if (cameraMode === "first_person" || !controlsRef.current) return;

    if (cameraMode === "follow" && selectedAgentId && snapshot) {
      isFlying.current = false;
      const targetAgent = snapshot.agents.find((a) => a.id === selectedAgentId);
      if (targetAgent) {
        desiredTarget.set(targetAgent.position.x, 1.5, targetAgent.position.z);
        desiredCam.set(targetAgent.position.x + 7.5, 5.2, targetAgent.position.z + 9.5);
        controlsRef.current.target.lerp(desiredTarget, Math.min(1, delta * 3.2));
        camera.position.lerp(desiredCam, Math.min(1, delta * 2.8));
        controlsRef.current.update();
      }
      return;
    }

    if (isFlying.current) {
      controlsRef.current.target.lerp(desiredTarget, Math.min(1, delta * 3.6));
      camera.position.lerp(desiredCam, Math.min(1, delta * 3.0));
      controlsRef.current.update();
      if (camera.position.distanceTo(desiredCam) < 0.45 && controlsRef.current.target.distanceTo(desiredTarget) < 0.35) {
        isFlying.current = false;
      }
    }
  });

  if (cameraMode === "first_person") return null;

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      enableDamping
      dampingFactor={0.06}
      minDistance={6}
      maxDistance={145}
      maxPolarAngle={Math.PI / 2.06}
      onStart={() => {
        isFlying.current = false;
      }}
    />
  );
}

function EventBeams() {
  const snapshot = useEdenStore((s) => s.snapshot);
  const events = snapshot?.recentEvents ?? [];
  const beamEvents = events.slice(0, 4).filter((e) => e.targetPosition);

  return (
    <group>
      {beamEvents.map((evt) => {
        const start = new THREE.Vector3(evt.position.x, 2.2, evt.position.z);
        const end = new THREE.Vector3(evt.targetPosition!.x, 2.2, evt.targetPosition!.z);
        const mid = start.clone().add(end).multiplyScalar(0.5);
        mid.y += 4.5;
        const curve = new THREE.QuadraticBezierCurve3(start, mid, end);
        const points = curve.getPoints(20);
        const color =
          evt.type === "romance" || evt.type === "birth"
            ? "#f472b6"
            : evt.type === "trade"
              ? "#facc15"
              : "#38bdf8";

        return <Line key={evt.id} points={points} color={color} lineWidth={1.8} transparent opacity={0.68} />;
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
      bg: "#60a5fa",
      fog: "#93c5fd",
      ambient: 0.72,
      hemiSky: "#e0f2fe",
      hemiGround: "#334155",
      sunColor: "#fffbeb",
      sunIntensity: 2.2,
      sunPos: [58, 72, 42] as [number, number, number],
      bloomIntensity: 0.28,
      envTop: "#bae6fd",
      envHorizon: "#fef3c7",
    };
  }
  if (effective === "sunset") {
    return {
      effective,
      bg: "#1f1035",
      fog: "#3b1847",
      ambient: 0.48,
      hemiSky: "#f472b6",
      hemiGround: "#171738",
      sunColor: "#fb923c",
      sunIntensity: 2.15,
      sunPos: [-78, 16, 82] as [number, number, number],
      bloomIntensity: 0.56,
      envTop: "#312e81",
      envHorizon: "#f97316",
    };
  }
  return {
    effective,
    bg: "#040817",
    fog: "#091024",
    ambient: 0.36,
    hemiSky: "#38bdf8",
    hemiGround: "#0a1122",
    sunColor: "#93c5fd",
    sunIntensity: 0.9,
    sunPos: [38, 48, -36] as [number, number, number],
    bloomIntensity: 0.72,
    envTop: "#0f172a",
    envHorizon: "#0284c7",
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
  const [renderScale, setRenderScale] = useState(1.75);

  const baseAtmo = getAtmosphere(dayNightMode, worldHour);
  const atmo =
    activeWeather === "typhoon"
      ? { ...baseAtmo, bg: "#0a1628", fog: "#17253b", sunIntensity: 0.55, ambient: 0.34 }
      : activeWeather === "love_festival"
        ? { ...baseAtmo, fog: "#54194f", bloomIntensity: Math.max(baseAtmo.bloomIntensity, 0.7) }
        : baseAtmo;

  return (
    <Canvas
      shadows="percentage"
      dpr={[1, renderScale]}
      gl={{
        antialias: true,
        toneMapping: THREE.ACESFilmicToneMapping,
        toneMappingExposure: 1.08,
        powerPreference: "high-performance",
      }}
      camera={{ position: [34, 34, 62], fov: 46, near: 0.3, far: 480 }}
      style={{ width: "100%", height: "100%" }}
      onPointerMissed={() => {
        if (useEdenStore.getState().cameraMode !== "first_person") {
          selectAgent(null, false);
        }
      }}
    >
      <PerformanceMonitor
        bounds={() => [30, 58]}
        onDecline={() => setRenderScale(1.25)}
        onIncline={() => setRenderScale(1.75)}
        onFallback={() => setRenderScale(1.1)}
      />
      <AdaptiveDpr pixelated />
      <AdaptiveEvents />
      <color attach="background" args={[atmo.bg]} />
      <fog attach="fog" args={[atmo.fog, 88, 290]} />

      {/* Local Procedural HDRI Environment Map (PMREM IBL) for genuine glass, car & ocean reflections */}
      <Environment resolution={256} frames={1}>
        <Lightformer form="ring" intensity={1.8} color={atmo.envTop} scale={30} position={[0, 20, 0]} rotation={[Math.PI / 2, 0, 0]} />
        <Lightformer form="rect" intensity={2.6} color={atmo.envHorizon} scale={[45, 10, 1]} position={[-25, 6, 30]} target={[0, 0, 0]} />
        <Lightformer form="rect" intensity={1.4} color="#38bdf8" scale={[35, 8, 1]} position={[25, 8, -25]} target={[0, 0, 0]} />
      </Environment>

      {atmo.effective !== "night" && (
        <Sky
          distance={450}
          sunPosition={atmo.sunPos}
          inclination={atmo.effective === "sunset" ? 0.49 : 0.6}
          azimuth={0.25}
          turbidity={atmo.effective === "sunset" ? 9 : 3.5}
          rayleigh={atmo.effective === "sunset" ? 2.8 : 1.1}
        />
      )}

      {atmo.effective !== "day" && (
        <Stars radius={165} depth={65} count={2400} factor={3.4} saturation={0.3} fade speed={0.4} />
      )}

      <ambientLight intensity={atmo.ambient} color="#e2e8f0" />
      <hemisphereLight args={[atmo.hemiSky, atmo.hemiGround, 0.78]} />
      <directionalLight
        position={atmo.sunPos}
        intensity={atmo.sunIntensity}
        color={atmo.sunColor}
        castShadow
        shadow-mapSize-width={2048}
        shadow-mapSize-height={2048}
        shadow-bias={-0.0004}
        shadow-camera-left={-85}
        shadow-camera-right={85}
        shadow-camera-top={85}
        shadow-camera-bottom={-85}
        shadow-camera-near={5}
        shadow-camera-far={240}
      />
      <pointLight position={[0, 14, 0]} intensity={2.2} distance={56} color="#38bdf8" />
      <pointLight position={[-16, 12, 18]} intensity={1.8} distance={48} color="#f472b6" />

      <ViceCityWorld />
      <EcoFarmAndBuilds3D />
      <TrafficSystem />
      <EventBeams />
      <ParticleEffects />
      <WeatherEffects />
      <AmbientCitizenSystem />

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
        <Bloom mipmapBlur intensity={atmo.bloomIntensity} luminanceThreshold={1.15} />
        <Vignette eskil={false} offset={0.24} darkness={0.38} />
      </EffectComposer>
    </Canvas>
  );
}
