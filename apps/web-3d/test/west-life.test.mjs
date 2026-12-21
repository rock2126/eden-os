import {expect,it,describe} from "vitest";
import {WORLD_DAY_MS,WORLD_HOUR_MS} from "@eden/shared";
import {WestLife,westProgram} from "../src/scene/tennis/westLife";
import {chooseTogether,initialNeeds,personalGoals,westDay} from "../src/scene/tennis/intent";
import {clubFloor,light,trip,place} from "../src/scene/tennis/clubWalk";
import {sessionLength,practicePosition,practiceTime} from "../src/scene/tennis/session";
import {court,rallyDuration} from "../src/scene/tennis/rally";
import {makePose} from "../src/scene/pedestrians";
import {westNear} from "../src/scene/westBay";
import {Vector3} from "three";
const day=624250,epoch=day*WORLD_DAY_MS;
const at=hour=>epoch+hour*WORLD_HOUR_MS;
const firstMatch=westProgram(day,"clear").find(a=>a.people[0].goal==="tennis");

describe("Mei and Shawn away from the baseline",()=>{
  it("preserves a willing pair but gives each adult an independent choice",()=>{
    let days=0,declined=0;
    const starts=new Set(),seen=[new Set(),new Set()];
    for(let d=day;d<day+60;d++){
      const plan=westDay(d,"clear"),wet=westDay(d,"typhoon");
      expect(westDay(d,"clear")).toEqual(plan);
      expect(wet.some(w=>w.choices.some(x=>["tennis","walk","tea"].includes(x.goal)))).toBe(false);
      if(plan.some(w=>w.choices[0].goal==="tennis"))days++;
      for(const w of plan){
        const [a,b]=w.choices;
        expect(a.goal==="tennis").toBe(b.goal==="tennis");
        if(a.goal!==b.goal)declined++;
        if(a.goal==="tennis")starts.add(w.hour);
        seen[0].add(a.goal);seen[1].add(b.goal);
      }
    }
    for(const list of seen)expect(list).toEqual(new Set(personalGoals));
    expect(days).toBeGreaterThan(0);
    expect(starts.size).toBeGreaterThan(1);
    expect(declined).toBeGreaterThan(0);
    const tired={...initialNeeds(day,0),energy:.11,hunger:.167};
    const rested={...initialNeeds(day,1),energy:1,hunger:0,practice:1};
    expect(chooseTogether(day,12.23,"clear",[rested,tired]).some(x=>x.goal==="tennis")).toBe(false);
  });

  it("crosses at the right phase, clears walls, desks, posts and chairs, and reaches each stop",()=>{
    let least=Infinity,walks=0;
    const p=makePose({x:0,z:0},0);
    for(const id of [0,1])for(const from of personalGoals)for(const to of personalGoals){
      const path=trip(id,from,to,1230);
      if(path.hasCrossing){
        expect(light(path.release)).toBe("walk");
        walks++;
      }
      for(let j=0;j<path.duration*18;j++){
        path.sample(p,j/18);
        if(p.seatId)continue;
        const {x,z}=p;
        if(p.y!==clubFloor(x,z))throw Error("bad floor");
        for(const wall of westNear(x,z)){
          const gap=Math.hypot(Math.max(0,wall.minX-x,x-wall.maxX),Math.max(0,wall.minZ-z,z-wall.maxZ));
          least=Math.min(least,gap);
        }
      }
      path.sample(p,path.duration);
      expect(p.x).toBeCloseTo(place(id,to).x,5);
      expect(p.z).toBeCloseTo(place(id,to).z,5);
    }
    expect(least).toBeGreaterThan(.216);
    expect(walks).toBeGreaterThan(0);
  });

  it("reconstructs the same homes, held racket, sleeper, light and rallies from world time",()=>{
    const a=new WestLife(),b=new WestLife();
    a.seek(at(2.66));
    expect(a.players.every(p=>p.body.indoors&&p.body.lying===1&&!p.sport)).toBe(true);
    const atCourt=t=>epoch+1000*(firstMatch.play+t);
    a.seek(atCourt(-1.194));
    expect(a.handoff.inBreak).toBe(true);
    expect(a.playing).toBe(false);
    expect(a.players.every(p=>p.arrived&&p.sport)).toBe(true);
    for(const t of [.03,6.09,2*rallyDuration+19,sessionLength-.062]){
      a.seek(atCourt(t));
      b.seek(atCourt(t-.416));
      for(let j=0;j<13;j++)b.tick(atCourt(t-.416),.032,"clear");
      expect(a.playing&&b.playing).toBe(true);
      expect(b.time).toBeCloseTo(a.time,3);
      for(const i of [0,1]){
        const {x,z}=practicePosition(i,practiceTime(t));
        const p=a.players[i].body;
        expect(p.x).toBeCloseTo(court.x+z,4);
        expect(p.z).toBeCloseTo(court.z-x,4);
        expect(b.players[i].body.x).toBeCloseTo(p.x,3);
      }
    }
    a.seek(epoch+1000*(firstMatch.last+.265));
    expect(a.handoff.inBreak).toBe(true);
    expect(a.playing).toBe(false);
    const previous=a.seconds;
    a.tick(atCourt(7),0);
    expect(a.seconds).toBe(previous);
  });

  it("makes a continuous full day and avoids starting a second point under a storm warning",()=>{
    const life=new WestLife();
    life.seek(epoch);
    const prev=life.players.map(p=>new Vector3(p.body.x,p.body.y,p.body.z));
    let peak=0,shortest=20;
    for(let i=1;i<2880*16;i++){
      life.tick(epoch+i*62.5,1/16);
      const [a,b]=life.players.map(p=>p.body);
      shortest=Math.min(shortest,Math.hypot(a.x-b.x,a.z-b.z));
      for(const j of [0,1]){
        const p=j?b:a;
        const speed=Math.hypot(p.x-prev[j].x,p.z-prev[j].z)*16;
        peak=Math.max(speed,peak);
        prev[j].set(p.x,p.y,p.z);
      }
    }
    expect(shortest).toBeGreaterThan(.86);
    expect(peak).toBeLessThan(5.61);
    const start=epoch+(firstMatch.play+1.633)*1000;
    life.seek(start);
    for(let i=1;i<=50*18;i++)life.tick(start+1000*i/18,1/18,"typhoon");
    expect(life.playing).toBe(false);
    expect(life.players.every(p=>p.goal!=="tennis")).toBe(true);
    expect(life.players.some(p=>p.body.indoors)).toBe(true);
  });
});
