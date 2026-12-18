import { readFileSync,readdirSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { LedgerService,rowToAgentProfile } from "../src/services/ledger";
import { commitCareerChoice,setAgentProfession } from "../src/services/career-engine";
import { GENESIS_AGENTS } from "../src/seed";
import { moveHumanAvatar,interactAsHumanAvatar,postAsHumanAvatar } from "../src/services/human-avatar-engine";

vi.mock("../src/services/world-engine",()=>({appendEvent:vi.fn()}));

// Exercise the actual migrations and parameterized statements, including
// conflicts and transaction rollback. Node 22.13+ provides SQLite directly.
const sqlite=process.getBuiltinModule?.("node:sqlite");
const dir=new URL("../migrations/",import.meta.url);
const scripts=readdirSync(dir).filter(f=>f.endsWith(".sql")).sort()
  .map(f=>readFileSync(new URL(f,dir),"utf8"));

function fixture(test){
  const db=new sqlite.DatabaseSync(":memory:");
  test.onTestFinished(()=>db.close());
  db.exec("PRAGMA foreign_keys=ON");
  for(const script of scripts.slice(0,5))db.exec(script);
  function insert(id,time,credits=400,human=false){
    const traits={...GENESIS_AGENTS[0].traits,skills:["录音"],isHumanAvatar:human};
    db.prepare(`INSERT INTO agents (id,name,avatar_seed,artifact_repo,balance_credits,traits_json,created_at)
       VALUES (?,?,?,?,?,?,?)`).run(id,id,"initial-"+id,"soul-"+id,credits,JSON.stringify(traits),time);
  }
  insert("b",18,1496);
  insert("a",9,410);
  db.exec("INSERT INTO agent_careers(agent_id,profession,xp,level,updated_at) VALUES ('b','artist',95,1,1)");
  for(const script of scripts.slice(5))db.exec(script);
  const d1={
    prepare(query){
      const stmt=db.prepare(query);
      return {
        args:[],
        bind(...values){this.args=values;return this;},
        first(){return stmt.get(...this.args)??null;},
        all(){return {results:stmt.all(...this.args)};},
        run(){return {meta:stmt.run(...this.args)};},
      };
    },
    async batch(stmts){
      db.exec("BEGIN");
      try{
        const rows=stmts.map(s=>s.run());
        db.exec("COMMIT");
        return rows;
      }catch(error){
        db.exec("ROLLBACK");
        throw error;
      }
    },
  };
  const query=(q,...args)=>db.prepare(q).get(...args);
  const person=id=>rowToAgentProfile(query(`SELECT a.*,r.number AS citizen_number FROM agents a
     JOIN citizen_registry r ON a.id=r.agent_id WHERE a.id=?`,id));
  function career(id){
    const r=query("SELECT * FROM agent_careers WHERE agent_id=?",id);
    return {...r,agentId:id,chosenAt:r.chosen_at};
  }
  return {db,env:{DB:d1},ledger:new LedgerService(d1),person,career,query,insert};
}

const offer={profession:"海岸录音师",service:"收录潮汐声",agentId:"b"};
const birth={parentAId:"a",parentBId:"b",childId:"c",workflowId:"wf-1",perParentCredits:150};

describe.skipIf(!sqlite)("citizen registry and work ledger",()=>{
  it("orders the backfill by registration, reserves birth numbers and never recycles them",async t=>{
    const {person,ledger,insert,query,db}=fixture(t);
    expect([person("a").citizenNumber,person("b").citizenNumber]).toEqual([1,2]);
    const result=await ledger.lockBirthFund(birth);
    expect(result).toEqual({childId:"c",childSeedBalance:300,replay:false});
    const replay=await ledger.lockBirthFund({...birth,childId:"another-id"});
    expect(replay).toEqual({...result,replay:true});
    expect(query("SELECT COUNT(*) n FROM ledger_entries").n).toBe(2);
    insert("c",0);
    expect(person("c").citizenNumber).toBe(3);
    expect(person("a").balanceCredits).toBe(260);
    expect(person("a").modelTier).toBe("economy");
    expect(person("b").balanceCredits).toBe(1346);
    db.exec("DELETE FROM agents WHERE id='c'");
    insert("d",0);
    expect(person("d").citizenNumber).toBe(4);
  });
  it("prevents overlapping births from debiting the same credits twice",async t=>{
    const {db,ledger,query,person}=fixture(t);
    db.exec("UPDATE agents SET balance_credits=160 WHERE id='a'");
    const tasks=await Promise.allSettled([ledger.lockBirthFund(birth),ledger.lockBirthFund({...birth,workflowId:"wf-2",childId:"d"})]);
    expect(tasks.filter(q=>q.status==="fulfilled")).toHaveLength(1);
    expect(person("a").balanceCredits).toBe(10);
    expect(query("SELECT COUNT(*) n FROM citizen_registry").n).toBe(3);
    expect(query("SELECT COUNT(*) n FROM ledger_entries").n).toBe(2);
  });
  it("preserves legacy XP, saves refusals separately, and ignores stale decisions",async t=>{
    const {env,career,person,db,query}=fixture(t);
    expect(career("b")).toMatchObject({source:"legacy",xp:95,profession:"artist",service:""});
    const accepted=await setAgentProfession(env,offer);
    expect(accepted.accepted).toBe(true);
    expect(career("b")).toMatchObject({...offer,xp:95,source:"invitation"});
    const stale=await commitCareerChoice(env,person("b"),{profession:"声音设计",service:"",reason:"我想尝试一下。"},"self");
    expect(stale).toBe(false);
    db.exec("UPDATE agents SET energy=15 WHERE id='b'");
    const answer=await setAgentProfession(env,{agentId:"b",profession:"艺术家"});
    expect(answer.accepted).toBe(false);
    expect(career("b")).toMatchObject({...offer,xp:95});
    expect(query("SELECT * FROM career_invitations WHERE agent_id='b'")).toMatchObject({accepted:0,reason:answer.reason});
    expect(query("SELECT COUNT(*) n FROM soul_commits").n).toBe(1);
  });
  it("accepts a human's direct choice and opts out of offers when exploring",async t=>{
    const {env,insert,career}=fixture(t);
    insert("human",28,500,true);
    await setAgentProfession(env,{agentId:"human",profession:"古籍修复师",service:"修补古书"});
    expect(career("human")).toMatchObject({profession:"古籍修复师",source:"avatar",service:"修补古书"});
    await setAgentProfession(env,{agentId:"human",profession:"自由探索",service:"修补古书"});
    expect(career("human")).toMatchObject({profession:"exploring",service:""});
  });
  it("keeps autonomous residents independent when a stale avatar binding is used",async t=>{
    const {env,insert,person}=fixture(t);
    const before=person("a");
    await expect(moveHumanAvatar(env,{avatarId:"a",x:2,z:5})).rejects.toThrow("人类分身");
    await expect(interactAsHumanAvatar(env,{avatarId:"a",targetAgentId:"b",kind:"gift"})).rejects.toThrow("人类分身");
    await expect(postAsHumanAvatar(env,{avatarId:"a",content:"今日散步"})).rejects.toThrow("人类分身");
    expect(person("a")).toEqual(before);
    insert("human",30,500,true);
    const id=person("human").citizenNumber;
    const moved=await moveHumanAvatar(env,{avatarId:"human",x:2,z:5});
    expect(moved).toMatchObject({citizenNumber:id,position:{x:2,z:5},traits:{isHumanAvatar:true}});
  });
  it("conserves credits, adjusts both tiers, advances experience and handles a retry",async t=>{
    const {env,ledger,person,career,query}=fixture(t);
    await setAgentProfession(env,offer);
    const buyer=person("a"),provider=person("b"),job=career("b");
    const paid=await ledger.bookCareerService(buyer,provider,job,111);
    expect(paid?.fee).toBe(15);
    expect(person("a")).toMatchObject({balanceCredits:395,modelTier:"economy"});
    expect(person("b")).toMatchObject({balanceCredits:1511,modelTier:"premium"});
    expect(career("b")).toMatchObject({xp:120,level:2});
    expect(await ledger.bookCareerService(buyer,provider,career("b"),111)).toBeNull();
    expect(query("SELECT COUNT(*) n FROM ledger_entries").n).toBe(1);
    expect(person("a").balanceCredits+person("b").balanceCredits).toBe(1906);
    expect(career("b").xp).toBe(120);
  });
  it("rejects a withdrawn service, a stale location, an absent budget and a manual buyer",async t=>{
    const {env,ledger,db,person,career,query,insert}=fixture(t);
    await setAgentProfession(env,offer);
    const buyer=person("a"),provider=person("b"),job=career("b");
    insert("h",56,400,true);
    expect(await ledger.bookCareerService(person("h"),provider,job,7)).toBeNull();
    db.exec("UPDATE agents SET pos_x=7 WHERE id='b'");
    expect(await ledger.bookCareerService(buyer,provider,job,7)).toBeNull();
    db.exec("UPDATE agents SET balance_credits=20 WHERE id='a'");
    expect(await ledger.bookCareerService(buyer,person("b"),job,8)).toBeNull();
    db.exec("UPDATE agents SET balance_credits=400 WHERE id='a'; UPDATE agent_careers SET service='' WHERE agent_id='b'");
    expect(await ledger.bookCareerService(buyer,person("b"),job,9)).toBeNull();
    expect(query("SELECT COUNT(*) n FROM ledger_entries").n).toBe(0);
    expect(career("b").xp).toBe(95);
  });
  it("rolls back a partial booking and retries cleanly after a write failure",async t=>{
    const {env,ledger,db,person,career,query}=fixture(t);
    await setAgentProfession(env,offer);
    db.exec("CREATE TRIGGER fail BEFORE UPDATE OF xp ON agent_careers BEGIN SELECT RAISE(ABORT,'forced'); END;");
    const book=()=>ledger.bookCareerService(person("a"),person("b"),career("b"),12);
    await expect(book()).rejects.toThrow("forced");
    expect(query("SELECT COUNT(*) n FROM ledger_entries").n).toBe(0);
    expect(person("a").balanceCredits).toBe(410);
    expect(person("b").balanceCredits).toBe(1496);
    db.exec("DROP TRIGGER fail");
    expect(await book()).toMatchObject({fee:15});
  });
});
