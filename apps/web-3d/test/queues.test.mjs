import {afterEach,expect,it} from "vitest";
import {drive,motor} from "../src/scene/driving";
import {distance,livePedestrians,makePose,takeStep,Walkways} from "../src/scene/pedestrians";
import {crossings,safeToEnter,signalAt} from "../src/scene/trafficRules";
import {vehicles} from "../src/scene/routes";
import {LIVE_VEHICLES} from "../src/scene/worldPhysics";

afterEach(()=>{
  livePedestrians.clear();
  LIVE_VEHICLES.clear();
});

const point=([x,z,crossing])=>({x,z,crossing});
const layout=new Walkways();
function clearQueue(routes,dt){
  const walkers=routes.map(([start,...rest],i)=>{
    const path=rest.map(point),p=point(start);
    const b=makePose(p,Math.atan2(path[0].x-p.x,path[0].z-p.z));
    livePedestrians.set("walker-"+i,b);
    return {b,path,goal:path.at(-1)};
  });
  let closest=Infinity;
  for(let i=0;i<30/dt;i++){
    for(const {b,path} of walkers){
      const x=b.x,z=b.z;
      takeStep(b,path,1.337,dt,layout,i*dt);
      if(!layout.canStand(b)||Math.hypot(b.x-x,b.z-z)>1.34*dt)throw Error("invalid step");
    }
    for(let i=0;i<walkers.length;i++)for(let k=0;k<i;k++){
      closest=Math.min(closest,distance(walkers[i].b,walkers[k].b));
    }
  }
  expect(closest).toBeGreaterThan(.45);
  for(const {b,path,goal} of walkers){
    expect(path.length).toBe(0);
    expect(distance(b,goal)).toBeLessThan(.01);
  }
}

it.each([16,30,60])("passes opposite queues at the apartment entrance at %i Hz",hz=>{
  const turn=[-28.03,16.35],hall=[-28.03,15.21],rear=[-15.13,17.17];
  clearQueue([
    [[-25.94,16.28],turn,[-27.65,11.29]],
    [[-26.75,16.55],rear,[-11.87,17.17]],
    [[-25.93,16.87],turn,hall,[-27.65,12.10]],
    [[-26.44,17.19],rear,[-6.88,17.17]],
    [[-25.45,16.57],turn,hall,[-27.65,14.53]],
    [[-26.29,16.58],turn,[-29,10.94]],
  ],1/hz);
});

it("clears the kerb while another walker enters the marked crossing",()=>{
  const stripe=crossings.find(c=>c.id==="v0/16.09");
  clearQueue([
    [[3.789,15.828],[4.59,20.09]],
    [[4.004,16.238],[-4.294,15.688,stripe],[-6.875,17.17]],
  ],1/16);
});

it("keeps a usable pedestrian phase upstream of the waterfront merge",()=>{
  const cars=vehicles.map((v,i)=>motor("car-"+i,v));
  const initial=cars.map(c=>c.motion.distance);
  const crossing=crossings.find(c=>c.id==="h7.44/28");
  const dt=1/24;
  let last=0,maxWait=0;
  for(let k=0;k<240/dt;k++){
    const time=k*dt;
    for(const car of cars)drive(car,dt,time);
    if(signalAt(crossing,time).walk&&safeToEnter(crossing,LIVE_VEHICLES.values(),false))last=time;
    maxWait=Math.max(maxWait,time-last);
  }
  expect(maxWait).toBeLessThan(62);
  for(const [i,c] of cars.entries())expect(c.motion.distance-initial[i]).toBeGreaterThan(180);
});

it("finishes a turn from rest while passing a stationary neighbour in the lift lobby",()=>{
  const start={x:-28.232,z:14.911};
  const goal={x:-29,z:10.938};
  for(const hz of [18,24,30,60]){
    livePedestrians.clear();
    const b=makePose(start,-18.25);
    const neighbour=makePose({x:-27.65,z:14.53},3.4);
    livePedestrians.set("lift",b);
    livePedestrians.set("waiting",neighbour);
    const path=[goal];
    let closest=Infinity;
    for(let i=0;i<hz*9&&path.length;i++){
      takeStep(b,path,1.22,1/hz,layout,i/hz);
      closest=Math.min(closest,distance(neighbour,b));
    }
    expect(closest).toBeGreaterThan(.45);
    expect(distance(b,goal),hz+" Hz").toBeLessThan(.01);
  }
});
