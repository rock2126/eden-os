import { describe, expect, it } from "vitest";
import {
  buildAgentDailyPlan, CareerServiceSchema, CreateHumanAvatarSchema,
  EXPLORING, getProfessionMeta, inheritAppearance, ProfessionSchema, residentLook,
  residentModels, type AgentProfile, type AgentCareerRecord,
} from "@eden/shared";
import { GENESIS_AGENTS } from "../src/seed";
import { rowToAgentProfile } from "../src/services/ledger";
import { recombineGenome } from "../src/services/genome";
import {
  considerInvitation, localAmbition, parseCareerChoice, shouldReflectOnCareer,
} from "../src/services/career-engine";

function citizen(i:number):AgentProfile {
  const base=GENESIS_AGENTS[i%GENESIS_AGENTS.length];
  return rowToAgentProfile({
    id:base.id+"-"+i,name:base.name,avatar_seed:base.avatarSeed,citizen_number:i+1,
    balance_credits:1000,traits_json:JSON.stringify(base.traits),mood:85,energy:91,
  });
}
const a=citizen(0),b=citizen(1);
const recording={profession:"海岸录音师",service:"为街坊收录潮汐声"};
const exploring:AgentCareerRecord={agentId:a.id,profession:EXPLORING,level:1,xp:0,updatedAt:0};

describe("heritable resident appearance",()=>{
  it("gives the initial population stable, distinct bodies independent of a job change",()=>{
    const citizens=residentModels.map((_,i)=>citizen(i));
    expect(new Set(citizens.map(p=>residentLook(p).model)).size).toBe(residentModels.length);
    const moved={...a,currentAction:"转行做建筑设计",balanceCredits:1,status:"working" as const};
    expect(residentLook(moved)).toEqual(residentLook(a));
  });
  it("uses only registered numbers, persists the result and ignores parent order for appearance",()=>{
    const child=recombineGenome(a,b,29);
    expect(child.childName.endsWith("-29")).toBe(true);
    expect(child.traits.appearance).toEqual(inheritAppearance(b,a,29,2));
    expect(new Set(child.traits.appearance?.skin)).toEqual(new Set([residentLook(a).model,residentLook(b).model]));
    expect(inheritAppearance(a,b,29,2)).not.toEqual(inheritAppearance(a,citizen(5),29,2));
    expect(residentLook({...citizen(28),traits:JSON.parse(JSON.stringify(child.traits))})).toEqual(child.traits.appearance);
    expect(()=>recombineGenome(a,b,0)).toThrow();
    expect(()=>inheritAppearance(a,b,1.2,2)).toThrow();
  });
  it("combines both families over multiple generations and keeps sibling traits in bounds",()=>{
    const looks=Array.from({length:128},(_,i)=>inheritAppearance(a,b,29+i,2));
    expect(new Set(looks.map(x=>x.seed)).size).toBe(128);
    expect(new Set(looks.map(x=>x.outfit)).size).toBeGreaterThan(110);
    expect(looks[0].model).not.toBe(looks[1].model);
    for(const look of looks){
      expect(look.height).toBeGreaterThanOrEqual(.9);
      expect(look.height).toBeLessThanOrEqual(1.095);
      expect(look.outfit).toMatch(/^#[0-9a-f]{6}$/);
      expect(look.blend).toBeGreaterThan(0);
      expect(look.blend).toBeLessThan(1);
    }
    const child={...citizen(28),generation:2,traits:recombineGenome(a,b,29).traits};
    const next=recombineGenome(child,citizen(2),31);
    expect(next.traits.appearance?.skin).toContain(residentLook(citizen(2)).model);
    expect(next.traits.appearance?.skin.some(m=>looks[0].skin.includes(m))).toBe(true);
  });
});

describe("voluntary work",()=>{
  it("accepts freely named work and preserves the canonical bonus keys",()=>{
    expect(CreateHumanAvatarSchema.parse({name:"棠"}).profession).toBe(EXPLORING);
    expect(ProfessionSchema.parse("  旧书　 修复师 ")).toBe("旧书 修复师");
    expect(ProfessionSchema.parse("建筑设计师")).toBe("architect");
    expect(ProfessionSchema.parse("潜水员 / 口述史作者")).toBe("潜水员 / 口述史作者");
    expect(getProfessionMeta("constructor").zhName).toBe("constructor");
    for(const bad of ["", " ", "甲\n乙", "隐形\u200b职业", "👣","甲".repeat(37)])
      expect(ProfessionSchema.safeParse(bad).success).toBe(false);
    expect(CareerServiceSchema.safeParse("茶".repeat(81)).success).toBe(false);
  });
  it("lets residents refuse, keep a commitment, take a chance or choose to rest",()=>{
    const cautious={...a,traits:{...a.traits,skills:[],riskTolerance:0,sociability:0}};
    expect(considerInvitation(cautious,exploring,recording).accepted).toBe(false);
    const keen={...cautious,traits:{...cautious.traits,skills:["录音"]}};
    expect(considerInvitation(keen,exploring,recording).accepted).toBe(true);
    expect(considerInvitation({...keen,status:"working"},exploring,recording).accepted).toBe(false);
    expect(considerInvitation({...keen,energy:5},exploring,recording).accepted).toBe(false);
    expect(considerInvitation({...cautious,traits:{...cautious.traits,riskTolerance:1}},exploring,recording).accepted).toBe(true);
    const active={...exploring,...recording,chosenAt:100};
    expect(localAmbition({...keen,mood:36},active)?.profession).toBe(EXPLORING);
    expect(localAmbition(keen,active)).toBeNull();
  });
  it("does not lock local choices to the profession list or overwrite a human career",()=>{
    const curious={...a,traits:{...a.traits,skills:["玻璃雕刻"],sociability:.81}};
    const proposal=localAmbition(curious,exploring);
    expect(proposal?.profession).toContain("玻璃雕刻");
    const human={...curious,traits:{...curious.traits,isHumanAvatar:true,autoPilot:true}};
    expect(localAmbition(human,exploring)).toBeNull();
    const hours=[1,2,3,4].map(i=>i*120000);
    expect(hours.some(t=>shouldReflectOnCareer(human,exploring,t))).toBe(false);
    expect(hours.filter(t=>shouldReflectOnCareer(a,exploring,t))).toHaveLength(1);
    expect(hours.some(t=>shouldReflectOnCareer(a,{...exploring,chosenAt:1},t))).toBe(false);
  });
  it("only acts on explicit valid choices, including offers in the daily plan",()=>{
    const choice={...recording,reason:"我喜欢听海。"};
    expect(parseCareerChoice(JSON.stringify({decision:"choose",...choice}))).toEqual(choice);
    for(const proposal of ["keep",'{"decision":"keep"}',JSON.stringify(choice),JSON.stringify({...choice,decision:"choose",reason:""})])
      expect(parseCareerChoice(proposal)).toBeNull();
    const plan=buildAgentDailyPlan(a,choice.profession,10,choice.service);
    expect(plan.some(item=>item.title.includes(choice.service))).toBe(true);
  });
});
