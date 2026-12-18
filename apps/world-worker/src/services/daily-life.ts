import {
  buildAgentDailyPlan, eveningMeetings, EXPLORING, hasAutonomy, reserveVisit, worldMoment, WORLD_DAY_MS,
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
};

export async function readCurrentVisits(env:Env,now:number) {
  const rows=await env.DB.prepare(`SELECT agent_id,visit_json,settled_at,acted_at FROM resident_visits
    WHERE ends_at>? AND started_at<=?`).bind(now,now).all<VisitRow>();
  return rows.results;
}

function visitOf(row:VisitRow):ResidentVisit {
  return {...JSON.parse(row.visit_json), recorded:true};
}

function activePlan({agents,careers,relationships,farmPlots,weather,now}:Inputs,rows:VisitRow[]){
  const {day,hour}=worldMoment(now);
  const visits=new Map(rows.map(row=>[row.agent_id,visitOf(row)]));
  const reserved=new Set([...visits.values()].map(v=>v.stop));
  const friends=eveningMeetings(agents,relationships,day);
  const jobs=new Map(careers.map(c=>[c.agentId,c]));
  // Preserve existing reservations. Rotate the order between days so a scarce
  // resource like a desk or a car is not always assigned to the oldest ID.
  const eligible=agents.filter(hasAutonomy).sort((a,b)=>
    (a.citizenNumber??0)-(b.citizenNumber??0)||a.id.localeCompare(b.id));
  const first=day%Math.max(1,eligible.length);
  for(const a of [...eligible.slice(first),...eligible.slice(0,first)]){
    if(visits.has(a.id))continue;
    const career=jobs.get(a.id);
    const plan=buildAgentDailyPlan(a,career?.profession??EXPLORING,hour,career?.service,
      {day,weather,meeting:friends.get(a.id)});
    const goal=plan.find(s=>s.status==="active")!;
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
  craft:[-10,1],shop:[-6,1],walk:[-5,2],jog:[-11,4],meet:[-4,4],drive:[-6,2],
};
const availableSql=`status NOT IN ('working','hibernated')
  AND (COALESCE(json_extract(traits_json,'$.isHumanAvatar'),0)=0
    OR json_extract(traits_json,'$.autoPilot')=1)`;

export async function advanceDailyLife(env:Env,inputs:Inputs){
  const {now}=inputs;
  const db=env.DB;
  const current=await readCurrentVisits(env,now);
  const visits=activePlan(inputs,current);
  const writes:D1PreparedStatement[]=[];
  for(const [id,v] of visits){
    if(v.recorded)continue;
    const [energy,mood]=effects[v.kind];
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
    if(row.acted_at!=null||["sleep","meal","rest","drive","jog"].includes(a.visit.kind))continue;
    const other=present.find(p=>p.id===a.visit.companionId);
    if(a.visit.kind==="meet" && (!other||other.visit.companionId!==a.id||other.visit.venue!==a.visit.venue||other.id<a.id))continue;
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
  const meeting=eveningMeetings(people,relationships,day).get(agent.id);
  return buildAgentDailyPlan(agent,profession,hour,service,{day,weather,meeting}).map((slot):DailyPlanSlot=>{
    const entry=recorded.get(slot.id);
    if(!entry)return slot;
    if(slot.status==="elapsed"&&!entry.arrived)return {...entry.v,status:"elapsed"};
    return {...entry.v,status:slot.status==="elapsed"?"done":slot.status};
  });
}


export async function residentsForPlanning(env:Env){
  const rows=await env.DB.prepare(`SELECT a.*, c.number AS citizen_number FROM agents a
    LEFT JOIN citizen_registry c ON a.id=c.agent_id WHERE a.status!='hibernated'`).all<Record<string,unknown>>();
  return rows.results.map(rowToAgentProfile);
}
export async function residentLinks(env:Env){
  const rows=await env.DB.prepare(`SELECT agent_a_id AS agentAId,agent_b_id AS agentBId,
    affinity,trust,stage,last_intimate_at AS lastIntimateAt,children_count AS childrenCount
    FROM relationships ORDER BY affinity DESC`).all<RelationshipRecord>();
  return rows.results;
}
