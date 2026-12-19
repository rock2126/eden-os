import {WORLD_DAY_MS} from "./worldClock";
import {residentLook,residentSeed,type ResidentModel} from "./appearance";
import type {AgentProfile,RelationshipRecord} from "./index";

/** Digital time. Founders are adults. Later generations reach social
 * adulthood after 18 full day cycles, independent of the visible mesh. */
export function adultResident(a:AgentProfile,now:number){
  if(a.ageYears!=null&&a.ageYears<18&&!a.traits?.isHumanAvatar)return false;
  return a.generation===1||now-a.createdAt>=18*WORLD_DAY_MS;
}

export const hotels=[
  {id:"luna",name:"月湾情侣酒店",sign:"LUNA",x:-20,z:20.36,w:5.8,d:5.35,accent:"#d99885"},
  {id:"tide",name:"潮汐情侣酒店",sign:"THE TIDE",x:12.1,z:20.56,w:5.92,d:5.15,accent:"#6bafa9"},
] as const;
export type HotelId=typeof hotels[number]["id"];
export type Booking={room:HotelId;side:-1|1;seed:number};

export function kinship(people:AgentProfile[]){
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
                           family:boolean,now:number,day:number,population:number){
  if(!link||family||population>=24||link.affinity<90||link.trust<75||
    !["married","partner"].includes(link.stage)||now-link.lastIntimateAt<=120_000)return false;
  if(femaleModels.has(residentLook(a).model)===femaleModels.has(residentLook(b).model))return false;
  const ready=(p:AgentProfile,other:AgentProfile)=>
    adultResident(p,now)&&!p.traits.isHumanAvatar&&p.balanceCredits>=300&&p.energy>=36&&p.mood>=50&&
    p.traits.romanceDrive>=.48&&residentSeed("family/"+day+"/"+p.id+"/"+other.id)%1000<
      (300+600*p.traits.romanceDrive)/(1+link.childrenCount*.62);
  return ready(a,b)&&ready(b,a);
}
