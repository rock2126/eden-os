import {MathUtils,Vector3} from "three";
import {WEST_BAY} from "@eden/shared";

// Local court space. +Z is the direction of the opening rally. The
// sidelines run east/west in the city. Distances are in metres.
export const court={
  x:-412.5,y:WEST_BAY.level+.049,z:-40.5,
  halfLength:11.885, singles:4.115,doubles:5.485,service:6.4,
  basketX:-8.039,basketZ:1.751,post:6.399,strap:.914,end:1.07,baseline:18.32,side:9.36,
} as const;
export const ballRadius=.0335;
export const netHeight=(x:number)=>court.strap+(court.end-court.strap)*(x/court.post)**2;
export function onCourt(x:number,z:number){
  return Math.abs(x-court.x)<=court.baseline&&Math.abs(z-court.z)<=court.side;
}
export function toCity(p:Vector3){
  return p.set(court.x+p.z,court.y+p.y,court.z-p.x);
}

const {lerp,euclideanModulo,clamp,smoothstep}=MathUtils;
const drag=.307, gravity=9.81;
const travel=(interval:number)=>-Math.expm1(-drag*interval)/drag;
const timeFor=(distance:number)=>-Math.log1p(-drag*distance)/drag;
const grip=.786;

// A coach's crosscourt / line-change drill. Specify an incoming depth,
// lateral footprint, stroke and topspin. Both the bounce and incoming
// strike height are solved below, including the transition back to #1.
const placements=[
  [-.94,11.91,1,1.034,.813,1.03],
  [1.314,12.48,1,.975,.822,.83],
  [1.47,12.27,-1,1.026,.805,.71],
  [.20,11.91,-1,1.062,.844,.89],
  [-1.772,12.12,1,1.015,.825,.95],
  [-1.341,11.70,-1,.952,.817,.65],
  [-.32,11.74,1,1.127,.852,1.12],
  [1.83,12.58,1,1.021,.831,1.05],
  [1.74,12.32,-1,1.067,.832,1.16],
  [1.003,12.10,1,1.03,.812,.856],
  [-.665,11.806,1,.991,.83,.986],
  [-1.777,12.294,-1,1.135,.843,1.02],
  [-2.32,12.54,1,1.052,.85,1.1],
  [1.477,12.38,1,1.09,.818,.91],
  [.992,12.61,-1,1.01,.818,.82],
  [-.018,11.791,1,.992,.847,.685],
  [1.964,11.54,-1,1.068,.816,.84],
  [-1.603,12.51,-1,1.11,.816,.68],
  [-.426,11.88,1,1.106,.835,1.03],
  [.31,11.817,1,.972,.844,.75],
] as const;

export type Player=0|1;
export type Stroke={
  i:number;player:Player;direction:number;hand:number;time:number;
  position:Vector3;impact:Vector3;bounce:Vector3;
  inAir:number;outAir:number;spin:number;outSpeed:number;
  vertical:number;drop:number;rebound:number;
};
function build(){
  const hits:Stroke[]=placements.map(([x,depth,hand,flight,fraction,spin],i)=>{
    const inAir=flight*.92;
    const direction=i%2?-1:1;
    const position=new Vector3(x,0,-direction*depth);
    const impact=new Vector3(x-direction*hand*(hand>0?(i%2?.893:.839):.556),.91,position.z+direction*(hand>0?.351:.314));
    const ratio=fraction+.028;
    const outAir=timeFor((1-ratio)/ratio*travel(inAir)*Math.exp(inAir*drag)/grip);
    return {i,player:i%2 as Player,direction,position,impact,bounce:new Vector3(),
      hand,inAir,outAir,time:0,vertical:0,drop:gravity+spin*1.883,rebound:0,spin,outSpeed:0};
  });
  for(let round=0;round<5;round++){
    let time=0;
    for(const s of hits){
      const next=hits[(s.i+1)%hits.length];
      s.time=time;
      s.bounce.lerpVectors(s.impact,next.impact,placements[s.i][4]+.028);
      s.bounce.y=ballRadius;
      s.vertical=(ballRadius-s.impact.y)/s.inAir+.5*s.drop*s.inAir;
      s.rebound=(s.drop*s.inAir-s.vertical)*.746;
      next.impact.y=ballRadius+s.outAir*(s.rebound-.5*(gravity+.482*s.spin)*s.outAir);
      s.outSpeed=Math.hypot(s.bounce.x-s.impact.x,s.bounce.z-s.impact.z)/travel(s.inAir);
      time+=s.inAir+s.outAir;
    }
  }
  return hits;
}
export const contacts=build();
const last=contacts[contacts.length-1];
export const rallyDuration=last.time+last.inAir+last.outAir;
export const after=(s:Stroke,n=1)=>contacts[euclideanModulo(s.i+n,contacts.length)];
export function activeStroke(time:number){
  const t=euclideanModulo(time,rallyDuration);
  for(let i=contacts.length-1;i>0;i--)if(t>=contacts[i].time)return contacts[i];
  return contacts[0];
}

export function tennisBall(out:Vector3,s:Stroke,elapsed:number){
  if(elapsed<=s.inAir){
    const t=clamp(elapsed,0,s.inAir);
    out.lerpVectors(s.impact,s.bounce,travel(t)/travel(s.inAir));
    out.y=s.impact.y+t*(s.vertical-.5*s.drop*t);
  }else{
    const t=clamp(elapsed-s.inAir,0,s.outAir);
    out.lerpVectors(s.bounce,after(s).impact,travel(t)/travel(s.outAir));
    out.y=ballRadius+t*(s.rebound-.5*(gravity+.482*s.spin)*t);
  }
  return out;
}

export function pointAt(out:Vector3,time:number){
  const stroke=activeStroke(time);
  return tennisBall(out,stroke,euclideanModulo(time,rallyDuration)-stroke.time);
}

export function playerFrame(id:Player,time:number){
  const current=activeStroke(time);
  const prior=current.player===id?current:after(current,-1);
  const next=after(prior,2);
  const since=euclideanModulo(time-prior.time,rallyDuration);
  const until=euclideanModulo(next.time-prior.time,rallyDuration)-since;
  return playerStride(prior,next,since,until);
}

// The named practice drill and an actual point share the same stance,
// but a match uses the positions and timestamps of its own contacts.
export function playerStride(prior:Stroke,next:Stroke,since:number,until:number){
  const id=prior.player;
  const swing=since<until?prior:next;
  const phase=since<until?since:-until;
  const direction=prior.direction;
  const cross=prior.position.distanceTo(next.position);
  const lateral=Math.abs(prior.position.x-next.position.x);
  const recovery=Math.abs(recoveryStep(prior,next));
  const steps=2*Math.max(2,Math.ceil((lateral+2*recovery+.26)/.91));
  // Long gaps are spent waiting with both feet down, never halfway
  // through a shuffle with a foot in the air for several seconds.
  const duration=Math.min(steps*.386,since+until-.393);
  const travel=clamp((since-.17)/duration,0,1);
  const weight=smoothstep(travel,0,1);
  const {x,z}=stridePath(prior,next,weight);
  return {id,x,z,swing,phase,direction,since,until,prior,next,weight,cross,duration,steps,travel};
}
export type PlayerFrame=ReturnType<typeof playerFrame>;

export function recoveryStep(prior:Stroke,next:Stroke){
  const lateral=Math.abs(next.position.x-prior.position.x);
  return .51*clamp((prior.position.x+next.position.x)*.5,-1.72,1.72)*(1-smoothstep(lateral,1.04,2.23));
}
export function stridePath(prior:Stroke,next:Stroke,weight:number){
  const free=Math.sin(Math.PI*weight);
  const x=lerp(prior.position.x,next.position.x,weight)-
    free*free*recoveryStep(prior,next);
  const z=lerp(prior.position.z,next.position.z,weight)+prior.direction*free*.146;
  return {x,z};
}
