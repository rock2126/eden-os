import { useMemo,useRef,useState } from "react";
import { Canvas,useThree } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import type { AgentProfile } from "@eden/shared";
import { residentLook,citizenCode } from "../residents";
import { Resident } from "../scene/Resident";
import { useEdenStore } from "../store";

function FamilyMember({agent,index,closeUp}:{agent:AgentProfile;index:number;closeUp:boolean}){
  const size=useThree(s=>s.size);
  const spacing=Math.min(1.62,2.26*size.width/size.height/3);
  const look=useMemo(()=>residentLook(agent),[agent.id,agent.citizenNumber]);
  const speed=useRef(0);
  return <group position={closeUp?[(index-1)*spacing,1.21,0]:[(index-1)*.97,0,index===1?.27:0]}
    scale={closeUp?spacing/.48:1} rotation={[0,(1-index)*(closeUp?.195:.26),0]}>
    <Resident appearance={look} speed={speed} activity="idle" selected={index===1} headshot={closeUp}/>
  </group>;
}

export function FamilyPortrait({members,onClose}:{members:AgentProfile[];onClose:()=>void}){
  const current=useEdenStore(s=>s.selectedAgentId);
  const select=useEdenStore(s=>s.selectAgent);
  const [closeUp,setCloseUp]=useState(false);
  const [selected,setSelected]=useState(current);
  const ids=new Set(members.map(person=>person.id));
  const available=members.filter(a=>a.parentAId&&a.parentBId&&ids.has(a.parentAId)&&ids.has(a.parentBId)).sort((a,b)=>(b.citizenNumber??0)-(a.citizenNumber??0));
  const child=available.find(a=>a.id===selected)??available[0];
  if(!child)return null;
  const a=members.find(m=>m.id===child.parentAId),b=members.find(m=>m.id===child.parentBId);
  if(!a||!b)return null;
  const family=[a,child,b];
  const appearance=child.traits.appearance;
  return <section className="family-studio">
    <div className="family-stage">
      <Canvas gl={{alpha:true,antialias:true}} dpr={[1,1.6]} camera={{position:[0,1.19,4.4],fov:29,near:.05,far:18}} flat>
        <hemisphereLight args={["#f6f9ff","#f6d6ba",2.13]}/>
        <directionalLight position={[-3,4,4]} color="#fff4e7" intensity={2.35}/>
        <directionalLight position={[2,3,-3]} color="#e3f1ff" intensity={2.7}/>
        {family.map((person,i)=><FamilyMember key={person.id} agent={person} index={i} closeUp={closeUp}/>)}
        <OrbitControls target={[0,.96,0]} enablePan={false} minPolarAngle={1.27} maxPolarAngle={1.59}
          minDistance={closeUp?4.17:2.45} maxDistance={5.5} minAzimuthAngle={closeUp?-.41:-.98} maxAzimuthAngle={closeUp?.41:.98} enableDamping/>
      </Canvas>
      <div className="family-labels">
        {family.map(person=><button key={person.id} onClick={()=>{select(person.id,true);onClose()}}>
          <strong>{person.name}</strong>
          <span className="citizen-number">{citizenCode(person)}</span>
        </button>)}
      </div>
    </div>
    <div className="family-caption">
      <div className="family-switch">
        <span>第 {child.generation} 代</span>
        <div role="group" aria-label="合影景别" className="segmented-group">
          <button className={closeUp?"":"active"} aria-pressed={!closeUp} onClick={()=>setCloseUp(false)}>全身合影</button>
          <button className={closeUp?"active":""} aria-pressed={closeUp} onClick={()=>setCloseUp(true)}>面容对照</button>
        </div>
      </div>
      <select aria-label="查看家庭合影" value={child.id} onChange={e=>setSelected(e.target.value)}>
        {available.map(agent=><option key={agent.id} value={agent.id}>{citizenCode(agent)} · {agent.name}</option>)}
      </select>
      <strong>{a.name} × {b.name}</strong>
      <p>{appearance ? `${child.name} 的面部轮廓、发色和步速融合了双亲的特征。市民号 ${citizenCode(child)} 决定个人差异。`
        : `${child.name} 出生时沿用了早期形象，家族记录保留了双方传下的技能。`}</p>
      <div className="family-colors">
        {[a,child,b].map(person=><div key={person.id} title={person.name}>
          <i style={{background:person.traits.primaryColor}}/>
          <i style={{background:person.traits.secondaryColor}}/>
        </div>)}
      </div>
      <p>拖动合影可转动视角，点名字可跟随居民。</p>
    </div>
  </section>;
}
