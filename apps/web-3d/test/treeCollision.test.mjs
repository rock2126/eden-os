import {expect,it} from "vitest";
import {tree} from "../src/scene/anime/architecture";
import {Forms} from "../src/scene/anime/forms";
import {mountTrunks,slideTrees} from "../src/scene/treeCollision";

it("uses the visible tree roots, excludes flowers and releases unmounted drawings",()=>{
  const g=new Forms();
  tree(g,17,4,0,0,6);
  tree(g,34,4,0,0,1);
  expect(g.trunks).toHaveLength(1);
  const release=mountTrunks(g.trunks);
  const start={x:3,z:0},end={x:5,z:0};
  try{
    const hit=slideTrees(start,end,.25,0);
    expect(hit.hit).toBe(true);
    expect(hit.x).toBeCloseTo(4-.25-g.trunks[0].radius);
    expect(slideTrees(start,end,.25,8).hit).toBe(false);
    const diagonal=slideTrees(start,{x:4,z:.2},.25);
    expect(diagonal.z).toBeGreaterThan(.2);
    expect(Math.hypot(diagonal.x-4,diagonal.z)).toBeGreaterThanOrEqual(.25+g.trunks[0].radius);
    let p=start;
    for(let i=0;i<100&&p.x<4.92;i++){
      const d=Math.hypot(5-p.x,p.z);
      p=slideTrees(p,{x:p.x+.05*(5-p.x)/d,z:p.z-.05*p.z/d},.25,0,true);
      expect(Math.hypot(p.x-4,p.z)).toBeGreaterThan(.25+g.trunks[0].radius-1e-6);
    }
    expect(p.x).toBeGreaterThan(4.9);
  }finally{release()}
  expect(slideTrees(start,end,.25).hit).toBe(false);
});
