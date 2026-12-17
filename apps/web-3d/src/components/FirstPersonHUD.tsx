import { Compass, Thermometer, Wind } from "lucide-react";
import { BIOME_META, WORLD_DISTRICTS, formatWorldClock, type DistrictId } from "@eden/shared";
import { useEdenStore } from "../store";
import { getActiveInterior, getActiveMapSector, getWeatherTelemetry } from "../scene/worldPhysics";

function formatHeading(yawRad: number): string {
  const deg = (((-yawRad * 180) / Math.PI) % 360 + 360) % 360;
  const dirs = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
  const idx = Math.round(deg / 45) % 8;
  return `${dirs[idx]} ${Math.round(deg)}°`;
}

/**
 * Pure, distraction-free Human First-Person Observer Overlay with Real-World Physical Telemetry:
 * - Compact live spatial radar
 * - Real-time Meteorological & Physical Telemetry (Compass, Altitude, Wind m/s, Temp °C, Pressure hPa)
 * - Clean minimal exit capsule
 */
export function FirstPersonHUD() {
  const cameraMode = useEdenStore((s) => s.cameraMode);
  const playerPose = useEdenStore((s) => s.playerPose);
  const snapshot = useEdenStore((s) => s.snapshot);
  const setCameraMode = useEdenStore((s) => s.setCameraMode);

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
      : playerPose.x >= 3.8 && playerPose.x <= 8.2 && playerPose.z >= 42.5
        ? "⚓ 星湾木质栈桥"
        : playerPose.x >= 22 && playerPose.z >= 2 && playerPose.z <= 22
          ? "🌾 东岸生态农村"
          : playerPose.z >= 30
            ? "🏖️ 星湾海滩大道"
            : "🏙️ 伊甸大都市";

  const sectors = snapshot?.mapSectors ?? [];
  const maxRange = sectors.reduce(
    (m, s) => Math.max(m, Math.abs(s.centerX) + s.size / 2, Math.abs(s.centerZ) + s.size / 2),
    56
  );
  const toMapX = (wx: number) => 70 + (wx / maxRange) * 60;
  const toMapY = (wz: number) => 68 + (wz / maxRange) * 58;

  return (
    <>
      {/* Top-Center Minimal Compass & Physical Weather Strip */}
      <div
        className="hud-glass"
        style={{
          position: "fixed",
          top: 14,
          left: "50%",
          transform: "translateX(-50%)",
          zIndex: 24,
          padding: "5px 14px",
          borderRadius: 999,
          fontSize: 11,
          color: "#e2e8f0",
          display: "flex",
          alignItems: "center",
          gap: 12,
          whiteSpace: "nowrap",
        }}
      >
        <span style={{ display: "inline-flex", alignItems: "center", gap: 4, color: "#38bdf8", fontWeight: 700 }}>
          <Compass size={12} /> {formatHeading(playerPose.yaw)}
        </span>
        <span style={{ fontFamily: "var(--font-mono)", color: "#cbd5e1" }}>
          {formatWorldClock(worldHour)}
        </span>
        <span style={{ display: "inline-flex", alignItems: "center", gap: 3, color: "#fde68a" }}>
          <Thermometer size={12} /> {meteo.tempC}°C
        </span>
        <span style={{ display: "inline-flex", alignItems: "center", gap: 3, color: "#7dd3fc" }}>
          <Wind size={12} /> {meteo.windMs} m/s
        </span>
        <span style={{ color: "#94a3b8", fontFamily: "var(--font-mono)" }}>
          {meteo.pressureHpa} hPa · H {Math.max(0, playerPose.y - 1.72).toFixed(1)}m
        </span>
      </div>

      {/* Minimal Bottom-Left Observer Radar */}
      <div
        className="hud-glass"
        style={{
          position: "fixed",
          left: 18,
          bottom: 18,
          width: 150,
          height: 168,
          zIndex: 24,
          borderRadius: 14,
          padding: 5,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
        }}
      >
        <div style={{ fontSize: 10, fontWeight: 700, color: "#38bdf8", padding: "2px 0 4px" }}>{regionLabel}</div>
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

      {/* Minimal Bottom-Center Observer Capsule */}
      <div
        className="hud-glass"
        style={{
          position: "fixed",
          bottom: 18,
          left: "50%",
          transform: "translateX(-50%)",
          zIndex: 24,
          padding: "7px 15px",
          borderRadius: 999,
          fontSize: 11,
          color: "#e2e8f0",
          display: "flex",
          alignItems: "center",
          gap: 11,
          whiteSpace: "nowrap",
        }}
      >
        <span style={{ color: "#38bdf8", fontWeight: 700 }}>👁️ 第一人称物理漫步</span>
        <span style={{ color: "#cbd5e1" }}>WASD 行走 · Shift 奔跑 · Space 跳跃 · 拖拽环顾</span>
        <button
          onClick={() => setCameraMode("orbit")}
          style={{
            padding: "3px 10px",
            borderRadius: 999,
            background: "rgba(244, 63, 94, 0.25)",
            color: "#fda4af",
            fontSize: 11,
            fontWeight: 700,
          }}
        >
          退出 (V / ESC)
        </button>
      </div>
    </>
  );
}
