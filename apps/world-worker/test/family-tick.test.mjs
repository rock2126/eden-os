import {describe,it,expect,vi} from "vitest";
import {buildAgentDailyPlan,eveningMeetings,planFamily,residentLook,WORLD_DAY_MS as fullDay,
  WORLD_HOUR_MS as fullHour} from "@eden/shared";
import {GENESIS_AGENTS} from "../src/seed";
import {getWorldSnapshot,runWorldTick} from "../src/services/world-engine";
import {marryOrDivorce} from "../src/services/civilization-engine";
import {readCurrentVisits,residentsForPlanning} from "../src/services/daily-life";
import {executeBreedingPipeline,recombineGenome} from "../src/workflows/breeding-workflow";
import {fixture,sqlite} from "./life-fixture.mjs";

// Only the Workers host class is absent in Node. The world tick, D1 queries,
// registration, inheritance, family ledger and fallback memories are real.
vi.mock("cloudflare:workers",()=>({WorkflowEntrypoint:class{}}));

describe.skipIf(!sqlite)("family planning through the world engine",()=>{
  it("registers one child after the joint stay, with a stable number, inherited appearance and two contributions",async t=>{
    const {env,db,person,query,insert}=fixture(t);
    // Existing seed services reference founders by id. Keep them out of
    // today's schedule so the test follows only the two guests.
    for(const founder of GENESIS_AGENTS)insert(founder.id,5);
    db.exec("UPDATE agents SET status='hibernated' WHERE id NOT IN ('a','b')");
    db.exec("UPDATE agents SET traits_json=json_set(traits_json,'$.romanceDrive',.96),balance_credits=930,energy=86,mood=93 WHERE id IN ('a','b')");
    db.exec("INSERT INTO relationships(agent_a_id,agent_b_id,stage,affinity,trust) VALUES ('a','b','married',99,98)");
    const a=person("a"),b=person("b");
    const link={agentAId:"a",agentBId:"b",stage:"married",trust:98,affinity:99,childrenCount:0,lastIntimateAt:0};
    const meeting=d=>eveningMeetings([a,b],[link],d).get("a");
    const day=Array.from({length:128},(_,i)=>40+i).find(d=>meeting(d)?.booking&&planFamily(a,b,link,false,d*fullDay,d,12));
    expect(day).toBeDefined();
    const plan=buildAgentDailyPlan(a,"composer",20,undefined,{day,meeting:meeting(day)});
    const start=id=>day*fullDay+Math.round(plan.find(s=>s.id===id).startHour*fullHour)+15;
    const clock=vi.spyOn(Date,"now");
    t.onTestFinished(()=>clock.mockRestore());
    const tick=async now=>{clock.mockReturnValue(now);return runWorldTick(env)};
    for(const id of ["visit","evening","sleep"])await tick(start(id));
    const visits=(await readCurrentVisits(env,start("sleep"))).map(r=>JSON.parse(r.visit_json));
    expect(visits).toHaveLength(2);
    expect(visits.every(v=>v.venue==="hotel"&&v.kind==="sleep")).toBe(true);
    const at=Math.max(...visits.map(v=>v.arrivesAt));
    const children=()=>query("SELECT COUNT(*) n FROM agents WHERE parent_a_id='a' AND parent_b_id='b'").n;
    await tick(at+23000);
    expect(children()).toBe(0);
    const {events}=await tick(at+25000);
    const event=events.find(e=>e.type==="birth");
    expect(event).toBeDefined();
    expect(children()).toBe(1);
    const child=person(event.toAgentId);
    const genome=recombineGenome(a,b,child.citizenNumber);
    expect(child.citizenNumber).toBe(3+GENESIS_AGENTS.length);
    expect(child.name).toBe(genome.childName);
    expect(residentLook(child)).toEqual(genome.traits.appearance);
    expect(child.generation).toBe(2);
    expect(child.balanceCredits).toBe(300+query("SELECT birth_subsidy_credits AS n FROM city_state WHERE id=1").n);
    expect(query("SELECT COUNT(*) n FROM agent_memories_fallback WHERE profile_id=?","agent:"+child.id).n).toBeGreaterThan(0);
    expect(query("SELECT COUNT(*) n FROM soul_commits WHERE agent_id=?",child.id).n).toBe(1);
    await tick(at+28000);
    const replay=await executeBreedingPipeline(env,{agentAId:"b",agentBId:"a",workflowId:"auto-breed-"+day+"-a-b"});
    expect(replay.child.id).toBe(child.id);
    expect(children()).toBe(1);
    for(const p of [a,b])expect(person(p.id).balanceCredits).toBe(p.balanceCredits-150);
    expect(query("SELECT COUNT(*) n FROM world_events WHERE type='birth' AND to_agent_id=?",child.id).n).toBe(1);
    expect(query("SELECT children_count n FROM relationships WHERE agent_a_id='a' AND agent_b_id='b'").n).toBe(1);
    const snapshot=await getWorldSnapshot(env);
    const born=snapshot.agents.find(p=>p.id===child.id);
    expect(residentLook(born)).toEqual(residentLook(child));
    expect(born.citizenNumber).toBe(child.citizenNumber);
  });

  it("checks maturity and ancestry before manual actions, including a sleeping ancestor",async t=>{
    const {env,db,insert,person,query}=fixture(t);
    insert("c",1);
    db.exec("UPDATE agents SET status='hibernated' WHERE id='b'");
    db.exec("UPDATE agents SET generation=2,parent_a_id='b' WHERE id IN ('a','c')");
    expect((await residentsForPlanning(env)).some(a=>a.id==="b")).toBe(true);
    const manual={agentAId:"a",agentBId:"c",workflowId:"manual-1",forceBreeding:true};
    await expect(executeBreedingPipeline(env,manual)).rejects.toThrow("亲属");
    await expect(marryOrDivorce(env,{...manual,action:"marry"})).rejects.toThrow("亲属");
    db.prepare("UPDATE agents SET parent_a_id=NULL,created_at=? WHERE id='c'").run(Date.now());
    await expect(executeBreedingPipeline(env,manual)).rejects.toThrow("成年");
    await expect(marryOrDivorce(env,{...manual,action:"marry"})).rejects.toThrow("成年");
    expect(person("a").balanceCredits).toBe(410);
    expect(query("SELECT COUNT(*) AS n FROM ledger_entries").n).toBe(0);
    expect(query("SELECT COUNT(*) AS n FROM citizen_registry").n).toBe(3);
  });
});
