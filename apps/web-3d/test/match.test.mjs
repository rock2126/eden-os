import {expect,it} from "vitest";
import {Vector3} from "three";
import {award,digits,matchBall,matchFrame,opening,serviceIn} from "../src/scene/tennis/match";
import {ballRadius,netHeight} from "../src/scene/tennis/rally";

it("holds serve through deuce, alternates servers, and stops on two games",()=>{
  let s=opening();
  for(const id of [0,1,0,1,0,1])s=award(s,id);
  expect(digits(s)).toEqual(["40","40"]);
  expect(digits(award(s,0))).toEqual(["AD","40"]);
  for(const id of [0,1,1,1])s=award(s,id);
  expect(s.games).toEqual([0,1]);
  expect(s.server).toBe(1);
  s=award(s,"fault");
  expect(s.second).toBe(true);
  expect(s.points).toEqual([0,0]);
  s=award(s,"fault");
  expect(s.points).toEqual([1,0]);
  for(const id of [0,0,0,1,1,1,1])s=award(s,id);
  expect(s.games).toEqual([1,2]);
  expect(s.winner).toBe(1);
  expect(award(s,0)).toBe(s);
});

it("replays actual bounce, legal service box, misses, aces and double faults across breaks",()=>{
  const events=new Set(),v=new Vector3();
  for(let a=matchFrame(0).a;a.start<1200;a=matchFrame(a.end).next){
    events.add(a.result.split(" ")[0]);
    const serve=a.hits[0];
    expect(serve.stroke.player).toBe(a.before.server);
    expect(serviceIn(a.before,serve.bounce)).toBe(!["双误","一发出界"].includes(a.result));
    expect(matchFrame(a.end).score).toEqual(a.score);
    for(const hit of a.hits){
      const point=t=>matchBall(v,matchFrame(hit.at+t));
      expect(point(.00001).distanceTo(hit.impact)).toBeLessThan(.001);
      expect(point(hit.duration).distanceTo(hit.bounce)).toBeLessThan(.001);
      let l=0,r=hit.duration;
      for(let i=0;i<14;i++){
        const mid=(l+r)/2;
        if(point(mid).z*hit.stroke.direction>0)r=mid;else l=mid;
      }
      expect(point(l).y).toBeGreaterThan(netHeight(v.x)+ballRadius);
    }
  }
  for(const name of ["双误","一发出界","接球失误","ACE"])expect(events.has(name),name).toBe(true);
});
