import { useEffect } from "react";
import type { WorldSnapshot } from "@eden/shared";
import { apiRequest, useEdenStore } from "./store";
import { EdenWorldCanvas } from "./scene/EdenWorldCanvas";
import { TopBar } from "./components/TopBar";
import { LeftDrawer } from "./components/LeftDrawer";
import { AgentInspector } from "./components/AgentInspector";
import { FamilyTreeModal } from "./components/FamilyTreeModal";
import { SociologyDashboardModal } from "./components/SociologyDashboardModal";
import { FirstPersonHUD } from "./components/FirstPersonHUD";

export function App() {
  const setSnapshot = useEdenStore((s) => s.setSnapshot);
  const setWsConnected = useEdenStore((s) => s.setWsConnected);
  const toast = useEdenStore((s) => s.toast);
  const setToast = useEdenStore((s) => s.setToast);
  const showFamilyTree = useEdenStore((s) => s.showFamilyTree);
  const setShowFamilyTree = useEdenStore((s) => s.setShowFamilyTree);
  const showSociology = useEdenStore((s) => s.showSociology);
  const setShowSociology = useEdenStore((s) => s.setShowSociology);
  const pointerLocked = useEdenStore((s) => s.pointerLocked);

  useEffect(() => {
    let active = true;
    let ws: WebSocket | null = null;
    let reconnectTimer: number | null = null;

    const loadInitial = async () => {
      try {
        const snap = await apiRequest<WorldSnapshot>("/api/world/snapshot");
        if (active) setSnapshot(snap);
      } catch {
        // Retry via WS or polling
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

    const pollTimer = window.setInterval(loadInitial, 10_000);

    return () => {
      active = false;
      window.clearInterval(pollTimer);
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      ws?.close();
    };
  }, [setSnapshot, setWsConnected]);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 4800);
    return () => window.clearTimeout(t);
  }, [toast, setToast]);

  return (
    <div style={{ width: "100vw", height: "100vh", position: "relative", overflow: "hidden" }}>
      <EdenWorldCanvas />
      <TopBar />
      {!pointerLocked && <LeftDrawer />}
      {!pointerLocked && <AgentInspector />}
      <FirstPersonHUD />
      <FamilyTreeModal open={showFamilyTree} onClose={() => setShowFamilyTree(false)} />
      <SociologyDashboardModal open={showSociology} onClose={() => setShowSociology(false)} />

      {toast && (
        <div
          className="hud-glass"
          style={{
            position: "fixed",
            bottom: 22,
            left: "50%",
            transform: "translateX(-50%)",
            zIndex: 40,
            padding: "10px 18px",
            borderRadius: 999,
            fontSize: 13,
            fontWeight: 600,
            color: "#f8fafc",
            borderColor: "rgba(56, 189, 248, 0.6)",
            maxWidth: "70vw",
            textAlign: "center",
          }}
        >
          {toast}
        </div>
      )}
    </div>
  );
}
