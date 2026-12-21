import {describe,expect,it} from "vitest";
import {WORLD_DAY_MS,WORLD_HOUR_MS,arrangeTennis,courtInterest} from "@eden/shared";
import {advanceDailyLife,assignVisits,readCurrentVisits,residentsForPlanning} from "../src/services/daily-life";
import {fixture,sqlite} from "./life-fixture.mjs";

const opening=async test=>{
  const tools=fixture(test);
  const {db,env}=tools;
  db.exec(`UPDATE agents SET energy=93,mood=88,age_ticks=147,pos_x=12,pos_z=7,
    traits_json=json_set(traits_json,'$.skills',json('["网球","户外"]'),'$.sociability',0.97,'$.riskTolerance',0.7)`);
  const profiles=await residentsForPlanning(env);
  const weather="clear",farmPlots=[],careers=[],relationships=[{agentAId:"a",agentBId:"b",affinity:80}];
  const input=(now,people=profiles)=>({agents:structuredClone(people),now,weather,farmPlots,careers,relationships});
  for(let day=28;day<96;day++){
    const now=day*WORLD_DAY_MS+16.16*WORLD_HOUR_MS;
    const preview=input(now);
    assignVisits(preview,[]);
    if(preview.agents.every(a=>a.visit?.kind==="tennis"))return {...tools,input,now,profiles,day,preview};
  }
  throw Error("No mutual invitation in 68 afternoons");
};
describe.skipIf(!sqlite)("North court",()=>{
  it("reserves two actual baselines once, preserves departure through the position trigger and settles once",async t=>{
    const {env,now,input,query,person,profiles,preview}=await opening(t);
    expect(query("SELECT count(*) n FROM resident_visits").n).toBe(0);
    expect(new Set(preview.agents.map(p=>p.visit.stop))).toEqual(new Set(["tennis/east","tennis/west"]));
    await Promise.all([advanceDailyLife(env,input(now)),advanceDailyLife(env,input(now,[...profiles].reverse()))]);
    const rows=await readCurrentVisits(env,now);
    expect(rows).toHaveLength(2);
    const visits=rows.map(r=>JSON.parse(r.visit_json));
    expect(visits[0].endsAt).toBe(visits[1].endsAt);
    for(const [i,v] of visits.entries()){
      expect(v.stop).not.toBe(visits[1-i].stop);
      expect(v.companionId).toBe(rows[1-i].agent_id);
      expect(v.departure).toEqual({x:12,z:7});
      expect(person(rows[i].agent_id).position.x).toBeCloseTo(v.x);
    }
    const joined=input(now+3000,await residentsForPlanning(env));
    assignVisits(joined,rows);
    expect(joined.agents.every(a=>a.visit.recorded&&a.visit.departure.x===12)).toBe(true);
    const arrive=Math.max(...visits.map(v=>v.arrivesAt));
    expect(person("a").energy).toBe(93);
    await Promise.all([advanceDailyLife(env,input(arrive)),advanceDailyLife(env,input(arrive))]);
    expect(person("a").energy).toBe(82);
    expect(person("b").energy).toBe(82);
    expect(query("SELECT count(*) n FROM resident_visits WHERE settled_at IS NOT NULL").n).toBe(2);
  });
  it("keeps both halves out of the database when either person accepts a job before the batch",async t=>{
    const {env,now,input,db}=await opening(t);
    const stale=input(now);
    db.exec("UPDATE agents SET status='working' WHERE id='b'");
    await advanceDailyLife(env,stale);
    expect(await readCurrentVisits(env,now)).toHaveLength(0);
  });
  it("rejects a unilateral invitation, a full court, fatigue, unsafe weather and a manual avatar",async t=>{
    const {profiles,day}=await opening(t);
    const [a,b]=profiles;
    const manual={...b,traits:{...b.traits,isHumanAvatar:true,autoPilot:false}};
    for(const out of [manual,{...b,energy:13},{...b,ageYears:15},{...b,status:"working"},{...b,status:"ascended"}]){
      expect(courtInterest(out,day)).toBe(0);
    }
    function match(people,weather,visits=new Map()){
      const plans=new Map(people.map(p=>[p.id,{id:"errand",status:"active",kind:"walk",endHour:18}]));
      arrangeTennis(people,day,16,weather,[],plans,visits);
      return [...plans.values()].filter(a=>a.kind==="tennis");
    }
    expect(match([a,b],"clear")).toHaveLength(2);
    expect(match([a],"clear")).toHaveLength(0);
    expect(match([a,manual],"clear")).toHaveLength(0);
    expect(match([a,b],"typhoon")).toHaveLength(0);
    expect(match([a,b],"clear",new Map([["someone",{venue:"tennis"}]]))).toHaveLength(0);
  });
});
