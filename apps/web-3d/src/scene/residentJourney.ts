import {sharedRest} from "./sharedRest";
import {deckPoint,fishingTrip,sailingTimes} from "./seamanship";
import * as THREE from "three";
import {
  apartmentFor,APARTMENTS,BERTH,LIFT,FISH_PIER,placeById,residentSeed,hasAutonomy,
  type AgentProfile,type Place
} from "@eden/shared";
import {driverSeat,knobAngle,roadster,seatPosition} from "./driving";
import {
  distance,livePedestrians,makePose,takeStep,turn,
  type Destination,type FootPoint,type WalkerPose,type Walkways
} from "./pedestrians";
import {activityFor,type Activity} from "./residentMotion";
import {temperament} from "./trafficRules";

const {smoothstep,clamp,lerp,damp}=THREE.MathUtils;
const face=(angle:number)=>Math.atan2(Math.sin(angle),Math.cos(angle));
const ease=(u:number)=>smoothstep(u,0,1);
const outsideLift={x:LIFT.x,z:LIFT.z+1.488};
function placeInLobby(b:WalkerPose){
  if(b.liftQueue)return b.liftQueue;
  const others=[...livePedestrians.values()].filter(p=>p!==b);
  for(let i=0;i<30;i++){
    const point=i<10?{x:LIFT.x+(i%2?-1:1)*1.35,z:11.29+Math.floor(i/2)*.81}:
      {x:LIFT.x+(i%2?-1:1)*(1.89+.82*(Math.floor((i-10)/2)%4)),z:16.58+Math.floor((i-10)/8)*.81};
    if(others.every(p=>!p.liftQueue||distance(p.liftQueue,point)>.61))return b.liftQueue=point;
  }
  return b.liftQueue={x:LIFT.x,z:15.21};
}
function floorBusy(body:WalkerPose){
  const apt=body.apartment;
  if(!apt)return false;
  for(const other of livePedestrians.values()){
    if(other===body)continue;
    if(other.inHall&&other.apartment&&Math.floor(apt/100)===Math.floor(other.apartment/100))return true;
    if(other.liftFloor===Math.floor(apt/100))return true;
  }
  return false;
}
export const bedHeight=.506;

export function suite(number:number){
  const unit=apartmentFor(number);
  const {wing,side}=unit;
  const place=(x:number,z:number)=>({x:APARTMENTS.x+side*x,z:APARTMENTS.z+wing*z});
  const corridor=place(0,1.13),threshold=place(1.34,1.13);
  const bed={...place(2.844,2.072),height:bedHeight,yaw:wing>0?Math.PI:0};
  const chair={...place(1.51,2.369),height:.46,yaw:wing>0?0:Math.PI};
  const aisle=place(1.942,1.716);
  return {...unit,bed,chair,corridor,threshold,aisle};
}
type Cushion={height:number;x:number;z:number;yaw:number;style:NonNullable<Place["seat"]>["style"]|"bed"};
type Step="rest"|"depart"|"outside"|"sit"|"lobby"|"floor"|"lift"|"embark"|"drive"|"alight"|"boarding"|"aboard"|"disembark";
type Ground=(x:number,z:number)=>number;

export function dailyActivity(agent:AgentProfile,destination:Destination):Activity {
  const visit=destination.visit;
  if(!visit)return activityFor(agent.status,agent.currentAction??"");
  switch(visit.kind){
    case "sleep":return "sleep";
    case "drive":return "drive";
    case "work":return visit.venue==="fishing"?"haul":visit.venue==="lab"||visit.venue==="home"?"computer":"read";
    case "shop":return "carry";
    case "meet":return visit.venue==="hotel"?"meal":"talk";
    case "tend":case "meal":case "rest":case "read":case "craft":return visit.kind;
    default:return "idle";
  }
}
export const journeys=new Map<string,ResidentJourney>();

// Reconstruct only an uncompleted trip. Older booked visits do not have
// an origin, so an already-arrived resident can safely keep their seat.
export function remainingWalk(layout:Walkways,source:FootPoint,path:FootPoint[],budget:number){
  let last=source;
  while(path.length>1){
    const len=distance(last,path[0]);
    if(len>budget)break;
    budget-=len;
    last=path.shift()!;
  }
  if(!path.length)return {x:last.x,z:last.z};
  const next=path[0];
  // Don't create a pedestrian in live traffic. Re-check the signal when
  // leaving the kerb, using the current vehicles and crossing clock.
  const u=next.crossing?0:clamp(budget/Math.max(.001,distance(last,next)),0,.946);
  const point={x:lerp(last.x,next.x,u),z:lerp(last.z,next.z,u)};
  return layout.canStand(point)?point:{x:last.x,z:last.z};
}
const waits={signal:"等人行绿灯",car:"观察来车，等候过街",queue:"排队等候"};
function goalKey(d:Destination){
  const v=d.visit;
  if(v?.kind==="sleep")return "sleep/"+v.stop;
  return v?[v.day,v.id,v.stop,v.kind].join("/"):[d.x,d.z,d.yaw].join("/");
}
function settle(b:WalkerPose,pos:FootPoint,yaw:number){
  b.x=pos.x;b.z=pos.z;b.yaw=yaw;b.speed=0;
  b.turnRate=b.sidestep=0;
}
function blend(body:WalkerPose,start:FootPoint,end:FootPoint,t:number){
  body.x=lerp(start.x,end.x,t);body.z=lerp(start.z,end.z,t);
}

/** A resident is never recreated on a snapshot. Accept a new destination at
 * the next safe point. In particular finish the crossing, lift or active
 * drive before getting up and leaving for the next appointment. */
export class ResidentJourney {
  readonly body:WalkerPose;
  readonly unit:ReturnType<typeof suite>;
  phase:Step="rest";
  path:FootPoint[]=[];
  target:Destination;
  private key:string;
  private seat:Cushion|undefined;
  private progress=0;
  private nextWalk=0;
  private time=0;
  private layout?:Walkways;
  private up=false;
  private busy=false;
  private baseYaw=0;
  private readonly seed:number;
  private readonly id:string;
  private readonly temperamentSeed:number;
  private opening?:{from:FootPoint;elapsed:number};
  private excursion=0;
  attention?:number;
  constructor(agent:AgentProfile,destination:Destination,seed:number,now?:number){
    this.seed=seed;
    this.id=agent.id;
    this.temperamentSeed=residentSeed(agent.id+"/habits");
    this.unit=suite(agent.citizenNumber??1);
    this.target=destination;
    this.key=goalKey(destination);
    this.body=makePose(destination,destination.yaw??Math.sin(seed)*2.42,temperament(agent.id,agent));
    this.setTarget(destination);
    const b=this.body,v=destination.visit;
    const from=v?.departure??agent.position;
    if(now!=null&&from&&Number.isFinite(from.x+from.z)&&v&&hasAutonomy(agent)&&
      now>=v.startedAt&&now<v.arrivesAt&&distance(from,v)>.21){
      this.opening={from:distance(from,LIFT)<.32?outsideLift:from,elapsed:(now-v.startedAt)/1000};
      b.x=this.opening.from.x;b.z=this.opening.from.z;
      this.enter("outside");
      return;
    }
    if(destination.visit?.venue==="home"){
      b.apartment=this.unit.number;
      b.y=this.unit.y;
    }
    if(this.seat)this.posture(1);
    if(destination.visit?.venue==="road")this.enter("embark");
    if(destination.visit?.venue==="fishing")this.enter("boarding");
  }

  dispose(){
    if(journeys.get(this.id)===this)journeys.delete(this.id);
    if(roadster.driver===this.id)roadster.release();
    if(fishingTrip.guest===this.id)fishingTrip.guest=undefined;
    if(livePedestrians.get(this.id)===this.body)livePedestrians.delete(this.id);
  }

  private setTarget(d:Destination){
    this.target=d;
    this.key=goalKey(d);
    const v=d.visit;
    this.body.tennis=v?.kind==="tennis"&&v.companionId?
      {side:v.stop==="tennis/west"?0:1,peer:v.companionId,ready:false,playing:false}:undefined;
    this.baseYaw=d.yaw??Math.sin(this.seed)*2.42;
    const chair=v&&placeById.get(v.stop)?.seat;
    this.seat=chair&&{...chair,yaw:this.baseYaw};
    if(v?.venue==="home"){
      const sleep=v.kind==="sleep"||v.kind==="rest";
      this.seat=sleep?{...this.unit.bed,style:"bed"}:{...this.unit.chair,style:"desk"};
      this.baseYaw=this.seat.yaw;
    }
  }

  private enter(phase:Step){
    this.phase=phase;
    this.progress=0;
    this.busy=false;
    const b=this.body;
    b.wait=undefined;
    b.crossingChoice=undefined;
    b.speed=0;
    b.turnRate=0;
    this.nextWalk=0;
  }

  private get approach(){
    return this.target.visit?.venue==="home"?this.unit.aisle:this.target;
  }

  // Finish the approach, pivot, then lower the pelvis. Keep both feet flat
  // during the transfer of weight. Getting up traverses the same arc in reverse.
  private posture(t:number){
    const b=this.body,seat=this.seat!;
    const bed=seat.style==="bed";
    const step=smoothstep(t,0,.43);
    const sit=smoothstep(t,.42,bed?.71:1);
    const lie=bed?smoothstep(t,.7,1):0;
    const angle=seat.yaw;
    const forward=seat.style==="cafe"||seat.style==="desk"?.195:.385;
    const end={x:seat.x+Math.sin(angle)*forward*(1-sit),z:seat.z+Math.cos(angle)*forward*(1-sit)};
    if(bed){
      const side=this.target.visit?.booking?.side;
      end.x+=(side?side*.592:-this.unit.side*.38)*(1-lie);
    }
    const approach=this.approach;
    blend(b,approach,end,step);
    const facing=Math.atan2(end.x-approach.x,end.z-approach.z);
    b.yaw=angle+face(facing-angle)*(1-smoothstep(t,.07,.461));
    b.speed=distance(approach,end)*(6*.5/.43)/(bed?3.33:2.23)*Math.sin(Math.PI*step);
    b.seatId=t>.001?this.target.visit?.stop:undefined;
    b.seatHeight=seat.height;
    b.sitting=sit*(1-lie);
    b.lying=lie;
    if(t===0||t===1)b.speed=0;
  }

  private walkToStreet(){
    const u=this.unit;
    if(this.body.apartment){
      this.up=false;
      this.path=[u.threshold,u.corridor,outsideLift];
      this.enter("floor");
    }else this.enter("outside");
  }

  private newRoute(layout:Walkways,d:Destination){
    const b=this.body;
    const continuous=this.phase==="outside"&&this.path.length>0;
    const priorSpeed=b.speed;
    this.setTarget(d);
    b.detour=undefined;b.sidestep=0;b.yieldTime=0;
    if(!layout.canStand(b))Object.assign(b,layout.nearest({x:b.x,z:b.z}));
    b.inHall=false;
    if(d.visit?.venue!=="home")b.liftQueue=undefined;
    const target=d.visit?.venue==="home"?placeInLobby(b):d;
    this.path=distance(b,target)>.05?layout.route(b,target):[];
    this.enter("outside");
    if(continuous&&this.path.length)b.speed=priorSpeed;
    if(!this.path.length&&distance(b,target)<.06)this.arrive();
  }

  // Free time is a short loop with at least two distinct stops. A public
  // plaza, shop aisle and a waterfront have different usable directions.
  private stroll(layout:Walkways,d:Destination,jog:boolean){
    const b=this.body;
    const n=++this.excursion;
    const bearing=residentSeed(this.id+"/"+this.key+"/"+n)%1024*Math.PI/512;
    for(let i=0;i<18;i++){
      const angle=bearing+i*2.39996;
      const reach=(jog?8.62:4.183)*(1-.024*i);
      const x=reach*Math.cos(angle),z=reach*Math.sin(angle);
      const a={x:d.x+x,z:d.z+z};
      const c={x:d.x+x*.49-z*.461,z:d.z+z*.49+x*.461};
      if(!layout.walkable(b,a)||!layout.walkable(a,c)||!layout.walkable(c,d))continue;
      if(Math.min(distance(a,b),distance(a,c))<1.027)continue;
      this.path=[a,c,d];
      this.enter("outside");
      return true;
    }
    return false;
  }

  private arrive(){
    const b=this.body;
    if(this.target.visit?.venue==="home"){
      this.up=true;
      this.enter("lobby");
    }else if(this.target.visit?.venue==="fishing"){
      this.enter("boarding");
    }else if(this.target.visit?.venue==="road"){
      this.enter("embark");
    }else if(this.seat){
      this.enter("sit");
    }else{
      this.enter("rest");
      b.seatId=undefined;
    }
  }


  private moveLift(dt:number){
    const b=this.body,u=this.unit;
    b.activityLabel=this.up?"乘电梯回家":"乘电梯去大厅";
    if(!this.busy){
      for(const other of livePedestrians.values()){
        if(other!==b&&other.liftFloor!=null){
          b.activityLabel="等电梯";
          b.yaw=turn(b.yaw,Math.PI,dt*3.7);
          return;
        }
      }
      this.busy=true;
    }
    const t=this.progress+=dt;
    const span=1.3+(u.y-.14)/3.4;
    const travel=smoothstep(t,2.99,2.99+span);
    const out=t-span-3;
    const entry=smoothstep(t,.53,2.024),exit=smoothstep(out,.6,2.1);
    b.liftOpen=smoothstep(t,0,.61)*(1-smoothstep(t,2.32,2.97))+
      smoothstep(out,0,.624)*(1-smoothstep(out,2.24,2.89));
    blend(b,outsideLift,LIFT,entry-exit);
    b.yaw=turn(b.yaw,t<1.83?Math.PI:0,dt*4.93);
    b.speed=1.46*Math.sin(Math.PI*(entry-exit));
    b.y=lerp(.14,u.y,this.up?travel:1-travel);
    b.liftFloor=this.up?(travel<.5?0:u.floor):(travel>.5?0:u.floor);
    if(out>=2.89){
      b.liftFloor=b.liftOpen=undefined;
      b.apartment=this.up?u.number:undefined;
      if(this.up){
        b.inHall=true;
        this.path=[u.corridor,u.threshold,u.aisle];
        this.enter("floor");
      }else{
        // Rebuild the street leg from the lobby, using the latest snapshot.
        this.key="";
        this.path=[];
        this.enter("outside");
      }
    }
  }

  private sail(dt:number){
    const b=this.body,{boat,ops}=fishingTrip;
    const working=this.phase==="aboard",boarding=this.phase==="boarding";
    if(boarding&&!this.progress&&!fishingTrip.board(this.id)){
      b.activityLabel=fishingTrip.weather==="typhoon"?"等风浪平息":"在码头候船";
      b.looking=.41*Math.sin(this.time*.54);
      b.yaw=turn(b.yaw,1.34,dt*3);
      return;
    }
    const t=Math.min(1,(this.progress+=dt)/3.15);
    const u=working?1:boarding?t:1-t;
    const step=ease(u);
    const berth=deckPoint(boat,.508,-1.286);
    const foot=fishingTrip.landing;
    const crossing=smoothstep(step,.12,.492);
    const onDeck=smoothstep(step,.506,.98);
    const x=b.x,z=b.z;
    blend(b,this.target,foot,smoothstep(step,0,.46));
    blend(b,b,berth,smoothstep(step,.46,1));
    b.y=lerp(lerp(FISH_PIER.deck,foot.y,crossing),berth.y,onDeck);
    b.vehicleId="trawler";
    b.deck={yaw:boat.yaw,pitch:boat.pitch*crossing,roll:boat.roll*crossing};
    const facing=working?boat.yaw+Math.PI-.194:boarding?Math.PI/2:-Math.PI/2;
    b.yaw=turn(b.yaw,facing,dt*5.9);
    b.speed=!working&&dt>0?Math.min(1.6,Math.hypot(b.x-x,b.z-z)/dt):0;
    b.activityLabel=working?ops.phase:boarding?"走过跳板登船":"上岸交接渔获";
    if(working){
      b.activity=ops.rope>.12?"haul":"idle";
      b.looking=.26*Math.sin(this.time*.7);
      if(fishingTrip.weatherHold||fishingTrip.elapsed>=sailingTimes.unload)this.enter("disembark");
    }else if(t>=1){
      if(boarding)this.enter("aboard");
      else{
        fishingTrip.guest=undefined;
        b.deck=undefined;b.vehicleId=undefined;
        this.enter("rest");
      }
    }
  }

  private ride(dt:number){
    const b=this.body;
    const pose=roadster.car.pose;
    const seat=seatPosition(pose,roadster.attitude);
    const yaw=seat.yaw;
    b.seatHeight=driverSeat.height;
    b.footwell=driverSeat.footwell;
    b.activityLabel="在路边等车";
    if(this.phase==="drive"){
      settle(b,seat,yaw);
      b.y=seat.y;b.steering=knobAngle();
      b.deck={yaw,...roadster.attitude};
      b.sitting=b.driving=1;
      b.looking=-.26*b.steering;
      b.activityLabel=roadster.stage==="leaving"?"观察后视镜，等待并线":
        pose.speed>.16?"沿着滨海大道开车":"停车等候通行";
      if(roadster.stage==="arrived")this.enter("alight");
      return;
    }
    if(!roadster.reserve(this.id))return;
    const board=this.phase==="embark";
    b.vehicleId=roadster.car.id;
    b.deck=undefined;
    b.activityLabel=board?"打开车门，坐进驾驶座":"靠边停好车，准备下车";
    const elapsed=this.progress+=dt;
    const t=board?elapsed:4.85-elapsed;
    roadster.door=smoothstep(t,.28,1.24)*(1-smoothstep(t,3.73,4.76));
    const atDoor=smoothstep(t,1.12,2.39);
    const sit=smoothstep(t,2.35,3.59);
    const beside={x:BERTH.x-.539,z:BERTH.z+.025};
    blend(b,this.target,beside,atDoor);
    blend(b,b,seat,sit);
    b.y=lerp(-.022,.043,sit);
    b.yaw=turn(b.yaw,yaw+Math.PI*.47*(1-sit),dt*4.66);
    b.speed=.81*Math.sin(Math.PI*atDoor);
    b.sitting=sit;
    b.driving=smoothstep(t,3.03,4.56);
    b.steering=0;
    if(elapsed>=4.85){
      if(board){
        roadster.stage="leaving";
        this.enter("drive");
      }else{
        b.vehicleId=undefined;
        b.steering=b.driving=b.sitting=0;
        b.footwell=undefined;
        roadster.release();
        this.enter("rest");
      }
    }
  }

  // Look where a decision is being made. Conversation partners share one
  // clock and take complementary turns, with gaps and small listener nods.
  private interact(dt:number,layout:Walkways){
    const b=this.body,v=this.target.visit;
    const t=this.time;
    let facing=this.baseYaw;
    if(b.wait==="signal"||b.wait==="car"||b.crossingChoice?.entered){
      const progress=(t+this.seed%23)%5.8;
      b.looking=.67*(smoothstep(progress,.1,.7)-smoothstep(progress,.95,1.4)-
        smoothstep(progress,1.4,2.13)+smoothstep(progress,2.84,3.46))*(b.speed>.15?.54:1);
    }else if(b.lying&&v?.booking){
      b.looking=-v.booking.side*(.33+.027*Math.sin(.312*t))*b.lying;
    }else if(this.phase==="rest"&&!b.lying){
      const social=b.activity==="talk"||b.activity==="meal"&&!!v?.companionId;
      const relaxed=b.activity==="idle"||b.activity==="meal"||b.activity==="carry"||b.activity==="rest";
      let gaze=0,peer:string|undefined,nearby=social?(v?.venue==="hotel"?4.46:3.44):2.13;
      if(social||relaxed){
        for(const [key,other] of livePedestrians){
          if(other===b||other.vehicleId||other.lying||other.speed>.24||Math.abs(other.y-b.y)>.38)continue;
          if(v?.companionId&&key!==v.companionId)continue;
          const r=distance(b,other);
          if(r>=nearby||r<.39)continue;
          if(!layout.clear(b,other)&&!v?.companionId&&!(other.seatId&&b.seatId))continue;
          const angle=Math.atan2(other.x-b.x,other.z-b.z);
          gaze=face(angle-b.yaw);
          if(!social&&Math.abs(gaze)>1.92)continue;
          nearby=r;peer=key;
          if(!b.sitting)facing=angle;
        }
      }
      if(peer){
        this.attention=gaze;
        b.partnerId=peer;
        const a=this.id<peer;
        const seed=residentSeed(a?this.id+peer:peer+this.id);
        const length=7.61+(seed%401)*.01;
        const tick=(t+(seed%1077)/51)%length;
        const half=length*(.41+((seed>>>13)%17)*.01);
        const start=a?0:half,stop=a?half:length;
        const speaking=smoothstep(tick,start+.12,start+.41)*(1-smoothstep(tick,stop-.59,stop-.175));
        b.speaking=speaking;
        const onset=(tick-(a?half:0)+length)%length;
        b.nod=(1-speaking)*Math.exp(-((onset-1.82)**2)*2.45)*Math.sin((onset-1.64)*7.1);
        b.interest=.58+.32*(.5+.5*Math.sin(t*1.74));
      }else{
        b.looking=.163*Math.sin(t*.721+this.seed%49)*(b.sitting?.4:1);
      }
      if(!b.sitting)b.yaw=turn(b.yaw,facing,dt*2.47);
    }else if(this.phase==="outside"){
      b.looking=.062*b.turnRate+(b.cornerLook??0);
    }
  }


  advance(agent:AgentProfile,d:Destination,layout:Walkways,pace:number,dt:number,time:number,
          now:number,ground:Ground,roam:boolean){
    const b=this.body;
    const current=goalKey(d);
    const changed=current!==this.key;
    this.attention=undefined;
    this.time=b.clock=time;
    b.mood=agent.mood;b.energy=agent.energy;
    b.nod=b.interest=b.speaking=b.looking=0;
    b.partnerId=undefined;
    const v=d.visit;
    const deadline=v?clamp((now-v.arrivesAt+22_000)/42_000,0,1):0;
    const appointment=v&&["work","meet","craft","drive","tend"].includes(v.kind);
    b.habits.urgency=v?clamp((appointment?.21:.034)+deadline*(appointment?.66:.38)+
      (this.temperamentSeed%81)*.002-.09*clamp((40-agent.energy)/30,0,1),0,1):.08;
    if(this.opening){
      const {from,elapsed}=this.opening;
      this.opening=undefined;
      const nearby=[...livePedestrians.values()].filter(o=>o!==b&&Math.abs(o.y)<.54&&!o.vehicleId);
      const start=layout.nearest(from,true,nearby);
      b.x=start.x;b.z=start.z;
      this.newRoute(layout,d);
      if(this.path.length){
        const at=remainingWalk(layout,start,this.path,elapsed*pace);
        const next=this.path[0];
        settle(b,at,Math.atan2(next.x-at.x,next.z-at.z));
      }
      this.layout=layout;
    }
    if((this.phase==="boarding"||this.phase==="sit"||this.phase==="embark")&&changed&&!this.progress)
      this.newRoute(layout,d);
    if(this.phase==="lobby"&&changed&&!b.inHall)this.newRoute(layout,d);
    if(this.phase==="rest"&&changed&&!(b.apartment&&floorBusy(b))){
      if(this.seat){b.inHall=!!b.apartment;this.enter("depart");}
      else this.newRoute(layout,d);
    }else if(this.phase==="outside"&&(changed||this.layout!==layout)&&!b.crossingChoice?.entered){
      this.newRoute(layout,d);
    }
    this.layout=layout;

    const kind=this.target.visit?.kind;
    const intent=dailyActivity(agent,this.target);
    b.activity=this.phase==="rest"?(intent==="drive"?"idle":intent):"idle";
    b.activityLabel=this.target.visit?.title??agent.currentAction??"";
    if(b.tennis)b.tennis.ready=this.phase==="rest"&&!changed;
    if(this.phase==="rest"){
      if(b.tennis)b.activityLabel=b.tennis.playing?this.target.visit!.title:"在底线热身，等球友到场";
      if(kind==="meet"&&this.target.visit?.companionId){
        const peer=livePedestrians.get(this.target.visit.companionId);
        if(!peer||distance(b,peer)>4.45||Math.abs(b.y-peer.y)>.65){
          b.activityLabel="在"+this.target.visit.location+"等同伴";
          b.activity="idle";
        }
      }
      if(this.target.visit?.venue==="fishing"){
        b.activity="read";
        b.activityLabel="在码头核对今天的渔获";
        if(fishingTrip.berthed&&fishingTrip.elapsed<=8&&v&&v.endsAt-now>147000)this.enter("boarding");
      }
      if(intent==="drive")b.activityLabel="停好车，在海边歇一会儿";
      if(!this.seat&&!agent.traits.isHumanAvatar&&roam&&
        (kind==="walk"||kind==="jog"||(!kind&&agent.status==="active"&&d.yaw==null&&intent!=="tend"))){
        if(!this.nextWalk)this.nextWalk=time+(kind==="jog"?.28:1+this.seed%9);
        if(time>=this.nextWalk){
          if(!this.stroll(layout,d,kind==="jog"))this.nextWalk=time+1.47;
        }
      }
    }
    switch(this.phase){
      case "outside":{
        if(!this.path.length&&distance(b,this.target.visit?.venue==="home"?b.liftQueue??outsideLift:this.target)>.09){
          // An incomplete graph after a new building arrives cannot be
          // resolved by moving the resident straight through it.
          this.progress+=dt;
          if(this.progress>2)this.newRoute(layout,d);
          b.activityLabel="在路边等候";
          break;
        }
        const jogging=kind==="jog";
        const speed=jogging?Math.max(2.33,pace*1.79):pace*(.95+.331*b.habits.urgency);
        b.effort=jogging?1:b.habits.urgency;
        takeStep(b,this.path,speed,dt,layout,time);
        if(intent==="carry")b.activity="carry";
        b.activityLabel=b.wait?waits[b.wait]:b.crossingChoice?.violation?"赶时间，趁车流空隙闯红灯":
          b.crossingChoice?.entered?"沿斑马线过街":jogging?"慢跑":kind==="walk"?"散步":
          this.target.visit?"前往"+this.target.visit.location:"步行中";
        if(!this.path.length)this.arrive();
        break;
      }
      case "lobby":{
        b.activityLabel="在大厅等电梯";
        if(!b.inHall){
          b.yaw=turn(b.yaw,Math.atan2(LIFT.x-b.x,LIFT.z-b.z),dt*3.5);
          const occupied=[...livePedestrians.values()].some(p=>p!==b&&
            (p.liftFloor!=null||p.inHall&&(!p.apartment||Math.floor(p.apartment/100)===this.unit.floor)));
          if(occupied)break;
          b.inHall=true;
          b.liftFloor=0;
          this.path=layout.route(b,outsideLift);
        }
        takeStep(b,this.path,1.22,dt,layout,time);
        if(!this.path.length){
          b.liftQueue=undefined;
          this.enter("lift");
        }
        break;
      }
      case "lift":this.moveLift(dt);break;
      case "floor":
        b.activityLabel=this.up?"走回房间":"出门去电梯";
        takeStep(b,this.path,Math.min(1.15,pace),dt,layout,time);
        if(!this.path.length)this.enter(this.up?"sit":"lift");
        break;
      case "depart":case "sit":{
        const sit=this.phase==="sit";
        if(sit&&this.progress===0&&this.target.visit){
          const stop=this.target.visit.stop;
          if([...livePedestrians.values()].some(p=>p!==b&&p.seatId===stop)){
            b.activityLabel="等候座位";break;
          }
        }
        const laying=this.seat?.style==="bed";
        b.activityLabel=sit?(laying?"准备躺下":"转身坐下"):(laying?"起床":"起身离开");
        const span=laying?3.33:2.23;
        if(this.progress===0)this.baseYaw=b.yaw;
        const u=Math.min(1,(this.progress+=dt)/span);
        this.posture(sit?u:1-u);
        b.yaw=this.baseYaw+face(b.yaw-this.baseYaw)*ease(u*3.8);
        if(u>=1){
          if(sit){
            b.inHall=false;
            this.baseYaw=this.seat!.yaw;
            this.enter("rest");
          }else{
            this.walkToStreet();
            if(!b.apartment)this.newRoute(layout,d);
          }
        }
        break;
      }
      case "boarding":case "aboard":case "disembark":
        this.sail(dt);
        break;
      case "embark":case "drive":case "alight":
        b.activity="drive";
        this.ride(dt);
        break;
    }
    const street=!b.apartment&&!b.vehicleId&&b.liftFloor==null;
    if(street){
      const y=ground(b.x,b.z);
      b.y=b.groundAt?damp(b.y,y,21,dt):y;
      b.groundAt=ground;
    }else b.groundAt=undefined;
    b.indoors=!!(b.apartment||b.inHall||b.liftFloor!=null);
    if(this.phase!=="outside")b.effort=0;
    const visit=this.target.visit;
    const companion=visit?.companionId?livePedestrians.get(visit.companionId):undefined;
    b.embrace=sharedRest(b,companion,visit?.booking?.side??0,dt);
    this.interact(dt,layout);
  }
}

