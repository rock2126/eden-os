import {Illustration} from "../scene/anime/Illustration";
import { useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useThree } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import type { AgentProfile } from "@eden/shared";
import { citizenCode, currentLook, currentPace, siblingsOf } from "../residents";
import { Resident } from "../scene/Resident";
import { useEdenStore } from "../store";

type View = "group" | "faces" | "siblings";

function FamilyMember({ agent, index, count, closeUp }: {
  agent: AgentProfile; index: number; count: number; closeUp: boolean;
}) {
  const size = useThree(s => s.size);
  const offset = index - (count - 1) / 2;
  const spacing = Math.min(1.62, 2.26 * size.width / size.height / count);
  const look = useMemo(() => currentLook(agent),
    [agent.id, agent.citizenNumber, agent.avatarSeed, agent.traits.appearance?.seed, agent.lifeStage, agent.ageYears, agent.traits.isHumanAvatar]);
  const speed = useRef(0);
  return (
    <group position={closeUp ? [offset * spacing, 1.21, 0] : [offset * .97, 0, index === 1 ? .27 : 0]}
      scale={closeUp ? spacing / .48 : 1} rotation={[0, closeUp ? -Math.atan2(offset * spacing, 4.4) : -offset * .26, 0]}>
      <Resident person={agent} appearance={look} speed={speed} activity={closeUp ? "portrait" : "idle"} selected={!closeUp && index === 1} headshot={closeUp} />
    </group>
  );
}

function TraitComparison({ family }: { family: AgentProfile[] }) {
  return (
    <table className="family-traits" aria-label="家庭特征对照">
      <thead><tr>
        <td />
        {family.map(person => <th scope="col" key={person.id}>{person.name}</th>)}
      </tr></thead>
      <tbody>
        <tr><th scope="row">发色</th>
          {family.map(person => <td key={person.id}><i style={{ background: currentLook(person).hair }} /></td>)}
        </tr>
        <tr><th scope="row">衣着</th>
          {family.map(person => {
            const { outfit, accent } = currentLook(person);
            return <td key={person.id}><i style={{ background: `linear-gradient(to right,${outfit} 66%,${accent} 66%)` }} /></td>;
          })}
        </tr>
        <tr><th scope="row">步速</th>
          {family.map(person => <td key={person.id}>{currentPace(person).toFixed(2)}</td>)}
        </tr>
      </tbody>
    </table>
  );
}

export function FamilyPortrait({ members, onClose }: { members: AgentProfile[]; onClose: () => void }) {
  const current = useEdenStore(s => s.selectedAgentId);
  const select = useEdenStore(s => s.selectAgent);
  const [view, setView] = useState<View>("group");
  const [selected, setSelected] = useState(current);
  const [comparison, setComparison] = useState<string>();
  const stage = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // Native selects on small screens can scroll the portrait out of view.
    stage.current?.scrollIntoView({ block: "nearest" });
  }, [selected, comparison, view]);
  const ids = new Set(members.map(person => person.id));
  const available = members.filter(a => a.parentAId && a.parentBId && ids.has(a.parentAId) && ids.has(a.parentBId))
    .sort((a, b) => (b.citizenNumber ?? 0) - (a.citizenNumber ?? 0));
  const child = available.find(a => a.id === selected) ?? available[0];
  if (!child) return null;
  const a = members.find(m => m.id === child.parentAId), b = members.find(m => m.id === child.parentBId);
  if (!a || !b) return null;
  const siblings = siblingsOf(child, available);
  const sibling = siblings.find(m => m.id === comparison) ?? siblings[0];
  const compare = view === "siblings" && Boolean(sibling);
  const closeUp = view !== "group";
  const family = compare ? [a, child, sibling, b] : [a, child, b];
  const appearance = child.traits.appearance;

  return (
    <section className="family-studio">
      <div className="family-stage" ref={stage}>
        <Canvas gl={{ alpha: true, antialias: true }} dpr={[1, 1.6]} camera={{ position: [0, 1.19, 4.4], fov: 29, near: .05, far: 18 }} flat>
          <hemisphereLight args={["#f6f9ff", "#f6d6ba", 2.13]} />
          <directionalLight position={[-3, 4, 4]} color="#fff4e7" intensity={2.35} />
          <directionalLight position={[2, 3, -3]} color="#e3f1ff" intensity={2.7} />
          <Illustration studio>
          {family.map((person, i) => (
            <FamilyMember key={person.id} agent={person} index={i} count={family.length} closeUp={closeUp} />
          ))}
          </Illustration>
          <OrbitControls target={[0, .96, 0]} enablePan={false} minPolarAngle={1.27} maxPolarAngle={1.59}
            minDistance={closeUp ? 4.17 : 2.45} maxDistance={5.5} minAzimuthAngle={closeUp ? -.41 : -.98}
            maxAzimuthAngle={closeUp ? .41 : .98} enableDamping />
        </Canvas>
        <div className="family-labels" style={{ gridTemplateColumns: `repeat(${family.length}, minmax(0, 1fr))` }}>
          {family.map(person => (
            <button key={person.id} onClick={() => { select(person.id, true); onClose(); }}>
              <strong>{person.name}</strong>
              <span className="citizen-number">{citizenCode(person)}</span>
            </button>
          ))}
        </div>
      </div>
      <div className="family-caption">
        <div className="family-switch">
          <span>第 {child.generation} 代</span>
          <div role="group" aria-label="合影景别" className="segmented-group">
            <button aria-pressed={!closeUp} onClick={() => setView("group")}>全身合影</button>
            <button aria-pressed={closeUp && !compare} onClick={() => setView("faces")}>面容对照</button>
            {sibling && <button aria-pressed={compare} onClick={() => setView("siblings")}>同胞对照</button>}
          </div>
        </div>
        <select aria-label="查看家庭合影" value={child.id} onChange={e => {
          setSelected(e.target.value);
          setComparison(undefined);
        }}>
          {available.map(agent => <option key={agent.id} value={agent.id}>{citizenCode(agent)} · {agent.name}</option>)}
        </select>
        {compare && siblings.length > 1 && (
          <select aria-label="选择对照同胞" value={sibling.id} onChange={e => setComparison(e.target.value)}>
            {siblings.map(agent => <option key={agent.id} value={agent.id}>{citizenCode(agent)} · {agent.name}</option>)}
          </select>
        )}
        <strong>{a.name} × {b.name}</strong>
        <p>{!appearance || (compare && !sibling.traits.appearance)
          ? "早期出生的居民保留原有形象。新生居民会继承双亲的外貌特征。"
          : compare
            ? `${child.name} 和 ${sibling.name} 的双亲相同，各自的编号决定了脸型、发色和步速的细微差异。`
            : `${child.name} 的面部轮廓、发色和步速融合了双亲的特征。市民号 ${citizenCode(child)} 决定个人差异。`}</p>
        <TraitComparison family={family} />
        <p>步速单位为米/秒。拖动合影旋转，点姓名跟随。</p>
      </div>
    </section>
  );
}
