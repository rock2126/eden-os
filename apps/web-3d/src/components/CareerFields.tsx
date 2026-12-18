import { ResidentPortrait } from "./ResidentPortrait";
import { useState } from "react";
import { Check, Send } from "lucide-react";
import {
  CareerServiceSchema, EXPLORING, ProfessionSchema, careerServicePrice, getProfessionMeta,
  type AgentCareerRecord, type AgentProfile,
} from "@eden/shared";
import { citizenCode } from "../residents";
import { apiRequest, useEdenStore } from "../store";

export interface DraftCareer {profession:string;service:string}

export function parseCareerDraft(draft:DraftCareer) {
  const occupation=ProfessionSchema.safeParse(draft.profession.trim()||EXPLORING);
  const service=CareerServiceSchema.safeParse(draft.service);
  if(!occupation.success || !service.success)return null;
  return {profession:occupation.data,service:occupation.data===EXPLORING?"":service.data};
}

interface FieldProps {
  value:DraftCareer;
  onChange:(draft:DraftCareer)=>void;
  invitation?:boolean;
  level?:number;
}

export function CareerFields({value,onChange,invitation=false,level=1}:FieldProps) {
  const exploratory=parseCareerDraft(value)?.profession===EXPLORING;
  return <div className="career-fields">
    <label>{invitation?"想邀请 TA 做什么":"想从事的职业"}
      <input value={value.profession} maxLength={36} placeholder="例如海岸录音师、旧书修复师"
        onChange={e=>onChange({...value,profession:e.currentTarget.value})}/>
    </label>
    <label>{invitation?"提供什么服务":"我愿意提供的服务"} <small>选填</small>
      <input value={value.service} maxLength={80} placeholder="例如为小店录制海浪环境音"
        disabled={exploratory}
        onChange={e=>onChange({...value,service:e.currentTarget.value})}/>
    </label>
    <p>{exploratory ? invitation ? "职业由居民自己决定，邀请需要写明职业。" : "职业留空就从自由探索开始，随时可以再选。"
      : `服务留空就不接单。接单后每次结算 ${careerServicePrice(level)}¢，由委托人支付。`}</p>
  </div>;
}

export function CareerEditor({agent,career,onRefresh}:{agent:AgentProfile;career?:AgentCareerRecord;onRefresh:()=>Promise<void>}) {
  const mine=useEdenStore(s=>s.myAvatarId===agent.id);
  const busy=useEdenStore(s=>s.busy);
  const setBusy=useEdenStore(s=>s.setBusy);
  const setToast=useEdenStore(s=>s.setToast);
  const human=!!agent.traits.isHumanAvatar;
  const current=getProfessionMeta(career?.profession,career?.service);
  const [draft,setDraft]=useState<DraftCareer>({
    profession:mine && career && career.profession!==EXPLORING ? current.zhName : "",
    service:mine ? career?.service??"" : "",
  });
  const [pending,setPending]=useState(false);
  const suggested=career?.lastInvitation;
  const parsed=parseCareerDraft(draft);
  async function submit(){
    if(!parsed || busy || pending)return;
    setPending(true);
    setBusy(true,human?"正在保存你的选择":"正在征求居民意见");
    try{
      const result=await apiRequest<{accepted:boolean;reason:string;zhName:string}>("/api/life/career",{
        method:"POST",body:JSON.stringify({agentId:agent.id,...parsed})
      });
      if(!human && result.accepted)setDraft({profession:"",service:""});
      setToast(result.accepted ? `${agent.name} 选择了「${result.zhName}」`:`${agent.name} 婉拒了邀请。 ${result.reason}`,
        result.accepted?"success":"info");
      await onRefresh();
    }catch(e){
      setToast(e instanceof Error?e.message:"无法保存职业选择","error");
    }finally{setBusy(false);setPending(false);}
  }
  return <div className="career-panel hud-card">
    <div className="career-current">
      <div className="career-person">
        <ResidentPortrait className="resident-portrait" person={agent}/>
        <div>
          <strong>{agent.name} <span className="citizen-number">{citizenCode(agent)}</span></strong>
          <div style={{color:current.color}}>{current.emoji} {current.zhName} · Lv.{career?.level??1}</div>
        </div>
      </div>
      <p>{career?.motivation || current.specialty}</p>
      {career?.service&&<p className="career-offer">接单中 · {career.service}</p>}
      {suggested && <div className="career-answer" role="status">
        <strong>{suggested.accepted?"接受":"婉拒"}了「{getProfessionMeta(suggested.profession).zhName}」的邀请</strong>
        <p>{suggested.reason}</p>
      </div>}
    </div>
    {(!human || mine) ? <form onSubmit={e=>{e.preventDefault();void submit();}}>
      <CareerFields value={draft} onChange={setDraft} invitation={!human} level={career?.level}/>
      <div className="career-actions">
        {mine&&<button type="button" className="btn-soft" onClick={()=>setDraft({profession:"",service:""})}>自由探索</button>}
        <button className="btn-primary" disabled={busy||pending||!parsed||(!human&&parsed.profession===EXPLORING)}>
          {human?<Check size={14}/>:<Send size={14}/>}{human?"保存我的选择":"发出职业邀请"}
        </button>
      </div>
    </form>:<p>分身的职业由本人决定。</p>}
  </div>;
}
