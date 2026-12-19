import {describe,it,expect} from "vitest";
import {Euler,Vector3} from "three";
import {flyGull,flockMember,land,mooring,newGull,period,swellBeacon,takeoff} from "../src/scene/gullMotion";
import {gullBatch} from "../src/scene/gullMaterial";
import {constrainGull,gullCamera} from "../src/scene/gullCamera";
import {hull,sailingTimes,trawlerPosition} from "../src/scene/seamanship";
import {getOceanWaveHeight} from "../src/scene/worldPhysics";

describe("gulls over the fishing lanes",()=>{
  it("carries both feet on the actual heaving, rolling and pitching rail, including at night",()=>{
    const g=newGull(),boat=hull(-30,57);
    const angle=new Euler(),toe=new Vector3(),contact=new Vector3();
    let error=0;
    for(const [weather,night] of [["clear",false],["clear",true],["typhoon",false]]){
      for(let i=0;i<60*period;i++){
        const t=i/60;
        if(!night&&weather==="clear"&&t>takeoff&&t<land)continue;
        const p=swellBeacon(t,weather);
        angle.set(p.pitch,p.yaw,p.roll,"YXZ");
        flyGull(g,t,weather,boat,night);
        for(const side of [-1,1]){
          toe.set(.034*side,-mooring.feet,.033).applyQuaternion(g.rotation).add(g.position);
          contact.set(.033,mooring.rail,-.034*side).applyEuler(angle);
          error=Math.max(error,contact.add(new Vector3(p.x,p.y,p.z)).distanceTo(toe),g.legs);
        }
        if(night||weather==="typhoon")error=Math.max(error,g.span);
      }
    }
    expect(error).toBeLessThan(1e-6);
  });

  it("clears the mast at different departure times and returns continuously across two circuits",()=>{
    const hz=30,g=newGull(),prev=newGull(),boat=hull(0,0);
    let closest=Infinity,water=Infinity,speed=0,angular=0,fullSpan=0;
    for(let j=0;j<8;j++){
      for(let i=0;i<hz*sailingTimes.cycle;i++){
        const t=i/hz;
        trawlerPosition(boat,(t+j*period/8)%sailingTimes.cycle,t,"clear");
        flyGull(g,t,"clear",boat);
        const {x,y,z}=g.position;
        closest=Math.min(closest,Math.hypot(x-boat.x-1.313*Math.sin(boat.yaw),
          z-boat.z-1.313*Math.cos(boat.yaw),Math.max(0,y-boat.y-5.82)));
        water=Math.min(water,y+.7-getOceanWaveHeight(x,z,t,"clear"));
        if(i){
          speed=Math.max(speed,prev.position.distanceTo(g.position)*hz);
          angular=Math.max(angular,prev.rotation.angleTo(g.rotation)*hz);
        }
        prev.position.copy(g.position);prev.rotation.copy(g.rotation);
        if(g.span===1&&g.legs===1)fullSpan++;
      }
    }
    expect(closest).toBeGreaterThan(1.19);
    expect(water).toBeGreaterThan(.78);
    expect(speed).toBeLessThan(10);
    expect(angular).toBeLessThan(2.22);
    expect(fullSpan).toBeGreaterThan(8*4*20*hz);
  });

  it("keeps camera motion continuous between cuts and clear of the water",()=>{
    for(const aspect of [16/9,390/852]){
      const p=new Vector3(),aim=new Vector3(),prev=new Vector3();
      const lens={arc:0,tilt:0,zoom:1},cuts=new Set();
      let shot,rate=0,clearance=Infinity,focus=Infinity;
      for(let i=0;i<60*period;i++){
        gullCamera(i/60,"clear",false,aspect<1,aspect,p,aim,lens);
        constrainGull(p);
        if(shot===lens.shot)rate=Math.max(rate,60*prev.distanceTo(p));
        shot=lens.shot;cuts.add(shot);
        clearance=Math.min(clearance,p.y);
        focus=Math.min(focus,p.distanceTo(aim));
        prev.copy(p);
      }
      expect(rate).toBeLessThan(10);
      expect(clearance).toBeGreaterThan(.38);
      expect(focus).toBeGreaterThan(.83);
      expect(cuts.size).toBe(8);
    }
  });

  it("packs independent, finite joint poses into one instanced draw per distance class",()=>{
    const g=newGull(),boat=hull(-32,56);
    for(const detailed of [true,false]){
      const count=detailed?1:14;
      const batch=gullBatch(detailed,count);
      try{
        if(detailed)batch.pose(0,flyGull(g,6,"clear",boat));
        else for(let i=0;i<count;i++)batch.pose(i,flockMember(g,i,13,boat));
        batch.submit(count);
        const {mesh}=batch,attr=mesh.geometry.attributes;
        expect(mesh.count).toBe(count);
        expect(attr.tucked.count).toBe(attr.position.count);
        expect(mesh.instanceMatrix.array.every(Number.isFinite)).toBe(true);
        for(const a of Object.values(attr))expect(a.array.every(Number.isFinite)).toBe(true);
        if(!detailed)expect(attr.stroke.getY(3)).not.toBe(attr.stroke.getY(6));
        batch.submit(0);
        expect(mesh.visible).toBe(false);
      }finally{batch.dispose()}
    }
  });
});
