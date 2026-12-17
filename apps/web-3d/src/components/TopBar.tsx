import {
  Activity,
  BarChart3,
  Coins,
  Dna,
  Eye,
  Flame,
  Gamepad2,
  Moon,
  Play,
  Sparkles,
  Sun,
  Sunset,
  Users,
  Wifi,
  WifiOff,
} from "lucide-react";
import { apiRequest, useEdenStore, type DayNightMode } from "../store";
import type { WorldSnapshot } from "@eden/shared";

const MODE_ORDER: DayNightMode[] = ["auto", "day", "sunset", "night"];

export function TopBar() {
  const snapshot = useEdenStore((s) => s.snapshot);
  const wsConnected = useEdenStore((s) => s.wsConnected);
  const busy = useEdenStore((s) => s.busy);
  const cameraMode = useEdenStore((s) => s.cameraMode);
  const dayNightMode = useEdenStore((s) => s.dayNightMode);
  const setSnapshot = useEdenStore((s) => s.setSnapshot);
  const setBusy = useEdenStore((s) => s.setBusy);
  const setToast = useEdenStore((s) => s.setToast);
  const setCameraMode = useEdenStore((s) => s.setCameraMode);
  const setDayNightMode = useEdenStore((s) => s.setDayNightMode);
  const setShowFamilyTree = useEdenStore((s) => s.setShowFamilyTree);
  const setShowSociology = useEdenStore((s) => s.setShowSociology);

  const stats = snapshot?.stats;
  const human = snapshot?.humanAccount;

  const triggerTick = async () => {
    setBusy(true);
    try {
      const res = await apiRequest<{ snapshot: WorldSnapshot; tick: number }>("/api/world/tick", {
        method: "POST",
      });
      setSnapshot(res.snapshot);
      setToast(`⏩ 世界推进至第 #${res.tick} 周期`);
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
    const labels: Record<DayNightMode, string> = {
      auto: "自动昼夜",
      day: "赛博白昼",
      sunset: "霓虹黄昏",
      night: "深空极夜",
    };
    setToast(`🌗 切换光照模式：${labels[next]}`);
  };

  return (
    <header
      className="hud-glass"
      style={{
        position: "fixed",
        top: 12,
        left: 16,
        right: 16,
        zIndex: 20,
        borderRadius: 14,
        padding: "9px 14px",
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 10,
        flexWrap: "wrap",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 9 }}>
        <div
          style={{
            width: 32,
            height: 32,
            borderRadius: 9,
            background: "linear-gradient(135deg, #06b6d4, #a855f7)",
            display: "grid",
            placeItems: "center",
            fontWeight: 800,
            color: "#fff",
            fontSize: 15,
          }}
        >
          E
        </div>
        <div>
          <div style={{ fontWeight: 800, fontSize: 14, color: "#f8fafc" }}>
            EdenOS · 3D 自治 AI 赛博浮空城 <span style={{ fontSize: 10, color: "#38bdf8" }}>v0.5</span>
          </div>
          <div style={{ fontSize: 10, color: "#94a3b8" }}>
            人类风投余额 <strong style={{ color: "#34d399" }}>{human?.balanceCredits ?? 5000}¢</strong> · 累计分红{" "}
            <strong style={{ color: "#facc15" }}>+{human?.totalDividends ?? 0}¢</strong>
          </div>
        </div>
      </div>

      <div style={{ display: "flex", alignItems: "center", gap: 14, fontSize: 12 }}>
        <Metric icon={<Users size={13} color="#38bdf8" />} label="居民" value={`${stats?.activeAgents ?? 0}/${stats?.totalPopulation ?? 0}`} />
        <Metric icon={<Sparkles size={13} color="#e879f9" />} label="新生代" value={`${stats?.totalBirths ?? 0}`} />
        <Metric icon={<Coins size={13} color="#facc15" />} label="算力币" value={`${stats?.totalSupplyCredits ?? 0}¢`} />
        <Metric icon={<Flame size={13} color="#fb7185" />} label="销毁税" value={`${stats?.totalBurnedTax ?? 0}¢`} />
        <Metric icon={<Activity size={13} color="#34d399" />} label="基尼" value={`${stats?.giniCoefficient ?? 0}`} />
      </div>

      <div style={{ display: "flex", alignItems: "center", gap: 7 }}>
        <span
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 4,
            fontSize: 10,
            padding: "4px 8px",
            borderRadius: 999,
            background: wsConnected ? "rgba(16, 185, 129, 0.16)" : "rgba(244, 63, 94, 0.16)",
            color: wsConnected ? "#34d399" : "#fb7185",
            border: `1px solid ${wsConnected ? "rgba(52,211,153,0.4)" : "rgba(251,113,133,0.4)"}`,
          }}
        >
          {wsConnected ? <Wifi size={11} /> : <WifiOff size={11} />}
          {wsConnected ? "DO 同步" : "轮询"}
        </span>

        <button onClick={cycleDayNight} title="切换昼夜光影" style={toolBtn}>
          {dayNightMode === "day" ? <Sun size={13} /> : dayNightMode === "sunset" ? <Sunset size={13} /> : <Moon size={13} />}
          <span>{dayNightMode === "auto" ? "自动" : dayNightMode}</span>
        </button>

        <button onClick={() => setShowFamilyTree(true)} style={toolBtn}>
          <Dna size={13} color="#e879f9" />
          <span>族谱树</span>
        </button>

        <button onClick={() => setShowSociology(true)} style={toolBtn}>
          <BarChart3 size={13} color="#38bdf8" />
          <span>社会学大盘</span>
        </button>

        <button
          onClick={() => {
            const next = cameraMode === "first_person" ? "orbit" : "first_person";
            setCameraMode(next);
            setToast(
              next === "first_person"
                ? "🎮 已进入人类第一人称视角！点击画面锁鼠标，WASD 行走，靠近 AI 按 E 互动"
                : "🎥 已返回上帝全景视角"
            );
          }}
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 5,
            padding: "6px 11px",
            borderRadius: 8,
            fontSize: 11,
            fontWeight: 800,
            background:
              cameraMode === "first_person"
                ? "linear-gradient(135deg, #ec4899, #f97316)"
                : "rgba(34, 211, 238, 0.22)",
            color: cameraMode === "first_person" ? "#fff" : "#67e8f9",
            border: `1px solid ${cameraMode === "first_person" ? "#f472b6" : "rgba(34,211,238,0.5)"}`,
          }}
        >
          <Gamepad2 size={13} />
          <span>{cameraMode === "first_person" ? "退出第一视角 (V)" : "第一视角漫游 (V)"}</span>
        </button>

        {cameraMode === "follow" && (
          <button onClick={() => setCameraMode("orbit")} style={toolBtn}>
            <Eye size={13} />
            <span>全景</span>
          </button>
        )}

        <button
          disabled={busy}
          onClick={triggerTick}
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 5,
            padding: "6px 12px",
            borderRadius: 8,
            fontSize: 12,
            fontWeight: 700,
            background: "linear-gradient(135deg, #0ea5e9, #8b5cf6)",
            color: "#fff",
          }}
        >
          <Play size={12} />
          推进世界
        </button>
      </div>
    </header>
  );
}

const toolBtn: React.CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  gap: 4,
  padding: "5px 9px",
  borderRadius: 8,
  fontSize: 11,
  fontWeight: 600,
  background: "rgba(30, 41, 59, 0.72)",
  color: "#e2e8f0",
  border: "1px solid rgba(148, 163, 184, 0.28)",
};

function Metric({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 5 }}>
      {icon}
      <div>
        <div style={{ fontSize: 9, color: "#94a3b8", lineHeight: 1.1 }}>{label}</div>
        <div style={{ fontWeight: 700, color: "#f8fafc", fontSize: 12 }}>{value}</div>
      </div>
    </div>
  );
}
