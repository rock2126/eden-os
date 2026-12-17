import {
  Eye,
  Moon,
  Play,
  Sun,
  Sunset,
  Tag,
  Volume2,
  VolumeX,
} from "lucide-react";
import {
  CAMERA_PRESETS,
  apiRequest,
  speakCyberVoice,
  useEdenStore,
  type CameraPresetId,
  type DayNightMode,
} from "../store";
import type { WorldSnapshot } from "@eden/shared";
import { AMBIENT_CITIZEN_COUNT } from "../scene/AmbientCitizenSystem";

const MODE_ORDER: DayNightMode[] = ["sunset", "day", "night", "auto"];
const PRESET_ORDER: CameraPresetId[] = ["overview", "downtown", "beach", "countryside", "harbor"];

/**
 * Industrial single-row floating glass TopBar (height: 48px, never wraps, never obscures drawers).
 */
export function TopBar() {
  const snapshot = useEdenStore((s) => s.snapshot);
  const wsConnected = useEdenStore((s) => s.wsConnected);
  const busy = useEdenStore((s) => s.busy);
  const cameraMode = useEdenStore((s) => s.cameraMode);
  const cameraPreset = useEdenStore((s) => s.cameraPreset);
  const dayNightMode = useEdenStore((s) => s.dayNightMode);
  const showLabels = useEdenStore((s) => s.showLabels);
  const voiceEnabled = useEdenStore((s) => s.voiceEnabled);

  const setSnapshot = useEdenStore((s) => s.setSnapshot);
  const setBusy = useEdenStore((s) => s.setBusy);
  const setToast = useEdenStore((s) => s.setToast);
  const setCameraMode = useEdenStore((s) => s.setCameraMode);
  const flyToPreset = useEdenStore((s) => s.flyToPreset);
  const setDayNightMode = useEdenStore((s) => s.setDayNightMode);
  const setShowLabels = useEdenStore((s) => s.setShowLabels);
  const setVoiceEnabled = useEdenStore((s) => s.setVoiceEnabled);

  const stats = snapshot?.stats;
  const cityState = snapshot?.cityState;

  const weatherBadge =
    cityState?.activeWeather === "typhoon"
      ? "🌪️ 台风"
      : cityState?.activeWeather === "love_festival"
        ? "💘 恋爱节"
        : cityState?.activeWeather === "bull_market"
          ? "🚀 牛市"
          : "☀️ 晴";

  const triggerTick = async () => {
    setBusy(true);
    try {
      const res = await apiRequest<{ snapshot: WorldSnapshot; tick: number }>("/api/world/tick", {
        method: "POST",
      });
      setSnapshot(res.snapshot);
      setToast(`⏩ 世界推演至 #${res.tick}`);
    } catch (e) {
      setToast(`推进失败: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setBusy(false);
    }
  };

  const cycleDayNight = () => {
    const idx = MODE_ORDER.indexOf(dayNightMode);
    const next = MODE_ORDER[(idx + 1) % MODE_ORDER.length];
    setDayNightMode(next);
  };

  return (
    <header
      className="hud-glass"
      style={{
        position: "fixed",
        top: 12,
        left: 14,
        right: 14,
        height: 48,
        zIndex: 25,
        borderRadius: 999,
        padding: "0 12px 0 14px",
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 10,
      }}
    >
      {/* Left: Brand + Live Telemetry */}
      <div className="topbar-left" style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 7, flexShrink: 0 }}>
          <div
            style={{
              width: 26,
              height: 26,
              borderRadius: 8,
              background: "linear-gradient(135deg, #06b6d4, #ec4899)",
              display: "grid",
              placeItems: "center",
              fontWeight: 900,
              fontSize: 13,
              color: "#fff",
            }}
          >
            E
          </div>
          <span style={{ fontWeight: 800, fontSize: 13, letterSpacing: "0.02em", color: "#f8fafc" }}>
            EDEN<span style={{ color: "#38bdf8" }}>OS</span>
          </span>
          <span
            className="live-dot"
            title={wsConnected ? "Durable Objects 实时同步" : "轮询同步"}
            style={{ background: wsConnected ? "#34d399" : "#f59e0b" }}
          />
        </div>

        <div
          style={{
            height: 18,
            width: 1,
            background: "rgba(255,255,255,0.12)",
            flexShrink: 0,
          }}
        />

        <div
          className="topbar-telemetry"
          style={{
            display: "flex",
            alignItems: "center",
            gap: 12,
            fontSize: 11,
            color: "#cbd5e1",
            whiteSpace: "nowrap",
            overflow: "hidden",
          }}
        >
          <span>
            居民 <strong style={{ color: "#f8fafc" }}>{stats?.activeAgents ?? 0}</strong>
          </span>
          <span>
            现场人流 <strong style={{ color: "#a78bfa" }}>{(stats?.activeAgents ?? 0) + AMBIENT_CITIZEN_COUNT}</strong>
          </span>
          <span>
            市长 <strong style={{ color: "#facc15" }}>{cityState?.mayorName ?? "Orion"}</strong>
          </span>
          <span>
            税率 <strong style={{ color: "#fb7185" }}>{((cityState?.bountyTaxRate ?? 0.05) * 100).toFixed(0)}%</strong>
          </span>
          <span>
            总算力 <strong style={{ color: "#34d399" }}>{(stats?.totalSupplyCredits ?? 0).toLocaleString()}¢</strong>
          </span>
          <span>{weatherBadge}</span>
        </div>
      </div>

      {/* Center: Cinematic 3D Camera Presets */}
      <div className="topbar-center" style={{ display: "flex", alignItems: "center", gap: 4 }}>
        {PRESET_ORDER.map((id) => (
          <button
            key={id}
            onClick={() => flyToPreset(id)}
            className={`pill-btn topbar-preset ${cameraMode === "orbit" && cameraPreset === id ? "active" : ""}`}
          >
            {CAMERA_PRESETS[id].label}
          </button>
        ))}
        <button
          onClick={() => {
            setCameraMode("first_person");
            setToast("👁️ 第一人称沉浸观察模式 · WASD 漫步 · 鼠标拖拽环顾 · 按 V 退出");
          }}
          className="pill-btn"
          style={{
            background: "rgba(236, 72, 153, 0.2)",
            color: "#fbcfe8",
            borderColor: "rgba(244, 114, 182, 0.45)",
          }}
        >
          <Eye size={12} /> 第一视角 (V)
        </button>
      </div>

      {/* Right: Atmosphere, Labels, Voice & World Tick */}
      <div className="topbar-actions" style={{ display: "flex", alignItems: "center", gap: 5, flexShrink: 0 }}>
        <button
          onClick={cycleDayNight}
          title="切换昼夜光照"
          className="pill-btn"
          style={{ padding: "0 9px" }}
        >
          {dayNightMode === "day" ? <Sun size={13} /> : dayNightMode === "sunset" ? <Sunset size={13} /> : <Moon size={13} />}
        </button>

        <button
          onClick={() => setShowLabels(!showLabels)}
          title="显示/隐藏 3D 场景地标与居民名牌"
          className={`pill-btn ${showLabels ? "active" : ""}`}
          style={{ padding: "0 9px" }}
        >
          <Tag size={12} />
        </button>

        <button
          onClick={() => {
            const next = !voiceEnabled;
            setVoiceEnabled(next);
            if (next) speakCyberVoice("EdenOS 空间语音播报已开启");
          }}
          title="开关空间语音播报"
          className={`pill-btn ${voiceEnabled ? "active" : ""}`}
          style={{ padding: "0 9px" }}
        >
          {voiceEnabled ? <Volume2 size={13} /> : <VolumeX size={13} />}
        </button>

        <button
          disabled={busy}
          onClick={triggerTick}
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 5,
            height: 30,
            padding: "0 13px",
            borderRadius: 999,
            fontSize: 11,
            fontWeight: 700,
            background: "linear-gradient(135deg, #0ea5e9, #6366f1)",
            color: "#ffffff",
            boxShadow: "0 4px 14px rgba(14, 165, 233, 0.35)",
          }}
        >
          <Play size={11} /> 推进世界
        </button>
      </div>
    </header>
  );
}
