import {JourneyGoal} from "./JourneyGoal";
import {DailyItinerary,useLiveAction} from "./DailyItinerary";
import {livePedestrians} from "../scene/pedestrians";
import { ResidentPortrait } from "./ResidentPortrait";
import { ageLabel, genderOf, stageOf, citizenCode, occupation } from "../residents";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Brain,
  Briefcase,
  CalendarClock,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Coins,
  Crosshair,
  Dna,
  Gavel,
  GitCommitHorizontal,
  Globe,
  Heart,
  HeartCrack,
  Lightbulb,
  MapPin,
  RefreshCw,
  ScanFace,
  Send,
  Sparkles,
  Trash2,
  TrendingUp,
  UserCheck,
  X,
  Zap,
} from "lucide-react";
import {
  ADULT_AGE_YEARS,
  FERTILE_MAX_AGE_YEARS,
  WORLD_DISTRICTS,
  adultResident,
  committedPartners,
  kinship,
  worldMoment,
  computeAgentLifeSummary,
  computeDesiredChildrenCap,
  describeKinshipBlock,
  getKinshipBlockReason,
  getProfessionMeta,
  isAdultAge,
  isFertileAge,
  type AgentCognitionPayload,
  type AgentProfile,
  type DailyPlanSlot,
  type ExecutionMode,
  type MemoryItem,
  type ReflectionEntry,
  type SoulCommitEntry,
  type WorldSnapshot,
} from "@eden/shared";
import { apiRequest, speakCyberVoice, useEdenStore } from "../store";

type InspectorTab = "actions" | "plan" | "relations" | "memory" | "soul";

export function AgentInspector() {
  const snapshot = useEdenStore((s) => s.snapshot);
  const myAvatarId = useEdenStore((s) => s.myAvatarId);
  const selectedAgentId = useEdenStore((s) => s.selectedAgentId);
  const cameraMode = useEdenStore((s) => s.cameraMode);
  const selectAgent = useEdenStore((s) => s.selectAgent);
  const portrait=useEdenStore(s=>s.cameraMode==="follow"&&s.portraitView);
  const togglePortrait=useEdenStore(s=>s.togglePortrait);
  const setCameraMode = useEdenStore((s) => s.setCameraMode);
  const flyToPoint = useEdenStore((s) => s.flyToPoint);
  const setSnapshot = useEdenStore((s) => s.setSnapshot);
  const setLeftTab = useEdenStore((s) => s.setLeftTab);
  const setActiveModal = useEdenStore((s) => s.setActiveModal);
  const setToast = useEdenStore((s) => s.setToast);
  const busy = useEdenStore((s) => s.busy);
  const setBusy = useEdenStore((s) => s.setBusy);
  const agentMemories = useEdenStore((s) => s.agentMemories);
  const setAgentMemories = useEdenStore((s) => s.setAgentMemories);
  const soulMarkdown = useEdenStore((s) => s.soulMarkdown);
  const soulCommits = useEdenStore((s) => s.soulCommits);
  const setSoulData = useEdenStore((s) => s.setSoulData);
  const voiceEnabled = useEdenStore((s) => s.voiceEnabled);

  const [subTab, setSubTab] = useState<InspectorTab>("actions");
  const [whisperText, setWhisperText] = useState("");
  const [avatarChatText, setAvatarChatText] = useState("");
  const [lastAvatarReply, setLastAvatarReply] = useState<string | null>(null);
  const [bountyTitle, setBountyTitle] = useState("分析 Cloudflare AI 生态并输出可视化报告");
  const [bountySpec, setBountySpec] = useState("请编写脚本或调研网页，总结核心架构优势并附渲染预览截图。");
  const [bountyReward, setBountyReward] = useState(320);
  const [bountyMode, setBountyMode] = useState<ExecutionMode>("sandbox");
  const [partnerId, setPartnerId] = useState("");
  const [showHireForm, setShowHireForm] = useState(false);
  const [showRawSoul, setShowRawSoul] = useState(false);
  const [loadingDeepData, setLoadingDeepData] = useState(false);
  const [dailyPlan, setDailyPlan] = useState<DailyPlanSlot[]>([]);
  const [reflections, setReflections] = useState<ReflectionEntry[]>([]);

  const agents = snapshot?.agents ?? [];
  const orderedAgents = useMemo(() => {
    const rank = (s: string) => (s === "ascended" ? 2 : s === "hibernated" ? 1 : 0);
    return [...agents].sort((a, b) => rank(a.status) - rank(b.status) || b.balanceCredits - a.balanceCredits);
  }, [agents]);
  const myAvatar = myAvatarId ? agents.find((a) => a.id === myAvatarId) ?? null : null;
  const agentIndex = orderedAgents.findIndex((a) => a.id === selectedAgentId);
  const agent = agentIndex >= 0 ? orderedAgents[agentIndex] : null;
  const nowLabel = useLiveAction(selectedAgentId);
  const otherActiveAgents = agents.filter(
    (a) => a.id !== selectedAgentId && a.status !== "hibernated" && a.status !== "ascended"
  );

  const loadAgentDeepData = useCallback(
    async (agentId: string, signal?: AbortSignal) => {
      setLoadingDeepData(true);
      try {
        const [memRes, soulRes, cogRes] = await Promise.all([
          apiRequest<{ memories: MemoryItem[] }>(`/api/agents/${agentId}/memories`, { signal }).catch(() => ({
            memories: [],
          })),
          apiRequest<{ soulMarkdown: string; commits?: SoulCommitEntry[] }>(`/api/artifacts/${agentId}/soul`, {
            signal,
          }).catch(() => ({ soulMarkdown: "", commits: [] })),
          apiRequest<AgentCognitionPayload>(`/api/agents/${agentId}/cognition`, { signal }).catch(() => null),
        ]);
        if (signal?.aborted || useEdenStore.getState().selectedAgentId !== agentId) return;
        // A partial profile must still allow following the resident. An empty
        // schedule falls back to the locally derived plan for their occupation.
        setAgentMemories(Array.isArray(memRes?.memories) ? memRes.memories : []);
        setSoulData(typeof soulRes?.soulMarkdown === "string" ? soulRes.soulMarkdown : null,
          Array.isArray(soulRes?.commits) ? soulRes.commits : []);
        setDailyPlan(Array.isArray(cogRes?.dailyPlan) ? cogRes.dailyPlan : []);
        setReflections(Array.isArray(cogRes?.reflections) ? cogRes.reflections : []);
      } finally {
        if (!signal?.aborted) setLoadingDeepData(false);
      }
    },
    [setAgentMemories, setSoulData]
  );

  const chosenAt=snapshot?.careers?.find(c=>c.agentId===selectedAgentId)?.chosenAt;
  useEffect(() => {
    if (!selectedAgentId) return;
    const ctrl = new AbortController();
    setLastAvatarReply(null);
    setAgentMemories([]);
    setSoulData(null, []);
    setDailyPlan([]);
    setReflections([]);
    loadAgentDeepData(selectedAgentId, ctrl.signal);
    return () => ctrl.abort();
  }, [selectedAgentId, chosenAt, loadAgentDeepData, setAgentMemories, setSoulData]);

  const {related,committed}=useMemo(()=>{
    const people=snapshot?.agents??[];
    const related=kinship(people);
    const committed=committedPartners(people,snapshot?.relationships??[],snapshot?.timestamp??Date.now(),related);
    return {related,committed};
  },[snapshot]);
  const lastSubject=useRef<string|null>();
  useEffect(()=>{
    const changed=lastSubject.current!==selectedAgentId;
    lastSubject.current=selectedAgentId;
    if(!agent||(!changed&&otherActiveAgents.some(o=>o.id===partnerId)))return;
    const companion=otherActiveAgents.find(o=>o.id===committed.get(agent.id));
    const adult=otherActiveAgents.find(o=>!related(agent.id,o.id)&&adultResident(o,snapshot?.timestamp??Date.now()));
    setPartnerId((companion??adult??otherActiveAgents[0])?.id??"");
  },[agent,selectedAgentId,otherActiveAgents,partnerId,committed,related,snapshot?.timestamp]);

  // Refresh only the schedule when an existing selection changes slots.
  // This leaves drafts, messages and the resident's portrait intact.
  const clock=snapshot&&worldMoment(snapshot.timestamp);
  const visitKey=(clock?.day??0)+"/"+(agent?.visit?.id??Math.floor((clock?.hour??0)*2));
  const previous=useRef({id:selectedAgentId,key:visitKey});
  useEffect(()=>{
    const last=previous.current;
    previous.current={id:selectedAgentId,key:visitKey};
    if(!selectedAgentId||last.id!==selectedAgentId||last.key===visitKey)return;
    const ctrl=new AbortController();
    if(last.key.split("/")[0]!==visitKey.split("/")[0])setDailyPlan([]);
    apiRequest<AgentCognitionPayload>('/api/agents/'+selectedAgentId+'/cognition',{signal:ctrl.signal})
      .then(data=>{if(!ctrl.signal.aborted&&Array.isArray(data.dailyPlan))setDailyPlan(data.dailyPlan);})
      .catch(()=>{ /* keep the last recorded history during a reconnect */ });
    return ()=>ctrl.abort();
  },[selectedAgentId,visitKey]);

  if (!agent) return null;

  const isFollowing = cameraMode === "follow" && agent.status !== "ascended";
  const lifeSummary = computeAgentLifeSummary(agent);
  const stageMeta = stageOf(agent);
  const genderMeta = genderOf(agent);
  const ownChildren = agents.filter((a) => a.parentAId === agent.id || a.parentBId === agent.id);
  const desiredChildrenCap = computeDesiredChildrenCap(agent.balanceCredits);
  const selectedPartner = otherActiveAgents.find((a) => a.id === partnerId) ?? null;
  const partnerKinship = selectedPartner ? getKinshipBlockReason(agent.id, selectedPartner.id, agents) : null;
  const pairHasYouth =
    !isAdultAge(agent.ageYears, agent.traits.isHumanAvatar) ||
    (selectedPartner ? !isAdultAge(selectedPartner.ageYears, selectedPartner.traits.isHumanAvatar) : false);
  const pairSameSex = selectedPartner ? agent.gender === selectedPartner.gender : false;
  const pairPastFertile =
    !isFertileAge(agent.ageYears, agent.traits.isHumanAvatar) ||
    (selectedPartner ? !isFertileAge(selectedPartner.ageYears, selectedPartner.traits.isHumanAvatar) : false);
  const canMarryPartner = Boolean(selectedPartner) && !partnerKinship && !pairHasYouth;
  const canBreedPartner = canMarryPartner && !pairSameSex && !pairPastFertile;
  const agentCareer = snapshot?.careers?.find((c) => c.agentId === agent.id);
  const careerMeta = getProfessionMeta(agentCareer?.profession,agentCareer?.service);
  const partner=committed.get(agent.id);
  const other=otherActiveAgents.find(person=>person.id===partnerId);
  const now=snapshot?.timestamp??Date.now();
  const reason=!other?"请选择互动对象":related(agent.id,other.id)?"亲属之间可以探访，无法登记结婚或共同育儿":
    !adultResident(agent,now)||!adultResident(other,now)?"两人都成年后才能登记结婚或共同育儿":"";
  const priority=(r:NonNullable<typeof snapshot>["relationships"][number])=>{
    const other=r.agentAId===agent.id?r.agentBId:r.agentAId;
    return (other===partner?300:related(agent.id,other)?150:0)+r.affinity;
  };
  const agentRelations = (snapshot?.relationships ?? [])
    .filter((r) => r.agentAId === agent.id || r.agentBId === agent.id)
    .sort((a,b)=>priority(b)-priority(a));

  const cycleAgent = (delta: number) => {
    if (orderedAgents.length <= 1) return;
    const nextIdx = (agentIndex + delta + orderedAgents.length) % orderedAgents.length;
    selectAgent(orderedAgents[nextIdx].id, isFollowing);
  };

  const refreshAll = async () => {
    const snap = await apiRequest<WorldSnapshot>("/api/world/snapshot");
    setSnapshot(snap);
  };

  const handleAvatarQuickInteract = async (kind: "chat" | "gift" | "date") => {
    if (!myAvatar || myAvatar.id === agent.id) return;
    setBusy(true, `以「${myAvatar.name}」身份与 ${agent.name} 互动中...`);
    try {
      const res = await apiRequest<{
        reply: string;
        relationship: { affinity: number; stage: string };
        snapshot: WorldSnapshot;
      }>("/api/human-avatar/interact", {
        method: "POST",
        body: JSON.stringify({
          avatarId: myAvatar.id,
          targetAgentId: agent.id,
          kind,
          message: avatarChatText.trim() || undefined,
          giftAmount: kind === "gift" ? 80 : undefined,
        }),
      });
      setSnapshot(res.snapshot);
      setAvatarChatText("");
      setLastAvatarReply(res.reply);
      setToast(`💬 ${agent.name} 回复了你的分身（好感 ${res.relationship.affinity}）`, "success");
      if (voiceEnabled) speakCyberVoice(`${agent.name}说：${res.reply}`);
    } catch (e) {
      setToast(`分身互动失败: ${e instanceof Error ? e.message : String(e)}`, "error");
    } finally {
      setBusy(false);
    }
  };

  const handleInvest = async (amount: number) => {
    setBusy(true, `天使投资 ${agent.name}...`);
    try {
      const res = await apiRequest<{ equityPct: number }>("/api/investments", {
        method: "POST",
        body: JSON.stringify({ humanId: "human-observer", agentId: agent.id, amount }),
      });
      await refreshAll();
      setLeftTab("vc");
      setToast(`📈 天使投资 ${agent.name} ${amount}¢ 成功！占股 ${(res.equityPct * 100).toFixed(1)}% 享受自动分红`, "success");
    } catch (e) {
      setToast(`投资失败: ${e instanceof Error ? e.message : String(e)}`, "error");
    } finally {
      setBusy(false);
    }
  };

  const handleTip = async (amount: number) => {
    setBusy(true, `打赏 ${agent.name}...`);
    try {
      await apiRequest("/api/actions/tip", {
        method: "POST",
        body: JSON.stringify({ humanId: "human-observer", agentId: agent.id, amount, message: "加油干活！" }),
      });
      await refreshAll();
      setToast(`💎 已向 ${agent.name} 打赏 +${amount} 算力币！`, "success");
    } catch (e) {
      setToast(`打赏失败: ${e instanceof Error ? e.message : String(e)}`, "error");
    } finally {
      setBusy(false);
    }
  };

  const handleRevive = async () => {
    setBusy(true, `众筹复活 ${agent.name}...`);
    try {
      await apiRequest("/api/actions/revive", {
        method: "POST",
        body: JSON.stringify({ humanId: "human-observer", agentId: agent.id, amount: 350 }),
      });
      await refreshAll();
      setToast(`⚡ 众筹 350 算力币成功复活 ${agent.name}！`, "success");
    } catch (e) {
      setToast(`复活失败: ${e instanceof Error ? e.message : String(e)}`, "error");
    } finally {
      setBusy(false);
    }
  };

  const handleWhisper = async () => {
    if (!whisperText.trim()) return;
    setBusy(true, `向 ${agent.name} 传音...`);
    try {
      const res = await apiRequest<{ reply: string; modelUsed: string }>("/api/actions/whisper", {
        method: "POST",
        body: JSON.stringify({ humanId: "human-observer", agentId: agent.id, message: whisperText.trim() }),
      });
      setWhisperText("");
      await Promise.all([refreshAll(), loadAgentDeepData(agent.id)]);
      setToast(`💬 ${agent.name} (${res.modelUsed}): ${res.reply}`, "info");
      if (voiceEnabled) speakCyberVoice(`${agent.name}说：${res.reply}`, 1.08);
    } catch (e) {
      setToast(`传音失败: ${e instanceof Error ? e.message : String(e)}`, "error");
    } finally {
      setBusy(false);
    }
  };

  const handleBrowse = async () => {
    setBusy(true, `${agent.name} Browser Run 冲浪中...`);
    try {
      const res = await apiRequest<{ title: string }>("/api/actions/browse", {
        method: "POST",
        body: JSON.stringify({ agentId: agent.id, topic: "全球 AI Agent 最新进展" }),
      });
      await Promise.all([refreshAll(), loadAgentDeepData(agent.id)]);
      setToast(`🌐 ${agent.name} 冲浪归来：「${res.title}」`, "success");
    } catch (e) {
      setToast(`冲浪失败: ${e instanceof Error ? e.message : String(e)}`, "error");
    } finally {
      setBusy(false);
    }
  };

  const handleHire = async () => {
    setBusy(true, `派发 ${bountyMode} 悬赏单...`);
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
      setToast(`💼 ${agent.name} 已完成「${bountyTitle}」，请在左侧「悬赏」验收放款！`, "success");
    } catch (e) {
      setToast(`雇佣失败: ${e instanceof Error ? e.message : String(e)}`, "error");
    } finally {
      setBusy(false);
    }
  };

  const handleBreed = async () => {
    if (!partnerId) return;
    setBusy(true, "执行基因重组孵化工作流...");
    try {
      const res = await apiRequest<{ child: AgentProfile }>("/api/actions/romance", {
        method: "POST",
        body: JSON.stringify({ agentAId: agent.id, agentBId: partnerId, forceBreeding: true }),
      });
      await refreshAll();
      selectAgent(res.child.id, true);
      setActiveModal("family");
      setToast(`欢迎 ${res.child.name} · ${citizenCode(res.child)}，已根据双方家族特征生成外观`, "success");
    } catch (e) {
      setToast(`繁衍未满足条件: ${e instanceof Error ? e.message : String(e)}`, "error");
    } finally {
      setBusy(false);
    }
  };

  const handleMarriage = async (action: "marry" | "divorce") => {
    if (!partnerId) return;
    setBusy(true, action === "marry" ? "登记霓虹婚礼..." : "执行离婚财产分割...");
    try {
      const res = await apiRequest<{ couple: [string, string]; alimonyCredits?: number }>("/api/actions/marriage", {
        method: "POST",
        body: JSON.stringify({ agentAId: agent.id, agentBId: partnerId, action }),
      });
      await Promise.all([refreshAll(), loadAgentDeepData(agent.id)]);
      const msg =
        action === "marry"
          ? `💍 全城喜讯！${res.couple[0]} 与 ${res.couple[1]} 正式登记结婚！`
          : `💔 ${res.couple[0]} 与 ${res.couple[1]} 和平离婚${res.alimonyCredits ? `（财产分割 ${res.alimonyCredits}¢）` : ""}`;
      setToast(msg, action === "marry" ? "success" : "warn");
      if (voiceEnabled) speakCyberVoice(msg);
    } catch (e) {
      setToast(`婚姻操作失败: ${e instanceof Error ? e.message : String(e)}`, "error");
    } finally {
      setBusy(false);
    }
  };

  const handleTherapy = async () => {
    setBusy(true, "心理疗愈中...");
    try {
      const res = await apiRequest<{ therapistName: string; advice: string; feeCredits: number }>("/api/actions/therapy", {
        method: "POST",
        body: JSON.stringify({ patientAgentId: agent.id }),
      });
      await refreshAll();
      setToast(`🧘 疗愈师 ${res.therapistName} (-${res.feeCredits}¢)：${res.advice}`, "success");
      if (voiceEnabled) speakCyberVoice(`心理疗愈师${res.therapistName}安慰道：${res.advice}`, 0.96);
    } catch (e) {
      setToast(`心理疗愈失败: ${e instanceof Error ? e.message : String(e)}`, "error");
    } finally {
      setBusy(false);
    }
  };

  const handleQuickSue = async () => {
    if (!partnerId) return;
    setBusy(true, "向赛博法庭立案...");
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
      setActiveModal("city_hall");
      setToast(`⚖️ ${agent.name} 已正式提起民事诉讼，请在赛博法庭开庭宣判！`, "warn");
    } catch (e) {
      setToast(`起诉失败: ${e instanceof Error ? e.message : String(e)}`, "error");
    } finally {
      setBusy(false);
    }
  };

  const handleForgetMemory = async (memId: string) => {
    try {
      await apiRequest(`/api/agents/${agent.id}/memories/${memId}`, { method: "DELETE" });
      setAgentMemories(agentMemories.filter((m) => m.id !== memId));
      setToast("🧹 已从 Agent Memory 抹除该记忆片段", "info");
    } catch (e) {
      setToast(`删除失败: ${e instanceof Error ? e.message : String(e)}`, "error");
    }
  };

  const handleReflect = async () => {
    setBusy(true, `${agent.name} 深度认知反思中...`);
    try {
      const res = await apiRequest<{ reflection: ReflectionEntry }>(`/api/agents/${agent.id}/reflect`, {
        method: "POST",
      });
      await Promise.all([refreshAll(), loadAgentDeepData(agent.id)]);
      setToast(`🧠 ${agent.name} 完成 Lv.${res.reflection.depth} 反思：${res.reflection.theme}`, "success");
      if (voiceEnabled) speakCyberVoice(`${agent.name}反思道：${res.reflection.insight}`);
    } catch (e) {
      setToast(`反思失败: ${e instanceof Error ? e.message : String(e)}`, "error");
    } finally {
      setBusy(false);
    }
  };

  const tierLabel =
    agent.modelTier === "premium" ? "👑 旗舰脑" : agent.modelTier === "standard" ? "⚡ 标准脑" : "🔋 省电脑";
  const motiveColor =
    lifeSummary.motiveTone === "good" ? "#34d399" : lifeSummary.motiveTone === "warn" ? "#facc15" : "#fb7185";

  return (
    <aside className={`hud-glass-strong animate-in drawer-panel-right ${isFollowing?"following":""}`}>
      <div className="sheet-drag-handle" onClick={() => selectAgent(null, false)} />
      {/* Top Switcher & Camera Follow Bar */}
      <div className="inspector-toolbar">
        <div className="inspector-picker-row">
          <button
            onClick={() => cycleAgent(-1)}
            title="上一位居民"
            className="btn-soft"
            style={{ padding: 5, borderRadius: 7 }}
          >
            <ChevronLeft size={13} />
          </button>
          <select
            value={agent.id}
            onChange={(e) => selectAgent(e.target.value, isFollowing)}
            style={{ flex: 1, fontSize: 12, fontWeight: 700, padding: "4px 8px", minWidth: 0 }}
          >
            {orderedAgents.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name} ({genderOf(a).symbol}{ageLabel(a)}) · {citizenCode(a)} ·{" "}
                {a.status === "ascended" ? "🌌先贤祠" : a.status === "hibernated" ? "❄️休眠" : `${a.balanceCredits}¢`}
              </option>
            ))}
          </select>
          <button
            onClick={() => cycleAgent(1)}
            title="下一位居民"
            className="btn-soft"
            style={{ padding: 5, borderRadius: 7 }}
          >
            <ChevronRight size={13} />
          </button>
        </div>

        <div className="inspector-actions-row">
          {agent.status !== "ascended" && (
            <>
              <button type="button" aria-pressed={portrait} aria-label="人物特写"
                className={`pill-btn ${portrait?"active":""}`} title={portrait?"回到跟随全景":"人物特写"}
                style={{height:26,padding:"0 6px",fontSize:10}}
                onClick={togglePortrait}>
                <ScanFace size={13}/> 特写
              </button>
              <button
                onClick={() => setCameraMode(isFollowing ? "orbit" : "follow")}
                title={isFollowing ? "取消镜头跟随" : "镜头锁定跟随该居民"}
                className={`pill-btn ${isFollowing ? "active" : ""}`}
                style={{ height: 26, padding: "0 8px", fontSize: 10 }}
              >
                <Crosshair size={11} /> {isFollowing ? "跟随中" : "跟随"}
              </button>
              <button
                onClick={() => {
                  const at = livePedestrians.get(agent.id) ?? agent.position;
                  if ("y" in at && at.y > 2) selectAgent(agent.id, true);
                  else flyToPoint(at.x, at.z, agent.name, 9);
                }}
                title="飞往居民当前 3D 坐标"
                className="pill-btn"
                style={{ height: 26, padding: "0 7px" }}
              >
                <MapPin size={11} />
              </button>
            </>
          )}
          <button
            onClick={() => selectAgent(null, false)}
            title="关闭居民面板 (Esc)"
            className="btn-soft"
            style={{ padding: 5, borderRadius: 7 }}
          >
            <X size={13} />
          </button>
        </div>
      </div>

      {/* Identity & Sims Vitals Header */}
      <div style={{ padding: "12px 14px 10px", borderBottom: "1px solid rgba(255,255,255,0.08)", display: "flex", flexDirection: "column", gap: 10 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10 }}>
          <div style={{ display: "flex", gap: 10, alignItems: "center", minWidth: 0 }}>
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
                flexShrink: 0,
                boxShadow: `0 6px 18px ${agent.traits.primaryColor}44`,
              }}
            >
              <ResidentPortrait className="resident-thumb" person={agent}/>
            </div>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontWeight: 800, fontSize: 15, color: "#f8fafc", display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                <span>{agent.name}</span>
                <span style={{ color: genderMeta.color, fontSize: 12 }} title={`性别：${genderMeta.zhName}`}>
                  {genderMeta.symbol}
                </span>
                <span className="citizen-number" title={`伊甸市民号 · 第 ${agent.generation} 代`}>{citizenCode(agent)}</span>
                <span
                  title={stageMeta.summary}
                  style={{
                    fontSize: 10,
                    padding: "1px 6px",
                    borderRadius: 999,
                    background: `${stageMeta.color}22`,
                    color: stageMeta.color,
                    border: `1px solid ${stageMeta.color}44`,
                    fontWeight: 700,
                  }}
                >
                  {agent.status === "ascended"
                    ? `🌌 先祖 · 享年${agent.ageYears}岁`
                    : agent.traits.isHumanAvatar
                      ? `👤 永生分身`
                      : `${stageMeta.emoji} ${ageLabel(agent)} · ${stageMeta.shortLabel}`}
                </span>
                <span style={{ fontSize: 10, color: "#94a3b8", fontWeight: 600 }}>{lifeSummary.wealthClass}</span>
              </div>
              <div style={{ fontSize: 11, color: "#94a3b8", marginTop: 2 }}>
                <span style={{ color: careerMeta.color, fontWeight: 700 }}>
                  {careerMeta.emoji} {careerMeta.zhName} Lv.{agentCareer?.level ?? 1}
                </span>{" "}
                · {agent.status === "ascended" ? "伊甸先贤祠" : WORLD_DISTRICTS[agent.districtId].zhName}
                {" · "}
                <span title="当前亲生子女数 / 当前财富阶层理想生育上限">
                  子女 {ownChildren.length}/{agent.ageYears >= 55 && !agent.traits.isHumanAvatar ? "绝育" : desiredChildrenCap}
                </span>
              </div>
            </div>
          </div>

          <div style={{ textAlign: "right", flexShrink: 0 }}>
            <div style={{ fontWeight: 800, fontSize: 17, color: "#facc15" }}>{agent.balanceCredits}¢</div>
            <div style={{ fontSize: 10, color: "#38bdf8", fontWeight: 700 }}>{tierLabel}</div>
          </div>
        </div>

        {(agentCareer?.service || agentCareer?.motivation)&&<button className="career-note" onClick={()=>setActiveModal("careers")}>
          {agentCareer?.service && <strong>接单中 · {agentCareer.service}</strong>}
          {agentCareer?.motivation && <span>{agentCareer.motivation}</span>}
        </button>}
        {/* Sims-Style Needs & Vitals Meters */}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 8 }}>
          <VitalBar label="精力" value={Math.round(agent.energy)} max={100} color={agent.energy < 35 ? "#fb7185" : "#38bdf8"} />
          <VitalBar label="心情" value={Math.round(agent.mood)} max={100} color={agent.mood < 45 ? "#fb7185" : "#34d399"} />
          <VitalBar label="声望" value={Number(agent.reputationScore.toFixed(1))} max={10} color="#facc15" />
        </div>

        {/* Motive + Live Thought Bubble */}
        <div
          style={{
            padding: "8px 10px",
            borderRadius: 10,
            background: "rgba(15, 23, 42, 0.78)",
            border: "1px solid rgba(56, 189, 248, 0.22)",
            fontSize: 11,
            lineHeight: 1.48,
            color: "#e2e8f0",
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 4, gap: 6 }}>
            <span style={{ fontSize: 10, color: "#38bdf8", fontWeight: 700 }}>{nowLabel || agent.currentAction || "自主探索中"}</span>
            <span style={{ fontSize: 10, color: motiveColor, fontWeight: 700 }}>● {lifeSummary.motiveLabel}</span>
          </div>
          {agent.thought}
          {agent.status!=="ascended"&&<JourneyGoal key={agent.id} agent={agent}/>}
        </div>
      </div>

      {/* 5 Clean Sub-Tabs */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(5, 1fr)",
          borderBottom: "1px solid rgba(255,255,255,0.08)",
          background: "rgba(9, 14, 27, 0.72)",
        }}
      >
        {(
          [
            ["actions", "互动", <Zap size={12} key="a" />],
            ["plan", "日程", <CalendarClock size={12} key="p" />],
            ["relations", `关系`, <Heart size={12} key="r" />],
            ["memory", `记忆`, <Brain size={12} key="m" />],
            ["soul", `灵魂`, <GitCommitHorizontal size={12} key="s" />],
          ] as const
        ).map(([id, label, icon]) => {
          const active = subTab === id;
          return (
            <button
              key={id}
              onClick={() => setSubTab(id)}
              style={{
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                gap: 3,
                padding: "9px 2px",
                fontSize: 10,
                fontWeight: active ? 700 : 500,
                background: active ? "rgba(56, 189, 248, 0.14)" : "transparent",
                color: active ? "#7dd3fc" : "#94a3b8",
                borderBottom: active ? "2px solid #38bdf8" : "2px solid transparent",
              }}
            >
              {icon}
              <span>{label}</span>
            </button>
          );
        })}
      </div>

      {/* Sub-Tab Body */}
      <div className="hud-scroll" style={{ flex: 1, padding: 13, display: "flex", flexDirection: "column", gap: 11 }}>
        {/* SUB-TAB 1: INTERACTIONS */}
        {subTab === "actions" && (
          <>
            {agent.status === "ascended" ? (
              <div
                className="hud-card"
                style={{
                  borderColor: "rgba(192, 132, 252, 0.35)",
                  background: "rgba(88, 28, 135, 0.18)",
                  padding: 14,
                  fontSize: 12,
                  color: "#e2e8f0",
                  lineHeight: 1.6,
                }}
              >
                <div style={{ fontWeight: 800, color: "#e9d5ff", marginBottom: 4 }}>
                  🌌 已数字飞升 · 荣归伊甸先贤祠（享年 {agent.ageYears} 岁）
                </div>
                <div>
                  {agent.name} 已圆满走完数字一生，名下资产与房产已按血缘继承移交后人。你仍可在上方「关系」「记忆」「灵魂」页签查阅其家族脉络与传世记录。
                </div>
              </div>
            ) : agent.status === "hibernated" ? (
              <button
                disabled={busy}
                onClick={handleRevive}
                className="btn-primary"
                style={{ padding: "11px 14px", fontSize: 13 }}
              >
                <Zap size={15} /> 众筹 350 算力币复活 {agent.name}
              </button>
            ) : (
              <>
                {/* Human Digital Avatar Face-to-Face Interaction Bar */}
                {myAvatar && myAvatar.id !== agent.id ? (
                  <div
                    className="hud-card"
                    style={{
                      borderColor: "rgba(250, 204, 21, 0.45)",
                      background: "rgba(250, 204, 21, 0.06)",
                      display: "flex",
                      flexDirection: "column",
                      gap: 7,
                    }}
                  >
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 11 }}>
                      <strong style={{ color: "#fde68a" }}>👤 以我的分身「{myAvatar.name}」面对面互动</strong>
                      <button
                        onClick={() => setActiveModal("avatar")}
                        style={{ background: "transparent", color: "#38bdf8", fontSize: 10, fontWeight: 700 }}
                      >
                        分身中枢 →
                      </button>
                    </div>
                    <div style={{ display: "flex", gap: 6 }}>
                      <input
                        value={avatarChatText}
                        onChange={(e) => setAvatarChatText(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" && !busy) handleAvatarQuickInteract("chat");
                        }}
                        placeholder={`对 ${agent.name} 说话（TA 会实时回复）...`}
                        style={{ flex: 1, minWidth: 0, fontSize: 11, padding: "6px 9px" }}
                      />
                      <button
                        disabled={busy}
                        onClick={() => handleAvatarQuickInteract("chat")}
                        className="btn-primary"
                        style={{ padding: "0 10px", fontSize: 11, flexShrink: 0 }}
                      >
                        <Send size={11} /> 聊天
                      </button>
                    </div>
                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>
                      <button
                        disabled={busy}
                        onClick={() => handleAvatarQuickInteract("gift")}
                        className="btn-soft"
                        style={{ borderColor: "rgba(250, 204, 21, 0.35)", color: "#fde68a", padding: "6px 8px" }}
                      >
                        🎁 送红包 80¢
                      </button>
                      <button
                        disabled={busy}
                        onClick={() => handleAvatarQuickInteract("date")}
                        className="btn-soft"
                        style={{ borderColor: "rgba(244, 114, 182, 0.38)", color: "#fbcfe8", padding: "6px 8px" }}
                      >
                        💘 邀约星光约会
                      </button>
                    </div>
                    {lastAvatarReply && (
                      <div
                        style={{
                          padding: "7px 9px",
                          borderRadius: 8,
                          background: "rgba(9, 14, 27, 0.82)",
                          border: "1px solid rgba(56, 189, 248, 0.25)",
                          fontSize: 11,
                          color: "#f8fafc",
                          lineHeight: 1.45,
                        }}
                      >
                        <strong style={{ color: "#38bdf8" }}>{agent.name} 回复：</strong>
                        {lastAvatarReply}
                      </div>
                    )}
                  </div>
                ) : !myAvatar ? (
                  <button
                    onClick={() => setActiveModal("avatar")}
                    style={btnStyle("rgba(250, 204, 21, 0.14)", "#fde68a", "rgba(250, 204, 21, 0.4)")}
                  >
                    👤 创建你的人类数字分身 · 与 {agent.name} 面对面聊天约会
                  </button>
                ) : (
                  <button
                    onClick={() => setActiveModal("avatar")}
                    style={btnStyle("rgba(250, 204, 21, 0.2)", "#fde68a", "rgba(250, 204, 21, 0.55)")}
                  >
                    ★ 这是你的数字分身 · 打开我的分身控制台
                  </button>
                )}

                <div style={{ display: "grid", gridTemplateColumns: "repeat(2, 1fr)", gap: 7 }}>
                  <button
                    disabled={busy}
                    onClick={() => handleTip(150)}
                    style={btnStyle("rgba(250, 204, 21, 0.14)", "#fde047", "rgba(250, 204, 21, 0.36)")}
                  >
                    <Coins size={13} /> 打赏 +150¢
                  </button>
                  <button
                    disabled={busy}
                    onClick={() => setShowHireForm((v) => !v)}
                    style={btnStyle("rgba(34, 211, 238, 0.16)", "#67e8f9", "rgba(34, 211, 238, 0.4)")}
                  >
                    <Briefcase size={13} /> {showHireForm ? "收起派单" : "雇佣 TA 干活"}
                  </button>
                  <button
                    disabled={busy}
                    onClick={handleBrowse}
                    style={btnStyle("rgba(129, 140, 248, 0.16)", "#c7d2fe", "rgba(129, 140, 248, 0.36)")}
                  >
                    <Globe size={13} /> Browser 冲浪
                  </button>
                  <button
                    disabled={busy}
                    onClick={() => handleInvest(400)}
                    style={btnStyle("rgba(52, 211, 153, 0.14)", "#6ee7b7", "rgba(52, 211, 153, 0.34)")}
                  >
                    <TrendingUp size={13} /> 天使投资 400¢
                  </button>
                  <button
                    disabled={busy}
                    onClick={handleTherapy}
                    style={btnStyle("rgba(167, 139, 250, 0.14)", "#ddd6fe", "rgba(167, 139, 250, 0.36)")}
                  >
                    <Sparkles size={13} /> 心理疗愈 (-35¢)
                  </button>
                  <button
                    disabled={busy}
                    onClick={() => setActiveModal("careers")}
                    style={btnStyle("rgba(74, 222, 128, 0.14)", "#86efac", "rgba(74, 222, 128, 0.34)")}
                  >
                    <UserCheck size={13} /> 职业意愿
                  </button>
                </div>

                {showHireForm && (
                  <div
                    className="hud-card"
                    style={{ borderColor: "rgba(34, 211, 238, 0.42)", display: "flex", flexDirection: "column", gap: 8 }}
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
                    <button disabled={busy} onClick={handleHire} className="btn-primary">
                      冻结 {bountyReward}¢ 并立即派单
                    </button>
                  </div>
                )}

                {/* Whisper Chat */}
                <div className="hud-card" style={{ display: "flex", flexDirection: "column", gap: 7 }}>
                  <div style={{ fontSize: 11, fontWeight: 700, color: "#94a3b8" }}>💬 直接传音对话（写入 Agent Memory）</div>
                  <div style={{ display: "flex", gap: 6 }}>
                    <input
                      style={{ flex: 1, fontSize: 12 }}
                      value={whisperText}
                      onChange={(e) => setWhisperText(e.target.value)}
                      onKeyDown={(e) => e.key === "Enter" && handleWhisper()}
                      placeholder={`对 ${agent.name} 说点什么...`}
                    />
                    <button
                      disabled={busy || !whisperText.trim()}
                      onClick={handleWhisper}
                      style={{
                        padding: "0 12px",
                        borderRadius: 9,
                        background: "#0ea5e9",
                        color: "#fff",
                        display: "grid",
                        placeItems: "center",
                      }}
                    >
                      <Send size={14} />
                    </button>
                  </div>
                </div>

                {/* Traits & Skills */}
                <div className="hud-card" style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                  <div style={{ fontSize: 11, fontWeight: 700, color: "#94a3b8" }}>🧬 基因特质与擅长技能</div>
                  <div style={{ fontSize: 11, color: "#cbd5e1" }}>职业意愿 · {agentCareer?.motivation || careerMeta.zhName}</div>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 5 }}>
                    {agent.traits.skills.map((skill) => (
                      <span
                        key={skill}
                        style={{
                          padding: "2px 8px",
                          borderRadius: 999,
                          fontSize: 10,
                          fontWeight: 600,
                          background: "rgba(56, 189, 248, 0.14)",
                          color: "#7dd3fc",
                          border: "1px solid rgba(56, 189, 248, 0.28)",
                        }}
                      >
                        {skill}
                      </span>
                    ))}
                  </div>
                </div>
              </>
            )}
          </>
        )}

        {/* SUB-TAB 2: DAILY PLAN & MULTI-ROUND REFLECTION TIMELINE */}
        {subTab === "plan" && (
          <>
            {snapshot&&<DailyItinerary agent={agent} snapshot={snapshot} history={dailyPlan} nowLabel={nowLabel}/>}
            {/* Multi-Round Reflections Stream */}
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 6 }}>
              <span style={{ fontSize: 11, fontWeight: 700, color: "#c084fc", display: "inline-flex", alignItems: "center", gap: 4 }}>
                <Lightbulb size={13} /> 多轮认知反思时间轴 ({reflections.length})
              </span>
              <button
                disabled={busy || agent.status === "hibernated"}
                onClick={handleReflect}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 4,
                  padding: "4px 9px",
                  borderRadius: 8,
                  background: "linear-gradient(135deg, #6366f1, #a855f7)",
                  color: "#fff",
                  fontSize: 10,
                  fontWeight: 700,
                }}
              >
                <Sparkles size={11} /> 触发深度反思
              </button>
            </div>

            {reflections.length === 0 ? (
              <div style={{ fontSize: 11, color: "#64748b", textAlign: "center", padding: "14px 8px" }}>
                暂无反思记录，点击右上角「触发深度反思」让 {agent.name} 复盘近期记忆并提炼高阶人生洞察。
              </div>
            ) : (
              reflections.map((ref) => {
                const depthColor = ref.depth >= 3 ? "#facc15" : ref.depth === 2 ? "#c084fc" : "#38bdf8";
                return (
                  <div
                    key={ref.id}
                    className="hud-card"
                    style={{ borderColor: `${depthColor}44`, display: "flex", flexDirection: "column", gap: 5 }}
                  >
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 10 }}>
                      <span
                        style={{
                          padding: "2px 7px",
                          borderRadius: 999,
                          background: `${depthColor}22`,
                          color: depthColor,
                          fontWeight: 800,
                        }}
                      >
                        Lv.{ref.depth} · {ref.theme}
                      </span>
                      <span style={{ color: "#64748b" }}>{new Date(ref.createdAt).toLocaleTimeString()}</span>
                    </div>
                    <div style={{ fontSize: 11, color: "#e2e8f0", lineHeight: 1.55 }}>{ref.insight}</div>
                    <div style={{ fontSize: 10, color: "#94a3b8", display: "flex", alignItems: "center", gap: 8 }}>
                      <span style={{ display: "inline-flex", alignItems: "center", gap: 3 }}>
                        <CheckCircle2 size={10} color="#34d399" /> 消化 {ref.sourceMemoryCount} 条记忆
                      </span>
                      <span style={{ color: "#34d399" }}>心情 +{ref.moodDelta}</span>
                    </div>
                  </div>
                );
              })
            )}
          </>
        )}

        {/* SUB-TAB 3: RELATIONS, MARRIAGE, BREEDING & COURT */}
        {subTab === "relations" && (
          <>
            {agent.parentAId && agent.parentBId && <button className="btn-soft" onClick={()=>setActiveModal("family")}>
              <Dna size={14}/> 查看 {agent.name} 的家庭合影
            </button>}
            {agent.status !== "hibernated" && agent.status !== "ascended" && otherActiveAgents.length > 0 && (
              <div
                className="hud-card"
                style={{
                  background: "rgba(74, 29, 79, 0.28)",
                  borderColor: "rgba(244, 114, 182, 0.35)",
                  display: "flex",
                  flexDirection: "column",
                  gap: 8,
                }}
              >
                <div style={{ fontSize: 12, fontWeight: 700, color: "#f472b6", display: "flex", alignItems: "center", gap: 5 }}>
                  <Heart size={13} /> 婚恋、繁衍与纠纷互动
                </div>
                <select aria-label="选择互动对象" style={{ fontSize: 12 }} value={partnerId} onChange={(e) => setPartnerId(e.target.value)}>
                  {otherActiveAgents.map((other) => {
                    const kin = getKinshipBlockReason(agent.id, other.id, agents);
                    const kinTag = kin === "lineal" ? " [直系血亲]" : kin === "sibling" ? " [亲兄妹]" : "";
                    return (
                      <option key={other.id} value={other.id}>
                        {other.name} ({genderOf(other).symbol}{ageLabel(other)})
                        {kinTag} · {citizenCode(other)} · {other.balanceCredits}¢ · {occupation(other, snapshot?.careers)}
                      </option>
                    );
                  })}
                </select>
                {(partnerKinship || pairHasYouth || pairSameSex || pairPastFertile) && (
                  <div
                    style={{
                      padding: "6px 9px",
                      borderRadius: 8,
                      background: "rgba(15, 23, 42, 0.72)",
                      border: "1px solid rgba(251, 113, 133, 0.35)",
                      fontSize: 10,
                      color: "#fecdd3",
                      lineHeight: 1.45,
                    }}
                  >
                    {partnerKinship
                      ? `🚫 伦理限制：双方为${describeKinshipBlock(partnerKinship)}，禁止登记结婚与基因繁衍`
                      : pairHasYouth
                        ? `🌱 未成年冷却期：未满 ${ADULT_AGE_YEARS} 岁少年阶段专注学习成长，暂不可婚育`
                        : pairSameSex
                          ? `⚤ 生理规则：同性之间不可基因繁衍（可正常社交或登记伴侣契约）`
                          : `🏛️ 育龄限制：超过 ${FERTILE_MAX_AGE_YEARS} 岁进入长老/暮年期，已停止生育下一代`}
                  </div>
                )}
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>
                  <button
                    disabled={busy || !canBreedPartner}
                    onClick={handleBreed}
                    style={{
                      ...btnStyle("linear-gradient(135deg, #ec4899, #a855f7)", "#ffffff", "transparent"),
                      opacity: canBreedPartner ? 1 : 0.4,
                    }}
                  >
                    <Dna size={13} /> 基因孵化
                  </button>
                  <button
                    disabled={busy || !canMarryPartner}
                    onClick={() => handleMarriage("marry")}
                    style={{
                      ...btnStyle("rgba(236, 72, 153, 0.2)", "#fbcfe8", "rgba(244, 114, 182, 0.4)"),
                      opacity: canMarryPartner ? 1 : 0.4,
                    }}
                  >
                    💍 登记结婚
                  </button>
                  <button
                    disabled={busy}
                    onClick={() => handleMarriage("divorce")}
                    style={btnStyle("rgba(148, 163, 184, 0.14)", "#cbd5e1", "rgba(148, 163, 184, 0.3)")}
                  >
                    <HeartCrack size={13} /> 和平离婚
                  </button>
                  <button
                    disabled={busy || !partnerId}
                    onClick={handleQuickSue}
                    style={btnStyle("rgba(251, 113, 133, 0.16)", "#fda4af", "rgba(251, 113, 133, 0.38)")}
                  >
                    <Gavel size={13} /> 提起诉讼
                  </button>
                </div>
                <div style={{ fontSize: 10, color: "#f9a8d4" }}>
                  {reason&&<div role="status" style={{marginBottom:5,color:"#fcd34d"}}>{reason}</div>}
                  双方各出 150¢，新居民另获市政生育补贴。系统会根据双亲特征和新市民号生成外貌。离婚时按财富差额的 15% 结算赡养费。
                </div>
              </div>
            )}

            <div style={{ fontSize: 11, fontWeight: 700, color: "#94a3b8" }}>当前社交关系网</div>
            {agentRelations.length === 0 ? (
              <div style={{ fontSize: 11, color: "#64748b", padding: "12px 0" }}>暂无已建立的关系记录。</div>
            ) : (
              agentRelations.map((rel) => {
                const otherId = rel.agentAId === agent.id ? rel.agentBId : rel.agentAId;
                const other = agents.find((a) => a.id === otherId);
                const stageLabel =
                  otherId===agent.parentAId||otherId===agent.parentBId?"父母":
                  other?.parentAId===agent.id||other?.parentBId===agent.id?"子女":
                  related(agent.id,otherId)?"亲属":
                  rel.stage==="married"?"已婚":
                  rel.stage==="widowed"?"已故配偶":
                  rel.stage==="ex"?"前任":
                  otherId===partner||((agent.traits.isHumanAvatar||other?.traits.isHumanAvatar)&&rel.stage==="partner")?"伴侣":
                  rel.childrenCount?"共同育儿":
                  rel.stage==="crush"?"心动":
                  rel.affinity>=78?"挚友":"好友";
                return (
                  <div
                    key={`${rel.agentAId}-${rel.agentBId}`}
                    onClick={() => {
                      setPartnerId(otherId);
                    }}
                    className="hud-card hud-card-interactive"
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      gap: 5,
                      borderColor: partnerId === otherId ? "rgba(244,114,182,0.5)" : undefined,
                    }}
                  >
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 12 }}>
                      <strong style={{ color: "#f8fafc" }}>{other?.name ?? otherId}</strong>
                      <span style={{ fontSize: 11, color: "#f472b6", fontWeight: 700 }}>
                        {stageLabel} · 好感 {Math.round(rel.affinity)}
                      </span>
                    </div>
                    <div className="meter-track">
                      <div
                        className="meter-fill"
                        style={{
                          width: `${Math.min(100, Math.max(0, rel.affinity))}%`,
                          background: rel.stage === "ex" || rel.stage === "widowed" ? "#64748b" : "linear-gradient(90deg, #ec4899, #f472b6)",
                        }}
                      />
                    </div>
                  </div>
                );
              })
            )}
          </>
        )}

        {/* SUB-TAB 3: AGENT MEMORY */}
        {subTab === "memory" && (
          <>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <span style={{ fontSize: 11, fontWeight: 700, color: "#a78bfa" }}>Cloudflare Agent Memory 记忆流</span>
              <button
                onClick={() => loadAgentDeepData(agent.id)}
                className="btn-soft"
                style={{ padding: "4px 8px", fontSize: 10 }}
              >
                <RefreshCw size={11} className={loadingDeepData ? "spin-icon" : ""} /> 刷新
              </button>
            </div>
            {agentMemories.length === 0 ? (
              <div style={{ fontSize: 11, color: "#64748b", padding: "16px 0", textAlign: "center" }}>
                暂无记忆条目，试试在「互动」中向 TA 传音、打赏或冲浪。
              </div>
            ) : (
              agentMemories.map((m) => (
                <div
                  key={m.id}
                  className="hud-card"
                  style={{
                    borderColor: "rgba(167, 139, 250, 0.22)",
                    fontSize: 11,
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "flex-start",
                    gap: 8,
                  }}
                >
                  <div style={{ lineHeight: 1.45 }}>
                    <span style={{ color: "#c4b5fd", fontWeight: 700, marginRight: 5 }}>[{m.scope}]</span>
                    <span style={{ color: "#cbd5e1" }}>{m.content}</span>
                  </div>
                  <button
                    title="从 Agent Memory 遗忘"
                    onClick={() => handleForgetMemory(m.id)}
                    style={{ background: "transparent", color: "#64748b", padding: 2, flexShrink: 0 }}
                  >
                    <Trash2 size={12} />
                  </button>
                </div>
              ))
            )}
          </>
        )}

        {/* SUB-TAB 4: SOUL EVOLUTION GIT LOG */}
        {subTab === "soul" && (
          <>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <span style={{ fontSize: 11, fontWeight: 700, color: "#34d399" }}>
                Artifacts 灵魂仓库 (`{agent.artifactRepo}`)
              </span>
              {soulMarkdown && (
                <button
                  onClick={() => setShowRawSoul((v) => !v)}
                  className="btn-soft"
                  style={{ padding: "4px 8px", fontSize: 10 }}
                >
                  {showRawSoul ? "隐藏 SOUL.md" : "查看 SOUL.md"}
                </button>
              )}
            </div>

            {showRawSoul && soulMarkdown && (
              <pre
                style={{
                  fontFamily: "var(--font-mono)",
                  fontSize: 10,
                  color: "#cbd5e1",
                  background: "rgba(2, 6, 23, 0.82)",
                  padding: 10,
                  borderRadius: 9,
                  border: "1px solid rgba(52, 211, 153, 0.24)",
                  whiteSpace: "pre-wrap",
                  lineHeight: 1.5,
                }}
              >
                {soulMarkdown}
              </pre>
            )}

            {soulCommits.length === 0 ? (
              <div style={{ fontSize: 11, color: "#64748b", padding: "16px 0", textAlign: "center" }}>
                尚无灵魂演化提交记录。
              </div>
            ) : (
              soulCommits.map((cm) => (
                <div key={cm.id} className="hud-card" style={{ borderColor: "rgba(52, 211, 153, 0.24)", fontSize: 10 }}>
                  <div style={{ color: "#6ee7b7", fontWeight: 700 }}>
                    <code style={{ fontFamily: "var(--font-mono)" }}>{cm.commitSha}</code> · {cm.message}
                  </div>
                  <pre
                    style={{
                      color: "#94a3b8",
                      marginTop: 4,
                      whiteSpace: "pre-wrap",
                      fontFamily: "var(--font-mono)",
                      lineHeight: 1.45,
                    }}
                  >
                    {cm.diffSummary}
                  </pre>
                </div>
              ))
            )}
          </>
        )}
      </div>
    </aside>
  );
}

function VitalBar({ label, value, max, color }: { label: string; value: number; max: number; color: string }) {
  const pct = Math.min(100, Math.max(0, (value / max) * 100));
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 10 }}>
        <span style={{ color: "#94a3b8" }}>{label}</span>
        <strong style={{ color }}>{value}</strong>
      </div>
      <div className="meter-track">
        <div className="meter-fill" style={{ width: `${pct}%`, background: color }} />
      </div>
    </div>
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
    fontSize: 11,
    fontWeight: 700,
  };
}
