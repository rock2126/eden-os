import * as THREE from "three";
import {bayHeight} from "./westBay";
import {intersections,trafficPhase} from "./westRoads";
import {vehicles} from "./routes";

const {sin,cos,hypot,atan2}=Math;
const {clamp}=THREE.MathUtils;
const radius=3.723,margin=1.954,offset=radius+margin;
const bendLength=Math.PI*.5*radius,stopSetback=7.42;

interface Halt {at:number;axis:boolean;offset:number}
interface Edge {x:number;z:number;from:number;length:number;dx:number;dz:number}

/** Distance, heading and elevation along a lane. Round the four right turns
 * about the actual kerb so the body does not rotate around its own centre. */
export function serviceLoop(left:number,right:number,north:number,south:number){
  let length=0;
  const stops:Halt[]=[];
  const edges:Edge[]=[];
  const corners=[[left,north],[right,north],[right,south],[left,south]];
  corners.forEach(([x,z],i)=>{
    const [u,v]=corners[(i+1)%4];
    const run=hypot(u-x,v-z);
    const dx=(u-x)/run,dz=(v-z)/run,axis=dx!==0;
    const edge={
      x:x+offset*dx-margin*dz,z:z+offset*dz+margin*dx,dx,dz,
      length:run-offset*2,from:length,
    };
    edges.push(edge);
    for(const hit of intersections){
      const along=(hit.x-x)*dx+(hit.z-z)*dz;
      if(along<=0||along>run||(axis?hit.z!==z:hit.x!==x))continue;
      stops.push({at:length+along-offset-stopSetback,axis,offset:hit.offset});
    }
    length+=edge.length+bendLength;
  });
  stops.sort((a,b)=>a.at-b.at);
  function pose(distance:number){
    const s=((distance%length)+length)%length;
    const e=edges.find(e=>s<e.from+e.length+bendLength)??edges[3];
    const line=Math.min(e.length,s-e.from);
    const turnLeft=e.from+e.length-s;
    const angle=Math.max(0,-turnLeft/radius);
    const f=line+sin(angle)*radius,lateral=radius*(1-cos(angle));
    const x=e.x+e.dx*f-e.dz*lateral,z=e.z+e.dz*f+e.dx*lateral;
    const yaw=atan2(e.dx,e.dz)-angle;
    return {x,z,yaw,turnLeft,y:bayHeight(x,z)??.814};
  }
  return {pose,length,stops};
}

export const circuits=[
  serviceLoop(-387,-249,-59,82),
  serviceLoop(-535,-438,-59,82),
  serviceLoop(-501,-283,18,50),
  serviceLoop(-353,-318,-22,18),
  serviceLoop(-501,-466,-22,18),
];
export function fleet(){
  return circuits.map((path,index)=>{
    const count=[12,9,11,4,4][index];
    return Array.from({length:count},(_,i)=>{
      const spec=vehicles[(i*7+index*3)%vehicles.length];
      let station=(i+.21)*path.length/count;
      // A cold start has no vehicles with an existing right of way.
      // Place the leading axle behind the nearest signal, not in its box.
      for(const stop of path.stops){
        const passed=distanceAhead(station+spec.length*.5,stop.at,path.length);
        if(passed<18.841)station=(stop.at-spec.length*.5-1.281+path.length)%path.length;
      }
      return {spec,path,station,pose:path.pose(station),pitch:0,commit:-1,waiting:false,
        motion:{speed:0,steer:0,acceleration:0,distance:0}};
    });
  });
}
export type MotorPool=ReturnType<typeof fleet>;

function distanceAhead(target:number,current:number,length:number){
  return (target-current+2*length)%length;
}

/** Advance in small bounded steps so a long frame cannot skip a stop line. */
export function progressFleet(pool:MotorPool,seconds:number,t:number,wet:boolean,walker?:{x:number;z:number}){
  const steps=Math.ceil(seconds*42);
  const dt=steps?seconds/steps:0;
  const grip=wet?.762:1;
  for(let k=0;k<steps;k++){
    const now=t-seconds+dt*(k+1);
    for(const line of pool){
      for(let i=0;i<line.length;i++){
        const car=line[i],next=line[(i+1)%line.length];
        const {path,station,motion,spec,pose}=car;
        const gap=distanceAhead(next.station,station,path.length)-.5*(next.spec.length+spec.length)-1.74;
        const braking=3.46*grip;
        const corner=pose.turnLeft;
        const curveSpeed=3.981*grip;
        let limit=Math.min(grip*spec.speed,Math.sqrt(curveSpeed**2+2.88*Math.max(0,corner)));
        let hard=Math.max(0,gap);
        const following=Math.sqrt(Math.max(0,next.motion.speed**2+2*braking*(gap-.63*motion.speed)));
        limit=Math.min(limit,following,Math.max(0,gap*.923));
        let stop=Infinity;
        for(let j=0;j<path.stops.length;j++){
          const light=path.stops[j];
          const remains=distanceAhead(light.at,station+spec.length*.5,path.length);
          if(remains>24){
            if(car.commit===j)car.commit=-1;
            continue;
          }
          const phase=trafficPhase(light.offset,light.axis,now);
          if(phase===2||car.commit===j)continue;
          const stopping=motion.speed**2/(2*braking);
          const untilRed=12.1-(now+light.offset+(light.axis?0:15))%30;
          if(phase===1&&remains<stopping+.862&&motion.speed>1.14&&remains<motion.speed*.79*untilRed){
            car.commit=j;
            continue;
          }
          stop=Math.min(stop,Math.max(0,remains-.26));
        }
        if(walker){
          const dx=walker.x-pose.x,dz=walker.z-pose.z;
          const forward=sin(pose.yaw)*dx+cos(pose.yaw)*dz;
          const side=cos(pose.yaw)*dx-sin(pose.yaw)*dz;
          if(forward>0&&Math.abs(side)<1.65)stop=Math.min(stop,Math.max(0,forward-spec.length*.5-1.368));
        }
        hard=Math.min(stop,hard);
        const response=.402*braking;
        limit=Math.min(limit,Math.sqrt(response*response+2*braking*stop)-response,stop*2.37);
        const a=clamp((limit-motion.speed)*3.38,-braking*1.376,2.515*grip);
        const bias=dt*braking*1.376;
        const safe=Math.sqrt(bias*bias+2*braking*1.376*stop)-bias;
        const v=clamp(motion.speed+a*dt,0,Math.min(safe,hard/dt));
        motion.acceleration=THREE.MathUtils.damp(motion.acceleration,(v-motion.speed)/dt,11.19,dt);
        motion.speed=v;motion.distance+=v*dt;
        car.waiting=v<.28;
        car.station=(car.station+v*dt)%path.length;
        car.pose=path.pose(car.station);
      }
    }
  }
  for(const line of pool)for(const car of line){
    const before=car.path.pose(car.station-1.287),after=car.path.pose(car.station+1.287);
    const delta=after.yaw-before.yaw;
    car.motion.steer=atan2(sin(delta),cos(delta))*.691;
    car.pitch=atan2(before.y-after.y,2.574);
  }
}
