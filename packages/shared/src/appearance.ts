import type { AgentProfile } from "./index";

// The order is persistent for citizens without a saved appearance. Append only.
// These are model asset names, independent of the occupation system.
export const residentModels=["student","journal","broker","artist","courier","architect","designer","writer","director","harbor","maker","runner",
"cove","pearl","fern","willow","bay","ochre","atlas","orchid","lake","iris","dawn","timber"] as const;
export type ResidentModel=typeof residentModels[number];

type Person = Pick<AgentProfile, "id" | "avatarSeed" | "citizenNumber" | "traits">;

export interface ResidentAppearance {
  version: 1;
  seed: number;
  model: ResidentModel;
  // The source atlases share UVs. A descendant carries one skin map from each lineage.
  skin: [ResidentModel,ResidentModel];
  blend: number;
  height: number;
  width: number;
  headWidth: number;
  headHeight: number;
  complexion: number;
  hair: string;
  outfit: string;
  accent: string;
  pattern: number;
  pace: number;
}

export function residentSeed(value:string) {
  let hash=2166136261;
  for (const c of value) hash=Math.imul(hash^c.charCodeAt(0),16777619);
  return hash>>>0;
}

function stream(seed:number){
  return ()=>{
    seed=(seed+0x6D2B79F5)>>>0;
    let x = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    x ^= x + Math.imul(x ^ (x >>> 7), 61 | x);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

function validColor(value:string,fallback="#426986") {
  return /^#[0-9a-f]{6}$/i.test(value)?value:fallback;
}

export function wardrobe(seed:number,model:ResidentModel,primary:string,secondary:string):ResidentAppearance{
  const hair=["#38251e","#856245","#322c2c","#75402a","#c39052","#242121"];
  return {
    version:1,model,seed,skin:[model,model],blend:0,
    height: .962+((seed>>>9)%14)*.0055,
    width: .948+(seed%17)*.0065,
    headWidth:1+((seed%15)-7)*.007,
    headHeight:1+((seed%7)-3)*.012,
    complexion:((seed>>>13)%97)/96,
    hair:hair[(seed>>>8)%hair.length],outfit:validColor(primary),accent:validColor(secondary),
    pattern:(seed>>>12)%4,
    pace:1.12+(seed%45)/100,
  };
}

export function residentLook(person:Person):ResidentAppearance {
  if(person.traits.appearance?.version===1)return person.traits.appearance;
  const seed=residentSeed(person.id+"/"+person.avatarSeed);
  const index=person.citizenNumber?person.citizenNumber-1:seed;
  return wardrobe(seed,residentModels[index%residentModels.length],person.traits.primaryColor,person.traits.secondaryColor);
}

export function inheritAppearance(parentA:Person,parentB:Person,citizenNumber:number,generation:number):ResidentAppearance {
  if(!Number.isSafeInteger(citizenNumber)||citizenNumber<1)throw new Error("Missing citizen number");
  const [a,b]=[parentA,parentB].sort((x,y)=>x.id<y.id?-1:1).map(residentLook);
  const seed=residentSeed(`v1:${a.seed}/${b.seed}/E${generation}-${citizenNumber}`);
  const next=stream(seed);
  const pick=(x:number,y:number,spread:number,low:number,high:number) => {
    const t=.25+next()*.5;
    const value=x*(1-t)+y*t+(next()-.5)*spread;
    return Math.round(10000*Math.min(high,Math.max(low,value)))/10000;
  };
  const tint=(first:string,second:string,spread:number) => "#"+[1,3,5].map(i=>
    Math.round(pick(parseInt(first.slice(i,i+2),16),parseInt(second.slice(i,i+2),16),spread,0,255))
      .toString(16).padStart(2,"0")).join("");
  // A silhouette can reappear in a family. Fabric layout, dimensions, color,
  // complexion, expression timing and stride have independent variation.
  const cousins=residentModels.filter(id=>id!==a.model&&id!==b.model);
  const familyPhase=(citizenNumber+residentSeed(a.seed+"/"+b.seed))%4;
  const model=familyPhase===0?a.model:familyPhase===2?b.model:cousins[Math.floor(next()*cousins.length)];
  return {
    version:1,seed,model,skin:[a.skin[next()<.5?0:1],b.skin[next()<.5?0:1]],
    blend:pick(.12,.88,.12,.25,.75),
    height:pick(a.height,b.height,.082,.9,1.095),
    width:pick(a.width,b.width,.122,.89,1.14),
    headWidth:pick(a.headWidth,b.headWidth,.096,.918,1.088),
    headHeight:pick(a.headHeight,b.headHeight,.072,.94,1.064),
    complexion:pick(a.complexion,b.complexion,.19,.05,.95),
    hair:tint(a.hair,b.hair,27),
    outfit:tint(a.outfit,b.outfit,90),
    accent:tint(a.accent,b.accent,82),
    pattern:((next()<.48?a.pattern:b.pattern)+citizenNumber) % 4,
    pace:pick(a.pace,b.pace,.27,.97,1.72),
  };
}
