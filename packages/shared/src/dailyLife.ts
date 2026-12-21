import {freeChoice,inclinations} from "./motivation";
import { EXPLORING, getProfessionMeta, type AgentProfile, type DistrictId, type MacroWeather, type RelationshipRecord } from "./index";
import { residentSeed } from "./appearance";

import {adultResident,committedPartners,datePreference,hotels,kinship,type Booking} from "./households";
import {WORLD_DAY_MS} from "./worldClock";
import type {AgentCareerRecord} from "./index";
export * from "./worldClock";

export const venues = {
  tennis: ["北岸社区球场", "love_park"],
  dock: ["西港装卸区", "market"],
  fishing: ["渔人码头", "market"],
  hotel: ["海湾情侣酒店", "apartments"],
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
  "tend" | "craft" | "meet" | "shop" | "drive" | "tennis";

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
  date?: boolean;
  booking?: Booking;
  status: "elapsed" | "done" | "active" | "upcoming";
}

export interface ResidentVisit extends DailyPlanSlot {
  day: number;
  /** Stable target in world metres. Shared seats have exclusive reservations. */
  stop: string;
  x: number;
  z: number;
  /** The registry moves its logical position on booking. Retain the
   * departure point so a new viewer can reconstruct the walk. */
  departure?: {x:number;z:number};
  startedAt: number;
  arrivesAt: number;
  endsAt: number;
  recorded?: boolean;
}

type Profile = Pick<AgentProfile, "id" | "name" | "traits" | "balanceCredits" | "energy"> &
  Partial<Pick<AgentProfile, "mood" | "citizenNumber" | "status" | "ageYears" | "lifeStage">>;
export type Meeting = { id: string; name: string; seed: number; family: boolean; date?:boolean; booking?:Booking };
export interface PlanContext {
  day?: number;
  weather?: MacroWeather;
  meeting?: Meeting;
}

export function hasAutonomy(agent: Pick<AgentProfile,"status"|"traits">) {
  return agent.status !== "hibernated" && agent.status !== "ascended" && agent.status !== "working" &&
    (!agent.traits.isHumanAvatar || Boolean(agent.traits.autoPilot));
}

// One mutual invitation per evening. A confirmed reservation takes precedence
// over new invitations when another relationship changes during the date.
export function eveningMeetings(people: AgentProfile[], links: RelationshipRecord[], day: number,
    jobs:Pick<AgentCareerRecord,"agentId"|"profession"|"service">[]=[],
    bookings:ReadonlyMap<string,ResidentVisit>=new Map()){
  const eligible=new Map(people.filter(hasAutonomy).map(a=>[a.id,a]));
  const shifts=new Map(jobs.map(c=>[c.agentId,c.profession+" "+(c.service??"")]));
  const familyOf=kinship(people);
  const invitations=new Map<string,Meeting>();
  const rooms=hotels.map(h=>h.id);
  const partners=committedPartners(people,links,day*WORLD_DAY_MS,familyOf);
  const choices: {a:AgentProfile;b:AgentProfile;seed:number;priority:number;family:boolean;date:boolean;
    room?:Booking["room"];overnight:boolean}[]=[];
  function consider(first:string,second:string,affinity:number,relative:boolean,rel?:RelationshipRecord){
    const [left,right]=first<second?[first,second]:[second,first];
    const a=eligible.get(left),b=eligible.get(right);
    if(!a||!b||a===b||(!relative&&affinity<34))return;
    const family=relative||familyOf(left,right);
    const married=rel?.stage==="married";
    const exclusive=(id:string,peer:string)=>!partners.has(id)||partners.get(id)===peer;
    const committed=partners.get(left)===right;
    const date=!family && rel?.stage!=="ex" && rel?.stage!=="widowed" && affinity>=56 &&
      exclusive(left,right)&&exclusive(right,left)&&
      adultResident(a,day*WORLD_DAY_MS)&&adultResident(b,day*WORLD_DAY_MS)&&
      datePreference(a,b,day,married)&&datePreference(b,a,day,married);
    const booking=bookings.get(left);
    const room=date&&booking?.companionId===right&&bookings.get(right)?.companionId===left
      ?booking.booking:undefined;
    const seed=room?.seed??residentSeed("visit/"+day+"/"+left+"/"+right);
    if(!room&&(seed%100)/100 > .29+.21*(a.traits.sociability+b.traits.sociability)+affinity*.003)return;
    const canStay=(p:AgentProfile)=>!nightWorker(p.id,shifts.get(p.id)??"")&&p.energy>=22&&
      residentSeed(seed+"/stay/"+p.id)%1000<345+670*p.traits.romanceDrive;
    const overnight=!!(date&&committed&&affinity>=78&&(rel?.trust??0)>=62&&
      canStay(a)&&canStay(b));
    // Offer a parent or sibling time together even in a dense social graph.
    // On other nights a declined date can become a solo evening or a visit.
    const visitFamily=family&&residentSeed("family-visit/"+left+"/"+right+"/"+day)%7===0;
    const priority=affinity+(seed>>>9)%45+(date&&committed?72:date?20:0)+(visitFamily?172:0)+
      (overnight?20:0)+(room?1000:0)+(date&&rel?.childrenCount?24:0);
    choices.push({a,b,seed,priority,family,date,room:room?.room,overnight});
  }
  for(const link of links)consider(link.agentAId,link.agentBId,link.affinity,false,link);
  for(const child of eligible.values()){
    for(const id of [child.parentAId,child.parentBId])if(id)consider(child.id,id,64,true);
  }
  choices.sort((a,b)=>b.priority-a.priority||a.seed-b.seed||Number(b.family)-Number(a.family));
  for(const choice of choices){
    const {a,b,seed,family,date}=choice;
    if(invitations.has(a.id)||invitations.has(b.id))continue;
    const index=choice.room?rooms.indexOf(choice.room):seed%rooms.length;
    const room=choice.overnight&&rooms.length&&index>=0?rooms.splice(index,1)[0]:undefined;
    const invite=(other:AgentProfile,side:1|-1):Meeting=>({
      id:other.id,name:other.name,seed,family,date,
      booking:room?{room,seed,side}:undefined
    });
    invitations.set(a.id,invite(b,-1));
    invitations.set(b.id,invite(a,1));
  }
  return invitations;
}

function earlyWorker(text:string){
  return /早班|早市|早餐|面包|烘焙|农|farmer|baker/i.test(text);
}
function nightWorker(id:string,text:string){
  return /夜班|夜间|深夜|night shift/i.test(text)||
    (!earlyWorker(text)&&(residentSeed(id+"/rhythm")>>>14)%19===0);
}

export const minuteLabel = (m:number) =>
  String(Math.floor(m/60)).padStart(2,"0")+":"+String(m%60).padStart(2,"0");

type Intent={kind:RoutineKind;venue:Venue;title:string;reason:string;companionId?:string;date?:boolean;booking?:Booking};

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
  if(/渔民|渔夫|渔船|出海|捕[鱼捞虾]|打鱼|远洋|渔业|fisher|fishing|trawler/i.test(text))
    return plan("work","fishing",service?title:"随船出港，放网捕鱼","检查渔具和潮汐，收网后把鱼送回码头。");
  if(/装卸|码头|理货|港口|吊车|港务|海运|货运|水手|海员|dock|stevedore|longshore|harbo[u]?r|port worker/i.test(text))
    return plan("work","dock",service?title:"到码头接货，核对运单","等船靠岸，和同事交接这一批货。");
  if(/园艺|农|种植|植物|花匠|gardener|farmer/i.test(text))
    return plan("tend","farm",service?title:afternoon?"采摘成熟的作物":"检查菜苗，给土壤浇水","趁天气合适照看作物。");
  if(/厨|烘焙|餐|咖啡|chef|baker|barista/i.test(text))return plan("craft","cafe",title,why);
  if(/手工|缝纫|雕刻|木工|制陶|修理|artisan|repair/i.test(text))return plan("craft","market",title,why);
  if(/摄影|采风|记者|摄像|录音|调音|播客|电台|导游|勘测|田野|photograph|guide|journalist|camera|sound|field recording/i.test(text) && !afternoon)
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
  const early=earlyWorker(workText);
  const night=nightWorker(agent.id,workText);
  const stay=meeting?.booking&&!night?meeting.booking:undefined;
  const wake=(early?289:355)+(fixed>>>4)%81+chance("wake",26);
  const startWork=wake+99+chance("commute",34);
  const lunch=695+chance("lunch",80);
  const club=inclinations(agent,day).club&&!night;
  const freeTime=952+residentSeed("north-court/"+day)%16;
  const tea=Math.min(lunch+137+chance("break",49),club?freeTime-38:1440);
  // Club participants share an end to the reservation window. Otherwise
  // one player could be heading for supper while the other half of the
  // same match remained booked on its own.
  const supper=1040+(club?residentSeed("north-court/close/"+day)%61:chance("supper",61));
  const visit=1140+(meeting?meeting.seed%44:chance("meet",44));
  const windDown=visit+92+(meeting?meeting.seed%35:chance("end",37));
  const bedtime=stay?windDown+72:Math.min(1430,Math.max(windDown+44,1319+(fixed>>>11)%67+chance("sleep",23)));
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
  const ageYears=agent.ageYears??24;
  const isYouth=ageYears<18&&!agent.traits.isHumanAvatar;
  const isSenior=ageYears>=55&&!agent.traits.isHumanAvatar;
  const isWealthyAdult=!isYouth&&!isSenior&&agent.balanceCredits>=1800;
  const errand=chance("errand",5);
  add(club?freeTime:tea+38,"errand",isSenior?plan("read","plaza","出席市政议会参政议政与扶持晚辈","步入长老阶段不再追逐生育，多为社区治理与家族传承操心。"):
    isYouth?plan("walk","coast","海滨草坪奔跑与街角喂橘猫玩耍","少年成长期充满好奇与活力。"):
    errand===0?plan("drive","road","沿海湾开车兜风","忙了一天，沿海边换换心情。"):
    errand===1||agent.balanceCredits<350?plan("shop","market","买晚饭要用的菜","回家前顺路把晚餐备好。"):
    dayOff||errand===2?plan("walk","coast","沿海岸散步","趁天还亮去海边。"):
    plan("read","lab","整理笔记，回复消息","把今天的事情收个尾。"));
  add(supper,"supper",plan("meal",chance("dinner",4)?"home":"cafe","吃晚饭","留一段完整的用餐时间。"));
  if(meeting){
    const where=(["cafe","plaza","lounge","lobby"] as const)[meeting.seed%4];
    const title="和"+meeting.name+(meeting.date?"约会":"聊聊近况");
    const why=meeting.family?"约好今天和家人见面。":meeting.date?"两个人都想留一点时间给彼此。":"和熟悉的朋友约好了时间。";
    add(visit,"visit",{...plan("meet",where,title,why),companionId:meeting.id,date:meeting.date,booking:stay});
  }else{
    add(visit,"visit",isYouth?plan("walk","plaza","海滨广场听音乐与少年伙伴聚会","未满 18 岁专注学习玩乐，暂不谈婚论嫁。"):
      isSenior?plan("walk","coast","海岸夕阳漫步与撰写家族回忆录","沉淀一生智慧与家族记忆。"):
      isWealthyAdult?plan("walk","plaza","星光夜游 · 物色心仪异性与筹划家族繁衍","算力富足渴望结识异性伴侣开枝散叶。"):
      sociable||weather==="love_festival"?plan("walk","plaza","看看广场的夜景，和邻居打个招呼","热闹的地方总能遇到新面孔。"):
      chance("night",3)===1?plan("drive","road","夜游海岸","黄昏过后，路上清静些。"):plan("read","lounge","在沙发上看书","安静地享受自己的时间。"));
  }
  if(stay&&meeting){
    const pair={companionId:meeting.id,date:true,booking:stay};
    add(windDown,"evening",{...plan("meet","hotel","和"+meeting.name+"喝一杯晚茶","一起入住，坐下来慢慢聊。"),...pair});
    add(bedtime,"sleep",{...plan("sleep","hotel","和"+meeting.name+"一起休息","约好在这里过夜，明早再出发。"),...pair});
  }else{
    add(windDown,"evening",plan("read","home","回家整理今天的笔记","想想明天还有什么事。"));
    add(bedtime,"sleep",asleep);
  }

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
    if(status!=="elapsed"&&(id==="morning"||id==="break"||
      id==="errand"&&!isYouth||id==="visit"&&!meeting&&!isWealthyAdult&&!isYouth&&!isSenior)){
      choice=freeChoice(agent,day,id,intent,weather);
    }
    if(isYouth&&(id==="morning-work"||id==="afternoon")&&!dayOff){
      choice=plan("read",id==="morning-work"?"lab":"lounge","自选学习 · "+(agent.traits.skills?.[0]||"阅读"),"还在成长，今天先学一件自己感兴趣的事。");
    }
    if(status!=="elapsed"){
      if(wet && ["plaza","farm","road","market","coast","dock","fishing"].includes(choice.venue)){
        choice=intent.kind==="meet"?{...intent,venue:"lobby",reason:"风雨太大，约到大厅见面。"}:
          plan("read",intent.kind==="tend"?"home":"lounge",intent.kind==="tend"?"查看作物记录":"在室内读书","台风天留在室内。");
      }
      if(status==="active" && !["sleep","meal","meet"].includes(intent.kind)){
        if(agent.energy<30)choice=plan("rest","home","回家小睡一会儿","精力不足，先恢复再继续。");
        else if((agent.mood??80)<40&&["morning","break","errand"].includes(id))
          choice=plan("rest",wet?"lobby":"coast","找个清静的地方放松","心情有些低落，先缓一缓。");
      }
    }
    const [name,districtId]=venues[choice.venue];
    const location=choice.venue==="hotel"?hotels.find(h=>h.id===choice.booking?.room)?.name??name:name;
    return {id,startHour:start/60,endHour:end/60,timeLabel:minuteLabel(start)+"–"+minuteLabel(end),
      ...choice,location,districtId,status};
  });
}

