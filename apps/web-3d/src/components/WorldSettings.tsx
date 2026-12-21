import { useLayoutEffect, useRef } from "react";
import {
  Monitor, Map, CloudRain, CloudSun, Compass, Crosshair, Crown, Eye, FastForward,
  Globe2, Heart, House, Loader2, Moon, Pause, Play, Search, Settings, StepForward,
  Sun, Sunset, Tag, TrendingUp, UserCheck, UserPlus, Users, Volume2, VolumeX, X, Zap,
} from "lucide-react";
import {
  formatWorldClock, getWorldSchedulePhase, type MacroWeather, type MapSectorRecord, type WorldSnapshot,
} from "@eden/shared";
import { citizenCode } from "../residents";
import { apiRequest, speakCyberVoice, useEdenStore } from "../store";
import { EdenMark } from "./EdenMark";
import "./world-settings.css";

const LIGHTS = [
  { id: "auto", label: "自动" }, { id: "day", label: "白昼" },
  { id: "sunset", label: "黄昏" }, { id: "night", label: "霓虹夜" },
] as const;

const WEATHER = [
  { id: "clear", label: "晴朗", title: "晴朗海岸 · 正常运转", Icon: Sun },
  { id: "typhoon", label: "台风", title: "热带台风 · 农田双倍催熟", Icon: CloudRain },
  { id: "bull_market", label: "牛市", title: "算力牛市 · 悬赏与微店交易升温", Icon: TrendingUp },
  { id: "love_festival", label: "恋爱节", title: "恋爱狂欢节 · 好感加速升温", Icon: Heart },
] as const;

const SPEEDS = [
  { value: 0, label: "暂停", title: "暂停自动演进", Icon: Pause },
  { value: 1, label: "1×", title: "每 18 秒推演一回合", Icon: Play },
  { value: 2, label: "2×", title: "每 9 秒推演一回合", Icon: FastForward },
] as const;

export function WorldSettings() {
  const open = useEdenStore((s) => s.activeModal === "settings");
  const setModal = useEdenStore((s) => s.setActiveModal);
  const busy = useEdenStore((s) => s.busy);
  const busyLabel = useEdenStore((s) => s.busyLabel);

  return (
    <>
      <button type="button" className="settings-trigger" aria-label="设置" aria-haspopup="dialog"
        aria-expanded={open} title={busy ? busyLabel ?? "同步中" : "世界设置"}
        onClick={() => setModal("settings")}>
        {busy ? <Loader2 className="spin-icon" size={21} /> : <Settings size={22} />}
      </button>
      {open && <SettingsDialog />}
    </>
  );
}

function SettingsDialog() {
  const dialog = useRef<HTMLDialogElement>(null);
  const snapshot = useEdenStore((s) => s.snapshot);
  const wsConnected = useEdenStore((s) => s.wsConnected);
  const busy = useEdenStore((s) => s.busy);
  const busyLabel = useEdenStore((s) => s.busyLabel);
  const cameraMode = useEdenStore((s) => s.cameraMode);
  const selectedAgentId = useEdenStore((s) => s.selectedAgentId);
  const myAvatarId = useEdenStore((s) => s.myAvatarId);
  const quality = useEdenStore(s=>s.quality);
  const setQuality = useEdenStore(s=>s.setQuality);
  const dayNightMode = useEdenStore((s) => s.dayNightMode);
  const showLabels = useEdenStore((s) => s.showLabels);
  const voiceEnabled = useEdenStore((s) => s.voiceEnabled);
  const simSpeed = useEdenStore((s) => s.simSpeed);
  const {
    setActiveModal, setCommandPaletteOpen, setSnapshot, setToast, setBusy, setCameraMode,
    flyToPoint, flyToPreset, setDayNightMode, setShowLabels, setVoiceEnabled,
    setSimSpeed, returnToTitle,
  } = useEdenStore.getState();

  useLayoutEffect(() => {
    const el = dialog.current!;
    el.showModal();
    return () => el.close();
  }, []);

  const close = () => setActiveModal(null);
  const avatar = snapshot?.agents.find((a) => a.id === myAvatarId);
  const followed = cameraMode === "follow" && snapshot?.agents.find((a) => a.id === selectedAgentId);
  const stats = snapshot?.stats;
  const city = snapshot?.cityState;
  const phase = getWorldSchedulePhase(stats?.worldTimeHour ?? 18);
  const weather = WEATHER.find((w) => w.id === city?.activeWeather) ?? WEATHER[0];
  const LightIcon = dayNightMode === "night" ? Moon : dayNightMode === "sunset" ? Sunset : Sun;

  async function updateWorld(action: "expand" | "tick" | MacroWeather) {
    if (busy || !snapshot) return;
    const task = action === "expand" ? "开拓地图" : action === "tick" ? "推演世界" : "切换气象";
    close();
    setBusy(true, "正在" + task);
    try {
      if (action === "expand") {
        const res = await apiRequest<{ sector: MapSectorRecord; snapshot: WorldSnapshot }>("/api/world/expand", {
          method: "POST", body: JSON.stringify(avatar ? { pioneerAgentId: avatar.id } : {}),
        });
        setSnapshot(res.snapshot);
        flyToPoint(res.sector.centerX, res.sector.centerZ, res.sector.name, 20);
        setToast(`已开拓「${res.sector.name}」，正在前往`, "success");
      } else if (action === "tick") {
        const res = await apiRequest<{ snapshot: WorldSnapshot; tick: number }>("/api/world/tick", { method: "POST" });
        setSnapshot(res.snapshot);
        setToast(`世界已推进至第 ${res.tick} 回合`, "success");
      } else {
        const res = await apiRequest<{ title: string }>("/api/world/macro", {
          method: "POST", body: JSON.stringify({ weather: action }),
        });
        setSnapshot(await apiRequest<WorldSnapshot>("/api/world/snapshot"));
        setToast(`全城气象已切换为${res.title}`, "info");
      }
    } catch (e) {
      setToast(`${task}失败，${e instanceof Error ? e.message : String(e)}`, "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <dialog ref={dialog} className="world-settings" aria-labelledby="settings-heading"
      onClick={(e) => { if (e.target === e.currentTarget) close(); }}
      onKeyDown={(e) => { if (e.key === "Escape") e.stopPropagation(); }}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}>
      <div className="settings-panel">
        <header>
          <EdenMark size={26} />
          <h2 id="settings-heading">世界设置</h2>
          <span className="settings-sync" data-live={wsConnected}>
            {wsConnected ? "实时同步" : snapshot ? "定时同步" : "连接中"}
          </span>
          <button aria-label="关闭设置" title="关闭设置 (Esc)" className="settings-close" onClick={close}><X size={18} /></button>
        </header>
        <div className="settings-content hud-scroll">
          <section className="settings-world" aria-label="世界概况">
            <div title={stats ? phase.summary : undefined}>
              <strong>{stats ? formatWorldClock(stats.worldTimeHour) : "--:--"}</strong>
              {stats && <span>{phase.zhLabel}</span>}
              {city && <span title={city.activeMacroTitle}><weather.Icon size={15} />{weather.label}</span>}
            </div>
            {stats ? (
              <div>
                <span title={`活跃居民 ${stats.activeAgents} 位 · 在世 ${stats.totalPopulation} 位 · 休眠 ${stats.hibernatedAgents} 位 · 先贤 ${stats.ascendedAgents} 位`}>
                  <Users />居民 {stats.activeAgents}/{stats.totalPopulation}
                </span>
                <span title={`市长 ${city?.mayorName ?? "待选举"}`}><Crown /><span>{city?.mayorName ?? "待选举"}</span></span>
                <span title="总算力"><Zap />{(stats.totalSupplyCredits ?? 0).toLocaleString()}¢</span>
              </div>
            ) : <p>正在同步居民动态</p>}
          </section>

          <div className="settings-actions">
            <button onClick={() => setCommandPaletteOpen(true)} title="搜索居民、地标与指令 (⌘K / Ctrl+K)">
              <Search />快速搜索
            </button>
            <button disabled={!snapshot} onClick={() => setActiveModal("avatar")} title={avatar?.name ?? "创建数字分身"}>
              {avatar ? <UserCheck /> : <UserPlus />}<span>{avatar?.name ?? "加入分身"}</span>
            </button>
          </div>

          <section className="settings-section" aria-label="视角">
            {followed && (
              <button className="settings-follow" onClick={() => { close(); setCameraMode("orbit"); }}>
                <Crosshair /><span>跟随 {followed.name} · {citizenCode(followed)}</span>解除跟随
              </button>
            )}
            <div className="settings-actions settings-camera">
              <button title="展开海图与视角控制 (M)" onClick={() => {
                close();
                const state = useEdenStore.getState();
                state.selectAgent(null, false);
                state.setLeftDrawerOpen(false);
                window.dispatchEvent(new Event("eden:show-map"));
              }}><Map />海图</button>
              <button title="回到全景 (Home)" onClick={() => { close(); flyToPreset("overview"); }}><Compass />回到全景</button>
              <button title="第一视角漫步 (V)" onClick={() => {
                close();
                setCameraMode("first_person");
                setToast("第一视角漫步 · 拖拽环顾，使用 WASD 或摇杆移动", "info");
              }}><Eye />漫步</button>
            </div>
          </section>

          <section className="settings-section" aria-label="环境">
            <div className="settings-row" role="group" aria-label="画质">
              <span><Monitor />画质</span>
              <div className="settings-choices">
                {([["auto","自动"],["high","高清"],["eco","省电"]] as const).map(([id,label])=>(
                  <button key={id} aria-pressed={quality===id} onClick={()=>setQuality(id)}>{label}</button>
                ))}
              </div>
            </div>
            <div className="settings-row" role="group" aria-label="光照">
              <span><LightIcon />光照</span>
              <div className="settings-choices">
                {LIGHTS.map(({id, label}) => (
                  <button key={id} aria-pressed={dayNightMode === id} onClick={() => setDayNightMode(id)}>{label}</button>
                ))}
              </div>
            </div>
            <div className="settings-row" role="group" aria-label="全城气象">
              <span><CloudSun />气象</span>
              <div className="settings-choices">
                {WEATHER.map(({id, label, title}) => (
                  <button key={id} title={title} aria-pressed={weather.id === id && !!city}
                    disabled={busy || !snapshot} onClick={() => updateWorld(id)}>{label}</button>
                ))}
              </div>
            </div>
            <div className="settings-toggles">
              <button role="switch" aria-checked={showLabels} title="地标与居民名牌 (L)"
                onClick={() => setShowLabels(!showLabels)}><Tag />显示名牌</button>
              <button role="switch" aria-checked={voiceEnabled} onClick={() => {
                setVoiceEnabled(!voiceEnabled);
                if (!voiceEnabled) speakCyberVoice("EdenOS 空间语音播报已开启");
              }}>{voiceEnabled ? <Volume2 /> : <VolumeX />}语音播报</button>
            </div>
          </section>

          <section className="settings-section" aria-label="世界演进">
            <div className="settings-row" role="group" aria-label="演进速度">
              <span><Globe2 />演进</span>
              <div className="settings-choices">
                {SPEEDS.map(({value, label, title, Icon}) => (
                  <button key={value} title={title} aria-pressed={simSpeed === value}
                    onClick={() => setSimSpeed(value)}><Icon size={13} />{label}</button>
                ))}
              </div>
            </div>
            <div className="settings-actions">
              <button disabled={busy || !snapshot} onClick={() => updateWorld("expand")}>
                <Compass />开拓 ({snapshot?.mapSectors?.length ?? 0})
              </button>
              <button className="settings-tick" disabled={busy || !snapshot} onClick={() => updateWorld("tick")}>
                <StepForward />推演一回合
              </button>
            </div>
            {busy && <div className="settings-progress" role="status"><Loader2 className="spin-icon" />{busyLabel ?? "同步中"}</div>}
          </section>
          <button className="settings-home" onClick={returnToTitle}><House />返回主菜单</button>
        </div>
      </div>
    </dialog>
  );
}
