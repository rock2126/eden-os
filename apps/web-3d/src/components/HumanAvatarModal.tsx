import { ageLabel, genderOf, citizenCode,occupation } from "../residents";
import { ResidentPortrait } from "./ResidentPortrait";
import { useMemo, useState } from "react";
import {
  Briefcase,
  Building2,
  Compass,
  Crosshair,
  Eye,
  Gift,
  Heart,
  Landmark,
  LogOut,
  MapPin,
  MessageCircle,
  Send,
  Sparkles,
  Sprout,
  UserCheck,
  UserPlus,
  Users,
} from "lucide-react";
import {
  BIOME_META,
  DISTRICT_IDS,
  GENDER_META,
  WORLD_DISTRICTS,
  describeKinshipBlock,
  getKinshipBlockReason,
  getProfessionMeta,
  isAdultAge,
  type AgentGender,
  type AgentProfile,
  type DistrictId,
  type MapSectorRecord,
  type RelationshipStage,
  type WorldSnapshot,
} from "@eden/shared";
import { apiRequest, speakCyberVoice, useEdenStore } from "../store";
import { ENTERABLE_INTERIORS } from "../scene/worldPhysics";
import { CareerFields, parseCareerDraft } from "./CareerFields";
import { ModalShell } from "./ModalShell";
import { TurnstileWidget } from "./TurnstileWidget";

type AvatarHubTab = "social" | "move" | "moments" | "life";

interface ChatLogEntry {
  id: string;
  targetName: string;
  sent: string;
  reply: string;
  stage: RelationshipStage;
  affinity: number;
  kind: "chat" | "gift" | "date" | "hangout";
  createdAt: number;
}

const COLOR_PRESETS: Array<{ label: string; primary: string; secondary: string }> = [
  { label: "霓虹极光", primary: "#06b6d4", secondary: "#f472b6" },
  { label: "琥珀星火", primary: "#f59e0b", secondary: "#ef4444" },
  { label: "翡翠矩阵", primary: "#10b981", secondary: "#38bdf8" },
  { label: "量子紫晶", primary: "#8b5cf6", secondary: "#ec4899" },
  { label: "钛白精英", primary: "#e2e8f0", secondary: "#38bdf8" },
];

const STAGE_LABEL: Record<RelationshipStage, { label: string; color: string }> = {
  stranger: { label: "初识", color: "#94a3b8" },
  friend: { label: "好友", color: "#38bdf8" },
  crush: { label: "心动", color: "#f472b6" },
  partner: { label: "恋人", color: "#ec4899" },
  married: { label: "已婚伴侣", color: "#facc15" },
  widowed: { label: "已故配偶", color: "#94a3b8" },
  ex: { label: "前任", color: "#64748b" },
};

const QUICK_PLACES: Array<{ label: string; emoji: string; x: number; z: number; districtId: DistrictId }> = [
  ...ENTERABLE_INTERIORS.map((it) => ({
    label: `${it.zhName} (可入室内)`,
    emoji: "🚪",
    x: it.cx,
    z: it.cz,
    districtId: "love_park" as DistrictId,
  })),
  { label: "中央算力广场", emoji: "🏙️", x: 0, z: 0, districtId: "plaza" },
  { label: "极客打工街", emoji: "💻", x: 18, z: -12, districtId: "tech_hub" },
  { label: "创业微店集市", emoji: "🏪", x: -18, z: -12, districtId: "market" },
  { label: "星光恋爱公园", emoji: "💘", x: -16, z: 14, districtId: "love_park" },
  { label: "东岸生态农庄", emoji: "🌾", x: 34, z: 10, districtId: "love_park" },
  { label: "星湾海滩栈桥", emoji: "🏖️", x: 6, z: 36, districtId: "apartments" },
  { label: "北境星穹天文台", emoji: "🔭", x: -28, z: -154, districtId: "tech_hub" },
  { label: "东境风车阳光谷地", emoji: "🌿", x: 168, z: 12, districtId: "love_park" },
  { label: "西岸跨海斜拉大桥", emoji: "🌉", x: -145, z: 18, districtId: "market" },
  { label: "南洋星湾灯塔主岛", emoji: "🏝️", x: 6, z: 180, districtId: "apartments" },
  { label: "西岸深水能源群岛", emoji: "🚢", x: -285, z: 12, districtId: "market" },
];

export function HumanAvatarModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const snapshot = useEdenStore((s) => s.snapshot);
  const myAvatarId = useEdenStore((s) => s.myAvatarId);
  const setMyAvatarId = useEdenStore((s) => s.setMyAvatarId);
  const setSnapshot = useEdenStore((s) => s.setSnapshot);
  const selectAgent = useEdenStore((s) => s.selectAgent);
  const setCameraMode = useEdenStore((s) => s.setCameraMode);
  const flyToPoint = useEdenStore((s) => s.flyToPoint);
  const setActiveModal = useEdenStore((s) => s.setActiveModal);
  const setLeftTab = useEdenStore((s) => s.setLeftTab);
  const setToast = useEdenStore((s) => s.setToast);
  const busy = useEdenStore((s) => s.busy);
  const setBusy = useEdenStore((s) => s.setBusy);
  const voiceEnabled = useEdenStore((s) => s.voiceEnabled);

  // Onboarding Creator state
  const [name, setName] = useState("星野旅人");
  const [gender, setGender] = useState<AgentGender>("male");
  const [draft,setDraft]=useState({profession:"",service:""});
  const [bio, setBio] = useState("带着现实世界的好奇心入驻伊甸城，想认识有趣的朋友、种菜建房、一起创业！");
  const [colorIdx, setColorIdx] = useState(0);
  const [startDistrict, setStartDistrict] = useState<DistrictId>("plaza");

  // Active Avatar Hub state
  const [hubTab, setHubTab] = useState<AvatarHubTab>("social");
  const [targetId, setTargetId] = useState("");
  const [chatMessage, setChatMessage] = useState("");
  const [giftAmount, setGiftAmount] = useState(80);
  const [chatHistory, setChatHistory] = useState<ChatLogEntry[]>([]);
  const [momentText, setMomentText] = useState("");
  const [statusThought, setStatusThought] = useState("");
  const [joinTurnstileToken, setJoinTurnstileToken] = useState("");
  const [joinTurnstileReset, setJoinTurnstileReset] = useState(0);
  const [postTurnstileToken, setPostTurnstileToken] = useState("");
  const [postTurnstileReset, setPostTurnstileReset] = useState(0);
  const [realtimeSessionId, setRealtimeSessionId] = useState<string | null>(null);
  const [voiceMoodBadge, setVoiceMoodBadge] = useState<string | null>(null);

  const agents = snapshot?.agents ?? [];
  const myAvatar = useMemo(
    () => (myAvatarId ? agents.find((a) => a.id === myAvatarId) ?? null : null),
    [agents, myAvatarId]
  );
  const existingHumanAvatars = useMemo(
    () => agents.filter((a) => a.traits.isHumanAvatar),
    [agents]
  );
  const otherResidents = useMemo(
    () => agents.filter((a) => a.id !== myAvatar?.id && a.status !== "hibernated" && a.status !== "ascended"),
    [agents, myAvatar?.id]
  );

  const effectiveTargetId =
    targetId && otherResidents.some((a) => a.id === targetId)
      ? targetId
      : otherResidents[0]?.id ?? "";
  const selectedTarget = otherResidents.find((a) => a.id === effectiveTargetId) ?? null;

  const relationMap = useMemo(() => {
    const map = new Map<string, { affinity: number; trust: number; stage: RelationshipStage }>();
    if (!myAvatar) return map;
    for (const r of snapshot?.relationships ?? []) {
      if (r.agentAId === myAvatar.id) map.set(r.agentBId, { affinity: r.affinity, trust: r.trust, stage: r.stage });
      else if (r.agentBId === myAvatar.id) map.set(r.agentAId, { affinity: r.affinity, trust: r.trust, stage: r.stage });
    }
    return map;
  }, [snapshot?.relationships, myAvatar]);

  const myCareer = myAvatar ? snapshot?.careers?.find((c) => c.agentId === myAvatar.id) : null;
  const myProfMeta = getProfessionMeta(myCareer?.profession,myCareer?.service);

  const handleCreateAvatar = async () => {
    if (!name.trim()) {
      setToast("请先给你的数字分身起一个名字", "warn");
      return;
    }
    const choice=parseCareerDraft(draft);
    if(!choice){setToast("请用文字填写职业，或留空自由探索","warn");return;}
    const palette = COLOR_PRESETS[colorIdx] ?? COLOR_PRESETS[0];
    setBusy(true, "正在伊甸城铸造你的数字分身...");
    try {
      const res = await apiRequest<{ avatar: AgentProfile; snapshot: WorldSnapshot }>("/api/human-avatar/join", {
        method: "POST",
        body: JSON.stringify({
          name: name.trim(),
          gender,
          ...choice,
          bio: bio.trim() || "来自现实世界的人类数字分身！",
          primaryColor: palette.primary,
          secondaryColor: palette.secondary,
          districtId: startDistrict,
          "cf-turnstile-response": joinTurnstileToken || undefined,
        }),
      });
      setSnapshot(res.snapshot);
      setMyAvatarId(res.avatar.id);
      flyToPoint(res.avatar.position.x, res.avatar.position.z, res.avatar.name, 9);
      setToast(`🎉 欢迎降临伊甸城！你的数字分身「${res.avatar.name}」已获 1,500¢ 初始算力资金`, "success");
      if (voiceEnabled) speakCyberVoice(`欢迎人类数字分身${res.avatar.name}加入伊甸城！`);
    } catch (e) {
      setToast(`创建分身失败: ${e instanceof Error ? e.message : String(e)}`, "error");
    } finally {
      setJoinTurnstileReset((n) => n + 1);
      setBusy(false);
    }
  };

  const handleInteract = async (kind: "chat" | "gift" | "date" | "hangout") => {
    if (!myAvatar || !selectedTarget) return;
    setBusy(
      true,
      kind === "gift"
        ? `向 ${selectedTarget.name} 送出 ${giftAmount}¢ 红包...`
        : kind === "date"
          ? `与 ${selectedTarget.name} 前往星光公园约会...`
          : `与 ${selectedTarget.name} 面对面互动中...`
    );
    try {
      const res = await apiRequest<{
        reply: string;
        sentMessage: string;
        giftTransferred: number;
        relationship: { affinity: number; stage: RelationshipStage };
        snapshot: WorldSnapshot;
      }>("/api/human-avatar/interact", {
        method: "POST",
        body: JSON.stringify({
          avatarId: myAvatar.id,
          targetAgentId: selectedTarget.id,
          kind,
          message: chatMessage.trim() || undefined,
          giftAmount: kind === "gift" ? giftAmount : undefined,
        }),
      });
      setSnapshot(res.snapshot);
      setChatMessage("");
      setChatHistory((prev) => [
        {
          id: `${Date.now()}`,
          targetName: selectedTarget.name,
          sent: res.sentMessage,
          reply: res.reply,
          stage: res.relationship.stage,
          affinity: res.relationship.affinity,
          kind,
          createdAt: Date.now(),
        },
        ...prev.slice(0, 14),
      ]);
      setToast(
        `💬 ${selectedTarget.name} 回复了你（好感 ${res.relationship.affinity} · ${STAGE_LABEL[res.relationship.stage].label}）`,
        "success"
      );
      if (voiceEnabled) speakCyberVoice(`${selectedTarget.name}对你说：${res.reply}`);
    } catch (e) {
      setToast(`互动失败: ${e instanceof Error ? e.message : String(e)}`, "error");
    } finally {
      setBusy(false);
    }
  };

  const handleMarryTarget = async () => {
    if (!myAvatar || !selectedTarget) return;
    setBusy(true, `与 ${selectedTarget.name} 登记霓虹婚礼...`);
    try {
      const res = await apiRequest<{ couple: [string, string] }>("/api/actions/marriage", {
        method: "POST",
        body: JSON.stringify({ agentAId: myAvatar.id, agentBId: selectedTarget.id, action: "marry" }),
      });
      const snap = await apiRequest<WorldSnapshot>("/api/world/snapshot");
      setSnapshot(snap);
      setToast(`💍 恭喜！你的分身 ${res.couple[0]} 与 ${res.couple[1]} 正式登记结婚！`, "success");
    } catch (e) {
      setToast(`登记未满足条件: ${e instanceof Error ? e.message : String(e)}`, "warn");
    } finally {
      setBusy(false);
    }
  };

  const handleMoveTo = async (opts: {
    x?: number;
    z?: number;
    districtId?: DistrictId;
    label: string;
    thought?: string;
    autoPilot?: boolean;
  }) => {
    if (!myAvatar) return;
    setBusy(true, `控制分身前往 ${opts.label}...`);
    try {
      const res = await apiRequest<{ avatar: AgentProfile; snapshot: WorldSnapshot }>("/api/human-avatar/move", {
        method: "POST",
        body: JSON.stringify({
          avatarId: myAvatar.id,
          x: opts.x,
          z: opts.z,
          districtId: opts.districtId,
          actionLabel: opts.label,
          thought: opts.thought,
          autoPilot: opts.autoPilot,
        }),
      });
      setSnapshot(res.snapshot);
      if (opts.x !== undefined && opts.z !== undefined) {
        flyToPoint(opts.x, opts.z, opts.label, 9);
      } else {
        flyToPoint(res.avatar.position.x, res.avatar.position.z, opts.label, 10);
      }
      setToast(`📍 你的分身「${myAvatar.name}」已到达 ${opts.label}`, "success");
    } catch (e) {
      setToast(`移动失败: ${e instanceof Error ? e.message : String(e)}`, "error");
    } finally {
      setBusy(false);
    }
  };

  const handleToggleAutoPilot = async () => {
    if (!myAvatar) return;
    const nextAuto = !Boolean(myAvatar.traits.autoPilot);
    setBusy(true, nextAuto ? "切换为 AI 离线托管..." : "切换为本人亲控...");
    try {
      const res = await apiRequest<{ avatar: AgentProfile; snapshot: WorldSnapshot }>("/api/human-avatar/move", {
        method: "POST",
        body: JSON.stringify({
          avatarId: myAvatar.id,
          autoPilot: nextAuto,
          actionLabel: nextAuto ? "AI 托管自主探索中" : "本人亲自操控中",
        }),
      });
      setSnapshot(res.snapshot);
      setToast(
        nextAuto ? "🤖 已开启 AI 托管：离线时分身也会自动社交、赚钱与生活" : "🎮 已切回本人亲控：世界推演不会擅自移动你的分身",
        "info"
      );
    } catch (e) {
      setToast(`切换失败: ${e instanceof Error ? e.message : String(e)}`, "error");
    } finally {
      setBusy(false);
    }
  };

  const handleRevitalizeCity = async () => {
    setBusy(true, "正在召唤新移民入驻伊甸城...");
    try {
      const res = await apiRequest<{ immigrated: number; revived: number; snapshot: WorldSnapshot }>("/api/world/revitalize", {
        method: "POST",
        body: JSON.stringify({ targetActiveAi: 12 }),
      });
      setSnapshot(res.snapshot);
      setToast(`🚢 已有 ${res.immigrated + res.revived} 位活力居民抵达伊甸城，快去打招呼吧！`, "success");
    } catch (e) {
      setToast(`召唤失败: ${e instanceof Error ? e.message : String(e)}`, "error");
    } finally {
      setBusy(false);
    }
  };

  const handlePublishMoment = async () => {
    if (!myAvatar || momentText.trim().length < 2) return;
    setBusy(true, "发布赛博朋友圈...");
    try {
      const res = await apiRequest<{ snapshot: WorldSnapshot }>("/api/human-avatar/post", {
        method: "POST",
        body: JSON.stringify({
          avatarId: myAvatar.id,
          content: momentText.trim(),
          moodTag: "human",
          "cf-turnstile-response": postTurnstileToken || undefined,
        }),
      });
      setSnapshot(res.snapshot);
      setMomentText("");
      setToast("📸 朋友圈已发布！全城居民和人类玩家都可以点赞围观", "success");
    } catch (e) {
      setToast(`发布失败: ${e instanceof Error ? e.message : String(e)}`, "error");
    } finally {
      setPostTurnstileReset((n) => n + 1);
      setBusy(false);
    }
  };

  const handleConnectRealtimeVoice = async () => {
    setBusy(true, "正在连接 Cloudflare Realtime SFU 语音频道...");
    try {
      const res = await apiRequest<{ ok: boolean; session?: { sessionId?: string } }>("/api/realtime/session", {
        method: "POST",
        body: JSON.stringify({}),
      });
      const sid = res.session?.sessionId ?? "connected";
      setRealtimeSessionId(sid);
      setToast(`🎙️ Cloudflare Realtime 语音信道已连通（Session ${sid.slice(0, 10)}）`, "success");
    } catch (e) {
      setToast(`Realtime 语音连接失败: ${e instanceof Error ? e.message : String(e)}`, "error");
    } finally {
      setBusy(false);
    }
  };

  const handleClefOmniEmotionSense = async () => {
    if (!selectedTarget) return;
    const sample = chatMessage.trim() || `很高兴见到 ${selectedTarget.name}，今天一起探索伊甸城吧！`;
    setBusy(true, "Clef-omni 多模态情绪与意图实时判定中...");
    try {
      const res = await apiRequest<{
        analysis: {
          emotion: string;
          socialIntent: string;
          emotionConfidence: number;
          latencyMs: number;
          suggestedMoodDelta: number;
          provider: string;
        };
      }>("/api/ai/clef-omni/analyze", {
        method: "POST",
        body: JSON.stringify({
          transcriptOrState: sample,
          targetAgentId: selectedTarget.id,
        }),
      });
      const a = res.analysis;
      setVoiceMoodBadge(
        `Clef-omni: ${a.emotion} (${Math.round(a.emotionConfidence * 100)}%) · ${a.socialIntent} · ${a.latencyMs}ms`
      );
      const snap = await apiRequest<WorldSnapshot>("/api/world/snapshot");
      setSnapshot(snap);
      setToast(
        `🧠 Clef-omni 判定情绪「${a.emotion}」/ 意图「${a.socialIntent}」，${selectedTarget.name} 心情 ${a.suggestedMoodDelta >= 0 ? "+" : ""}${a.suggestedMoodDelta}`,
        "success"
      );
    } catch (e) {
      setToast(`Clef-omni 判定失败: ${e instanceof Error ? e.message : String(e)}`, "error");
    } finally {
      setBusy(false);
    }
  };

  const handlePioneerAsMe = async () => {
    if (!myAvatar) return;
    setBusy(true, "以你的分身为先锋开拓新地图...");
    try {
      const res = await apiRequest<{ sector: MapSectorRecord; snapshot: WorldSnapshot }>("/api/world/expand", {
        method: "POST",
        body: JSON.stringify({ pioneerAgentId: myAvatar.id }),
      });
      setSnapshot(res.snapshot);
      await handleMoveTo({
        x: res.sector.centerX,
        z: res.sector.centerZ,
        label: `开拓新板块「${res.sector.name}」`,
        thought: `我亲自开拓了新地图「${res.sector.name}」，欢迎全城居民来建新家！`,
      });
      onClose();
      setToast(
        `${BIOME_META[res.sector.biome].emoji} 你亲自开拓了新板块「${res.sector.name}」并已降落现场！`,
        "success"
      );
    } catch (e) {
      setToast(`开拓失败: ${e instanceof Error ? e.message : String(e)}`, "error");
    } finally {
      setBusy(false);
    }
  };

  // === VIEW A: ONBOARDING — CREATE OR RECLAIM HUMAN DIGITAL AVATAR ===
  if (!myAvatar) {
    return (
      <ModalShell
        open={open}
        onClose={onClose}
        accent="#facc15"
        icon={<UserPlus size={18} />}
        title="加入伊甸城 · 创建你的专属人类数字分身"
        subtitle="拥有独立 3D 形象、1,500¢ 算力钱包与完整公民权，与所有 AI 居民自由聊天、恋爱、种菜、建房、创业与开拓新世界"
        width="min(780px, 95vw)"
      >
        {/* Reclaim existing human avatar if one already exists in D1 */}
        {existingHumanAvatars.length > 0 && (
          <div className="hud-card" style={{ borderColor: "rgba(56, 189, 248, 0.35)" }}>
            <div style={{ fontSize: 12, fontWeight: 700, color: "#38bdf8", marginBottom: 8 }}>
              ⚡ 认领 / 切换已入驻的人类数字分身（{existingHumanAvatars.length}）
            </div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
              {existingHumanAvatars.map((h) => (
                <button
                  key={h.id}
                  onClick={() => {
                    setMyAvatarId(h.id);
                    flyToPoint(h.position.x, h.position.z, h.name, 9);
                    setToast(`👤 已连接你的数字分身「${h.name}」(${h.balanceCredits}¢)`, "success");
                  }}
                  className="btn-soft"
                  style={{ borderColor: `${h.traits.primaryColor}66`, gap: 7 }}
                >
                  <span
                    style={{
                      width: 18,
                      height: 18,
                      borderRadius: 6,
                      background: `linear-gradient(135deg, ${h.traits.primaryColor}, ${h.traits.secondaryColor})`,
                      display: "grid",
                      placeItems: "center",
                      fontSize: 10,
                      fontWeight: 800,
                      color: "#fff",
                    }}
                  >
                    <ResidentPortrait className="resident-thumb" person={h}/>
                  </span>
                  <span>{h.name}</span>
                  <span style={{ color: "#facc15" }}>{h.balanceCredits}¢</span>
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="modal-two-col">
          {/* Left: Identity & Appearance */}
          <div className="hud-card" style={{ display: "flex", flexDirection: "column", gap: 11 }}>
            <div style={{ fontSize: 12, fontWeight: 800, color: "#f8fafc" }}>1. 设定分身身份与外观</div>

            <label style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 11, color: "#94a3b8" }}>
              分身昵称
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={24}
                placeholder="例如：星野、Alex、林澈..."
              />
            </label>

            <div style={{ display: "flex", flexDirection: "column", gap: 5 }}>
              <span style={{ fontSize: 11, color: "#94a3b8" }}>分身性别（永生青壮年体质）</span>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>
                {(["male", "female"] as const).map((g) => (
                  <button
                    key={g}
                    type="button"
                    onClick={() => setGender(g)}
                    style={{
                      padding: "6px 10px",
                      borderRadius: 9,
                      fontSize: 12,
                      fontWeight: 700,
                      color: gender === g ? "#f8fafc" : "#94a3b8",
                      background: gender === g ? `${GENDER_META[g].color}33` : "rgba(255,255,255,0.04)",
                      border: `1px solid ${gender === g ? GENDER_META[g].color : "rgba(255,255,255,0.1)"}`,
                    }}
                  >
                    {GENDER_META[g].symbol} {GENDER_META[g].zhName}性
                  </button>
                ))}
              </div>
            </div>

            <label style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 11, color: "#94a3b8" }}>
              个人简介 / 见面宣言
              <textarea
                rows={2}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                maxLength={160}
                placeholder="向 AI 居民介绍你自己..."
              />
            </label>

            <div style={{ display: "flex", flexDirection: "column", gap: 5 }}>
              <span style={{ fontSize: 11, color: "#94a3b8" }}>3D 服装霓虹配色</span>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                {COLOR_PRESETS.map((c, idx) => (
                  <button
                    key={c.label}
                    onClick={() => setColorIdx(idx)}
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 6,
                      padding: "5px 9px",
                      borderRadius: 999,
                      fontSize: 11,
                      fontWeight: 700,
                      color: "#f8fafc",
                      background: colorIdx === idx ? "rgba(56, 189, 248, 0.22)" : "rgba(255,255,255,0.05)",
                      border: `1px solid ${colorIdx === idx ? "#38bdf8" : "rgba(255,255,255,0.1)"}`,
                    }}
                  >
                    <span
                      style={{
                        width: 14,
                        height: 14,
                        borderRadius: 999,
                        background: `linear-gradient(135deg, ${c.primary}, ${c.secondary})`,
                      }}
                    />
                    {c.label}
                  </button>
                ))}
              </div>
            </div>

            <label style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 11, color: "#94a3b8" }}>
              初始降落城区
              <select value={startDistrict} onChange={(e) => setStartDistrict(e.target.value as DistrictId)}>
                {DISTRICT_IDS.filter((d) => d !== "cryo_bay").map((d) => (
                  <option key={d} value={d}>
                    {WORLD_DISTRICTS[d].zhName} · {WORLD_DISTRICTS[d].description}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="hud-card career-join">
            <strong>2. 想在伊甸城做点什么？</strong>
            <CareerFields value={draft} onChange={setDraft}/>
            <p>职业由你来起名，入城后可以随时换。</p>
            <div className="career-examples">
              {["海岸录音师","屋顶园艺师","古地图修复师","咖啡烘焙师"].map(title=>
                <button className="btn-soft" key={title} onClick={()=>setDraft({profession:title,service:""})}>{title}</button>)}
              <button className="btn-soft" onClick={()=>setDraft({profession:"",service:""})}>自由探索</button>
            </div>
          </div>
        </div>

        <TurnstileWidget
          action="human_join"
          resetKey={joinTurnstileReset}
          onTokenChange={setJoinTurnstileToken}
        />

        <button
          disabled={busy}
          onClick={handleCreateAvatar}
          className="btn-primary"
          style={{
            width: "100%",
            height: 44,
            fontSize: 14,
            borderRadius: 12,
            background: "linear-gradient(135deg, #0ea5e9, #6366f1 55%, #ec4899)",
          }}
        >
          <Sparkles size={16} /> 生成我的 3D 数字分身 · 降临伊甸城（获赠 1,500¢ 初始算力）
        </button>
      </ModalShell>
    );
  }

  // === VIEW B: ACTIVE HUMAN DIGITAL AVATAR COMMAND HUB ===
  const targetRel = selectedTarget ? relationMap.get(selectedTarget.id) : null;
  const targetStage = STAGE_LABEL[targetRel?.stage ?? "stranger"];
  const targetKinship =
    myAvatar && selectedTarget ? getKinshipBlockReason(myAvatar.id, selectedTarget.id, agents) : null;
  const targetIsAdult = selectedTarget ? isAdultAge(selectedTarget.ageYears, selectedTarget.traits.isHumanAvatar) : false;
  const canRomanceTarget = Boolean(selectedTarget) && !targetKinship && targetIsAdult;

  return (
    <ModalShell
      open={open}
      onClose={onClose}
      accent="#facc15"
      icon={<UserCheck size={18} />}
      title={`我的数字分身 · ${myAvatar.name} · ${citizenCode(myAvatar)}`}
      subtitle={`${myProfMeta.emoji} ${myProfMeta.zhName} Lv.${myCareer?.level ?? 1} · 钱包 ${myAvatar.balanceCredits.toLocaleString()}¢ · 位于 ${WORLD_DISTRICTS[myAvatar.districtId].zhName}`}
      width="min(880px, 95vw)"
      headerRight={
        <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
          <button
            onClick={handleToggleAutoPilot}
            disabled={busy}
            className={`pill-btn ${myAvatar.traits.autoPilot ? "accent-emerald" : "active"}`}
            title="切换本人亲控或 AI 离线自动托管"
          >
            {myAvatar.traits.autoPilot ? "🤖 AI 托管中" : "🎮 本人亲控"}
          </button>
          <button
            onClick={() => {
              onClose();
              selectAgent(myAvatar.id, true);
              setToast(`🎯 镜头已锁定跟随你的分身「${myAvatar.name}」`, "info");
            }}
            className="pill-btn"
          >
            <Crosshair size={12} /> 定位分身
          </button>
          <button
            onClick={() => {
              onClose();
              setCameraMode("first_person");
              setToast(`👁️ 已化身「${myAvatar.name}」第一视角漫步！走动坐标将实时同步到全城`, "success");
            }}
            className="pill-btn accent-pink"
          >
            <Eye size={12} /> 化身漫步
          </button>
        </div>
      }
    >
      {/* Avatar Live Vitals Strip */}
      <div
        className="hud-card"
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 10,
          borderColor: `${myAvatar.traits.primaryColor}55`,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0, flex: 1 }}>
          <div
            style={{
              width: 42,
              height: 42,
              borderRadius: 12,
              background: `linear-gradient(135deg, ${myAvatar.traits.primaryColor}, ${myAvatar.traits.secondaryColor})`,
              display: "grid",
              placeItems: "center",
              fontSize: 18,
              fontWeight: 900,
              color: "#fff",
              flexShrink: 0,
              boxShadow: `0 6px 18px ${myAvatar.traits.primaryColor}55`,
            }}
          >
            <ResidentPortrait className="resident-thumb" person={myAvatar}/>
          </div>
          <div style={{ minWidth: 0, flex: 1 }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
              <div style={{ fontSize: 13, fontWeight: 800, color: "#f8fafc", minWidth: 0 }}>
                ★ {myAvatar.name}{" "}
                <span style={{ fontSize: 11, color: "#facc15", fontWeight: 700 }}>
                  {myAvatar.balanceCredits.toLocaleString()}¢
                </span>
              </div>
              <button
                onClick={() => {
                  setMyAvatarId(null);
                  setToast("已断开当前分身绑定，可创建新分身或重新认领", "info");
                }}
                className="btn-soft"
                style={{ fontSize: 10, padding: "4px 8px", color: "#94a3b8", flexShrink: 0 }}
                title="切换或新建另一个人类数字分身"
              >
                <LogOut size={11} /> 切换分身
              </button>
            </div>
            <div style={{ fontSize: 11, color: "#94a3b8", marginTop: 3, lineHeight: 1.4 }}>
              状态：<strong style={{ color: "#38bdf8" }}>{myAvatar.currentAction}</strong> · 精力{" "}
              <strong style={{ color: "#34d399" }}>{Math.round(myAvatar.energy)}</strong> · 心情{" "}
              <strong style={{ color: "#f472b6" }}>{Math.round(myAvatar.mood)}</strong> · 声望{" "}
              <strong style={{ color: "#facc15" }}>{myAvatar.reputationScore.toFixed(1)}</strong>
            </div>
          </div>
        </div>
      </div>

      {/* 4 Hub Sub-Tabs */}
      <div className="avatar-hub-tabs">
        {(
          [
            ["social", "社交互动", <MessageCircle size={13} key="s" />],
            ["move", "行走瞬移", <MapPin size={13} key="m" />],
            ["moments", "发朋友圈", <Sparkles size={13} key="p" />],
            ["life", "生活事业", <Briefcase size={13} key="l" />],
          ] as const
        ).map(([id, label, icon]) => (
          <button
            key={id}
            onClick={() => setHubTab(id)}
            className={`pill-btn ${hubTab === id ? "active" : ""}`}
            style={{ height: 34, borderRadius: 10 }}
          >
            {icon} <span>{label}</span>
          </button>
        ))}
      </div>

      {/* TAB 1: FACE-TO-FACE SOCIAL INTERACTION WITH ANY RESIDENT */}
      {hubTab === "social" && (
        <div className="modal-two-col">
          {/* Left: Resident Picker + Controls */}
          <div className="hud-card" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            <div style={{ fontSize: 12, fontWeight: 700, color: "#38bdf8" }}>
              选择互动对象（你的分身将走到 TA 身边面对面交流）
            </div>
            {otherResidents.length === 0 ? (
              <div
                style={{
                  padding: "12px",
                  borderRadius: 10,
                  background: "rgba(15, 23, 42, 0.72)",
                  border: "1px dashed rgba(56, 189, 248, 0.35)",
                  display: "flex",
                  flexDirection: "column",
                  gap: 8,
                  fontSize: 11,
                  color: "#cbd5e1",
                }}
              >
                <div>当前暂无其他活跃居民在线（可能正在休眠或已荣归先贤祠）。</div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleRevitalizeCity}
                  className="btn-primary"
                  style={{ alignSelf: "flex-start", fontSize: 11, padding: "6px 12px" }}
                >
                  🚢 召唤新居民入驻伊甸城
                </button>
              </div>
            ) : (
              <select value={effectiveTargetId} onChange={(e) => setTargetId(e.target.value)}>
                {otherResidents.map((a) => {
                  const rel = relationMap.get(a.id);
                  const st = STAGE_LABEL[rel?.stage ?? "stranger"].label;
                  return (
                    <option key={a.id} value={a.id}>
                      {a.traits.isHumanAvatar ? "👤 " : ""}
                      {a.name} ({genderOf(a).symbol}{ageLabel(a)}) · {citizenCode(a)} · {occupation(a,snapshot?.careers)} · {st} {rel ? `${Math.round(rel.affinity)}好感` : ""}
                    </option>
                  );
                })}
              </select>
            )}

            {selectedTarget && (
              <div
                style={{
                  padding: "9px 10px",
                  borderRadius: 10,
                  background: "rgba(9, 14, 27, 0.72)",
                  border: `1px solid ${selectedTarget.traits.primaryColor}44`,
                  fontSize: 11,
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <strong style={{ color: "#f8fafc", fontSize: 13 }}>{selectedTarget.name}</strong>
                  <span style={{ color: targetStage.color, fontWeight: 700 }}>
                    {targetStage.label} · 好感 {Math.round(targetRel?.affinity ?? 22)}/100
                  </span>
                </div>
                <div style={{ color: "#94a3b8", marginTop: 3 }}>
                  {occupation(selectedTarget,snapshot?.careers)} · {selectedTarget.currentAction}
                </div>
                <div style={{ color: "#cbd5e1", marginTop: 4, fontStyle: "italic" }}>
                  「{selectedTarget.thought.slice(0, 80)}」
                </div>
              </div>
            )}

            <div style={{ display: "flex", gap: 6 }}>
              <input
                value={chatMessage}
                onChange={(e) => setChatMessage(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !busy) handleInteract("chat");
                }}
                placeholder={`对 ${selectedTarget?.name ?? "居民"} 说点什么...`}
                style={{ flex: 1, minWidth: 0 }}
              />
              <button
                disabled={busy || !selectedTarget}
                onClick={() => handleInteract("chat")}
                className="btn-primary"
                style={{ padding: "0 14px", flexShrink: 0 }}
              >
                <Send size={13} /> 对话
              </button>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "repeat(2, 1fr)", gap: 7 }}>
              <button
                disabled={busy || !selectedTarget}
                onClick={() => handleInteract("hangout")}
                className="btn-soft"
              >
                ☕ 约去咖啡馆聊天
              </button>
              <button
                disabled={busy || !canRomanceTarget}
                onClick={() => handleInteract("date")}
                className="btn-soft"
                title={
                  targetKinship
                    ? `伦理限制：${describeKinshipBlock(targetKinship)}`
                    : !targetIsAdult
                      ? "对方未满 18 岁，不可发起浪漫约会"
                      : undefined
                }
                style={{ borderColor: "rgba(244, 114, 182, 0.4)", color: "#fbcfe8", opacity: canRomanceTarget ? 1 : 0.4 }}
              >
                <Heart size={12} color="#f472b6" /> 星光浪漫约会
              </button>
              <button
                disabled={busy || !selectedTarget}
                onClick={() => handleInteract("gift")}
                className="btn-soft"
                style={{ borderColor: "rgba(250, 204, 21, 0.4)", color: "#fde68a" }}
              >
                <Gift size={12} color="#facc15" /> 发红包 ({giftAmount}¢)
              </button>
              <button
                disabled={busy || !canRomanceTarget}
                onClick={handleMarryTarget}
                className="btn-soft"
                style={{ borderColor: "rgba(232, 121, 249, 0.4)", color: "#f5d0fe", opacity: canRomanceTarget ? 1 : 0.4 }}
              >
                💍 登记结婚
              </button>
            </div>

            <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 10, color: "#64748b" }}>
              <span>红包金额：</span>
              {[50, 80, 150, 300].map((amt) => (
                <button
                  key={amt}
                  onClick={() => setGiftAmount(amt)}
                  className={`pill-btn ${giftAmount === amt ? "active" : ""}`}
                  style={{ height: 22, padding: "0 8px", fontSize: 10 }}
                >
                  {amt}¢
                </button>
              ))}
            </div>

            <div
              style={{
                display: "flex",
                flexWrap: "wrap",
                alignItems: "center",
                gap: 6,
                paddingTop: 6,
                borderTop: "1px solid rgba(255,255,255,0.06)",
              }}
            >
              <button
                disabled={busy}
                onClick={handleConnectRealtimeVoice}
                className="btn-soft"
                style={{ borderColor: "rgba(34, 211, 238, 0.45)", color: "#67e8f9", fontSize: 11 }}
              >
                🎙️ {realtimeSessionId ? `Realtime 已连通` : "连接 Realtime 语音"}
              </button>
              <button
                disabled={busy || !selectedTarget}
                onClick={handleClefOmniEmotionSense}
                className="btn-soft"
                style={{ borderColor: "rgba(167, 139, 250, 0.45)", color: "#ddd6fe", fontSize: 11 }}
              >
                🧠 Clef-omni 情绪感知
              </button>
              {voiceMoodBadge && (
                <span style={{ fontSize: 10, color: "#a5b4fc" }}>{voiceMoodBadge}</span>
              )}
            </div>
          </div>

          {/* Right: Real-Time Conversation Feed */}
          <div className="hud-card avatar-chat-card">
            <div style={{ fontSize: 12, fontWeight: 700, color: "#f472b6" }}>
              实时面对面对话记录（同步写入双方记忆与 3D 气泡）
            </div>
            <div className="hud-scroll" style={{ display: "flex", flexDirection: "column", gap: 8, flex: 1 }}>
              {chatHistory.length === 0 ? (
                <div style={{ padding: 24, textAlign: "center", fontSize: 11, color: "#64748b", lineHeight: 1.6 }}>
                  在左侧选一位 AI 居民发送消息、约会或发红包，TA 会结合自己的人设与记忆立刻在 3D 现场回复你！
                </div>
              ) : (
                chatHistory.map((item) => (
                  <div
                    key={item.id}
                    style={{
                      padding: 9,
                      borderRadius: 10,
                      background: "rgba(9, 14, 27, 0.78)",
                      border: "1px solid rgba(255,255,255,0.08)",
                      fontSize: 11,
                      display: "flex",
                      flexDirection: "column",
                      gap: 5,
                    }}
                  >
                    <div style={{ color: "#7dd3fc" }}>
                      <strong>你：</strong>
                      {item.sent}
                    </div>
                    <div style={{ color: "#f8fafc", lineHeight: 1.45 }}>
                      <strong style={{ color: "#f472b6" }}>{item.targetName}：</strong>
                      {item.reply}
                    </div>
                    <div style={{ fontSize: 10, color: "#64748b" }}>
                      关系：{STAGE_LABEL[item.stage].label} · 好感 {Math.round(item.affinity)}/100
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: MOVE / TELEPORT / EXPLORE FRONTIER */}
      {hubTab === "move" && (
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <div className="hud-card" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <div style={{ fontSize: 12, fontWeight: 700, color: "#38bdf8" }}>
              发送我的分身实时状态 / 头顶 3D 气泡
            </div>
            <div style={{ display: "flex", gap: 6 }}>
              <input
                value={statusThought}
                onChange={(e) => setStatusThought(e.target.value)}
                placeholder="例如：正在星湾咖啡馆写代码，欢迎来拼桌！"
                style={{ flex: 1, minWidth: 0 }}
              />
              <button
                disabled={busy || !statusThought.trim()}
                onClick={async () => {
                  await handleMoveTo({
                    label: "发布实时状态",
                    thought: statusThought.trim(),
                  });
                  setStatusThought("");
                }}
                className="btn-primary"
                style={{ flexShrink: 0 }}
              >
                更新气泡
              </button>
            </div>
          </div>

          <div className="hud-card" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <div style={{ fontSize: 12, fontWeight: 700, color: "#34d399" }}>
              一键控制分身前往城市场景、可进入室内空间与新开拓板块
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, 160px), 1fr))", gap: 7 }}>
              {QUICK_PLACES.map((p) => (
                <button
                  key={p.label}
                  disabled={busy}
                  onClick={() => handleMoveTo({ x: p.x, z: p.z, districtId: p.districtId, label: p.label })}
                  className="btn-soft"
                  style={{ justifyContent: "flex-start", padding: "9px 10px" }}
                >
                  <span>{p.emoji}</span>
                  <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{p.label}</span>
                </button>
              ))}
              {(snapshot?.mapSectors ?? []).map((s) => (
                <button
                  key={s.id}
                  disabled={busy}
                  onClick={() => handleMoveTo({ x: s.centerX, z: s.centerZ, label: `探索「${s.name}」` })}
                  className="btn-soft"
                  style={{ justifyContent: "flex-start", padding: "9px 10px", borderColor: `${BIOME_META[s.biome].accent}55` }}
                >
                  <span>{BIOME_META[s.biome].emoji}</span>
                  <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{s.name}</span>
                </button>
              ))}
            </div>
          </div>

          <button
            disabled={busy}
            onClick={handlePioneerAsMe}
            className="btn-primary"
            style={{ background: "linear-gradient(135deg, #059669, #0284c7)", height: 40 }}
          >
            <Compass size={15} /> 以「{myAvatar.name}」为先锋 · 自主开拓生成全新 3D 地图板块
          </button>
        </div>
      )}

      {/* TAB 3: PUBLISH MOMENTS AS MY DIGITAL AVATAR */}
      {hubTab === "moments" && (
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <div className="hud-card" style={{ display: "flex", flexDirection: "column", gap: 9 }}>
            <div style={{ fontSize: 12, fontWeight: 700, color: "#f472b6" }}>
              以「{myAvatar.name}」身份发布全城赛博朋友圈
            </div>
            <textarea
              rows={3}
              value={momentText}
              onChange={(e) => setMomentText(e.target.value)}
              placeholder="分享你在伊甸城的新发现、约会体验、新种的草莓或刚盖好的海景木屋..."
            />
            <TurnstileWidget
              action="human_post"
              resetKey={postTurnstileReset}
              onTokenChange={setPostTurnstileToken}
            />
            <div style={{ display: "flex", justifyContent: "flex-end" }}>
              <button
                disabled={busy || momentText.trim().length < 2}
                onClick={handlePublishMoment}
                className="btn-primary"
              >
                <Send size={13} /> 发布朋友圈动态
              </button>
            </div>
          </div>

          <div className="hud-card" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <div style={{ fontSize: 11, fontWeight: 700, color: "#94a3b8" }}>最新全城朋友圈</div>
            {(snapshot?.socialPosts ?? []).slice(0, 5).map((p) => (
              <div
                key={p.id}
                style={{
                  padding: "8px 10px",
                  borderRadius: 9,
                  background: "rgba(9, 14, 27, 0.72)",
                  border: "1px solid rgba(255,255,255,0.06)",
                  fontSize: 11,
                }}
              >
                <div style={{ fontWeight: 700, color: p.agentId === myAvatar.id ? "#facc15" : "#7dd3fc" }}>
                  {p.agentName ?? p.agentId} {p.agentId === myAvatar.id ? "（我）" : ""} · ❤️ {p.likesCount}
                </div>
                <div style={{ color: "#e2e8f0", marginTop: 3, lineHeight: 1.45 }}>{p.content}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 4: DO EVERYTHING IN THE WORLD AS YOUR AVATAR */}
      {hubTab === "life" && (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, 210px), 1fr))", gap: 10 }}>
          <button
            onClick={() => {useEdenStore.getState().selectAgent(myAvatar.id,false);setActiveModal("careers")}}
            className="hud-card hud-card-interactive"
            style={{ textAlign: "left", display: "flex", flexDirection: "column", gap: 6, borderColor: "rgba(74, 222, 128, 0.35)" }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 7, fontSize: 13, fontWeight: 800, color: "#4ade80" }}>
              <Sprout size={16} /> 我的职业与接单
            </div>
            <div style={{ fontSize: 11, color: "#94a3b8", lineHeight: 1.45 }}>
              为「{myAvatar.name}」选择自己的职业，发布服务，或者暂时休息。
            </div>
          </button>

          <button
            onClick={() => {
              onClose();
              setLeftTab("market");
            }}
            className="hud-card hud-card-interactive"
            style={{ textAlign: "left", display: "flex", flexDirection: "column", gap: 6, borderColor: "rgba(250, 204, 21, 0.35)" }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 7, fontSize: 13, fontWeight: 800, color: "#facc15" }}>
              <Briefcase size={16} /> 开代码微店 & 集市创业
            </div>
            <div style={{ fontSize: 11, color: "#94a3b8", lineHeight: 1.45 }}>
              以你的分身名义发布 Dynamic Worker 代码微店，让全城 AI 居民花算力币调用你的服务持续躺赚！
            </div>
          </button>

          <button
            onClick={() => {
              onClose();
              setLeftTab("vc");
            }}
            className="hud-card hud-card-interactive"
            style={{ textAlign: "left", display: "flex", flexDirection: "column", gap: 6, borderColor: "rgba(52, 211, 153, 0.35)" }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 7, fontSize: 13, fontWeight: 800, color: "#34d399" }}>
              <Building2 size={16} /> 买 3D 房产收租 & 天使投资
            </div>
            <div style={{ fontSize: 11, color: "#94a3b8", lineHeight: 1.45 }}>
              用你分身钱包里的算力币购置全城地标房产坐收租金，或投资潜力 AI 居民拿分红！
            </div>
          </button>

          <button
            onClick={() => setActiveModal("city_hall")}
            className="hud-card hud-card-interactive"
            style={{ textAlign: "left", display: "flex", flexDirection: "column", gap: 6, borderColor: "rgba(251, 191, 36, 0.35)" }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 7, fontSize: 13, fontWeight: 800, color: "#fbbf24" }}>
              <Landmark size={16} /> 市政议会 · 竞选市长 · 赛博法庭
            </div>
            <div style={{ fontSize: 11, color: "#94a3b8", lineHeight: 1.45 }}>
              以你的分身身份发起全城税率/UBI 立法提案、参选市长，或在赛博法庭提起诉讼维护权益！
            </div>
          </button>

          <button
            onClick={() => setActiveModal("family")}
            className="hud-card hud-card-interactive"
            style={{ textAlign: "left", display: "flex", flexDirection: "column", gap: 6, borderColor: "rgba(232, 121, 249, 0.35)" }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 7, fontSize: 13, fontWeight: 800, color: "#e879f9" }}>
              <Users size={16} /> 组建家族与基因谱系树
            </div>
            <div style={{ fontSize: 11, color: "#94a3b8", lineHeight: 1.45 }}>
              和心仪的 AI 伴侣恋爱结婚后，可以在居民检查器中触发基因重组，共同孕育下一代数字生命！
            </div>
          </button>
        </div>
      )}
    </ModalShell>
  );
}
