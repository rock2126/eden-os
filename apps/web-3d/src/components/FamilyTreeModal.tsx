import { Dna, X } from "lucide-react";
import type { AgentProfile } from "@eden/shared";
import { useEdenStore } from "../store";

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
    <div
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 50,
        background: "rgba(2, 6, 23, 0.72)",
        backdropFilter: "blur(6px)",
        display: "grid",
        placeItems: "center",
        padding: 20,
      }}
      onClick={onClose}
    >
      <div
        className="hud-glass hud-scroll"
        style={{
          width: "min(960px, 92vw)",
          maxHeight: "84vh",
          borderRadius: 16,
          padding: 20,
          display: "flex",
          flexDirection: "column",
          gap: 16,
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <Dna size={18} color="#e879f9" />
            <h2 style={{ fontSize: 17, fontWeight: 800, color: "#f8fafc" }}>
              EdenOS 居民家族演化谱系树（Gen-1 → Gen-{generations[generations.length - 1] ?? 1}）
            </h2>
          </div>
          <button
            onClick={onClose}
            style={{
              background: "rgba(148,163,184,0.18)",
              color: "#e2e8f0",
              borderRadius: 8,
              padding: "6px 8px",
            }}
          >
            <X size={16} />
          </button>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
          {generations.map((gen) => {
            const members = byGen.get(gen) ?? [];
            return (
              <div
                key={gen}
                style={{
                  padding: 14,
                  borderRadius: 12,
                  background: "rgba(15, 23, 42, 0.72)",
                  border: "1px solid rgba(168, 85, 247, 0.25)",
                }}
              >
                <div style={{ fontSize: 12, fontWeight: 700, color: "#e879f9", marginBottom: 10 }}>
                  第 {gen} 代（{members.length} 位居民）
                </div>
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(auto-fill, minmax(210px, 1fr))",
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
                        style={{
                          padding: 10,
                          borderRadius: 10,
                          background: "rgba(30, 41, 59, 0.78)",
                          border: `1px solid ${m.traits.primaryColor}66`,
                          cursor: "pointer",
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
      </div>
    </div>
  );
}
