import {afterEach,describe,expect,it} from "vitest";
import {WORLD_DAY_MS,WORLD_HOUR_MS,places,courtSpots,COMMUNITY_COURT,wardrobe} from "@eden/shared";
import {distance,livePedestrians,makePose,residentDestinations,Walkways} from "../src/scene/pedestrians";
import {getGroundHeight} from "../src/scene/worldPhysics";
import {ResidentJourney,remainingWalk} from "../src/scene/residentJourney";
import {directions,pathLength} from "../src/scene/wayfinding";
import {bookedPlayers,advanceMatch,leaveMatch} from "../src/scene/tennis/club";
import {practicePosition,practiceTime} from "../src/scene/tennis/session";
import {inStreet} from "../src/scene/streetLayout";

afterEach(()=>livePedestrians.clear());
const start=13*WORLD_DAY_MS+16*WORLD_HOUR_MS;
function roster(){
  return courtSpots.map((dest,i)=>({
    id:i?"nina":"peter",name:i?"Nina":"Peter",gender:i?"female":"male",status:"active",ageYears:27,citizenNumber:i+7,
    energy:95,mood:81,balanceCredits:560,position:{x:dest.x,y:0,z:dest.z},targetPosition:{x:dest.x,y:0,z:dest.z},
    traits:{skills:["网球"],personality:["运动"],riskTolerance:.13,sociability:.85,
      appearance:wardrobe(7695+i,i?"artist":"broker","#337799","#d4d7ba")},
    visit:{...dest,id:"errand",day:13,kind:"tennis",venue:"tennis",stop:dest.id,companionId:i?"peter":"nina",
      departure:i?{x:4.378,z:18.958}:{x:-22.5,z:-14.945},title:"打网球",location:"北岸社区球场",recorded:true,
      startedAt:start,arrivesAt:start+74000,endsAt:start+232000},
  }));
}
describe("registered residents at the community court",()=>{
  it("restores the walk after the position trigger, waits for both arrivals and releases both bodies",()=>{
    const players=roster(),layout=new Walkways();
    const goals=residentDestinations(players,layout);
    expect(bookedPlayers([...players].reverse())).toEqual(players);
    const trip=players.map((a,i)=>{
      const v=new ResidentJourney(a,goals[i],i+104,start+4500);
      expect(v.phase).toBe("outside");
      expect(distance(v.body,a.visit.departure)).toBeLessThan(.001);
      livePedestrians.set(a.id,v.body);
      return v;
    });
    const match={players,time:0,active:false};
    let waited=false,previous=Infinity;
    for(let i=0;i<3800&&!match.active;i++){
      for(const [id,j] of trip.entries()){
        j.advance(players[id],goals[id],layout,1.35,1/24,i/24,start+4500+i*1000/24,getGroundHeight,true);
        if(!layout.canStand(j.body))throw Error("Walker inside obstacle");
        if(i===0){
          const view=directions(j);
          expect(view.metres).toBeCloseTo(pathLength(j.body,j.path),6);
          expect(view.walking).toBe(true);
          expect(inStreet(j.body.x,j.body.z)).toBe(false);
        }
      }
      const count=trip.filter(j=>j.body.tennis.ready).length;
      if(count===1)waited=true;
      advanceMatch(match,1/24,false);
      if(count!==2&&match.active)throw Error("One player started early");
      previous=Math.min(previous,distance(trip[0].body,trip[1].body));
    }
    expect(previous).toBeGreaterThan(.42);
    expect(waited).toBe(true);
    expect(match.active).toBe(true);
    for(let i=0;i<115;i++)advanceMatch(match,1/30,false);
    const positions=trip.map(j=>({...j.body}));
    for(const [id,j] of trip.entries()){
      const frame=practicePosition(id,practiceTime(match.time));
      expect(j.body.x).toBeCloseTo(COMMUNITY_COURT.x+frame.z,5);
      expect(j.body.z).toBeCloseTo(COMMUNITY_COURT.z-frame.x,5);
      expect(j.body.tennis.playing).toBe(true);
      expect(directions(j).instruction).toBe("正在对练");
    }
    const elapsed=match.time;
    advanceMatch(match,1/30,true);
    expect(match.active).toBe(false);
    expect(trip.every(j=>j.body.speed===0&&!j.body.tennis.playing)).toBe(true);
    expect(directions(trip[0]).instruction).toBe("暂停训练");
    advanceMatch(match,1/30,false);
    expect(match.time).toBe(elapsed);
    for(const [id,j] of trip.entries())expect(distance(positions[id],j.body)).toBeLessThan(.001);
    leaveMatch(match);
    for(const j of trip){
      expect(j.body.tennis.playing).toBe(false);
      expect(j.body.partnerId).toBeUndefined();
      j.dispose();
    }
  });
  it("ignores an incomplete booking and keeps manual, sleeping and working avatars out of the match",()=>{
    const [a,b]=roster();
    expect(bookedPlayers([a])).toBeUndefined();
    for(const change of [{status:"working"},{status:"ascended"},{status:"hibernated"},{traits:{isHumanAvatar:true,autoPilot:false}},
      {visit:{...b.visit,companionId:"someone"}},{visit:{...b.visit,day:99}}])
      expect(bookedPlayers([a,{...b,...change}])).toBeUndefined();
  });
  it("routes to every reservable address without starting a half-finished crossing in traffic",()=>{
    const buildings=[[-55,0],[-55,-7],[8.5,-29],[-20,12.8],[32,24],[-22,25],[22,24],[-30,22]].map(([posX,posZ])=>({posX,posZ}));
    const layout=new Walkways(buildings);
    const lobby=layout.nearest({x:-29,z:12});
    for(const address of places){
      const q=layout.nearest(address),path=layout.route(lobby,q);
      expect(path.length,address.id).toBeGreaterThan(0);
      expect(distance(path.at(-1),q),address.id).toBeLessThan(.012);
    }
    const curb={x:-4.5,z:16.19};
    const p=remainingWalk(layout,curb,[{x:4.5,z:16.19,crossing:{id:"v0/16.09"}}],3);
    expect(p).toEqual(curb);
  });
});
