import {useEffect,useState} from "react";
import {Flag,Route} from "lucide-react";
import {useEdenStore} from "../store";
import {journeys} from "../scene/residentJourney";
import {directions} from "../scene/wayfinding";
import type {AgentProfile} from "@eden/shared";

export function JourneyGoal({agent}:{agent:AgentProfile}){
  const overview=useEdenStore(s=>s.cameraMode==="follow"&&s.routeView);
  const toggle=useEdenStore(s=>s.toggleRoute);
  const [goal,setGoal]=useState<ReturnType<typeof directions>>();
  useEffect(()=>{
    const read=()=>{
      const trip=journeys.get(agent.id);
      if(!trip)return;
      const next=directions(trip);
      next.metres=Math.ceil(next.metres);
      setGoal(old=>old?.metres===next.metres&&old.instruction===next.instruction&&old.title===next.title&&
        old.crossings===next.crossings&&old.destination===next.destination&&old.phase===next.phase?old:next);
    };
    read();
    const timer=window.setInterval(read,277);
    return ()=>window.clearInterval(timer);
  },[agent.id]);
  if(!goal||(!goal.title&&!goal.walking))return null;
  return <div className="journey-goal">
    <Flag size={14}/>
    <div>
      <strong>{goal.destination}</strong>
      <span>{goal.walking?"余 "+goal.metres+" 米 · ":""}{goal.instruction}
        {goal.crossings>0?" · "+goal.crossings+" 处过街":""}</span>
    </div>
    {(goal.walking||overview)&&<button className="pill-btn" type="button" onClick={toggle}
      aria-pressed={overview} aria-label={overview?"回到居民":"查看行走路线"}>
      <Route size={13}/>{overview?"跟随":"路线"}
    </button>}
  </div>;
}
