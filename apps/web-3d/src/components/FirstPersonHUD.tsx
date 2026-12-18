import { useEffect, useRef, useState } from "react";
import { ArrowUp, Compass, Thermometer, Wind, Zap } from "lucide-react";
import { BIOME_META, WORLD_DISTRICTS, formatWorldClock, type DistrictId } from "@eden/shared";
import { useEdenStore } from "../store";
import { getActiveInterior, getActiveMapSector, getWeatherTelemetry } from "../scene/worldPhysics";
import { mobileTouchInput, resetMobileTouchInput } from "../scene/mobileInput";

function formatHeading(yawRad: number): string {
  const deg = (((-yawRad * 180) / Math.PI) % 360 + 360) % 360;
  const dirs = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
  const idx = Math.round(deg / 45) % 8;
  return `${dirs[idx]} ${Math.round(deg)}°`;
}

/**
 * Pure, distraction-free Human First-Person Observer Overlay with Real-World Physical Telemetry
 * AND Dual-Thumb Touch Controls (Virtual Joystick + Jump/Sprint + Multi-Touch Camera Look) for Mobile!
 */
export function FirstPersonHUD() {
  const cameraMode = useEdenStore((s) => s.cameraMode);
  const playerPose = useEdenStore((s) => s.playerPose);
  const snapshot = useEdenStore((s) => s.snapshot);
  const setCameraMode = useEdenStore((s) => s.setCameraMode);

  const [knobOffset, setKnobOffset] = useState({ x: 0, y: 0 });
  const [sprintLocked, setSprintLocked] = useState(false);
  const joyTouchId = useRef<number | null>(null);
  const joyBaseRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (cameraMode !== "first_person") {
      resetMobileTouchInput();
      setKnobOffset({ x: 0, y: 0 });
      setSprintLocked(false);
      joyTouchId.current = null;
    }
  }, [cameraMode]);

  if (cameraMode !== "first_person") return null;

  const agents = snapshot?.agents ?? [];
  const weather = snapshot?.cityState?.activeWeather ?? "clear";
  const worldHour = snapshot?.stats.worldTimeHour ?? 18;
  const meteo = getWeatherTelemetry(weather, worldHour);

  const activeInterior = getActiveInterior(playerPose.x, playerPose.z);
  const activeSector = getActiveMapSector(playerPose.x, playerPose.z, snapshot?.mapSectors);
  const regionLabel = activeInterior
    ? `🚪 室内 · ${activeInterior.zhName}`
    : activeSector
      ? `${BIOME_META[activeSector.biome]?.emoji ?? "🗺️"} ${activeSector.name}`
      : playerPose.z <= -60
        ? "🏔️ 北境翡翠山脉"
        : playerPose.x <= -60 && playerPose.x >= -235 && Math.abs(playerPose.z - 18) <= 8
          ? "🌉 西岸跨海大桥"
          : playerPose.x < -225
            ? "🚢 西岸深水群岛"
            : playerPose.x > 60
              ? "🌿 东境风车谷地"
              : playerPose.z >= 140
                ? "🏝️ 南洋灯塔群岛"
                : playerPose.x >= 3.2 && playerPose.x <= 8.8 && playerPose.z >= 42.5
                  ? "⚓ 星湾跨海长堤"
                  : playerPose.x >= 22 && playerPose.z >= 2 && playerPose.z <= 22
                    ? "🌾 东岸生态农村"
                    : playerPose.z >= 30
                      ? "🏖️ 星湾海滩大道"
                      : "🏙️ 伊甸大都市";

  const sectors = snapshot?.mapSectors ?? [];
  const maxRange = sectors.reduce(
    (m, s) => Math.max(m, Math.abs(s.centerX) + s.size / 2, Math.abs(s.centerZ) + s.size / 2),
    Math.max(120, Math.abs(playerPose.x) + 36, Math.abs(playerPose.z) + 36)
  );
  const toMapX = (wx: number) => 70 + (wx / maxRange) * 60;
  const toMapY = (wz: number) => 68 + (wz / maxRange) * 58;

  const updateJoystick = (clientX: number, clientY: number) => {
    const el = joyBaseRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const maxR = rect.width * 0.36;
    const dx = clientX - cx;
    const dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(dist, maxR);
    const angle = Math.atan2(dy, dx);
    const nx = dist > 4 ? Math.cos(angle) * clamped : 0;
    const ny = dist > 4 ? Math.sin(angle) * clamped : 0;

    setKnobOffset({ x: nx, y: ny });
    mobileTouchInput.moveX = Number((nx / maxR).toFixed(3));
    mobileTouchInput.moveY = Number((-ny / maxR).toFixed(3));
    mobileTouchInput.sprint = sprintLocked || clamped / maxR > 0.85;
  };

  const releaseJoystick = () => {
    joyTouchId.current = null;
    setKnobOffset({ x: 0, y: 0 });
    mobileTouchInput.moveX = 0;
    mobileTouchInput.moveY = 0;
    mobileTouchInput.sprint = sprintLocked;
  };

  return (
    <>
      {/* Top-Center Minimal Compass & Physical Weather Strip */}
      <div className="hud-glass fps-compass-strip">
        <span style={{ display: "inline-flex", alignItems: "center", gap: 4, color: "#38bdf8", fontWeight: 700 }}>
          <Compass size={12} /> {formatHeading(playerPose.yaw)}
        </span>
        <span style={{ fontFamily: "var(--font-mono)", color: "#cbd5e1" }}>
          {formatWorldClock(worldHour)}
        </span>
        <span style={{ display: "inline-flex", alignItems: "center", gap: 3, color: "#fde68a" }}>
          <Thermometer size={12} /> {meteo.tempC}°C
        </span>
        <span className="hide-on-xs" style={{ display: "inline-flex", alignItems: "center", gap: 3, color: "#7dd3fc" }}>
          <Wind size={12} /> {meteo.windMs} m/s
        </span>
        <span className="hide-on-mobile" style={{ color: "#94a3b8", fontFamily: "var(--font-mono)" }}>
          {meteo.pressureHpa} hPa · H {(playerPose.footY ?? playerPose.y - 1.72).toFixed(1)}m
        </span>
      </div>

      {/* Minimal Observer Radar (bottom-left on desktop, compact top-left on mobile) */}
      <div className="hud-glass fps-radar-card">
        <div
          style={{
            fontSize: 10,
            fontWeight: 700,
            color: "#38bdf8",
            padding: "2px 2px 4px",
            maxWidth: "100%",
            overflow: "hidden",
            textOverflow: "ellipsis",
            whiteSpace: "nowrap",
          }}
        >
          {regionLabel}
        </div>
        <svg width="140" height="140" viewBox="0 0 140 140" style={{ borderRadius: 10, background: "#071024" }}>
          <rect x="0" y="114" width="140" height="26" fill="#0c4a6e" opacity="0.65" />
          {/* Wooden Pier */}
          <rect x={toMapX(4)} y={toMapY(43)} width="5" height="22" fill="#92400e" opacity="0.85" />
          {/* Countryside Farm */}
          <rect x="98" y="68" width="32" height="26" rx="4" fill="#15803d" opacity="0.5" stroke="#4ade80" strokeWidth="0.8" />
          {/* Pioneered Procedural Map Sectors on Live Radar */}
          {sectors.map((s) => {
            const bm = BIOME_META[s.biome];
            const sz = Math.max(8, (s.size / maxRange) * 58);
            return (
              <rect
                key={s.id}
                x={toMapX(s.centerX) - sz / 2}
                y={toMapY(s.centerZ) - sz / 2}
                width={sz}
                height={sz}
                rx="2.5"
                fill={bm?.accent ?? "#38bdf8"}
                opacity="0.32"
                stroke={bm?.accent ?? "#38bdf8"}
                strokeWidth="0.7"
              />
            );
          })}
          {(Object.keys(WORLD_DISTRICTS) as DistrictId[]).map((id) => {
            const d = WORLD_DISTRICTS[id];
            return (
              <circle key={id} cx={toMapX(d.center.x)} cy={toMapY(d.center.z)} r="7.5" fill={d.accent} opacity="0.16" />
            );
          })}
          {agents.map((a) => (
            <circle key={a.id} cx={toMapX(a.position.x)} cy={toMapY(a.position.z)} r="2.6" fill={a.traits.primaryColor} />
          ))}
          <g
            transform={`translate(${toMapX(playerPose.x)}, ${toMapY(playerPose.z)}) rotate(${(-playerPose.yaw * 180) / Math.PI})`}
          >
            <polygon points="0,-6 4.5,4.5 0,1.8 -4.5,4.5" fill="#22c55e" stroke="#ffffff" strokeWidth="0.9" />
          </g>
        </svg>
      </div>

      {/* Exit & Controls Capsule (bottom-center on desktop, compact top-right on mobile) */}
      <div className="hud-glass fps-exit-capsule">
        <span className="hide-on-mobile" style={{ color: "#38bdf8", fontWeight: 700 }}>
          👁️ 第一人称物理漫步
        </span>
        <span className="hide-on-mobile" style={{ color: "#cbd5e1" }}>
          WASD 行走 · Shift 奔跑 · Space 跳跃 · 拖拽环顾
        </span>
        <button
          onClick={() => setCameraMode("orbit")}
          style={{
            padding: "4px 11px",
            borderRadius: 999,
            background: "rgba(244, 63, 94, 0.28)",
            border: "1px solid rgba(251, 113, 133, 0.45)",
            color: "#fda4af",
            fontSize: 11,
            fontWeight: 700,
          }}
        >
          退出漫步
        </button>
      </div>

      {/* Mobile Dual-Thumb Virtual Joystick & Jump/Sprint Action Buttons */}
      <div className="fps-touch-layer">
        {/* Bottom-Left Virtual Thumbstick */}
        <div
          ref={joyBaseRef}
          onTouchStart={(e) => {
            e.stopPropagation();
            if (joyTouchId.current !== null) return;
            const t = e.changedTouches[0];
            if (!t) return;
            joyTouchId.current = t.identifier;
            updateJoystick(t.clientX, t.clientY);
          }}
          onTouchMove={(e) => {
            e.stopPropagation();
            if (joyTouchId.current === null) return;
            for (let i = 0; i < e.touches.length; i++) {
              if (e.touches[i].identifier === joyTouchId.current) {
                updateJoystick(e.touches[i].clientX, e.touches[i].clientY);
                break;
              }
            }
          }}
          onTouchEnd={(e) => {
            e.stopPropagation();
            for (let i = 0; i < e.changedTouches.length; i++) {
              if (e.changedTouches[i].identifier === joyTouchId.current) {
                releaseJoystick();
                break;
              }
            }
          }}
          onTouchCancel={(e) => {
            e.stopPropagation();
            releaseJoystick();
          }}
          style={{
            position: "fixed",
            left: "max(18px, env(safe-area-inset-left))",
            bottom: "max(24px, env(safe-area-inset-bottom))",
            width: 118,
            height: 118,
            borderRadius: 999,
            zIndex: 28,
            background: "radial-gradient(circle, rgba(15, 23, 42, 0.45), rgba(6, 10, 22, 0.72))",
            border: "1.5px solid rgba(56, 189, 248, 0.36)",
            boxShadow: "0 10px 28px rgba(0, 0, 0, 0.45), inset 0 0 18px rgba(56, 189, 248, 0.12)",
            display: "grid",
            placeItems: "center",
            touchAction: "none",
            userSelect: "none",
          }}
        >
          <div
            style={{
              width: 48,
              height: 48,
              borderRadius: 999,
              background: "linear-gradient(135deg, rgba(56, 189, 248, 0.85), rgba(99, 102, 241, 0.85))",
              border: "2px solid rgba(255, 255, 255, 0.55)",
              boxShadow: "0 4px 16px rgba(56, 189, 248, 0.45)",
              transform: `translate(${knobOffset.x}px, ${knobOffset.y}px)`,
              transition: joyTouchId.current === null ? "transform 0.12s ease-out" : "none",
              pointerEvents: "none",
            }}
          />
        </div>

        {/* Bottom-Right Jump & Sprint Buttons */}
        <div
          style={{
            position: "fixed",
            right: "max(18px, env(safe-area-inset-right))",
            bottom: "max(24px, env(safe-area-inset-bottom))",
            zIndex: 28,
            display: "flex",
            flexDirection: "column",
            alignItems: "flex-end",
            gap: 10,
            touchAction: "none",
          }}
        >
          <button
            onPointerDown={(e) => {
              e.stopPropagation();
              const next = !sprintLocked;
              setSprintLocked(next);
              mobileTouchInput.sprint = next;
            }}
            style={{
              width: 52,
              height: 52,
              borderRadius: 999,
              background: sprintLocked ? "rgba(250, 204, 21, 0.34)" : "rgba(15, 23, 42, 0.72)",
              border: `1.5px solid ${sprintLocked ? "#facc15" : "rgba(148, 163, 184, 0.32)"}`,
              color: sprintLocked ? "#fef08a" : "#cbd5e1",
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              gap: 1,
              fontSize: 9,
              fontWeight: 700,
              boxShadow: "0 8px 20px rgba(0, 0, 0, 0.4)",
            }}
          >
            <Zap size={16} />
            <span>冲刺</span>
          </button>

          <button
            onPointerDown={(e) => {
              e.stopPropagation();
              mobileTouchInput.jumpQueued = true;
            }}
            style={{
              width: 64,
              height: 64,
              borderRadius: 999,
              background: "linear-gradient(135deg, rgba(14, 165, 233, 0.86), rgba(99, 102, 241, 0.86))",
              border: "2px solid rgba(255, 255, 255, 0.42)",
              color: "#ffffff",
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              gap: 1,
              fontSize: 10,
              fontWeight: 800,
              boxShadow: "0 10px 24px rgba(14, 165, 233, 0.42)",
            }}
          >
            <ArrowUp size={20} />
            <span>跳跃</span>
          </button>
        </div>
      </div>
    </>
  );
}
