import { Activity, Coins, Flame, Play, Sparkles, Users, Wifi, WifiOff, Eye } from "lucide-react";
import { apiRequest, useEdenStore } from "../store";
import type { WorldSnapshot } from "@eden/shared";

export function TopBar() {
  const snapshot = useEdenStore((s) => s.snapshot);
  const wsConnected = useEdenStore((s) => s.wsConnected);
  const busy = useEdenStore((s) => s.busy);
  const followCamera = useEdenStore((s) => s.followCamera);
  const setSnapshot = useEdenStore((s) => s.setSnapshot);
  const setBusy = useEdenStore((s) => s.setBusy);
  const setToast = useEdenStore((s) => s.setToast);
  const setFollowCamera = useEdenStore((s) => s.setFollowCamera);

  const stats = snapshot?.stats;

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

  return (
    <header
      className="hud-glass"
      style={{
        position: "fixed",
        top: 14,
        left: 16,
        right: 16,
        zIndex: 20,
        borderRadius: 14,
        padding: "10px 16px",
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 12,
        flexWrap: "wrap",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
        <div
          style={{
            width: 34,
            height: 34,
            borderRadius: 10,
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
          <div style={{ fontWeight: 800, fontSize: 15, letterSpacing: "0.03em", color: "#f8fafc" }}>
            EdenOS · 3D 自治 AI 赛博浮空城
          </div>
          <div style={{ fontSize: 11, color: "#94a3b8" }}>
            Cloudflare Agents · Sandbox · Code Mode · Browser Run · Agent Memory · Spectrum
          </div>
        </div>
      </div>

      <div style={{ display: "flex", alignItems: "center", gap: 16, fontSize: 12 }}>
        <Metric icon={<Users size={14} color="#38bdf8" />} label="居民" value={`${stats?.activeAgents ?? 0}/${stats?.totalPopulation ?? 0}`} />
        <Metric icon={<Sparkles size={14} color="#e879f9" />} label="新生代" value={`${stats?.totalBirths ?? 0}`} />
        <Metric icon={<Coins size={14} color="#facc15" />} label="算力币流通" value={`${stats?.totalSupplyCredits ?? 0}¢`} />
        <Metric icon={<Flame size={14} color="#fb7185" />} label="已销毁税" value={`${stats?.totalBurnedTax ?? 0}¢`} />
        <Metric icon={<Activity size={14} color="#34d399" />} label="基尼系数" value={`${stats?.giniCoefficient ?? 0}`} />
      </div>

      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <span
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 5,
            fontSize: 11,
            padding: "5px 9px",
            borderRadius: 999,
            background: wsConnected ? "rgba(16, 185, 129, 0.16)" : "rgba(244, 63, 94, 0.16)",
            color: wsConnected ? "#34d399" : "#fb7185",
            border: `1px solid ${wsConnected ? "rgba(52,211,153,0.4)" : "rgba(251,113,133,0.4)"}`,
          }}
        >
          {wsConnected ? <Wifi size={12} /> : <WifiOff size={12} />}
          {wsConnected ? "DO 实时同步" : "轮询模式"}
        </span>

        {followCamera && (
          <button
            onClick={() => setFollowCamera(false)}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 5,
              padding: "6px 11px",
              borderRadius: 8,
              fontSize: 12,
              background: "rgba(148, 163, 184, 0.18)",
              color: "#e2e8f0",
              border: "1px solid rgba(148, 163, 184, 0.35)",
            }}
          >
            <Eye size={13} />
            自由全景
          </button>
        )}

        <button
          disabled={busy}
          onClick={triggerTick}
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 6,
            padding: "7px 13px",
            borderRadius: 9,
            fontSize: 12,
            fontWeight: 700,
            background: "linear-gradient(135deg, #0ea5e9, #8b5cf6)",
            color: "#fff",
          }}
        >
          <Play size={13} />
          推进世界
        </button>
      </div>
    </header>
  );
}

function Metric({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
      {icon}
      <div>
        <div style={{ fontSize: 10, color: "#94a3b8", lineHeight: 1.1 }}>{label}</div>
        <div style={{ fontWeight: 700, color: "#f8fafc", fontSize: 13 }}>{value}</div>
      </div>
    </div>
  );
}
