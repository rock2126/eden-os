import { FamilyPortrait } from "./FamilyPortrait";
import { ResidentPortrait } from "./ResidentPortrait";
import { citizenCode, occupation } from "../residents";
import { Dna } from "lucide-react";
import { GENDER_META, LIFE_STAGE_META, type AgentProfile } from "@eden/shared";
import { useEdenStore } from "../store";
import { ModalShell } from "./ModalShell";

interface FamilyTreeModalProps {
  open: boolean;
  onClose: () => void;
}

export function FamilyTreeModal({ open, onClose }: FamilyTreeModalProps) {
  const snapshot = useEdenStore((s) => s.snapshot);
  const selectAgent = useEdenStore((s) => s.selectAgent);

  if (!open || !snapshot) return null;

  const byGen = new Map<number, AgentProfile[]>();
  for (const agent of snapshot.agents) {
    const list = byGen.get(agent.generation) ?? [];
    list.push(agent);
    byGen.set(agent.generation, list);
  }
  const generations = Array.from(byGen.keys()).sort((a, b) => a - b);
  const agentMap = new Map(snapshot.agents.map((a) => [a.id, a]));

  return (
    <ModalShell
      open={open}
      onClose={onClose}
      accent="#e879f9"
      icon={<Dna size={18} />}
      title="家族谱系"
      subtitle={`共 ${generations.length} 代，在世 ${snapshot.stats.totalPopulation} 人（承载上限 ${snapshot.stats.carryingCapacity ?? 24} 人）· 累计 ${snapshot.agents.length} 位家族成员`}
    >
      <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
        <FamilyPortrait members={snapshot.agents} onClose={onClose}/>
        {generations.map((gen) => {
          const members = byGen.get(gen) ?? [];
          return (
            <div
              key={gen}
              className="hud-card"
              style={{ borderColor: "rgba(168, 85, 247, 0.25)", display: "flex", flexDirection: "column", gap: 10 }}
            >
              <div style={{ fontSize: 12, fontWeight: 700, color: "#e879f9" }}>
                第 {gen} 代（{members.length} 位居民）
              </div>
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, 215px), 1fr))",
                  gap: 10,
                }}
              >
                {members.map((m) => {
                  const pA = m.parentAId ? agentMap.get(m.parentAId) : null;
                  const pB = m.parentBId ? agentMap.get(m.parentBId) : null;
                  const isAscended = m.status === "ascended";
                  const stageMeta = LIFE_STAGE_META[m.lifeStage];
                  const gMeta = GENDER_META[m.gender];
                  return (
                    <div
                      key={m.id}
                      onClick={() => {
                        selectAgent(m.id, !isAscended);
                        onClose();
                      }}
                      className="hud-card hud-card-interactive"
                      style={{
                        borderColor: isAscended ? "rgba(148, 163, 184, 0.32)" : `${m.traits.primaryColor}55`,
                        opacity: isAscended ? 0.78 : 1,
                        display: "flex",
                        flexDirection: "column",
                        gap: 5,
                      }}
                    >
                      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                        <div style={{ display: "flex", alignItems: "center", gap: 7 }}>
                          <ResidentPortrait className="resident-portrait" person={m}/>
                          <div style={{minWidth:0,display:"grid",overflowWrap:"anywhere"}}>
                            <strong style={{ fontSize: 13, color: "#f8fafc", display: "flex", alignItems: "center", gap: 4 }}>
                              <span>{m.name}</span>
                              <span style={{ color: gMeta.color, fontSize: 11 }}>{gMeta.symbol}</span>
                            </strong>
                            <div className="citizen-number">
                              {citizenCode(m)} ·{" "}
                              {isAscended
                                ? `🌌 先祖 (享年${m.ageYears}岁)`
                                : m.traits.isHumanAvatar
                                  ? "👤 永生分身"
                                  : `${stageMeta.emoji}${m.ageYears}岁`}
                            </div>
                          </div>
                        </div>
                        <span style={{ fontSize: 12, fontWeight: 700, color: isAscended ? "#94a3b8" : "#facc15" }}>
                          {isAscended ? "先贤祠" : `${m.balanceCredits}¢`}
                        </span>
                      </div>
                      <div style={{ fontSize: 11, color: "#94a3b8" }}>{occupation(m,snapshot.careers)}</div>
                      <div style={{ fontSize: 10, color: "#c084fc" }}>
                        {pA && pB ? `🧬 父母：${pA.name} × ${pB.name}` : m.traits.isHumanAvatar?"人类分身":"🌌 创世初代居民"}
                      </div>
                      <div style={{ fontSize: 10, color: "#64748b" }}>
                        {m.traits.skills.slice(0, 3).join(" / ") || "自由探索"}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </ModalShell>
  );
}
