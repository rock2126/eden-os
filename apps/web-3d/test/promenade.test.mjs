import {describe,it,expect} from "vitest";
import {Euler,Vector3} from "three";
import {WEST_BAY} from "@eden/shared";
import {makeLaunch,canalPeriod,canalPosition} from "../src/scene/canalRoute";
import {launchDimensions,launchSeats} from "../src/scene/waterTaxi";
import {wheel,boardingHeight,marinaGrade,walkTop} from "../src/scene/westBay";
import {suspension,wheelAngle} from "../src/scene/observationWheel";
import {seatPosition,driverSeat,motorHeight} from "../src/scene/driving";

describe("the waterfront",()=>{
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
});
