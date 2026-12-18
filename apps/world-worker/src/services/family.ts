import {adultResident,kinship,type AgentProfile} from "@eden/shared";
import type {Env} from "../env";

// The manual routes can override the affinity threshold, but share the
// same age and lineage checks as the planner. Include hibernated ancestors.
export async function requireAdultPair(env:Env,a:AgentProfile,b:AgentProfile){
  const now=Date.now();
  if(!adultResident(a,now)||!adultResident(b,now))throw new Error("需要两位已成年的居民");
  if(a.id===b.id)throw new Error("请选择两位不同的居民");
  if(!a.parentAId&&!a.parentBId&&!b.parentAId&&!b.parentBId)return;
  const {results}=await env.DB.prepare("SELECT id, parent_a_id AS parentAId, parent_b_id AS parentBId FROM agents")
    .all<Pick<AgentProfile,"id"|"parentAId"|"parentBId">>();
  if(kinship(results)(a.id,b.id))throw new Error("亲属之间可以探访，无法约会、登记结婚或共同育儿");
}
