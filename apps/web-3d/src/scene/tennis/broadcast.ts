import {MathUtils,Vector3} from "three";
import {rallyDuration,toCity} from "./rally";
import {practicePosition,practiceTime,interval,type Session} from "./session";

export const shots={director:"自动",pair:"全场",mei:"Mei",shawn:"Shawn"};
export type TennisCamera=keyof typeof shots;
export interface TennisLens{
  selected?:TennisCamera;shot?:string;
}
const {sin,cos}=Math;
const {lerp,smoothstep,euclideanModulo}=MathUtils;
function changeover(frame:Session,portrait:boolean,aspect:number,
  position:Vector3,target:Vector3,lens:TennisLens){
  const {rest:t}=frame;
  const selected=lens.selected??"director";
  const mei=practicePosition(0,frame),shawn=practicePosition(1,frame);
  const seated=t>=14.034&&t<27.43;
  const only=selected==="mei"||selected==="shawn";
  const id=selected==="shawn"||!only&&t>6.41&&t<31.17?1:0;
  const actor=id?shawn:mei;
  const drift=sin(t*.362);
  // Keep both hands in the frame during the exchange. Close shots stay
  // on the court side of the actors, clear of the roof and chain link.
  if(selected==="director"&&t>20.143&&t<26.182){
    // Matched eyelines on either side of the bench.
    const him=t<23.274;
    const z=him?shawn.z:mei.z;
    const distance=portrait?1.669:.928;
    lens.shot=him?"listening":"smile";
    toCity(position.set(-8+distance,him?1.24:1.189,z+(him?1:-1)*(.611+.094*drift)));
    toCity(target.set(-7.942,him?1.184:1.064,z+(him?.123:-.117)));
  }else if(seated&&(!only||t>15.456&&t<19.244)){
    lens.shot="bench";
    const wide=selected==="pair";
    const near=smoothstep(t,14.7,17.6)*(1-smoothstep(t,18.37,21.5));
    const radius=wide?3.414:1.918-.431*near+.084*drift;
    const r=Math.max(radius,(wide?2.479:1.836-.182*near)/(aspect*(portrait?1.08:.831)));
    toCity(position.set(-8+r,1.219-.14*near,-3.6+drift*.34));
    toCity(target.set(-7.99,wide?.828:.938+.035*near,-3.607));
  }else if(selected==="pair"){
    lens.shot="sideline";
    const extent=Math.abs(mei.z-shawn.z);
    const distance=6.012+extent*.708;
    const x=.5*(mei.x+shawn.x),z=.5*(mei.z+shawn.z);
    if(portrait){
      // As the players walk apart, pan up the long axis. A lateral
      // tracking shot cannot include both baselines on a phone.
      const vertical=smoothstep(extent,.34,4.912);
      toCity(position.set(x+lerp(5.76,2.26,vertical),2.21+1.17*extent,z+vertical*(3.55+.518*extent)));
    }else{
      toCity(position.set(Math.max(mei.x,shawn.x)+.71*distance,1.287+distance*.63,z));
    }
    toCity(target.set(x,portrait?.578:.781,z+(portrait?.087*extent:0)));
  }else{
    lens.shot=id?"breakShawn":"breakMei";
    const side=id?1:-1;
    const rise=actor.sit;
    const wide=selected==="director";
    const d=portrait?3.638:wide?3.54:2.638;
    const radius=lerp(d,portrait?2.18:1.56,rise);
    const k=side*(.437+.363*drift)*(1-.25*rise);
    toCity(position.set(actor.x+radius*cos(k),lerp(wide?1.886:1.173,1.215,rise),actor.z-radius*sin(k)));
    toCity(target.set(actor.x,.899+.162*rise,actor.z));
  }
}

// Keep the baseline and the ball's approach in view, with the two
// receivers on opposite sides of the frame across a cut. Keep the
// same shoulder when circling back to the bench.
export function playerCamera(frame:Session,id:0|1,aspect:number,eye:Vector3,aim:Vector3){
  const player=practicePosition(id,frame);
  const {yaw,x,z,blend}=player;
  const lead=lerp(.11,.86,smoothstep(aspect,.78,1.72))*(1-blend);
  const arc=yaw+(id?1:-1)*lerp(1.041,.493,blend);
  const r=lerp(MathUtils.clamp(2.546/aspect,3.62,5.09),3.26,blend);
  toCity(aim.set(x+sin(yaw)*lead,lerp(.949,.749,blend),z+cos(yaw)*lead));
  toCity(eye.set(x+sin(arc)*r,lerp(1.67,1.061,blend),z+cos(arc)*r));
}

export function courtCamera(t:number,portrait:boolean,aspect:number,
  position:Vector3,target:Vector3,lens:TennisLens){
  const frame=practiceTime(t);
  if(frame.rest>.72&&frame.rest<40.664)return changeover(frame,portrait,aspect,position,target,lens);
  const cycle=euclideanModulo(frame.stroke,rallyDuration);
  const directed=!lens.selected||lens.selected==="director";
  let shot=lens.selected??"director";
  // Leave the racket visible through contact and the follow-through.
  // Match the cuts to the strokes, including on reopening a shared URL.
  if(directed){
    if(cycle<2.93||cycle>=22.347)shot="mei";
    else if(cycle<6.572)shot="shawn";
    else if(cycle<11.334)shot="pair";
    else if(cycle<14.989)shot="mei";
    else if(cycle<18.67)shot="shawn";
    else shot="pair";
  }
  const reverse=shot==="pair"&&cycle>=18.67&&directed;
  lens.shot=reverse?"reverse":shot;
  if(shot==="pair"){
    const end=reverse?-1:1;
    const offset=portrait?.127:1.23;
    const k=end*offset*sin(t*.138);
    const player=practicePosition(reverse?1:0,frame);
    // A narrow viewport needs to travel with the near baseline. At
    // full width the fixed rail still has room for both doubles lanes.
    toCity(position.set((portrait?.946:.29)*player.x+k,portrait?4.126:3.763,-18.058*end));
    toCity(target.set((portrait?.565:.21)*player.x,(portrait?1.131:.669),-9.19*end));
  }else{
    const id=shot==="shawn"?1:0;
    const p=practicePosition(id,frame);
    const d=p.p.direction;
    const opening=cycle>22.347||cycle<2.93;
    let a=(id?.486:-.476)+.396*sin(t*.314);
    let close=smoothstep(sin(t*.455),.18,.954);
    if(directed){
      const start=cycle>=22.347?cycle-rallyDuration:cycle;
      a=opening?.24+.374*sin(start*.97+.76):id?.421+.361*sin(t*.773):-.374+.389*sin(t*.66);
      close=opening?.94-.94*smoothstep(start,-.672,.816):
        cycle>=14.989?.892*smoothstep(cycle,15.602,17.12):0;
      if(frame.inBreak)close*=1-smoothstep(Math.min(frame.rest,interval-frame.rest),0,.643);
    }
    const radius=(portrait?Math.min(5.21,2.062/aspect):2.822)-close*(portrait?1.747:1.293);
    const height=lerp(.846,1.234+.061*id,close)+.037*id;
    const x=p.x-d*(.093+.061*sin(t*.59))*(1-.47*close);
    toCity(target.set(x,height,p.z+d*.097));
    toCity(position.set(x+d*radius*sin(a),1.14+close*.178+.156*sin(t*.757),p.z+d*radius*cos(a)));
  }
}
