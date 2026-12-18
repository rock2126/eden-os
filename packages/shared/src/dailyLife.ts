import { EXPLORING, getProfessionMeta, type AgentProfile, type DistrictId, type MacroWeather, type RelationshipRecord } from "./index";
import { residentSeed } from "./appearance";

// The clock is shared by Workers, the inspector and the city's lighting.
// Keep minutes integral at a boundary rather than rounding up to the next day.
export const WORLD_HOUR_MS = 120_000;
export const WORLD_DAY_MS = WORLD_HOUR_MS * 24;
export function worldMoment(now: number) {
  const day = Math.floor(now / WORLD_DAY_MS);
  const minute = Math.floor((now - day * WORLD_DAY_MS) / (WORLD_HOUR_MS / 60));
  return { day, minute, hour: minute / 60 };
}

export const venues = {
  home: ["家", "apartments"],
  lobby: ["海湾公馆大厅", "apartments"],
  lounge: ["海景客厅", "apartments"],
  cafe: ["星湾咖啡馆", "love_park"],
  lab: ["共创实验室", "tech_hub"],
  plaza: ["中央广场", "plaza"],
  coast: ["海滨步道", "love_park"],
  market: ["街角集市", "market"],
  farm: ["东岸农庄", "love_park"],
  road: ["滨海大道", "love_park"],
} as const;
export type Venue = keyof typeof venues;
export type RoutineKind = "sleep" | "meal" | "rest" | "walk" | "jog" | "read" | "work" |
  "tend" | "craft" | "meet" | "shop" | "drive";

export interface DailyPlanSlot {
  id: string;
  startHour: number;
  endHour: number;
  timeLabel: string;
  title: string;
  location: string;
  districtId: DistrictId;
  venue: Venue;
  kind: RoutineKind;
  reason: string;
  companionId?: string;
  status: "elapsed" | "done" | "active" | "upcoming";
}

export interface ResidentVisit extends DailyPlanSlot {
  day: number;
  /** Stable target in world metres. Shared seats have exclusive reservations. */
  stop: string;
  x: number;
  z: number;
  startedAt: number;
  arrivesAt: number;
  endsAt: number;
  recorded?: boolean;
}

type Profile = Pick<AgentProfile, "id" | "name" | "traits" | "balanceCredits" | "energy"> &
  Partial<Pick<AgentProfile,"mood" | "citizenNumber" | "status">>;
type Meeting = { id: string; name: string; seed: number; family: boolean };
export interface PlanContext {
  day?: number;
  weather?: MacroWeather;
  meeting?: Meeting;
}

export function hasAutonomy(agent: Pick<AgentProfile,"status"|"traits">) {
  return agent.status !== "hibernated" && agent.status !== "working" &&
    (!agent.traits.isHumanAvatar || Boolean(agent.traits.autoPilot));
}

// A shared invitation is symmetric. Two acquaintances can't each reserve
// a third person for the same evening. Family links include new residents.
export function eveningMeetings(people: AgentProfile[], links: RelationshipRecord[], day: number) {
  const eligible=new Map(people.filter(hasAutonomy).map(a=>[a.id,a]));
  const invitations=new Map<string,Meeting>();
  const choices: { a:AgentProfile; b:AgentProfile; seed:number; priority:number; family:boolean }[]=[];
  function consider(first:string, second:string, affinity:number, family:boolean) {
    const [left,right]=first<second?[first,second]:[second,first];
    const a=eligible.get(left),b=eligible.get(right);
    if(!a||!b||a===b||(!family && affinity<34))return;
    const seed=residentSeed("visit/"+day+"/"+left+"/"+right);
    if((seed%100)/100 > .29+.21*(a.traits.sociability+b.traits.sociability)+affinity*.003)return;
    choices.push({a,b,seed,priority:affinity+(seed>>>9)%45,family});
  }
  for(const link of links)consider(link.agentAId,link.agentBId,link.affinity,false);
  for(const child of eligible.values()){
    for(const id of [child.parentAId,child.parentBId])if(id)consider(child.id,id,64,true);
  }
  choices.sort((a,b)=>b.priority-a.priority||a.seed-b.seed||Number(b.family)-Number(a.family));
  for(const {a,b,seed,family} of choices){
    if(invitations.has(a.id)||invitations.has(b.id))continue;
    invitations.set(a.id,{id:b.id,name:b.name,seed,family});
    invitations.set(b.id,{id:a.id,name:a.name,seed,family});
  }
  return invitations;
}

export const minuteLabel = (m:number) =>
  String(Math.floor(m/60)).padStart(2,"0")+":"+String(m%60).padStart(2,"0");

type Intent={kind:RoutineKind;venue:Venue;title:string;reason:string;companionId?:string};

function plan(kind:RoutineKind,venue:Venue,title:string,reason:string):Intent {
  return {kind,venue,title,reason};
}

/** A skill or a self-chosen service can suggest tools and a workplace.
 * It never changes a resident's occupation or signs them up for a job. */
function workIntent(agent:Profile, profession:string, service:string | undefined, pick:number, afternoon:boolean):Intent {
  const interest=agent.traits.skills.filter(Boolean)[0]||"新手艺";
  if(profession===EXPLORING){
    if(agent.balanceCredits<400)return plan("read","lab","查找可以胜任的短工","想多攒一些生活费，先看清委托要求。");
    return afternoon ? plan("read","lounge","自学"+interest,"先试一试感兴趣的方向。")
      : plan("walk","market","逛摊位，看看街坊在做什么","还没决定下一份工作。");
  }
  const job=getProfessionMeta(profession).zhName;
  const text=job+" "+(service||"");
  const title=service ? job+" · "+service : (afternoon?"整理今天的成果 · ":"开始工作 · ")+job;
  const why=service?"按自己选择的服务安排今天的工作。":"给自己的专业留一段不受打扰的时间。";
  if(/园艺|农|种植|植物|花匠|gardener|farmer/i.test(text))
    return plan("tend","farm",service?title:afternoon?"采摘成熟的作物":"检查菜苗，给土壤浇水","趁天气合适照看作物。");
  if(/厨|烘焙|餐|咖啡|chef|baker|barista/i.test(text))return plan("craft","cafe",title,why);
  if(/手工|缝纫|雕刻|木工|制陶|修理|artisan|repair/i.test(text))return plan("craft","market",title,why);
  if(/摄影|采风|记者|录音|导游|勘测|田野|摄影师|photograph|guide/i.test(text) && !afternoon)
    return plan("read",pick%2?"coast":"plaza",title,"到现场观察并记下素材。");
  if(/咨询|心理|律师|辅导|培训|接待|therap|counsel/i.test(text))
    return plan("work",pick%2?"lounge":"lobby",title,why);
  return plan("work",afternoon&&pick%3===0?"home":"lab",title,why);
}

export function buildAgentDailyPlan(
  agent: Profile, profession: string, worldTimeHour: number, service?: string,
  {day=0,weather="clear",meeting}:PlanContext={}
):DailyPlanSlot[] {
  const dateSeed=residentSeed(agent.id+"/day/"+day);
  const fixed=residentSeed(agent.id+"/rhythm");
  const chance=(key:string,n:number)=>residentSeed(dateSeed+"/"+key)%n;
  const minute=Math.min(1439,Math.floor(((worldTimeHour%24+24)%24)*60+1e-8));
  const wet=weather==="typhoon";
  const sociable=agent.traits.sociability>.46;
  const exercise=/健身|跑|体育|运动|户外/.test(agent.traits.skills.join(" "))||fixed%3===1;
  const workText=profession+" "+(service??"");
  const early=/早班|早市|早餐|面包|烘焙|农|farmer|baker/i.test(workText);
  const night=/夜班|夜间|深夜|night shift/i.test(workText)||(!early&&(fixed>>>14)%19===0);
  const wake=(early?289:355)+(fixed>>>4)%81+chance("wake",26);
  const startWork=wake+99+chance("commute",34);
  const lunch=695+chance("lunch",80);
  const tea=lunch+137+chance("break",49);
  const supper=1040+chance("supper",61);
  const visit=1140+(meeting?meeting.seed%44:chance("meet",44));
  const windDown=visit+92+chance("end",37);
  const bedtime=Math.min(1430,Math.max(windDown+44,1319+(fixed>>>11)%67+chance("sleep",23)));
  const dayOff=day>0 && (day+(fixed>>>8))%7<2 && agent.balanceCredits>=420;
  const asleep=plan("sleep","home","关灯睡觉","补足睡眠，恢复精力。");
  const slots: {start:number;id:string;intent:Intent}[]=[];
  const add=(start:number,id:string,intent:Intent)=>slots.push({start,id,intent});
  const breakfastOut=chance("bread",4)===0;
  add(0,"overnight",{...asleep,title:"睡眠中"});
  add(wake,"breakfast",plan("meal",breakfastOut?"cafe":"home",breakfastOut?"下楼吃早餐":"做早餐，给自己泡杯茶","吃过早餐再开始忙。"));
  add(wake+42,"morning",exercise ? plan("jog","coast","迎着海风慢跑","习惯每天早上活动一下。")
    : chance("early",2) ? plan("walk","plaza","去广场走一走","出门换换空气。")
    : plan("read","lobby","在大厅读晨报","看看城里有什么新鲜事。"));
  add(startWork,"morning-work",dayOff
    ? plan("shop","market","挑选这几天的食材","今天轮休，慢慢逛逛。")
    : workIntent(agent,profession,service,dateSeed,false));
  add(lunch,"lunch",plan("meal",chance("cafe",3)?"cafe":"home","吃午饭","停下手上的事，按时吃饭。"));
  add(lunch+47,"afternoon",dayOff
    ? plan("read",chance("book",2)?"lounge":"coast","找个安静的地方读书","给自己一个不赶时间的下午。")
    : workIntent(agent,profession,service,dateSeed,true));
  add(tea,"break",chance("coffee",3)===0?plan("meal","cafe","喝咖啡，吃点心","歇一会儿再接着忙。")
    : plan("rest",chance("bench",2)?"plaza":"lobby","坐下来歇脚","让眼睛和肩膀放松一下。"));
  const errand=chance("errand",5);
  add(tea+38,"errand",errand===0?plan("drive","road","沿海湾开车兜风","忙了一天，沿海边换换心情。"):
    errand===1||agent.balanceCredits<350?plan("shop","market","买晚饭要用的菜","回家前顺路把晚餐备好。"):
    dayOff||errand===2?plan("walk","coast","沿海岸散步","趁天还亮去海边。"):
    plan("read","lab","整理笔记，回复消息","把今天的事情收个尾。"));
  add(supper,"supper",plan("meal",chance("dinner",4)?"home":"cafe","吃晚饭","留一段完整的用餐时间。"));
  if(meeting){
    const where=(["cafe","plaza","lounge","lobby"] as const)[meeting.seed%4];
    add(visit,"visit",{...plan("meet",where,"和"+meeting.name+"聊聊近况",meeting.family?"约好今天和家人见面。":"和熟悉的朋友约好了时间。"),companionId:meeting.id});
  }else{
    add(visit,"visit",sociable||weather==="love_festival"?plan("walk","plaza","看看广场的夜景，和邻居打个招呼","热闹的地方总能遇到新面孔。"):
      chance("night",3)===1?plan("drive","road","夜游海岸","黄昏过后，路上清静些。"):plan("read","lounge","在沙发上看书","安静地享受自己的时间。"));
  }
  add(windDown,"evening",plan("read","home","回家整理今天的笔记","想想明天还有什么事。"));
  add(bedtime,"sleep",asleep);

  // Keep social plans on the city clock so people on different shifts can
  // still meet. A night worker gets a single, uninterrupted daytime sleep.
  if(night){
    const finish=302+chance("finish",67);
    const nap=finish+54;
    const rise=nap+445+chance("rise",40);
    const shift=workIntent(agent,profession,service,dateSeed,false);
    const task=dayOff?plan("read","home","读完没看完的书","今天休息，按自己的习惯晚睡。"):shift;
    const lateFood=plan("meal","cafe","吃点夜宵","在夜间活动，也要按时补充能量。");
    const after=plan("meal","home","回家吃早餐","睡前吃点清淡的东西。");
    slots.splice(0,7,
      {start:0,id:"overnight",intent:task},
      {start:70+chance("midnight",47),id:"night-meal",intent:lateFood},
      {start:176+chance("second",45),id:"night-work",intent:task},
      {start:finish,id:"breakfast",intent:after},
      {start:nap,id:"sleep",intent:asleep},
      {start:rise,id:"lunch",intent:plan("meal","home","起床吃饭","睡足了再出门。")},
      {start:rise+46,id:"break",intent:plan("walk","plaza","去广场散步","活动一下筋骨。")});
    slots[7].start=Math.max(slots[7].start,rise+90);
    slots[11]={start:bedtime,id:"late-start",intent:task};
  }

  return slots.map(({id,start,intent},i)=>{
    const end=slots[i+1]?.start??1440;
    const status=minute>=end?"elapsed":minute>=start?"active":"upcoming";
    // A tired resident can change the present, never their history.
    let choice=intent;
    if(status!=="elapsed"){
      if(wet && ["plaza","farm","road","market","coast"].includes(intent.venue)){
        choice=intent.kind==="meet"?{...intent,venue:"lobby",reason:"风雨太大，约到大厅见面。"}:
          plan("read",intent.kind==="tend"?"home":"lounge",intent.kind==="tend"?"查看作物记录":"在室内读书","台风天留在室内。");
      }
      if(status==="active" && !["sleep","meal","meet"].includes(intent.kind)){
        if(agent.energy<30)choice=plan("rest","home","回家小睡一会儿","精力不足，先恢复再继续。");
        else if((agent.mood??80)<40&&["morning","break","errand"].includes(id))
          choice=plan("rest",wet?"lobby":"coast","找个清静的地方放松","心情有些低落，先缓一缓。");
      }
    }
    const [location,districtId]=venues[choice.venue];
    return {id,startHour:start/60,endHour:end/60,timeLabel:minuteLabel(start)+"–"+minuteLabel(end),
      ...choice,location,districtId,status};
  });
}

