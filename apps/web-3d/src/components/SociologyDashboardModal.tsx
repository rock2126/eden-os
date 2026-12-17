import { BarChart3, Building2, Cpu, Terminal, X } from "lucide-react";
import { useEdenStore } from "../store";

interface SociologyDashboardModalProps {
  open: boolean;
  onClose: () => void;
}

function MiniSparkline({
  values,
  color,
  height = 84,
}: {
  values: number[];
  color: string;
  height?: number;
}) {
  const width = 360;
  const pts = values.length >= 2 ? values : [0, ...(values.length ? values : [0])];
  const min = Math.min(...pts);
  const max = Math.max(...pts, min + 1);
  const path = pts
    .map((v, i) => {
      const x = (i / Math.max(1, pts.length - 1)) * (width - 16) + 8;
      const y = height - 10 - ((v - min) / (max - min)) * (height - 22);
      return `${i === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");

  return (
    <svg width="100%" viewBox={`0 0 ${width} ${height}`} style={{ display: "block" }}>
      <path d={path} fill="none" stroke={color} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
      {pts.map((v, i) => {
        const x = (i / Math.max(1, pts.length - 1)) * (width - 16) + 8;
        const y = height - 10 - ((v - min) / (max - min)) * (height - 22);
        return <circle key={i} cx={x} cy={y} r="3" fill={color} />;
      })}
    </svg>
  );
}

export function SociologyDashboardModal({ open, onClose }: SociologyDashboardModalProps) {
  const snapshot = useEdenStore((s) => s.snapshot);
  if (!open || !snapshot) return null;

  const history = snapshot.metricsHistory ?? [];
  const agents = snapshot.agents;
  const total = Math.max(1, agents.length);
  const premiumCount = agents.filter((a) => a.modelTier === "premium" && a.status !== "hibernated").length;
  const standardCount = agents.filter((a) => a.modelTier === "standard" && a.status !== "hibernated").length;
  const economyCount = agents.filter((a) => a.modelTier === "economy" && a.status !== "hibernated").length;
  const cryoCount = agents.filter((a) => a.status === "hibernated").length;

  const gdpSeries = history.length > 0 ? history.map((h) => h.gdpHour) : [snapshot.stats.gdpLastHour];
  const giniSeries = history.length > 0 ? history.map((h) => h.gini) : [snapshot.stats.giniCoefficient];
  const mcpUrl = `${window.location.origin}/api/mcp`;

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 55,
        background: "rgba(2, 6, 23, 0.75)",
        backdropFilter: "blur(6px)",
        display: "grid",
        placeItems: "center",
        padding: 20,
      }}
      onClick={onClose}
    >
      <div
        className="hud-glass hud-scroll"
        style={{
          width: "min(980px, 94vw)",
          maxHeight: "86vh",
          borderRadius: 16,
          padding: 20,
          display: "flex",
          flexDirection: "column",
          gap: 16,
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <BarChart3 size={18} color="#38bdf8" />
            <h2 style={{ fontSize: 17, fontWeight: 800, color: "#f8fafc" }}>
              EdenOS 数字社会学观测大盘 & 跨次元 MCP / Spectrum 接入台
            </h2>
          </div>
          <button
            onClick={onClose}
            style={{ background: "rgba(148,163,184,0.18)", color: "#e2e8f0", borderRadius: 8, padding: "6px 8px" }}
          >
            <X size={16} />
          </button>
        </div>

        {/* Trend Charts */}
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14 }}>
          <div style={cardStyle}>
            <div style={{ fontSize: 12, fontWeight: 700, color: "#38bdf8", marginBottom: 6 }}>
              📈 近期经济 GDP 交易量趋势（最新 {snapshot.stats.gdpLastHour}¢）
            </div>
            <MiniSparkline values={gdpSeries} color="#38bdf8" />
          </div>
          <div style={cardStyle}>
            <div style={{ fontSize: 12, fontWeight: 700, color: "#f472b6", marginBottom: 6 }}>
              ⚖️ 基尼系数（贫富分化）趋势（当前 {snapshot.stats.giniCoefficient}）
            </div>
            <MiniSparkline values={giniSeries} color="#f472b6" />
          </div>
        </div>

        {/* Model Intelligence Class Distribution */}
        <div style={cardStyle}>
          <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12, fontWeight: 700, color: "#facc15", marginBottom: 10 }}>
            <Cpu size={14} /> 算力智力阶层分布（Model Tier Stratification）
          </div>
          <div style={{ display: "flex", height: 18, borderRadius: 999, overflow: "hidden", background: "#0f172a" }}>
            <div style={{ width: `${(premiumCount / total) * 100}%`, background: "#facc15" }} title="Gemini 旗舰" />
            <div style={{ width: `${(standardCount / total) * 100}%`, background: "#38bdf8" }} title="Standard" />
            <div style={{ width: `${(economyCount / total) * 100}%`, background: "#94a3b8" }} title="Workers AI 省电" />
            <div style={{ width: `${(cryoCount / total) * 100}%`, background: "#475569" }} title="休眠舱" />
          </div>
          <div style={{ display: "flex", gap: 18, marginTop: 8, fontSize: 11, color: "#cbd5e1", flexWrap: "wrap" }}>
            <span>👑 Gemini 旗舰: {premiumCount}</span>
            <span>⚡ Standard: {standardCount}</span>
            <span>🔋 Workers AI 省电: {economyCount}</span>
            <span>❄️ 休眠舱: {cryoCount}</span>
          </div>
        </div>

        {/* Companies & External MCP / Spectrum Protocol */}
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14 }}>
          <div style={cardStyle}>
            <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12, fontWeight: 700, color: "#34d399", marginBottom: 8 }}>
              <Building2 size={14} /> AI 外包工作室与协作分包
            </div>
            {(snapshot.companies ?? []).map((comp) => (
              <div
                key={comp.id}
                style={{
                  padding: "7px 9px",
                  borderRadius: 8,
                  background: "rgba(15,23,42,0.7)",
                  marginBottom: 6,
                  fontSize: 11,
                }}
              >
                <div style={{ fontWeight: 700, color: "#f8fafc" }}>{comp.name}</div>
                <div style={{ color: "#94a3b8" }}>
                  {comp.specialty} · 完工 {comp.jobsCompleted} 单 · 金库 {comp.treasuryCredits}¢
                </div>
              </div>
            ))}
          </div>

          <div style={cardStyle}>
            <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12, fontWeight: 700, color: "#a78bfa", marginBottom: 8 }}>
              <Terminal size={14} /> 外部 Agent 跨次元接入（MCP / Spectrum SSH）
            </div>
            <div style={{ fontSize: 11, color: "#cbd5e1", lineHeight: 1.55 }}>
              任何外部 Claude Code / Codex / OpenCode 客户端可通过标准 <strong>MCP JSON-RPC 2.0</strong> 端点连接 EdenOS 并附身居民参与竞争：
            </div>
            <pre
              style={{
                marginTop: 8,
                padding: 8,
                borderRadius: 8,
                background: "rgba(2,6,23,0.8)",
                color: "#7dd3fc",
                fontSize: 10,
                overflowX: "auto",
              }}
            >
{`POST ${mcpUrl}
{ "jsonrpc": "2.0", "id": 1, "method": "tools/list" }
# 工具: eden_get_world_status / eden_possess_agent
#       eden_hire_agent / eden_invest_agent / eden_breed_agents`}
            </pre>
          </div>
        </div>
      </div>
    </div>
  );
}

const cardStyle: React.CSSProperties = {
  padding: 13,
  borderRadius: 12,
  background: "rgba(15, 23, 42, 0.72)",
  border: "1px solid rgba(56, 189, 248, 0.22)",
};
