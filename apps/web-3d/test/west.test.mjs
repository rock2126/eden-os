import {describe,expect,it} from "vitest";
import {Vector3} from "three";
import {commuter,doorX,edge,lobbyDoors,metroPeriod,opening,platform,schedule,serviceAt} from "../src/scene/metro";
import {constrainMetro,metroCamera} from "../src/scene/metroCamera";
import {isWestStreet,liftZ,metroPiers,metroZ,railStations,westObstacles} from "../src/scene/westBay";
import {trafficPhase} from "../src/scene/westRoads";
import {fleet,progressFleet} from "../src/scene/westTraffic";

describe("West Bay transport",()=>{
  it("keeps the eight lift entrances clear of other ground-level obstacles",()=>{
    for(const x of railStations)for(const lane of [-1,1]){
      const z=metroZ+lane*liftZ;
      const nearby=westObstacles.filter(c=>x>c.minX-1.64&&x<c.maxX+1.64&&z>c.minZ-1.33&&z<c.maxZ+1.33);
      expect(nearby).toHaveLength(1);
    }
  });

  it.each([-1,1])("brakes smoothly and carries passengers through a full circuit on track %i",lane=>{
    let prior;
    const last=new Map(),boarding=new Set(),arriving=new Set(),lifts=new Set();
    const hz=60;
    let drift=0,speed=0,acceleration=0,gap=Infinity,clearance=Infinity,turn=0,walk=0;
    for(let frame=0;frame<=Math.ceil(metroPeriod*hz);frame++){
      const train=serviceAt(frame/hz,lane);
      if(prior){
        speed=Math.max(speed,Math.abs(prior.x-train.x)*hz);
        acceleration=Math.max(acceleration,Math.abs(prior.speed-train.speed)*hz);
      }
      prior=train;
      if(train.doors>0)drift=Math.max(drift,train.speed);
      const riders=schedule.map(({leg})=>commuter(train,leg));
      for(const [id,r] of riders.entries()){
        if(!r){last.delete(id);continue}
        const {x,z,yaw}=r,before=last.get(id);
        const out=Math.abs(z-metroZ);
        if(before){
          const dy=yaw-before.yaw;
          turn=Math.max(turn,Math.abs(Math.atan2(Math.sin(dy),Math.cos(dy)))*hz);
          walk=Math.max(walk,Math.hypot(x-before.x,z-before.z)*hz-train.speed);
        }
        last.set(id,r);
        for(let j=0;j<id;j++)if(riders[j]){
          gap=Math.min(gap,Math.hypot(x-riders[j].x,z-riders[j].z));
        }
        if(Math.abs(out-edge)<.374){
          (id===train.leg?boarding:arriving).add(id);
          const offset=Math.abs(Math.abs(x-train.x)-doorX);
          clearance=Math.min(clearance,train.doors*opening/2-offset);
          drift=Math.max(drift,train.speed);
        }
        if(Math.abs(out-(liftZ-.973))<.355){
          const i=railStations.findIndex(a=>Math.abs(x-a)<1);
          lifts.add(i);
          clearance=Math.min(clearance,lobbyDoors(train,i)*.8-Math.abs(x-railStations[i]));
        }
      }
    }
    expect(lifts.size).toBe(4);
    expect(boarding.size).toBe(schedule.length);
    expect(arriving.size).toBe(schedule.length);
    expect(drift).toBe(0);
    expect(speed).toBeLessThan(7.5);
    expect(acceleration).toBeLessThan(1.43);
    expect(gap).toBeGreaterThan(.82);
    expect(clearance).toBeGreaterThan(.56);
    expect(turn).toBeLessThan(4);
    expect(walk).toBeLessThan(1.64);
  });

  it("stays on the safe side of the window and above the tracks in either viewport",()=>{
    const p=new Vector3(),aim=new Vector3(),lens={arc:0,zoom:1,tilt:0};
    for(const portrait of [true,false]){
      let headroom=Infinity,minGap=Infinity;
      const seen=new Set();
      for(let i=0;i<metroPeriod*20;i++){
        metroCamera(i/20,portrait,p,aim,lens);
        constrainMetro(p,aim,lens);
        seen.add(lens.shot);
        headroom=Math.min(headroom,p.y-platform);
        minGap=Math.min(minGap,p.distanceTo(aim));
      }
      expect(headroom).toBeGreaterThan(1);
      expect(minGap).toBeGreaterThan(1);
      expect(seen.size).toBe(5);
    }
  });

  it("passes the viaduct piers, respects reds and clears turns with full-size cars in sun and rain",()=>{
    const pool=fleet(),cars=pool.flat(),dt=1/30;
    let red=0,hit=0,curb=0,pier=0,through=0,peakBrake=0;
    // Separating axes of both car bodies, not a circle about each centre.
    const overlap=(a,b)=>{
      const x=b.pose.x-a.pose.x,z=b.pose.z-a.pose.z;
      if(x*x+z*z>36)return false;
      const c=Math.abs(Math.cos(a.pose.yaw-b.pose.yaw)),s=Math.abs(Math.sin(a.pose.yaw-b.pose.yaw));
      for(const [v,w] of [[a,b],[b,a]]){
        const u=Math.sin(v.pose.yaw),t=Math.cos(v.pose.yaw);
        if(Math.abs(u*x+t*z)>.5*(v.spec.length+w.spec.length*c)+.975*s)return false;
        if(Math.abs(t*x-u*z)>.975*(1+c)+w.spec.length*.5*s)return false;
      }
      return true;
    };
    for(let step=1;step<=7200;step++){
      const before=cars.map(c=>c.station),time=step*dt;
      progressFleet(pool,dt,time,step>3600);
      for(let i=0;i<cars.length;i++){
        const a=cars[i];
        for(let j=0;j<i;j++)if(overlap(a,cars[j]))hit++;
        const {x,z,yaw}=a.pose,s=Math.sin(yaw),c=Math.cos(yaw);
        for(let k=0;k<4;k++){
          const side=k%2?.929:-.929,along=(k<=1?-.5:.5)*a.spec.length;
          if(!isWestStreet(x+side*c+along*s,z+along*c-side*s))curb++;
        }
        if(Math.abs(z-metroZ)<3.4)for(const u of metroPiers){
          const side=(u-x)*c-(metroZ-z)*s,along=(u-x)*s+(metroZ-z)*c;
          if(Math.abs(side)<1.4&&Math.abs(along)<a.spec.length*.5+.425)pier++;
        }
        for(const light of a.path.stops){
          const line=light.at-.5*a.spec.length;
          if(before[i]<line&&a.station>=line){
            through++;
            if(trafficPhase(light.offset,light.axis,time)===0)red++;
          }
        }
        peakBrake=Math.max(peakBrake,-a.motion.acceleration);
      }
    }
    expect(cars).toHaveLength(40);
    expect(through).toBeGreaterThan(720);
    expect(Math.min(...cars.map(c=>c.motion.distance))).toBeGreaterThan(350);
    expect(peakBrake).toBeLessThan(4.6);
    expect({red,hit,curb,pier}).toEqual({red:0,hit:0,curb:0,pier:0});
  });
});
