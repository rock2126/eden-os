import { create } from "zustand";
import type { MemoryItem, SoulCommitEntry, WorldSnapshot } from "@eden/shared";

export type LeftTab = "events" | "bounties" | "market" | "moments" | "vc" | "lineage";
export type DayNightMode = "auto" | "day" | "sunset" | "night";
export type CameraMode = "orbit" | "first_person" | "follow";

export interface PlayerPose {
  x: number;
  y: number;
  z: number;
  yaw: number;
}

interface EdenUIStore {
  snapshot: WorldSnapshot | null;
  wsConnected: boolean;
  selectedAgentId: string | null;
  cameraMode: CameraMode;
  pointerLocked: boolean;
  playerPose: PlayerPose;
  nearbyAgentId: string | null;
  leftTab: LeftTab;
  dayNightMode: DayNightMode;
  showFamilyTree: boolean;
  showSociology: boolean;
  toast: string | null;
  busy: boolean;
  agentMemories: MemoryItem[];
  soulMarkdown: string | null;
  soulCommits: SoulCommitEntry[];
  setSnapshot: (snapshot: WorldSnapshot) => void;
  setWsConnected: (connected: boolean) => void;
  selectAgent: (agentId: string | null, follow?: boolean) => void;
  setCameraMode: (mode: CameraMode) => void;
  setPointerLocked: (locked: boolean) => void;
  setPlayerPose: (pose: PlayerPose) => void;
  setNearbyAgentId: (agentId: string | null) => void;
  setLeftTab: (tab: LeftTab) => void;
  setDayNightMode: (mode: DayNightMode) => void;
  setShowFamilyTree: (open: boolean) => void;
  setShowSociology: (open: boolean) => void;
  setToast: (msg: string | null) => void;
  setBusy: (busy: boolean) => void;
  setAgentMemories: (items: MemoryItem[]) => void;
  setSoulData: (md: string | null, commits: SoulCommitEntry[]) => void;
}

export const useEdenStore = create<EdenUIStore>((set) => ({
  snapshot: null,
  wsConnected: false,
  selectedAgentId: "agent-nova",
  cameraMode: "orbit",
  pointerLocked: false,
  playerPose: { x: 0, y: 1.72, z: 16, yaw: 0 },
  nearbyAgentId: null,
  leftTab: "events",
  dayNightMode: "sunset",
  showFamilyTree: false,
  showSociology: false,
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
  setCameraMode: (cameraMode) => set({ cameraMode, pointerLocked: cameraMode === "first_person" ? false : false }),
  setPointerLocked: (pointerLocked) => set({ pointerLocked }),
  setPlayerPose: (playerPose) => set({ playerPose }),
  setNearbyAgentId: (nearbyAgentId) => set({ nearbyAgentId }),
  setLeftTab: (leftTab) => set({ leftTab }),
  setDayNightMode: (dayNightMode) => set({ dayNightMode }),
  setShowFamilyTree: (showFamilyTree) => set({ showFamilyTree }),
  setShowSociology: (showSociology) => set({ showSociology }),
  setToast: (toast) => set({ toast }),
  setBusy: (busy) => set({ busy }),
  setAgentMemories: (agentMemories) => set({ agentMemories }),
  setSoulData: (soulMarkdown, soulCommits) => set({ soulMarkdown, soulCommits }),
}));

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
