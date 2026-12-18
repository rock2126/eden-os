import {describe,expect,it} from "vitest";
import { buildAgentDailyPlan, eveningMeetings, worldMoment, WORLD_DAY_MS, WORLD_HOUR_MS } from "@eden/shared";
import {advanceDailyLife,assignVisits,dailyHistory,readCurrentVisits,residentsForPlanning} from "../src/services/daily-life";
import {fixture,sqlite} from "./life-fixture.mjs";

const start=36*WORLD_DAY_MS;
const at=(h)=>start+Math.round(h*WORLD_HOUR_MS);
const weather="clear";
const careers=[{agentId:"b",profession:"配乐师",service:"制作舞台配乐"}];
const input=async(env,now,options={})=>({agents:await residentsForPlanning(env),now,
  farmPlots:[],weather,careers,relationships:[],...options});
const plan=(a,t,context={})=>buildAgentDailyPlan(a,"配乐师",t,"制作舞台配乐",context);

describe.skipIf(!sqlite)("residents' daily life",()=>{
  it("covers each minute of the day once, including exact boundaries and midnight",t=>{
    const {person}=fixture(t);
    const agents=[person("a"),person("b")];
    expect(worldMoment(start-1)).toEqual({day:35,minute:1439,hour:1439/60});
    expect(worldMoment(start)).toEqual({day:36,minute:0,hour:0});
    for(const a of agents){
      for(const day of [0,1,4,7,16]){
        const slots=plan(a,0,{day});
        for(const slot of slots){
          expect(slot.endHour).toBeGreaterThan(slot.startHour);
          const live=plan(a,slot.startHour,{day}).filter(s=>s.status==="active");
          expect(live.map(s=>s.id)).toEqual([slot.id]);
        }
        expect(slots.filter(s=>s.kind==="meal").length).toBeGreaterThanOrEqual(3);
        expect(slots[0].startHour).toBe(0);
        expect(slots.at(-1).endHour).toBe(24);
        expect(slots.slice(1).every((s,i)=>s.startHour===slots[i].endHour)).toBe(true);
      }
    }
    const rhythm=(a,day)=>plan(a,10,{day}).map(s=>s.timeLabel);
    expect(rhythm(agents[0],5)).not.toEqual(rhythm(agents[0],6));
    expect(rhythm(agents[0],5)).not.toEqual(rhythm(agents[1],5));
    expect(plan(agents[0],10).find(s=>s.status==="active").title).toContain("制作舞台配乐");
  });
  it("schedules overnight work with an uninterrupted daytime sleep",t=>{
    const {person}=fixture(t);
    const night=buildAgentDailyPlan(person("b"),"夜班调度员",3.97);
    expect(night.find(s=>s.status==="active").kind).toBe("work");
    const rest=night.filter(s=>s.kind==="sleep");
    expect(rest).toHaveLength(1);
    expect(rest[0].endHour-rest[0].startHour).toBeGreaterThan(7);
    expect(night.every((s,i)=>s.startHour<s.endHour&&(!i||night[i-1].endHour===s.startHour))).toBe(true);
  });
  it("adapts to fatigue and storms and excludes manual avatars and committed work",async t=>{
    const {env,db,insert,person,query}=fixture(t);
    insert("guest",72,1200,true);
    db.exec("UPDATE agents SET status='working' WHERE id='a'");
    const b=person("b");
    expect(plan({...b,energy:14},10).find(s=>s.status==="active")).toMatchObject({kind:"rest",venue:"home"});
    const storm=plan(b,0,{weather:"typhoon"});
    expect(storm.some(s=>["road","coast","market","plaza","farm"].includes(s.venue))).toBe(false);
    await advanceDailyLife(env,await input(env,at(10)));
    expect(query("SELECT COUNT(*) n FROM resident_visits").n).toBe(1);
    expect(person("a").status).toBe("working");
    expect(person("guest").position.x).toBe(0);
    db.exec("UPDATE agents SET traits_json=json_set(traits_json,'$.autoPilot',1) WHERE id='guest'");
    await advanceDailyLife(env,await input(env,at(10.1)));
    expect(query("SELECT count(*) n FROM resident_visits").n).toBe(2);
  });
  it("uses arrival records instead of declaring unobserved plans complete and applies effects once",async t=>{
    const {env,person,query}=fixture(t);
    const people=await residentsForPlanning(env);
    const before=person("b").energy;
    const preview=await input(env,at(10));
    assignVisits(preview,[]);
    expect(preview.agents.every(a=>a.visit && !a.visit.recorded)).toBe(true);
    expect(query("SELECT count(*) n FROM resident_visits").n).toBe(0);
    const a=await input(env,at(10));
    const results=await Promise.all([advanceDailyLife(env,a),advanceDailyLife(env,a)]);
    expect(results.flatMap(r=>r.actors)).toHaveLength(0);
    expect(person("b").energy).toBe(before);
    expect(query("SELECT count(*) n FROM resident_visits").n).toBe(2);
    const late=await input(env,at(10.81));
    const claimed=await Promise.all([advanceDailyLife(env,late),advanceDailyLife(env,late)]);
    expect(claimed.flatMap(r=>r.actors).filter(a=>a.id==="b")).toHaveLength(1);
    const after=person("b").energy;
    expect(after).toBeLessThan(before);
    await advanceDailyLife(env,await input(env,at(10.98)));
    expect(person("b").energy).toBe(after);
    const history=await dailyHistory(env,person("b"),"配乐师","制作舞台配乐",weather,at(12.99),people,[]);
    expect(history.find(s=>s.id==="morning-work").status).toBe("done");
    expect(history.find(s=>s.id==="breakfast").status).toBe("elapsed");
    expect(history.find(s=>s.id==="morning-work").title).toContain("制作舞台配乐");
  });
  it("matches both sides of an evening invitation without double-booking a seat",async t=>{
    const {env,person}=fixture(t);
    const pair=[person("a"),person("b")];
    const relationships=[{agentAId:"a",agentBId:"b",affinity:100}];
    const day=Array.from({length:30},(_,i)=>i).find(d=>eveningMeetings(pair,relationships,d).size===2);
    expect(day).toBeDefined();
    const now=day*WORLD_DAY_MS+20*WORLD_HOUR_MS;
    await advanceDailyLife(env,await input(env,now,{relationships}));
    const visits=await readCurrentVisits(env,now);
    const [a,b]=visits.map(v=>JSON.parse(v.visit_json));
    expect(a.kind).toBe("meet");
    expect(a.venue).toBe(b.venue);
    expect(a.stop).not.toBe(b.stop);
    expect(a.companionId).not.toBe(b.companionId);
    const result=await advanceDailyLife(env,await input(env,now+59000,{relationships}));
    expect(result.actors).toHaveLength(1);
  });
  it("simulates a populated day without duplicate rewards or a shared seat",async t=>{
    const {env,insert,query}=fixture(t);
    for(let i=2;i<24;i++)insert("resident"+i,100+i,900);
    const places=new Set(),actions=new Set(),interactions=new Set();
    for(let now=start;now<start+WORLD_DAY_MS;now+=18_000){
      const current=await input(env,now);
      const {present,actors}=await advanceDailyLife(env,current);
      expect(actors.length).toBeLessThanOrEqual(3);
      for(const actor of actors){
        const key=[actor.id,actor.visit.day,actor.visit.id].join("/");
        expect(interactions.has(key)).toBe(false);
        interactions.add(key);
      }
      for(const a of present){
        places.add(a.visit.venue);actions.add(a.visit.kind);
        expect(a.energy>=5&&a.energy<=100).toBe(true);
      }
      const visits=await readCurrentVisits(env,now);
      expect(visits).toHaveLength(24);
      expect(new Set(visits.map(v=>JSON.parse(v.visit_json).stop)).size).toBe(24);
    }
    const expected=plan((await residentsForPlanning(env))[0],0).length;
    expect(query("SELECT COUNT(*) n FROM resident_visits").n).toBe(24*expected);
    expect(query("SELECT MIN(n) n FROM (SELECT COUNT(*) n FROM resident_visits GROUP BY agent_id)").n).toBe(expected);
    expect([...places]).toEqual(expect.arrayContaining(["home","lobby","lab","plaza","cafe","road","market"]));
    expect([...actions]).toEqual(expect.arrayContaining(["drive","meal","rest","sleep","read","walk","shop"]));
  },30000);
});

