import {COMMUNITY_COURT as court,type AgentProfile} from "@eden/shared";
import {distance,livePedestrians} from "../pedestrians";
import {rallyDuration,type Player} from "./rally";
import {practicePosition,practiceTime} from "./session";
import type {ClubSession} from "./TennisClub";

// Server bookings are mutual. An early arrival warms up on their own side,
// and the ball stays in the basket until both walks actually finish.
export function bookedPlayers(agents:AgentProfile[]):[AgentProfile,AgentProfile]|undefined{
  const booked=agents.filter(a=>a.visit?.kind==="tennis"&&a.status!=="ascended"&&a.status!=="hibernated"&&a.status!=="working");
  const first=booked.find(a=>a.visit?.stop==="tennis/west");
  const second=booked.find(a=>a.visit?.stop==="tennis/east");
  if(!first||!second||first.visit?.companionId!==second.id||second.visit?.companionId!==first.id)return;
  if(first.visit.day!==second.visit.day||first.visit.id!==second.visit.id)return;
  return [first,second];
}

export function advanceMatch(match:ClubSession,delta:number,storm:boolean){
  const poses=match.players.map(a=>livePedestrians.get(a.id));
  const ready=poses.every((b,i)=>b?.tennis?.ready&&b.tennis.peer===match.players[1-i].id);
  // Finish a point before retiring. A closed court cannot start a new one.
  if(!ready||storm){
    for(const b of poses)if(b?.tennis){
      b.tennis.playing=false;
      if(b.tennis.ready&&storm)b.activityLabel="雨势太大，暂停训练";
    }
    match.active=false;
    return;
  }
  const step=Math.max(0,Math.min(.066,delta));
  if(!match.active){match.time=0;match.active=true}
  else match.time+=step;
  const clock=practiceTime(match.time%rallyDuration);
  for(let i=0;i<2;i++){
    const b=poses[i]!;
    const actor=practicePosition(i as Player,clock);
    const next={x:court.x+actor.z,z:court.z-actor.x};
    b.speed=step?Math.min(7,distance(b,next)/step):0;
    b.x=next.x;b.z=next.z;b.y=court.y;
    b.yaw=actor.yaw+Math.PI*.5;
    b.tennis!.playing=true;
    b.effort=.8;b.partnerId=match.players[1-i].id;
    b.activityLabel=Math.abs(actor.p.phase)<.22?"挥拍回球":b.speed>.46?"横移接球":"观察来球";
  }
}
