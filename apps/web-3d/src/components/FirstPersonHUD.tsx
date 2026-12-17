import { WORLD_DISTRICTS, type DistrictId } from "@eden/shared";
import { useEdenStore } from "../store";

/**
 * Pure, distraction-free Human First-Person Observer Overlay:
 * - Only shows a compact live radar & minimal exit pill (zero buttons/prompts to operate).
 */
export function FirstPersonHUD() {
  const cameraMode = useEdenStore((s) => s.cameraMode);
  const playerPose = useEdenStore((s) => s.playerPose);
  const snapshot = useEdenStore((s) => s.snapshot);
  const setCameraMode = useEdenStore((s) => s.setCameraMode);

  if (cameraMode !== "first_person") return null;

  const agents = snapshot?.agents ?? [];
  const regionLabel =
    playerPose.x >= 22 && playerPose.z >= 2 && playerPose.z <= 22
      ? "🌾 东岸生态农村"
      : playerPose.z >= 25
        ? "🏖️ 迈阿密海滩大道"
        : "🏙️ 赛博大都市";

  const toMapX = (wx: number) => 70 + (wx / 46) * 62;
  const toMapY = (wz: number) => 70 + (wz / 46) * 62;

  return (
    <>
      {/* Minimal Bottom-Left Observer Radar */}
      <div
        className="hud-glass"
        style={{
          position: "fixed",
          left: 18,
          bottom: 18,
          width: 148,
          height: 164,
          zIndex: 24,
          borderRadius: 14,
          padding: 4,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
        }}
      >
        <div style={{ fontSize: 10, fontWeight: 700, color: "#38bdf8", padding: "2px 0" }}>
          {regionLabel}
        </div>
        <svg width="140" height="140" viewBox="0 0 140 140" style={{ borderRadius: 10, background: "#071024" }}>
          <rect x="0" y="118" width="140" height="22" fill="#0c4a6e" opacity="0.6" />
          <rect x="102" y="72" width="30" height="28" rx="4" fill="#15803d" opacity="0.5" stroke="#4ade80" strokeWidth="0.8" />
          {(Object.keys(WORLD_DISTRICTS) as DistrictId[]).map((id) => {
            const d = WORLD_DISTRICTS[id];
            return (
              <circle key={id} cx={toMapX(d.center.x)} cy={toMapY(d.center.z)} r="8" fill={d.accent} opacity="0.16" />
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
          padding: "7px 16px",
          borderRadius: 999,
          fontSize: 12,
          color: "#e2e8f0",
          display: "flex",
          alignItems: "center",
          gap: 12,
          whiteSpace: "nowrap",
        }}
      >
        <span style={{ color: "#38bdf8", fontWeight: 700 }}>👁️ 第一人称沉浸观察模式</span>
        <span style={{ color: "#cbd5e1" }}>WASD 自由漫步 · 鼠标拖拽环顾 · 静静观看 AI 居民生活</span>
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
          退出观察 (V)
        </button>
      </div>
    </>
  );
}
