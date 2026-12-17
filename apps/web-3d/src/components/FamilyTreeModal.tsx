import { Dna } from "lucide-react";
import type { AgentProfile } from "@eden/shared";
import { useEdenStore } from "../store";
import { ModalShell } from "./ModalShell";

interface FamilyTreeModalProps {
  open: boolean;
  onClose: () => void;
}

export function FamilyTreeModal({ open, onClose }: FamilyTreeModalProps) {
  const snapshot = useEdenStore((s) => s.snapshot);
  const selectAgent = useEdenStore((s) => s.selectAgent);

  if (!snapshot) return null;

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
      title={`家族演化谱系树（Gen-1 → Gen-${generations[generations.length - 1] ?? 1}）`}
      subtitle={`共 ${snapshot.agents.length} 位数字生命 · 点击任意居民卡片即可飞往 3D 现场并打开详情`}
    >
      <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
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
                  gridTemplateColumns: "repeat(auto-fill, minmax(215px, 1fr))",
                  gap: 10,
                }}
              >
                {members.map((m) => {
                  const pA = m.parentAId ? agentMap.get(m.parentAId) : null;
                  const pB = m.parentBId ? agentMap.get(m.parentBId) : null;
                  return (
                    <div
                      key={m.id}
                      onClick={() => {
                        selectAgent(m.id, true);
                        onClose();
                      }}
                      className="hud-card hud-card-interactive"
                      style={{
                        borderColor: `${m.traits.primaryColor}55`,
                        display: "flex",
                        flexDirection: "column",
                        gap: 5,
                      }}
                    >
                      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                        <div style={{ display: "flex", alignItems: "center", gap: 7 }}>
                          <span
                            style={{
                              width: 12,
                              height: 12,
                              borderRadius: 999,
                              background: `linear-gradient(135deg, ${m.traits.primaryColor}, ${m.traits.secondaryColor})`,
                            }}
                          />
                          <strong style={{ fontSize: 13, color: "#f8fafc" }}>{m.name}</strong>
                        </div>
                        <span style={{ fontSize: 12, fontWeight: 700, color: "#facc15" }}>{m.balanceCredits}¢</span>
                      </div>
                      <div style={{ fontSize: 11, color: "#94a3b8" }}>{m.traits.archetype}</div>
                      <div style={{ fontSize: 10, color: "#c084fc" }}>
                        {pA && pB ? `🧬 父母：${pA.name} × ${pB.name}` : "🌌 创世初代居民"}
                      </div>
                      <div style={{ fontSize: 10, color: "#64748b" }}>
                        技能：{m.traits.skills.slice(0, 3).join(" / ")}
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
