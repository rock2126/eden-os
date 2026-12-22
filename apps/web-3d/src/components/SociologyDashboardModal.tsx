import {AgentOperations} from "./AgentOperations";
import { BarChart3, Building2, Cpu, Terminal } from "lucide-react";
import { useEdenStore } from "../store";
import { ModalShell } from "./ModalShell";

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
  const rawMax = Math.max(...pts);
  const isFlat = rawMax - min < 1e-9;
  const max = isFlat ? min + 1 : rawMax;
  const yFor = (v: number) => (isFlat ? height / 2 : height - 10 - ((v - min) / (max - min)) * (height - 22));
  const path = pts
    .map((v, i) => {
      const x = (i / Math.max(1, pts.length - 1)) * (width - 16) + 8;
      const y = yFor(v);
      return `${i === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");

  return (
    <svg width="100%" viewBox={`0 0 ${width} ${height}`} style={{ display: "block" }}>
      <path d={path} fill="none" stroke={color} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
      {pts.map((v, i) => {
        const x = (i / Math.max(1, pts.length - 1)) * (width - 16) + 8;
        const y = yFor(v);
        return <circle key={i} cx={x} cy={y} r="3" fill={color} />;
      })}
    </svg>
  );
}

export function SociologyDashboardModal({ open, onClose }: SociologyDashboardModalProps) {
  const snapshot = useEdenStore((s) => s.snapshot);
  if (!snapshot) return null;

  const history = snapshot.metricsHistory ?? [];
  const agents = snapshot.agents.filter((a) => a.status !== "ascended");
  const ascendedCount = snapshot.agents.length - agents.length;
  const total = Math.max(1, agents.length);
  const premiumCount = agents.filter((a) => a.modelTier === "premium" && a.status !== "hibernated").length;
  const standardCount = agents.filter((a) => a.modelTier === "standard" && a.status !== "hibernated").length;
  const economyCount = agents.filter((a) => a.modelTier === "economy" && a.status !== "hibernated").length;
  const cryoCount = agents.filter((a) => a.status === "hibernated").length;

  const gdpSeries = history.length > 0 ? history.map((h) => h.gdpHour) : [snapshot.stats.gdpLastHour];
  const giniSeries = history.length > 0 ? history.map((h) => h.gini) : [snapshot.stats.giniCoefficient];
  const mcpUrl = `${window.location.origin}/api/mcp`;

  return (
    <ModalShell
      open={open}
      onClose={onClose}
      accent="#2dd4bf"
      icon={<BarChart3 size={18} />}
      title="数字社会学观测大盘 & MCP / Spectrum 接入台"
      subtitle={`总流通算力 ${snapshot.stats.totalSupplyCredits.toLocaleString()}¢ · 累计通缩销毁 ${snapshot.stats.totalBurnedTax.toLocaleString()}¢ · 累计推演 #${snapshot.stats.tickCount}`}
    >
      {/* Trend Charts */}
      <div className="modal-two-col">
        <div className="hud-card" style={{ borderColor: "rgba(56, 189, 248, 0.24)" }}>
          <div style={{ fontSize: 12, fontWeight: 700, color: "#38bdf8", marginBottom: 6 }}>
            📈 近期经济 GDP 交易量趋势（最新 {snapshot.stats.gdpLastHour}¢）
          </div>
          <MiniSparkline values={gdpSeries} color="#38bdf8" />
        </div>
        <div className="hud-card" style={{ borderColor: "rgba(244, 114, 182, 0.24)" }}>
          <div style={{ fontSize: 12, fontWeight: 700, color: "#f472b6", marginBottom: 6 }}>
            ⚖️ 基尼系数（贫富分化）趋势（当前 {snapshot.stats.giniCoefficient}）
          </div>
          <MiniSparkline values={giniSeries} color="#f472b6" />
        </div>
      </div>

      {/* Model Intelligence Class Distribution */}
      <div className="hud-card" style={{ borderColor: "rgba(250, 204, 21, 0.24)" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12, fontWeight: 700, color: "#facc15", marginBottom: 10 }}>
          <Cpu size={14} /> 算力智力阶层分布（Model Tier Stratification）
        </div>
        <div style={{ display: "flex", height: 16, borderRadius: 999, overflow: "hidden", background: "#0f172a" }}>
          <div style={{ width: `${(premiumCount / total) * 100}%`, background: "#facc15" }} title="旗舰脑" />
          <div style={{ width: `${(standardCount / total) * 100}%`, background: "#38bdf8" }} title="标准脑" />
          <div style={{ width: `${(economyCount / total) * 100}%`, background: "#94a3b8" }} title="省电脑" />
          <div style={{ width: `${(cryoCount / total) * 100}%`, background: "#475569" }} title="休眠舱" />
        </div>
        <div style={{ display: "flex", gap: 18, marginTop: 8, fontSize: 11, color: "#cbd5e1", flexWrap: "wrap" }}>
          <span>👑 旗舰脑: {premiumCount}</span>
          <span>⚡ 标准脑: {standardCount}</span>
          <span>🔋 省电脑: {economyCount}</span>
          <span>❄️ 休眠舱: {cryoCount}</span>
          <span>🌌 先贤祠: {ascendedCount}</span>
          <span>🏠 城市人口承载上限: {snapshot.stats.carryingCapacity ?? 24}</span>
        </div>
      </div>

      {/* Companies & External MCP / Spectrum Protocol */}
      <div className="modal-two-col">
        <div className="hud-card" style={{ borderColor: "rgba(52, 211, 153, 0.24)" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12, fontWeight: 700, color: "#34d399", marginBottom: 8 }}>
            <Building2 size={14} /> AI 外包工作室与协作分包
          </div>
          {(snapshot.companies ?? []).map((comp) => (
            <div
              key={comp.id}
              style={{
                padding: "8px 10px",
                borderRadius: 9,
                background: "rgba(9, 14, 27, 0.72)",
                border: "1px solid rgba(255,255,255,0.06)",
                marginBottom: 6,
                fontSize: 11,
              }}
            >
              <div style={{ fontWeight: 700, color: "#f8fafc" }}>{comp.name}</div>
              <div style={{ color: "#94a3b8", marginTop: 2 }}>
                {comp.specialty} · 完工 {comp.jobsCompleted} 单 · 金库 {comp.treasuryCredits}¢
              </div>
            </div>
          ))}
        </div>

        <div className="hud-card" style={{ borderColor: "rgba(167, 139, 250, 0.24)" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12, fontWeight: 700, color: "#a78bfa", marginBottom: 8 }}>
            <Terminal size={14} /> 外部 Agent 跨次元接入（MCP / Spectrum SSH）
          </div>
          <div style={{ fontSize: 11, color: "#cbd5e1", lineHeight: 1.55 }}>
            外部客户端可匿名查询世界状态。调用其他工具时，请使用管理员签发的 Bearer 凭证。
          </div>
          <pre
            style={{
              marginTop: 8,
              padding: 9,
              borderRadius: 9,
              background: "rgba(2, 6, 23, 0.85)",
              border: "1px solid rgba(167, 139, 250, 0.22)",
              color: "#7dd3fc",
              fontFamily: "var(--font-mono)",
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
      <AgentOperations />
    </ModalShell>
  );
}
