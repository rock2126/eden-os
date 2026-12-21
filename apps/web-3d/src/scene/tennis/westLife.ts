import {MathUtils} from "three";
import {WORLD_DAY_MS,WORLD_HOUR_MS,type MacroWeather} from "@eden/shared";
import {makePose,turn,type WalkerPose} from "../pedestrians";
import {activeStroke,court,rallyDuration,type Player} from "./rally";
import {practicePosition,practiceTime,sessionLength,interval,basketTime,pauseAt,type Session} from "./session";
import {clubFloor,place,trip} from "./clubWalk";
import {currentDay,friends,keys,westDay,type ChoiceWindow,type Goal,type Intention,type Pair} from "./intent";

const {clamp,smoothstep}=MathUtils;
const seconds=WORLD_HOUR_MS/1000;
const players=[0,1] as const;
const drowsy=(id:Player)=>place(id,"sleep");
function makePlayer(id:Player){
  const bed=drowsy(id);
  const body=makePose(bed,0);
  body.groundAt=clubFloor;
  return {id,key:keys[id],name:friends[id],body,goal:"sleep" as Goal,reason:"",message:"",arrived:false,sport:false};
}
export type PlayerState=ReturnType<typeof makePlayer>;
type Stage={
  start:number;end:number;previous:Pair<Goal>;people:Pair<Intention>;walks:Pair<ReturnType<typeof trip>>;
  play:number;last:number;plan:ChoiceWindow;
};
const both=<A,>(f:(id:Player)=>A):Pair<A>=>[f(0),f(1)];
function stage(plan:ChoiceWindow,previous:Pair<Goal>,start=seconds*plan.hour,exit?:Pair<PlayerState>):Stage{
  const end=plan.until*seconds;
  const walks=both(i=>trip(i,previous[i],plan.choices[i].goal,start,exit?.[i]?.body));
  const play=start+Math.max(walks[0].duration,walks[1].duration)+2.12;
  // Always let the last rally return to the entrance coordinates. The
  // bench break and the hand-off keep their original 42 second interval.
  const room=Math.max(0,end-play-basketTime-.362);
  const rounds=Math.floor(room/sessionLength);
  const bonus=Math.min(2,Math.floor((room-rounds*sessionLength)/rallyDuration));
  const last=play+rounds*sessionLength+bonus*rallyDuration;
  return {start,end,previous,people:plan.choices,walks,play,last,plan};
}

export function westProgram(day:number,weather:MacroWeather){
  const plans=westDay(day,weather);
  return plans.map((plan,j)=>stage(plan,both(i=>plans[j-1]?.choices[i].goal??"sleep")));
}

function carryHome(person:PlayerState,s:Stage){
  const {body,id}=person;
  const c=s.people[id];
  const waiting=body.wait==="signal";
  const gettingUp=(body.sitting??0)>.024||(body.lying??0)>.02;
  body.activity=body.lying?"sleep":"idle";
  if(person.arrived){
    switch(c.goal){
      case "sleep":body.activity="sleep";break;
      case "breakfast":
      case "tea":body.activity="meal";break;
      case "work":
      case "read":body.activity="read";break;
      case "rest":body.activity="rest";break;
    }
  }
  return waiting?"在人行道边等绿灯":!person.arrived?
    gettingUp?"调整坐姿":c.goal==="tennis"?"步行去球场":c.goal==="walk"?c.title:c.goal==="tea"?"前往露台":"沿街回家":
    c.goal==="tennis"?"在场边热身":c.title;
}
function talk(a:PlayerState,b:PlayerState,t:number){
  const p=a.body,q=b.body;
  const together=!!(a.arrived&&b.arrived&&a.goal===b.goal&&(a.goal==="walk"||a.goal==="tea")&&
    Math.hypot(p.x-q.x,p.z-q.z)<6.1);
  if(!together)return;
  const voice=smoothstep((a.id?1:-1)*Math.sin(t*1.524+.26*Math.cos(t*.517)),.151,.581);
  p.partnerId=b.key;p.interest=.9;
  p.speaking=voice;
  p.nod=.52*(1-voice)*Math.sin(5.047*t);
  if(a.goal==="walk"){
    const toward=Math.atan2(q.x-p.x,q.z-p.z);
    p.yaw=turn(p.yaw,toward,smoothstep(t,0,1.3)*3.45);
    p.activity="talk";
    a.message="和 "+b.name+(voice>.413?" 聊起今天的事":" 一起看海");
  }else{
    p.activity=voice>.413?"talk":"meal";
    a.message=voice>.413?"和 "+b.name+" 聊天":"在露台喝茶";
  }
}

/** A local visitor simulation with no fabricated server accounts. Rejoining
 * the same day reconstructs the trip and score clock from the shared epoch.
 * Incoming weather changes never displace an athlete in a live swing. */
export class WestLife{
  readonly players=both(makePlayer);
  private program:Stage[]=[];
  private current?:Stage;
  private day=-1;
  private weather?:MacroWeather;
  private stamp=0;
  private world=0;
  private correction=0;
  seconds=0;
  playing=false;
  time=0;
  get ready(){return this.day>=0}
  // Reuse the last bounce of a changeover for a warm-up feed and
  // finish with the same controlled shot into the equipment basket.
  get handoff():Session|undefined{
    const s=this.current;
    if(!s||s.people[0].goal!=="tennis"||s.last<=s.play)return;
    const prep=this.seconds-s.play,settle=this.seconds-s.last;
    if(prep>=-1.68&&prep<0)return practiceTime(pauseAt+interval+prep);
    if(settle>=0&&settle<basketTime)return practiceTime(pauseAt+settle);
  }
  carryRacket(id:Player,session:Session){
    const {body}=this.players[id];
    const actor=practicePosition(id,session);
    const prep=this.seconds-this.current!.play,settle=this.seconds-this.current!.last;
    const fromHand=prep<0&&session.inBreak;
    const weight=fromHand?smoothstep(prep,-1.68,-.602):session.inBreak?1-smoothstep(settle,.126,.628):0;
    const yaw=body.yaw-Math.PI*.5;
    actor.x=MathUtils.lerp(court.z-body.z,actor.x,weight);
    actor.z=MathUtils.lerp(body.x-court.x,actor.z,weight);
    actor.yaw=yaw+Math.atan2(Math.sin(actor.yaw-yaw),Math.cos(actor.yaw-yaw))*weight;
    actor.sit=0;
    actor.speed=body.speed;
    actor.blend=MathUtils.lerp(1,actor.blend,session.inBreak?1:0);
    actor.attention=actor.voice=0;
    if(!session.inBreak)session.rest=4.62+this.seconds%(Math.PI*2/5.761);
    return actor;
  }
  get nextPractice(){
    return this.program.find(s=>s.people[0].goal==="tennis"&&s.play>this.seconds)?.play;
  }
  private updateDay(ms:number,weather:MacroWeather){
    const day=currentDay(ms);
    this.seconds=(ms-day*WORLD_DAY_MS)/1000;
    const t=this.seconds;
    const changed=this.day!==day;
    if(changed||!this.current){
      this.program=westProgram(day,weather);
      this.weather=weather;
      this.day=day;
    }else if(this.weather!==weather){
      // Wait for the first neutral stance (or the end of a journey)
      // before a rain cancellation. A late break in the rain can reopen
      // the next practice without forcing an immediate rematch.
      const prior=this.current;
      const frame=practiceTime(this.time);
      const phase=frame.stroke%rallyDuration;
      const late=prior.end-t<59;
      // During a rally retire at the next contact, using the actual spot
      // on each baseline. At a covered bench finish the hand-off first.
      const pending=this.playing&&(frame.inBreak||phase-(late?0:activeStroke(phase).time)>.123);
      const stillWalking=this.players.some(a=>!a.arrived);
      if(!pending&&!stillWalking||t>=prior.end){
        this.program=westProgram(day,weather);
        const index=this.program.findIndex(a=>t<a.end);
        const slot=this.program[index];
        if(slot){
          const restart=weather==="typhoon"||t>=prior.end;
          if(restart&&slot.end-t>=59)
            this.program[index]=stage(slot.plan,both(i=>prior.people[i].goal),t,this.playing?this.players:undefined);
          else if(t<prior.end){
            this.program[index]=restart?{...prior,last:Math.min(t,prior.last)}:prior;
          }
          const next=this.program[index+1];
          if(next)this.program[index+1]=stage(next.plan,both(i=>this.program[index].people[i].goal));
        }
        this.weather=weather;
      }
    }
    this.current=this.program.find(s=>t>=s.start&&t<s.end)??this.program[0];
  }
  // An absolute seek is useful on first load or after a large clock change.
  seek(ms:number,weather:MacroWeather="clear"){
    this.stamp=this.world=ms;
    this.correction=0;
    this.day=-1;
    this.updateDay(ms,weather);
    this.sample();
  }
  tick(ms:number,dt:number,weather:MacroWeather="clear"){
    if(dt<=0&&this.ready)return;
    if(!this.ready||Math.abs(ms-this.stamp)>WORLD_HOUR_MS*.5){
      this.seek(ms,weather);
      return;
    }
    if(ms!==this.stamp){
      this.stamp=ms;
      this.correction=ms-this.world;
    }
    // A late heartbeat should not jerk a wrist through the ball.
    const d=clamp(dt,0,.094)*1000;
    const adjust=clamp(this.correction,-.085*d,.085*d);
    this.correction-=adjust;
    this.world+=d+adjust;
    this.updateDay(this.world,weather);
    this.sample(d/1000);
  }
  private sample(dt=0){
    const s=this.current!,t=this.seconds;
    const play=s.people[0].goal==="tennis"&&s.people[1].goal==="tennis"&&t>=s.play&&t<s.last;
    this.playing=play;
    this.time=play?t-s.play:0;
    const session=play?practiceTime(this.time):null;
    const a=this.players[0].body.yaw,before=this.players[1].body.yaw;
    for(const id of players){
      const person=this.players[id],b=person.body;
      const {goal,reason}=s.people[id],needs=s.plan.needs[id];
      b.clock=t;b.energy=needs.energy*100;b.mood=74+needs.social*19;
      b.partnerId=undefined;b.speaking=b.nod=b.effort=0;b.interest=.375;
      b.looking=Math.sin(t*1.23+id)*.265;
      person.reason=reason;
      person.goal=goal;
      person.arrived=s.walks[id].sample(b,t-s.start);
      // Keep the racket and kit on the walk home. Leave them inside a
      // doorway rather than switching outfits at the pedestrian crossing.
      const returning=s.previous[id]==="tennis"&&!person.arrived;
      person.sport=play||!!((goal==="tennis"||returning)&&!b.indoors&&!b.sitting&&!b.lying);
      if(session){
        const actor=practicePosition(id,session);
        const partner=keys[id?0:1];
        b.x=court.x+actor.z;b.z=court.z-actor.x;b.y=court.y;
        b.yaw=actor.yaw+Math.PI*.5;
        b.sitting=actor.sit;b.lying=0;
        b.effort=1-actor.blend;b.speed=actor.speed;
        b.activity=actor.attention?"talk":"idle";
        b.speaking=actor.voice;b.partnerId=partner;
        person.message=actor.sit>.6?actor.voice>.5?"换边聊天":"坐下喝水":actor.blend?"换边走动":
          Math.abs(actor.p.phase)<.217?"挥拍回球":"移动接球";
      }else{
        b.y=clubFloor(b.x,b.z);
        person.message=carryHome(person,s);
        if(goal==="tennis"&&person.arrived){
          person.message=t<s.play?"热身等球友":"在底线放松";
          b.looking=.164*Math.sin(t*.986+id);
        }
      }
    }
    if(!play&&s.plan.shared){
      const age=t-s.play;
      talk(this.players[0],this.players[1],age);
      talk(this.players[1],this.players[0],age);
    }
    for(const p of this.players){
      p.body.activityLabel=p.message;
      if(!dt||play)continue;
      const previous=p.id?before:a;
      const angle=p.body.yaw-previous;
      const difference=Math.atan2(Math.sin(angle),Math.cos(angle));
      p.body.turnRate=clamp(difference/dt,-5.6,5.6);
      p.body.yaw=previous+p.body.turnRate*dt;
    }
  }
}

export const bayLife=new WestLife();
