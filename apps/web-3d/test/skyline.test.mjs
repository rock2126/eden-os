import {describe,it,expect} from "vitest";
import {Vector3} from "three";
import {publicSeatHeight} from "@eden/shared";
import {roofGuest,roofDoor,roofPeriod,terrace,terraceY,cityCamera,constrainCity} from "../src/scene/terraceRoute";
import {SKYLINE_BUILDINGS} from "../src/scene/worldPhysics";
import {sunRoom} from "../src/scene/anime/architecture";
import {Forms} from "../src/scene/anime/forms";

describe("Tide Hotel rooftop",()=>{
  it("keeps both visitors clear of the sliding doors, table and one another throughout the round trip",()=>{
    const {tableZ,chair,shutterZ,doorX,doorWidth}=terrace;
    const hz=120;
    for(const right of [false,true]){
      let prev,passes=0,blocked=0,side=Infinity,space=Infinity,seat=Infinity,pair=Infinity;
      let speed=0,angular=0,mismatch=0,talking=0;
      for(let i=0;i<roofPeriod*hz;i++){
        const t=i/hz,g=roofGuest(t,right),other=roofGuest(t,!right);
        if(!g.visible){prev=undefined;continue}
        if(prev){
          const v=hz*Math.hypot(g.x-prev.x,g.z-prev.z);
          const yaw=g.yaw-prev.yaw;
          speed=Math.max(speed,v);
          angular=Math.max(angular,hz*Math.abs(Math.atan2(Math.sin(yaw),Math.cos(yaw))));
          if(g.sit===0&&g.speed>.015)mismatch=Math.max(mismatch,Math.abs(g.speed-v));
          if((g.z-shutterZ)*(prev.z-shutterZ)<0)passes++;
        }
        if(other.visible)pair=Math.min(pair,Math.hypot(g.x-other.x,g.z-other.z));
        if(Math.abs(g.z-shutterZ)<.261&&roofDoor(t)<.98)blocked++;
        if(Math.abs(g.z-shutterZ)<.344)side=Math.min(side,doorWidth/2-Math.abs(g.x-doorX));
        space=Math.min(space,Math.hypot(Math.max(0,Math.abs(g.x)-.521),Math.max(0,Math.abs(g.z-tableZ)-.365)));
        if(g.sit===0)seat=Math.min(seat,Math.hypot(Math.max(0,Math.abs(Math.abs(g.x)-chair)-.36),Math.max(0,Math.abs(g.z-tableZ)-.372)));
        if(g.speaking>.55&&other.speaking===0&&g.sit===1&&other.sit===1)talking++;
        prev=g;
      }
      expect(passes).toBe(2);
      expect(blocked).toBe(0);
      expect(side).toBeGreaterThan(.51);
      expect(space).toBeGreaterThan(.26);
      expect(seat).toBeGreaterThan(.032);
      expect(pair).toBeGreaterThan(1.65);
      expect(talking).toBeGreaterThan(6*hz);
      expect(speed).toBeLessThan(1.25);
      expect(angular).toBeLessThan(2.57);
      expect(mismatch).toBeLessThan(.023);
      const seated=roofGuest(26,right);
      expect(seated).toMatchObject({x:right?chair:-chair,sit:1,speed:0});
      expect(seated.z).toBeCloseTo(tableZ,8);
      expect(seated.yaw).toBeCloseTo(right?-Math.PI/2:Math.PI/2,6);
      expect(roofGuest(26+roofPeriod,right).x).toBeCloseTo(seated.x,6);
    }
    expect(terrace.seat).toBe(publicSeatHeight);
  });
  it("places the camera outside solid towers and skips the closed terrace in storms",()=>{
    for(const aspect of [.383,16/9])for(const weather of ["clear","typhoon"]){
      const p=new Vector3(),aim=new Vector3(),previous=new Vector3(),direction=new Vector3();
      const shots=new Set(),lens={};
      let speed=0,rotation=0,near=Infinity,intersections=0;
      for(let f=0;f<roofPeriod*60;f++){
        const old=lens.shot;
        cityCamera(f/60,aspect<1,aspect,weather,p,aim,lens);
        constrainCity(p,lens);
        shots.add(lens.shot);
        aim.sub(p);
        near=Math.min(near,aim.length());
        if(old===lens.shot){
          speed=Math.max(speed,p.distanceTo(previous)*60);
          rotation=Math.max(rotation,aim.angleTo(direction)*60);
        }
        if(SKYLINE_BUILDINGS.some(b=>p.y<b.h+.1&&Math.abs(p.x-b.x)<b.w/2+.12&&Math.abs(p.z-b.z)<b.d/2+.12))intersections++;
        previous.copy(p);
        direction.copy(aim);
      }
      expect(intersections).toBe(0);
      expect(near).toBeGreaterThan(1);
      expect(speed).toBeLessThan(5);
      expect(rotation).toBeLessThan(.35);
      for(const id of ["arrival","terrace","east","west","view"])expect(shots.has(id)).toBe(weather==="clear");
      for(const id of ["coast","loggia","sail","spire","square","coastline"])expect(shots.has(id)).toBe(true);
    }
  });
  it("places balcony posts, cushions and a table under the real guest path",()=>{
    const floor=new Forms();
    sunRoom(floor,new Forms(),new Forms(),8,7);
    const geo=floor.geometry();
    const positions=geo.attributes.position;
    expect(positions.array.every(Number.isFinite)).toBe(true);
    const cushion=[false,false];
    for(let j=0;j<positions.count;j++){
      const a=positions.getX(j)-terrace.x;
      if(Math.abs(positions.getY(j)-terraceY-publicSeatHeight)>.0001)continue;
      if(Math.abs(Math.abs(a)-terrace.chair)<.33)cushion[Number(a>0)]=true;
    }
    expect(cushion).toEqual([true,true]);
    geo.dispose();
  });
});
