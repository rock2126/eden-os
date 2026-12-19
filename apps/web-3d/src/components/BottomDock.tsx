import { ResidentPortrait } from "./ResidentPortrait";
import { citizenCode } from "../residents";
import {
  Activity,
  BarChart3,
  Briefcase,
  Dna,
  Landmark,
  Sprout,
  TrendingUp,
  UserCheck,
  UserPlus,
  Users,
} from "lucide-react";
import { useEdenStore, type LeftTab } from "../store";
import { ScrollablePillBar } from "./ScrollablePillBar";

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
  const myAvatarId = useEdenStore((s) => s.myAvatarId);

  const setLeftDrawerOpen = useEdenStore((s) => s.setLeftDrawerOpen);
  const setLeftTab = useEdenStore((s) => s.setLeftTab);
  const setActiveModal = useEdenStore((s) => s.setActiveModal);
  const selectAgent = useEdenStore((s) => s.selectAgent);

  const pendingCivic =
    (snapshot?.proposals ?? []).filter((p) => p.status === "open").length +
    (snapshot?.lawsuits ?? []).filter((l) => l.status === "open").length;
  const openBounties = snapshot?.stats.openBounties ?? 0;
  const agents = snapshot?.agents ?? [];
  const livingAgents = agents
    .filter((a) => a.status !== "ascended")
    .sort((a, b) => Number(a.status === "hibernated") - Number(b.status === "hibernated"));
  const activeCount = livingAgents.filter((a) => a.status !== "hibernated").length;
  const hibernatedCount = livingAgents.length - activeCount;
  const ascendedCount = agents.length - livingAgents.length;
  const myAvatar = myAvatarId ? livingAgents.find((a) => a.id === myAvatarId) ?? null : null;
  const quickPortraits = livingAgents.slice(0, 5);
  const extraCount = Math.max(0, livingAgents.length - quickPortraits.length);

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
    <ScrollablePillBar
      as="nav"
      className="hud-glass dock-shell"
      innerClassName="dock-track"
      ariaLabel="底部主功能导航栏"
    >
      {/* Human Digital Avatar Entry (1-tap on both desktop & mobile!) */}
      <button
        onClick={() => toggleModal("avatar")}
        className={`dock-item ${activeModal === "avatar" ? "active" : ""}`}
        title={myAvatar ? `我的数字分身「${myAvatar.name}」控制台` : "创建你的人类数字分身，以居民身份加入世界"}
        style={{
          color: myAvatar ? "#fde68a" : "#fbbf24",
        }}
      >
        {myAvatar ? <UserCheck size={16} color="#facc15" /> : <UserPlus size={16} color="#facc15" />}
        <span>{myAvatar ? myAvatar.name.slice(0, 4) : "我的分身"}</span>
      </button>

      {/* Compact Citizens button for mobile & tablet where portrait strip is collapsed */}
      <button
        onClick={() => toggleDrawerGroup("citizens", ["citizens"])}
        title={`AI 居民名册（活跃 ${activeCount} · 休眠 ${hibernatedCount} · 先贤祠 ${ascendedCount}）`}
        className={`dock-item dock-citizens-compact ${leftDrawerOpen && leftTab === "citizens" ? "active" : ""}`}
      >
        <Users size={16} color="#a78bfa" />
        <span>居民 ({hibernatedCount > 0 ? `${activeCount}/${livingAgents.length}` : activeCount})</span>
      </button>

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

      <Divider className="hide-on-mobile" />

      {/* Full Civilization Workbenches */}
      <button
        onClick={() => toggleModal("workshop")}
        className={`dock-item ${activeModal === "workshop" || activeModal==="careers" ? "active" : ""}`}
        title="东岸生态农庄、手工料理、3D 建房与 自由职业选择"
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

      <div className="dock-portrait-strip" style={{ display: "flex", alignItems: "center", gap: 5, padding: "0 4px" }}>
        <Divider className="hide-on-mobile" />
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
              title={`${agent.name} · ${citizenCode(agent)} · ${agent.balanceCredits}¢ · 心情 ${Math.round(agent.mood)} · ${agent.currentAction}`}
              className={`sims-portrait ${isSelected ? "selected" : ""}`}
              style={{
                background: `linear-gradient(135deg, ${agent.traits.primaryColor}, ${agent.traits.secondaryColor})`,
                opacity: agent.status === "hibernated" ? 0.45 : 1,
              }}
            >
              <ResidentPortrait className="resident-thumb" person={agent}/>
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
    </ScrollablePillBar>
  );
}

function Divider({ className = "" }: { className?: string }) {
  return (
    <div
      className={className}
      style={{ width: 1, height: 28, background: "rgba(255,255,255,0.1)", margin: "0 3px", flexShrink: 0 }}
    />
  );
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
