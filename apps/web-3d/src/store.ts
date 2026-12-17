import { create } from "zustand";
import type { MemoryItem, WorldSnapshot } from "@eden/shared";

export type LeftTab = "events" | "bounties" | "market" | "lineage";

interface EdenUIStore {
  snapshot: WorldSnapshot | null;
  wsConnected: boolean;
  selectedAgentId: string | null;
  followCamera: boolean;
  leftTab: LeftTab;
  toast: string | null;
  busy: boolean;
  agentMemories: MemoryItem[];
  soulMarkdown: string | null;
  setSnapshot: (snapshot: WorldSnapshot) => void;
  setWsConnected: (connected: boolean) => void;
  selectAgent: (agentId: string | null, follow?: boolean) => void;
  setFollowCamera: (follow: boolean) => void;
  setLeftTab: (tab: LeftTab) => void;
  setToast: (msg: string | null) => void;
  setBusy: (busy: boolean) => void;
  setAgentMemories: (items: MemoryItem[]) => void;
  setSoulMarkdown: (md: string | null) => void;
}

export const useEdenStore = create<EdenUIStore>((set) => ({
  snapshot: null,
  wsConnected: false,
  selectedAgentId: "agent-nova",
  followCamera: false,
  leftTab: "events",
  toast: null,
  busy: false,
  agentMemories: [],
  soulMarkdown: null,
  setSnapshot: (snapshot) => set({ snapshot }),
  setWsConnected: (wsConnected) => set({ wsConnected }),
  selectAgent: (selectedAgentId, follow = false) =>
    set({ selectedAgentId, followCamera: selectedAgentId ? follow : false }),
  setFollowCamera: (followCamera) => set({ followCamera }),
  setLeftTab: (leftTab) => set({ leftTab }),
  setToast: (toast) => set({ toast }),
  setBusy: (busy) => set({ busy }),
  setAgentMemories: (agentMemories) => set({ agentMemories }),
  setSoulMarkdown: (soulMarkdown) => set({ soulMarkdown }),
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
