import {pivotFoot} from "./footPlant";
import {chairBreak,sunCare} from "./suncare";
import {MathUtils,Vector3} from "three";
import {residentSeed} from "@eden/shared";
import {sandSeats} from "./coastLayout";
import {grounds} from "./anime/nature";
import {footTraffic} from "./anime/wildPlaces";
import {makePose,turn,type WalkerPose} from "./pedestrians";
import type {Visitor} from "./coastMotion";

const {clamp,smoothstep,lerp,euclideanModulo}=MathUtils;
const {PI,sin,cos,atan2}=Math;
export const visitorNames={maris:"Maris",dune:"Dune",lagoon:"Lagoon",coral:"Coral"} as const;
// This order is the registration order in the 2×2 beach face sheet.
export const beachGuests=["maris","dune","coral","lagoon"] as const;
export const parseGuest=(value:string|null)=>beachGuests.find(id=>id===value);
const sand=(x:number,z:number)=>grounds.beach(x,z);

// Walk clear of the loungers and the pier. The offset is measured along
// the normal of the same loop, so two friends stay abreast through a turn.
export function shoreTrail(visitor:Visitor){
  const friends=visitor==="maris"||visitor==="dune";
  const lane=friends?(visitor==="maris"?-.557:.557):0;
  const [west,east,depth,radius]=friends?[-18.4,-1.8,45.558,1.712]:
    visitor==="coral"?[13.48,26.24,45.58,2.132]:[-29.68,-24.5,45.19,1.99];
  const span=east-west;
  const lap=2*span+2*PI*radius;
  const start=friends?4.8:visitor==="coral"?span+radius*PI+1:1.36;
  const speed=friends?1.119:visitor==="coral"?.923:1.273;
  const out=new Vector3();
  const seat=sandSeats.find(a=>a.name===visitor);
  const firstStop=seat?euclideanModulo(seat.x-west-start,lap):10.96;
  function sample(dist:number){
    const u=euclideanModulo(dist+start,lap);
    const returning=u>span+PI*radius;
    const s=returning?u-span-PI*radius:u;
    const a=(returning?PI:0)+clamp((s-span)/radius,0,PI);
    const xx=returning?east-Math.min(span,s):west+Math.min(span,s);
    const x=xx+(radius+lane)*sin(a);
    // Keep both lanes on the same small undulation. The western arc
    // stays inland of the last sand triangle before the dredged quay.
    const z=depth-(radius+lane)*cos(a)+.314*sin((xx+radius*sin(a))*.35);
    return out.set(x,sand(x,z),z);
  }
  return {sample,lap,speed,friends,lane,seat,firstStop};
}

function clearToCross(x:number,z:number,speed:number){
  for(const animal of footTraffic){
    const dz=animal.z-z;
    if(Math.abs(dz)>4.883)continue;
    const t=clamp(Math.abs(dz)/speed+.34,0,2.432);
    const predicted=animal.x+sin(animal.yaw)*animal.speed*t;
    if(Math.abs(x-predicted)<1.063)return false;
  }
  return true;
}

export function beachLife(visitor:Visitor){
  const {friends,sample,speed,firstStop,lap,seat,lane}=shoreTrail(visitor);
  const start=sample(0),s=makePose(start,0);
  s.groundAt=sand;
  s.mood=86;s.energy=83;s.y=start.y;
  const next=sample(.04);
  s.yaw=atan2(next.x-s.x,next.z-s.z);
  const sign=lane>0?1:-1;
  const across=visitor==="maris"?"dune":"maris";
  let travel=0,dwell=0,restAt=firstStop,run=0,round=0,waiting=0;
  let pause=0,chair=false;
  function decide(){
    const seed=residentSeed((friends?"sandwalk":visitor)+"/"+round);
    chair=!!seat&&(round===0||s.energy!<71||seed%3!==0);
    pause=friends?5.14+seed%46*.081:chair?23.56+seed%9:4.75+seed%4;
  }
  function chairStop(x:number,z:number){
    const end=seat!;
    const setback=visitor==="lagoon"?.393:.378;
    const landing=end.z+setback;
    const crossing=(z-landing)/speed+.567;
    const pivot=.61,reach=pivot+crossing,duration=reach+3.185;
    const total=duration*2+pause;
    const back=dwell>duration+pause;
    const t=clamp(back?total-dwell:dwell,0,duration);
    const walk=clamp(t-pivot,0,crossing),ramp=.567;
    const distance=(walk<ramp?.5*walk*walk/ramp:walk>crossing-ramp?
      crossing-ramp-.5*(crossing-walk)**2/ramp:walk-.5*ramp)*speed;
    const sit=smoothstep(t,reach+1.795,duration);
    s.x=x;s.z=z-distance-setback*sit;s.sitting=sit;
    const swivel=back?PI*.5*(1-smoothstep(t,0,pivot)):
      PI*(.5+.5*smoothstep(t,0,pivot));
    if(!back&&t>=reach){
      const u=clamp((t-reach)/1.776,0,1);
      if(!sit)s.chairTurn=u;
      s.yaw=PI*(1-.5*(pivotFoot(u,true)+pivotFoot(u,false)));
    }else s.yaw=turn(s.yaw,swivel,4.22*lastStep);
    s.seatId=sit>0?"sand/"+visitor:undefined;
    const settled=sit===1;
    s.activity=settled?visitor==="lagoon"?"read":"meal":"idle";
    s.activityLabel=settled?visitor==="lagoon"?"在遮阳伞下读书":"坐下喝水":back?"回到潮线":"去遮阳伞下歇脚";
    // Keep the book or cup for the first few seconds. Stow it before
    // leaning back, and leave time to retract the footrest before rising.
    const age=dwell-duration;
    if(settled&&age>=0&&age<=4.08){
      s.tray=chairBreak(age);
      const handed=visitor==="lagoon"?1:-1;
      s.looking=handed*.55*s.tray.reach*(1-s.tray.carry);
    }
    if(settled&&age>4.08){
      const remaining=pause-age;
      s.activity="idle";
      s.lounge=smoothstep(age,4.1,5.87)*smoothstep(remaining,.18,1.96);
      const stroke=(start:number)=>smoothstep(age,start,start+.86)*(1-smoothstep(age,start+2.66,start+3.56));
      if(age>5.12&&age<9.91)s.care=sunCare(age);
      s.lotion=stroke(9.84)-stroke(13.68);
      s.coated=Math.max(s.coated??0,smoothstep(age,10.31,16.74));
      s.looking=-.35*s.lotion-.38*(s.care?.reach??0);
      s.activityLabel=s.care?"取用防晒油":s.lotion?"在躺椅上涂防晒油":remaining<2?"收起脚托":"靠在躺椅上晒太阳";
    }
    const wait=duration-.001;
    if(dwell>duration+pause&&t<wait&&t>wait-.182&&!clearToCross(x,landing,speed)&&waiting<3.6){
      dwell-=lastStep;waiting+=lastStep;
    }
    return dwell>=total;
  }
  let lastStep=0;
  function tick(dt:number){
    const step=lastStep=clamp(dt,0,.075);
    if(!step)return;
    const beforeX=s.x,beforeZ=s.z;
    const t=s.clock+=step;
    s.speaking=s.nod=0;s.care=undefined;s.tray=undefined;s.chairTurn=undefined;s.partnerId=undefined;s.sitting=0;s.seatId=undefined;s.lounge=s.lotion=0;
    s.activity="idle";s.activityLabel="沿潮线散步";
    s.looking=friends?sign*(-.215-.186*sin(.82*t)):sin(.78*t)*.243;
    s.interest=friends?.63+.19*sin(1.44*t):.41;
    const remain=Math.max(0,restAt-travel);
    if(remain>.0001){
      run=Math.min(speed,run+step*1.914,Math.sqrt(remain*3.08));
      travel+=Math.min(remain,step*run);
      const at=sample(travel);
      s.x=at.x;s.z=at.z;
      const next=sample(travel+.168);
      s.yaw=turn(s.yaw,atan2(next.x-s.x,next.z-s.z),step*8.477);
      s.energy=Math.max(20,(s.energy??84)-step*.52);
    }else{
      if(!dwell)decide();
      run=0;
      const at=sample(restAt);
      const x=at.x,z=at.z;
      let done=false;
      if(chair&&!dwell&&!clearToCross(x,z,speed)&&waiting<4.1){
        s.activityLabel="等小狗跑过去";
        waiting+=step;s.looking=sin(t*1.81)*.395;
      }else{
        dwell+=step;
        if(chair)done=chairStop(x,z);
        else{
          const next=sample(restAt+.21);
          const heading=atan2(next.x-x,next.z-z);
          const goal=friends?sign>0?0:PI:0;
          const weight=smoothstep(dwell,0,1.015)*(1-smoothstep(dwell,pause-.807,pause));
          s.yaw=turn(s.yaw,lerp(heading,goal,weight),step*7.458);
          if(friends){
            s.partnerId="visitor/"+across;
            s.activity="talk";
            s.activityLabel="和 "+visitorNames[across]+" 聊天";
            s.speaking=weight*smoothstep(sin(1.466*dwell)*sign,.056,.417);
            s.nod=(1-s.speaking)*sin(t*4.13)*.7*weight;
          }else{
            s.activity=round%2&&dwell<2.7?"wave":"idle";
            s.activityLabel="停下来观潮";
          }
          done=dwell>=pause;
        }
      }
      s.energy=Math.min(100,(s.energy??84)+step*1.164);
      if(done){dwell=waiting=0;round++;restAt+=lap}
    }
    s.y=sand(s.x,s.z);
    if(s.sitting&&seat)s.seatHeight=seat.y-s.y;
    s.speed=s.sitting?0:Math.hypot(s.x-beforeX,s.z-beforeZ)/step;
    const face=(sign>0?0:PI)-s.yaw;
    return s.partnerId?Math.atan2(sin(face),cos(face)):undefined;
  }
  return {current:s,tick};
}

export function guestFocus(b:WalkerPose,out:Vector3){
  const lounge=b.lounge??0;
  return out.set(b.x,b.y+.914-.206*(b.sitting??0)-.011*lounge,b.z+.093*lounge);
}
