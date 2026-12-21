import {residentSeed} from "./appearance";
import type {AgentProfile,MacroWeather,RelationshipRecord} from "./index";
import type {DailyPlanSlot,ResidentVisit,RoutineKind,Venue} from "./dailyLife";

type Person=Pick<AgentProfile,"id"|"name"|"traits"|"balanceCredits"|"energy">&
  Partial<Pick<AgentProfile,"mood"|"ageYears"|"status">>;
export type Choice={kind:RoutineKind;venue:Venue;title:string;reason:string};
type Offer=Choice&{score:number};
type Period="morning"|"break"|"errand"|"visit";
const limit=(v:number)=>Math.max(0,Math.min(1,v));
const unit=(key:string)=>residentSeed(key)/4294967296;

// Habit is stable across reloads and occupations. Day-specific preferences
// are sampled once per decision window, not again at every render or tick.
export function inclinations(person:Person,day:number){
  const {id,traits}=person;
  const skills=[...(traits.skills??[]),...(traits.personality??[]),traits.humanBio??""].join(" ");
  const interest=(pat:RegExp,key:string)=>limit(.65*unit(id+"/interest/"+key)+.57*Number(pat.test(skills)));
  const sport=interest(/运动|网球|羽毛球|跑步|健身|戶外|户外|tennis|sport|run/i,"sport");
  const study=interest(/读书|思考|编程|好奇|学习|研究|书籍|read|learn|research/i,"study");
  const garden=interest(/园艺|大自然|植物|农|户外|采风|自然|garden|nature/i,"nature");
  const social=limit(traits.sociability??.5);
  const novelty=limit(traits.riskTolerance??.5);
  const age=person.ageYears??24;
  const energy=limit((person.energy??65)/100);
  const mood=limit((person.mood??65)/100);
  const exercise=limit(.55*sport+.23*social+.12*novelty+.335*unit(id+"/court/"+day));
  // The rendezvous window is shared only by people interested in the
  // club. Fluctuating energy does not move an existing appointment.
  const club=age>=18&&exercise>=.514;
  return {sport,study,garden,social,novelty,age,energy,mood,exercise,club};
}

/** An open period has competing uses. Keep meals, paid work, family plans
 * and sleep out of this allocator. Only the winning reason is presented. */
export function freeChoice(person:Person,day:number,period:Period,original:Choice,weather:MacroWeather):Choice{
  const p=inclinations(person,day),wet=weather==="typhoon";
  const {age,energy,mood,study,garden,social,sport,novelty}=p;
  const interest=person.traits.skills?.find(s=>s.trim().length>0);
  const offers:Offer[]=[];
  const offer=(score:number,kind:RoutineKind,venue:Venue,title:string,reason:string)=>{
    if(wet&&["farm","coast","road","market","plaza","dock","fishing","tennis"].includes(venue))return;
    const variance=.279*unit([person.id,day,period,kind,venue].join("/"));
    offers.push({score:score+variance,kind,venue,title,reason});
  };
  offer(.364,original.kind,original.venue,original.title,original.reason);
  const tired=1-energy;
  const company=weather==="love_festival"?.161:0;
  offer(.043+.86*tired+.21*(1-mood),"rest",wet?"lobby":period==="visit"?"home":"plaza",
    wet?"到大厅坐一会儿":period==="visit"?"早点回家休息":"在广场的长椅上歇脚",
    energy<.56?"有些累了，先把体力恢复过来。":"想找个清静的位置，安静地坐一会儿。");
  offer(.136+.431*study+.087*(1-social),"read",period==="morning"?"lobby":"lounge",
    interest?"读一会儿关于"+interest+"的书":"读完昨天没看完的书","趁有一段自己的时间，想把感兴趣的事情弄明白。");
  offer(.062+.391*social+company+.154*tired,"meal","cafe","去咖啡馆喝点东西",
    weather==="typhoon"?"外面风雨大，先到室内暖一暖。":"想去熟悉的小店坐坐，看看有没有认识的邻居。");
  offer(.107+garden*.331+.137*energy+.169*(1-mood),"walk","coast","沿海岸散步","海边的风能让自己换换心情。");
  if(period==="morning"||period==="errand"){
    if(energy>.51&&age>=6&&age<70){
      offer(.092+sport*.381+energy*.148,"jog","coast","到滨海步道慢跑","今天体力不错，想活动一下，再去忙别的事。");
    }
  }
  if(period==="errand"&&age>=18){
    if(person.balanceCredits>260&&energy>.36){
      offer(.208+novelty*.244,"shop","market","逛集市，带点东西回家","回去前顺路看看今天新到的货。");
    }
    if(age<55&&energy>.48&&person.balanceCredits>=400)
      offer(.046+.416*novelty+.137*energy,"drive","road","去滨海大道兜风","今天有空，想去看看海岸另一边的景色。");
  }
  if(period==="visit"&&social>.4)
    offer(.181+.382*social+company,"walk","plaza","去广场和街坊聊聊","这个时候常有人在喷泉边散步，想去打个招呼。");
  const winner=offers.reduce((a,b)=>a.score>=b.score?a:b);
  return {kind:winner.kind,venue:winner.venue,title:winner.title,reason:winner.reason};
}

export function courtInterest(person:Person,day:number){
  const p=inclinations(person,day);
  const free=person.status!=="ascended"&&person.status!=="working"&&person.status!=="hibernated"&&
    (!person.traits.isHumanAvatar||!!person.traits.autoPilot);
  return free&&p.club&&p.energy>.53&&p.mood>.39&&p.age<78
    ?(.37*p.exercise+.28*p.energy+.21*p.social+.14*p.mood):0;
}

/** The highest mutually willing pair books one available court. Invitation
 * order is independent of array iteration order. A solo visitor keeps their
 * own preferred errand if the other player declines or has a commitment.
 */
export function arrangeTennis(
  people:AgentProfile[],day:number,hour:number,weather:MacroWeather,links:RelationshipRecord[],
  goals:Map<string,DailyPlanSlot>,visits:ReadonlyMap<string,ResidentVisit>,
){
  if(weather==="typhoon"||hour<15||hour>19||Array.from(visits.values()).some(v=>v.venue==="tennis"))return;
  const candidates=people.filter(a=>{
    const goal=goals.get(a.id);
    return !visits.has(a.id)&&goal?.id==="errand"&&!goal.companionId&&goal.status==="active"&&
      goal.endHour-hour>=.73&&["read","walk","shop","drive","jog"].includes(goal.kind);
  }).map(p=>({p,interest:courtInterest(p,day)})).filter(({interest})=>interest>.592)
    .sort((a,b)=>b.interest-a.interest||a.p.id.localeCompare(b.p.id)).slice(0,16);
  if(candidates.length<2)return;
  const key=(a:string,b:string)=>a<b?a+"/"+b:b+"/"+a;
  const relationships=new Map(links.map(l=>[key(l.agentAId,l.agentBId),l]));
  let best=-1,players:AgentProfile[]=[];
  for(let i=0;i<candidates.length;i++)for(let j=0;j<i;j++){
    const a=candidates[i],b=candidates[j],pair=key(a.p.id,b.p.id);
    const link=relationships.get(pair);
    if(link&&link.affinity<21)continue;
    const score=.44*(a.interest+b.interest)+.15*(link?.affinity??38)/100+.102*unit(pair+"/match/"+day);
    if(score>best){best=score;players=[a.p,b.p]}
  }
  players.forEach((person,i)=>{
    const other=players[1-i],prior=goals.get(person.id)!;
    const friend=(relationships.get(key(person.id,other.id))?.affinity??0)>=53;
    goals.set(person.id,{...prior,venue:"tennis",kind:"tennis",districtId:"love_park",location:"北岸社区球场",
      title:"和"+other.name+"打网球",companionId:other.id,
      reason:friend?"今天体力不错，和熟悉的球友都想练几轮对拉。":"刚好都想活动一下，约好去空着的社区球场练球。"});
  });
}
