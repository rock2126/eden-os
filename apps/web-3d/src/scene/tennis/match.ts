import {MathUtils,Vector3} from "three";
import {after,ballRadius,contacts,court,playerFrame,playerStride,rallyDuration,tennisBall,type Player,type Stroke} from "./rally";

type Pair=[number,number];
export type Score={games:Pair;points:Pair;server:Player;second:boolean;winner?:Player};
export const opening=():Score=>({games:[0,0],points:[0,0],server:0,second:false});
const opponent=(id:Player):Player=>id?0:1;
export function award(score:Score,result:Player|"fault"):Score{
  if(score.winner!==undefined)return score;
  if(result==="fault"&&!score.second)return {...score,second:true};
  const id=result==="fault"?opponent(score.server):result;
  const next:Score={...score,points:[...score.points],second:false};
  if(++next.points[id]>=4&&next.points[id]-next.points[opponent(id)]>=2){
    next.points=[0,0];
    next.games=[...score.games];
    if(++next.games[id]===2)next.winner=id;
    else next.server=opponent(score.server);
  }
  return next;
}
export function digits({points:[a,b]}:Score){
  if(Math.min(a,b)>=3)return [a>b?"AD":"40",b>a?"AD":"40"];
  return [a,b].map(n=>["0","15","30","40"][n]);
}
const box=(s:Score)=>(s.server?-1:1)*((s.points[0]+s.points[1])%2?-1:1);
export function serviceIn(s:Score,v:Vector3){
  const x=v.x*box(s),z=v.z*(s.server?-1:1);
  return x>=0&&x<=court.singles&&z>0&&z<=court.service;
}

type Hit={at:number;stroke:Stroke;bounce:Vector3;duration:number;power:boolean;label:string;impact:Vector3};
type Attempt={before:Score;score:Score;start:number;end:number;hits:Hit[];result:string;finish:number};
const span=3*rallyDuration;
const attempts:Attempt[]=[];

// Store each player's moves in real match time. A change in service
// placement must move the footprint too, not just slide the root sideways.
type Move={at:number;stroke:Stroke;ready:boolean};
const moves:[Move[],Move[]]=[[],[]];
function move(at:number,stroke:Stroke,ready=false,dx=0){
  if(dx){
    const position=stroke.position.clone(),impact=stroke.impact.clone();
    position.x+=dx;impact.x+=dx;
    stroke={...stroke,position,impact};
  }
  moves[stroke.player].push({at,stroke,ready});
}
// Keep the initial receiver on the registered start spot for both courts.
const receiver=playerFrame(1,0);
const waiting={...receiver.next,position:new Vector3(receiver.x,0,receiver.z)};
export const waitingReceiver={...playerStride(waiting,waiting,0,2),phase:1.2};
let score=opening(),seed=7813,length=0;
function random(){
  seed=(Math.imul(seed,1664525)+1013904223)>>>0;
  return seed/4294967296;
}
// Keep a seekable event log in playing seconds. A bench break, camera
// cut or frame drop cannot resample a result or count the point twice.
function block(){
  if(!length)move(0,waiting,true);
  const limit=length+(length===0||Math.abs(length/span-Math.round(length/span))<.00001?2:1)*rallyDuration;
  let at=length===0?0:length+2;
  while(at<limit-2.8){
    if(score.winner!==undefined)score=opening();
    const before=score;
    const sign=box(score),server=score.server;
    const serve=contacts[server?(sign<0?1:5):(sign>0?0:2)];
    // The opening ball goes down the middle while the receiver is still at centre.
    const wide=random()<.48&&at>0,fault=random()<(score.second?.13:.24);
    const bounce=new Vector3(sign*(wide?3.12:.32),ballRadius,serve.direction*(fault?7.23:5.86));
    const ace=!fault&&random()<(score.second?.044:.18);
    const hits:Hit[]=[];
    let stroke=serve,t=at;
    // Extend the service line through the bounce. Wide balls carry
    // the receiver outside the singles line instead of bending back in.
    const receive=after(serve).impact;
    const returnX=bounce.x+(bounce.x-serve.impact.x)*(receive.z-bounce.z)/(bounce.z-serve.impact.z);

    const unreturned=ace||Math.abs(returnX-receive.x)>3.1;
    const count=fault||unreturned?1:Math.min(2+Math.floor(random()*6),Math.floor((limit-1.8-at)/1.34));
    if(count<1||count===1&&!fault&&!unreturned)break;
    for(let i=0;i<count;i++){
      const power=i===0?!score.second:random()<.38;
      const duration=i===0?(power?.868:.954):stroke.inAir*(power?.88:1);
      const impact=stroke.impact.clone();
      if(i===1)impact.x=returnX;
      const landing=i?stroke.bounce.clone():bounce;
      if(i===1)landing.x+=(returnX-stroke.impact.x)*.15;
      hits.push({at:t,stroke,impact,bounce:landing,duration,power,
        label:i?(power?"重击":stroke.hand<0?"反手":"正手"):(score.second?"二发":"一发")+(wide?"外角":"内角")});
      t+=duration+(i?stroke.outAir:.345);
      stroke=after(stroke);
    }
    const last=hits[hits.length-1];
    const out=!serviceIn(score,bounce);
    const end=out?at+hits[0].duration:t+.21;
    if(end>limit-1.4)break;
    for(const h of hits)move(h.at,h.stroke,false,h.impact.x-h.stroke.impact.x);
    // Reach the missed ball late, without a ghost return or a frozen
    // strike while the next point is being prepared.
    const miss=after(last.stroke);
    move(t,miss,true,miss.hand*miss.direction*.57);
    score=award(score,out?"fault":last.stroke.player);
    attempts.push({start:at,end,hits,before,score,finish:t,
      result:out?(before.second?"双误":"一发出界"):unreturned?"ACE · "+hits[0].label:"接球失误"});
    at=end+(score.winner!==undefined?5.5:before.games!==score.games?3.6:2.32);
  }
  // A changeover starts and ends with Mei feeding the basket.
  if(Math.abs(limit/span-Math.round(limit/span))>.001){
    move(limit,contacts[0]);
    move(limit,waiting,true);
  }
  length=limit;
}

export function matchFrame(time:number){
  const t=Math.max(0,time);
  while(length<=t+span)block();
  let lo=0,hi=attempts.length;
  while(lo+1<hi){
    const mid=(lo+hi)>>1;
    if(attempts[mid].start<=t)lo=mid;else hi=mid;
  }
  const a=attempts[lo],next=attempts[lo+1];
  let i=0;
  while(i+1<a.hits.length&&a.hits[i+1].at<=t)i++;
  const hit=a.hits[i],elapsed=t-hit.at;
  const s=hit.stroke;
  const u=elapsed<hit.duration?elapsed*s.inAir/hit.duration:
    s.inAir+(elapsed-hit.duration)*s.outAir/(i?s.outAir:.345);
  const done=t>=a.end,last=i===a.hits.length-1;
  const pending=done&&next&&next.start-t<1.18;
  const current=pending?next.before:done?a.score:a.before;
  const label=current.winner!==undefined?"全场结束":pending?next.hits[0].label:done?a.result:hit.label;
  return {t,a,hit,elapsed,u,last,done,next,score:current,label,stroke:s.time+Math.min(u,s.inAir+s.outAir)};
}
export type MatchFrame=ReturnType<typeof matchFrame>;

export function matchPlayer(id:Player,f:MatchFrame){
  const track=moves[id],t=f.t;
  let lo=0,hi=track.length;
  while(lo+1<hi){
    const mid=(lo+hi)>>1;
    if(track[mid].at<=t)lo=mid;else hi=mid;
  }
  const a=track[lo],b=track[lo+1];
  const p=playerStride(a.stroke,b.stroke,t-a.at,b.at-t);
  // Wind back only for a real contact. Even at the short opening
  // return, let the incoming stroke reach its own ready key smoothly.
  if(a.ready){
    p.swing=b.stroke;
    p.phase=b.ready?-1.2:-p.until;
  }else if(b.ready){
    p.swing=a.stroke;
    p.phase=p.since;
  }
  return {p,x:p.x,z:p.z};
}

export function matchBall(out:Vector3,f:MatchFrame){
  const {a,hit,elapsed,u,t,next}=f;
  const s=hit.stroke;
  const sinceBreak=t%span-2*rallyDuration;
  if(t>rallyDuration&&Math.abs(sinceBreak)<.000001)return out.copy(contacts[0].impact);
  if(sinceBreak>0&&sinceBreak<.68)return tennisBall(out,contacts[0],sinceBreak);
  if(t>a.end+.18){
    if(next&&next.start-t<.66){
      const dt=next.start-t;
      out.copy(next.hits[0].stroke.impact);
      out.y+=4.905*dt*(.66-dt);
      out.z-=dt*.28*next.hits[0].stroke.direction;
      return out;
    }
    return;
  }
  const target=after(s).impact;
  const endX=a.hits.length>1?target.x:hit.bounce.x+(hit.bounce.x-s.impact.x)*
    (target.z-hit.bounce.z)/(hit.bounce.z-s.impact.z);
  if(t>a.finish){
    const dt=t-a.finish;
    out.copy(target);
    out.x=endX+(endX-hit.bounce.x)*dt/.345;
    out.z+=s.direction*dt*12;
    out.y=Math.max(ballRadius,out.y+dt*(1.2-4.905*dt));
    return out;
  }
  if(hit!==a.hits[0]){
    tennisBall(out,s,u);
    const offset=hit.impact.x-s.impact.x;
    if(offset)out.x+=offset*(u<=s.inAir?1-.85*u/s.inAir:.15*(1-(u-s.inAir)/s.outAir));
    return out;
  }
  const b=elapsed-hit.duration;
  if(b<=0){
    out.lerpVectors(s.impact,hit.bounce,elapsed/hit.duration);
    out.y+=4.905*elapsed*(-b);
  }else{
    out.lerpVectors(hit.bounce,target,b/.345);
    out.x=MathUtils.lerp(hit.bounce.x,a.hits[1]?.impact.x??endX,b/.345);
    out.y+=4.905*b*(.345-b);
  }
  return out;
}
