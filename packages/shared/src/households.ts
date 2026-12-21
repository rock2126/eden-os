import {WORLD_DAY_MS} from "./worldClock";
import {residentLook,residentSeed,type ResidentModel} from "./appearance";
import {ADULT_AGE_TICKS} from "./lifecycle";
import type {AgentProfile,RelationshipRecord} from "./index";

/** Digital time. Founders are adults. Later generations born through the lifecycle
 * pipeline (appearance v1) reach adulthood at 18 sim-years (90 age_ticks), while
 * legacy fixtures without an appearance record retain the 18-day fallback. */
export function adultResident(a:AgentProfile,now:number){
  if(a.traits?.isHumanAvatar)return true;
  if(a.ageYears!=null&&a.ageYears<18)return false;
  if(a.generation===1)return true;
  if(a.traits?.appearance?.version===1&&a.ageTicks!=null){
    return a.ageYears!=null?a.ageYears>=18:a.ageTicks>=ADULT_AGE_TICKS;
  }
  return now-a.createdAt>=18*WORLD_DAY_MS;
}

export const hotels=[
  {id:"luna",name:"月湾情侣酒店",sign:"LUNA",x:-20,z:20.36,w:5.8,d:5.35,accent:"#d99885"},
  {id:"tide",name:"潮汐情侣酒店",sign:"THE TIDE",x:12.1,z:20.56,w:5.92,d:5.15,accent:"#6bafa9"},
] as const;
export type HotelId=typeof hotels[number]["id"];
export type Booking={room:HotelId;side:-1|1;seed:number};

export function kinship(people:Pick<AgentProfile,"id"|"parentAId"|"parentBId">[]){
  const byId=new Map(people.map(a=>[a.id,a]));
  const cache=new Map<string,Set<string>>();
  function ancestors(id:string){
    const known=cache.get(id);
    if(known)return known;
    const seen=new Set<string>();
    const pending=[id];
    while(pending.length){
      const key=pending.pop()!;
      if(seen.has(key))continue;
      seen.add(key);
      const person=byId.get(key);
      if(person?.parentAId)pending.push(person.parentAId);
      if(person?.parentBId)pending.push(person.parentBId);
    }
    cache.set(id,seen);
    return seen;
  }
  return (a:string,b:string)=>{
    const other=ancestors(b);
    for(const ancestor of ancestors(a))if(other.has(ancestor))return true;
    return false;
  };
}

// Early worlds promoted almost every high affinity edge to "partner".
// Resolve commitments without changing the original relationship records.
// Work shifts, today's mood and the day seed affect individual invitations,
// never the identity of an existing partner.
export function committedPartners(people:AgentProfile[],links:RelationshipRecord[],now:number,
    familyOf=kinship(people)){
  const residents=new Map(people.map(p=>[p.id,p]));
  const pairs=new Map<string,string>();
  const choices:{a:string;b:string;score:number}[]=[];
  for(const link of links){
    const married=link.stage==="married";
    if(!married&&link.stage!=="partner")continue;
    const [a,b]=link.agentAId<link.agentBId?[link.agentAId,link.agentBId]:[link.agentBId,link.agentAId];
    const left=residents.get(a),right=residents.get(b);
    if(left?.status==="ascended"||right?.status==="ascended")continue;
    if(familyOf(a,b)||(left&&!adultResident(left,now))||(right&&!adultResident(right,now)))continue;
    // Honour commitments to an absent spouse too. Neither family ties
    // nor manual avatars can generate a new automatic match here.
    if(!married&&(!left||!right||left.traits.isHumanAvatar||right.traits.isHumanAvatar||
        link.affinity<56||link.trust<34))continue;
    const attachment=(id:string,other:string)=>residentSeed("bond/"+id+"/"+other)%1000/1000;
    const mutual=Math.min(attachment(a,b),attachment(b,a));
    const score=(married?2000:0)+(link.childrenCount?320+Math.min(5,link.childrenCount)*12:0)
      +link.affinity+.65*link.trust+39*mutual;
    choices.push({a,b,score});
  }
  choices.sort((a,b)=>b.score-a.score||a.a.localeCompare(b.a)||a.b.localeCompare(b.b));
  for(const {a,b} of choices){
    if(pairs.has(a)||pairs.has(b))continue;
    pairs.set(a,b);
    pairs.set(b,a);
  }
  return pairs;
}

export function datePreference(a:AgentProfile,b:AgentProfile,day:number,married:boolean){
  if(a.traits.isHumanAvatar||a.mood<42||a.traits.romanceDrive<.39)return false;
  const interest=(married?.6:.25)+.56*a.traits.romanceDrive+.12*a.traits.sociability;
  return residentSeed(day+"/date/"+a.id+"/"+b.id)%1000<1000*interest;
}

// The legacy records do not store a separate reproductive profile. Use the
// original adult rig only for automatic family planning, never for careers.
const femaleModels=new Set<ResidentModel>([
  "journal","artist","designer","director","runner","cove","pearl","willow","ochre","orchid","iris","dawn"
]);

export function planFamily(a:AgentProfile,b:AgentProfile,link:RelationshipRecord|undefined,
                           family:boolean,now:number,day:number,population:number,maxPopulation=24){
  if(!link||family||population>=maxPopulation||link.affinity<90||link.trust<75||
    !["married","partner"].includes(link.stage)||now-link.lastIntimateAt<=120_000)return false;
  const oppositeSex=a.gender&&b.gender
    ? a.gender!==b.gender
    : femaleModels.has(residentLook(a).model)!==femaleModels.has(residentLook(b).model);
  if(!oppositeSex)return false;
  const ready=(p:AgentProfile,other:AgentProfile)=>
    adultResident(p,now)&&!p.traits.isHumanAvatar&&p.balanceCredits>=300&&p.energy>=36&&p.mood>=50&&
    p.traits.romanceDrive>=.48&&residentSeed("family/"+day+"/"+p.id+"/"+other.id)%1000<
      (300+600*p.traits.romanceDrive)/(1+link.childrenCount*.62);
  return ready(a,b)&&ready(b,a);
}
