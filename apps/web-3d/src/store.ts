import {savedQuality,type RenderQuality} from "./renderQuality";
import type {Visitor} from "./scene/coastMotion";
import {animalPlaces} from "./scene/anime/wildPlaces";
import type {WestShot,RidingShot} from "./scene/bayCamera";
import type {TennisCamera} from "./scene/tennis/broadcast";
import type { EnterableInteriorSpec } from "./scene/worldPhysics";
import { create } from "zustand";
import type { MemoryItem, SoulCommitEntry, WorldSnapshot } from "@eden/shared";

export type LeftTab = "events" | "bounties" | "market" | "moments" | "vc" | "citizens";
export type DayNightMode = "auto" | "day" | "sunset" | "night";
export type CameraMode = "orbit" | "first_person" | "follow" | "tour";
export const SCENIC_VIEWS={
  tennis:"希望网球场",metro:"西湾列车",west:"西湾长堤",canal:"运河游船",city:"云顶露台",
  whales:"远海观鲸",deep:"与鲸同游",reef:"珊瑚鱼群",gulls:"海鸥逐浪",fishing:"随船出海",quay:"码头装卸",shore:"沿海散步",...animalPlaces
} as const;
export type ScenicView=keyof typeof SCENIC_VIEWS;
export const scenicKeys=Object.keys(SCENIC_VIEWS) as ScenicView[];
export type CameraPresetId =
  | "overview"
  | "downtown"
  | "beach"
  | "countryside"
  | "harbor"
  | "mountains"
  | "islands"
  | "bridge";
export type ActiveModal = null | "settings" | "tasks" | "family" | "sociology" | "city_hall" | "workshop" | "careers" | "avatar";
export type SimSpeed = 0 | 1 | 2;
export type ToastTone = "info" | "success" | "warn" | "error";
export type GamePhase = "booting" | "title" | "entering" | "playing";
export type WorldEntryMode =
  | { kind: "overview" }
  | { kind: "countryside" }
  | { kind: "first_person" }
  | { kind: "follow"; agentId: string };

export interface ToastItem {
  id: string;
  message: string;
  tone: ToastTone;
  createdAt: number;
}

export interface PlayerPose {
  x: number;
  y: number;
  z: number;
  yaw: number;
  footY?: number;
}

export interface CameraFlyTarget {
  pos: [number, number, number];
  target: [number, number, number];
  label?: string;
}

export const CAMERA_PRESETS: Record<
  CameraPresetId,
  { label: string; shortLabel: string; shortcut: string; pos: [number, number, number]; target: [number, number, number] }
> = {
  overview: { label: "开放世界全景", shortLabel: "全景", shortcut: "1", pos: [49,23.5,106], target: [-7,17,-4] },
  downtown: { label: "都市 CBD", shortLabel: "CBD", shortcut: "2", pos: [-8, 9.2, 8], target: [1, 8, -19] },
  beach: { label: "星湾海滩", shortLabel: "海滩", shortcut: "3", pos: [-22, 5.25, 72], target: [5, 5.6, 44] },
  countryside: { label: "东境风车谷", shortLabel: "农庄", shortcut: "4", pos: [21, 9.6, 23], target: [35, 2.1, 11.5] },
  harbor: { label: "跨海港口", shortLabel: "港口", shortcut: "5", pos: [-72, 16, 69], target: [-51, 6.7, 37] },
  mountains: { label: "北境翡翠山脉", shortLabel: "山脉", shortcut: "6", pos: [23, 33, -101], target: [-8, 29, -203] },
  islands: { label: "南洋灯塔群岛", shortLabel: "群岛", shortcut: "7", pos: [-58, 18, 132], target: [6, 17.4, 188] },
  bridge: { label: "西岸跨海大桥", shortLabel: "大桥", shortcut: "8", pos: [-86, 19, 106], target: [-143, 16, 18] },
};

function inferToastTone(message: string): ToastTone {
  if (/失败|拒绝|不足|不能|未满足|错误|Error/i.test(message)) return "error";
  if (/成功|放款|通过|丰收|落成|复活|喜讯|完成|收藏|开启|注资/i.test(message)) return "success";
  if (/退单|离婚|起诉|警告|台风|休眠/i.test(message)) return "warn";
  return "info";
}

interface EdenUIStore {
  gamePhase: GamePhase;
  pendingEntryMode: WorldEntryMode;
  snapshot: WorldSnapshot | null;
  wsConnected: boolean;
  myAvatarId: string | null;
  selectedAgentId: string | null;
  leftDrawerOpen: boolean;
  cameraMode: CameraMode;
  portraitView: boolean;
  routeView:boolean;
  toggleRoute:()=>void;
  togglePortrait: () => void;
  scenicView: ScenicView;
  directed:boolean;
  toggleDirector:()=>void;
  westCamera:WestShot;
  canalCamera:RidingShot;
  setWestCamera:(shot:WestShot)=>void;
  setCanalCamera:(shot:RidingShot)=>void;
  tennisCamera:TennisCamera;
  beachCamera?:Visitor;
  setBeachCamera:(person?:Visitor)=>void;
  setTennisCamera:(camera:TennisCamera)=>void;
  cameraPreset: CameraPresetId;
  cameraFlyTarget: CameraFlyTarget | null;
  cameraFlyNonce: number;
  pointerLocked: boolean;
  playerPose: PlayerPose;
  leftTab: LeftTab;
  quality: RenderQuality;
  setQuality: (quality:RenderQuality)=>void;
  dayNightMode: DayNightMode;
  showLabels: boolean;
  activeModal: ActiveModal;
  commandPaletteOpen: boolean;
  simSpeed: SimSpeed;
  voiceEnabled: boolean;
  toasts: ToastItem[];
  busy: boolean;
  busyLabel: string | null;
  agentMemories: MemoryItem[];
  soulMarkdown: string | null;
  soulCommits: SoulCommitEntry[];

  setGamePhase: (phase: GamePhase) => void;
  enterWorld: (mode?: WorldEntryMode) => void;
  returnToTitle: () => void;
  setSnapshot: (snapshot: WorldSnapshot) => void;
  setWsConnected: (connected: boolean) => void;
  setMyAvatarId: (avatarId: string | null) => void;
  selectAgent: (agentId: string | null, follow?: boolean) => void;
  setLeftDrawerOpen: (open: boolean) => void;
  setCameraMode: (mode: CameraMode) => void;
  flyToPreset: (preset: CameraPresetId) => void;
  takeTour: (view:ScenicView)=>void;
  visitRoom: (room:EnterableInteriorSpec)=>void;
  flyToPoint: (x: number, z: number, label?: string, height?: number) => void;
  setPointerLocked: (locked: boolean) => void;
  setPlayerPose: (pose: PlayerPose) => void;
  setLeftTab: (tab: LeftTab) => void;
  setDayNightMode: (mode: DayNightMode) => void;
  setShowLabels: (show: boolean) => void;
  setActiveModal: (modal: ActiveModal) => void;
  setCommandPaletteOpen: (open: boolean) => void;
  setSimSpeed: (speed: SimSpeed) => void;
  setVoiceEnabled: (enabled: boolean) => void;
  pushToast: (msg: string, tone?: ToastTone) => void;
  dismissToast: (id: string) => void;
  setToast: (msg: string | null, tone?: ToastTone) => void;
  setBusy: (busy: boolean, label?: string | null) => void;
  setAgentMemories: (items: MemoryItem[]) => void;
  setSoulData: (md: string | null, commits: SoulCommitEntry[]) => void;
  closeTopOverlay: () => void;
}

export const useEdenStore = create<EdenUIStore>((set,get) => ({
  gamePhase: "booting",
  pendingEntryMode: { kind: "overview" },
  snapshot: null,
  wsConnected: false,
  myAvatarId: typeof window !== "undefined" ? window.localStorage.getItem("eden_my_avatar_id") : null,
  selectedAgentId: null,
  leftDrawerOpen: false,
  cameraMode: "orbit",
  portraitView: false,
  routeView:false,
  scenicView:"whales",
  directed:false,
  toggleDirector:()=>set(s=>({directed:!s.directed,cameraFlyNonce:s.cameraFlyNonce+1})),
  westCamera:"auto",canalCamera:"auto",
  setWestCamera:westCamera=>set({westCamera}),setCanalCamera:canalCamera=>set({canalCamera}),
  tennisCamera:"director",
  setBeachCamera:beachCamera=>set(s=>({beachCamera,directed:false,cameraFlyNonce:s.cameraFlyNonce+1})),
  setTennisCamera:tennisCamera=>set(s=>({tennisCamera,directed:false,cameraFlyNonce:s.cameraFlyNonce+1})),
  cameraPreset: "overview",
  cameraFlyTarget: null,
  cameraFlyNonce: 0,
  pointerLocked: false,
  playerPose: { x: 0, y: 1.72, z: 22, yaw: 0 },
  leftTab: "events",
  quality:savedQuality(),
  setQuality:(quality)=>{
    set({quality});
    try{window.localStorage.setItem("eden_render_quality",quality)}catch{/* Retain the session setting. */}
  },
  dayNightMode: "day",
  showLabels: false,
  activeModal: null,
  commandPaletteOpen: false,
  simSpeed: 1,
  voiceEnabled: false,
  toasts: [],
  busy: false,
  busyLabel: null,
  agentMemories: [],
  soulMarkdown: null,
  soulCommits: [],

  setGamePhase: (gamePhase) => set({ gamePhase }),
  enterWorld: (mode = { kind: "overview" }) =>
    set((state) => {
      if (mode.kind === "countryside") {
        const preset = CAMERA_PRESETS.countryside;
        return {
          gamePhase: "entering",
          pendingEntryMode: mode,
          cameraMode: "orbit",
          cameraPreset: "countryside",
          cameraFlyTarget: { pos: preset.pos, target: preset.target, label: preset.label },
          cameraFlyNonce: state.cameraFlyNonce + 1,
          activeModal: null,
          commandPaletteOpen: false,
        };
      }
      if (mode.kind === "follow") {
        return {
          gamePhase: "entering",
          pendingEntryMode: mode,
          selectedAgentId: mode.agentId,
          cameraMode: "follow",
          portraitView: false,
          cameraFlyTarget: null,
          activeModal: null,
          commandPaletteOpen: false,
        };
      }
      if (mode.kind === "first_person") {
        return {
          gamePhase: "entering",
          pendingEntryMode: mode,
          selectedAgentId: null,
          leftDrawerOpen: false,
          cameraMode: "orbit",
          cameraFlyTarget: { pos: [0, 2.2, 24], target: [0, 1.8, 12], label: "街头降落" },
          cameraFlyNonce: state.cameraFlyNonce + 1,
          playerPose: { x: 0, y: 1.72, z: 22, yaw: 0 },
          activeModal: null,
          commandPaletteOpen: false,
        };
      }
      const preset = CAMERA_PRESETS.overview;
      return {
        gamePhase: "entering",
        pendingEntryMode: mode,
        cameraMode: "orbit",
        cameraPreset: "overview",
        cameraFlyTarget: { pos: preset.pos, target: preset.target, label: preset.label },
        cameraFlyNonce: state.cameraFlyNonce + 1,
        activeModal: null,
        commandPaletteOpen: false,
      };
    }),
  returnToTitle: () =>
    set({
      gamePhase: "title",
      cameraMode: "orbit",
      pointerLocked: false,
      activeModal: null,
      commandPaletteOpen: false,
      leftDrawerOpen: false,
      selectedAgentId: null,
    }),
  setSnapshot: (snapshot) => {
    if(!snapshot?.stats||!Array.isArray(snapshot.agents))return;
    const previous=get().snapshot;
    if(previous && previous.timestamp>snapshot.timestamp)return;
    // Older workers sent the full roster in registration order without explicit numbers.
    const agents = snapshot.agents.some(a=>a.citizenNumber===undefined)
      ? snapshot.agents.map((a,index)=>({...a,citizenNumber:a.citizenNumber??index+1})) : snapshot.agents;
    const {myAvatarId, cameraMode, selectedAgentId}=get();
    // A stale binding must never turn an autonomous resident into the player.
    const invalid=myAvatarId && agents.some(a=>a.id===myAvatarId && !a.traits.isHumanAvatar);
    // Release follow camera gracefully if the followed elder just ascended to the Hall of Ancestors.
    const followedAscended =
      cameraMode === "follow" &&
      Boolean(selectedAgentId) &&
      agents.some((a) => a.id === selectedAgentId && a.status === "ascended");
    set({
      snapshot:agents===snapshot.agents?snapshot:{...snapshot,agents},
      myAvatarId:invalid?null:myAvatarId,
      ...(followedAscended ? { cameraMode: "orbit" as const } : {}),
    });
  },
  setWsConnected: (wsConnected) => set({ wsConnected }),
  setMyAvatarId: (myAvatarId) => {
    if (typeof window !== "undefined") {
      if (myAvatarId) window.localStorage.setItem("eden_my_avatar_id", myAvatarId);
      else window.localStorage.removeItem("eden_my_avatar_id");
    }
    set({ myAvatarId });
  },
  selectAgent: (selectedAgentId, follow = false) =>
    set((state) => {
      const isNarrow = typeof window !== "undefined" && window.innerWidth <= 820;
      const targetAscended =
        Boolean(selectedAgentId) &&
        Boolean(state.snapshot?.agents.some((a) => a.id === selectedAgentId && a.status === "ascended"));
      const canFollow = Boolean(selectedAgentId) && follow && !targetAscended;
      return {
        selectedAgentId,
        routeView:false,
        portraitView:!!selectedAgentId && state.cameraMode==="follow" && state.portraitView,
        leftDrawerOpen: isNarrow && selectedAgentId ? false : state.leftDrawerOpen,
        cameraMode:
          state.cameraMode === "first_person"
            ? "first_person"
            : canFollow
              ? "follow"
              : state.cameraMode === "follow" && (!selectedAgentId || targetAscended)
                ? "orbit"
                : state.cameraMode,
      };
    }),
  setLeftDrawerOpen: (leftDrawerOpen) =>
    set((state) => {
      const isNarrow = typeof window !== "undefined" && window.innerWidth <= 820;
      return {
        leftDrawerOpen,
        selectedAgentId: isNarrow && leftDrawerOpen ? null : state.selectedAgentId,
      };
    }),
  toggleRoute:()=>set(state=>state.selectedAgentId?{
    cameraMode:"follow",routeView:!state.routeView,portraitView:false,pointerLocked:false,leftDrawerOpen:false
  }:{}),
  togglePortrait: () => set(state => state.selectedAgentId ? {
    routeView:false,
    cameraMode:"follow",portraitView:state.cameraMode!=="follow"||!state.portraitView,
    pointerLocked:false,leftDrawerOpen:false,
  } : state),
  setCameraMode: (cameraMode) => set({ cameraMode, routeView:false, portraitView:false, pointerLocked: false }),
  takeTour: (scenicView)=>set(s=>({
    directed:false,tennisCamera:"director",beachCamera:undefined,cameraFlyNonce:s.cameraFlyNonce+1,
    routeView:false,scenicView,cameraMode:"tour",portraitView:false,pointerLocked:false,leftDrawerOpen:false,
    selectedAgentId:null,cameraFlyTarget:null,commandPaletteOpen:false,activeModal:null,
  })),
  flyToPreset: (cameraPreset) =>
    set((state) => {
      const preset = CAMERA_PRESETS[cameraPreset];
      return {
        cameraMode: "orbit",
        cameraPreset,routeView:false,
        cameraFlyTarget: { pos: preset.pos, target: preset.target, label: preset.label },
        cameraFlyNonce: state.cameraFlyNonce + 1,
      };
    }),
  visitRoom: (room)=>set(state=>({
    selectedAgentId:null,
    cameraMode:"orbit",
    cameraFlyTarget:{
      pos:[room.cx+.16,1.71,room.cz+room.d*.5+.29],
      target:[room.cx,1.54,room.cz-1.54],
      label:room.zhName,
    },
    cameraFlyNonce:state.cameraFlyNonce+1,
    playerPose:{x:room.doorPos[0],y:1.72,z:room.doorPos[1],yaw:0},
  })),
  flyToPoint: (x, z, label, height = 10) =>
    set((state) => ({
      cameraMode: "orbit",
      cameraFlyTarget: {
        pos: [x + 12, height, z + 15],
        target: [x, 1.8, z],
        label,
      },
      cameraFlyNonce: state.cameraFlyNonce + 1,
    })),
  setPointerLocked: (pointerLocked) => set({ pointerLocked }),
  setPlayerPose: (playerPose) => set({ playerPose }),
  setLeftTab: (leftTab) =>
    set((state) => {
      const isNarrow = typeof window !== "undefined" && window.innerWidth <= 820;
      return {
        leftTab,
        leftDrawerOpen: true,
        selectedAgentId: isNarrow ? null : state.selectedAgentId,
      };
    }),
  setDayNightMode: (dayNightMode) => set({ dayNightMode }),
  setShowLabels: (showLabels) => set({ showLabels }),
  setActiveModal: (activeModal) =>
    set((state) => {
      const isNarrow = typeof window !== "undefined" && window.innerWidth <= 820;
      return {
        activeModal,
        commandPaletteOpen: false,
        leftDrawerOpen: isNarrow && activeModal && activeModal !== "tasks" ? false : state.leftDrawerOpen,
      };
    }),
  setCommandPaletteOpen: (commandPaletteOpen) => set((state) => ({
    commandPaletteOpen,
    activeModal: commandPaletteOpen && (state.activeModal === "settings" || state.activeModal === "tasks") ? null : state.activeModal,
  })),
  setSimSpeed: (simSpeed) => set({ simSpeed }),
  setVoiceEnabled: (voiceEnabled) => set({ voiceEnabled }),
  pushToast: (msg, tone) =>
    set((state) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const nextItem: ToastItem = {
        id,
        message: msg,
        tone: tone ?? inferToastTone(msg),
        createdAt: Date.now(),
      };
      return { toasts: [...state.toasts.slice(-2), nextItem] };
    }),
  dismissToast: (id) =>
    set((state) => ({
      toasts: state.toasts.filter((t) => t.id !== id),
    })),
  setToast: (msg, tone) =>
    set((state) => {
      if (!msg) return { toasts: [] };
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const nextItem: ToastItem = {
        id,
        message: msg,
        tone: tone ?? inferToastTone(msg),
        createdAt: Date.now(),
      };
      return { toasts: [...state.toasts.slice(-2), nextItem] };
    }),
  setBusy: (busy, label = null) => set({ busy, busyLabel: busy ? label : null }),
  setAgentMemories: (agentMemories) => set({ agentMemories }),
  setSoulData: (soulMarkdown, soulCommits) => set({ soulMarkdown, soulCommits }),
  closeTopOverlay: () =>
    set((state) => {
      if (state.commandPaletteOpen) return { commandPaletteOpen: false };
      if (state.activeModal) return { activeModal: null };
      if (state.cameraMode === "first_person") return { cameraMode: "orbit", pointerLocked: false };
      if(state.cameraMode==="tour")return {cameraMode:"orbit",cameraPreset:"overview",cameraFlyTarget:null};
      if (state.selectedAgentId) {
        return {
          selectedAgentId: null,
          cameraMode: state.cameraMode === "follow" ? "orbit" : state.cameraMode,
        };
      }
      if (state.leftDrawerOpen) return { leftDrawerOpen: false };
      return state;
    }),
}));

export function speakCyberVoice(text: string, pitch = 1.05): void {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
  try {
    const synth = window.speechSynthesis;
    if (synth.speaking) synth.cancel();
    const clean = text.replace(/[【】\[\]「」🔥💎⚡💕💍💔⚖️🏛️🧘🌦️🧬💼💬🌐⏩🌱🌾🧶🏗️👁️🔋]/g, " ").trim();
    if (!clean) return;
    const utter = new SpeechSynthesisUtterance(clean.slice(0, 140));
    utter.lang = "zh-CN";
    utter.rate = 1.06;
    utter.pitch = pitch;
    const voices = synth.getVoices();
    const zhVoice = voices.find((v) => v.lang.toLowerCase().startsWith("zh"));
    if (zhVoice) utter.voice = zhVoice;
    synth.speak(utter);
  } catch {
    // Ignore browser speech synthesis restriction
  }
}

export async function apiRequest<T>(path: string, init?: RequestInit): Promise<T> {
  const resp = await fetch(path, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
  });

  const text = await resp.text();
  let data: unknown = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      if (!resp.ok) {
        throw new Error(`HTTP ${resp.status}: ${text.slice(0, 120)}`);
      }
      throw new Error("服务器返回了无效的 JSON 响应");
    }
  }

  if (!resp.ok) {
    const errObj = data as { error?: unknown } | null;
    const msg =
      typeof errObj?.error === "string"
        ? errObj.error
        : errObj?.error
          ? JSON.stringify(errObj.error).slice(0, 140)
          : `HTTP ${resp.status}`;
    throw new Error(msg);
  }
  return data as T;
}
