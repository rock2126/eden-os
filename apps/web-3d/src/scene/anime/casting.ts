import {ADULT_AGE_YEARS,residentModels,residentSeed,type AgentProfile,type ResidentAppearance} from "@eden/shared";
import type {Visitor} from "../coastMotion";
import type {Uniform} from "../DockGear";

export const dailyBodies=["artist","broker","designer","fern","mei","shawn"] as const;
type Identity=Pick<AgentProfile,"ageYears"|"gender"|"citizenNumber">;
const familyWomen=new Set(["journal","artist","designer","writer","director","runner","cove","pearl","willow","orchid","iris","dawn"]);

// Both the profile card and the live rig use this selection. The casting
// key is independent of occupation, activity, arrival order and weather.
export function illustration(look:ResidentAppearance,person?:Identity,visitor?:Visitor,uniform?:Uniform){
  if(visitor)return {maris:32,dune:33,coral:34,lagoon:35}[visitor];
  const female=person?.gender==="female"||person?.gender!=="male"&&familyWomen.has(look.model);
  const age=person?.ageYears??(uniform?38:30);
  const family=look.skin[look.blend>.5?1:0];
  const key=residentSeed(look.skin.join("/")+"/"+look.seed+"/"+(person?.citizenNumber??""));
  if(age<ADULT_AGE_YEARS)return (female?10:14)+(key&1);
  if(age>=68){
    // Consecutive founders should keep distinct faces as they age.
    const g=(person?.citizenNumber??key)%5;
    return (g===4?8:16+g)+(female?0:4);
  }
  if(age>=49)return female?[9,24,25,26,27][key%5]:[13,28,29,30,31][key%5];
  const lineage=residentModels.indexOf(family);
  return (female?0:4)+(((key>>>7)+lineage)&3)+((key>>>11)%2)*24;
}

export const faceSheet=(id:number)=>id>=32?"coast-faces":id>=16?"neighbors":"portraits";
export function figureType(face:number,seed:number,visitor?:Visitor,uniform?:Uniform){
  if(visitor)return visitor;
  const woman=(face&4)===0;
  if(uniform)return woman?"artist":"fern";
  if(face===10||face===11||face===14||face===15)return woman?"mei":"shawn";
  const cut=(seed>>>4)%4;
  return woman?(cut===0?"mei":cut===1?"designer":"artist"):(cut===0?"shawn":cut===1?"broker":"fern");
}

// Centre of the nose, level of the eyes, mouth and chin, half breadth,
// interocular half spacing. Measured in local portrait-cell coordinates.
export const features=[
  [.555,.473,.65,.775,.233,.11],[.519,.444,.625,.761,.236,.112],[.516,.461,.64,.77,.231,.107],[.521,.434,.62,.76,.232,.109],
  [.52,.357,.56,.739,.247,.111],[.519,.384,.583,.747,.232,.108],[.523,.397,.586,.75,.213,.099],[.52,.38,.58,.74,.237,.11],
  [.532,.435,.636,.769,.255,.117],[.535,.411,.612,.751,.236,.112],[.526,.471,.642,.778,.25,.12],[.53,.467,.632,.779,.248,.121],
  [.533,.385,.59,.785,.244,.111],[.546,.381,.585,.765,.233,.11],[.526,.466,.646,.775,.244,.12],[.527,.484,.659,.794,.247,.12],
  [.517,.44,.632,.769,.232,.109],[.522,.423,.618,.747,.235,.115],[.508,.405,.601,.742,.225,.112],[.508,.416,.621,.747,.221,.107],
  [.523,.365,.555,.756,.244,.109],[.519,.344,.548,.753,.242,.11],[.524,.358,.55,.739,.227,.111],[.511,.353,.562,.735,.241,.106],
  [.521,.414,.613,.752,.231,.111],[.53,.398,.602,.756,.229,.114],[.524,.398,.603,.748,.239,.114],[.527,.416,.627,.769,.232,.112],
  [.518,.371,.586,.753,.23,.108],[.512,.36,.576,.738,.229,.109],[.509,.38,.593,.758,.235,.112],[.518,.375,.575,.75,.244,.116],
  [.51,.43,.657,.817,.232,.126],[.508,.435,.661,.828,.231,.129],
  [.512,.431,.666,.837,.239,.127],[.507,.438,.666,.836,.238,.131],
];
export const skinTones=[
  0xffc399,0xe89d68,0x995037,0xffccaa,0xefaa77,0xf7bd92,0x904a33,0xcd825a,
  0xffcca8,0xffc399,0xffcca5,0xfbc28e,0xf0ac78,0xf8c096,0xffc9a5,0xffc399,
  0xffc193,0xffc5a0,0xa15e3c,0xffc598,0xeaa372,0xeca979,0xb06d4c,0xf5b581,
  0xffcca9,0xf4b383,0xffc59c,0xffc49c,0xf1b080,0xf2b581,0xffbd91,0xe39b6b,
  0xffc39b,0xeaa677,0xffcbb3,0xffbf9c,
];

// West Bay has a dedicated, two-across portrait sheet. Relatives and
// neighbours who share a base jaw or hair colour keep their own face.
const mei=[.542,.438,.694,.873,.294,.148];
const shawn=[.502,.381,.666,.924,.315,.15];
export function landmarks(id:number,principal:boolean){
  return principal?(id===4?shawn:mei):features[id];
}
