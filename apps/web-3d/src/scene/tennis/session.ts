import {matchFrame,matchPlayer,matchBall,waitingReceiver} from "./match";
import {CatmullRomCurve3,MathUtils,Vector3} from "three";
import {ballRadius,court,contacts,playerFrame,rallyDuration,type Player} from "./rally";

const {clamp,lerp,smoothstep,euclideanModulo}=MathUtils;
const {PI,sin,cos,atan2}=Math;
const v=(x:number,y:number,z:number)=>new Vector3(x,y,z);

export const interval=42;
export const pauseAt=2*rallyDuration;
export const sessionLength=3*rallyDuration+interval;
export const seatHeight=.494;
export const tableBall=v(-7.983,seatHeight+ballRadius,-3.654);
const meet=v(-7.792,.923,-3.557);
const seat=[-3.054,-4.14];
const entry=.742,leave=-1.018;
const launch=playerFrame(0,leave);
const toss=v(launch.x+.132,1.244,launch.z+.341);
const gravity=9.81,dropTime=.752;
const rise=.744*(.5*gravity*dropTime+(toss.y-ballRadius)/dropTime);
const upTime=(rise-Math.sqrt(rise**2-2*gravity*(contacts[0].impact.y-ballRadius)))/gravity;
export const release=interval-dropTime-upTime;
export const feedBounce=release+dropTime;
export const basketTime=1.795;

function trail(id:Player,phase:number){
  const p=id?waitingReceiver:playerFrame(id,phase);
  const line=[v(p.x,0,p.z)];
  if(id){
    // Pass between the outside of the west post and the equipment carts.
    line.push(v(-4.143,0,7.477),v(-6.658,0,3.243),v(-7.039,0,1.112),
      v(-7.072,0,-.291),v(-6.953,0,-2.648),v(-7.19,0,-3.599));
  }else{
    line.push(v(-4.237,0,-8.636),v(-6.61,0,-5.118),v(-7.223,0,-3.607));
  }
  line.push(v(-7.57,0,seat[id]));
  const curve=new CatmullRomCurve3(line);
  return {curve,length:curve.getLength(),x:p.x,z:p.z};
}
const trails=([0,1] as const).map(id=>[trail(id,entry),trail(id,leave)]);

function heading(a:number,b:number,w:number){
  return a+w*atan2(sin(b-a),cos(b-a));
}

// Trapezoidal speed with a curved entrance. Both feet pass through
// walking speed on approach, and the last half step backs onto the slats.
function traverse(t:number,total:number){
  const ramp=.673;
  const age=clamp(t,0,total);
  const dist=age<ramp?.5*age*age/ramp:
    age>total-ramp?total-ramp-.5*(total-age)**2/ramp:age-.5*ramp;
  return {u:dist/(total-ramp),rate:Math.min(ramp,age,total-age)/(ramp*(total-ramp))};
}

export function continuousPlay(time:number){
  const match=matchFrame(time);
  return {inBreak:false,rest:0,stroke:match.stroke,match};
}
export function practiceTime(time:number){
  const t=euclideanModulo(time,sessionLength);
  const rest=t-pauseAt;
  if(rest<0||rest>=interval)return continuousPlay(time-interval*(Math.floor(time/sessionLength)+(rest<0?0:1)));
  return {inBreak:true,match:undefined,rest,stroke:rest<interval*.5?rest:rest-interval};
}
export type Session=ReturnType<typeof practiceTime>;

// After the exchange Shawn looks up first. Mei responds a beat later.
export function returnSmile(id:Player,rest:number){
  const t=rest-(id?0:.886);
  const late=rest-(id?.547:0);
  return smoothstep(t,18.329,19.532)*(1-smoothstep(t,20.106,21.68))
    +.774*smoothstep(late,23.056,24.024)*(1-smoothstep(late,24.391,25.623));
}

export function practicePosition(id:Player,clock:Session){
  const {rest:t,stroke}=clock;
  const base=id?PI:0;
  const placed=clock.match?matchPlayer(id,clock.match):undefined;
  const p=placed?.p??(id?waitingReceiver:playerFrame(id,stroke));
  if(!clock.inBreak)return {p,x:placed?.x??p.x,z:placed?.z??p.z,yaw:base,sit:0,speed:0,blend:0,attention:0,voice:0};
  const back=t>interval*.5;
  const {curve,length}=trails[id][back?1:0];
  const toBench=id?12.86:9.049;
  const fromBench=id?28.522:32.846;
  const origin=back?interval+leave-.269:entry+.214;
  const duration=back?origin-fromBench:toBench-origin;
  const age=back?origin-t:t-origin;
  const {u,rate}=traverse(age,duration);
  const dir=curve.getTangentAt(u);
  const at=curve.getPointAt(u);
  const blend=smoothstep(t,.229,entry)*(1-smoothstep(t,interval+leave,interval-.55));
  const attention=smoothstep(t,toBench-.44,toBench+.631)*(1-smoothstep(t,fromBench-.848,fromBench+.321));
  const sit=smoothstep(t,toBench+.162,toBench+1.274)*(1-smoothstep(t,fromBench-1.259,fromBench-.132));
  const walking=atan2(dir.x,dir.z)+(back?PI:0);
  const yaw=heading(heading(base,walking,smoothstep(age,-.473,.424)),PI/2+(id?-.195:.214),
    smoothstep(age,duration-.685,duration+.321));
  const voice=attention*smoothstep((id?1:-1)*sin((t-11.73)*1.45+.31*sin(.89*t)),.11,.77);
  return {p,x:lerp(p.x,at.x,blend)-.508*sit,
    z:lerp(p.z,at.z,blend),yaw,sit,blend,speed:rate*length,attention,voice};
}
export type Position=ReturnType<typeof practicePosition>;

export function fromPlayer(out:Vector3,body:Position){
  const {yaw,x,z}=body,a=out.x,b=out.z;
  return out.set(x+a*cos(yaw)+b*sin(yaw),out.y,z+b*cos(yaw)-a*sin(yaw));
}
export function toPlayer(out:Vector3,body:Position){
  const a=out.x-body.x,b=out.z-body.z;
  return out.set(a*cos(body.yaw)-b*sin(body.yaw),out.y,b*cos(body.yaw)+a*sin(body.yaw));
}

export function carryBall(t:number,body:Position){
  const sit=body.sit;
  const q=v(.23+.022*sin(t*2.1),.972+.039*sin(t*4.208),.239+.03*sin(t*3.47));
  q.lerp(v(.201,.832,.344),sit);
  return fromPlayer(q,body).lerp(toss,smoothstep(t,interval+leave-.339,release));
}

// Two balls. Mei finishes a drill by feeding the spare basket. Shawn
// waits for her to settle, then offers the ball for the next exchange.
// The handoff and the first bounce occupy the same continuous coordinates
// whether a viewer is at the rail, in a close-up, or watching from above.
export function nextBall(out:Vector3,t:number,mei:Position){
  if(t<15.85)return out.copy(tableBall);
  if(t<17.51){
    const k=smoothstep(t,15.85,17.51);
    out.lerpVectors(tableBall,meet,k);
    out.x-=.062*sin(k*PI);
    out.y+=.138*sin(k*PI);
    return out;
  }
  if(t<release)return out.copy(meet).lerp(carryBall(t,mei),smoothstep(t,18.19,19.673));
  const age=t-release;
  const end=contacts[0].impact;
  const travel=age<dropTime?age:dropTime+.802*(age-dropTime);
  out.lerpVectors(toss,end,travel/(dropTime+.802*upTime));
  const b=age-dropTime;
  out.y=b<0?toss.y+age*((ballRadius-toss.y)/dropTime+.5*gravity*(dropTime-age)):
    ballRadius+b*(rise-.5*gravity*b);
  return out;
}

const basket=v(court.basketX,.965,court.basketZ);
export function drillBall(out:Vector3,t:Session){
  if(t.match)return matchBall(out,t.match)??out.set(0,-1,0);
  const duration=basketTime,dt=Math.min(t.rest,duration);
  out.lerpVectors(contacts[0].impact,basket,dt/duration);
  out.y+=.5*gravity*dt*(duration-dt);
  return out;
}
