import {
  computeAgeBodyScale, computeAgePaceMultiplier, computeLifeStage, GENDER_META, LIFE_STAGE_META,
  getProfessionMeta, residentLook, type AgentProfile, type AgentCareerRecord,
} from "@eden/shared";

// Snapshots cached before lifecycle migration have no age, stage or gender.
// Use neutral display values only. Eligibility checks must keep the original data.
const unknownGender={zhName:"未登记",symbol:"",color:"#94a3b8"};
const unknownStage={summary:"年龄未同步",shortLabel:"待同步",emoji:"",color:"#94a3b8"};
function stageId(agent:AgentProfile) {
  if (Object.hasOwn(LIFE_STAGE_META,agent.lifeStage)) return agent.lifeStage;
  if (Number.isFinite(agent.ageYears)) return computeLifeStage(agent.ageYears,agent.traits.isHumanAvatar);
}
export const genderOf=(agent:AgentProfile)=>GENDER_META[agent.gender]??unknownGender;
export function stageOf(agent:AgentProfile) {
  const stage=stageId(agent);
  return stage ? LIFE_STAGE_META[stage] : unknownStage;
}
export function ageLabel(agent:AgentProfile) {
  if(agent.traits.isHumanAvatar)return "永生";
  return Number.isFinite(agent.ageYears) ? `${agent.ageYears}岁` : "年龄未同步";
}

// Pace changes must not invalidate the material cache or the resident's portrait.
export function currentPace(agent:AgentProfile,look=residentLook(agent)) {
  const stage=stageId(agent);
  return stage ? Number((look.pace*computeAgePaceMultiplier(stage)).toFixed(4)) : look.pace;
}

export function currentLook(agent:AgentProfile) {
  const look=residentLook(agent);
  const height=Number.isFinite(agent.ageYears) ? computeAgeBodyScale(agent.ageYears,agent.traits.isHumanAvatar) : 1;
  if(height===1)return look;
  return {...look,
    height:Number((look.height*height).toFixed(4)),
    width:Number((look.width*(.86+.14*height)).toFixed(4)),
  };
}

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

export function siblingsOf(child:AgentProfile, residents:AgentProfile[]) {
  const {parentAId:a,parentBId:b}=child;
  if (!a || !b) return [];
  return residents.filter(p=>p.id!==child.id && (
    (p.parentAId===a && p.parentBId===b) || (p.parentAId===b && p.parentBId===a)
  ));
}

export {residentSeed,residentLook,residentModels,wardrobe,type ResidentModel} from "@eden/shared";
