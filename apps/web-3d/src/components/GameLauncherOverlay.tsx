import { useEffect, useState } from "react";
import {
  CheckCircle2,
  Compass,
  Eye,
  Loader2,
  Play,
  Sparkles,
  Sprout,
  UserCheck,
  Volume2,
  VolumeX,
} from "lucide-react";
import {
  PROFESSION_META,
  formatWorldClock,
  getWorldSchedulePhase,
} from "@eden/shared";
import { speakCyberVoice, useEdenStore, type WorldEntryMode } from "../store";
import { AMBIENT_CITIZEN_COUNT } from "../scene/AmbientCitizenSystem";

const LOADING_TIPS = [
  "按 V 可随时切入第一视角物理漫步，Space 跳跃、Shift 奔跑，支持推动物体、进入室内并走上星湾木质栈桥观海。",
  "所有 AI 居民均拥有独立记忆、昼夜作息、精力与心情需求，并会自主打工、种菜、建房、恋爱与起诉。",
  "按 ⌘K / Ctrl+K 可呼出全局空间瞬移台，一秒飞往任意居民、3D 建筑或市政地标。",
  "台风天气会实时改变风场、海浪浮力、沥青路面反光与全城车辆行驶速度。",
];

const BOOT_STAGES = [
  { threshold: 22, label: "初始化 3D PBR 渲染管线与动态海洋浮力场" },
  { threshold: 48, label: "加载城市实体碰撞体、重力与车辆动力学引擎" },
  { threshold: 76, label: "同步 Cloudflare D1 文明账本与实时状态流" },
  { threshold: 96, label: "唤醒 AI 居民自主意识、职业与昼夜作息循环" },
];

export function GameLauncherOverlay() {
  const gamePhase = useEdenStore((s) => s.gamePhase);
  const pendingEntryMode = useEdenStore((s) => s.pendingEntryMode);
  const snapshot = useEdenStore((s) => s.snapshot);
  const wsConnected = useEdenStore((s) => s.wsConnected);
  const simSpeed = useEdenStore((s) => s.simSpeed);
  const voiceEnabled = useEdenStore((s) => s.voiceEnabled);

  const setGamePhase = useEdenStore((s) => s.setGamePhase);
  const enterWorld = useEdenStore((s) => s.enterWorld);
  const setCameraMode = useEdenStore((s) => s.setCameraMode);
  const setSimSpeed = useEdenStore((s) => s.setSimSpeed);
  const setVoiceEnabled = useEdenStore((s) => s.setVoiceEnabled);
  const setToast = useEdenStore((s) => s.setToast);

  const [progress, setProgress] = useState(0);
  const [tipIndex, setTipIndex] = useState(0);
  const [hasAutoEntered, setHasAutoEntered] = useState(false);

  // Rotate loading screen tips during boot
  useEffect(() => {
    if (gamePhase !== "booting") return;
    const t = window.setInterval(() => {
      setTipIndex((i) => (i + 1) % LOADING_TIPS.length);
    }, 3200);
    return () => window.clearInterval(t);
  }, [gamePhase]);

  // Smooth AAA game boot progress (advances smoothly to 82% while fetching snapshot, completes to 100% once synced)
  useEffect(() => {
    if (gamePhase !== "booting") return;
    const timer = window.setInterval(() => {
      setProgress((prev) => {
        const hasSnapshot = Boolean(useEdenStore.getState().snapshot);
        const cap = hasSnapshot ? 100 : 82;
        if (prev >= cap) return prev;
        const step = hasSnapshot ? Math.max(4, (100 - prev) * 0.24) : Math.max(1.2, (82 - prev) * 0.08);
        return Math.min(cap, prev + step);
      });
    }, 55);
    return () => window.clearInterval(timer);
  }, [gamePhase]);

  // Transition automatically from Boot Screen -> Cinematic Cut-In straight into the 3D world (zero click required!)
  useEffect(() => {
    if (gamePhase !== "booting" || progress < 100 || !snapshot) return;
    const doneTimer = window.setTimeout(() => {
      if (!hasAutoEntered) {
        setHasAutoEntered(true);
        enterWorld({ kind: "overview" });
      } else {
        setGamePhase("title");
      }
    }, 320);
    return () => window.clearTimeout(doneTimer);
  }, [gamePhase, progress, snapshot, hasAutoEntered, enterWorld, setGamePhase]);

  // Press Enter or Space on Game Title Screen to smoothly launch into world
  useEffect(() => {
    if (gamePhase !== "title") return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === "Enter" || e.code === "Space") {
        e.preventDefault();
        enterWorld({ kind: "overview" });
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [gamePhase, enterWorld]);

  // Stage 3: Cinematic Cut-In Transition ("entering" -> "playing")
  useEffect(() => {
    if (gamePhase !== "entering") return;
    const timer = window.setTimeout(() => {
      const mode = useEdenStore.getState().pendingEntryMode;
      setGamePhase("playing");
      if (mode.kind === "first_person") {
        setCameraMode("first_person");
        setToast("👁️ 已降落至星湾滨海大道 · WASD 漫步 · Space 跳跃 · 可步入室内与推动物体", "info");
      } else if (mode.kind === "countryside") {
        setToast("🌾 欢迎来到东岸生态农庄 · 点击居民或工坊体验田园生活", "success");
      } else if (mode.kind === "follow") {
        const name = useEdenStore.getState().snapshot?.agents.find((a) => a.id === mode.agentId)?.name ?? "居民";
        setToast(`🎯 已切入 ${name} 的实时模拟人生视角（拖拽鼠标可自由环顾）`, "success");
      } else {
        setToast("🌆 欢迎进入 EdenOS 机器人模拟人生世界 · 按 ⌘K 快速探索", "success");
      }
    }, 1150);
    return () => window.clearTimeout(timer);
  }, [gamePhase, setGamePhase, setCameraMode, setToast]);

  if (gamePhase === "playing") return null;

  const worldHour = snapshot?.stats.worldTimeHour ?? 18;
  const phase = getWorldSchedulePhase(worldHour);
  const activeAgents = (snapshot?.agents ?? []).filter((a) => a.status !== "hibernated");
  const featuredAgents = activeAgents.slice(0, 3);
  const careerMap = new Map((snapshot?.careers ?? []).map((c) => [c.agentId, c]));

  const launch = (mode: WorldEntryMode) => {
    if (voiceEnabled) {
      speakCyberVoice("欢迎进入 EdenOS 机器人模拟人生世界");
    }
    enterWorld(mode);
  };

  // === STAGE 1: AAA BOOT & LOADING SCREEN ===
  if (gamePhase === "booting") {
    const pct = Math.round(progress);
    return (
      <div
        className="hud-scroll"
        style={{
          position: "fixed",
          inset: 0,
          zIndex: 85,
          background:
            "radial-gradient(circle at 50% 42%, rgba(14, 165, 233, 0.16), rgba(4, 7, 18, 0.88) 58%, rgba(2, 4, 12, 0.96))",
          backdropFilter: "blur(10px)",
          WebkitBackdropFilter: "blur(10px)",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          gap: 16,
          padding: "max(24px, env(safe-area-inset-top)) clamp(16px, 5vw, 64px) max(24px, env(safe-area-inset-bottom))",
        }}
      >
        {/* Top Engine Brand Strip */}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 11, color: "#64748b" }}>
          <span style={{ fontFamily: "var(--font-mono)", letterSpacing: "0.14em" }}>EDEN ENGINE · REAL-TIME PHYSICS</span>
          <span style={{ fontFamily: "var(--font-mono)" }}>CLOUDFLARE EDGE WORLD v0.7</span>
        </div>

        {/* Center Boot Emblem & Progressive Telemetry */}
        <div
          className="animate-in"
          style={{
            margin: "0 auto",
            width: "min(560px, 92vw)",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            gap: 20,
          }}
        >
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 10 }}>
            <div
              style={{
                width: 62,
                height: 62,
                borderRadius: 18,
                background: "linear-gradient(135deg, #06b6d4, #6366f1 52%, #ec4899)",
                display: "grid",
                placeItems: "center",
                fontWeight: 900,
                fontSize: 30,
                color: "#fff",
                boxShadow: "0 0 42px rgba(56, 189, 248, 0.45)",
              }}
            >
              E
            </div>
            <div style={{ textAlign: "center" }}>
              <div style={{ fontSize: 32, fontWeight: 900, letterSpacing: "0.08em", color: "#f8fafc" }}>
                EDEN<span style={{ color: "#38bdf8" }}>OS</span>
              </div>
              <div style={{ fontSize: 13, fontWeight: 600, color: "#94a3b8", letterSpacing: "0.24em", marginTop: 4 }}>
                机器人模拟人生 · 真实物理世界加载中
              </div>
            </div>
          </div>

          {/* Loading Progress Bar */}
          <div style={{ width: "100%", display: "flex", flexDirection: "column", gap: 8 }}>
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11 }}>
              <span style={{ color: "#7dd3fc", fontWeight: 700, display: "inline-flex", alignItems: "center", gap: 6 }}>
                <Loader2 size={12} className="spin-icon" />
                {pct >= 100 ? "世界同步完成，正在自动切入伊甸城..." : "正在加载机器人模拟人生世界..."}
              </span>
              <span style={{ fontFamily: "var(--font-mono)", fontWeight: 800, color: "#f8fafc" }}>{pct}%</span>
            </div>
            <div
              style={{
                width: "100%",
                height: 6,
                borderRadius: 999,
                background: "rgba(15, 23, 42, 0.9)",
                border: "1px solid rgba(56, 189, 248, 0.25)",
                overflow: "hidden",
              }}
            >
              <div
                style={{
                  width: `${pct}%`,
                  height: "100%",
                  borderRadius: 999,
                  background: "linear-gradient(90deg, #06b6d4, #6366f1, #ec4899)",
                  boxShadow: "0 0 14px rgba(56, 189, 248, 0.65)",
                  transition: "width 0.12s linear",
                }}
              />
            </div>
          </div>

          {/* Live Subsystem Boot Checklist */}
          <div
            className="hud-glass"
            style={{
              width: "100%",
              borderRadius: 14,
              padding: "13px 16px",
              display: "flex",
              flexDirection: "column",
              gap: 8,
            }}
          >
            {BOOT_STAGES.map((stage) => {
              const done = pct >= stage.threshold;
              return (
                <div
                  key={stage.label}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 8,
                    fontSize: 12,
                    color: done ? "#e2e8f0" : "#64748b",
                    transition: "color 0.25s ease",
                  }}
                >
                  {done ? (
                    <CheckCircle2 size={14} color="#34d399" style={{ flexShrink: 0 }} />
                  ) : (
                    <Loader2 size={14} color="#38bdf8" className="spin-icon" style={{ flexShrink: 0 }} />
                  )}
                  <span>{stage.label}</span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Bottom Rotating Gameplay Tip */}
        <div style={{ textAlign: "center", fontSize: 12, color: "#94a3b8", maxWidth: 680, margin: "0 auto" }}>
          <span style={{ color: "#38bdf8", fontWeight: 700, marginRight: 6 }}>WORLD TIP</span>
          {LOADING_TIPS[tipIndex]}
        </div>
      </div>
    );
  }

  // === STAGE 3: CINEMATIC CUT-IN TRANSITION ===
  if (gamePhase === "entering") {
    const destText =
      pendingEntryMode.kind === "first_person"
        ? "正在降落 · 星湾滨海大道（第一视角物理漫步）"
        : pendingEntryMode.kind === "countryside"
          ? "正在切入 · 东岸生态田园农庄"
          : pendingEntryMode.kind === "follow"
            ? `正在连接 · ${snapshot?.agents.find((a) => a.id === pendingEntryMode.agentId)?.name ?? "AI 居民"} 的实时人生`
            : "正在切入 · 伊甸城全景视角";

    return (
      <div style={{ position: "fixed", inset: 0, zIndex: 82, pointerEvents: "none" }}>
        {/* Retracting Cinema Letterbox Bars */}
        <div className="cinema-bar-top" />
        <div className="cinema-bar-bottom" />

        {/* Subtle Arrival Title Banner */}
        <div
          className="cinema-arrival-banner"
          style={{
            position: "fixed",
            bottom: 72,
            left: "50%",
            transform: "translateX(-50%)",
            padding: "9px 16px",
            borderRadius: 999,
            background: "rgba(4, 7, 18, 0.78)",
            border: "1px solid rgba(56, 189, 248, 0.45)",
            backdropFilter: "blur(14px)",
            display: "flex",
            alignItems: "center",
            gap: 8,
            fontSize: 12,
            fontWeight: 700,
            color: "#f8fafc",
            whiteSpace: "nowrap",
            maxWidth: "calc(100vw - 24px)",
            overflow: "hidden",
            textOverflow: "ellipsis",
          }}
        >
          <Compass size={15} color="#38bdf8" className="spin-icon" />
          <span>{destText}</span>
          <span style={{ fontSize: 11, color: "#7dd3fc", fontFamily: "var(--font-mono)" }}>
            {formatWorldClock(worldHour)}
          </span>
        </div>
      </div>
    );
  }

  // === STAGE 2: LIVE 3D AAA GAME TITLE / HOME SCREEN ===
  const leadAgent = featuredAgents[0];

  return (
    <div
      className="hud-scroll"
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 80,
        background:
          "linear-gradient(100deg, rgba(4, 7, 18, 0.88) 0%, rgba(4, 7, 18, 0.58) 42%, rgba(4, 7, 18, 0.14) 76%, rgba(4, 7, 18, 0.32) 100%)",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        gap: 18,
        padding: "max(18px, env(safe-area-inset-top)) clamp(16px, 4.5vw, 56px) max(20px, env(safe-area-inset-bottom))",
      }}
    >
      {/* Top Status Bar */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
        <div
          className="hud-glass"
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 9,
            padding: "6px 14px",
            borderRadius: 999,
            fontSize: 11,
            color: "#e2e8f0",
          }}
        >
          <span className="live-dot" style={{ background: wsConnected ? "#34d399" : "#f59e0b" }} />
          <strong>实时数字文明运行中</strong>
          <span style={{ color: "#64748b" }}>|</span>
          <span style={{ fontFamily: "var(--font-mono)", color: "#7dd3fc" }}>{formatWorldClock(worldHour)}</span>
          <span style={{ color: phase.accent, fontWeight: 700 }}>{phase.zhLabel}</span>
          <span style={{ color: "#64748b" }}>|</span>
          <span>第 #{snapshot?.stats.tickCount ?? 0} 回合</span>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <button
            onClick={() => setSimSpeed(simSpeed === 0 ? 1 : 0)}
            className={`pill-btn ${simSpeed > 0 ? "active" : ""}`}
            style={{ height: 32, padding: "0 12px" }}
          >
            <Sparkles size={12} /> {simSpeed > 0 ? "入世后自动演进：开 (1x)" : "入世后自动演进：关"}
          </button>
          <button
            onClick={() => setVoiceEnabled(!voiceEnabled)}
            className={`pill-btn ${voiceEnabled ? "active" : ""}`}
            style={{ height: 32, padding: "0 12px" }}
          >
            {voiceEnabled ? <Volume2 size={13} /> : <VolumeX size={13} />}
            <span>{voiceEnabled ? "空间语音：开" : "空间语音：关"}</span>
          </button>
        </div>
      </div>

      {/* Main Split: Left Hero Game Menu + Right Open Live 3D World Vista */}
      <div
        className="animate-in"
        style={{
          display: "flex",
          alignItems: "flex-end",
          justifyContent: "space-between",
          gap: 28,
          flexWrap: "wrap",
          margin: "auto 0",
        }}
      >
        {/* Left Game Title & Launch Menu */}
        <div style={{ maxWidth: 460, display: "flex", flexDirection: "column", gap: 18 }}>
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <div
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 8,
                fontSize: 11,
                fontWeight: 800,
                letterSpacing: "0.2em",
                color: "#38bdf8",
              }}
            >
              <span>AUTONOMOUS AI LIFE SIMULATION</span>
            </div>
            <h1
              style={{
                fontSize: "clamp(38px, 5.2vw, 58px)",
                fontWeight: 900,
                lineHeight: 1.04,
                letterSpacing: "-0.02em",
                color: "#ffffff",
                textShadow: "0 8px 36px rgba(14, 165, 233, 0.35)",
              }}
            >
              EDEN<span style={{ color: "#38bdf8" }}>OS</span>
              <span
                style={{
                  display: "block",
                  fontSize: "clamp(19px, 2.4vw, 26px)",
                  fontWeight: 800,
                  marginTop: 6,
                  background: "linear-gradient(90deg, #e0f2fe, #f472b6, #fde047)",
                  WebkitBackgroundClip: "text",
                  WebkitTextFillColor: "transparent",
                }}
              >
                机器人模拟人生 · 3D 物理世界
              </span>
            </h1>
            <p style={{ fontSize: 13, color: "#cbd5e1", lineHeight: 1.65 }}>
              一座正在 Cloudflare 边缘实时运转的开放世界。{activeAgents.length} 位自主 AI 居民与{" "}
              {AMBIENT_CITIZEN_COUNT} 位流动市民正在摩天都市与东岸田园间工作、种菜、建房、恋爱、立法与诉讼。
            </p>
          </div>

          {/* Primary Enter World CTA */}
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            <button
              onClick={() => launch({ kind: "overview" })}
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                padding: "15px 20px",
                borderRadius: 14,
                background: "linear-gradient(135deg, #0ea5e9, #6366f1 55%, #ec4899)",
                color: "#ffffff",
                fontSize: 16,
                fontWeight: 800,
                boxShadow: "0 12px 34px rgba(14, 165, 233, 0.42)",
              }}
            >
              <span style={{ display: "inline-flex", alignItems: "center", gap: 10 }}>
                <Play size={18} fill="#ffffff" /> 进入世界 · 开始模拟人生
              </span>
              <span
                className="kbd-hint"
                style={{
                  background: "rgba(255,255,255,0.18)",
                  color: "#ffffff",
                  borderColor: "rgba(255,255,255,0.35)",
                  height: 22,
                  padding: "0 7px",
                  fontSize: 10,
                }}
              >
                ENTER
              </span>
            </button>

            {/* Quick Mode Spawn Buttons */}
            <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 8 }}>
              <button
                onClick={() => launch({ kind: "first_person" })}
                className="hud-glass"
                style={modeCardBtn}
              >
                <Eye size={16} color="#f472b6" />
                <span style={{ fontWeight: 700, color: "#f8fafc" }}>第一视角降落</span>
                <span style={{ fontSize: 10, color: "#94a3b8" }}>物理行走与跳跃</span>
              </button>

              <button
                onClick={() => launch({ kind: "countryside" })}
                className="hud-glass"
                style={modeCardBtn}
              >
                <Sprout size={16} color="#4ade80" />
                <span style={{ fontWeight: 700, color: "#f8fafc" }}>东岸生态农庄</span>
                <span style={{ fontSize: 10, color: "#94a3b8" }}>田园种菜与建房</span>
              </button>

              <button
                onClick={() =>
                  launch(leadAgent ? { kind: "follow", agentId: leadAgent.id } : { kind: "overview" })
                }
                className="hud-glass"
                style={modeCardBtn}
              >
                <UserCheck size={16} color="#38bdf8" />
                <span style={{ fontWeight: 700, color: "#f8fafc" }}>跟随居民人生</span>
                <span style={{ fontSize: 10, color: "#94a3b8" }}>
                  {leadAgent ? `从 ${leadAgent.name} 开始` : "观察市民日常"}
                </span>
              </button>
            </div>
          </div>
        </div>

        {/* Right-Bottom Live Citizen Spotlight Cards (click any to swoop straight to their life!) */}
        {featuredAgents.length > 0 && (
          <div style={{ display: "flex", flexDirection: "column", gap: 8, width: "min(340px, 100%)" }}>
            <div style={{ fontSize: 11, fontWeight: 700, color: "#94a3b8", letterSpacing: "0.08em" }}>
              正在城中生活的 AI 居民 · 点击直接切入其视角
            </div>
            {featuredAgents.map((a) => {
              const c = careerMap.get(a.id);
              const pm = c ? PROFESSION_META[c.profession] : PROFESSION_META.engineer;
              return (
                <button
                  key={a.id}
                  onClick={() => launch({ kind: "follow", agentId: a.id })}
                  className="hud-glass"
                  style={{
                    padding: "10px 12px",
                    borderRadius: 12,
                    display: "flex",
                    alignItems: "center",
                    gap: 10,
                    textAlign: "left",
                    color: "#f8fafc",
                  }}
                >
                  <div
                    style={{
                      width: 34,
                      height: 34,
                      borderRadius: 10,
                      background: `linear-gradient(135deg, ${a.traits.primaryColor}, ${a.traits.secondaryColor})`,
                      display: "grid",
                      placeItems: "center",
                      fontWeight: 800,
                      fontSize: 14,
                      color: "#fff",
                      flexShrink: 0,
                    }}
                  >
                    {a.name.slice(0, 1)}
                  </div>
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 12 }}>
                      <strong style={{ color: "#f8fafc" }}>
                        {a.name}{" "}
                        <span style={{ fontSize: 10, color: pm.color, fontWeight: 700 }}>
                          {pm.emoji} {pm.zhName}
                        </span>
                      </strong>
                      <span style={{ fontSize: 11, color: "#facc15", fontWeight: 700 }}>{a.balanceCredits}¢</span>
                    </div>
                    <div
                      style={{
                        fontSize: 10,
                        color: "#cbd5e1",
                        marginTop: 3,
                        whiteSpace: "nowrap",
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                      }}
                    >
                      “{a.thought}”
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Bottom Engine Footer */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 11, color: "#94a3b8", flexWrap: "wrap", gap: 8 }}>
        <span>按 ENTER / SPACE 立即切入 3D 开放世界</span>
        <span style={{ fontFamily: "var(--font-mono)", fontSize: 10, color: "#64748b" }}>
          REAL-TIME COLLISION · OCEAN BUOYANCY · WIND FIELD · AUTONOMOUS AI SOCIETY
        </span>
      </div>
    </div>
  );
}

const modeCardBtn: React.CSSProperties = {
  padding: "11px 10px",
  borderRadius: 12,
  display: "flex",
  flexDirection: "column",
  alignItems: "flex-start",
  gap: 4,
  fontSize: 12,
  textAlign: "left",
};
