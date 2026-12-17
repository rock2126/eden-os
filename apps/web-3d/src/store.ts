import { create } from "zustand";
import type { MemoryItem, SoulCommitEntry, WorldSnapshot } from "@eden/shared";

export type LeftTab = "events" | "bounties" | "market" | "moments" | "vc" | "lineage";
export type DayNightMode = "auto" | "day" | "sunset" | "night";
export type CameraMode = "orbit" | "first_person" | "follow";
export type CameraPresetId = "overview" | "downtown" | "beach" | "countryside" | "harbor";

export interface PlayerPose {
  x: number;
  y: number;
  z: number;
  yaw: number;
}

export const CAMERA_PRESETS: Record<
  CameraPresetId,
  { label: string; pos: [number, number, number]; target: [number, number, number] }
> = {
  overview: { label: "全城鸟瞰", pos: [34, 34, 62], target: [2, 4, 2] },
  downtown: { label: "都市 CBD", pos: [-16, 22, 16], target: [-6, 10, -18] },
  beach: { label: "迈阿密海滩", pos: [14, 14, 52], target: [0, 3, 28] },
  countryside: { label: "东岸农村", pos: [52, 16, 26], target: [36, 2, 10] },
  harbor: { label: "跨海港口", pos: [-56, 18, 52], target: [-36, 4, 28] },
};

interface EdenUIStore {
  snapshot: WorldSnapshot | null;
  wsConnected: boolean;
  selectedAgentId: string | null;
  leftDrawerOpen: boolean;
  cameraMode: CameraMode;
  cameraPreset: CameraPresetId;
  cameraFlyNonce: number;
  pointerLocked: boolean;
  playerPose: PlayerPose;
  leftTab: LeftTab;
  dayNightMode: DayNightMode;
  showLabels: boolean;
  showFamilyTree: boolean;
  showSociology: boolean;
  showCityHall: boolean;
  showLifeWorkshop: boolean;
  voiceEnabled: boolean;
  toast: string | null;
  busy: boolean;
  agentMemories: MemoryItem[];
  soulMarkdown: string | null;
  soulCommits: SoulCommitEntry[];
  setSnapshot: (snapshot: WorldSnapshot) => void;
  setWsConnected: (connected: boolean) => void;
  selectAgent: (agentId: string | null, follow?: boolean) => void;
  setLeftDrawerOpen: (open: boolean) => void;
  setCameraMode: (mode: CameraMode) => void;
  flyToPreset: (preset: CameraPresetId) => void;
  setPointerLocked: (locked: boolean) => void;
  setPlayerPose: (pose: PlayerPose) => void;
  setLeftTab: (tab: LeftTab) => void;
  setDayNightMode: (mode: DayNightMode) => void;
  setShowLabels: (show: boolean) => void;
  setShowFamilyTree: (open: boolean) => void;
  setShowSociology: (open: boolean) => void;
  setShowCityHall: (open: boolean) => void;
  setShowLifeWorkshop: (open: boolean) => void;
  setVoiceEnabled: (enabled: boolean) => void;
  setToast: (msg: string | null) => void;
  setBusy: (busy: boolean) => void;
  setAgentMemories: (items: MemoryItem[]) => void;
  setSoulData: (md: string | null, commits: SoulCommitEntry[]) => void;
}

export const useEdenStore = create<EdenUIStore>((set) => ({
  snapshot: null,
  wsConnected: false,
  selectedAgentId: null, // Default closed so 95% of the screen is pure immersive 3D open world
  leftDrawerOpen: false, // Opened on demand via the bottom Dock
  cameraMode: "orbit",
  cameraPreset: "overview",
  cameraFlyNonce: 0,
  pointerLocked: false,
  playerPose: { x: 0, y: 1.72, z: 22, yaw: 0 },
  leftTab: "events",
  dayNightMode: "sunset",
  showLabels: false, // Clean uncluttered 3D world by default
  showFamilyTree: false,
  showSociology: false,
  showCityHall: false,
  showLifeWorkshop: false,
  voiceEnabled: false,
  toast: null,
  busy: false,
  agentMemories: [],
  soulMarkdown: null,
  soulCommits: [],
  setSnapshot: (snapshot) => set({ snapshot }),
  setWsConnected: (wsConnected) => set({ wsConnected }),
  selectAgent: (selectedAgentId, follow = false) =>
    set((state) => ({
      selectedAgentId,
      cameraMode:
        state.cameraMode === "first_person"
          ? "first_person"
          : selectedAgentId && follow
            ? "follow"
            : state.cameraMode === "follow" && !selectedAgentId
              ? "orbit"
              : state.cameraMode,
    })),
  setLeftDrawerOpen: (leftDrawerOpen) => set({ leftDrawerOpen }),
  setCameraMode: (cameraMode) => set({ cameraMode, pointerLocked: false }),
  flyToPreset: (cameraPreset) =>
    set((state) => ({
      cameraMode: "orbit",
      cameraPreset,
      cameraFlyNonce: state.cameraFlyNonce + 1,
    })),
  setPointerLocked: (pointerLocked) => set({ pointerLocked }),
  setPlayerPose: (playerPose) => set({ playerPose }),
  setLeftTab: (leftTab) => set({ leftTab, leftDrawerOpen: true }),
  setDayNightMode: (dayNightMode) => set({ dayNightMode }),
  setShowLabels: (showLabels) => set({ showLabels }),
  setShowFamilyTree: (showFamilyTree) => set({ showFamilyTree }),
  setShowSociology: (showSociology) => set({ showSociology }),
  setShowCityHall: (showCityHall) => set({ showCityHall }),
  setShowLifeWorkshop: (showLifeWorkshop) => set({ showLifeWorkshop }),
  setVoiceEnabled: (voiceEnabled) => set({ voiceEnabled }),
  setToast: (toast) => set({ toast }),
  setBusy: (busy) => set({ busy }),
  setAgentMemories: (agentMemories) => set({ agentMemories }),
  setSoulData: (soulMarkdown, soulCommits) => set({ soulMarkdown, soulCommits }),
}));

export function speakCyberVoice(text: string, pitch = 1.05): void {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
  try {
    const synth = window.speechSynthesis;
    if (synth.speaking) synth.cancel();
    const clean = text.replace(/[【】\[\]「」🔥💎⚡💕💍💔⚖️🏛️🧘🌦️🧬💼💬🌐⏩]/g, " ").trim();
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
  const data = await resp.json();
  if (!resp.ok) {
    throw new Error((data as { error?: string })?.error ?? `HTTP ${resp.status}`);
  }
  return data as T;
}
