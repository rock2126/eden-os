import {
  Activity,
  BarChart3,
  Briefcase,
  Dna,
  Landmark,
  Sprout,
  Users,
} from "lucide-react";
import { useEdenStore } from "../store";

/**
 * Sleek bottom-center floating Dock (macOS / Unreal Editor style).
 * Keeps 95% of the viewport completely open for the 3D world until a tool is explicitly opened.
 */
export function BottomDock() {
  const snapshot = useEdenStore((s) => s.snapshot);
  const leftDrawerOpen = useEdenStore((s) => s.leftDrawerOpen);
  const leftTab = useEdenStore((s) => s.leftTab);
  const showCityHall = useEdenStore((s) => s.showCityHall);
  const showLifeWorkshop = useEdenStore((s) => s.showLifeWorkshop);
  const showFamilyTree = useEdenStore((s) => s.showFamilyTree);
  const showSociology = useEdenStore((s) => s.showSociology);
  const selectedAgentId = useEdenStore((s) => s.selectedAgentId);

  const setLeftDrawerOpen = useEdenStore((s) => s.setLeftDrawerOpen);
  const setLeftTab = useEdenStore((s) => s.setLeftTab);
  const setShowCityHall = useEdenStore((s) => s.setShowCityHall);
  const setShowLifeWorkshop = useEdenStore((s) => s.setShowLifeWorkshop);
  const setShowFamilyTree = useEdenStore((s) => s.setShowFamilyTree);
  const setShowSociology = useEdenStore((s) => s.setShowSociology);
  const selectAgent = useEdenStore((s) => s.selectAgent);

  const pendingCivic =
    (snapshot?.proposals ?? []).filter((p) => p.status === "open").length +
    (snapshot?.lawsuits ?? []).filter((l) => l.status === "open").length;
  const openBounties = snapshot?.stats.openBounties ?? 0;

  const toggleDrawerTab = (tab: "events" | "bounties") => {
    if (leftDrawerOpen && leftTab === tab) {
      setLeftDrawerOpen(false);
    } else {
      setLeftTab(tab);
    }
  };

  return (
    <nav
      className="hud-glass"
      style={{
        position: "fixed",
        bottom: 14,
        left: "50%",
        transform: "translateX(-50%)",
        zIndex: 25,
        borderRadius: 18,
        padding: "5px 8px",
        display: "flex",
        alignItems: "center",
        gap: 4,
      }}
    >
      <button
        onClick={() => toggleDrawerTab("events")}
        className={`dock-item ${leftDrawerOpen && leftTab !== "bounties" ? "active" : ""}`}
      >
        <Activity size={16} color="#38bdf8" />
        <span>实时动态</span>
      </button>

      <button
        onClick={() => toggleDrawerTab("bounties")}
        className={`dock-item ${leftDrawerOpen && leftTab === "bounties" ? "active" : ""}`}
      >
        <Briefcase size={16} color="#facc15" />
        <span>悬赏经济</span>
        {openBounties > 0 && <Badge count={openBounties} color="#f59e0b" />}
      </button>

      <button
        onClick={() => setShowLifeWorkshop(true)}
        className={`dock-item ${showLifeWorkshop ? "active" : ""}`}
      >
        <Sprout size={16} color="#4ade80" />
        <span>城乡工坊</span>
      </button>

      <button
        onClick={() => setShowCityHall(true)}
        className={`dock-item ${showCityHall ? "active" : ""}`}
      >
        <Landmark size={16} color="#fbbf24" />
        <span>市政法庭</span>
        {pendingCivic > 0 && <Badge count={pendingCivic} color="#ec4899" />}
      </button>

      <div style={{ width: 1, height: 28, background: "rgba(255,255,255,0.1)", margin: "0 3px" }} />

      <button
        onClick={() => {
          if (selectedAgentId) {
            selectAgent(null, false);
          } else {
            const first = snapshot?.agents[0]?.id ?? "agent-nova";
            selectAgent(first, false);
          }
        }}
        className={`dock-item ${selectedAgentId ? "active" : ""}`}
      >
        <Users size={16} color="#a78bfa" />
        <span>居民详情</span>
      </button>

      <button
        onClick={() => setShowFamilyTree(true)}
        className={`dock-item ${showFamilyTree ? "active" : ""}`}
      >
        <Dna size={16} color="#f472b6" />
        <span>家族族谱</span>
      </button>

      <button
        onClick={() => setShowSociology(true)}
        className={`dock-item ${showSociology ? "active" : ""}`}
      >
        <BarChart3 size={16} color="#2dd4bf" />
        <span>社会大盘</span>
      </button>
    </nav>
  );
}

function Badge({ count, color }: { count: number; color: string }) {
  return (
    <span
      style={{
        position: "absolute",
        top: 3,
        right: 6,
        minWidth: 16,
        height: 16,
        padding: "0 4px",
        borderRadius: 999,
        background: color,
        color: "#020617",
        fontSize: 9,
        fontWeight: 800,
        display: "grid",
        placeItems: "center",
      }}
    >
      {count}
    </span>
  );
}
