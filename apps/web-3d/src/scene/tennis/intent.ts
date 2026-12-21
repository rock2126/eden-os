import {residentSeed,wardrobe,worldMoment,type MacroWeather,type ResidentAppearance} from "@eden/shared";
import type {Player} from "./rally";

export const friends=["Mei","Shawn"] as const;
export const keys=["west/mei","west/shawn"] as const;
export function playerLook(id:Player,practice:boolean):ResidentAppearance{
  const kit=id?wardrobe(3307117,"fern",practice?"#216a76":"#395879",practice?"#ebe5d9":"#e2c692"):
    wardrobe(8075268,"artist",practice?"#acafb2":"#fff7e9",practice?"#252228":"#da7899");
  return {...kit,height:1,width:1,headHeight:1,headWidth:1,
    complexion:id?.431:.654,pattern:0,hair:id?"#2a1f1e":"#1d171a"};
}
export const personalGoals=["sleep","breakfast","work","read","tea","walk","rest","tennis"] as const;
export type Goal=typeof personalGoals[number];
export type Needs={energy:number;hunger:number;practice:number;work:number;social:number};
export type Intention={goal:Goal;reason:string;title:string};
type Offer=Intention&{score:number};
export type Pair<T>=[T,T];
const noise=(key:string)=>residentSeed("west-bay/"+key)/4294967296;
const limit=(n:number)=>Math.max(0,Math.min(1,n));

export function initialNeeds(day:number,id:Player):Needs{
  const r=(label:string)=>noise([day,id,label].join("/"));
  return {energy:.35+.23*r("rest"),hunger:.36+.21*r("dinner"),
    practice:.347+.55*r("tennis"),work:.35+.48*r("work"),social:.31+.33*r("friends")};
}
export function afterActivity(p:Needs,goal:Goal,hours:number,company:boolean):Needs{
  const play=goal==="tennis",sleep=goal==="sleep",working=goal==="work";
  const meal=goal==="breakfast"||goal==="tea";
  const quiet=goal==="read"||goal==="rest";
  return {
    energy:limit(p.energy+hours*(sleep?.134:quiet?.121:meal?.117:play?-.157:working?-.052:-.073)),
    hunger:limit(p.hunger+hours*(meal?-1.371:sleep?.039:play?.208:.119)),
    practice:limit(p.practice+hours*(play?-.578:sleep?.034:.169)),
    work:limit(p.work+hours*(working?-.348:sleep?0:.12)),
    social:limit(p.social+hours*(company?-.491:sleep?.016:.153)),
  };
}

// These are two local athletes, not account records. Each evaluates the
// same proposals from their own energy, appetite, commitments and company.
// A request for a game can always be declined, even by a close friend.
export function interests(id:Player,day:number,hour:number,weather:MacroWeather,p:Needs,other:Needs){
  const opts:Offer[]=[];
  const wet=weather==="typhoon",night=hour<6.25||hour>=22.21;
  const offer=(goal:Goal,value:number,title:string,reason:string)=>{
    const variation=.247*noise([id,day,hour,goal].join("/"));
    opts.push({goal,title,reason,score:value+variation});
  };
  const shift=hour>=9&&hour<11.3||hour>=14&&hour<16;
  const midday=hour>=11.65&&hour<14;
  const evening=hour>=18.3;
  const meal=hour>=6&&hour<7||hour>=11&&hour<11.65||hour>=18.3&&hour<19;
  if(night||hour>20&&p.energy<.34)offer("sleep",night?4:1.24,"在家睡觉","明天还要早起，先把精神养好。");
  if(!night){
    offer("breakfast",(meal?1.09:.112)+p.hunger*(wet?1.21:.945),hour<9?"在家吃早饭":"在家吃点东西","肚子饿了，坐下慢慢吃。");
    offer("rest",.137+.91*(1-p.energy),"在扶手椅上休息","缓一缓，等体力恢复。");
    offer("read",.268+.24*(1-p.energy)+(evening?.31:0)+(wet?.19:0),
      id?"读训练笔记":"读海岸游记",id?"看看昨天的回球，还有哪些地方能调整。":"想安静地读完这一章。");
    offer("work",(shift?.956:.061)+.531*p.work,id?"整理球场预约":"画新的海报",
      id?"答应大家的事，今天就把它做完。":"手头还有一部分设计没有完成。");
    const project=noise([id,day,hour,"deadline"].join("/"));
    if(!shift&&!meal&&hour<18.33&&project<.165){
      offer("work",1.483+.201*p.work,id?"核对临时预约":"补完今天的图稿",
        id?"今天场地预约有变动，需要先和大家核对。":"今天的设计要早点交，忙完再约球。");
    }
    if(!wet){
      const together=other.social>.311||weather==="love_festival";
      offer("tea",.224+.425*p.hunger+.284*p.social+(together?(id?.177:.104):0)+(meal?.719:0),
        "去露台喝茶",id?"想陪 Mei 坐一会儿，听听她今天过得怎么样。":"喝点东西，吹一会儿海风。");
      offer("walk",.342+.147*p.energy+.126*p.social+(evening?.099:0),
        "到北岸散步","走到海边远眺一下，换换心情。");
      if(!meal&&!evening&&!shift&&p.energy>.404&&p.hunger<.841){
        const motivation=noise([id,day,hour,"enthusiasm"].join("/"));
        offer("tennis",-.218+.51*motivation+.457*p.practice+.269*p.energy+.184*p.social+
          (midday?.388:0)+(id&&other.practice>.365?.078:0),"去西湾练球",
          id?"想和 Mei 练习接发球，等她也有空再开始。":"今天手感不错，想找 Shawn 练练反手。");
      }
    }
  }
  return opts.sort((a,b)=>b.score-a.score);
}

export function chooseTogether(day:number,hour:number,weather:MacroWeather,p:Pair<Needs>):Pair<Intention>{
  const lists=([0,1] as const).map(i=>interests(i,day,hour,weather,p[i],p[i?0:1]));
  const wants=(id:Player,goal:Goal,margin:number)=>{
    const choices=lists[id],offer=choices.find(o=>o.goal===goal);
    return offer&&offer.score+margin>=choices[0].score?offer:undefined;
  };
  for(const goal of ["tennis","tea","walk"] as const){
    if(!lists.some(offers=>offers[0].goal===goal))continue;
    const a=wants(0,goal,.019+.086*p[0].social),b=wants(1,goal,.083+.117*p[1].social);
    if(a&&b)return [a,b];
  }
  const solo=(i:Player)=>lists[i].find(o=>o.goal!=="tennis")!;
  return [solo(0),solo(1)];
}

// Shared decision windows, in world hours. These are occasions to make
// a choice, not a script assigning the two characters the same activity.
const hours=[0,6.25,7.12,9.08,11.21,11.81,14,16.12,18.33,19.42,20.626,22.25,24];
export function westDay(day:number,weather:MacroWeather){
  let needs:Pair<Needs>=[initialNeeds(day,0),initialNeeds(day,1)];
  return hours.slice(0,-1).map((hour,i)=>{
    const choices=chooseTogether(day,hour,weather,needs);
    const duration=hours[i+1]-hour;
    const shared=choices[0].goal===choices[1].goal&&["tennis","walk","tea"].includes(choices[0].goal);
    const later=(id:Player)=>afterActivity(needs[id],choices[id].goal,duration,shared);
    const state={hour,until:hours[i+1],choices,needs,shared};
    needs=[later(0),later(1)];
    return state;
  });
}
export type ChoiceWindow=ReturnType<typeof westDay>[number];
export const currentDay=(time:number)=>worldMoment(time).day;
