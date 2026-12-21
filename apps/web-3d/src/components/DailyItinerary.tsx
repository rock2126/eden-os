import {useEffect,useState} from "react";
import {Armchair,BookOpen,BriefcaseBusiness,CarFront,Check,ChevronRight,Coffee,Footprints,
  Handshake,Hammer,Volleyball,MapPin,Moon,ShoppingBasket,Sprout} from "lucide-react";
import {
  buildAgentDailyPlan,eveningMeetings,hasAutonomy,minuteLabel,placeById,places,
  worldMoment,type AgentProfile,type DailyPlanSlot,type WorldSnapshot,
} from "@eden/shared";
import {livePedestrians} from "../scene/pedestrians";
import {useEdenStore} from "../store";
import "./itinerary.css";

const icons={
  tennis:Volleyball,sleep:Moon,meal:Coffee,rest:Armchair,work:BriefcaseBusiness,walk:Footprints,jog:Footprints,
  shop:ShoppingBasket,read:BookOpen,meet:Handshake,tend:Sprout,craft:Hammer,drive:CarFront
};
const statuses={active:"现在",upcoming:"计划",elapsed:"未记录",done:"已完成"};

/** Only poll the one open resident. Per-frame pose updates must not
 * invalidate the UI or a snapshot of every other citizen. */
export function useLiveAction(id?:string|null){
  const [entry,set]=useState({id,label:""});
  useEffect(()=>{
    if(!id)return;
    const read=()=>{
      const label=livePedestrians.get(id)?.activityLabel??"";
      set(prev=>prev.id===id&&prev.label===label?prev:{id,label});
    };
    read();
    const timer=window.setInterval(read,320);
    return ()=>window.clearInterval(timer);
  },[id]);
  return entry.id===id?entry.label:"";
}

export function DailyItinerary({agent,snapshot,history,nowLabel}:{
  agent:AgentProfile;snapshot:WorldSnapshot;history:DailyPlanSlot[];nowLabel:string
}){
  const {day,hour,minute}=worldMoment(snapshot.timestamp);
  const job=snapshot.careers?.find(c=>c.agentId===agent.id);
  const autonomous=hasAutonomy(agent);
  const schedule=buildAgentDailyPlan(agent,job?.profession??"exploring",hour,job?.service,{
    day,weather:snapshot.cityState.activeWeather,
    meeting:eveningMeetings(snapshot.agents,snapshot.relationships??[],day,snapshot.careers,
      new Map(snapshot.agents.filter(a=>a.visit?.day===day&&a.visit.booking).map(a=>[a.id,a.visit!]))).get(agent.id)
  }).map(slot=>{
    if(agent.visit?.day===day&&snapshot.timestamp<agent.visit.endsAt&&agent.visit.id===slot.id)return agent.visit;
    if(slot.status==="elapsed")return history.find(s=>s.id===slot.id&&s.status==="done")??slot;
    return slot;
  });
  const current=schedule.find(s=>s.status==="active");
  const next=schedule.find(s=>s.status==="upcoming");
  const see=(slot:DailyPlanSlot)=>{
    const state=useEdenStore.getState();
    if(slot.status==="active")return state.selectAgent(agent.id,true);
    const stop="stop" in slot&&typeof slot.stop==="string"?placeById.get(slot.stop):undefined;
    const target=stop??places.find(p=>p.venue===(slot.venue==="home"?"lobby":slot.venue))
      ??snapshot.farmPlots?.find(p=>!p.ownerAgentId||p.ownerAgentId===agent.id);
    if(target)state.flyToPoint("x" in target?target.x:target.posX,"z" in target?target.z:target.posZ,slot.location,8);
  };
  return <section className="itinerary">
    <h3>今天的安排 <time>{minuteLabel(minute)}</time></h3>
    {current&&<button type="button" onClick={()=>see(current)} className="itinerary-current">
      <strong>{nowLabel||agent.currentAction||current.title}<ChevronRight size={14}/></strong>
      {autonomous?<><span>{current.reason}</span>{next&&<small>接下来　{next.timeLabel.slice(0,5)}　{next.title}</small>}</>:
        <span>{agent.status==="hibernated"?"正在休眠":agent.status==="working"?"优先完成当前委托":"由本人控制"}，下方为计划安排。</span>}
    </button>}
    <ol>
      {schedule.map(slot=>{
        const Icon=icons[slot.kind]??Footprints;
        const status=slot.status;
        const active=status==="active";
        const title=active&&!autonomous?"原计划":statuses[status];
        return <li key={slot.id} data-state={status}>
          <button type="button" onClick={()=>see(slot)} title={active?"跟随居民":slot.reason}>
            <span className="itinerary-icon"><Icon size={14}/></span>
            <span>
              <time>{slot.timeLabel}</time>
              <strong>{slot.title}</strong>
              <small><MapPin size={11}/>{slot.location}</small>
            </span>
            <span className="itinerary-status">{status==="done"&&<Check size={11}/>}{title}</span>
          </button>
        </li>;
      })}
    </ol>
  </section>;
}

