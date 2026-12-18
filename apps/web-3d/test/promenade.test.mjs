import {incidentAtFeet,readingLamps,streetProbe,streetBake} from "../src/scene/streetLight";
import {shoreWalk,walkLightPosts,walkSignal} from "../src/scene/westWalks";
import {beds,benches,bayHeight,westObstacles,isWestStreet} from "../src/scene/westBay";
import {fleet,progressFleet} from "../src/scene/westTraffic";
import {westCamera,canalCamera,constrainBay} from "../src/scene/bayCamera";
import {describe,it,expect} from "vitest";
import {Euler,Vector3} from "three";
import {WEST_BAY} from "@eden/shared";
import {makeLaunch,canalPeriod,canalPosition} from "../src/scene/canalRoute";
import {launchDimensions,launchSeats} from "../src/scene/waterTaxi";
import {wheel,boardingHeight,marinaGrade,walkTop} from "../src/scene/westBay";
import {suspension,wheelAngle} from "../src/scene/observationWheel";
import {seatPosition,driverSeat,motorHeight} from "../src/scene/driving";

describe("the waterfront",()=>{
  it("lights the walk and seating from their fixtures, fading before a lamp changes cells",()=>{
    const sample=incidentAtFeet();
    const bake=streetBake(),image=bake.uDistrict.value.image;
    const incident=(x,z)=>{
      const {minX,minZ,maxX,maxZ}=WEST_BAY;
      const u=Math.floor((x-minX)*image.width/(maxX-minX)),v=Math.floor((z-minZ)*image.height/(maxZ-minZ));
      const k=4*(image.width*v+u);
      return (image.data[k]+image.data[k+1])/88;
    };
    expect(readingLamps).toHaveLength(benches.length);
    for(const [i,lamp] of readingLamps.entries()){
      const {x,z,facing}=benches[i];
      expect(beds.some(b=>Math.abs(lamp.x-b.x)<b.w*.5&&Math.abs(lamp.foot-b.z)<b.d*.5)).toBe(true);
      expect((lamp.z-z)*facing).toBeGreaterThan(.9);
      expect(incident(x,z)).toBeGreaterThan(.4);
      streetProbe(sample,x,walkTop+1.14,z,1);
      expect(sample.sources[0].w).toBeGreaterThan(.31);
    }
    const before=new Vector3(),direction=new Vector3();
    for(let i=0;i<=720;i++){
      const {x,y,z}=shoreWalk("signal",31.6+i/120);
      streetProbe(sample,x,y+1.332,z,1);
      const {sources,main,side}=sample;
      direction.set(main.x+side.x,main.y+side.y,main.z+side.z);
      if(i)expect(direction.distanceTo(before)).toBeLessThan(.05);
      before.copy(direction);
      expect(sources[0].w).toBeGreaterThan(.24);
      expect(sources[0].w+sources[1].w).toBeLessThan(1);
      expect(incident(x,z)).toBeGreaterThan(.57);
    }
    streetProbe(sample,-460,2,82,1);
    const [a,b]=sample.sources;
    expect((a.z-82)*(b.z-82)).toBeLessThan(0);
    expect(Math.min(a.w,b.w)).toBeGreaterThan(.3);
    for(const [x,y,z,lights] of [[-460,2,82,.04],[-460,28,82,1],[-117,2,555,1]]){
      streetProbe(sample,x,y,z,lights);
      expect(sample.main.length()+sample.side.length()+a.w+b.w).toBe(0);
    }
    bake.uDistrict.value.dispose();
  });

  it("turns before the quay, clears both bridges at high water and never cuts across the other launch",()=>{
    const boats=[makeLaunch(),makeLaunch()];
    const prior=[];
    let headroom=Infinity,bank=Infinity,nearest=Infinity,brake=0,side=0,through=0;
    const {deck,seat,length,width}=launchDimensions;
    const load=[];
    for(const k of [-1,1])for(const z of [-1,1])load.push([k*width*.5,.88,z*length*.5]);
    // Enclose an extra-tall passenger with the fitted cap in every seat.
    for(const [x,z] of launchSeats)for(const a of [-1,1])for(const b of [-1,1]){
      load.push([x+a*.267,deck+seat+1.17,z+b*.23]);
    }
    const p=new Vector3(),rotation=new Euler();
    const {canalLeft,canalRight,maxZ,canalStart,bridges}=WEST_BAY;
    const hz=60;
    for(let f=0;f<=Math.ceil(canalPeriod*hz);f++){
      for(const [i,h] of boats.entries()){
        canalPosition(h,f/hz,"typhoon",i*canalPeriod/2);
        rotation.set(h.pitch,h.yaw,h.roll,"YXZ");
        const last=prior[i];
        if(last){
          const q=h.yaw-last.yaw;
          side=Math.max(side,Math.abs(Math.atan2(Math.sin(q),Math.cos(q))*hz)*h.speed);
          brake=Math.max(brake,Math.abs(h.speed-last.speed)*hz);
          for(const z of bridges)if((z-last.z)*(z-h.z)<0)through++;
        }
        prior[i]={...h};
        for(const pt of load){
          p.set(...pt).applyEuler(rotation).add(h);
          if(bridges.some(z=>Math.abs(p.z-z)<5.91)){
            headroom=Math.min(headroom,walkTop+marinaGrade(p.x)-.653-p.y);
          }
          bank=Math.min(bank,p.z-canalStart,Math.max(p.z-maxZ,Math.min(p.x-canalLeft,canalRight-p.x)));
        }
      }
      nearest=Math.min(nearest,Math.hypot(boats[0].x-boats[1].x,boats[0].z-boats[1].z));
    }
    expect(through).toBe(8);
    expect(nearest).toBeGreaterThan(length+1);
    expect(bank).toBeGreaterThan(4);
    expect(headroom).toBeGreaterThan(.612);
    expect(brake).toBeLessThan(.65);
    expect(side).toBeLessThan(1.62);
  });

  it("hangs every gondola from its own axle and clears the boarding platform even at full swing",()=>{
    const {count,r,period,y}=wheel;
    let landing=Infinity,gap=Infinity,distance=0,roll=0;
    for(let frame=0;frame<period*16;frame++){
      const t=frame/16;
      for(let i=0;i<count;i++){
        const c=suspension(t,i),a=wheelAngle(t)+i*2*Math.PI/count;
        const next=suspension(t,(i+1)%count);
        distance=Math.max(distance,Math.hypot(c.x-r*Math.cos(a),c.y-r*Math.sin(a)));
        roll=Math.max(roll,Math.abs(c.swing));
        landing=Math.min(landing,c.y+y-2.637-Math.abs(Math.sin(c.swing)));
        gap=Math.min(gap,Math.hypot(c.x-next.x,c.y-next.y));
      }
    }
    expect(distance).toBeLessThan(.0001);
    expect(roll).toBeLessThan(.013);
    expect(landing-boardingHeight).toBeGreaterThan(.037);
    expect(landing-boardingHeight).toBeLessThan(.052);
    expect(gap).toBeGreaterThan(Math.hypot(2.06,2.67));
  });

  it("rolls the driver with the bodywork over both road elevations",()=>{
    const {x,z}=driverSeat;
    for(const yaw of [-2.19,0,.62,2.93])for(const station of [4,29.2]){
      const car={x:1.245,z:station,yaw},attitude={pitch:-.017,roll:.064};
      const offset=new Vector3(x,0,z).applyEuler(new Euler(attitude.pitch,yaw,attitude.roll,"YXZ"));
      const p=seatPosition(car,attitude);
      expect(p.x).toBeCloseTo(car.x+offset.x,6);
      expect(p.z).toBeCloseTo(car.z+offset.z,6);
      expect(p.y).toBeCloseTo(motorHeight(car.x,car.z)+offset.y,6);
      expect(motorHeight(car.x,car.z)).toBe(station===4?.062:.043);
    }
  });

  it("uses the pedestrian signal and stays on dry pavement during repeated laps",()=>{
    const pool=fleet(),cars=pool.flat();
    const paths=["signal","bridges","quay","fountain","gardens","seafront"];
    const before={};
    let nearest=Infinity,clearance=Infinity,overshoot=0,step=0,red=0,rate=0,passes=0,enter=0;
    const dt=1/30;
    const bounds=westObstacles.concat(walkLightPosts.map(([x,z])=>({
      minX:x-.052,maxX:x+.052,minZ:z-.052,maxZ:z+.052,
    })));
    for(let f=0;f<180/dt;f++){
      const t=f*dt;
      progressFleet(pool,dt,t,t>90);
      for(const name of paths){
        const pose=shoreWalk(name,t),previous=before[name];
        const {x,y,z}=pose;
        if(bayHeight(x,z)==null)throw Error("Entered water at "+name+" / "+t);
        if(previous){
          const gap=Math.hypot(x-previous.x,z-previous.z);
          overshoot=Math.max(overshoot,Math.abs(gap/dt-pose.speed));
          const dy=pose.yaw-previous.yaw;
          rate=Math.max(rate,Math.abs(Math.atan2(Math.sin(dy),Math.cos(dy)))/dt);
          step=Math.max(step,Math.abs(y-previous.y));
          if(isWestStreet(x,z)){
            if(name!=="signal"||walkSignal(t)==="stop")red++;
            if(!isWestStreet(previous.x,previous.z))enter++;
            if((previous.z-82)*(z-82)<0)passes++;
          }
        }
        for(const b of bounds){
          if(x<b.minX-1||x>b.maxX+1||z<b.minZ-1||z>b.maxZ+1)continue;
          clearance=Math.min(clearance,Math.hypot(Math.max(0,x-b.maxX,b.minX-x),Math.max(0,z-b.maxZ,b.minZ-z)));
        }
        for(const {pose,spec} of cars){
          if(Math.abs(x-pose.x)>6||Math.abs(z-pose.z)>6)continue;
          const dx=x-pose.x,dz=z-pose.z,c=Math.cos(pose.yaw),s=Math.sin(pose.yaw);
          nearest=Math.min(nearest,Math.hypot(Math.max(0,Math.abs(dx*c-dz*s)-1.081),
            Math.max(0,Math.abs(dx*s+dz*c)-spec.length*.5)));
        }
        before[name]=pose;
      }
    }
    expect(passes).toBe(6);
    expect(enter).toBe(6);
    expect(red).toBe(0);
    expect(nearest).toBeGreaterThan(.596);
    expect(clearance).toBeGreaterThan(.392);
    expect(rate).toBeLessThan(3.246);
    expect(overshoot).toBeLessThan(.073);
    expect(step).toBeLessThan(.015);
  });

  it("keeps the lens above water and moving continuously between edits on wide and tall screens",()=>{
    const p=new Vector3(),a=new Vector3(),start=new Vector3(),target=new Vector3();
    for(const aspect of [.383,1.778]){
      for(const view of ["west","canal","follow","bow","stern"]){
        const auto=view==="west"||view==="canal";
        const lens=auto?{}:{riding:view};
        let fastest=0,rotation=0,nearest=Infinity,lowest=Infinity;
        const shots=new Set();
        for(let frame=0;frame<canalPeriod*30;frame++){
          const t=frame/30,prev=lens.shot;
          if(view==="west")westCamera(t,aspect<1,aspect,p,a,lens);
          else canalCamera(t,aspect<1,aspect,"typhoon",p,a,lens);
          constrainBay(p,a,lens,view==="west");
          shots.add(lens.shot);
          if(prev===lens.shot){
            fastest=Math.max(fastest,30*p.distanceTo(start));
            rotation=Math.max(rotation,30*start.sub(target).angleTo(target.copy(p).sub(a)));
          }
          nearest=Math.min(nearest,p.distanceTo(a));
          lowest=Math.min(lowest,p.y);
          start.copy(p);target.copy(a);
        }
        if(view==="west")expect([...shots]).toEqual(expect.arrayContaining(["friend","reply"]));
        if(auto)expect(shots.size).toBeGreaterThanOrEqual(8);
        else expect([...shots]).toEqual([view]);
        expect(fastest).toBeLessThan(9);
        expect(rotation).toBeLessThan(1.03);
        expect(nearest).toBeGreaterThan(1.01);
        expect(lowest).toBeGreaterThan(.311);
      }
    }
  });
});
