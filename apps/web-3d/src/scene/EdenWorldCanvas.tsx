import { Suspense, useEffect, useMemo, useRef, useState, type ComponentRef } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Physics } from "@react-three/rapier";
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
import { EdenCityWorld } from "./EdenCityWorld";
import { EcoFarmAndBuilds3D } from "./EcoFarmAndBuilds3D";
import { TrafficSystem } from "./TrafficSystem";
import { AgentAvatar } from "./AgentAvatar";
import { ParticleEffects } from "./ParticleEffects";
import { WeatherEffects } from "./WeatherEffects";
import { FirstPersonController } from "./FirstPersonController";
import { AmbientCitizenSystem } from "./AmbientCitizenSystem";
import { WalkableInteriors } from "./WalkableInteriors";
import { PhysicsWorldProps } from "./PhysicsWorldProps";
import { ProceduralFrontier3D } from "./ProceduralFrontier3D";
import { OpenWorldExpanse } from "./OpenWorldExpanse";

function OrbitAndFollowController() {
  const controlsRef = useRef<ComponentRef<typeof OrbitControls>>(null);
  const { camera } = useThree();
  const gamePhase = useEdenStore((s) => s.gamePhase);
  const pendingEntryMode = useEdenStore((s) => s.pendingEntryMode);
  const snapshot = useEdenStore((s) => s.snapshot);
  const selectedAgentId = useEdenStore((s) => s.selectedAgentId);
  const cameraMode = useEdenStore((s) => s.cameraMode);
  const cameraPreset = useEdenStore((s) => s.cameraPreset);
  const cameraFlyTarget = useEdenStore((s) => s.cameraFlyTarget);
  const cameraFlyNonce = useEdenStore((s) => s.cameraFlyNonce);
  const setCameraMode = useEdenStore((s) => s.setCameraMode);

  const isFlying = useRef(false);
  const desiredTarget = useMemo(() => new THREE.Vector3(2, 4, 2), []);
  const desiredCam = useMemo(() => new THREE.Vector3(34, 34, 62), []);
  const lookAtVec = useMemo(() => new THREE.Vector3(2, 6, 4), []);

  // Trigger smooth cinematic fly-to whenever the user selects a preset or clicks a 3D landmark/building/resident
  useEffect(() => {
    if (cameraFlyTarget) {
      desiredCam.set(...cameraFlyTarget.pos);
      desiredTarget.set(...cameraFlyTarget.target);
      isFlying.current = true;
      return;
    }
    const preset = CAMERA_PRESETS[cameraPreset];
    if (!preset) return;
    desiredCam.set(...preset.pos);
    desiredTarget.set(...preset.target);
    isFlying.current = true;
  }, [cameraPreset, cameraFlyTarget, cameraFlyNonce, desiredCam, desiredTarget]);

  useFrame(({ clock }, delta) => {
    const dt = Math.min(0.05, delta);

    // Stage 1 & 2: Live Cinematic Aerial Establishing Orbit behind Boot / Game Title Screen
    if (gamePhase === "booting" || gamePhase === "title") {
      const t = clock.getElapsedTime() * 0.08 + 0.55;
      const radius = 128;
      const camX = Math.sin(t) * radius;
      const camZ = Math.cos(t) * radius;
      const camY = 58 + Math.sin(t * 0.7) * 6;
      camera.position.lerp(desiredCam.set(camX, camY, camZ), Math.min(1, dt * 1.8));
      lookAtVec.set(4, 6, 2);
      camera.lookAt(lookAtVec);
      if (controlsRef.current) {
        controlsRef.current.target.copy(lookAtVec);
      }
      return;
    }

    // Stage 3: Dramatic AAA Cut-In Swoop from High Altitude into the World
    if (gamePhase === "entering") {
      if (pendingEntryMode.kind === "follow" && snapshot) {
        const targetAgent = snapshot.agents.find((a) => a.id === pendingEntryMode.agentId);
        if (targetAgent) {
          desiredTarget.set(targetAgent.position.x, 1.5, targetAgent.position.z);
          desiredCam.set(targetAgent.position.x + 7.5, 5.2, targetAgent.position.z + 9.5);
        }
      }
      camera.position.lerp(desiredCam, Math.min(1, dt * 3.8));
      lookAtVec.lerp(desiredTarget, Math.min(1, dt * 4.2));
      camera.lookAt(lookAtVec);
      if (controlsRef.current) {
        controlsRef.current.target.copy(lookAtVec);
        controlsRef.current.update();
      }
      return;
    }

    if (cameraMode === "first_person" || !controlsRef.current) return;

    if (cameraMode === "follow" && selectedAgentId && snapshot) {
      isFlying.current = false;
      const targetAgent = snapshot.agents.find((a) => a.id === selectedAgentId);
      if (targetAgent) {
        desiredTarget.set(targetAgent.position.x, 1.5, targetAgent.position.z);
        desiredCam.set(targetAgent.position.x + 7.5, 5.2, targetAgent.position.z + 9.5);
        controlsRef.current.target.lerp(desiredTarget, Math.min(1, dt * 3.4));
        camera.position.lerp(desiredCam, Math.min(1, dt * 3.0));
        controlsRef.current.update();
      }
      return;
    }

    if (isFlying.current) {
      controlsRef.current.target.lerp(desiredTarget, Math.min(1, dt * 4.0));
      camera.position.lerp(desiredCam, Math.min(1, dt * 3.4));
      controlsRef.current.update();
      if (camera.position.distanceTo(desiredCam) < 0.45 && controlsRef.current.target.distanceTo(desiredTarget) < 0.35) {
        isFlying.current = false;
      }
    }
  });

  if (cameraMode === "first_person" && gamePhase === "playing") return null;

  const isMobile = typeof window !== "undefined" && window.innerWidth <= 820;

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      enabled={gamePhase === "playing"}
      enableDamping
      dampingFactor={0.06}
      rotateSpeed={isMobile ? 0.72 : 1.0}
      panSpeed={isMobile ? 0.85 : 1.0}
      zoomSpeed={isMobile ? 0.9 : 1.0}
      touches={{
        ONE: THREE.TOUCH.ROTATE,
        TWO: THREE.TOUCH.DOLLY_PAN,
      }}
      minDistance={5.5}
      maxDistance={720}
      maxPolarAngle={Math.PI / 2.04}
      onStart={() => {
        isFlying.current = false;
        if (useEdenStore.getState().cameraMode === "follow") {
          setCameraMode("orbit");
        }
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
  // Real continuous solar elevation angle when in "auto" physical solar cycle mode
  const effectiveHour =
    mode === "day" ? 12.5 : mode === "sunset" ? 18.2 : mode === "night" ? 23.0 : ((worldHour % 24) + 24) % 24;
  const solarAngle = ((effectiveHour - 6) / 12) * Math.PI; // 0 at 06:00 sunrise, PI/2 at noon, PI at 18:00 sunset
  const sunElevation = Math.sin(solarAngle); // -1..+1
  const sunX = Math.cos(solarAngle) * 95;
  const sunY = Math.max(8, sunElevation * 88);
  const sunZ = 42 - Math.cos(solarAngle) * 32;

  const effective =
    mode !== "auto"
      ? mode
      : effectiveHour >= 7 && effectiveHour < 16.5
        ? "day"
        : (effectiveHour >= 5.5 && effectiveHour < 7) || (effectiveHour >= 16.5 && effectiveHour < 19.5)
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
      sunIntensity: 1.9 + Math.max(0, sunElevation) * 0.45,
      sunPos: [sunX, sunY, sunZ] as [number, number, number],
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
      sunIntensity: 2.1,
      sunPos: [mode === "auto" ? sunX : -78, mode === "auto" ? Math.max(12, sunY) : 16, mode === "auto" ? sunZ : 82] as [
        number,
        number,
        number,
      ],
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
  const isMobileViewport = useMemo(
    () => typeof window !== "undefined" && (window.innerWidth <= 820 || window.matchMedia?.("(pointer: coarse)")?.matches),
    []
  );
  const [renderScale, setRenderScale] = useState(isMobileViewport ? 1.35 : 1.75);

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
        antialias: !isMobileViewport,
        toneMapping: THREE.ACESFilmicToneMapping,
        toneMappingExposure: 1.08,
        powerPreference: "high-performance",
      }}
      camera={{ position: [56, 48, 88], fov: isMobileViewport ? 56 : 48, near: 0.3, far: 2800 }}
      style={{ width: "100%", height: "100%" }}
      onPointerMissed={() => {
        const st = useEdenStore.getState();
        if (st.gamePhase === "playing" && st.cameraMode !== "first_person") {
          selectAgent(null, false);
        }
      }}
    >
      <PerformanceMonitor
        bounds={() => [30, 58]}
        onDecline={() => setRenderScale(isMobileViewport ? 1.0 : 1.25)}
        onIncline={() => setRenderScale(isMobileViewport ? 1.35 : 1.75)}
        onFallback={() => setRenderScale(1.0)}
      />
      <AdaptiveDpr pixelated />
      <AdaptiveEvents />
      <color attach="background" args={[atmo.bg]} />
      <fog attach="fog" args={[atmo.fog, 320, 1450]} />

      {/* Local Procedural HDRI Environment Map (PMREM IBL) for genuine glass, car & ocean reflections */}
      <Environment resolution={isMobileViewport ? 128 : 256} frames={1}>
        <Lightformer form="ring" intensity={1.8} color={atmo.envTop} scale={30} position={[0, 20, 0]} rotation={[Math.PI / 2, 0, 0]} />
        <Lightformer form="rect" intensity={2.6} color={atmo.envHorizon} scale={[45, 10, 1]} position={[-25, 6, 30]} target={[0, 0, 0]} />
        <Lightformer form="rect" intensity={1.4} color="#38bdf8" scale={[35, 8, 1]} position={[25, 8, -25]} target={[0, 0, 0]} />
      </Environment>

      {atmo.effective !== "night" && (
        <Sky
          distance={1800}
          sunPosition={atmo.sunPos}
          inclination={atmo.effective === "sunset" ? 0.49 : 0.6}
          azimuth={0.25}
          turbidity={atmo.effective === "sunset" ? 9 : 3.5}
          rayleigh={atmo.effective === "sunset" ? 2.8 : 1.1}
        />
      )}

      {atmo.effective !== "day" && (
        <Stars radius={680} depth={140} count={isMobileViewport ? 1200 : 2800} factor={5.5} saturation={0.3} fade speed={0.4} />
      )}

      <ambientLight intensity={atmo.ambient} color="#e2e8f0" />
      <hemisphereLight args={[atmo.hemiSky, atmo.hemiGround, 0.78]} />
      <directionalLight
        position={atmo.sunPos}
        intensity={atmo.sunIntensity}
        color={atmo.sunColor}
        castShadow
        shadow-mapSize-width={isMobileViewport ? 1024 : 2048}
        shadow-mapSize-height={isMobileViewport ? 1024 : 2048}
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

      <OpenWorldExpanse />
      <EdenCityWorld />
      <WalkableInteriors />
      <EcoFarmAndBuilds3D />
      <Suspense fallback={null}>
        <Physics gravity={[0, -18, 0]}>
          <PhysicsWorldProps />
          <ProceduralFrontier3D />
          <TrafficSystem />
        </Physics>
      </Suspense>
      <EventBeams />
      <ParticleEffects />
      <WeatherEffects />
      <AmbientCitizenSystem />

      {agents.map((agent) => (
        <AgentAvatar
          key={agent.id}
          agent={agent}
          isSelected={agent.id === selectedAgentId}
          onSelect={(id) => {
            if (useEdenStore.getState().gamePhase === "playing") {
              selectAgent(id, true);
            }
          }}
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
