import {
  arrangeTennis, buildAgentDailyPlan, eveningMeetings, EXPLORING, hasAutonomy, reserveVisit, worldMoment, WORLD_DAY_MS,
  type AgentProfile, type AgentCareerRecord, type DailyPlanSlot, type FarmPlotRecord,
  type MacroWeather, type RelationshipRecord, type ResidentVisit, type RoutineKind,
} from "@eden/shared";
import type { Env } from "../env";
import { rowToAgentProfile } from "./ledger";

type VisitRow = {agent_id:string;visit_json:string;settled_at:number|null;acted_at:number|null};
type Inputs = {
  agents:AgentProfile[];
  careers:AgentCareerRecord[];
  relationships:RelationshipRecord[];
  farmPlots:FarmPlotRecord[];
  weather:MacroWeather;
  now:number;
  bookings?:Map<string,ResidentVisit>;
};

export async function readCurrentVisits(env:Env,now:number) {
  const rows=await env.DB.prepare(`SELECT agent_id,visit_json,settled_at,acted_at FROM resident_visits
    WHERE ends_at>? AND started_at<=?`).bind(now,now).all<VisitRow>();
  return rows.results;
}

function visitOf(row:VisitRow):ResidentVisit {
  return {...JSON.parse(row.visit_json), recorded:true};
}

/** Keep a confirmed pair and their room stable after gifts change affinity.
 * Read yesterday's *actual* stay across midnight, never invent an overnight
 * visit from a forecast. Daytime snapshots need no additional query. */
export async function readBookings(env:Env,now:number){
  const {day,hour}=worldMoment(now);
  const bookings=new Map<string,ResidentVisit>();
  if(hour>=9&&hour<19)return bookings;
  const morning=hour<9;
  const entries=await env.DB.prepare(`SELECT agent_id,visit_json,settled_at,acted_at FROM resident_visits
    WHERE world_day=? AND slot_id IN (?,?) AND started_at<=?
    AND json_type(visit_json,'$.booking')='object' ORDER BY started_at`)
    .bind(morning?day-1:day,morning?"sleep":"visit",morning?"sleep":"evening",now).all<VisitRow>();
  for(const row of entries.results){
    const visit=visitOf(row);
    if(!morning||visit.venue==="hotel")bookings.set(row.agent_id,visit);
  }
  return bookings;
}
export function overnight(slot:DailyPlanSlot,prior?:ResidentVisit){
  if(prior?.venue!=="hotel"||prior.kind!=="sleep"||slot.id!=="overnight"||slot.kind!=="sleep")return slot;
  const {location,venue,booking,companionId,title,reason}=prior;
  return {...slot,location,venue,booking,companionId,title,reason,date:true};
}

function activePlan({agents,careers,relationships,farmPlots,weather,now,bookings}:Inputs,rows:VisitRow[]){
  const {day,hour}=worldMoment(now);
  const visits=new Map(rows.map(row=>[row.agent_id,visitOf(row)]));
  const reserved=new Set([...visits.values()].map(v=>v.stop));
  const friends=eveningMeetings(agents,relationships,day,careers,hour>=19?bookings:undefined);
  const jobs=new Map(careers.map(c=>[c.agentId,c]));
  const eligible=agents.filter(hasAutonomy).sort((a,b)=>
    (a.citizenNumber??0)-(b.citizenNumber??0)||a.id.localeCompare(b.id));
  function goalFor(a:AgentProfile,solo=false){
    const career=jobs.get(a.id);
    const plan=buildAgentDailyPlan(a,career?.profession??EXPLORING,hour,career?.service,
      {day,weather,meeting:solo?undefined:friends.get(a.id)});
    const slot=plan.find(s=>s.status==="active")!;
    const prior=bookings?.get(a.id);
    return hour<9&&!solo&&prior?.day===day-1?overnight(slot,prior):slot;
  }
  const goals=new Map(eligible.map(a=>[a.id,goalFor(a)]));
  arrangeTennis(eligible,day,hour,weather,relationships,goals,visits);
  // Rotate priority for scarce resources. A double room requires two free
  // sides and a reciprocal plan. One early riser may leave before the other.
  const first=day%Math.max(1,eligible.length);
  const rotation=[...eligible.slice(first),...eligible.slice(0,first)];
  const queue:AgentProfile[]=[];
  const byId=new Map(eligible.map(a=>[a.id,a]));
  for(const a of rotation){
    const peer=byId.get(goals.get(a.id)?.companionId??"");
    if(peer&&goals.get(peer.id)?.companionId===a.id)queue.push(a,peer);
  }
  for(const a of [...queue,...rotation]){
    if(visits.has(a.id))continue;
    let goal=goals.get(a.id)!;
    if(goal.venue==="hotel"&&goal.id!=="overnight"){
      const peer=goal.companionId!;
      const other=visits.get(peer)??goals.get(peer);
      const paired=other&&other.id===goal.id&&other.companionId===a.id&&other.venue==="hotel"&&
        other.booking?.room===goal.booking?.room&&other.booking?.side!==goal.booking?.side;
      if(!paired)goal={...goal,venue:"home",date:false,booking:undefined,companionId:undefined,
        kind:goal.kind==="sleep"?"sleep":"read",title:goal.kind==="sleep"?"回家睡觉":"回家读书",reason:"对方临时有事，改天再约。"};
    }
    const otherSeat=goal.companionId?visits.get(goal.companionId)?.stop:undefined;
    visits.set(a.id,reserveVisit(a,goal,day,now,{reserved,plots:farmPlots,otherSeat}));
  }
  return visits;
}

/** Loading a snapshot is read-only. The same allocator previews a visit on
 * first load, before a tick has recorded a seat or applied any effects. */
export function assignVisits(inputs:Inputs,rows:VisitRow[]) {
  const visits=activePlan(inputs,rows);
  for(const a of inputs.agents){
    if(!hasAutonomy(a))continue;
    const visit=visits.get(a.id)!;
    a.visit=visit;
    a.targetPosition={x:visit.x,y:0,z:visit.z};
    if(!visit.recorded){
      a.currentAction=visit.title;
      a.thought=visit.reason;
    }
  }
  return visits;
}

// A full day of meals and sleep roughly offsets two shifts and ordinary travel.
// These effects are applied once on arrival, independent of client tick rate.
const effects:Record<RoutineKind,[number,number]>={
  sleep:[24,3],meal:[9,2],rest:[12,3],work:[-14,-2],read:[-3,1],tend:[-9,1],
  tennis:[-11,4],craft:[-10,1],shop:[-6,1],walk:[-5,2],jog:[-11,4],meet:[-4,4],drive:[-6,2],
};
const availableSql=`status NOT IN ('working','hibernated','ascended')
  AND (COALESCE(json_extract(traits_json,'$.isHumanAvatar'),0)=0
    OR json_extract(traits_json,'$.autoPilot')=1)`;

export async function advanceDailyLife(env:Env,inputs:Inputs){
  const {now}=inputs;
  const db=env.DB;
  const [current,bookings]=await Promise.all([readCurrentVisits(env,now),readBookings(env,now)]);
  const visits=activePlan({...inputs,bookings},current);
  const writes:D1PreparedStatement[]=[];
  for(const [id,v] of visits){
    if(v.recorded)continue;
    const [energy,mood]=effects[v.kind];
    if((v.venue==="hotel"||v.kind==="tennis")&&v.companionId&&v.id!=="overnight"){
      const peer=v.companionId,other=visits.get(peer);
      if(!other||other.recorded||peer<id||other.companionId!==id||other.kind!==v.kind||other.venue!==v.venue||other.booking?.room!==v.booking?.room)continue;
      // A single conditional INSERT protects both bedsides or baselines when
      // two concurrent ticks race for the same room or a guest takes a job.
      writes.push(db.prepare(`WITH guests(id,visit) AS (VALUES (?,?),(?,?)),
        available AS MATERIALIZED (SELECT g.id,g.visit FROM guests g JOIN agents a ON a.id=g.id
          WHERE ${availableSql} AND NOT EXISTS (SELECT 1 FROM resident_visits old
            WHERE (old.agent_id=a.id AND (old.ends_at>? OR (old.world_day=? AND old.slot_id=?)))
            OR (old.stop=json_extract(g.visit,'$.stop') AND old.ends_at>?)))
        INSERT INTO resident_visits
          (agent_id,world_day,slot_id,stop,started_at,arrives_at,ends_at,visit_json,energy_delta,mood_delta)
          SELECT id,?,?,json_extract(visit,'$.stop'),?,json_extract(visit,'$.arrivesAt'),
            json_extract(visit,'$.endsAt'),visit,?,? FROM available WHERE (SELECT COUNT(*) FROM available)=2`)
        .bind(id,JSON.stringify(v),peer,JSON.stringify(other),now,v.day,v.id,now,v.day,v.id,now,energy,mood));
      continue;
    }
    writes.push(db.prepare(`INSERT OR IGNORE INTO resident_visits
      (agent_id,world_day,slot_id,stop,started_at,arrives_at,ends_at,visit_json,energy_delta,mood_delta)
      SELECT id,?,?,?,?,?,?,?,?,? FROM agents WHERE id=? AND ${availableSql}
      AND NOT EXISTS (SELECT 1 FROM resident_visits WHERE agent_id=? AND ends_at>?)`)
      .bind(v.day,v.id,v.stop,now,v.arrivesAt,v.endsAt,JSON.stringify(v),energy,mood,id,id,now));
  }
  // Only count a visit that the simulation can actually observe. Missed
  // periods (offline, task assignment or manual play) are never backfilled.
  writes.push(db.prepare(`UPDATE resident_visits SET settled_at=?
    WHERE settled_at IS NULL AND arrives_at<=? AND ends_at>?
    AND agent_id IN (SELECT id FROM agents WHERE ${availableSql})`).bind(now,now,now));
  writes.push(db.prepare("DELETE FROM resident_visits WHERE ends_at < ?").bind(now-2*WORLD_DAY_MS));
  for(let i=0;i<writes.length;i+=60)await db.batch(writes.slice(i,i+60));

  // All residents follow their day. Only costly one-off interactions need
  // a bounded queue. Claim the window in D1 before calling a service.
  const rows=await db.prepare(`SELECT a.*, c.number AS citizen_number,v.visit_json,
    v.acted_at,v.settled_at FROM agents a
    JOIN resident_visits v ON a.id=v.agent_id
    LEFT JOIN citizen_registry c ON c.agent_id=a.id
    WHERE ${availableSql} AND v.ends_at>? AND v.settled_at IS NOT NULL
    ORDER BY v.arrives_at,a.id`).bind(now).all<Record<string,unknown> & VisitRow>();
  const present=rows.results.map(row=>({...rowToAgentProfile(row),visit:visitOf(row)}));
  const actors:typeof present=[];
  for(let i=0;i<present.length&&actors.length<3;i++){
    const row=rows.results[i],a=present[i];
    const stay=a.visit.venue==="hotel"&&a.visit.id==="sleep";
    if(row.acted_at!=null||(!stay&&["sleep","meal","rest","drive","jog","tennis"].includes(a.visit.kind)))continue;
    const other=present.find(p=>p.id===a.visit.companionId);
    if(stay&&(!other||other.visit.id!=="sleep"||other.visit.booking?.room!==a.visit.booking?.room||
      now-Math.max(a.visit.arrivesAt,other.visit.arrivesAt)<24_000))continue;
    if((a.visit.kind==="meet"||stay) && (!other||other.visit.companionId!==a.id||other.visit.venue!==a.visit.venue||other.id<a.id))continue;
    const result=await db.prepare(`UPDATE resident_visits SET acted_at=? WHERE agent_id=?
      AND world_day=? AND slot_id=? AND acted_at IS NULL AND ends_at>?`)
      .bind(now,a.id,a.visit.day,a.visit.id,now).run();
    if(result.meta.changes===1)actors.push(a);
  }
  return {present,actors};
}

export async function dailyHistory(env:Env,agent:AgentProfile,profession:string,service:string|undefined,
                                   weather:MacroWeather,now:number,people:AgentProfile[],relationships:RelationshipRecord[]){
  const {day,hour}=worldMoment(now);
  const log=await env.DB.prepare(`SELECT agent_id,visit_json,settled_at,acted_at FROM resident_visits
    WHERE agent_id=? AND world_day=?`).bind(agent.id,day).all<VisitRow>();
  const recorded=new Map(log.results.map(row=>{
    const v=visitOf(row);
    return [v.id,{v,arrived:row.settled_at!=null}];
  }));
  const bookings=await readBookings(env,now);
  const meeting=eveningMeetings(people,relationships,day,[{agentId:agent.id,profession,service}],
    hour>=19?bookings:undefined).get(agent.id);
  return buildAgentDailyPlan(agent,profession,hour,service,{day,weather,meeting}).map((slot):DailyPlanSlot=>{
    const entry=recorded.get(slot.id);
    if(!entry)return hour<9?overnight(slot,bookings.get(agent.id)):slot;
    if(slot.status==="elapsed"&&!entry.arrived)return {...entry.v,status:"elapsed"};
    return {...entry.v,status:slot.status==="elapsed"?"done":slot.status};
  });
}


// Include absent parents in the family tree. hasAutonomy selects participants.
export async function residentsForPlanning(env:Env){
  const rows=await env.DB.prepare(`SELECT a.*, c.number AS citizen_number FROM agents a
    LEFT JOIN citizen_registry c ON a.id=c.agent_id`).all<Record<string,unknown>>();
  return rows.results.map(rowToAgentProfile);
}
export async function residentLinks(env:Env){
  const rows=await env.DB.prepare(`SELECT agent_a_id AS agentAId,agent_b_id AS agentBId,
    affinity,trust,stage,last_intimate_at AS lastIntimateAt,children_count AS childrenCount
    FROM relationships ORDER BY affinity DESC`).all<RelationshipRecord>();
  return rows.results;
}
