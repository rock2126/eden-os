import {describe,it,expect} from "vitest";
import {adultResident,committedPartners,buildAgentDailyPlan,eveningMeetings,kinship,planFamily,
  WORLD_DAY_MS as dayMs,WORLD_HOUR_MS as hourMs} from "@eden/shared";
import {advanceDailyLife,readCurrentVisits,residentsForPlanning} from "../src/services/daily-life";
import {fixture,sqlite} from "./life-fixture.mjs";

const link={agentAId:"a",agentBId:"b",stage:"married",affinity:99,trust:98,lastIntimateAt:0,childrenCount:0};
function couple(t){
  const {env,db,person}=fixture(t);
  db.prepare("UPDATE agents SET traits_json=json_set(traits_json,'$.romanceDrive',.96),energy=86,mood=93").run();
  const people=[person("a"),person("b")];
  const [a,b]=people;
  const days=Array.from({length:60},(_,i)=>i+40);
  const day=days.find(d=>eveningMeetings(people,[link],d).get("a")?.booking);
  expect(day).toBeDefined();
  const pair=eveningMeetings(people,[link],day);
  const at=hour=>day*dayMs+Math.round(hour*hourMs);
  const plan=buildAgentDailyPlan(a,"composer",20,undefined,{day,meeting:pair.get(a.id)});
  const start=id=>at(plan.find(s=>s.id===id).startHour)+25;
  const move=async now=>advanceDailyLife(env,{now,agents:await residentsForPlanning(env),
    careers:[],weather:"clear",relationships:[link],farmPlots:[]});
  const seats=async now=>(await readCurrentVisits(env,now)).map(r=>JSON.parse(r.visit_json));
  return {db,env,people,a,b,day,days,move,start,at,seats};
}

describe.skipIf(!sqlite)("two-person stays",()=>{
  it("books both seats and both bed sides, waits for both arrivals, then keeps the room over midnight",async t=>{
    const {start,move,seats,at}=couple(t);
    const date=start("visit");
    await move(date);
    const first=await seats(date);
    expect(first).toHaveLength(2);
    expect(first[0].booking.room).toBe(first[1].booking.room);
    expect(first[0].booking.side).toBe(-first[1].booking.side);
    expect(first[0].date).toBe(true);
    const evening=start("evening");
    await move(evening);
    const tea=await seats(evening);
    expect(tea[0].venue).toBe("hotel");
    expect(tea[0].stop).toContain("/tea/");
    expect(tea[1].booking.room).toBe(first[0].booking.room);
    const bed=start("sleep");
    const {actors}=await move(bed);
    expect(actors).toHaveLength(0);
    const stay=await seats(bed);
    expect(stay).toHaveLength(2);
    expect(stay[0].stop).not.toBe(stay[1].stop);
    expect(stay[0].stop).toContain("/sleep/");
    const last=Math.max(...stay.map(s=>s.arrivesAt));
    expect((await move(last+15000)).actors).toHaveLength(0);
    expect((await move(last+25000)).actors).toHaveLength(1);
    expect((await move(last+27000)).actors).toHaveLength(0);
    await move(at(24.01));
    const overnight=await seats(at(24.01));
    expect(overnight.map(s=>s.stop).sort()).toEqual(stay.map(s=>s.stop).sort());
    await move(at(33));
    expect((await seats(at(33))).some(s=>s.venue==="hotel")).toBe(false);
  });

  it("honours night shifts, withdrawal, manual avatars, maturity and common ancestry",t=>{
    const {a,b,day,days,at,people}=couple(t);
    expect(eveningMeetings(people,[link],day,[{agentId:"b",profession:"夜班医生"}]).get("a")?.booking).toBeUndefined();
    for(const person of [{...b,generation:2,createdAt:at(13)},{...b,parentAId:"a"},
      {...b,traits:{...b.traits,romanceDrive:0}},{...b,traits:{...b.traits,isHumanAvatar:true,autoPilot:true}},
      {...b,status:"working"}]){
      for(const d of days.slice(0,9))expect(eveningMeetings([a,person],[link],d).get("a")?.date).toBeFalsy();
    }
    const cousin=kinship([{...a,parentAId:"c"},{...b,parentBId:"d"},{id:"c",parentBId:"e"},{id:"d",parentAId:"e"}]);
    expect(cousin("a","b")).toBe(true);
    const child={...a,generation:2,createdAt:at(14)};
    expect(adultResident(child,at(14)+18*dayMs-1)).toBe(false);
    expect(adultResident(child,at(14)+18*dayMs)).toBe(true);
  });

  it("does not book a half room if a participant takes a job",async t=>{
    const {move,start,db,seats}=couple(t);
    await move(start("visit"));
    db.exec("UPDATE agents SET status='working' WHERE id='b'");
    await move(start("evening"));
    expect((await seats(start("evening"))).some(s=>s.venue==="hotel")).toBe(false);
  });

  it("checks family planning independently of a date and the automatic population ceiling",t=>{
    const {a,b,at,days}=couple(t);
    const ready=days.find(d=>planFamily(a,b,link,false,at(23),d,18));
    expect(ready).toBeDefined();
    expect(planFamily(a,b,link,false,at(23),ready,24)).toBe(false);
    expect(planFamily(a,b,link,true,at(23),ready,8)).toBe(false);
    expect(planFamily(a,b,{...link,stage:"friend"},false,at(23),ready,8)).toBe(false);
    expect(planFamily(a,{...b,balanceCredits:211},link,false,at(23),ready,8)).toBe(false);
    expect(planFamily(a,b,{...link,lastIntimateAt:at(22.5)},false,at(23),ready,8)).toBe(false);
  });

  it("keeps a consistent partner through busy evenings in a dense historical network",t=>{
    const {a,day,days}=couple(t);
    const people=Array.from({length:24},(_,i)=>({...a,id:"r"+i,name:"name"+i}));
    const edges=[];
    for(let i=0;i<24;i++)for(let j=i+1;j<24;j++){
      const stage=i===1&&j===16?"married":"partner";
      const childrenCount=i===4&&j===13?1:0;
      edges.push({...link,agentAId:people[i].id,agentBId:people[j].id,stage,childrenCount});
    }
    people[7].parentAId="r2";
    const pairs=committedPartners(people,edges,day*dayMs);
    expect(pairs.get("r1")).toBe("r16");
    expect(pairs.get("r4")).toBe("r13");
    expect(pairs.get("r7")).not.toBe("r2");
    expect(pairs.size).toBeGreaterThanOrEqual(22);
    const off=people.map((p,i)=>i===16?{...p,status:"working"}:p);
    expect(committedPartners(off,edges.slice().reverse(),day*dayMs)).toEqual(pairs);
    let social=0,dates=0,stay=0;
    for(const d of days){
      const meetings=eveningMeetings(d%2?people:off,edges,d);
      for(const [id,invite] of meetings){
        expect(meetings.get(invite.id)?.id).toBe(id);
        if(!invite.date){social++;continue}
        expect(pairs.get(id)).toBe(invite.id);
        if(invite.booking)stay++;
        dates++;
      }
    }
    expect(social).toBeGreaterThan(60);
    expect(dates).toBeGreaterThan(60);
    expect(stay).toBeGreaterThan(60);
    expect(edges.filter(r=>r.stage==="partner")).toHaveLength(275);
  });
});
