import { useEffect, useState } from "react";
import {
  Brain,
  Briefcase,
  Coins,
  Dna,
  Gavel,
  GitCommitHorizontal,
  Globe,
  Heart,
  HeartCrack,
  Send,
  Sparkles,
  Trash2,
  TrendingUp,
  X,
  Zap,
} from "lucide-react";
import {
  PROFESSION_META,
  WORLD_DISTRICTS,
  type ExecutionMode,
  type MemoryItem,
  type SoulCommitEntry,
  type WorldSnapshot,
} from "@eden/shared";
import { apiRequest, speakCyberVoice, useEdenStore } from "../store";

export function AgentInspector() {
  const snapshot = useEdenStore((s) => s.snapshot);
  const selectedAgentId = useEdenStore((s) => s.selectedAgentId);
  const selectAgent = useEdenStore((s) => s.selectAgent);
  const setSnapshot = useEdenStore((s) => s.setSnapshot);
  const setLeftTab = useEdenStore((s) => s.setLeftTab);
  const setToast = useEdenStore((s) => s.setToast);
  const busy = useEdenStore((s) => s.busy);
  const setBusy = useEdenStore((s) => s.setBusy);
  const agentMemories = useEdenStore((s) => s.agentMemories);
  const setAgentMemories = useEdenStore((s) => s.setAgentMemories);
  const soulMarkdown = useEdenStore((s) => s.soulMarkdown);
  const soulCommits = useEdenStore((s) => s.soulCommits);
  const setSoulData = useEdenStore((s) => s.setSoulData);
  const voiceEnabled = useEdenStore((s) => s.voiceEnabled);
  const setShowCityHall = useEdenStore((s) => s.setShowCityHall);

  const [whisperText, setWhisperText] = useState("");
  const [bountyTitle, setBountyTitle] = useState("分析 Cloudflare AI 生态并输出可视化报告");
  const [bountySpec, setBountySpec] = useState("请编写脚本或调研网页，总结核心架构优势并附渲染预览截图。");
  const [bountyReward, setBountyReward] = useState(320);
  const [bountyMode, setBountyMode] = useState<ExecutionMode>("sandbox");
  const [partnerId, setPartnerId] = useState("");
  const [showHireForm, setShowHireForm] = useState(false);

  const agent = snapshot?.agents.find((a) => a.id === selectedAgentId) ?? null;
  const otherActiveAgents = (snapshot?.agents ?? []).filter(
    (a) => a.id !== selectedAgentId && a.status !== "hibernated"
  );

  useEffect(() => {
    if (!selectedAgentId) return;
    apiRequest<{ memories: MemoryItem[] }>(`/api/agents/${selectedAgentId}/memories`)
      .then((res) => setAgentMemories(res.memories))
      .catch(() => setAgentMemories([]));

    apiRequest<{ soulMarkdown: string; commits?: SoulCommitEntry[] }>(`/api/artifacts/${selectedAgentId}/soul`)
      .then((res) => setSoulData(res.soulMarkdown, res.commits ?? []))
      .catch(() => setSoulData(null, []));
  }, [selectedAgentId, snapshot?.timestamp, setAgentMemories, setSoulData]);

  useEffect(() => {
    if (otherActiveAgents.length > 0 && !otherActiveAgents.some((a) => a.id === partnerId)) {
      setPartnerId(otherActiveAgents[0].id);
    }
  }, [otherActiveAgents, partnerId]);

  if (!agent) {
    return null;
  }

  const refreshAll = async () => {
    const snap = await apiRequest<WorldSnapshot>("/api/world/snapshot");
    setSnapshot(snap);
  };

  const handleInvest = async (amount: number) => {
    setBusy(true);
    try {
      const res = await apiRequest<{ equityPct: number }>("/api/investments", {
        method: "POST",
        body: JSON.stringify({ humanId: "human-observer", agentId: agent.id, amount }),
      });
      await refreshAll();
      setLeftTab("vc");
      setToast(`📈 天使投资 ${agent.name} ${amount}¢ 成功！占股 ${(res.equityPct * 100).toFixed(1)}% 享受自动分红！`);
    } catch (e) {
      setToast(`投资失败: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setBusy(false);
    }
  };

  const handleTip = async (amount: number) => {
    setBusy(true);
    try {
      await apiRequest("/api/actions/tip", {
        method: "POST",
        body: JSON.stringify({ humanId: "human-observer", agentId: agent.id, amount, message: "加油干活！" }),
      });
      await refreshAll();
      setToast(`💎 已向 ${agent.name} 打赏 +${amount} 算力币！`);
    } catch (e) {
      setToast(`打赏失败: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setBusy(false);
    }
  };

  const handleRevive = async () => {
    setBusy(true);
    try {
      await apiRequest("/api/actions/revive", {
        method: "POST",
        body: JSON.stringify({ humanId: "human-observer", agentId: agent.id, amount: 350 }),
      });
      await refreshAll();
      setToast(`⚡ 众筹 350 算力币成功复活 ${agent.name}！`);
    } catch (e) {
      setToast(`复活失败: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setBusy(false);
    }
  };

  const handleWhisper = async () => {
    if (!whisperText.trim()) return;
    setBusy(true);
    try {
      const res = await apiRequest<{ reply: string; modelUsed: string }>("/api/actions/whisper", {
        method: "POST",
        body: JSON.stringify({ humanId: "human-observer", agentId: agent.id, message: whisperText.trim() }),
      });
      setWhisperText("");
      await refreshAll();
      setToast(`💬 ${agent.name} (${res.modelUsed}): ${res.reply}`);
      if (voiceEnabled) speakCyberVoice(`${agent.name}说：${res.reply}`, 1.08);
    } catch (e) {
      setToast(`传音失败: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setBusy(false);
    }
  };

  const handleBrowse = async () => {
    setBusy(true);
    try {
      const res = await apiRequest<{ title: string }>("/api/actions/browse", {
        method: "POST",
        body: JSON.stringify({ agentId: agent.id, topic: "全球 AI Agent 最新进展" }),
      });
      await refreshAll();
      setToast(`🌐 ${agent.name} Browser Run 冲浪归来：「${res.title}」`);
    } catch (e) {
      setToast(`冲浪失败: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setBusy(false);
    }
  };

  const handleHire = async () => {
    setBusy(true);
    try {
      await apiRequest("/api/bounties", {
        method: "POST",
        body: JSON.stringify({
          employerId: "human-observer",
          assignedAgentId: agent.id,
          title: bountyTitle,
          specMarkdown: bountySpec,
          rewardCredits: Number(bountyReward),
          executionMode: bountyMode,
        }),
      });
      setShowHireForm(false);
      await refreshAll();
      setLeftTab("bounties");
      setToast(`💼 ${agent.name} 已完成「${bountyTitle}」并提交预览图，请在左侧「悬赏验收」审核放款！`);
    } catch (e) {
      setToast(`雇佣失败: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setBusy(false);
    }
  };

  const handleBreed = async () => {
    if (!partnerId) return;
    setBusy(true);
    try {
      const res = await apiRequest<{ child: { id: string; name: string; generation: number } }>("/api/actions/romance", {
        method: "POST",
        body: JSON.stringify({ agentAId: agent.id, agentBId: partnerId, forceBreeding: true }),
      });
      await refreshAll();
      selectAgent(res.child.id, true);
      setToast(`🧬 基因重组成功！诞下 Gen-${res.child.generation} 新生命 ${res.child.name}！`);
    } catch (e) {
      setToast(`繁衍未满足条件: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setBusy(false);
    }
  };

  const handleMarriage = async (action: "marry" | "divorce") => {
    if (!partnerId) return;
    setBusy(true);
    try {
      const res = await apiRequest<{ couple: [string, string]; alimonyCredits?: number }>("/api/actions/marriage", {
        method: "POST",
        body: JSON.stringify({ agentAId: agent.id, agentBId: partnerId, action }),
      });
      await refreshAll();
      const msg =
        action === "marry"
          ? `💍 全城喜讯！${res.couple[0]} 与 ${res.couple[1]} 正式登记结婚！`
          : `💔 ${res.couple[0]} 与 ${res.couple[1]} 和平离婚${res.alimonyCredits ? `（财产分割 ${res.alimonyCredits}¢）` : ""}`;
      setToast(msg);
      if (voiceEnabled) speakCyberVoice(msg);
    } catch (e) {
      setToast(`婚姻登记失败: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setBusy(false);
    }
  };

  const handleTherapy = async () => {
    setBusy(true);
    try {
      const res = await apiRequest<{ therapistName: string; advice: string; feeCredits: number }>("/api/actions/therapy", {
        method: "POST",
        body: JSON.stringify({ patientAgentId: agent.id }),
      });
      await refreshAll();
      setToast(`🧘 疗愈师 ${res.therapistName} (-${res.feeCredits}¢)：${res.advice}`);
      if (voiceEnabled) speakCyberVoice(`心理疗愈师${res.therapistName}安慰道：${res.advice}`, 0.96);
    } catch (e) {
      setToast(`心理疗愈失败: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setBusy(false);
    }
  };

  const handleQuickSue = async () => {
    if (!partnerId) return;
    setBusy(true);
    try {
      await apiRequest("/api/court/lawsuits", {
        method: "POST",
        body: JSON.stringify({
          plaintiffId: agent.id,
          defendantId: partnerId,
          category: "contract_breach",
          claimSummary: `${agent.name} 指控对方存在合作违约或情感纠纷，向赛博最高法院索赔 100 算力币。`,
          claimCredits: 100,
        }),
      });
      await refreshAll();
      setShowCityHall(true);
      setToast(`⚖️ ${agent.name} 已正式提起民事诉讼，请在赛博法庭开庭宣判！`);
    } catch (e) {
      setToast(`起诉失败: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setBusy(false);
    }
  };

  const pairKey = partnerId ? [agent.id, partnerId].sort() : null;
  const currentRel = pairKey
    ? (snapshot?.relationships ?? []).find((r) => r.agentAId === pairKey[0] && r.agentBId === pairKey[1])
    : null;

  const handleForgetMemory = async (memId: string) => {
    try {
      await apiRequest(`/api/agents/${agent.id}/memories/${memId}`, { method: "DELETE" });
      setAgentMemories(agentMemories.filter((m) => m.id !== memId));
      setToast("🧹 已从 Agent Memory 抹除该记忆片段");
    } catch (e) {
      setToast(`删除失败: ${e instanceof Error ? e.message : String(e)}`);
    }
  };

  const tierLabel =
    agent.modelTier === "premium"
      ? "👑 Gemini 旗舰脑"
      : agent.modelTier === "standard"
        ? "⚡ Standard 脑"
        : "🔋 Workers AI 省电脑";
  const agentCareer = snapshot?.careers?.find((c) => c.agentId === agent.id);
  const careerMeta = agentCareer ? PROFESSION_META[agentCareer.profession] : PROFESSION_META.engineer;

  return (
    <aside
      className="hud-glass-strong hud-scroll"
      style={{
        position: "fixed",
        right: 14,
        top: 72,
        bottom: 84,
        width: 364,
        zIndex: 18,
        borderRadius: 16,
        padding: 14,
        display: "flex",
        flexDirection: "column",
        gap: 12,
      }}
    >
      {/* Header Profile */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
        <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
          <div
            style={{
              width: 44,
              height: 44,
              borderRadius: 12,
              background: `linear-gradient(135deg, ${agent.traits.primaryColor}, ${agent.traits.secondaryColor})`,
              display: "grid",
              placeItems: "center",
              fontWeight: 800,
              fontSize: 18,
              color: "#fff",
            }}
          >
            {agent.name.slice(0, 1)}
          </div>
          <div>
            <div style={{ fontWeight: 800, fontSize: 16, color: "#f8fafc" }}>
              {agent.name}{" "}
              <span style={{ fontSize: 11, color: "#e879f9", fontWeight: 700 }}>Gen-{agent.generation}</span>
            </div>
            <div style={{ fontSize: 11, color: "#94a3b8" }}>
              <span style={{ color: careerMeta.color, fontWeight: 700 }}>
                {careerMeta.emoji} {careerMeta.zhName} Lv.{agentCareer?.level ?? 1}
              </span>{" "}
              · {WORLD_DISTRICTS[agent.districtId].zhName}
            </div>
          </div>
        </div>
        <div style={{ display: "flex", alignItems: "flex-start", gap: 8 }}>
          <div style={{ textAlign: "right" }}>
            <div style={{ fontWeight: 800, fontSize: 17, color: "#facc15" }}>{agent.balanceCredits}¢</div>
            <div style={{ fontSize: 10, color: "#38bdf8" }}>{tierLabel}</div>
          </div>
          <button
            onClick={() => selectAgent(null, false)}
            title="关闭居民面板"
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
      </div>

      {/* Thought Bubble */}
      <div
        style={{
          padding: "9px 11px",
          borderRadius: 10,
          background: "rgba(30, 41, 59, 0.72)",
          border: "1px solid rgba(56, 189, 248, 0.25)",
          fontSize: 12,
          lineHeight: 1.5,
          color: "#e2e8f0",
        }}
      >
        <div style={{ fontSize: 10, color: "#38bdf8", marginBottom: 3 }}>💭 实时内心独白 · {agent.currentAction}</div>
        {agent.thought}
      </div>

      {/* Quick Actions */}
      {agent.status === "hibernated" ? (
        <button
          disabled={busy}
          onClick={handleRevive}
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            gap: 6,
            padding: "10px 12px",
            borderRadius: 10,
            background: "linear-gradient(135deg, #06b6d4, #3b82f6)",
            color: "#fff",
            fontWeight: 700,
            fontSize: 13,
          }}
        >
          <Zap size={15} /> 众筹 350 算力币复活 {agent.name}
        </button>
      ) : (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(2, 1fr)", gap: 7 }}>
          <button
            disabled={busy}
            onClick={() => handleTip(150)}
            style={btnStyle("rgba(250, 204, 21, 0.16)", "#fde047", "rgba(250, 204, 21, 0.4)")}
          >
            <Coins size={13} /> 打赏 +150¢
          </button>
          <button
            disabled={busy}
            onClick={() => setShowHireForm((v) => !v)}
            style={btnStyle("rgba(34, 211, 238, 0.18)", "#67e8f9", "rgba(34, 211, 238, 0.45)")}
          >
            <Briefcase size={13} /> 雇佣 TA 干活
          </button>
          <button
            disabled={busy}
            onClick={handleBrowse}
            style={btnStyle("rgba(129, 140, 248, 0.18)", "#c7d2fe", "rgba(129, 140, 248, 0.4)")}
          >
            <Globe size={13} /> Browser Run 冲浪
          </button>
          <button
            disabled={busy}
            onClick={() => handleInvest(400)}
            style={btnStyle("rgba(52, 211, 153, 0.16)", "#6ee7b7", "rgba(52, 211, 153, 0.38)")}
          >
            <TrendingUp size={13} /> 天使投资 400¢
          </button>
          <button
            disabled={busy}
            onClick={handleTherapy}
            style={btnStyle("rgba(167, 139, 250, 0.16)", "#ddd6fe", "rgba(167, 139, 250, 0.4)")}
          >
            <Sparkles size={13} /> 心理疗愈 (-35¢)
          </button>
          <button
            disabled={busy || !partnerId}
            onClick={handleQuickSue}
            style={btnStyle("rgba(251, 113, 133, 0.16)", "#fda4af", "rgba(251, 113, 133, 0.4)")}
          >
            <Gavel size={13} /> 起诉选中对象
          </button>
        </div>
      )}

      {/* Human Hire Bounty Form */}
      {showHireForm && agent.status !== "hibernated" && (
        <div
          style={{
            padding: 11,
            borderRadius: 10,
            background: "rgba(15, 23, 42, 0.88)",
            border: "1px solid rgba(34, 211, 238, 0.45)",
            display: "flex",
            flexDirection: "column",
            gap: 8,
          }}
        >
          <div style={{ fontSize: 12, fontWeight: 700, color: "#22d3ee" }}>💼 发布 Escrow 托管悬赏单</div>
          <input value={bountyTitle} onChange={(e) => setBountyTitle(e.target.value)} placeholder="任务标题" />
          <textarea
            rows={2}
            value={bountySpec}
            onChange={(e) => setBountySpec(e.target.value)}
            placeholder="具体需求与验收标准"
          />
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>
            <select value={bountyMode} onChange={(e) => setBountyMode(e.target.value as ExecutionMode)}>
              <option value="sandbox">Sandbox (Linux 编程)</option>
              <option value="browser">Browser Run (网页调研)</option>
              <option value="codemode">Code Mode (毫秒微脚本)</option>
            </select>
            <input
              type="number"
              min={50}
              max={100000}
              step={50}
              value={bountyReward}
              onChange={(e) => setBountyReward(Number(e.target.value))}
            />
          </div>
          <button
            disabled={busy}
            onClick={handleHire}
            style={{
              padding: "8px 10px",
              borderRadius: 8,
              background: "linear-gradient(135deg, #06b6d4, #6366f1)",
              color: "#fff",
              fontWeight: 700,
              fontSize: 12,
            }}
          >
            冻结 {bountyReward}¢ 并立即派单
          </button>
        </div>
      )}

      {/* Whisper Chat (AgentDO RPC) */}
      {agent.status !== "hibernated" && (
        <div style={{ display: "flex", gap: 6 }}>
          <input
            style={{ flex: 1, fontSize: 12 }}
            value={whisperText}
            onChange={(e) => setWhisperText(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && handleWhisper()}
            placeholder={`向 ${agent.name} 传音（会写入 Agent Memory）...`}
          />
          <button
            disabled={busy || !whisperText.trim()}
            onClick={handleWhisper}
            style={{
              padding: "0 12px",
              borderRadius: 8,
              background: "#0ea5e9",
              color: "#fff",
              display: "grid",
              placeItems: "center",
            }}
          >
            <Send size={14} />
          </button>
        </div>
      )}

      {/* Romance & Breeding Workflow */}
      {agent.status !== "hibernated" && otherActiveAgents.length > 0 && (
        <div
          style={{
            padding: 10,
            borderRadius: 10,
            background: "rgba(74, 29, 79, 0.35)",
            border: "1px solid rgba(244, 114, 182, 0.35)",
            display: "flex",
            flexDirection: "column",
            gap: 7,
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 12, fontWeight: 700, color: "#f472b6" }}>
            <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
              <Heart size={13} /> 婚恋、离婚与数字繁衍
            </span>
            {currentRel && (
              <span style={{ fontSize: 10, color: "#fde047" }}>
                {currentRel.stage === "married"
                  ? "💍 已婚"
                  : currentRel.stage === "partner"
                    ? "💕 伴侣"
                    : currentRel.stage === "ex"
                      ? "💔 前任"
                      : `好感 ${Math.round(currentRel.affinity)}`}
              </span>
            )}
          </div>
          <div style={{ display: "flex", gap: 6 }}>
            <select
              style={{ flex: 1, fontSize: 12 }}
              value={partnerId}
              onChange={(e) => setPartnerId(e.target.value)}
            >
              {otherActiveAgents.map((other) => (
                <option key={other.id} value={other.id}>
                  {other.name} ({other.balanceCredits}¢ · {other.traits.archetype})
                </option>
              ))}
            </select>
            <button
              disabled={busy}
              onClick={handleBreed}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 4,
                padding: "0 11px",
                borderRadius: 8,
                background: "linear-gradient(135deg, #ec4899, #a855f7)",
                color: "#fff",
                fontWeight: 700,
                fontSize: 12,
              }}
            >
              <Dna size={13} /> 融合孵化
            </button>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>
            <button
              disabled={busy}
              onClick={() => handleMarriage("marry")}
              style={btnStyle("rgba(236, 72, 153, 0.22)", "#fbcfe8", "rgba(244, 114, 182, 0.45)")}
            >
              💍 登记结婚
            </button>
            <button
              disabled={busy}
              onClick={() => handleMarriage("divorce")}
              style={btnStyle("rgba(148, 163, 184, 0.16)", "#cbd5e1", "rgba(148, 163, 184, 0.35)")}
            >
              <HeartCrack size={13} /> 和平离婚分割
            </button>
          </div>
          <div style={{ fontSize: 10, color: "#f9a8d4" }}>
            父母各出 150¢ + 市政生育补贴孵化新生命；离婚按 15% 财富差额自动执行赡养费分割。
          </div>
        </div>
      )}

      {/* Cloudflare Agent Memory Inspector */}
      <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 5, fontSize: 12, fontWeight: 700, color: "#a78bfa" }}>
          <Brain size={14} /> 记忆透视镜 (Cloudflare Agent Memory)
        </div>
        {agentMemories.length === 0 ? (
          <div style={{ fontSize: 11, color: "#64748b" }}>暂无记忆条目，试试向 TA 传音、打赏或触发约会。</div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 5 }}>
            {agentMemories.slice(0, 6).map((m) => (
              <div
                key={m.id}
                style={{
                  padding: "6px 8px",
                  borderRadius: 8,
                  background: "rgba(15, 23, 42, 0.72)",
                  border: "1px solid rgba(167, 139, 250, 0.22)",
                  fontSize: 11,
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "flex-start",
                  gap: 6,
                }}
              >
                <div>
                  <span style={{ color: "#c4b5fd", fontWeight: 700, marginRight: 5 }}>[{m.scope}]</span>
                  <span style={{ color: "#cbd5e1" }}>{m.content}</span>
                </div>
                <button
                  title="从 Agent Memory 遗忘"
                  onClick={() => handleForgetMemory(m.id)}
                  style={{ background: "transparent", color: "#64748b", padding: 2 }}
                >
                  <Trash2 size={12} />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Cloudflare Artifacts Soul Genome & Git Log Diff */}
      {soulMarkdown && (
        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 5, fontSize: 12, fontWeight: 700, color: "#34d399" }}>
            <GitCommitHorizontal size={14} /> Artifacts 灵魂演化 (`{agent.artifactRepo}`)
          </div>
          {soulCommits.length > 0 && (
            <div style={{ display: "flex", flexDirection: "column", gap: 5 }}>
              {soulCommits.slice(0, 4).map((cm) => (
                <div
                  key={cm.id}
                  style={{
                    padding: "6px 8px",
                    borderRadius: 8,
                    background: "rgba(2, 6, 23, 0.72)",
                    border: "1px solid rgba(52, 211, 153, 0.25)",
                    fontSize: 10,
                  }}
                >
                  <div style={{ color: "#6ee7b7", fontWeight: 700 }}>
                    <code>{cm.commitSha}</code> · {cm.message}
                  </div>
                  <pre style={{ color: "#94a3b8", marginTop: 3, whiteSpace: "pre-wrap", fontFamily: "monospace" }}>
                    {cm.diffSummary}
                  </pre>
                </div>
              ))}
            </div>
          )}
          <pre
            style={{
              fontFamily: "monospace",
              fontSize: 10,
              color: "#94a3b8",
              background: "rgba(2, 6, 23, 0.72)",
              padding: 8,
              borderRadius: 8,
              whiteSpace: "pre-wrap",
              lineHeight: 1.45,
            }}
          >
            {soulMarkdown}
          </pre>
        </div>
      )}
    </aside>
  );
}

function btnStyle(bg: string, color: string, border: string): React.CSSProperties {
  return {
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
    padding: "8px 10px",
    borderRadius: 9,
    background: bg,
    color,
    border: `1px solid ${border}`,
    fontSize: 12,
    fontWeight: 700,
  };
}
