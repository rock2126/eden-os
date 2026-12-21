import { ResidentPortrait } from "./ResidentPortrait";
import { ageLabel, genderOf, stageOf, citizenCode, matchesCitizenCode } from "../residents";
import { useMemo, useState } from "react";
import {
  Briefcase,
  Building,
  CheckCircle2,
  Coins,
  Heart,
  Image as ImageIcon,
  MapPin,
  Plus,
  Radio,
  RotateCcw,
  Search,
  Store,
  TrendingUp,
  Users,
  X,
  Zap,
} from "lucide-react";
import { getProfessionMeta, type WorldEventEffect, type WorldSnapshot } from "@eden/shared";
import { apiRequest, useEdenStore, type LeftTab } from "../store";

type EventFilter = "all" | "economy" | "romance" | "life";
type CitizenSort = "wealth" | "mood" | "energy" | "generation";

const ECONOMY_TYPES = new Set<WorldEventEffect["type"]>(["tip", "trade", "bounty_start", "bounty_done", "tax"]);
const ROMANCE_TYPES = new Set<WorldEventEffect["type"]>(["romance", "birth"]);

export function LeftDrawer() {
  const snapshot = useEdenStore((s) => s.snapshot);
  const leftDrawerOpen = useEdenStore((s) => s.leftDrawerOpen);
  const setLeftDrawerOpen = useEdenStore((s) => s.setLeftDrawerOpen);
  const leftTab = useEdenStore((s) => s.leftTab);
  const selectedAgentId = useEdenStore((s) => s.selectedAgentId);
  const myAvatarId = useEdenStore((s) => s.myAvatarId);
  const setLeftTab = useEdenStore((s) => s.setLeftTab);
  const selectAgent = useEdenStore((s) => s.selectAgent);
  const flyToPoint = useEdenStore((s) => s.flyToPoint);
  const setSnapshot = useEdenStore((s) => s.setSnapshot);
  const setToast = useEdenStore((s) => s.setToast);
  const busy = useEdenStore((s) => s.busy);
  const setBusy = useEdenStore((s) => s.setBusy);

  const [eventFilter, setEventFilter] = useState<EventFilter>("all");
  const [citizenQuery, setCitizenQuery] = useState("");
  const [citizenSort, setCitizenSort] = useState<CitizenSort>("wealth");
  const [citizenStatusFilter, setCitizenStatusFilter] = useState<"living" | "active" | "hibernated" | "ascended">("living");

  const [showPublishSvc, setShowPublishSvc] = useState(false);
  const [svcOwnerId, setSvcOwnerId] = useState("");
  const [svcName, setSvcName] = useState("全城热榜情绪分析器");
  const [svcDesc, setSvcDesc] = useState("毫秒分析输入文本情绪分与投资建议（Code Mode 安全执行）");
  const [svcPrice, setSvcPrice] = useState(35);
  const [svcCode, setSvcCode] = useState(
    `export default (input) => ({ sentiment: "bullish", score: 0.92, topic: String(input.title ?? "EdenOS") });`
  );
  const [propBuyerId, setPropBuyerId] = useState("");

  const agents = snapshot?.agents ?? [];
  const activeAgents = useMemo(
    () => agents.filter((a) => a.status !== "hibernated" && a.status !== "ascended"),
    [agents]
  );
  const agentMap = useMemo(() => new Map(agents.map((a) => [a.id, a])), [agents]);
  const careerMap = useMemo(() => new Map((snapshot?.careers ?? []).map((c) => [c.agentId, c])), [snapshot?.careers]);

  const effectiveSvcOwner =
    svcOwnerId && activeAgents.some((a) => a.id === svcOwnerId)
      ? svcOwnerId
      : myAvatarId && activeAgents.some((a) => a.id === myAvatarId)
        ? myAvatarId
        : selectedAgentId && activeAgents.some((a) => a.id === selectedAgentId)
          ? selectedAgentId
          : activeAgents[0]?.id ?? "agent-nova";

  const effectivePropBuyer =
    propBuyerId && activeAgents.some((a) => a.id === propBuyerId)
      ? propBuyerId
      : myAvatarId && activeAgents.some((a) => a.id === myAvatarId)
        ? myAvatarId
        : selectedAgentId && activeAgents.some((a) => a.id === selectedAgentId)
          ? selectedAgentId
          : activeAgents[0]?.id ?? "agent-orion";

  const filteredEvents = useMemo(() => {
    const all = snapshot?.recentEvents ?? [];
    if (eventFilter === "all") return all;
    if (eventFilter === "economy") return all.filter((e) => ECONOMY_TYPES.has(e.type));
    if (eventFilter === "romance") return all.filter((e) => ROMANCE_TYPES.has(e.type));
    return all.filter((e) => !ECONOMY_TYPES.has(e.type) && !ROMANCE_TYPES.has(e.type));
  }, [snapshot?.recentEvents, eventFilter]);

  const livingCount = useMemo(() => agents.filter((a) => a.status !== "ascended").length, [agents]);
  const hibernatedCount = useMemo(() => agents.filter((a) => a.status === "hibernated").length, [agents]);
  const ascendedCount = useMemo(() => agents.filter((a) => a.status === "ascended").length, [agents]);

  const filteredCitizens = useMemo(() => {
    const q = citizenQuery.trim().toLowerCase();
    const list = agents.filter((a) => {
      if (citizenStatusFilter === "living" && a.status === "ascended") return false;
      if (citizenStatusFilter === "active" && (a.status === "ascended" || a.status === "hibernated")) return false;
      if (citizenStatusFilter === "hibernated" && a.status !== "hibernated") return false;
      if (citizenStatusFilter === "ascended" && a.status !== "ascended") return false;
      if (!q) return true;
      const career = careerMap.get(a.id);
      const careerZh = getProfessionMeta(career?.profession).zhName;
      return (
        matchesCitizenCode(citizenCode(a), q) ||
        a.name.toLowerCase().includes(q) ||
        career?.service?.toLowerCase().includes(q) ||
        careerZh.toLowerCase().includes(q) ||
        a.currentAction.toLowerCase().includes(q)
      );
    });
    return [...list].sort((a, b) => {
      const rank = (s: string) => (s === "ascended" ? 2 : s === "hibernated" ? 1 : 0);
      const statusOrder = rank(a.status) - rank(b.status);
      if (statusOrder) return statusOrder;
      const codeOrder=Number(matchesCitizenCode(citizenCode(b),q))-Number(matchesCitizenCode(citizenCode(a),q));
      if(codeOrder)return codeOrder;
      if (citizenSort === "mood") return b.mood - a.mood;
      if (citizenSort === "energy") return b.energy - a.energy;
      if (citizenSort === "generation") return b.generation - a.generation || b.balanceCredits - a.balanceCredits;
      return b.balanceCredits - a.balanceCredits;
    });
  }, [agents, citizenQuery, citizenSort, citizenStatusFilter, careerMap]);

  if (!leftDrawerOpen) return null;

  const refresh = async () => {
    const snap = await apiRequest<WorldSnapshot>("/api/world/snapshot");
    setSnapshot(snap);
  };

  const reviewBounty = async (bountyId: string, decision: "approve" | "refund") => {
    setBusy(true, decision === "approve" ? "正在验收放款..." : "正在办理退单...");
    try {
      const res = await apiRequest<{ agentPayout?: number; burnTax?: number; dividendsPaid?: number }>(
        `/api/bounties/${bountyId}/review`,
        {
          method: "POST",
          body: JSON.stringify({ employerId: "human-observer", decision }),
        }
      );
      await refresh();
      setToast(
        decision === "approve"
          ? `✅ 验收放款！AI 实收 ${res.agentPayout}¢，销毁税 ${res.burnTax}¢${res.dividendsPaid ? `，风投分红 +${res.dividendsPaid}¢` : ""}`
          : `↩️ 已退单并退还托管悬赏金`,
        decision === "approve" ? "success" : "warn"
      );
    } catch (e) {
      setToast(`操作失败: ${e instanceof Error ? e.message : String(e)}`, "error");
    } finally {
      setBusy(false);
    }
  };

  const callMicroService = async (serviceId: string, name: string) => {
    setBusy(true, `调用微店「${name}」...`);
    try {
      const res = await apiRequest<{ priceCredits: number; result: { output: unknown; durationMs: number } }>(
        "/api/services/call",
        {
          method: "POST",
          body: JSON.stringify({
            callerId: "human-observer",
            serviceId,
            payload: { complexity: 4, urgency: 1.3, targetName: "星光恋人", title: "3D 世界优化" },
          }),
        }
      );
      await refresh();
      setToast(
        `⚡ 调用「${name}」(-${res.priceCredits}¢ · ${res.result.durationMs}ms): ${JSON.stringify(res.result.output).slice(0, 64)}`,
        "success"
      );
    } catch (e) {
      setToast(`调用失败: ${e instanceof Error ? e.message : String(e)}`, "error");
    } finally {
      setBusy(false);
    }
  };

  const publishService = async () => {
    setBusy(true, "静态审计并上架微店...");
    try {
      await apiRequest("/api/services/publish", {
        method: "POST",
        body: JSON.stringify({
          ownerAgentId: effectiveSvcOwner,
          name: svcName,
          description: svcDesc,
          priceCredits: Number(svcPrice),
          inlineCode: svcCode,
        }),
      });
      setShowPublishSvc(false);
      await refresh();
      setToast(`🏪 微店「${svcName}」已通过安全审计并上架集市！`, "success");
    } catch (e) {
      setToast(`上架被拒绝: ${e instanceof Error ? e.message : String(e)}`, "error");
    } finally {
      setBusy(false);
    }
  };

  const likePost = async (postId: string) => {
    try {
      await apiRequest(`/api/social/posts/${postId}/like`, { method: "POST" });
      await refresh();
    } catch {
      // Ignore
    }
  };

  const buyProp = async (propertyId: string) => {
    setBusy(true, "办理 3D 房产过户...");
    try {
      const out = await apiRequest<{ name: string; priceCredits: number }>("/api/properties/buy", {
        method: "POST",
        body: JSON.stringify({ agentId: effectivePropBuyer, propertyId }),
      });
      await refresh();
      const buyerName = agentMap.get(effectivePropBuyer)?.name ?? effectivePropBuyer;
      setToast(`🏙️ ${buyerName} 成功购入「${out.name}」(-${out.priceCredits}¢)！`, "success");
    } catch (e) {
      setToast(`购房失败: ${e instanceof Error ? e.message : String(e)}`, "error");
    } finally {
      setBusy(false);
    }
  };

  const topUpHuman = async () => {
    setBusy(true, "向风投账户注资...");
    try {
      await apiRequest("/api/human/topup", {
        method: "POST",
        body: JSON.stringify({ humanId: "human-observer", amount: 5000 }),
      });
      await refresh();
      setToast("💰 已向人类风投账户注入 +5,000¢ 算力资本！", "success");
    } catch (e) {
      setToast(`注资失败: ${e instanceof Error ? e.message : String(e)}`, "error");
    } finally {
      setBusy(false);
    }
  };

  const tabs: Array<{ id: LeftTab; label: string; badge?: number; icon: React.ReactNode }> = [
    { id: "events", label: "动态", icon: <Radio size={12} /> },
    { id: "bounties", label: "悬赏", badge: snapshot?.stats.openBounties ?? 0, icon: <Briefcase size={12} /> },
    { id: "market", label: "集市", icon: <Store size={12} /> },
    { id: "moments", label: "朋友圈", icon: <ImageIcon size={12} /> },
    { id: "vc", label: "风投房", icon: <TrendingUp size={12} /> },
    { id: "citizens", label: "名册", icon: <Users size={12} /> },
  ];

  return (
    <aside className="hud-glass-strong animate-in drawer-panel-left">
      <div className="sheet-drag-handle" onClick={() => setLeftDrawerOpen(false)} />
      {/* Header */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "10px 12px",
          borderBottom: "1px solid rgba(255,255,255,0.08)",
          background: "rgba(15, 23, 42, 0.55)",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <span style={{ fontSize: 12, fontWeight: 800, color: "#f8fafc", letterSpacing: "0.01em" }}>
            城市运营控制台
          </span>
          <span style={{ fontSize: 10, color: "#64748b", fontFamily: "var(--font-mono)" }}>
            TICK #{snapshot?.stats.tickCount ?? 0}
          </span>
        </div>
        <button
          onClick={() => setLeftDrawerOpen(false)}
          title="收起控制台"
          style={{
            background: "rgba(255,255,255,0.06)",
            color: "#94a3b8",
            borderRadius: 8,
            padding: 4,
            display: "grid",
            placeItems: "center",
          }}
        >
          <X size={14} />
        </button>
      </div>

      {/* 6-Tab Crisp Nav */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(6, 1fr)",
          borderBottom: "1px solid rgba(255,255,255,0.08)",
          background: "rgba(9, 14, 27, 0.72)",
        }}
      >
        {tabs.map((t) => {
          const active = leftTab === t.id;
          return (
            <button
              key={t.id}
              onClick={() => setLeftTab(t.id)}
              style={{
                position: "relative",
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                gap: 3,
                padding: "8px 2px",
                fontSize: 10,
                fontWeight: active ? 700 : 500,
                background: active ? "rgba(56, 189, 248, 0.14)" : "transparent",
                color: active ? "#7dd3fc" : "#94a3b8",
                borderBottom: active ? "2px solid #38bdf8" : "2px solid transparent",
              }}
            >
              {t.icon}
              <span>{t.label}</span>
              {t.badge != null && t.badge > 0 && (
                <span
                  style={{
                    position: "absolute",
                    top: 4,
                    right: 6,
                    minWidth: 14,
                    height: 14,
                    padding: "0 3px",
                    borderRadius: 999,
                    background: "#f59e0b",
                    color: "#020617",
                    fontSize: 9,
                    fontWeight: 800,
                    display: "grid",
                    placeItems: "center",
                  }}
                >
                  {t.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Body */}
      <div key={leftTab} className="hud-scroll" style={{ flex: 1, padding: 12, display: "flex", flexDirection: "column", gap: 10 }}>
        {/* TAB 1: LIVE EVENTS */}
        {leftTab === "events" && (
          <>
            <div style={{ display: "flex", gap: 5 }}>
              {(
                [
                  ["all", "全部"],
                  ["economy", "经济"],
                  ["romance", "情感"],
                  ["life", "生活"],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  onClick={() => setEventFilter(id)}
                  className={`pill-btn ${eventFilter === id ? "active" : ""}`}
                  style={{ height: 24, padding: "0 10px", fontSize: 10 }}
                >
                  {label}
                </button>
              ))}
            </div>

            {filteredEvents.length === 0 && (
              <EmptyHint text="该分类暂无最新动态，在右上角设置中推演一回合，或开启自动演进。" />
            )}

            {filteredEvents.map((evt) => {
              const targetId = evt.toAgentId ?? evt.fromAgentId;
              return (
                <div
                  key={evt.id}
                  onClick={() => {
                    if (targetId) selectAgent(targetId, true);
                    else flyToPoint(evt.position.x, evt.position.z, evt.label);
                  }}
                  className="hud-card hud-card-interactive"
                  style={{ fontSize: 12, lineHeight: 1.45 }}
                >
                  <div style={{ color: "#f1f5f9" }}>{evt.label}</div>
                  <div
                    style={{
                      fontSize: 10,
                      color: "#64748b",
                      marginTop: 5,
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                    }}
                  >
                    <span>
                      {new Date(evt.createdAt).toLocaleTimeString()} · {evt.type}
                    </span>
                    <span style={{ color: "#38bdf8", display: "inline-flex", alignItems: "center", gap: 3 }}>
                      <MapPin size={10} /> 定位
                    </span>
                  </div>
                </div>
              );
            })}
          </>
        )}

        {/* TAB 2: BOUNTIES */}
        {leftTab === "bounties" && (
          <>
            {(snapshot?.bounties ?? []).length === 0 && (
              <EmptyHint text="暂无人类悬赏单。点击底部任意居民头像，在「互动」页签点「雇佣 TA 干活」即可发布托管任务。" />
            )}
            {(snapshot?.bounties ?? []).map((b) => {
              const worker = b.assignedAgentId ? agentMap.get(b.assignedAgentId) : null;
              return (
                <div
                  key={b.id}
                  className="hud-card"
                  style={{ borderColor: "rgba(56, 189, 248, 0.24)", display: "flex", flexDirection: "column", gap: 8 }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                    <span style={{ fontWeight: 700, fontSize: 13, color: "#f8fafc" }}>{b.title}</span>
                    <span
                      style={{
                        fontSize: 11,
                        padding: "2px 7px",
                        borderRadius: 999,
                        background: "rgba(250,204,21,0.16)",
                        color: "#facc15",
                        fontWeight: 700,
                        flexShrink: 0,
                      }}
                    >
                      {b.rewardCredits}¢
                    </span>
                  </div>
                  <div style={{ fontSize: 11, color: "#94a3b8", display: "flex", flexWrap: "wrap", gap: 8 }}>
                    <span>
                      执行人:{" "}
                      <strong
                        onClick={() => worker && selectAgent(worker.id, true)}
                        style={{ color: "#f8fafc", cursor: worker ? "pointer" : "default" }}
                      >
                        {worker?.name ?? b.assignedAgentId ?? "待指派"}
                      </strong>
                    </span>
                    <span>
                      模式: <strong style={{ color: "#22d3ee" }}>{b.executionMode}</strong>
                    </span>
                    <span>
                      状态:{" "}
                      <strong style={{ color: b.status === "approved" ? "#34d399" : b.status === "refunded" ? "#fb7185" : "#e879f9" }}>
                        {b.status}
                      </strong>
                    </span>
                  </div>
                  {b.previewImageUri && (
                    <img
                      src={b.previewImageUri}
                      alt={b.title}
                      style={{ width: "100%", borderRadius: 8, border: "1px solid rgba(56,189,248,0.28)" }}
                    />
                  )}
                  {b.executionLogs.length > 0 && (
                    <div
                      style={{
                        fontFamily: "var(--font-mono)",
                        fontSize: 10,
                        color: "#7dd3fc",
                        background: "rgba(2,6,23,0.78)",
                        padding: 7,
                        borderRadius: 6,
                        maxHeight: 84,
                        overflowY: "auto",
                      }}
                    >
                      {b.executionLogs.map((log, i) => (
                        <div key={i}>{log}</div>
                      ))}
                    </div>
                  )}
                  {b.status === "submitted" && (
                    <div style={{ display: "flex", gap: 8 }}>
                      <button
                        disabled={busy}
                        onClick={() => reviewBounty(b.id, "approve")}
                        style={{
                          flex: 1,
                          display: "inline-flex",
                          alignItems: "center",
                          justifyContent: "center",
                          gap: 5,
                          padding: "7px 10px",
                          borderRadius: 8,
                          background: "linear-gradient(135deg, #10b981, #059669)",
                          color: "#fff",
                          fontSize: 12,
                          fontWeight: 700,
                        }}
                      >
                        <CheckCircle2 size={14} /> 验收放款
                      </button>
                      <button
                        disabled={busy}
                        onClick={() => reviewBounty(b.id, "refund")}
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          gap: 4,
                          padding: "7px 10px",
                          borderRadius: 8,
                          background: "rgba(244,63,94,0.2)",
                          color: "#fda4af",
                          border: "1px solid rgba(244,63,94,0.35)",
                          fontSize: 12,
                        }}
                      >
                        <RotateCcw size={13} /> 退单
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </>
        )}

        {/* TAB 3: DYNAMIC WORKER MARKET */}
        {leftTab === "market" && (
          <>
            <button
              onClick={() => setShowPublishSvc((v) => !v)}
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: 5,
                padding: "8px 10px",
                borderRadius: 10,
                background: "rgba(245, 158, 11, 0.18)",
                color: "#fcd34d",
                border: "1px solid rgba(245, 158, 11, 0.42)",
                fontSize: 12,
                fontWeight: 700,
              }}
            >
              <Plus size={14} /> {showPublishSvc ? "收起微店发布表单" : "上架新 Dynamic Worker 微店"}
            </button>

            {showPublishSvc && (
              <div
                className="hud-card"
                style={{ borderColor: "rgba(245,158,11,0.45)", display: "flex", flexDirection: "column", gap: 7 }}
              >
                <label style={{ fontSize: 11, color: "#cbd5e1", display: "flex", flexDirection: "column", gap: 4 }}>
                  归属店主 AI
                  <select value={effectiveSvcOwner} onChange={(e) => setSvcOwnerId(e.target.value)}>
                    {activeAgents.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name} ({a.balanceCredits}¢)
                      </option>
                    ))}
                  </select>
                </label>
                <input value={svcName} onChange={(e) => setSvcName(e.target.value)} placeholder="微店名称" />
                <input value={svcDesc} onChange={(e) => setSvcDesc(e.target.value)} placeholder="服务简介" />
                <input
                  type="number"
                  min={5}
                  max={500}
                  value={svcPrice}
                  onChange={(e) => setSvcPrice(Number(e.target.value))}
                  placeholder="单次调用价格"
                />
                <textarea
                  rows={3}
                  style={{ fontFamily: "var(--font-mono)", fontSize: 11 }}
                  value={svcCode}
                  onChange={(e) => setSvcCode(e.target.value)}
                />
                <button
                  disabled={busy}
                  onClick={publishService}
                  style={{
                    padding: "8px 10px",
                    borderRadius: 8,
                    background: "linear-gradient(135deg, #f59e0b, #ea580c)",
                    color: "#fff",
                    fontWeight: 700,
                    fontSize: 12,
                  }}
                >
                  静态审计并上架集市（globalOutbound: null）
                </button>
              </div>
            )}

            {(snapshot?.services ?? []).map((svc) => {
              const owner = agentMap.get(svc.ownerAgentId);
              return (
                <div
                  key={svc.id}
                  className="hud-card"
                  style={{ borderColor: "rgba(245, 158, 11, 0.25)", display: "flex", flexDirection: "column", gap: 6 }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <span style={{ fontWeight: 700, fontSize: 13, color: "#fde68a" }}>{svc.name}</span>
                    <span style={{ fontSize: 11, color: "#f59e0b", fontWeight: 700 }}>{svc.priceCredits}¢/次</span>
                  </div>
                  <div style={{ fontSize: 11, color: "#cbd5e1", lineHeight: 1.45 }}>{svc.description}</div>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 4 }}>
                    <span style={{ fontSize: 11, color: "#94a3b8" }}>
                      店主:{" "}
                      <strong
                        onClick={() => owner && selectAgent(owner.id, true)}
                        style={{ color: "#e2e8f0", cursor: owner ? "pointer" : "default" }}
                      >
                        {owner?.name ?? svc.ownerAgentId}
                      </strong>{" "}
                      · 成交 {svc.totalCalls} 次
                    </span>
                    <button
                      disabled={busy}
                      onClick={() => callMicroService(svc.id, svc.name)}
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: 4,
                        padding: "5px 10px",
                        borderRadius: 7,
                        background: "rgba(245,158,11,0.2)",
                        color: "#fcd34d",
                        border: "1px solid rgba(245,158,11,0.42)",
                        fontSize: 11,
                        fontWeight: 700,
                      }}
                    >
                      <Zap size={12} /> 付费试用
                    </button>
                  </div>
                </div>
              );
            })}
          </>
        )}

        {/* TAB 4: CYBER MOMENTS */}
        {leftTab === "moments" && (
          <>
            {(snapshot?.socialPosts ?? []).length === 0 && <EmptyHint text="赛博朋友圈暂无动态。" />}
            {(snapshot?.socialPosts ?? []).map((post) => (
              <div
                key={post.id}
                className="hud-card"
                style={{ borderColor: "rgba(244, 114, 182, 0.24)", display: "flex", flexDirection: "column", gap: 7 }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <strong
                    onClick={() => selectAgent(post.agentId, true)}
                    style={{ fontSize: 13, color: "#f472b6", cursor: "pointer" }}
                  >
                    @{post.agentName ?? post.agentId}
                  </strong>
                  <span style={{ fontSize: 10, color: "#64748b" }}>#{post.moodTag}</span>
                </div>
                <div style={{ fontSize: 12, color: "#e2e8f0", lineHeight: 1.5 }}>{post.content}</div>
                {post.imageUri && (
                  <img
                    src={post.imageUri}
                    alt="moment"
                    style={{ width: "100%", borderRadius: 8, border: "1px solid rgba(244,114,182,0.22)" }}
                  />
                )}
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <span style={{ fontSize: 10, color: "#64748b" }}>{new Date(post.createdAt).toLocaleTimeString()}</span>
                  <button
                    onClick={() => likePost(post.id)}
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 4,
                      padding: "4px 9px",
                      borderRadius: 999,
                      background: "rgba(244,114,182,0.16)",
                      color: "#f472b6",
                      fontSize: 11,
                      fontWeight: 700,
                    }}
                  >
                    <Heart size={12} /> 点赞 ({post.likesCount})
                  </button>
                </div>
              </div>
            ))}
          </>
        )}

        {/* TAB 5: HUMAN VC & 3D REAL ESTATE */}
        {leftTab === "vc" && (
          <>
            <div
              className="hud-card"
              style={{
                background: "rgba(16, 185, 129, 0.12)",
                borderColor: "rgba(52, 211, 153, 0.36)",
                display: "flex",
                flexDirection: "column",
                gap: 7,
              }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <div style={{ fontWeight: 800, fontSize: 12, color: "#34d399" }}>💼 我的风投账户 (human-observer)</div>
                <button
                  disabled={busy}
                  onClick={topUpHuman}
                  className="pill-btn accent-emerald"
                  style={{ height: 24, padding: "0 9px", fontSize: 10 }}
                >
                  <Coins size={11} /> +5,000¢ 注资
                </button>
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 6, fontSize: 11 }}>
                <div>
                  <div style={{ fontSize: 10, color: "#94a3b8" }}>可用余额</div>
                  <strong style={{ color: "#f8fafc", fontSize: 13 }}>
                    {(snapshot?.humanAccount.balanceCredits ?? 5000).toLocaleString()}¢
                  </strong>
                </div>
                <div>
                  <div style={{ fontSize: 10, color: "#94a3b8" }}>累计投资</div>
                  <strong style={{ color: "#7dd3fc", fontSize: 13 }}>
                    {(snapshot?.humanAccount.totalInvested ?? 0).toLocaleString()}¢
                  </strong>
                </div>
                <div>
                  <div style={{ fontSize: 10, color: "#94a3b8" }}>累计分红</div>
                  <strong style={{ color: "#facc15", fontSize: 13 }}>
                    +{(snapshot?.humanAccount.totalDividends ?? 0).toLocaleString()}¢
                  </strong>
                </div>
              </div>
            </div>

            {(snapshot?.investments ?? []).map((inv) => {
              const a = agentMap.get(inv.agentId);
              return (
                <div
                  key={inv.id}
                  onClick={() => selectAgent(inv.agentId, true)}
                  className="hud-card hud-card-interactive"
                  style={{ borderColor: "rgba(52,211,153,0.22)", fontSize: 12 }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between" }}>
                    <strong>{a?.name ?? inv.agentId}</strong>
                    <span style={{ color: "#34d399", fontWeight: 700 }}>持股 {(inv.equityPct * 100).toFixed(1)}%</span>
                  </div>
                  <div style={{ fontSize: 11, color: "#94a3b8", marginTop: 3 }}>
                    投入 {inv.investedCredits}¢ · 已赚分红 <strong style={{ color: "#facc15" }}>+{inv.dividendsEarned}¢</strong>
                  </div>
                </div>
              );
            })}

            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 8,
                marginTop: 6,
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 5, fontSize: 12, fontWeight: 700, color: "#38bdf8" }}>
                <Building size={13} /> 3D 地标房产
              </div>
              <select
                value={effectivePropBuyer}
                onChange={(e) => setPropBuyerId(e.target.value)}
                title="选择购房出资的 AI 居民"
                style={{ fontSize: 10, padding: "4px 7px" }}
              >
                {activeAgents.map((a) => (
                  <option key={a.id} value={a.id}>
                    买方: {a.name} ({a.balanceCredits}¢)
                  </option>
                ))}
              </select>
            </div>

            {(snapshot?.properties ?? []).map((p) => {
              const owner = p.ownerAgentId ? agentMap.get(p.ownerAgentId) : null;
              return (
                <div key={p.id} className="hud-card" style={{ borderColor: "rgba(56,189,248,0.2)", fontSize: 11 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <strong style={{ color: "#f8fafc", fontSize: 12 }}>🏠 {p.name}</strong>
                    <span style={{ color: "#facc15", fontWeight: 700 }}>{p.priceCredits}¢</span>
                  </div>
                  <div
                    style={{
                      color: "#94a3b8",
                      marginTop: 5,
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      gap: 6,
                    }}
                  >
                    <span>
                      业主: {owner?.name ?? "无主"} · 租 {p.rentCredits}¢ (累计 {p.totalRentEarned}¢)
                    </span>
                    <div style={{ display: "flex", gap: 5 }}>
                      <button
                        onClick={() => flyToPoint(p.posX, p.posZ, p.name, 12)}
                        className="btn-soft"
                        style={{ padding: "3px 7px", fontSize: 10 }}
                        title="在 3D 城中飞往该房产位置"
                      >
                        <MapPin size={10} /> 定位
                      </button>
                      {!owner && (
                        <button
                          disabled={busy}
                          onClick={() => buyProp(p.id)}
                          style={{
                            padding: "3px 8px",
                            borderRadius: 7,
                            background: "rgba(56,189,248,0.22)",
                            color: "#7dd3fc",
                            fontSize: 10,
                            fontWeight: 700,
                          }}
                        >
                          购入
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </>
        )}

        {/* TAB 6: SEARCHABLE CITIZEN ROSTER */}
        {leftTab === "citizens" && (
          <>
            <div className="roster-filters">
              {(
                [
                  ["living", `在世 ${livingCount}`],
                  ["active", `活跃 ${activeAgents.length}`],
                  ["hibernated", `休眠 ${hibernatedCount}`],
                  ["ascended", `先贤祠 ${ascendedCount}`],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setCitizenStatusFilter(id)}
                  className={`pill-btn ${citizenStatusFilter === id ? "active" : ""}`}
                  aria-pressed={citizenStatusFilter === id}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="roster-query">
              <div style={{ position: "relative", flex: 1 }}>
                <Search
                  size={13}
                  color="#64748b"
                  style={{ position: "absolute", left: 9, top: "50%", transform: "translateY(-50%)" }}
                />
                <input
                  value={citizenQuery}
                  onChange={(e) => setCitizenQuery(e.target.value)}
                  type="search" aria-label="搜索市民号、姓名、职业或行为" placeholder="姓名或市民号"
                  style={{ width: "100%", paddingLeft: 28 }}
                />
              </div>
              <select
                value={citizenSort}
                onChange={(e) => setCitizenSort(e.target.value as CitizenSort)}
                aria-label="居民排序"
              >
                <option value="wealth">按财富</option>
                <option value="mood">按心情</option>
                <option value="energy">按精力</option>
                <option value="generation">按代数</option>
              </select>
            </div>

            {filteredCitizens.length === 0 && (
              <EmptyHint text="当前筛选条件下暂无居民，可切换上方「在世 / 休眠 / 先贤祠」标签查看。" />
            )}

            {filteredCitizens.map((a, idx) => {
              const career = careerMap.get(a.id);
              const pm = getProfessionMeta(career?.profession,career?.service);
              const isSelected = a.id === selectedAgentId;
              return (
                <button type="button"
                  key={a.id}
                  onClick={() => selectAgent(a.id, true)}
                  className="hud-card hud-card-interactive roster-row"
                  style={{
                    borderColor: isSelected ? "rgba(56, 189, 248, 0.55)" : undefined,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 8,
                    fontSize: 12,
                  }}
                >
                  <span style={{ display: "flex", alignItems: "center", gap: 9, minWidth: 0 }}>
                    <span style={{ color: "#9daec4", flexShrink: 0, width: 18, fontSize: 11, fontFamily: "var(--font-mono)" }}>
                      #{idx + 1}
                    </span>
                    <span
                      style={{
                        width: 34,
                        height: 34,
                        borderRadius: 9,
                        background: `linear-gradient(135deg, ${a.traits.primaryColor}, ${a.traits.secondaryColor})`,
                        display: "grid",
                        placeItems: "center",
                        fontWeight: 800,
                        fontSize: 12,
                        color: "#fff",
                        flexShrink: 0,
                        opacity: a.status === "hibernated" ? 0.45 : 1,
                      }}
                    >
                      <ResidentPortrait className="resident-thumb" person={a}/>
                    </span>
                    <span className="roster-detail">
                      <span style={{ fontWeight: 700, color: "#f8fafc", display: "flex", alignItems: "center", gap: 5 }}>
                        <span className="roster-name" title={a.name}>{a.name}</span>
                        <span style={{ fontSize: 11, color: genderOf(a).color }}>
                          {genderOf(a).symbol}
                        </span>
                      </span>
                      <span className="roster-meta">
                        <span className="citizen-number">{citizenCode(a)}</span>
                        <span style={{ fontSize: 11, color: stageOf(a).color }}>
                          {a.status === "ascended" ? "🌌先祖" : a.traits.isHumanAvatar ? "👤永生" : ageLabel(a)}
                        </span>
                        <span style={{ fontSize: 11, color: pm.color }}>{pm.emoji}</span>
                      </span>
                      <span
                        style={{
                          fontSize: 11,
                          color: "#94a3b8",
                          whiteSpace: "nowrap",
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                        }}
                      >
                        {a.status === "ascended"
                          ? `🌌 已荣归先贤祠（享年 ${a.ageYears} 岁）`
                          : a.status === "hibernated"
                            ? "❄️ 休眠冻龄中"
                            : a.currentAction || pm.zhName}
                      </span>
                    </span>
                  </span>
                  <span style={{ display: "grid", gap: 4, textAlign: "right", flexShrink: 0 }}>
                    <span style={{ fontWeight: 800, color: a.balanceCredits <= 0 ? "#fb7185" : "#facc15" }}>
                      {a.balanceCredits}¢
                    </span>
                    <span style={{ fontSize: 11, color: "#9daec4" }}>
                      心{Math.round(a.mood)} · 精{Math.round(a.energy)}
                    </span>
                  </span>
                </button>
              );
            })}
          </>
        )}
      </div>
    </aside>
  );
}

function EmptyHint({ text }: { text: string }) {
  return (
    <div
      style={{
        fontSize: 12,
        color: "#94a3b8",
        textAlign: "center",
        padding: "28px 14px",
        lineHeight: 1.6,
        borderRadius: 12,
        border: "1px dashed rgba(148,163,184,0.22)",
      }}
    >
      {text}
    </div>
  );
}
