import type { AgentProfile,BuiltStructureRecord,FarmPlotRecord } from "@eden/shared";
import { furnitureColliders,STATIC_COLLIDERS,type AabbCollider } from "./worldPhysics";
import { lamps,marketStalls,cityStands,planterRows,restPods,inStreet } from "./streetLayout";

export interface FootPoint {x:number;z:number}
export interface Destination extends FootPoint {yaw?:number}
export interface WalkerPose extends FootPoint {y:number;yaw:number;speed:number;headY?:number;eyeY?:number}

export const livePedestrians=new Map<string,WalkerPose>();
export const distance=(a:FootPoint,b:FootPoint)=>Math.hypot(a.x-b.x,a.z-b.z);
const box=(x:number,z:number,w:number,d:number):AabbCollider=>({minX:x-w/2,maxX:x+w/2,minZ:z-d/2,maxZ:z+d/2});
const stalls=[
  ...marketStalls.map(([x,z])=>box(x,z,2.8,1.8)),...cityStands.map(([x,z])=>box(x,z,2.64,1.5)),
  ...restPods.map(([x,z])=>box(x,z,1.92,1.94)),
  ...lamps.map(([x,z])=>box(x,z,.34,.34)),
];
const furniture=[
  ...furnitureColliders,
  ...stalls,
  ...planterRows.flatMap(z=>[-5.59,5.59].map(x=>box(x,z,1.37,2.7))),
  ...Array.from({length:10},(_,i)=>box(-32+i*8,33.3,3.6,1.2)),
  ...Array.from({length:10},(_,i)=>box(-30.5+i*8,35.2,2.3,.62)),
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

/** Visibility graph over expanded corners. Reused until a building changes. */
export class Walkways {
  readonly walls:AabbCollider[];
  readonly scenery:AabbCollider[];
  readonly solids:AabbCollider[];
  readonly corners:FootPoint[]=[];
  private edges=new Map<number,number[]>();

  constructor(buildings:BuiltStructureRecord[]=[],readonly beds:Pick<FarmPlotRecord,"posX"|"posZ">[]=[]){
    const boxes=[...STATIC_COLLIDERS,...buildings.map(b=>box(b.posX,b.posZ,5.3,4.7))];
    const crops=beds.map(b=>box(b.posX,b.posZ,3.14,3.14));
    this.walls=[...boxes,...stalls,box(0,0,2.4,2.4)].map(b=>expand(b,.14));
    this.scenery=[...furnitureColliders,...crops,...planterRows.flatMap(z=>[-5.59,5.59].map(x=>box(x,z,1.39,2.7)))]
      .map(b=>expand(b,.185));
    this.solids=[...boxes,...furniture,...crops].map(b=>expand(b,.34));
    for(const block of this.solids){
      const outer=expand(block,.085);
      for(const x of [outer.minX,outer.maxX])for(const z of [outer.minZ,outer.maxZ]){
        if(this.canStand({x,z}))this.corners.push({x,z});
      }
    }
  }

  canStand(p:FootPoint){return !this.solids.some(b=>inside(p,b));}
  clear(a:FootPoint,b:FootPoint){return unobstructed(a,b,this.solids);}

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
    for(let k=0;k<this.corners.length;k++)if(index!==k&&this.clear(start,this.corners[k]))links.push(k);
    this.edges.set(index,links);
    return links;
  }

  route(start:FootPoint,end:FootPoint):FootPoint[]{
    if(this.clear(start,end))return [end];
    const n=this.corners.length;
    const cost=new Float64Array(n).fill(Infinity),estimate=new Float64Array(n).fill(Infinity);
    const via=new Int32Array(n).fill(-1);
    const closed=new Uint8Array(n);
    for(let i=0;i<n;i++){
      const p=this.corners[i];
      if(this.clear(start,p)){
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
      if(this.clear(p,end)){
        const path=[end];
        for(let i=index;i>=0;i=via[i])path.unshift(this.corners[i]);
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
  const key=(agent:AgentProfile)=>agent.position.x.toFixed(1)+"/"+agent.position.z.toFixed(1);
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
      const bed=walkways.beds.find(({posX,posZ})=>
        Math.abs(agent.position.x-posX)<=1.58&&Math.abs(agent.position.z-posZ)<=1.58);
      // The server names a bed by its centre. Workers access the plants from
      // the aisle so their feet and clothes stay outside the raised crop rows.
      const onEdge=bed&&/种菜|播种|浇水|采摘|丰收|耕种|收获/.test(agent.currentAction??"");
      const goal=onEdge?{x:bed.posX+Math.sin(j*1.57)*1.98,z:bed.posZ+Math.cos(j*1.57)*1.98}:
        {x:agent.position.x+r*Math.cos(a),z:agent.position.z+r*Math.sin(a)};
      const spot=walkways.nearest(goal,!agent.traits.isHumanAvatar,occupied);
      occupied[group[j]]=onEdge?{...spot,yaw:Math.atan2(bed.posX-spot.x,bed.posZ-spot.z)}:{...spot};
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

export function makePose(start:FootPoint,yaw:number):WalkerPose{
  return {x:start.x,z:start.z,y:0,yaw,speed:0};
}

/** Use real distance, easing into a stop. No interpolation across walls, no
 * frame-rate-dependent teleport on a late world tick. */
export function takeStep(body:WalkerPose,path:FootPoint[],pace:number,dt:number,layout:Walkways){
  if(path.length===0){body.speed=0;return;}
  const goal=path[0];
  const d=distance(body,goal);
  const heading=Math.atan2(goal.x-body.x,goal.z-body.z);
  body.yaw=turn(body.yaw,heading,dt*9);
  const turnFactor=Math.max(.05,Math.cos(heading-body.yaw));
  let speed=Math.min(pace,body.speed+dt*3.4);
  if(path.length===1)speed=Math.min(speed,Math.sqrt(6*d));
  const step=Math.min(d,speed*turnFactor*dt);
  const f=step/Math.max(d,1e-7);
  const dest={x:body.x+(goal.x-body.x)*f,z:body.z+(goal.z-body.z)*f};
  // Slide past another walker on the right, without losing a corner of the route.
  if(d>.75&&step>0){
    for(const other of livePedestrians.values()){
      if(other===body)continue;
      const dx=other.x-body.x,dz=other.z-body.z;
      if(dx*dx+dz*dz>1.25)continue;
      const tx=(goal.x-body.x)/d,tz=(goal.z-body.z)/d;
      const ahead=tx*dx+tz*dz;
      const side=tz*dx-tx*dz;
      if(ahead<=0||Math.abs(side)>.52)continue;
      const offset=(side>.08?-1:1)*Math.min(.84,(.54-Math.abs(side))*1.95)*step;
      const avoid={x:dest.x+tz*offset,z:dest.z-tx*offset};
      if(layout.clear(body,avoid)&&layout.clear(avoid,goal)){
        dest.x=avoid.x;dest.z=avoid.z;
        body.yaw=turn(body.yaw,Math.atan2(dest.x-body.x,dest.z-body.z),dt*14);
      }
      break;
    }
  }
  body.speed=distance(dest,body)/Math.max(.001,dt);
  body.x=dest.x;body.z=dest.z;
  if(d-step<.001)path.shift();
}
