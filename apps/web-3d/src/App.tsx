import {parseGuest} from "./scene/shoreStroll";
import {CoastMap} from "./components/CoastMap";
import {lazy,Suspense,useCallback,useEffect,useRef,useState,type ReactNode} from "react";
import type { WorldSnapshot } from "@eden/shared";
import { apiRequest, speakCyberVoice, useEdenStore, scenicKeys, type CameraPresetId } from "./store";
import { AnimeCanvas } from "./scene/anime/AnimeCanvas";
import { TaskMenu } from "./components/TaskMenu";
import { WorldSettings } from "./components/WorldSettings";
import { BottomDock } from "./components/BottomDock";
import { FirstPersonHUD } from "./components/FirstPersonHUD";
import { CommandPalette } from "./components/CommandPalette";
import { ToastStack } from "./components/ToastStack";
import { GameLauncherOverlay } from "./components/GameLauncherOverlay";

const LeftDrawer=lazy(()=>import("./components/LeftDrawer").then(m=>({default:m.LeftDrawer})));
const AgentInspector=lazy(()=>import("./components/AgentInspector").then(m=>({default:m.AgentInspector})));
const FamilyTreeModal=lazy(()=>import("./components/FamilyTreeModal").then(m=>({default:m.FamilyTreeModal})));
const SociologyDashboardModal=lazy(()=>import("./components/SociologyDashboardModal").then(m=>({default:m.SociologyDashboardModal})));
const CityHallModal=lazy(()=>import("./components/CityHallModal").then(m=>({default:m.CityHallModal})));
const LifeWorkshopModal=lazy(()=>import("./components/LifeWorkshopModal").then(m=>({default:m.LifeWorkshopModal})));
const HumanAvatarModal=lazy(()=>import("./components/HumanAvatarModal").then(m=>({default:m.HumanAvatarModal})));

// Exclude inactive panels from initial paint, but keep a panel mounted
// after its first visit so closing it cannot discard a draft or filter.
function Deferred({open,children}:{open:boolean;children:ReactNode}){
  const [visited,remember]=useState(open);
  useEffect(()=>{if(open)remember(true)},[open]);
  if(!open&&!visited)return null;
  return <Suspense fallback={open?<div role="status" className="world-retry">正在打开…</div>:null}>
    {children}
  </Suspense>;
}

const PRESET_SHORTCUTS: Record<string, CameraPresetId> = {
  Digit1: "overview",
  Digit2: "downtown",
  Digit3: "beach",
  Digit4: "countryside",
  Digit5: "harbor",
  Digit6: "mountains",
  Digit7: "islands",
  Digit8: "bridge",
};

export function App() {
  const [sceneReady,setSceneReady]=useState(false);
  const [cleanView,setCleanView]=useState(false);
  const markReady=useCallback(()=>setSceneReady(true),[]);
  const gamePhase = useEdenStore((s) => s.gamePhase);
  const snapshot = useEdenStore((s) => s.snapshot);
  const wsConnected = useEdenStore((s) => s.wsConnected);
  const setSnapshot = useEdenStore((s) => s.setSnapshot);
  const setWsConnected = useEdenStore((s) => s.setWsConnected);
  const drawerOpen=useEdenStore(s=>s.leftDrawerOpen);
  const inspecting=useEdenStore(s=>!!s.selectedAgentId);
  const activeModal = useEdenStore((s) => s.activeModal);
  const setActiveModal = useEdenStore((s) => s.setActiveModal);
  const simSpeed = useEdenStore((s) => s.simSpeed);
  const voiceEnabled = useEdenStore((s) => s.voiceEnabled);
  const cameraMode = useEdenStore((s) => s.cameraMode);
  const isObserverFps = cameraMode === "first_person";
  const lastSpokenNewsId = useRef<string | null>(null);

  // WebSocket real-time subscription + adaptive fallback polling
  useEffect(() => {
    let active = true;
    let ws: WebSocket | null = null;
    let reconnectTimer: number | null = null;

    const loadInitial = async () => {
      try {
        const snap = await apiRequest<WorldSnapshot>("/api/world/snapshot");
        if (active) setSnapshot(snap);
      } catch {
        // Retry via WS or fallback interval
      }
    };

    const connectWs = () => {
      if (!active) return;
      const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
      const wsUrl = `${proto}//${window.location.host}/ws/world`;
      try {
        ws = new WebSocket(wsUrl);
        ws.onopen = () => {
          if (active) setWsConnected(true);
        };
        ws.onmessage = (event) => {
          try {
            const msg = JSON.parse(event.data) as { type: string; payload?: WorldSnapshot };
            if (msg.type === "snapshot" && msg.payload && active) {
              setSnapshot(msg.payload);
            }
          } catch {
            // Ignore malformed messages
          }
        };
        ws.onclose = () => {
          if (active) {
            setWsConnected(false);
            reconnectTimer = window.setTimeout(connectWs, 3500);
          }
        };
        ws.onerror = () => {
          ws?.close();
        };
      } catch {
        setWsConnected(false);
      }
    };

    loadInitial();
    connectWs();

    return () => {
      active = false;
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      ws?.close();
    };
  }, [setSnapshot, setWsConnected]);

  // Adaptive polling: slow 30s heartbeat when WS is healthy, faster 8s when disconnected
  useEffect(() => {
    let active = true;
    const intervalMs = wsConnected && useEdenStore.getState().snapshot ? 30_000 : 8_000;
    const pollTimer = window.setInterval(async () => {
      try {
        const snap = await apiRequest<WorldSnapshot>("/api/world/snapshot");
        if (active) setSnapshot(snap);
      } catch {
        // Ignore transient network hiccup
      }
    }, intervalMs);
    return () => {
      active = false;
      window.clearInterval(pollTimer);
    };
  }, [wsConnected, setSnapshot]);

  // Sims-style auto-simulation playback engine (simSpeed: 0=paused, 1=18s, 2=9s)
  useEffect(() => {
    if (simSpeed === 0 || gamePhase !== "playing") return;
    let active = true;
    let advancing=false;
    const intervalMs = simSpeed === 2 ? 9_000 : 18_000;
    const timer = window.setInterval(async () => {
      const state = useEdenStore.getState();
      if (state.busy || advancing || !state.snapshot) return;
      advancing=true;
      try {
        const res = await apiRequest<{ snapshot: WorldSnapshot }>("/api/world/tick", { method: "POST" });
        if (active && res.snapshot) {
          setSnapshot(res.snapshot);
        }
      } catch {
        // A future heartbeat will reconcile the world after a lost response.
      }finally{advancing=false;}
    }, intervalMs);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [simSpeed, gamePhase, setSnapshot]);

  const view=useEdenStore(s=>s.scenicView);
  const guest=useEdenStore(s=>s.beachCamera);
  const initialTour=useRef(true);
  useEffect(()=>{
    if(gamePhase!=="playing"||!initialTour.current)return;
    initialTour.current=false;
    const params=new URLSearchParams(window.location.search);
    const query=params.get("view");
    const view=scenicKeys.find(id=>id===query);
    if(view)useEdenStore.getState().takeTour(view);
    if(view==="shore")useEdenStore.getState().setBeachCamera(parseGuest(params.get("guest")));
  },[gamePhase]);

  useEffect(()=>{
    if(gamePhase!=="playing"||initialTour.current)return;
    const url=new URL(window.location.href);
    if(cameraMode==="tour")url.searchParams.set("view",view);
    else if(scenicKeys.some(key=>key===url.searchParams.get("view")))url.searchParams.delete("view");
    if(cameraMode==="tour"&&view==="shore"&&guest)url.searchParams.set("guest",guest);
    else if(parseGuest(url.searchParams.get("guest")))url.searchParams.delete("guest");
    if(url.href!==window.location.href)window.history.replaceState(window.history.state,"",url);
  },[gamePhase,cameraMode,view,guest]);

  // Global Industrial Keyboard Shortcuts (⌘K / Esc / 1-5 Camera Presets / L Labels)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (useEdenStore.getState().gamePhase !== "playing") return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        setCleanView(false);
        e.preventDefault();
        const cur = useEdenStore.getState().commandPaletteOpen;
        useEdenStore.getState().setCommandPaletteOpen(!cur);
        return;
      }

      if (e.key === "Escape") {
        if(cleanView){setCleanView(false);return;}
        useEdenStore.getState().closeTopOverlay();
        return;
      }

      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      const state = useEdenStore.getState();
      if(e.ctrlKey||e.altKey||e.metaKey||state.commandPaletteOpen||state.activeModal)return;
      if(e.code==="KeyH"&&!e.repeat){
        setCleanView(v=>!v);
        return;
      }
      if(state.cameraMode==="first_person")return;

      if(e.code==="Digit9"||e.code==="Digit0"){
        state.takeTour(e.code==="Digit9"?"whales":"reef");
        return;
      }
      const preset = PRESET_SHORTCUTS[e.code];
      if (preset) {
        state.flyToPreset(preset);
        return;
      }
      if (e.code === "KeyL") {
        state.setShowLabels(!state.showLabels);
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [cleanView]);

  // Spatial Voice News Broadcast
  useEffect(() => {
    const latestNews = snapshot?.newsArticles?.[0];
    if (!latestNews) return;
    if (lastSpokenNewsId.current === null) {
      lastSpokenNewsId.current = latestNews.id;
      return;
    }
    if (latestNews.id !== lastSpokenNewsId.current) {
      lastSpokenNewsId.current = latestNews.id;
      if (voiceEnabled) {
        speakCyberVoice(`Eden 晨报快讯：${latestNews.headline}`);
      }
    }
  }, [snapshot?.newsArticles, voiceEnabled]);

  const isPlaying = gamePhase === "playing";

  return (
    <div className={cleanView?"eden-clean":undefined} style={{ width: "100vw", height: "100dvh", position: "relative", overflow: "hidden" }}>
      <AnimeCanvas onReady={markReady} cleanView={cleanView} />

      <GameLauncherOverlay sceneReady={sceneReady} />
      {isPlaying&&!snapshot&&<div className="world-retry" role="status">城市预览 · 正在重连居民服务</div>}

      {isPlaying && !cleanView && !isObserverFps && (
        <div className="world-tools">
          <WorldSettings />
          {snapshot && <TaskMenu />}
        </div>
      )}
      {isPlaying&&!cleanView&&!isObserverFps&&<CoastMap/>}
      {isPlaying && !isObserverFps && <Deferred open={drawerOpen}><LeftDrawer /></Deferred>}
      {isPlaying && !isObserverFps && <Deferred open={inspecting}><AgentInspector /></Deferred>}
      {isPlaying && snapshot && !isObserverFps && <BottomDock />}

      {isPlaying && <FirstPersonHUD />}
      {isPlaying && <CommandPalette />}

      {isPlaying && (
        <>
          <Deferred open={activeModal==="family"}>
            <FamilyTreeModal open={activeModal === "family"} onClose={() => setActiveModal(null)} />
          </Deferred>
          <Deferred open={activeModal==="sociology"}>
            <SociologyDashboardModal open={activeModal === "sociology"} onClose={() => setActiveModal(null)} />
          </Deferred>
          <Deferred open={activeModal==="city_hall"}>
            <CityHallModal open={activeModal === "city_hall"} onClose={() => setActiveModal(null)} />
          </Deferred>
          <Deferred open={activeModal==="workshop"||activeModal==="careers"}>
            <LifeWorkshopModal key={activeModal==="careers"?"career":"workshop"} open={activeModal === "workshop" || activeModal==="careers"} onClose={() => setActiveModal(null)} />
          </Deferred>
          <Deferred open={activeModal==="avatar"}>
            <HumanAvatarModal open={activeModal === "avatar"} onClose={() => setActiveModal(null)} />
          </Deferred>
        </>
      )}

      <ToastStack />
    </div>
  );
}
