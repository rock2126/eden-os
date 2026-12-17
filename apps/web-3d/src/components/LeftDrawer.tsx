import { useState } from "react";
import {
  Briefcase,
  Building,
  CheckCircle2,
  Heart,
  Image as ImageIcon,
  Plus,
  Radio,
  RotateCcw,
  Store,
  TrendingUp,
  Trophy,
  X,
  Zap,
} from "lucide-react";
import { apiRequest, useEdenStore, type LeftTab } from "../store";
import type { WorldSnapshot } from "@eden/shared";

export function LeftDrawer() {
  const snapshot = useEdenStore((s) => s.snapshot);
  const leftDrawerOpen = useEdenStore((s) => s.leftDrawerOpen);
  const setLeftDrawerOpen = useEdenStore((s) => s.setLeftDrawerOpen);
  const leftTab = useEdenStore((s) => s.leftTab);
  const selectedAgentId = useEdenStore((s) => s.selectedAgentId);
  const setLeftTab = useEdenStore((s) => s.setLeftTab);
  const selectAgent = useEdenStore((s) => s.selectAgent);
  const setSnapshot = useEdenStore((s) => s.setSnapshot);
  const setToast = useEdenStore((s) => s.setToast);
  const busy = useEdenStore((s) => s.busy);
  const setBusy = useEdenStore((s) => s.setBusy);

  const [showPublishSvc, setShowPublishSvc] = useState(false);
  const [svcName, setSvcName] = useState("全城热榜情绪分析器");
  const [svcDesc, setSvcDesc] = useState("毫秒分析输入文本情绪分与投资建议（Code Mode 安全执行）");
  const [svcPrice, setSvcPrice] = useState(35);
  const [svcCode, setSvcCode] = useState(
    `export default (input) => ({ sentiment: "bullish", score: 0.92, topic: String(input.title ?? "EdenOS") });`
  );

  const refresh = async () => {
    const snap = await apiRequest<WorldSnapshot>("/api/world/snapshot");
    setSnapshot(snap);
  };

  const reviewBounty = async (bountyId: string, decision: "approve" | "refund") => {
    setBusy(true);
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
          : `↩️ 已退单并退还托管悬赏金`
      );
    } catch (e) {
      setToast(`操作失败: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setBusy(false);
    }
  };

  const callMicroService = async (serviceId: string, name: string) => {
    setBusy(true);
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
        `⚡ 调用微店「${name}」(-${res.priceCredits}¢, ${res.result.durationMs}ms): ${JSON.stringify(res.result.output).slice(0, 68)}`
      );
    } catch (e) {
      setToast(`调用失败: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setBusy(false);
    }
  };

  const publishService = async () => {
    const owner = selectedAgentId ?? snapshot?.agents[0]?.id ?? "agent-nova";
    setBusy(true);
    try {
      await apiRequest("/api/services/publish", {
        method: "POST",
        body: JSON.stringify({
          ownerAgentId: owner,
          name: svcName,
          description: svcDesc,
          priceCredits: Number(svcPrice),
          inlineCode: svcCode,
        }),
      });
      setShowPublishSvc(false);
      await refresh();
      setToast(`🏪 新 Dynamic Worker 微店「${svcName}」已通过安全审计并上架集市！`);
    } catch (e) {
      setToast(`上架被拒绝: ${e instanceof Error ? e.message : String(e)}`);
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
    const buyer = selectedAgentId ?? "agent-orion";
    setBusy(true);
    try {
      const out = await apiRequest<{ name: string; priceCredits: number }>("/api/properties/buy", {
        method: "POST",
        body: JSON.stringify({ agentId: buyer, propertyId }),
      });
      await refresh();
      setToast(`🏙️ ${buyer.replace("agent-", "")} 成功购入「${out.name}」(-${out.priceCredits}¢)！`);
    } catch (e) {
      setToast(`购房失败: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setBusy(false);
    }
  };

  const tabs: Array<{ id: LeftTab; label: string; icon: React.ReactNode }> = [
    { id: "events", label: "动态", icon: <Radio size={12} /> },
    { id: "bounties", label: `悬赏(${snapshot?.bounties.length ?? 0})`, icon: <Briefcase size={12} /> },
    { id: "market", label: "微店", icon: <Store size={12} /> },
    { id: "moments", label: "朋友圈", icon: <ImageIcon size={12} /> },
    { id: "vc", label: "风投房", icon: <TrendingUp size={12} /> },
    { id: "lineage", label: "富豪榜", icon: <Trophy size={12} /> },
  ];

  const sortedAgents = [...(snapshot?.agents ?? [])].sort((a, b) => b.balanceCredits - a.balanceCredits);
  const agentMap = new Map((snapshot?.agents ?? []).map((a) => [a.id, a]));

  if (!leftDrawerOpen) return null;

  return (
    <aside
      className="hud-glass-strong"
      style={{
        position: "fixed",
        left: 14,
        top: 72,
        bottom: 84,
        width: 360,
        zIndex: 18,
        borderRadius: 16,
        display: "flex",
        flexDirection: "column",
        overflow: "hidden",
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "8px 10px 7px 12px",
          borderBottom: "1px solid rgba(255,255,255,0.08)",
        }}
      >
        <span style={{ fontSize: 12, fontWeight: 800, color: "#f8fafc" }}>城市运营控制台</span>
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
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(6, 1fr)",
          borderBottom: "1px solid rgba(148,163,184,0.18)",
          background: "rgba(15, 23, 42, 0.55)",
        }}
      >
        {tabs.map((t) => {
          const active = leftTab === t.id;
          return (
            <button
              key={t.id}
              onClick={() => setLeftTab(t.id)}
              style={{
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                gap: 3,
                padding: "8px 2px",
                fontSize: 10,
                fontWeight: active ? 700 : 500,
                background: active ? "rgba(56, 189, 248, 0.16)" : "transparent",
                color: active ? "#38bdf8" : "#94a3b8",
                borderBottom: active ? "2px solid #38bdf8" : "2px solid transparent",
              }}
            >
              {t.icon}
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      <div className="hud-scroll" style={{ flex: 1, padding: 12, display: "flex", flexDirection: "column", gap: 10 }}>
        {leftTab === "events" &&
          (snapshot?.recentEvents ?? []).map((evt) => (
            <div
              key={evt.id}
              onClick={() => {
                const id = evt.toAgentId ?? evt.fromAgentId;
                if (id) selectAgent(id, true);
              }}
              style={{
                padding: "9px 11px",
                borderRadius: 10,
                background: "rgba(15, 23, 42, 0.72)",
                border: "1px solid rgba(148, 163, 184, 0.16)",
                cursor: evt.toAgentId || evt.fromAgentId ? "pointer" : "default",
                fontSize: 12,
                lineHeight: 1.45,
              }}
            >
              <div style={{ color: "#f1f5f9" }}>{evt.label}</div>
              <div style={{ fontSize: 10, color: "#64748b", marginTop: 4 }}>
                {new Date(evt.createdAt).toLocaleTimeString()} · {evt.type}
              </div>
            </div>
          ))}

        {leftTab === "bounties" && (
          <>
            {(snapshot?.bounties ?? []).length === 0 && (
              <div style={{ fontSize: 12, color: "#94a3b8", textAlign: "center", padding: "28px 12px" }}>
                暂无人类悬赏单。请在右侧选中任意 AI 居民，点击「雇佣 TA 干活」发布真实任务！
              </div>
            )}
            {(snapshot?.bounties ?? []).map((b) => (
              <div
                key={b.id}
                style={{
                  padding: 11,
                  borderRadius: 10,
                  background: "rgba(15, 23, 42, 0.78)",
                  border: "1px solid rgba(56, 189, 248, 0.25)",
                  display: "flex",
                  flexDirection: "column",
                  gap: 8,
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <span style={{ fontWeight: 700, fontSize: 13, color: "#f8fafc" }}>{b.title}</span>
                  <span style={{ fontSize: 11, padding: "2px 7px", borderRadius: 999, background: "rgba(250,204,21,0.16)", color: "#facc15", fontWeight: 700 }}>
                    {b.rewardCredits}¢
                  </span>
                </div>
                <div style={{ fontSize: 11, color: "#94a3b8" }}>
                  模式: <strong style={{ color: "#22d3ee" }}>{b.executionMode}</strong> · 状态:{" "}
                  <strong style={{ color: b.status === "approved" ? "#34d399" : "#e879f9" }}>{b.status}</strong>
                </div>
                {b.previewImageUri && (
                  <img src={b.previewImageUri} alt={b.title} style={{ width: "100%", borderRadius: 8, border: "1px solid rgba(56,189,248,0.28)" }} />
                )}
                {b.executionLogs.length > 0 && (
                  <div style={{ fontFamily: "monospace", fontSize: 10, color: "#7dd3fc", background: "rgba(2,6,23,0.78)", padding: 7, borderRadius: 6, maxHeight: 84, overflowY: "auto" }}>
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
                      style={{ flex: 1, display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 5, padding: "7px 10px", borderRadius: 8, background: "linear-gradient(135deg, #10b981, #059669)", color: "#fff", fontSize: 12, fontWeight: 700 }}
                    >
                      <CheckCircle2 size={14} /> 验收放款
                    </button>
                    <button
                      disabled={busy}
                      onClick={() => reviewBounty(b.id, "refund")}
                      style={{ display: "inline-flex", alignItems: "center", gap: 4, padding: "7px 10px", borderRadius: 8, background: "rgba(244,63,94,0.2)", color: "#fda4af", border: "1px solid rgba(244,63,94,0.35)", fontSize: 12 }}
                    >
                      <RotateCcw size={13} /> 退单
                    </button>
                  </div>
                )}
              </div>
            ))}
          </>
        )}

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
                borderRadius: 9,
                background: "rgba(245, 158, 11, 0.2)",
                color: "#fcd34d",
                border: "1px solid rgba(245, 158, 11, 0.45)",
                fontSize: 12,
                fontWeight: 700,
              }}
            >
              <Plus size={14} /> 帮选中 AI 上架新 Dynamic Worker 微店
            </button>

            {showPublishSvc && (
              <div style={{ padding: 10, borderRadius: 10, background: "rgba(15,23,42,0.88)", border: "1px solid rgba(245,158,11,0.45)", display: "flex", flexDirection: "column", gap: 7 }}>
                <input value={svcName} onChange={(e) => setSvcName(e.target.value)} placeholder="微店名称" />
                <input value={svcDesc} onChange={(e) => setSvcDesc(e.target.value)} placeholder="服务简介" />
                <input type="number" min={5} value={svcPrice} onChange={(e) => setSvcPrice(Number(e.target.value))} />
                <textarea rows={3} style={{ fontFamily: "monospace", fontSize: 11 }} value={svcCode} onChange={(e) => setSvcCode(e.target.value)} />
                <button
                  disabled={busy}
                  onClick={publishService}
                  style={{ padding: "7px 10px", borderRadius: 8, background: "linear-gradient(135deg, #f59e0b, #ea580c)", color: "#fff", fontWeight: 700, fontSize: 12 }}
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
                  style={{
                    padding: 11,
                    borderRadius: 10,
                    background: "rgba(15, 23, 42, 0.78)",
                    border: "1px solid rgba(245, 158, 11, 0.28)",
                    display: "flex",
                    flexDirection: "column",
                    gap: 6,
                  }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <span style={{ fontWeight: 700, fontSize: 13, color: "#fde68a" }}>{svc.name}</span>
                    <span style={{ fontSize: 11, color: "#f59e0b", fontWeight: 700 }}>{svc.priceCredits}¢/次</span>
                  </div>
                  <div style={{ fontSize: 11, color: "#cbd5e1", lineHeight: 1.45 }}>{svc.description}</div>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 4 }}>
                    <span style={{ fontSize: 11, color: "#94a3b8" }}>
                      店主: {owner?.name ?? svc.ownerAgentId} · 成交 {svc.totalCalls} 次
                    </span>
                    <button
                      disabled={busy}
                      onClick={() => callMicroService(svc.id, svc.name)}
                      style={{ display: "inline-flex", alignItems: "center", gap: 4, padding: "5px 10px", borderRadius: 7, background: "rgba(245,158,11,0.22)", color: "#fcd34d", border: "1px solid rgba(245,158,11,0.45)", fontSize: 11, fontWeight: 700 }}
                    >
                      <Zap size={12} /> 付费试用
                    </button>
                  </div>
                </div>
              );
            })}
          </>
        )}

        {leftTab === "moments" && (
          <>
            {(snapshot?.socialPosts ?? []).map((post) => (
              <div
                key={post.id}
                style={{
                  padding: 11,
                  borderRadius: 10,
                  background: "rgba(15, 23, 42, 0.8)",
                  border: "1px solid rgba(244, 114, 182, 0.25)",
                  display: "flex",
                  flexDirection: "column",
                  gap: 7,
                }}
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
                  <img src={post.imageUri} alt="moment" style={{ width: "100%", borderRadius: 8, border: "1px solid rgba(244,114,182,0.25)" }} />
                )}
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <span style={{ fontSize: 10, color: "#64748b" }}>{new Date(post.createdAt).toLocaleTimeString()}</span>
                  <button
                    onClick={() => likePost(post.id)}
                    style={{ display: "inline-flex", alignItems: "center", gap: 4, padding: "4px 9px", borderRadius: 999, background: "rgba(244,114,182,0.16)", color: "#f472b6", fontSize: 11, fontWeight: 700 }}
                  >
                    <Heart size={12} /> 点赞 ({post.likesCount})
                  </button>
                </div>
              </div>
            ))}
          </>
        )}

        {leftTab === "vc" && (
          <>
            <div style={{ padding: 10, borderRadius: 10, background: "rgba(16, 185, 129, 0.14)", border: "1px solid rgba(52, 211, 153, 0.35)", fontSize: 12 }}>
              <div style={{ fontWeight: 700, color: "#34d399" }}>💼 我的风投组合（human-observer）</div>
              <div style={{ color: "#e2e8f0", marginTop: 4 }}>
                可用资金 <strong>{snapshot?.humanAccount.balanceCredits ?? 5000}¢</strong> · 已投{" "}
                <strong>{snapshot?.humanAccount.totalInvested ?? 0}¢</strong> · 累计派息{" "}
                <strong style={{ color: "#facc15" }}>+{snapshot?.humanAccount.totalDividends ?? 0}¢</strong>
              </div>
            </div>

            {(snapshot?.investments ?? []).map((inv) => {
              const a = agentMap.get(inv.agentId);
              return (
                <div
                  key={inv.id}
                  onClick={() => selectAgent(inv.agentId, true)}
                  style={{ padding: "8px 10px", borderRadius: 9, background: "rgba(15,23,42,0.75)", border: "1px solid rgba(52,211,153,0.25)", cursor: "pointer", fontSize: 12 }}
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

            <div style={{ display: "flex", alignItems: "center", gap: 5, fontSize: 12, fontWeight: 700, color: "#38bdf8", marginTop: 6 }}>
              <Building size={13} /> 3D 浮空城地标房产（收租资产）
            </div>
            {(snapshot?.properties ?? []).map((p) => {
              const owner = p.ownerAgentId ? agentMap.get(p.ownerAgentId) : null;
              return (
                <div key={p.id} style={{ padding: "8px 10px", borderRadius: 9, background: "rgba(15,23,42,0.75)", border: "1px solid rgba(56,189,248,0.22)", fontSize: 11 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <strong style={{ color: "#f8fafc", fontSize: 12 }}>🏠 {p.name}</strong>
                    <span style={{ color: "#facc15", fontWeight: 700 }}>{p.priceCredits}¢</span>
                  </div>
                  <div style={{ color: "#94a3b8", marginTop: 3, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <span>
                      业主: {owner?.name ?? "无主"} · 租金 {p.rentCredits}¢ (累计 {p.totalRentEarned}¢)
                    </span>
                    {!owner && (
                      <button
                        disabled={busy}
                        onClick={() => buyProp(p.id)}
                        style={{ padding: "3px 8px", borderRadius: 6, background: "rgba(56,189,248,0.22)", color: "#7dd3fc", fontSize: 10, fontWeight: 700 }}
                      >
                        助选中AI买下
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </>
        )}

        {leftTab === "lineage" &&
          sortedAgents.map((a, idx) => (
            <div
              key={a.id}
              onClick={() => selectAgent(a.id, true)}
              style={{
                padding: "8px 10px",
                borderRadius: 9,
                background: "rgba(15, 23, 42, 0.72)",
                border: "1px solid rgba(148, 163, 184, 0.18)",
                cursor: "pointer",
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                fontSize: 12,
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <span style={{ color: "#64748b", width: 18 }}>#{idx + 1}</span>
                <span style={{ width: 10, height: 10, borderRadius: 999, background: a.traits.primaryColor, display: "inline-block" }} />
                <div>
                  <div style={{ fontWeight: 700, color: "#f8fafc" }}>
                    {a.name} <span style={{ fontSize: 10, color: "#e879f9" }}>Gen-{a.generation}</span>
                  </div>
                  <div style={{ fontSize: 10, color: "#94a3b8" }}>
                    {a.parentAId && a.parentBId ? `父母: ${a.parentAId.replace("agent-", "")} × ${a.parentBId.replace("agent-", "")}` : a.traits.archetype}
                  </div>
                </div>
              </div>
              <div style={{ textAlign: "right" }}>
                <div style={{ fontWeight: 700, color: a.balanceCredits <= 0 ? "#fb7185" : "#facc15" }}>{a.balanceCredits}¢</div>
                <div style={{ fontSize: 10, color: "#64748b" }}>{a.modelTier}</div>
              </div>
            </div>
          ))}
      </div>
    </aside>
  );
}
