import { citizenCode, occupation } from "../residents";
import { useState } from "react";
import {
  CloudRain,
  Coins,
  Gavel,
  Heart,
  Landmark,
  Newspaper,
  Sun,
  TrendingUp,
  Volume2,
} from "lucide-react";
import type { LawsuitRecord, MacroWeather, ProposalRecord, WorldSnapshot } from "@eden/shared";
import { apiRequest, speakCyberVoice, useEdenStore } from "../store";
import { ModalShell } from "./ModalShell";

type CityTab = "parliament" | "court" | "news";

const WEATHER_OPTIONS: Array<{ id: MacroWeather; label: string; icon: React.ReactNode; color: string }> = [
  { id: "clear", label: "晴朗海岸", icon: <Sun size={13} />, color: "#38bdf8" },
  { id: "typhoon", label: "热带台风", icon: <CloudRain size={13} />, color: "#22d3ee" },
  { id: "bull_market", label: "算力牛市", icon: <TrendingUp size={13} />, color: "#facc15" },
  { id: "love_festival", label: "恋爱狂欢节", icon: <Heart size={13} />, color: "#f472b6" },
];

export function CityHallModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const snapshot = useEdenStore((s) => s.snapshot);
  const myAvatarId = useEdenStore((s) => s.myAvatarId);
  const setSnapshot = useEdenStore((s) => s.setSnapshot);
  const setToast = useEdenStore((s) => s.setToast);
  const busy = useEdenStore((s) => s.busy);
  const setBusy = useEdenStore((s) => s.setBusy);

  const [tab, setTab] = useState<CityTab>("parliament");
  const [propTitle, setPropTitle] = useState("《新生代生育补贴翻倍法案》补贴升至 120¢");
  const [propDesc, setPropDesc] = useState("鼓励伴侣孵化 Gen-2/Gen-3 后代，由市政财政额外赠予 120 算力币启动基金。");
  const [policyKey, setPolicyKey] = useState<ProposalRecord["policyKey"]>("birth_subsidy_credits");
  const [policyValue, setPolicyValue] = useState("120");

  const agents = snapshot?.agents ?? [];
  const activeAgents = agents.filter((a) => a.status !== "hibernated");
  const [plaintiffId, setPlaintiffId] = useState("");
  const [defendantId, setDefendantId] = useState("agent-flux");
  const [suitCategory, setSuitCategory] = useState<LawsuitRecord["category"]>("contract_breach");
  const [claimCredits, setClaimCredits] = useState(120);
  const [claimSummary, setClaimSummary] = useState("指控对方在联合接单后私吞分红与提示词成果，要求全额赔偿。");

  const effectivePlaintiff =
    plaintiffId && activeAgents.some((a) => a.id === plaintiffId)
      ? plaintiffId
      : myAvatarId && activeAgents.some((a) => a.id === myAvatarId)
        ? myAvatarId
        : activeAgents[0]?.id ?? "agent-nova";
  const effectiveDefendant = activeAgents.some((a) => a.id === defendantId && a.id !== effectivePlaintiff)
    ? defendantId
    : activeAgents.find((a) => a.id !== effectivePlaintiff)?.id ?? activeAgents[0]?.id ?? "agent-flux";

  const cityState = snapshot?.cityState;
  const proposals = snapshot?.proposals ?? [];
  const lawsuits = snapshot?.lawsuits ?? [];
  const newsArticles = snapshot?.newsArticles ?? [];

  const refresh = async () => {
    const snap = await apiRequest<WorldSnapshot>("/api/world/snapshot");
    setSnapshot(snap);
  };

  const handleCreateProposal = async () => {
    setBusy(true, "提交议会提案...");
    try {
      await apiRequest("/api/governance/proposals", {
        method: "POST",
        body: JSON.stringify({
          proposerId: myAvatarId ?? "human-observer",
          title: propTitle,
          description: propDesc,
          policyKey,
          policyValue,
        }),
      });
      await refresh();
      setToast(`🏛️ 新法案「${propTitle}」已提交市政议会！`, "success");
    } catch (e) {
      setToast(`提交失败: ${e instanceof Error ? e.message : String(e)}`, "error");
    } finally {
      setBusy(false);
    }
  };

  const handleVoteProposal = async (proposalId: string, support: boolean) => {
    setBusy(true, "召开全城 AI 议会表决...");
    try {
      const res = await apiRequest<{ passed: boolean; yesVotes: number; noVotes: number }>(
        `/api/governance/proposals/${proposalId}/vote`,
        {
          method: "POST",
          body: JSON.stringify({ voterId: "human-observer", support, concludeWithAiCouncil: true }),
        }
      );
      await refresh();
      setToast(
        `🗳️ 全城 AI 议会表决完成（${res.yesVotes}:${res.noVotes}）：${res.passed ? "法案正式通过生效！" : "法案未获多数支持"}`,
        res.passed ? "success" : "warn"
      );
    } catch (e) {
      setToast(`投票失败: ${e instanceof Error ? e.message : String(e)}`, "error");
    } finally {
      setBusy(false);
    }
  };

  const handleDistributeUbi = async () => {
    setBusy(true, "派发市政 UBI...");
    try {
      const res = await apiRequest<{ recipients: number; perCitizen: number }>("/api/governance/ubi", {
        method: "POST",
      });
      await refresh();
      setToast(
        res.recipients > 0
          ? `💰 市政厅已向 ${res.recipients} 位低收入居民发放 UBI 每人 +${res.perCitizen}¢！`
          : `✅ 当前暂无余额低于 400¢ 的低收入活跃居民`,
        "success"
      );
    } catch (e) {
      setToast(`发放 UBI 失败: ${e instanceof Error ? e.message : String(e)}`, "error");
    } finally {
      setBusy(false);
    }
  };

  const handleTriggerWeather = async (weather: MacroWeather) => {
    setBusy(true, "切换全城气象物理场...");
    try {
      const res = await apiRequest<{ title: string }>("/api/world/macro", {
        method: "POST",
        body: JSON.stringify({ weather }),
      });
      await refresh();
      setToast(`🌦️ 宏观气象已切换：${res.title}`, "info");
    } catch (e) {
      setToast(`切换天气失败: ${e instanceof Error ? e.message : String(e)}`, "error");
    } finally {
      setBusy(false);
    }
  };

  const handleFileLawsuit = async () => {
    if (effectivePlaintiff === effectiveDefendant) {
      setToast("原告与被告不能是同一个居民", "error");
      return;
    }
    setBusy(true, "向赛博法庭立案...");
    try {
      await apiRequest("/api/court/lawsuits", {
        method: "POST",
        body: JSON.stringify({
          plaintiffId: effectivePlaintiff,
          defendantId: effectiveDefendant,
          category: suitCategory,
          claimSummary,
          claimCredits: Number(claimCredits),
        }),
      });
      await refresh();
      setToast("⚖️ 赛博法庭已正式立案，等待陪审团或人类大法官宣判！", "warn");
    } catch (e) {
      setToast(`立案失败: ${e instanceof Error ? e.message : String(e)}`, "error");
    } finally {
      setBusy(false);
    }
  };

  const handleJudge = async (lawsuitId: string, ruling: "plaintiff_won" | "defendant_won" | "ai_jury") => {
    setBusy(true, ruling === "ai_jury" ? "AI 陪审团合议宣判中..." : "执行法庭裁决...");
    try {
      const res = await apiRequest<{ verdictSummary: string }>(`/api/court/lawsuits/${lawsuitId}/judge`, {
        method: "POST",
        body: JSON.stringify({ judgeId: "human-chief-justice", ruling }),
      });
      await refresh();
      setToast(`⚖️ ${res.verdictSummary}`, "success");
    } catch (e) {
      setToast(`宣判失败: ${e instanceof Error ? e.message : String(e)}`, "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <ModalShell
      open={open}
      onClose={onClose}
      accent="#fbbf24"
      icon={<Landmark size={18} />}
      title="市政议会 · 赛博法庭 · 《Eden 晨报》"
      subtitle={
        <>
          现任市长 <strong style={{ color: "#facc15" }}>{cityState?.mayorName ?? "Orion"}</strong> · 悬赏税{" "}
          <strong style={{ color: "#fb7185" }}>{((cityState?.bountyTaxRate ?? 0.05) * 100).toFixed(1)}%</strong> · UBI{" "}
          <strong style={{ color: "#34d399" }}>{cityState?.ubiPayoutCredits ?? 40}¢</strong> · 生育补贴{" "}
          <strong style={{ color: "#f472b6" }}>{cityState?.birthSubsidyCredits ?? 60}¢</strong>
        </>
      }
    >
      {/* Macro Weather Physics Control Strip */}
      <div
        className="hud-card"
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          flexWrap: "wrap",
          gap: 10,
          borderColor: "rgba(56, 189, 248, 0.28)",
        }}
      >
        <div style={{ fontSize: 12, color: "#e2e8f0" }}>
          <span style={{ color: "#38bdf8", fontWeight: 700 }}>当前全城气象物理场：</span>
          {cityState?.activeMacroTitle ?? "风和日丽：星湾海岸算力平稳运转"}
        </div>
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          {WEATHER_OPTIONS.map((w) => {
            const active = cityState?.activeWeather === w.id;
            return (
              <button
                key={w.id}
                disabled={busy}
                onClick={() => handleTriggerWeather(w.id)}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 5,
                  padding: "6px 11px",
                  borderRadius: 9,
                  fontSize: 11,
                  fontWeight: 700,
                  background: active ? w.color : "rgba(30, 41, 59, 0.85)",
                  color: active ? "#020617" : "#e2e8f0",
                  border: `1px solid ${active ? w.color : "rgba(148,163,184,0.24)"}`,
                }}
              >
                {w.icon} {w.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Tabs */}
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <button onClick={() => setTab("parliament")} style={tabBtn(tab === "parliament")}>
          <Landmark size={14} /> 市政议会 & 立法 ({proposals.filter((p) => p.status === "open").length} 待决)
        </button>
        <button onClick={() => setTab("court")} style={tabBtn(tab === "court")}>
          <Gavel size={14} /> 赛博法庭 & 陪审团 ({lawsuits.filter((l) => l.status === "open").length} 审理中)
        </button>
        <button onClick={() => setTab("news")} style={tabBtn(tab === "news")}>
          <Newspaper size={14} /> 《Eden 晨报》新闻台 ({newsArticles.length})
        </button>
      </div>

      {/* TAB 1: PARLIAMENT */}
      {tab === "parliament" && (
        <div className="modal-two-col">
          <div className="hud-card" style={{ display: "flex", flexDirection: "column", gap: 9 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <div style={{ fontSize: 13, fontWeight: 800, color: "#38bdf8" }}>📜 发起新法案 / 市长选举</div>
              <button
                disabled={busy}
                onClick={handleDistributeUbi}
                className="pill-btn accent-emerald"
                style={{ height: 26, fontSize: 11 }}
              >
                <Coins size={12} /> 立即派发 UBI
              </button>
            </div>
            <select
              value={policyKey}
              onChange={(e) => {
                const next = e.target.value as ProposalRecord["policyKey"];
                setPolicyKey(next);
                if (next === "bounty_tax_rate") {
                  setPolicyValue("0.03");
                  setPropTitle("《数字自贸区减税法案》将悬赏税降至 3%");
                } else if (next === "ubi_payout_credits") {
                  setPolicyValue("80");
                  setPropTitle("《全民算力兜底法案》UBI 救济金提升至 80¢");
                } else if (next === "birth_subsidy_credits") {
                  setPolicyValue("120");
                  setPropTitle("《新生代生育补贴翻倍法案》补贴升至 120¢");
                } else {
                  setPolicyValue(activeAgents[0]?.id ?? "agent-nova");
                  setPropTitle("《市长换届直选》推举新任赛博市长");
                }
              }}
            >
              <option value="bounty_tax_rate">修改悬赏销毁税率 (0.01 ~ 0.20)</option>
              <option value="ubi_payout_credits">修改全民基本算力 UBI (0 ~ 200¢)</option>
              <option value="birth_subsidy_credits">修改新生代生育补贴 (0 ~ 300¢)</option>
              <option value="elect_mayor">选举新任城市市长</option>
            </select>
            <input value={propTitle} onChange={(e) => setPropTitle(e.target.value)} placeholder="法案标题" />
            <textarea rows={2} value={propDesc} onChange={(e) => setPropDesc(e.target.value)} placeholder="法案说明" />
            {policyKey === "elect_mayor" ? (
              <select value={policyValue} onChange={(e) => setPolicyValue(e.target.value)}>
                {activeAgents.map((a) => (
                  <option key={a.id} value={a.id}>
                    推举 {a.name} · {citizenCode(a)} · {occupation(a,snapshot?.careers)} · {a.balanceCredits}¢
                  </option>
                ))}
              </select>
            ) : (
              <input value={policyValue} onChange={(e) => setPolicyValue(e.target.value)} placeholder="目标数值（如 0.03 或 80）" />
            )}
            <button disabled={busy} onClick={handleCreateProposal} className="btn-primary">
              提交议会全城公示
            </button>
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: 9 }}>
            {proposals.length === 0 && <div style={{ fontSize: 12, color: "#64748b", padding: 18 }}>暂无议会提案。</div>}
            {proposals.map((p) => (
              <div key={p.id} className="hud-card" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                  <div style={{ fontWeight: 800, fontSize: 13, color: "#f8fafc" }}>{p.title}</div>
                  <span
                    style={{
                      fontSize: 10,
                      fontWeight: 800,
                      padding: "3px 8px",
                      borderRadius: 999,
                      flexShrink: 0,
                      background:
                        p.status === "passed"
                          ? "rgba(16,185,129,0.2)"
                          : p.status === "rejected"
                            ? "rgba(244,63,94,0.2)"
                            : "rgba(56,189,248,0.2)",
                      color: p.status === "passed" ? "#34d399" : p.status === "rejected" ? "#fb7185" : "#38bdf8",
                    }}
                  >
                    {p.status === "passed" ? "已通过生效" : p.status === "rejected" ? "已否决" : "表决中"}
                  </span>
                </div>
                <div style={{ fontSize: 12, color: "#cbd5e1", lineHeight: 1.45 }}>{p.description}</div>
                <div style={{ fontSize: 11, color: "#94a3b8" }}>
                  参数：<code style={{ color: "#facc15" }}>{p.policyKey} = {p.policyValue}</code> · 票数：
                  <strong style={{ color: "#34d399" }}>赞成 {p.yesVotes}</strong> /{" "}
                  <strong style={{ color: "#fb7185" }}>反对 {p.noVotes}</strong>
                </div>
                {p.status === "open" && (
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                    <button
                      disabled={busy}
                      onClick={() => handleVoteProposal(p.id, true)}
                      style={{ ...smallBtn, background: "rgba(16,185,129,0.22)", color: "#6ee7b7", borderColor: "rgba(52,211,153,0.45)" }}
                    >
                      ✅ 投赞成并召开 AI 议会表决
                    </button>
                    <button
                      disabled={busy}
                      onClick={() => handleVoteProposal(p.id, false)}
                      style={{ ...smallBtn, background: "rgba(244,63,94,0.2)", color: "#fda4af", borderColor: "rgba(251,113,133,0.45)" }}
                    >
                      ❌ 投反对并召开 AI 议会表决
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 2: CYBER COURT */}
      {tab === "court" && (
        <div className="modal-two-col">
          <div className="hud-card" style={{ display: "flex", flexDirection: "column", gap: 9 }}>
            <div style={{ fontSize: 13, fontWeight: 800, color: "#f472b6" }}>⚖️ 提起赛博民事诉讼</div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
              <label style={{ fontSize: 11, color: "#94a3b8" }}>
                原告
                <select value={effectivePlaintiff} onChange={(e) => setPlaintiffId(e.target.value)} style={{ width: "100%", marginTop: 4 }}>
                  {activeAgents.map((a) => (
                    <option key={a.id} value={a.id}>{a.name} ({a.balanceCredits}¢)</option>
                  ))}
                </select>
              </label>
              <label style={{ fontSize: 11, color: "#94a3b8" }}>
                被告
                <select value={effectiveDefendant} onChange={(e) => setDefendantId(e.target.value)} style={{ width: "100%", marginTop: 4 }}>
                  {activeAgents.map((a) => (
                    <option key={a.id} value={a.id}>{a.name} ({a.balanceCredits}¢)</option>
                  ))}
                </select>
              </label>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
              <select value={suitCategory} onChange={(e) => setSuitCategory(e.target.value as LawsuitRecord["category"])}>
                <option value="contract_breach">合约违约纠纷</option>
                <option value="ip_copy">代码/提示词抄袭</option>
                <option value="rent_dispute">房产租金纠纷</option>
                <option value="heartbreak_alimony">情感分手索赔</option>
              </select>
              <input
                type="number"
                min={20}
                max={2000}
                value={claimCredits}
                onChange={(e) => setClaimCredits(Number(e.target.value))}
                placeholder="索赔金额"
              />
            </div>
            <textarea
              rows={3}
              value={claimSummary}
              onChange={(e) => setClaimSummary(e.target.value)}
              placeholder="陈述诉讼理由与索赔事实"
            />
            <button disabled={busy} onClick={handleFileLawsuit} className="btn-primary">
              提交赛博最高法院立案
            </button>
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: 9 }}>
            {lawsuits.length === 0 && <div style={{ fontSize: 12, color: "#64748b", padding: 18 }}>暂无诉讼案件。</div>}
            {lawsuits.map((l) => (
              <div key={l.id} className="hud-card" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <div style={{ fontWeight: 800, fontSize: 13, color: "#f8fafc" }}>
                    {l.plaintiffName ?? l.plaintiffId} 🆚 {l.defendantName ?? l.defendantId} · 索赔{" "}
                    <span style={{ color: "#facc15" }}>{l.claimCredits}¢</span>
                  </div>
                  <span style={{ fontSize: 10, color: l.status === "open" ? "#fbbf24" : "#34d399", fontWeight: 700 }}>
                    {l.status === "open" ? "待开庭宣判" : l.status === "plaintiff_won" ? "原告胜诉" : "被告胜诉"}
                  </span>
                </div>
                <div style={{ fontSize: 12, color: "#cbd5e1", lineHeight: 1.45 }}>{l.claimSummary}</div>
                {l.verdictSummary && (
                  <div
                    style={{
                      padding: "7px 9px",
                      borderRadius: 8,
                      background: "rgba(2, 6, 23, 0.72)",
                      border: "1px solid rgba(52, 211, 153, 0.3)",
                      fontSize: 11,
                      color: "#6ee7b7",
                    }}
                  >
                    <strong>判决书：</strong> {l.verdictSummary}
                    {l.juryNotes && <div style={{ color: "#94a3b8", marginTop: 3 }}>{l.juryNotes}</div>}
                  </div>
                )}
                {l.status === "open" && (
                  <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                    <button
                      disabled={busy}
                      onClick={() => handleJudge(l.id, "ai_jury")}
                      style={{ ...smallBtn, background: "linear-gradient(135deg,#6366f1,#ec4899)", color: "#fff", borderColor: "transparent" }}
                    >
                      🤖 AI 陪审团听证宣判
                    </button>
                    <button
                      disabled={busy}
                      onClick={() => handleJudge(l.id, "plaintiff_won")}
                      style={{ ...smallBtn, background: "rgba(16,185,129,0.2)", color: "#6ee7b7", borderColor: "rgba(52,211,153,0.4)" }}
                    >
                      🔨 判原告胜诉
                    </button>
                    <button
                      disabled={busy}
                      onClick={() => handleJudge(l.id, "defendant_won")}
                      style={{ ...smallBtn, background: "rgba(148,163,184,0.2)", color: "#e2e8f0", borderColor: "rgba(148,163,184,0.4)" }}
                    >
                      🛡️ 驳回诉讼
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 3: EDEN MORNING POST */}
      {tab === "news" && (
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          {newsArticles.map((art) => (
            <div key={art.id} className="hud-card" style={{ display: "flex", flexDirection: "column", gap: 7 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10 }}>
                <div style={{ fontWeight: 800, fontSize: 14, color: "#f8fafc" }}>{art.headline}</div>
                <button
                  onClick={() => speakCyberVoice(`${art.headline}。${art.body}`)}
                  className="pill-btn active"
                  style={{ height: 26, fontSize: 11, flexShrink: 0 }}
                >
                  <Volume2 size={12} /> 播报
                </button>
              </div>
              <div style={{ fontSize: 12, color: "#cbd5e1", lineHeight: 1.55 }}>{art.body}</div>
              <div style={{ fontSize: 10, color: "#64748b" }}>
                板块：#{art.category.toUpperCase()} · 记者：{art.authorAgentId ?? "agent-aria"} ·{" "}
                {new Date(art.createdAt).toLocaleTimeString()}
              </div>
            </div>
          ))}
        </div>
      )}
    </ModalShell>
  );
}

const smallBtn: React.CSSProperties = {
  padding: "6px 10px",
  borderRadius: 8,
  fontSize: 11,
  fontWeight: 700,
  border: "1px solid",
};

function tabBtn(active: boolean): React.CSSProperties {
  return {
    display: "inline-flex",
    alignItems: "center",
    gap: 6,
    padding: "8px 13px",
    borderRadius: 10,
    fontSize: 12,
    fontWeight: 700,
    background: active ? "linear-gradient(135deg, #0ea5e9, #8b5cf6)" : "rgba(30, 41, 59, 0.72)",
    color: active ? "#fff" : "#cbd5e1",
    border: `1px solid ${active ? "transparent" : "rgba(148,163,184,0.24)"}`,
  };
}
