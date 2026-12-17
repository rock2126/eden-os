import {
  Activity,
  BarChart3,
  Briefcase,
  Dna,
  Landmark,
  Sprout,
  TrendingUp,
  Users,
} from "lucide-react";
import { useEdenStore, type LeftTab } from "../store";

/**
 * Industrial Bottom Command Dock + Sims/inZOI-style Live Resident Portrait Switcher:
 * - Left: World Console Drawers (动态/朋友圈, 悬赏/集市, 风投/房产)
 * - Middle: Mutually exclusive full-screen Civilization Modules (城乡工坊, 市政法庭, 家族谱系, 社会大盘)
 * - Right: 1-Click Resident Portrait Switcher with live Mood dot & selection aura
 */
export function BottomDock() {
  const snapshot = useEdenStore((s) => s.snapshot);
  const leftDrawerOpen = useEdenStore((s) => s.leftDrawerOpen);
  const leftTab = useEdenStore((s) => s.leftTab);
  const activeModal = useEdenStore((s) => s.activeModal);
  const selectedAgentId = useEdenStore((s) => s.selectedAgentId);

  const setLeftDrawerOpen = useEdenStore((s) => s.setLeftDrawerOpen);
  const setLeftTab = useEdenStore((s) => s.setLeftTab);
  const setActiveModal = useEdenStore((s) => s.setActiveModal);
  const selectAgent = useEdenStore((s) => s.selectAgent);

  const pendingCivic =
    (snapshot?.proposals ?? []).filter((p) => p.status === "open").length +
    (snapshot?.lawsuits ?? []).filter((l) => l.status === "open").length;
  const openBounties = snapshot?.stats.openBounties ?? 0;
  const agents = snapshot?.agents ?? [];
  const quickPortraits = agents.slice(0, 5);
  const extraCount = Math.max(0, agents.length - quickPortraits.length);

  const toggleDrawerGroup = (primaryTab: LeftTab, matchTabs: LeftTab[]) => {
    if (leftDrawerOpen && matchTabs.includes(leftTab)) {
      setLeftDrawerOpen(false);
    } else {
      setLeftTab(primaryTab);
    }
  };

  const toggleModal = (modal: Exclude<typeof activeModal, null>) => {
    setActiveModal(activeModal === modal ? null : modal);
  };

  return (
    <nav
      className="hud-glass"
      style={{
        position: "fixed",
        bottom: 14,
        left: "50%",
        transform: "translateX(-50%)",
        zIndex: 26,
        borderRadius: 18,
        padding: "5px 8px",
        display: "flex",
        alignItems: "center",
        gap: 3,
        maxWidth: "calc(100vw - 24px)",
      }}
    >
      {/* World Feed & Social */}
      <button
        onClick={() => toggleDrawerGroup("events", ["events", "moments"])}
        className={`dock-item ${leftDrawerOpen && (leftTab === "events" || leftTab === "moments") ? "active" : ""}`}
        title="全城动态与赛博朋友圈"
      >
        <Activity size={16} color="#38bdf8" />
        <span>动态社交</span>
      </button>

      {/* Bounties & Micro-Market */}
      <button
        onClick={() => toggleDrawerGroup("bounties", ["bounties", "market"])}
        className={`dock-item ${leftDrawerOpen && (leftTab === "bounties" || leftTab === "market") ? "active" : ""}`}
        title="悬赏雇佣与 Dynamic Worker 微店集市"
      >
        <Briefcase size={16} color="#facc15" />
        <span>悬赏集市</span>
        {openBounties > 0 && <Badge count={openBounties} color="#f59e0b" />}
      </button>

      {/* VC & Real Estate */}
      <button
        onClick={() => toggleDrawerGroup("vc", ["vc"])}
        className={`dock-item ${leftDrawerOpen && leftTab === "vc" ? "active" : ""}`}
        title="人类风投组合与 3D 房产收租"
      >
        <TrendingUp size={16} color="#34d399" />
        <span>风投房产</span>
      </button>

      <Divider />

      {/* Full Civilization Workbenches */}
      <button
        onClick={() => toggleModal("workshop")}
        className={`dock-item ${activeModal === "workshop" ? "active" : ""}`}
        title="东岸生态农庄、手工料理、3D 建房与 10 大职业"
      >
        <Sprout size={16} color="#4ade80" />
        <span>城乡工坊</span>
      </button>

      <button
        onClick={() => toggleModal("city_hall")}
        className={`dock-item ${activeModal === "city_hall" ? "active" : ""}`}
        title="市政议会、赛博法庭、宏观气象与《Eden 晨报》"
      >
        <Landmark size={16} color="#fbbf24" />
        <span>市政法庭</span>
        {pendingCivic > 0 && <Badge count={pendingCivic} color="#ec4899" />}
      </button>

      <button
        onClick={() => toggleModal("family")}
        className={`dock-item ${activeModal === "family" ? "active" : ""}`}
        title="多代居民基因家族谱系树"
      >
        <Dna size={16} color="#f472b6" />
        <span>家族谱系</span>
      </button>

      <button
        onClick={() => toggleModal("sociology")}
        className={`dock-item ${activeModal === "sociology" ? "active" : ""}`}
        title="GDP / 基尼系数大盘、AI 公司与 MCP 接入"
      >
        <BarChart3 size={16} color="#2dd4bf" />
        <span>社会大盘</span>
      </button>

      <Divider />

      {/* Sims / inZOI Quick Resident Portrait Switcher */}
      <div
        className="dock-portrait-strip"
        style={{
          display: "flex",
          alignItems: "center",
          gap: 5,
          padding: "0 4px",
        }}
      >
        {quickPortraits.map((agent) => {
          const isSelected = selectedAgentId === agent.id;
          const moodDot =
            agent.status === "hibernated"
              ? "#64748b"
              : agent.mood >= 70
                ? "#34d399"
                : agent.mood >= 45
                  ? "#facc15"
                  : "#fb7185";
          return (
            <button
              key={agent.id}
              onClick={() => selectAgent(isSelected ? null : agent.id, !isSelected)}
              title={`${agent.name} · ${agent.balanceCredits}¢ · 心情 ${Math.round(agent.mood)} · ${agent.currentAction}`}
              className={`sims-portrait ${isSelected ? "selected" : ""}`}
              style={{
                background: `linear-gradient(135deg, ${agent.traits.primaryColor}, ${agent.traits.secondaryColor})`,
                opacity: agent.status === "hibernated" ? 0.45 : 1,
              }}
            >
              {agent.name.slice(0, 1)}
              <span className="sims-portrait-mood" style={{ background: moodDot }} />
            </button>
          );
        })}

        <button
          onClick={() => toggleDrawerGroup("citizens", ["citizens"])}
          title="查看全部居民名册与财富排行"
          className={`dock-item ${leftDrawerOpen && leftTab === "citizens" ? "active" : ""}`}
          style={{ minWidth: 48, padding: "0 7px" }}
        >
          <Users size={15} color="#a78bfa" />
          <span>{extraCount > 0 ? `+${extraCount}人` : "名册"}</span>
        </button>
      </div>
    </nav>
  );
}

function Divider() {
  return <div style={{ width: 1, height: 28, background: "rgba(255,255,255,0.1)", margin: "0 3px", flexShrink: 0 }} />;
}

function Badge({ count, color }: { count: number; color: string }) {
  return (
    <span
      style={{
        position: "absolute",
        top: 3,
        right: 5,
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
