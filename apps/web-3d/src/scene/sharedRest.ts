import {MathUtils} from "three";
import type {Movement} from "./footPlant";

// Signed towards the partner, in mattress space. Wait until both have
// reclined and release before the first guest sits up.
export function sharedRest(self:Movement,other:Movement|undefined,side:number,dt:number){
  const id=self.seatId;
  const pair=Math.abs(side)===1&&id?.startsWith("hotel/")&&id.endsWith("/sleep/"+side)&&
    other?.seatId===id.slice(0,id.lastIndexOf("/")+1)+(-side);
  const ready=pair?Math.min(self.lying??0,other?.lying??0):0;
  const target=-side*MathUtils.smoothstep(ready,.89,.999);
  const amount=MathUtils.damp(self.embrace??0,target,target?2.8:12,dt);
  return (self.lying??0)>.6&&Math.abs(amount)>.0001?amount:0;
}
export const embraceShift=.306;
