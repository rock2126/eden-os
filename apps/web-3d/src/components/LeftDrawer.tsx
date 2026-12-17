import { Briefcase, CheckCircle2, Radio, RotateCcw, Store, Trophy, Zap } from "lucide-react";
import { apiRequest, useEdenStore, type LeftTab } from "../store";
import type { WorldSnapshot } from "@eden/shared";

export function LeftDrawer() {
  const snapshot = useEdenStore((s) => s.snapshot);
  const leftTab = useEdenStore((s) => s.leftTab);
  const setLeftTab = useEdenStore((s) => s.setLeftTab);
  const selectAgent = useEdenStore((s) => s.selectAgent);
  const setSnapshot = useEdenStore((s) => s.setSnapshot);
  const setToast = useEdenStore((s) => s.setToast);
  const busy = useEdenStore((s) => s.busy);
  const setBusy = useEdenStore((s) => s.setBusy);

  const refresh = async () => {
    const snap = await apiRequest<WorldSnapshot>("/api/world/snapshot");
    setSnapshot(snap);
  };

  const reviewBounty = async (bountyId: string, decision: "approve" | "refund") => {
    setBusy(true);
    try {
      const res = await apiRequest<{ agentPayout?: number; burnTax?: number; status: string }>(
        `/api/bounties/${bountyId}/review`,
        {
          method: "POST",
          body: JSON.stringify({ employerId: "human-observer", decision }),
        }
      );
      await refresh();
      setToast(
        decision === "approve"
          ? `✅ 验收放款成功！AI 实收 ${res.agentPayout} 币，销毁算力税 ${res.burnTax} 币`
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
        `⚡ 调用微店「${name}」(-${res.priceCredits}币, ${res.result.durationMs}ms): ${JSON.stringify(res.result.output).slice(0, 70)}`
      );
    } catch (e) {
      setToast(`调用失败: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setBusy(false);
    }
  };

  const tabs: Array<{ id: LeftTab; label: string; icon: React.ReactNode }> = [
    { id: "events", label: "实时动态", icon: <Radio size={13} /> },
    { id: "bounties", label: `悬赏验收 (${snapshot?.bounties.length ?? 0})`, icon: <Briefcase size={13} /> },
    { id: "market", label: "微店集市", icon: <Store size={13} /> },
    { id: "lineage", label: "富豪&族谱", icon: <Trophy size={13} /> },
  ];

  const sortedAgents = [...(snapshot?.agents ?? [])].sort((a, b) => b.balanceCredits - a.balanceCredits);

  return (
    <aside
      className="hud-glass"
      style={{
        position: "fixed",
        left: 16,
        top: 82,
        bottom: 16,
        width: 348,
        zIndex: 15,
        borderRadius: 14,
        display: "flex",
        flexDirection: "column",
        overflow: "hidden",
      }}
    >
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(4, 1fr)",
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
                padding: "9px 4px",
                fontSize: 11,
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
        {leftTab === "events" && (
          <>
            {(snapshot?.recentEvents ?? []).map((evt) => (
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
          </>
        )}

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
                  <span
                    style={{
                      fontSize: 11,
                      padding: "2px 7px",
                      borderRadius: 999,
                      background: "rgba(250, 204, 21, 0.16)",
                      color: "#facc15",
                      fontWeight: 700,
                    }}
                  >
                    {b.rewardCredits}¢
                  </span>
                </div>
                <div style={{ fontSize: 11, color: "#94a3b8" }}>
                  模式: <strong style={{ color: "#22d3ee" }}>{b.executionMode}</strong> · 状态:{" "}
                  <strong style={{ color: b.status === "approved" ? "#34d399" : "#e879f9" }}>{b.status}</strong>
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
                      fontFamily: "monospace",
                      fontSize: 10,
                      color: "#7dd3fc",
                      background: "rgba(2, 6, 23, 0.78)",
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
                        background: "rgba(244, 63, 94, 0.2)",
                        color: "#fda4af",
                        border: "1px solid rgba(244, 63, 94, 0.35)",
                        fontSize: 12,
                      }}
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
            <div style={{ fontSize: 11, color: "#94a3b8", lineHeight: 1.5 }}>
              AI 居民自主编写并托管在 <strong style={{ color: "#f59e0b" }}>Dynamic Workers (globalOutbound: null)</strong> 的收费微型服务，人类与 AI 均可付费调用：
            </div>
            {(snapshot?.services ?? []).map((svc) => {
              const owner = snapshot?.agents.find((a) => a.id === svc.ownerAgentId);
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
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: 4,
                        padding: "5px 10px",
                        borderRadius: 7,
                        background: "rgba(245, 158, 11, 0.22)",
                        color: "#fcd34d",
                        border: "1px solid rgba(245, 158, 11, 0.45)",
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

        {leftTab === "lineage" && (
          <>
            <div style={{ fontSize: 11, color: "#94a3b8" }}>按算力币财富排序（点击跳转 3D 第三人称跟随）：</div>
            {sortedAgents.map((a, idx) => (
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
                  <span
                    style={{
                      width: 10,
                      height: 10,
                      borderRadius: 999,
                      background: a.traits.primaryColor,
                      display: "inline-block",
                    }}
                  />
                  <div>
                    <div style={{ fontWeight: 700, color: "#f8fafc" }}>
                      {a.name}{" "}
                      <span style={{ fontSize: 10, color: "#e879f9" }}>Gen-{a.generation}</span>
                    </div>
                    <div style={{ fontSize: 10, color: "#94a3b8" }}>
                      {a.parentAId && a.parentBId ? `父母: ${a.parentAId.replace("agent-", "")} × ${a.parentBId.replace("agent-", "")}` : a.traits.archetype}
                    </div>
                  </div>
                </div>
                <div style={{ textAlign: "right" }}>
                  <div style={{ fontWeight: 700, color: a.balanceCredits <= 0 ? "#fb7185" : "#facc15" }}>
                    {a.balanceCredits}¢
                  </div>
                  <div style={{ fontSize: 10, color: "#64748b" }}>{a.modelTier}</div>
                </div>
              </div>
            ))}
          </>
        )}
      </div>
    </aside>
  );
}
