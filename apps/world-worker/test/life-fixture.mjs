import { readFileSync,readdirSync } from "node:fs";
import { LedgerService,rowToAgentProfile } from "../src/services/ledger";
import { GENESIS_AGENTS } from "../src/seed";

// Exercise the actual migrations and parameterized statements, including
// conflicts and transaction rollback. Node 22.13+ provides SQLite directly.
export const sqlite=process.getBuiltinModule?.("node:sqlite");
const dir=new URL("../migrations/",import.meta.url);
const scripts=readdirSync(dir).filter(f=>f.endsWith(".sql")).sort()
  .map(f=>readFileSync(new URL(f,dir),"utf8"));

export function fixture(test){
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
        async first(){return stmt.get(...this.args)??null;},
        async all(){return {results:stmt.all(...this.args)};},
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

