import {expect,it} from "vitest";
import {sharedRest} from "../src/scene/sharedRest";

const sleeper=(side,room=1)=>({seatId:`hotel/${room}/sleep/${side}`,lying:1,embrace:0});

it("turns opposite occupants inward only after both recline, then releases on waking",()=>{
  const left=sleeper(-1),right=sleeper(1);
  for(const guest of [undefined,sleeper(-1),sleeper(1,2),{...right,lying:.85}])
    expect(sharedRest(left,guest,-1,1/60)).toBe(0);
  for(let i=0;i<120;i++){
    left.embrace=sharedRest(left,right,-1,1/60);
    right.embrace=sharedRest(right,left,1,1/60);
  }
  expect(left.embrace).toBeGreaterThan(.99);
  expect(right.embrace).toBe(-left.embrace);
  right.lying=.5;
  expect(sharedRest(right,left,1,1/60)).toBe(0);
  for(let i=0;i<60;i++)left.embrace=sharedRest(left,right,-1,1/60);
  expect(left.embrace).toBe(0);
});
