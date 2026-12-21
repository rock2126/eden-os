import {slideTrees} from "./treeCollision";
import {footTraffic} from "./anime/wildPlaces";
import {parcel} from "./parcels";
import type { AgentProfile,BuiltStructureRecord,FarmPlotRecord } from "@eden/shared";
import { LIVE_VEHICLES, furnitureColliders,STATIC_COLLIDERS,type AabbCollider } from "./worldPhysics";
import { lamps,marketStalls,cityStands,planterRows,restPods,inStreet,streets } from "./streetLayout";

import {BERTH,FISH_PIER,placeById,type ResidentVisit} from "@eden/shared";
import {crossings,curb,crossesOnRed,safeToEnter,signalAt,temperament,type Crossing,type Temperament} from "./trafficRules";
export interface FootPoint {x:number;z:number;crossing?:Crossing}
export interface Destination extends FootPoint {yaw?:number;visit?:ResidentVisit}
import type {Movement} from "./footPlant";
import type {Activity} from "./residentMotion";
export interface WalkerPose extends FootPoint,Movement {
  eyeFrame?:import("./eyeContact").EyeFrame;
  y:number;yaw:number;speed:number;headY?:number;eyeY?:number;
  habits:Temperament;
  clock:number;
  crossingCount:number;
  crossingChoice?:{id:string;risk:boolean;entered:boolean;violation:boolean};
  wait?:"signal"|"car"|"queue";
  yieldTime:number;
  sidestep:number;
  turnRate:number;
  cornerLook?:number;
  tennis?:{side:0|1;peer:string;ready:boolean;playing:boolean};
  vehicleId?:string;
  deck?:{pitch:number;yaw:number;roll:number};
  indoors?:boolean;
  dormant?:boolean;
  activityLabel?:string;
  seatId?:string;
  activity?:Activity;
  duty?:import("./duty").Duty;
  apartment?:number;
  partnerId?:string;
  liftFloor?:number;
  liftOpen?:number;
  liftQueue?:FootPoint;
  inHall?:boolean;
  detour?:FootPoint;
  interest?:number;
  effort?:number;
}

export const livePedestrians=new Map<string,WalkerPose>();
export const distance=(a:FootPoint,b:FootPoint)=>Math.hypot(a.x-b.x,a.z-b.z);
const box=(x:number,z:number,w:number,d:number):AabbCollider=>({minX:x-w/2,maxX:x+w/2,minZ:z-d/2,maxZ:z+d/2});
const stalls=[
  ...marketStalls.map(([x,z])=>box(x,z,2.8,1.8)),...cityStands.map(([x,z])=>box(x,z,2.64,1.5)),
  ...restPods.map(([x,z])=>box(x,z,1.92,1.94)),
  ...lamps.map(([x,z])=>box(x,z,.34,.34)),
];
const pierLeft=FISH_PIER.x-FISH_PIER.width/2,pierRight=pierLeft+FISH_PIER.width;
const furniture=[
  {minX:-63,maxX:pierLeft,minZ:40.973,maxZ:50},
  {minX:pierRight,maxX:-33.57,minZ:40.973,maxZ:50},
  {minX:pierLeft,maxX:pierRight,minZ:FISH_PIER.end,maxZ:50},
  ...furnitureColliders,
  ...stalls,
  ...planterRows.flatMap(z=>[-5.46,5.46].map(x=>box(x,z,.89,2.32))),
  ...Array.from({length:10},(_,i)=>box(-32+i*8,33.3,3.6,1.2)),
  box(BERTH.x,31.56,4.53,1.856),box(-20.86,34.55,.59,.59),
  box(0,0,2.7,2.7),
];

const expand=(box:AabbCollider,r:number)=>({minX:box.minX-r,maxX:box.maxX+r,minZ:box.minZ-r,maxZ:box.maxZ+r});
const inside=(p:FootPoint,b:AabbCollider)=>p.x>=b.minX&&p.x<=b.maxX&&p.z>=b.minZ&&p.z<=b.maxZ;

// Segment vs rectangle using the intersection interval along each axis.
// Parallel segments require a separate test to avoid 0 * Infinity at corners.
export function unobstructed(a:FootPoint,b:FootPoint,blocks:AabbCollider[]){
  const dx=b.x-a.x,dz=b.z-a.z;
  const ix=1/dx,iz=1/dz;
  for(const wall of blocks){
    if((a.x<wall.minX && b.x<wall.minX)||(a.x>wall.maxX&&b.x>wall.maxX)
      ||(a.z<wall.minZ&&b.z<wall.minZ)||(a.z>wall.maxZ&&b.z>wall.maxZ))continue;
    if(!dx||!dz)return false;
    const t0=(wall.minX-a.x)*ix,t1=(wall.maxX-a.x)*ix;
    const u0=(wall.minZ-a.z)*iz,u1=(wall.maxZ-a.z)*iz;
    if(Math.max(Math.min(t0,t1),Math.min(u0,u1))<=Math.min(Math.max(t0,t1),Math.max(u0,u1)))return false;
  }
  return true;
}

const roads=streets.map(([axis,c,w,from,to])=>
  axis==="x"?box((from+to)*.5,c,to-from,w+.16):box(c,(from+to)*.5,w+.16,to-from));
const onPlaza=(p:FootPoint)=>p.x*p.x+p.z*p.z<6.28**2;
// Treat the ring as one continuous kerb. Only explicit zebra links connect
// the island to the pavement, so a long diagonal cannot cut across traffic.
function sidewalk(a:FootPoint,b:FootPoint){
  if(onPlaza(a)||onPlaza(b))return onPlaza(a)&&onPlaza(b);
  const dx=b.x-a.x,dz=b.z-a.z;
  const t=Math.max(0,Math.min(1,-(a.x*dx+a.z*dz)/Math.max(dx*dx+dz*dz,1e-8)));
  if((a.x+dx*t)**2+(a.z+dz*t)**2<10.185**2)return false;
  return unobstructed(a,b,roads);
}

/** Visibility graph over expanded corners. Reused until a building changes. */
export class Walkways {
  readonly walls:AabbCollider[];
  readonly scenery:AabbCollider[];
  readonly solids:AabbCollider[];
  readonly corners:FootPoint[]=[];
  private edges=new Map<number,number[]>();
  private passages=new Map<FootPoint,{to:FootPoint;crossing:Crossing}>();

  constructor(buildings:BuiltStructureRecord[]=[],readonly beds:Pick<FarmPlotRecord,"posX"|"posZ">[]=[]){
    const boxes=[...STATIC_COLLIDERS,...buildings.map(b=>{
      const {x,z,width,depth}=parcel(b.posX,b.posZ);
      return box(x,z,width,depth);
    })];
    const crops=beds.map(b=>box(b.posX,b.posZ,3.14,3.14));
    this.walls=[...boxes,...stalls,box(0,0,2.4,2.4)].map(b=>expand(b,.14));
    this.scenery=[...furnitureColliders,...crops,...planterRows.flatMap(z=>[-5.46,5.46].map(x=>box(x,z,.89,2.32)))]
      .map(b=>expand(b,.185));
    this.solids=[...boxes,...furniture,...crops].map(b=>expand(b,.34));
    // Corners on the inside of a pavement, and points on both sides of
    // marked crossings, are the only legal connections between blocks.
    for(const q of crossings){
      const a=curb(q,-1),b=curb(q,1);
      if(!this.clear(a,b)||inStreet(a.x,a.z)||inStreet(b.x,b.z))continue;
      this.corners.push(a,b);
      this.passages.set(a,{to:b,crossing:q});
      this.passages.set(b,{to:a,crossing:q});
    }
    const corner=(p:FootPoint)=>{
      if(!inStreet(p.x,p.z,.105)&&this.canStand(p))this.corners.push(p);
    };
    for(let i=0;i<40;i++){
      const angle=i*Math.PI/20;
      corner({x:10.46*Math.sin(angle),z:10.46*Math.cos(angle)});
    }
    for(const road of roads){
      const r=expand(road,.27);
      for(const x of [r.minX,r.maxX])for(const z of [r.minZ,r.maxZ])corner({x,z});
    }
    for(const block of this.solids){
      const outer=expand(block,.085);
      for(const x of [outer.minX,outer.maxX])for(const z of [outer.minZ,outer.maxZ]){
        corner({x,z});
      }
    }
  }

  canStand(p:FootPoint){return !this.solids.some(b=>inside(p,b));}
  clear(a:FootPoint,b:FootPoint){return unobstructed(a,b,this.solids);}

  walkable(a:FootPoint,b:FootPoint){return sidewalk(a,b)&&this.clear(a,b);}

  nearest(p:FootPoint,stationary=true,others:FootPoint[]=[]):FootPoint {
    const valid=(q:FootPoint)=>(!stationary||!inStreet(q.x,q.z,.35))&&this.canStand(q)
      && !others.some(o=>(q.x-o.x)**2+(q.z-o.z)**2<.82**2);
    if(valid(p))return p;
    // The world stores district positions, including some inside solid towers.
    // Move the visual destination onto the closest available pavement.
    for(let i=1;i<=30;i++){
      const r=i*.4;
      const n=Math.ceil(8*r)+8;
      for(let j=0;j<n;j++){
        const t=j*2*Math.PI/n;
        const q={x:p.x+r*Math.sin(t),z:p.z+r*Math.cos(t)};
        if(valid(q))return q;
      }
    }
    return this.corners.reduce((best,q)=>distance(q,p)<distance(best,p)?q:best,this.corners[0]);
  }

  private neighbors(index:number){
    const known=this.edges.get(index);
    if(known)return known;
    const start=this.corners[index],links:number[]=[];
    for(let k=0;k<this.corners.length;k++)if(index!==k&&(this.passages.get(start)?.to===this.corners[k]||this.walkable(start,this.corners[k])))links.push(k);
    this.edges.set(index,links);
    return links;
  }

  route(start:FootPoint,end:FootPoint):FootPoint[]{
    if(this.walkable(start,end))return [end];
    if(inStreet(start.x,start.z)||inStreet(end.x,end.z)){
      // Finish a crossing already in progress before accepting a new goal.
      const a=inStreet(start.x,start.z)?this.nearest(start):start;
      const b=inStreet(end.x,end.z)?this.nearest(end):end;
      if(!this.clear(start,a)||!this.clear(b,end))return [];
      const middle=this.route(a,b);
      return middle.length?[...(a===start?[]:[a]),...middle,...(b===end?[]:[end])]:[];
    }
    const n=this.corners.length;
    const cost=new Float64Array(n).fill(Infinity),estimate=new Float64Array(n).fill(Infinity);
    const via=new Int32Array(n).fill(-1);
    const closed=new Uint8Array(n);
    for(let i=0;i<n;i++){
      const p=this.corners[i];
      if(this.walkable(start,p)){
        cost[i]=distance(start,p);
        estimate[i]=cost[i]+distance(p,end);
      }
    }
    for(let count=0;count<n;count++){
      let best=Infinity,index=-1;
      for(let i=0;i<n;i++)if(!closed[i]&&estimate[i]<best){index=i;best=estimate[i];}
      if(index<0)break;
      closed[index]=1;
      const p=this.corners[index];
      if(this.walkable(p,end)){
        const path=[end];
        for(let i=index;i>=0;i=via[i])path.unshift(this.corners[i]);
        // Each direction keeps right. Retain the centreline for an
        // obstructed verge instead of moving either end into a planter.
        for(let j=0;j<path.length-1;j++){
          const q=this.passages.get(path[j]);
          if(!q||q.to!==path[j+1])continue;
          const a=path[j],b=q.to;
          const len=distance(a,b);
          const offset=(p:FootPoint)=>({x:p.x-(b.z-a.z)*.402/len,z:p.z+(b.x-a.x)*.402/len});
          const first=offset(a),last=offset(b);
          // Keep the same lateral separation even when arriving at the
          // curb obliquely. Use the portal as an extra waypoint on the
          // pavement instead of sending one stream down the centre line.
          const approach=path[j-1]??start;
          const exit=path[j+2]??end;
          const valid=this.clear(first,last)&&this.walkable(a,first)&&this.walkable(b,last);
          const strip=valid?[first,{...last,crossing:q.crossing}]:[a,{...b,crossing:q.crossing}];
          if(valid&&!this.walkable(approach,first))strip.unshift(a);
          if(valid&&!this.walkable(last,exit))strip.push(b);
          path.splice(j,2,...strip);
          j+=strip.length-1;
        }
        return path;
      }
      for(const link of this.neighbors(index)){
        if(closed[link])continue;
        const target=this.corners[link];
        const d=cost[index]+distance(p,target);
        if(d<cost[link]){
          cost[link]=d;via[link]=index;
          estimate[link]=d+distance(target,end);
        }
      }
    }
    return [];
  }
}

export function residentDestinations(agents:AgentProfile[],walkways:Walkways){
  const occupied:Destination[]=[];
  const guests=new Map<string,number[]>();
  const key=(agent:AgentProfile)=>agent.visit?.stop??agent.position.x.toFixed(1)+"/"+agent.position.z.toFixed(1);
  agents.forEach((a,i)=>{
    const list=guests.get(key(a))??[];
    list.push(i);
    guests.set(key(a),list);
  });
  for(const group of guests.values()){
    const count=group.length;
    const r=count===1?0:Math.max(.66,.91/(2*Math.sin(Math.PI/count)));
    let cx=0,cz=0;
    for(let j=0;j<count;j++){
      const agent=agents[group[j]],a=j/count*Math.PI*2+.41;
      const visit=agent.visit;
      const exact=visit && placeById.get(visit.stop);
      if(visit&&visit.venue!=="farm"){
        const spot=walkways.nearest(visit,true,visit.venue==="home"?[]:occupied);
        occupied[group[j]]={x:spot.x,z:spot.z,yaw:exact?.yaw,visit};
        cx+=spot.x/count;cz+=spot.z/count;
        continue;
      }
      const bed=walkways.beds.find(({posX,posZ})=>
        Math.abs((visit??agent.position).x-posX)<=1.58&&Math.abs((visit??agent.position).z-posZ)<=1.58);
      // The server names a bed by its centre. Workers access the plants from
      // the aisle so their feet and clothes stay outside the raised crop rows.
      const onEdge=bed&&(visit?.kind==="tend"||/种菜|播种|浇水|采摘|丰收|耕种|收获/.test(agent.currentAction??""));
      const target=visit??(agent.status==="working"&&agent.targetPosition?agent.targetPosition:agent.position);
      const goal=onEdge?{x:bed.posX+Math.sin(j*1.57)*1.98,z:bed.posZ+Math.cos(j*1.57)*1.98}:
        {x:target.x+r*Math.cos(a),z:target.z+r*Math.sin(a)};
      const spot=walkways.nearest(goal,!agent.traits.isHumanAvatar,occupied);
      occupied[group[j]]=onEdge?{...spot,visit,yaw:Math.atan2(bed.posX-spot.x,bed.posZ-spot.z)}:{...spot,visit};
      cx+=spot.x/count;cz+=spot.z/count;
    }
    if(count>1)for(const i of group){
      const spot=occupied[i];
      spot.yaw??=Math.atan2(cx-spot.x,cz-spot.z);
    }
  }
  return occupied;
}

export function turn(current:number,target:number,t:number){
  const delta=target-current;
  return current+Math.atan2(Math.sin(delta),Math.cos(delta))*(1-Math.exp(-t));
}

export function makePose(start:FootPoint,yaw:number,habits=temperament("walker")):WalkerPose{
  return {x:start.x,z:start.z,y:0,yaw,speed:0,habits,clock:0,crossingCount:0,yieldTime:0,sidestep:0,turnRate:0};
}

function stopAtRoad(body:WalkerPose,q:Crossing,time:number){
  if(body.crossingChoice?.id!==q.id){
    body.crossingChoice={id:q.id,entered:false,violation:false,
      risk:crossesOnRed(body.habits,q,++body.crossingCount)};
  }
  const choice=body.crossingChoice;
  if(choice.entered)return false;
  const lamp=signalAt(q,time);
  if(!lamp.walk&&!choice.risk){body.wait="signal";return true;}
  if(!safeToEnter(q,LIVE_VEHICLES.values(),!lamp.walk)){body.wait="car";return true;}
  choice.entered=true;
  choice.violation=!lamp.walk;
  return false;
}

const clamp=(n:number,min:number,max:number)=>Math.max(min,Math.min(max,n));
const angleDiff=(n:number)=>Math.atan2(Math.sin(n),Math.cos(n));

function room(p:FootPoint,b:WalkerPose){
  let nearest=3;
  for(const other of livePedestrians.values()){
    if(other===b||other.vehicleId||Math.abs(b.y-other.y)>.7)continue;
    const x=p.x-other.x,z=p.z-other.z;
    nearest=Math.min(nearest,x*x+z*z);
  }
  return nearest;
}
function sidestep(b:WalkerPose,goal:FootPoint,tx:number,tz:number,layout:Walkways,dt:number){
  const r=room(b,b);
  if(r>.94)return;
  const stripe=goal.crossing;
  if(stripe){
    const sign=Math.sign(tx*stripe.nx+tz*stripe.nz);
    tx=stripe.nx*sign;tz=stripe.nz*sign;
  }
  let best=-Infinity,winner;
  for(const sign of [-1,1]){
    for(const step of [.58,.29,.117,.068,.031]){
      const p={x:b.x+tz*step*sign,z:b.z-tx*step*sign};
      if(stripe){
        // The crossing is 2.04 m wide. Slide along the stripe without
        // moving forwards, leaving shoulder clearance at the outer edge.
        if(Math.abs((p.x-stripe.x)*stripe.nz-(p.z-stripe.z)*stripe.nx)>.743||
          !layout.clear(b,p)||!layout.clear(p,goal))continue;
      }else if(!layout.walkable(b,p)||!layout.walkable(p,goal))continue;
      const clearance=room(p,b);
      const score=Math.min(.96,clearance)+step*.13-sign*.019;
      if(clearance<r+.004||score<=best)continue;
      const u=Math.min(.61*dt,step)*sign;
      const end={x:b.x+tz*u,z:b.z-tx*u};
      if(room(end,b)<Math.min(.211,r)-1e-5)continue;
      winner=end;best=score;
    }
  }
  return winner;
}

// A clear stretch beside a queue need not have a straight line of
// sight to the next turn. Keep the path to the kerb, but allow a short
// dogleg back into the aisle after passing the obstruction.
function stepAround(b:WalkerPose,path:FootPoint[],layout:Walkways){
  const goal=path[0],d=distance(b,goal);
  if(d<.4||goal.crossing)return false;
  const tx=(goal.x-b.x)/d,tz=(goal.z-b.z)/d;
  for(const advance of [.17,-.29])for(const side of [-.765,.765,-1.19,1.19]){
    const p={x:b.x+tz*side+tx*advance,z:b.z-tx*side+tz*advance};
    if(!layout.walkable(b,p)||room(p,b)<.32)continue;
    let safe=true;
    for(const other of livePedestrians.values()){
      if(other===b||other.vehicleId||Math.abs(b.y-other.y)>.7)continue;
      const s=clamp(((other.x-b.x)*(p.x-b.x)+(other.z-b.z)*(p.z-b.z))/(side*side+advance*advance),0,1);
      if((b.x+(p.x-b.x)*s-other.x)**2+(b.z+(p.z-b.z)*s-other.z)**2<.21){safe=false;break;}
    }
    if(!safe)continue;
    const reconnect=d<2.46?d:2.17;
    const join=reconnect===d?goal:{x:b.x+tx*reconnect,z:b.z+tz*reconnect};
    if(!layout.walkable(p,join)||!layout.walkable(join,goal))continue;
    if(join!==goal)path.unshift(join);
    path.unshift(p);
    b.detour=p;
    b.yieldTime=0;
    return true;
  }
  return false;
}

/** Steer into a corner before reaching the vertex, only on clear pavement.
 * At a crossing the curb itself must be reached before making a decision. */
export function takeStep(body:WalkerPose,path:FootPoint[],pace:number,dt:number,layout:Walkways,time?:number){
  body.clock=time??body.clock+dt;
  const queued=body.yieldTime;
  body.wait=undefined;
  body.cornerLook=0;
  if(dt<=0)return;
  if(path.length===0){body.speed=0;body.turnRate=0;body.crossingChoice=undefined;return;}
  let goal=path[0],next=path[1];
  let d=distance(body,goal);
  let crossing=goal.crossing;
  if(!crossing)body.crossingChoice=undefined;
  // A queue can share a painted marker without touching its exact centre.
  // Start only beside the actual curb and keep the signal test on the
  // next segment. On exit, clear the lane as soon as the path is safe.
  while(d<.003||d<.364&&next&&(
    (next.crossing&&Math.abs((body.x-goal.x)*next.crossing.nz-(body.z-goal.z)*next.crossing.nx)<.148&&
      layout.walkable(body,goal)&&layout.clear(body,next))||
    (crossing&&!next.crossing&&layout.walkable(body,next))
  )){
    path.shift();
    if(crossing)body.crossingChoice=undefined;
    if(!path.length){body.speed=body.turnRate=0;return;}
    goal=path[0];next=path[1];d=distance(body,goal);crossing=goal.crossing;
  }
  const endsHere=!next||Boolean(next.crossing);
  let desired=pace;
  let corner=0;
  if(next&&d<2.24&&!crossing){
    const turn=angleDiff(Math.atan2(next.x-goal.x,next.z-goal.z)-Math.atan2(goal.x-body.x,goal.z-body.z));
    // Look into the next clear stretch before shifting weight. Only the
    // head anticipates a crossing; the kerb still gates forward motion.
    body.cornerLook=clamp(turn*.31,-.493,.493)*clamp((2.24-d)/1.73,0,1);
  }
  if(next&&!crossing&&!next.crossing&&body.detour!==goal){
    const n=distance(next,goal);
    if(n>.01 && d<1.18){
      const alignment=((goal.x-body.x)*(next.x-goal.x)+(goal.z-body.z)*(next.z-goal.z))/(d*n);
      corner=(1-clamp(alignment,-1,1))*.5;
      const blend=Math.min(.57*n,.84)*Math.max(0,1-d/1.083);
      if(alignment>-.91&&blend>0){
        const point={x:goal.x+(next.x-goal.x)*blend/n,z:goal.z+(next.z-goal.z)*blend/n};
        if(layout.walkable(body,point)){
          // Steer and check any lateral step against the surviving
          // waypoint, so a late sidestep cannot cut back through a wall.
          if(d<.26&&layout.walkable(body,next)){
            path.shift();
            goal=next;
          }else goal=point;
          d=distance(body,goal);
        }
      }
    }
  }
  if(d<.0001)return;
  const tx=(goal.x-body.x)/d,tz=(goal.z-body.z)/d;
  const heading=Math.atan2(tx,tz);
  const stopped=crossing&&stopAtRoad(body,crossing,body.clock);
  const diff=angleDiff(heading-body.yaw);
  const rate=clamp(diff*8.8,-4.1,4.1);
  body.turnRate+=(rate-body.turnRate)*(1-Math.exp(-dt*16));
  body.yaw+=Math.sign(diff)*Math.min(Math.abs(diff),Math.abs(body.turnRate)*dt);
  if(stopped){
    body.yaw+=.003*Math.sin(body.clock*2.9);
    body.speed=0;
    body.yieldTime=0;
    return;
  }

  if(endsHere)desired=Math.min(desired,Math.sqrt(4.6*d));
  desired*=1-.63*corner*clamp(1-d,0,1);
  desired*=Math.max(0,Math.cos(angleDiff(heading-body.yaw)));
  let avoid=0,nearest=Infinity;
  // Predict the closest approach instead of changing side when the other
  // person is already overlapping. Keep a short queue in a narrow aisle.
  for(const other of livePedestrians.values()){
    if(other===body||other.vehicleId||Math.abs(body.y-other.y)>.7)continue;
    const dx=other.x-body.x,dz=other.z-body.z;
    if(dx*dx+dz*dz>7.3)continue;
    const ahead=tx*dx+tz*dz;
    if(ahead<.01||ahead>nearest)continue;
    const sign=tz*dx-tx*dz;
    const otherFwd=Math.cos(other.yaw-heading)*other.speed;
    const approach=clamp(ahead/Math.max(.15,desired-otherFwd),0,.84);
    const predicted=sign+Math.sin(other.yaw-heading)*other.speed*approach;
    if(Math.abs(sign)>.69&&Math.abs(predicted)>.59)continue;
    if(otherFwd>desired+.03&&ahead>.66)continue;
    if(d<.79&&!crossing&&ahead>d+.41)continue;
    if(crossing&&other.crossingChoice?.id!==crossing.id&&ahead<.28&&Math.abs(sign)>.39)continue;
    // Do not weave round a neighbour waiting at our own pedestrian light.
    // A new crossing decision still happens at the curb, in stopAtRoad.
    if(next?.crossing&&next.crossing.id===other.crossingChoice?.id&&
       (other.wait==="signal"||other.wait==="car")&&ahead<1.04&&Math.abs(sign)<.54){
      body.wait=other.wait;
      desired=0;
      avoid=0;
      break;
    }
    const queue=Math.cos(other.yaw-heading)>.7&&(otherFwd>.16||other.wait);
    nearest=ahead;
    if(!queue&&!crossing){
      const right=sign>-.17?-1:1;
      const amount=clamp((.77-Math.abs(sign))*.97,.08,.72);
      const side={x:body.x+tz*right*amount+tx*.49,z:body.z-tx*right*amount+tz*.49};
      if(layout.walkable(body,side)&&layout.walkable(side,goal))avoid=right*amount;
      else{
        const alternate={x:side.x-2*tz*right*amount,z:side.z+2*tx*right*amount};
        if(layout.walkable(body,alternate)&&layout.walkable(alternate,goal))avoid=-right*amount;
      }
    }
    // Ease from a comfortable gap towards shoulder clearance in a queue.
    const gap=queued>.38 ? .474 : .63;
    if(Math.abs(sign)<Math.min(crossing ? .472 : .498,gap)&&(!avoid||ahead<.78)){
      desired=Math.min(desired,Math.sqrt(6.1*Math.max(0,ahead-Math.sqrt(gap*gap-sign*sign))));
      if(desired<.04)body.wait="queue";
    }
  }
  // Pets have no social or queue identity. Predict their crossing a
  // little ahead of the planted foot, without blocking a human crosswalk.
  if(!crossing&&!body.wait)for(const pet of footTraffic){
    const dx=pet.x-body.x,dz=pet.z-body.z;
    if(dx*dx+dz*dz>3.41||Math.abs(pet.y-body.y)>.52)continue;
    const ahead=tx*dx+tz*dz;
    if(ahead<0||ahead>nearest||ahead>d+.32)continue;
    const t=clamp(ahead/Math.max(.38,desired),0,.457);
    const side=tz*dx-tx*dz+Math.sin(pet.yaw-heading)*pet.speed*t;
    if(Math.abs(side)>.59)continue;
    const shift=(side<0?1:-1)*(.665-Math.abs(side));
    const point={x:body.x+tx*.426+tz*shift,z:body.z+tz*.426-tx*shift};
    if(layout.walkable(body,point)&&layout.walkable(point,goal))avoid=shift;
    else if(ahead<1.12){
      desired=Math.min(desired,Math.max(0,ahead-.473)*1.68);
      if(desired<.04)body.wait="queue";
    }
    nearest=ahead;
  }
  body.yieldTime=body.wait==="queue"?body.yieldTime+dt:0;
  // A passing step may need to be much shorter than a metre beside
  // furniture. If the other walker is head-on, sidestep before advancing.
  if(body.yieldTime>.28){
    // If the bend has cleared, don't keep pushing sideways just to touch
    // the same virtual corner as an oncoming person. Never skip a kerb.
    const detouring=body.detour===path[0];
    const canSkip=detouring?body.yieldTime>1.08:d<1.26&&path[0]!==next;
    if(canSkip&&!crossing&&next&&!next.crossing&&layout.walkable(body,next)){
      path.shift();
      body.detour=undefined;
      body.yieldTime=0;
      return;
    }
    if(!crossing&&!detouring&&stepAround(body,path,layout))return;
    const side=sidestep(body,path[0],tx,tz,layout,dt);
    if(side){
      body.yieldTime=queued+dt;
      body.speed=distance(body,side)/dt;
      body.x=side.x;body.z=side.z;
      return;
    }
    if(!crossing&&!detouring&&body.yieldTime>1.48){
      for(const s of [-1,1]){
        const p={x:body.x+tz*s*.73-tx*.21,z:body.z-tx*s*.73-tz*.21};
        if(layout.walkable(body,p)&&layout.walkable(p,goal)&&room(p,body)>.286){
          body.detour=p;
          path.unshift(p);
          body.yieldTime=0;
          break;
        }
      }
    }
  }
  body.sidestep+=(avoid-body.sidestep)*(1-Math.exp(-dt*6.4));
  // Turn in place on a reversal when an assignment
  // changes, and never translate faster than the facing leg can plant.
  const forward=Math.cos(angleDiff(heading-body.yaw));
  const current=Math.min(clamp(desired,Math.max(0,body.speed-dt*4.7),body.speed+dt*2.23),
    pace*clamp((forward+.015)/.68,0,1));
  const step=Math.min(d,current*dt);
  let dx=tx*step,dz=tz*step;
  if(!crossing&&Math.abs(body.sidestep)<=.005&&step>0&&d>.32&&forward>.08&&forward<.994){
    // Round an unobstructed corner along the body's heading. If there
    // isn't room, shorten the stride and stay on the safe segment.
    const angle=heading+clamp(angleDiff(body.yaw-heading),-.482,.482);
    const x=step*Math.sin(angle),z=step*Math.cos(angle);
    const probe={x:body.x+x,z:body.z+z};
    if(layout.walkable(body,probe)&&layout.walkable(probe,goal)&&layout.walkable(probe,path[0])){
      dx=x;dz=z;
    }
  }
  // A stationary walker may still be turning to face the next aisle.
  // atan2 on signed zero returns a cardinal direction and can cancel
  // the entire turn on every frame while a neighbour is in the way.
  if(step>1e-7&&Math.abs(body.sidestep)>.005&&d>.38&&!crossing){
    const lateral=body.sidestep*step;
    const to={x:body.x+dx+tz*lateral,z:body.z+dz-tx*lateral};
    if(layout.walkable(body,to)&&layout.walkable(to,goal)){
      // A steering correction rotates the velocity. Adding it to the
      // existing velocity would compound the extra speed every frame.
      const inv=1/Math.hypot(1,body.sidestep);
      dx=(dx+tz*lateral)*inv;dz=(dz-tx*lateral)*inv;
      body.yaw=turn(body.yaw,Math.atan2(dx,dz),dt*6);
    }
  }
  // The forecast is a comfort distance. Also apply a hard shoulder
  // clearance at the actual position, independent of the rendering rate.
  const candidate=slideTrees(body,{x:body.x+dx,z:body.z+dz},.235,body.y,true);
  if(candidate.hit){
    if(!layout.walkable(body,candidate)){body.speed=0;return;}
    dx=candidate.x-body.x;dz=candidate.z-body.z;
    body.yaw=turn(body.yaw,Math.atan2(dx,dz),dt*6);
  }
  if(room(candidate,body)<.213&&room(candidate,body)<room(body,body)-1e-6){
    body.speed=0;
    body.wait="queue";
    body.yieldTime=queued+dt;
    return;
  }
  body.speed=Math.hypot(dx,dz)/dt;
  body.x+=dx;body.z+=dz;
  if(!candidate.hit&&d-step<.002&&path[0]===goal){
    path.shift();
    if(crossing)body.crossingChoice=undefined;
  }
}
