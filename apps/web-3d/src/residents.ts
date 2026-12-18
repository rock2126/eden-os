import {getProfessionMeta, type AgentProfile, type AgentCareerRecord} from "@eden/shared";

export function citizenCode(resident: Pick<AgentProfile,"generation"|"citizenNumber">) {
  return `E${String(resident.generation).padStart(2,"0")}-${String(resident.citizenNumber??0).padStart(4,"0")}`;
}

export function occupation(person:AgentProfile,careers?:AgentCareerRecord[]) {
  const job=careers?.find(entry=>entry.agentId===person.id);
  return getProfessionMeta(job?.profession,job?.service).zhName;
}

export function matchesCitizenCode(code:string,query:string){
  const q=query.trim().replace(/[\s#-]/g,"").toUpperCase();
  if (!q) return false;
  if (/^\d{1,}$/.test(q)) return code.split("-")[1]===q.padStart(4,"0");
  return code.replace("-","").startsWith(q);
}

export {residentSeed,residentLook,residentModels,wardrobe,type ResidentModel} from "@eden/shared";
