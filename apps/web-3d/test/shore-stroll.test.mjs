import {expect,it} from "vitest";
import {beachLife} from "../src/scene/shoreStroll";
import {sandSeats} from "../src/scene/coastLayout";
import {coast} from "../src/scene/anime/shore";
import {Forms} from "../src/scene/anime/forms";

it("keeps the two walkers apart and looking at one another when they stop for a chat",()=>{
  const a=beachLife("maris"),b=beachLife("dune");
  let faced=0,near=5,together=0;
  for(let i=0;i<160*30;i++){
    a.tick(1/30);b.tick(1/30);
    const u=a.current,v=b.current;
    near=Math.min(near,Math.hypot(u.x-v.x,u.z-v.z));
    if(u.partnerId&&v.partnerId){
      together++;
      const d=Math.atan2(v.x-u.x,v.z-u.z);
      if(Math.cos(d-u.yaw)>.91&&Math.cos(d-v.yaw)<-.91)faced++;
      if(u.speaking>.4&&v.speaking>.4)throw Error("Both speaking");
    }
  }
  expect(together).toBeGreaterThan(300);
  expect(faced).toBeGreaterThan(.61*together);
  expect(near).toBeGreaterThan(1.08);
});

it("walks each visitor up to the correct chair and gets back to the water without a jump",()=>{
  coast(new Forms(),new Forms(),new Forms());
  for(const chair of sandSeats){
    const life=beachLife(chair.name);
    let seated=false,returned=false,top=0;
    const b=life.current;
    for(let i=0;i<105*30;i++){
      const {x,y,z}=b;
      life.tick(1/30);
      top=Math.max(top,30*Math.hypot(b.x-x,b.y-y,b.z-z));
      if(b.y<-.55)throw Error("left the shoreline at "+b.x+", "+b.z);
      if(b.sitting===1){
        if(!seated){
          expect(Math.hypot(b.x-chair.x,b.z-chair.z)).toBeLessThan(.001);
          expect(b.y+b.seatHeight).toBeCloseTo(chair.y,6);
          expect(b.activity).toBe(chair.name==="coral"?"meal":"read");
        }
        seated=true;
      }
      if(seated&&!b.sitting&&b.z>42.9&&b.speed>.5)returned=true;
    }
    expect(returned).toBe(true);
    expect(top).toBeLessThan(1.47);
  }
});

it("reclines, spreads sunscreen with each hand, then retracts the footrest before walking",()=>{
  coast(new Forms(),new Forms(),new Forms());
  for(const chair of sandSeats){
    const life=beachLife(chair.name),pose=life.current;
    let left=false,right=false;
    for(let i=0;i<30*100;i++){
      life.tick(1/30);
      if(pose.lotion){
        expect(pose.sitting).toBe(1);
        expect(pose.lounge).toBe(1);
        expect(pose.activity).toBe("idle");
        left||=pose.lotion>.99;
        right||=pose.lotion<-.99;
      }
      if(right&&!pose.sitting)break;
    }
    expect(left&&right).toBe(true);
    expect(pose.lounge).toBe(0);
    expect(pose.coated).toBe(1);
  }
});
