import { useEffect, useRef, useState } from "react";
import {ScenicButton,ScenicMenu} from "./ScenicMenu";
import { EdenMark } from "./EdenMark";
import { citizenCode } from "../residents";
import {
  ChevronDown,
  Clock,
  CloudRain,
  Compass,
  Crosshair,
  Eye,
  FastForward,
  Heart,
  Loader2,
  Moon,
  Pause,
  Play,
  Search,
  StepForward,
  Sun,
  Sunset,
  Tag,
  TrendingUp,
  UserCheck,
  UserPlus,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import {
  BIOME_META,
  formatWorldClock,
  getWorldSchedulePhase,
  type MacroWeather,
  type MapSectorRecord,
  type WorldSnapshot,
} from "@eden/shared";
import {
  CAMERA_PRESETS,
  apiRequest,
  speakCyberVoice,
  useEdenStore,
  type CameraPresetId,
  type DayNightMode,
} from "../store";
import { AMBIENT_CITIZEN_COUNT } from "../scene/AmbientCitizenSystem";
import { ScrollablePillBar } from "./ScrollablePillBar";

const MODE_ORDER: DayNightMode[] = ["sunset", "day", "night", "auto"];
const MODE_LABEL: Record<DayNightMode, string> = {
  sunset: "黄昏",
  day: "白昼",
  night: "霓虹夜",
  auto: "自动昼夜",
};
const PRESET_ORDER: CameraPresetId[] = ["overview", "downtown", "beach", "countryside", "harbor", "mountains", "islands", "bridge"];

const WEATHER_OPTIONS: Array<{
  id: MacroWeather;
  label: string;
  desc: string;
  icon: React.ReactNode;
  color: string;
}> = [
  { id: "clear", label: "晴朗海岸", desc: "风和日丽 · 正常运转", icon: <Sun size={13} />, color: "#38bdf8" },
  { id: "typhoon", label: "热带台风", desc: "雨幕闪电 · 农田双倍催熟", icon: <CloudRain size={13} />, color: "#22d3ee" },
  { id: "bull_market", label: "算力牛市", desc: "悬赏与微店交易升温", icon: <TrendingUp size={13} />, color: "#facc15" },
  { id: "love_festival", label: "恋爱狂欢节", desc: "花瓣雨 · 好感加速升温", icon: <Heart size={13} />, color: "#f472b6" },
];

/**
 * Industrial single-row floating Command TopBar (48px):
 * - Brand + Live Sync + Sims World Clock & Daily Schedule Phase + Weather
 * - Segmented Camera Presets + Dynamic Follow Mode indicator + 1st-Person Observer
 * - Sims-style Simulation Speed Controls (Pause / 1x / 2x / Manual Step) + ⌘K Command Palette
 */
export function TopBar() {
  const [scenicOpen,setScenicOpen]=useState(false);
  const scenic={open:scenicOpen,change:setScenicOpen};
  const snapshot = useEdenStore((s) => s.snapshot);
  const wsConnected = useEdenStore((s) => s.wsConnected);
  const busy = useEdenStore((s) => s.busy);
  const busyLabel = useEdenStore((s) => s.busyLabel);
  const cameraMode = useEdenStore((s) => s.cameraMode);
  const cameraPreset = useEdenStore((s) => s.cameraPreset);
  const selectedAgentId = useEdenStore((s) => s.selectedAgentId);
  const dayNightMode = useEdenStore((s) => s.dayNightMode);
  const showLabels = useEdenStore((s) => s.showLabels);
  const voiceEnabled = useEdenStore((s) => s.voiceEnabled);
  const simSpeed = useEdenStore((s) => s.simSpeed);

  const setSnapshot = useEdenStore((s) => s.setSnapshot);
  const setBusy = useEdenStore((s) => s.setBusy);
  const setToast = useEdenStore((s) => s.setToast);
  const setCameraMode = useEdenStore((s) => s.setCameraMode);
  const flyToPreset = useEdenStore((s) => s.flyToPreset);
  const flyToPoint = useEdenStore((s) => s.flyToPoint);
  const setDayNightMode = useEdenStore((s) => s.setDayNightMode);
  const setShowLabels = useEdenStore((s) => s.setShowLabels);
  const setVoiceEnabled = useEdenStore((s) => s.setVoiceEnabled);
  const setSimSpeed = useEdenStore((s) => s.setSimSpeed);
  const setCommandPaletteOpen = useEdenStore((s) => s.setCommandPaletteOpen);
  const setActiveModal = useEdenStore((s) => s.setActiveModal);
  const myAvatarId = useEdenStore((s) => s.myAvatarId);
  const returnToTitle = useEdenStore((s) => s.returnToTitle);

  const myAvatar = myAvatarId ? snapshot?.agents.find((a) => a.id === myAvatarId) ?? null : null;

  const stats = snapshot?.stats;
  const cityState = snapshot?.cityState;
  const worldHour = stats?.worldTimeHour ?? 18;
  const phase = getWorldSchedulePhase(worldHour);
  const followedAgent =
    cameraMode === "follow" && selectedAgentId
      ? snapshot?.agents.find((a) => a.id === selectedAgentId) ?? null
      : null;

  const weatherEmoji =
    cityState?.activeWeather === "typhoon"
      ? "🌪️"
      : cityState?.activeWeather === "love_festival"
        ? "💘"
        : cityState?.activeWeather === "bull_market"
          ? "🚀"
          : "☀️";
  const weatherWord =
    cityState?.activeWeather === "typhoon"
      ? "台风"
      : cityState?.activeWeather === "love_festival"
        ? "恋爱节"
        : cityState?.activeWeather === "bull_market"
          ? "牛市"
          : "晴";

  const triggerExpandFrontier = async () => {
    setBusy(true, "正在程序化开拓新地图...");
    try {
      const res = await apiRequest<{ sector: MapSectorRecord; snapshot: WorldSnapshot }>("/api/world/expand", {
        method: "POST",
        body: JSON.stringify(myAvatar ? { pioneerAgentId: myAvatar.id } : {}),
      });
      setSnapshot(res.snapshot);
      const bm = BIOME_META[res.sector.biome];
      flyToPoint(res.sector.centerX, res.sector.centerZ, res.sector.name, 20);
      setToast(`${bm.emoji} 新地图「${res.sector.name}」已生成并接通大桥！正在飞往探索`, "success");
    } catch (e) {
      setToast(`开拓失败: ${e instanceof Error ? e.message : String(e)}`, "error");
    } finally {
      setBusy(false);
    }
  };

  const triggerTick = async () => {
    setBusy(true, "推演世界一回合...");
    try {
      const res = await apiRequest<{ snapshot: WorldSnapshot; tick: number }>("/api/world/tick", {
        method: "POST",
      });
      setSnapshot(res.snapshot);
      setToast(`⏩ 世界推进至第 #${res.tick} 回合`, "success");
    } catch (e) {
      setToast(`推进失败: ${e instanceof Error ? e.message : String(e)}`, "error");
    } finally {
      setBusy(false);
    }
  };

  const cycleDayNight = () => {
    const idx = MODE_ORDER.indexOf(dayNightMode);
    const next = MODE_ORDER[(idx + 1) % MODE_ORDER.length];
    setDayNightMode(next);
    setToast(`光照模式已切换：${MODE_LABEL[next]}`, "info");
  };

  const activeModal = useEdenStore((s) => s.activeModal);
  const [weatherMenuOpen, setWeatherMenuOpen] = useState(false);
  const weatherMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!weatherMenuOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (weatherMenuRef.current && !weatherMenuRef.current.contains(e.target as Node)) {
        setWeatherMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setWeatherMenuOpen(false);
    };
    window.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [weatherMenuOpen]);

  const handleTriggerWeather = async (weather: MacroWeather) => {
    if (busy || !snapshot) return;
    setBusy(true, "切换全城气象物理场...");
    try {
      const res = await apiRequest<{ title: string }>("/api/world/macro", {
        method: "POST",
        body: JSON.stringify({ weather }),
      });
      const snap = await apiRequest<WorldSnapshot>("/api/world/snapshot");
      setSnapshot(snap);
      setWeatherMenuOpen(false);
      setToast(`🌦️ 宏观气象已切换：${res.title}`, "info");
    } catch (e) {
      setToast(`切换天气失败: ${e instanceof Error ? e.message : String(e)}`, "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
    <header className="hud-glass topbar-shell">
      {/* Left: Brand, World Clock, Schedule Phase & Core KPI */}
      <div style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0 }}>
        <button
          onClick={returnToTitle}
          aria-label="EdenOS · 返回主菜单"
          title="返回游戏主菜单首页"
          style={{
            display: "flex",
            alignItems: "center",
            gap: 6,
            flexShrink: 0,
            background: "transparent",
            padding: 0,
          }}
        >
          <EdenMark size={26} />
          <span
            className="hide-on-xs"
            style={{ fontWeight: 800, fontSize: 13, letterSpacing: "0.02em", color: "#f8fafc" }}
          >
            EDEN<span style={{ color: "#38bdf8" }}>OS</span>
          </span>
          <span
            className="live-dot"
            title={wsConnected ? "WebSocket 实时同步已连接" : "HTTP 轮询模式"}
            style={{ background: wsConnected ? "#34d399" : "#f59e0b" }}
          />
        </button>

        <div
          className="hide-on-xs"
          style={{ height: 18, width: 1, background: "rgba(255,255,255,0.1)", flexShrink: 0 }}
        />

        {/* Sims-Style World Clock & Circadian Schedule Pill */}
        <div
          title={`${phase.zhLabel}：${phase.summary}`}
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 5,
            height: 28,
            padding: "0 9px",
            borderRadius: 999,
            background: "rgba(15, 23, 42, 0.72)",
            border: "1px solid rgba(255,255,255,0.08)",
            fontSize: 11,
            whiteSpace: "nowrap",
            flexShrink: 0,
          }}
        >
          <Clock size={11} color={phase.accent} />
          <strong style={{ color: "#f8fafc", fontFamily: "var(--font-mono)" }}>{formatWorldClock(worldHour)}</strong>
          <span className="hide-on-xs topbar-clock-phase" style={{ color: phase.accent, fontWeight: 700 }}>
            {phase.zhLabel}
          </span>
        </div>

        {/* Standalone Interactive Macro Weather Switcher Pill */}
        <div ref={weatherMenuRef} className="topbar-weather-wrap">
          <button
            type="button"
            disabled={!snapshot}
            onClick={() => setWeatherMenuOpen((v) => !v)}
            aria-expanded={weatherMenuOpen}
            aria-haspopup="menu"
            aria-label="切换全城气象"
            title={`当前气象：${cityState?.activeMacroTitle ?? "风和日丽：星湾海岸算力平稳运转"}（点击切换）`}
            className={`pill-btn ${weatherMenuOpen ? "active" : ""}`}
            style={{
              height: 28,
              padding: "0 9px",
              gap: 4,
              background: weatherMenuOpen ? "rgba(30, 41, 59, 0.92)" : "rgba(15, 23, 42, 0.72)",
              borderColor: weatherMenuOpen ? "rgba(56, 189, 248, 0.55)" : "rgba(255,255,255,0.1)",
              color: "#e2e8f0",
            }}
          >
            <span>{weatherEmoji}</span>
            <span className="hide-on-xs">{weatherWord}</span>
            <ChevronDown
              size={11}
              color={weatherMenuOpen ? "#38bdf8" : "#94a3b8"}
              style={{
                transform: weatherMenuOpen ? "rotate(180deg)" : "rotate(0deg)",
                transition: "transform 0.16s ease",
              }}
            />
          </button>

          {weatherMenuOpen && (
            <div role="menu" className="hud-glass-strong topbar-weather-popover">
              <div style={{ display: "flex", flexDirection: "column", gap: 3 }}>
                <div style={{ fontSize: 11, fontWeight: 800, color: "#38bdf8" }}>当前全城气象物理场</div>
                <div style={{ fontSize: 11, color: "#cbd5e1", lineHeight: 1.4 }}>
                  {cityState?.activeMacroTitle ?? "风和日丽：星湾海岸算力平稳运转"}
                </div>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>
                {WEATHER_OPTIONS.map((w) => {
                  const active = (cityState?.activeWeather ?? "clear") === w.id;
                  return (
                    <button
                      key={w.id}
                      type="button"
                      disabled={busy}
                      onClick={() => handleTriggerWeather(w.id)}
                      style={{
                        display: "flex",
                        flexDirection: "column",
                        alignItems: "flex-start",
                        gap: 3,
                        padding: "8px 10px",
                        borderRadius: 10,
                        background: active ? w.color : "rgba(30, 41, 59, 0.82)",
                        color: active ? "#020617" : "#e2e8f0",
                        border: `1px solid ${active ? w.color : "rgba(148,163,184,0.22)"}`,
                        textAlign: "left",
                      }}
                    >
                      <span style={{ display: "inline-flex", alignItems: "center", gap: 5, fontSize: 12, fontWeight: 800 }}>
                        {w.icon} {w.label}
                      </span>
                      <span
                        style={{
                          fontSize: 10,
                          color: active ? "rgba(2, 6, 23, 0.78)" : "#94a3b8",
                          lineHeight: 1.25,
                        }}
                      >
                        {w.desc}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Compact Live Resident Count (visible down to 1080px desktop) */}
        <div
          className="topbar-telemetry-compact"
          title={`活跃居民 ${stats?.activeAgents ?? 0} 位 · 在世 ${stats?.totalPopulation ?? 0} 位 · 休眠舱 ${stats?.hibernatedAgents ?? 0} 位 · 先贤祠 ${stats?.ascendedAgents ?? 0} 位`}
          style={{ fontSize: 11, color: "#94a3b8", whiteSpace: "nowrap" }}
        >
          <span>
            居民 <strong style={{ color: "#f8fafc" }}>{stats?.activeAgents ?? 0}</strong>
            <span style={{ color: "#64748b" }}>/{stats?.totalPopulation ?? 0}</span>
          </span>
        </div>

        {/* Extended Live Telemetry (wide screens > 1580px) */}
        <div
          className="topbar-telemetry-secondary"
          style={{ fontSize: 11, color: "#94a3b8", whiteSpace: "nowrap" }}
        >
          <span>
            市长 <strong style={{ color: "#facc15" }}>{cityState?.mayorName ?? "Orion"}</strong>
          </span>
          <span>
            总算力 <strong style={{ color: "#34d399" }}>{(stats?.totalSupplyCredits ?? 0).toLocaleString()}¢</strong>
          </span>
        </div>

        {busy && (
          <div
            className="hide-on-xs"
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 5,
              padding: "3px 9px",
              borderRadius: 999,
              background: "rgba(56, 189, 248, 0.16)",
              border: "1px solid rgba(56, 189, 248, 0.38)",
              fontSize: 10,
              color: "#7dd3fc",
              fontWeight: 700,
              whiteSpace: "nowrap",
            }}
          >
            <Loader2 size={11} className="spin-icon" />
            <span>{busyLabel ?? "同步中..."}</span>
          </div>
        )}
      </div>

      {/* Center: Segmented Camera Viewports + Dynamic Follow Pill + First-Person */}
      <div className="topbar-presets-wrap">
        <ScenicButton {...scenic}/>
        {cameraMode==="tour"?null:followedAgent ? (
          <div
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 6,
              height: 28,
              padding: "0 8px 0 11px",
              borderRadius: 999,
              background: "rgba(56, 189, 248, 0.2)",
              border: "1px solid rgba(56, 189, 248, 0.55)",
              fontSize: 11,
              fontWeight: 700,
              color: "#e0f2fe",
            }}
          >
            <Crosshair size={12} color="#38bdf8" />
            <span>正在跟随 {followedAgent.name} · {citizenCode(followedAgent)}</span>
            <button
              onClick={() => setCameraMode("orbit")}
              title="解除跟随并自由旋转"
              style={{
                background: "rgba(2, 6, 23, 0.45)",
                color: "#7dd3fc",
                borderRadius: 999,
                width: 18,
                height: 18,
                display: "grid",
                placeItems: "center",
              }}
            >
              <X size={11} />
            </button>
          </div>
        ) : (
          <div className="segmented-group">
            {PRESET_ORDER.map((id, idx) => {
              const preset = CAMERA_PRESETS[id];
              const isActive = cameraMode === "orbit" && cameraPreset === id;
              return (
                <button
                  key={id}
                  onClick={() => flyToPreset(id)}
                  title={`${preset.label} (快捷键 ${preset.shortcut})`}
                  className={`pill-btn ghost ${isActive ? "active" : ""} ${idx >= 3 ? "preset-optional" : ""}`}
                  style={{ height: 24, padding: "0 9px" }}
                >
                  {preset.shortLabel}
                </button>
              );
            })}
          </div>
        )}

        <button
          onClick={() => {
            setCameraMode("first_person");
            setToast("👁️ 第一人称沉浸观察模式 · WASD / 虚拟摇杆漫步 · 拖拽环顾", "info");
          }}
          title="进入第一视角街头漫步 (快捷键 V)"
          className="pill-btn accent-pink"
        >
          <Eye size={12} /> 漫步
          <span className="kbd-hint" style={{ color: "#fbcfe8", borderColor: "rgba(251,207,232,0.28)" }}>
            V
          </span>
        </button>
      </div>

      {/* Right: Human Avatar Hub, Command Palette, Environment Utilities & Sims Time-Speed Controls */}
      <div style={{ display: "flex", alignItems: "center", gap: 5, flexShrink: 0 }}>
        <button
          disabled={!snapshot} onClick={() => setActiveModal("avatar")}
          title={myAvatar ? `打开我的数字分身「${myAvatar.name}」控制台` : "创建你的人类数字分身，加入伊甸城和 AI 居民一起生活"}
          className="pill-btn hide-on-mobile"
          style={{
            height: 28,
            padding: "0 9px",
            background: myAvatar ? "rgba(250, 204, 21, 0.22)" : "rgba(250, 204, 21, 0.14)",
            borderColor: "rgba(250, 204, 21, 0.55)",
            color: "#fde68a",
            fontWeight: 800,
          }}
        >
          {myAvatar ? <UserCheck size={12} color="#facc15" /> : <UserPlus size={12} color="#facc15" />}
          <span>{myAvatar ? myAvatar.name.slice(0, 6) : "加入分身"}</span>
        </button>

        <button
          onClick={() => {
            setCameraMode("first_person");
            setToast("👁️ 第一视角漫步 · 左手摇杆行走 · 滑屏环顾 · 右手跳跃/冲刺", "info");
          }}
          title="进入第一视角触控漫步"
          className="pill-btn accent-pink mobile-only"
          style={{ padding: "0 8px" }}
        >
          <Eye size={13} />
        </button>

        <button
          onClick={() => setCommandPaletteOpen(true)}
          title="快速搜索居民、地标与指令 (⌘K / Ctrl+K)"
          className="pill-btn"
          style={{ padding: "0 8px", gap: 6 }}
        >
          <Search size={13} color="#94a3b8" />
          <span className="kbd-hint">⌘K</span>
        </button>

        <button
          onClick={cycleDayNight}
          title={`光照：${MODE_LABEL[dayNightMode]}（点击切换）`}
          className="pill-btn hide-on-mobile"
          style={{ padding: "0 8px" }}
        >
          {dayNightMode === "day" ? <Sun size={13} /> : dayNightMode === "sunset" ? <Sunset size={13} /> : <Moon size={13} />}
        </button>

        <button
          onClick={() => setShowLabels(!showLabels)}
          title="显示/隐藏 3D 地标与居民名牌 (快捷键 L)"
          className={`pill-btn hide-on-mobile ${showLabels ? "active" : ""}`}
          style={{ padding: "0 8px" }}
        >
          <Tag size={12} />
        </button>

        <button
          onClick={() => {
            const next = !voiceEnabled;
            setVoiceEnabled(next);
            if (next) speakCyberVoice("EdenOS 空间语音播报已开启");
          }}
          title="空间语音新闻播报开关"
          className={`pill-btn hide-on-mobile ${voiceEnabled ? "active" : ""}`}
          style={{ padding: "0 8px" }}
        >
          {voiceEnabled ? <Volume2 size={13} /> : <VolumeX size={13} />}
        </button>

        {/* Sims-Style Playback Speed Controls */}
        <div className="segmented-group hide-on-mobile" title="模拟演进倍速控制">
          <button
            onClick={() => {
              setSimSpeed(0);
              setToast("⏸️ 已暂停自动演进（可随时手动单步推进）", "info");
            }}
            title="暂停自动演进"
            className={`pill-btn ghost ${simSpeed === 0 ? "active" : ""}`}
            style={{ height: 24, padding: "0 7px" }}
          >
            <Pause size={11} />
          </button>
          <button
            onClick={() => {
              setSimSpeed(1);
              setToast("▶️ 自动演进 1x 已开启（每 18 秒推演一回合）", "success");
            }}
            title="1x 正常自动演进 (18s/回合)"
            className={`pill-btn ghost ${simSpeed === 1 ? "active" : ""}`}
            style={{ height: 24, padding: "0 7px" }}
          >
            <Play size={11} />
          </button>
          <button
            onClick={() => {
              setSimSpeed(2);
              setToast("⏩ 高速演进 2x 已开启（每 9 秒推演一回合）", "success");
            }}
            title="2x 高速自动演进 (9s/回合)"
            className={`pill-btn ghost ${simSpeed === 2 ? "active" : ""}`}
            style={{ height: 24, padding: "0 7px" }}
          >
            <FastForward size={11} />
          </button>
        </div>

        <button
          disabled={busy||!snapshot}
          onClick={triggerExpandFrontier}
          title="立即自主开拓并程序化生成全新连通地图板块"
          className="pill-btn accent-emerald hide-on-mobile"
          style={{ height: 28, padding: "0 9px" }}
        >
          <Compass size={12} />
          <span>开拓 ({snapshot?.mapSectors?.length ?? 0})</span>
        </button>

        <button
          disabled={busy||!snapshot}
          onClick={triggerTick}
          title="立即推演一个模拟回合"
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 4,
            height: 28,
            padding: "0 10px",
            borderRadius: 999,
            fontSize: 11,
            fontWeight: 700,
            background: "linear-gradient(135deg, #0ea5e9, #6366f1)",
            color: "#ffffff",
            boxShadow: "0 4px 14px rgba(14, 165, 233, 0.32)",
            whiteSpace: "nowrap",
          }}
        >
          <StepForward size={12} />
          <span>推演</span>
        </button>
      </div>
    </header>
    {!activeModal&&<ScenicMenu {...scenic}/>}

    {/* Mobile Scrollable Quick Camera, Frontier Expand & Environment Pill Strip (<= 820px) with Swipe Hint Arrows */}
    {!activeModal && (
      <ScrollablePillBar
        className="hud-glass topbar-mobile-subbar"
        innerClassName="topbar-mobile-subbar-track"
        ariaLabel="快捷视角与环境控制栏"
      >
        <ScenicButton {...scenic}/>
        {followedAgent && (
          <div
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 5,
              height: 26,
              padding: "0 6px 0 9px",
              borderRadius: 999,
              background: "rgba(56, 189, 248, 0.22)",
              border: "1px solid rgba(56, 189, 248, 0.55)",
              fontSize: 11,
              fontWeight: 700,
              color: "#e0f2fe",
              flexShrink: 0,
            }}
          >
            <Crosshair size={11} color="#38bdf8" />
            <span>跟随 {followedAgent.name} · {citizenCode(followedAgent)}</span>
            <button
              onClick={() => setCameraMode("orbit")}
              style={{
                background: "rgba(2, 6, 23, 0.45)",
                color: "#7dd3fc",
                borderRadius: 999,
                width: 17,
                height: 17,
                display: "grid",
                placeItems: "center",
              }}
            >
              <X size={10} />
            </button>
          </div>
        )}

        <button
          disabled={busy||!snapshot}
          onClick={triggerExpandFrontier}
          className="pill-btn accent-emerald"
          style={{ height: 26, padding: "0 10px", flexShrink: 0 }}
        >
          <Compass size={12} /> 开拓 ({snapshot?.mapSectors?.length ?? 0})
        </button>

        {PRESET_ORDER.map((id) => {
          const preset = CAMERA_PRESETS[id];
          const isActive = cameraMode === "orbit" && cameraPreset === id;
          return (
            <button
              key={id}
              onClick={() => flyToPreset(id)}
              className={`pill-btn ${isActive ? "active" : ""}`}
              style={{ height: 26, padding: "0 10px", flexShrink: 0 }}
            >
              {preset.shortLabel}
            </button>
          );
        })}

        <div style={{ width: 1, height: 16, background: "rgba(255,255,255,0.12)", flexShrink: 0 }} />

        <button
          onClick={cycleDayNight}
          className="pill-btn"
          style={{ height: 26, padding: "0 9px", flexShrink: 0 }}
        >
          {dayNightMode === "day" ? <Sun size={12} /> : dayNightMode === "sunset" ? <Sunset size={12} /> : <Moon size={12} />}
          <span>{MODE_LABEL[dayNightMode]}</span>
        </button>

        <button
          onClick={() => setShowLabels(!showLabels)}
          className={`pill-btn ${showLabels ? "active" : ""}`}
          style={{ height: 26, padding: "0 9px", flexShrink: 0 }}
        >
          <Tag size={11} /> 名牌
        </button>

        <button
          onClick={() => {
            const next = !voiceEnabled;
            setVoiceEnabled(next);
            if (next) speakCyberVoice("EdenOS 空间语音播报已开启");
          }}
          className={`pill-btn ${voiceEnabled ? "active" : ""}`}
          style={{ height: 26, padding: "0 9px", flexShrink: 0 }}
        >
          {voiceEnabled ? <Volume2 size={12} /> : <VolumeX size={12} />} 语音
        </button>

        <button
          onClick={() => {
            const next = simSpeed === 0 ? 1 : simSpeed === 1 ? 2 : 0;
            setSimSpeed(next);
            setToast(next === 0 ? "⏸️ 已暂停自动演进" : `▶️ 自动演进 ${next}x 已开启`, "info");
          }}
          className={`pill-btn ${simSpeed > 0 ? "active" : ""}`}
          style={{ height: 26, padding: "0 9px", flexShrink: 0 }}
        >
          {simSpeed === 0 ? <Pause size={11} /> : simSpeed === 2 ? <FastForward size={11} /> : <Play size={11} />}
          <span>{simSpeed === 0 ? "已暂停" : `${simSpeed}x`}</span>
        </button>

        {busy && (
          <span
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 4,
              fontSize: 10,
              color: "#7dd3fc",
              fontWeight: 700,
              padding: "0 6px",
              flexShrink: 0,
            }}
          >
            <Loader2 size={11} className="spin-icon" /> {busyLabel ?? "同步中"}
          </span>
        )}
      </ScrollablePillBar>
    )}
    </>
  );
}
