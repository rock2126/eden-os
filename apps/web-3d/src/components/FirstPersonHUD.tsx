import { WORLD_DISTRICTS, type DistrictId } from "@eden/shared";
import { useEdenStore } from "../store";

/**
 * GTA-style First-Person Reticle, Proximity Interaction Prompt & Live Radar Minimap.
 */
export function FirstPersonHUD() {
  const cameraMode = useEdenStore((s) => s.cameraMode);
  const pointerLocked = useEdenStore((s) => s.pointerLocked);
  const playerPose = useEdenStore((s) => s.playerPose);
  const nearbyAgentId = useEdenStore((s) => s.nearbyAgentId);
  const snapshot = useEdenStore((s) => s.snapshot);
  const selectAgent = useEdenStore((s) => s.selectAgent);
  const setCameraMode = useEdenStore((s) => s.setCameraMode);

  const nearbyAgent = nearbyAgentId ? snapshot?.agents.find((a) => a.id === nearbyAgentId) : null;
  const agents = snapshot?.agents ?? [];

  // Map world coords [-45..45] to 156x156 radar minimap
  const toMapX = (wx: number) => 78 + (wx / 46) * 70;
  const toMapY = (wz: number) => 78 + (wz / 46) * 70;

  return (
    <>
      {/* Center Crosshair & Proximity Prompt (First-Person Mode Only) */}
      {cameraMode === "first_person" && (
        <>
          <div
            style={{
              position: "fixed",
              left: "50%",
              top: "50%",
              transform: "translate(-50%, -50%)",
              zIndex: 25,
              pointerEvents: "none",
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              gap: 12,
            }}
          >
            {/* Minimal Cyber Reticle */}
            <div
              style={{
                width: 14,
                height: 14,
                borderRadius: 999,
                border: `2px solid ${nearbyAgent ? "#facc15" : "rgba(56, 189, 248, 0.85)"}`,
                boxShadow: `0 0 12px ${nearbyAgent ? "#facc15" : "#38bdf8"}`,
              }}
            />

            {nearbyAgent && (
              <div
                className="hud-glass"
                style={{
                  padding: "6px 14px",
                  borderRadius: 999,
                  fontSize: 12,
                  fontWeight: 700,
                  color: "#fef08a",
                  borderColor: "rgba(250, 204, 21, 0.7)",
                }}
              >
                按 <kbd style={{ background: "#facc15", color: "#0f172a", padding: "1px 6px", borderRadius: 4 }}>E</kbd>{" "}
                与 {nearbyAgent.name} ({nearbyAgent.balanceCredits}¢) 面对面互动
              </div>
            )}
          </div>

          {/* Bottom Controls Guide Bar */}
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
              fontSize: 11,
              color: "#e2e8f0",
              display: "flex",
              alignItems: "center",
              gap: 12,
              whiteSpace: "nowrap",
            }}
          >
            <span style={{ color: "#38bdf8", fontWeight: 700 }}>
              {pointerLocked ? "🎯 鼠标已锁定 (ESC 释放)" : "🖱️ 拖拽画面环顾 / 双击3D画面锁鼠标"}
            </span>
            <span>WASD 行走 · Shift 冲刺 · Space 跳跃 · E 近距离互动 · V 退出第一视角</span>
            <button
              onClick={() => setCameraMode("orbit")}
              style={{
                padding: "2px 9px",
                borderRadius: 999,
                background: "rgba(244, 63, 94, 0.25)",
                color: "#fda4af",
                fontSize: 11,
                fontWeight: 700,
              }}
            >
              退出 FPS
            </button>
          </div>
        </>
      )}

      {/* GTA-Style Live Radar Minimap (Bottom-Center-Left when in FPS, always visible in FPS) */}
      {cameraMode === "first_person" && (
        <div
          className="hud-glass"
          style={{
            position: "fixed",
            left: 396,
            bottom: 66,
            width: 164,
            height: 182,
            zIndex: 24,
            borderRadius: 14,
            padding: 4,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
          }}
        >
          <div style={{ fontSize: 10, fontWeight: 700, color: "#38bdf8", letterSpacing: "0.06em", padding: "2px 0" }}>
            VICE RADAR · ({Math.round(playerPose.x)}, {Math.round(playerPose.z)})
          </div>
          <svg width="156" height="156" viewBox="0 0 156 156" style={{ borderRadius: 10, background: "#071024" }}>
            {/* Ocean South Strip */}
            <rect x="0" y="132" width="156" height="24" fill="#0c4a6e" opacity="0.65" />
            {/* Main Boulevards */}
            <line x1="78" y1="8" x2="78" y2="132" stroke="#334155" strokeWidth="6" />
            <line x1="8" y1="84" x2="148" y2="84" stroke="#334155" strokeWidth="6" />
            <line x1="8" y1="120" x2="148" y2="120" stroke="#334155" strokeWidth="5" />
            <line x1="8" y1="48" x2="148" y2="48" stroke="#334155" strokeWidth="5" />

            {/* District Zones */}
            {(Object.keys(WORLD_DISTRICTS) as DistrictId[]).map((id) => {
              const d = WORLD_DISTRICTS[id];
              return (
                <circle
                  key={id}
                  cx={toMapX(d.center.x)}
                  cy={toMapY(d.center.z)}
                  r="10"
                  fill={d.accent}
                  opacity="0.18"
                  stroke={d.accent}
                  strokeWidth="1"
                />
              );
            })}

            {/* AI Citizens */}
            {agents.map((a) => (
              <circle
                key={a.id}
                cx={toMapX(a.position.x)}
                cy={toMapY(a.position.z)}
                r={a.id === nearbyAgentId ? 4.5 : 3}
                fill={a.traits.primaryColor}
                stroke="#fff"
                strokeWidth={a.id === nearbyAgentId ? 1.4 : 0.4}
                style={{ cursor: "pointer" }}
                onClick={() => selectAgent(a.id, false)}
              />
            ))}

            {/* Human Player Arrow */}
            <g
              transform={`translate(${toMapX(playerPose.x)}, ${toMapY(playerPose.z)}) rotate(${(-playerPose.yaw * 180) / Math.PI})`}
            >
              <polygon points="0,-7 5,5 0,2 -5,5" fill="#22c55e" stroke="#ffffff" strokeWidth="1" />
            </g>
          </svg>
        </div>
      )}
    </>
  );
}
