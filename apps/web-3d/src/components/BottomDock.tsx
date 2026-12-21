import { ResidentPortrait } from "./ResidentPortrait";
import { citizenCode } from "../residents";
import { UserCheck, UserPlus, Users } from "lucide-react";
import { useEdenStore } from "../store";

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

  const rosterOpen = leftDrawerOpen && leftTab === "citizens";
  const toggleRoster = () => rosterOpen ? setLeftDrawerOpen(false) : setLeftTab("citizens");

  return (
    <nav className="hud-glass dock-shell" aria-label="分身与居民">
      {/* Human Digital Avatar Entry (1-tap on both desktop & mobile!) */}
      <button
        onClick={() => setActiveModal("avatar")}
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
        onClick={toggleRoster}
        title={`AI 居民名册（活跃 ${activeCount} · 休眠 ${hibernatedCount} · 先贤祠 ${ascendedCount}）`}
        className={`dock-item dock-citizens-compact ${rosterOpen ? "active" : ""}`}
      >
        <Users size={16} color="#a78bfa" />
        <span>居民 ({hibernatedCount > 0 ? `${activeCount}/${livingAgents.length}` : activeCount})</span>
      </button>

      <div className="dock-portrait-strip">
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
          onClick={toggleRoster}
          title="查看全部居民名册与财富排行"
          className={`dock-item ${rosterOpen ? "active" : ""}`}
          style={{ minWidth: 48, padding: "0 7px" }}
        >
          <Users size={15} color="#a78bfa" />
          <span>{extraCount > 0 ? `+${extraCount}人` : "名册"}</span>
        </button>
      </div>
    </nav>
  );
}
