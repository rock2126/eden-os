import {describe,expect,it} from "vitest";
import {Vector3} from "three";
import {inRain,physicalLoad,skinResponse} from "../src/scene/skinResponse";
import {ENTERABLE_INTERIORS} from "../src/scene/worldPhysics";

describe("activity and exposure",()=>{
  it("flushes before perspiring and cools before the fabric dries, across frame rates",()=>{
    const runs=[24,60,120].map(hz=>{
      const {state,update}=skinResponse(25);
      for(let i=0;i<5*hz;i++)update(1/hz,.84,false);
      expect(state.x).toBeGreaterThan(state.y);
      for(let i=0;i<24*hz;i++)update(1/hz,.84,false);
      for(let i=0;i<14*hz;i++)update(1/hz,0,false);
      expect(state.y).toBeGreaterThan(2*state.x);
      expect(state.z).toBe(0);
      return state;
    });
    for(const q of runs.slice(1)){
      expect(q.x).toBeCloseTo(runs[0].x,5);
      expect(q.y).toBeCloseTo(runs[0].y,5);
      expect(q.w).toBeCloseTo(runs[0].w,2);
    }
  });
  it("shelters furnished rooms, cabins and passengers, then dries gradually",()=>{
    const p=new Vector3();
    for(const room of ENTERABLE_INTERIORS){
      p.set(room.cx,.12,room.cz);
      expect(inRain(true,p)).toBe(false);
      expect(inRain(true,p.setY(room.h+1))).toBe(true);
    }
    p.set(0,0,0);
    expect(inRain(false,p)).toBe(false);
    for(const state of [{indoors:true},{liftFloor:0},{inHall:true},{apartment:305}])
      expect(inRain(true,p,state)).toBe(false);
    expect(inRain(true,p,{vehicleId:"trawler"})).toBe(true);
    const {state,update}=skinResponse(802);
    update(.17,0,true);
    expect(state.z).toBe(1);
    update(.15,0,false);
    expect(state.z).toBeGreaterThan(.95);
    update(58,0,false);
    expect(state.z).toBeLessThan(.08);
  });
  it("separates vehicle speed from running and manual work",()=>{
    expect(physicalLoad("drive",7.1)).toBe(0);
    expect(physicalLoad("read",18,{sitting:1})).toBe(0);
    expect(physicalLoad("idle",3.8,{effort:1})).toBeGreaterThan(.9);
    expect(physicalLoad("haul",0,{vehicleId:"trawler"})).toBeGreaterThan(.64);
    expect(physicalLoad("crate",.72)).toBeGreaterThan(physicalLoad("carry",.72));
  });
});
