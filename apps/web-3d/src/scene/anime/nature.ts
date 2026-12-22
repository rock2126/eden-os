import {CatmullRomCurve3,MathUtils,Vector3} from "three";
import {northHeight,beachHeight,eastHeight} from "../terrain";
import {type Species,markings} from "./animalMesh";
import {strideFor,type AnimalFrame,type Ground} from "./animalMotion";
import type {Lens} from "../tourCamera";
import {TAU} from "./forms";

const {clamp,lerp,smoothstep,euclideanModulo:mod}=MathUtils;
const {sin,cos,atan2,PI}=Math;
import {sill,type AnimalPlace} from "./wildPlaces";
export const grounds:{north:Ground;beach:Ground;east:Ground}={north:northHeight,beach:beachHeight,east:eastHeight};
export const meadows=[[-84,-190],[-162,-221],[90,-190],[180,-190],[120,-225.5]] as const;
export function forestClearing(x:number,z:number,r:number){
  return meadows.some(([a,b])=>Math.hypot(x-a,z-b)<10.29+r);
}

type Site="cafe"|"market"|"beach"|"farm"|"mountain"|"plaza"|"meadow"|"sky";
type Den={
  kind:Species;site:Site;x:number;z:number;scale:number;rx:number;rz:number;
  pace:number;linger:number;offset:number;condition?:number;watch?:AnimalPlace;rise?:number;altitude?:number;
};
export const dens:Den[]=[
  {kind:"tabby",site:"cafe",x:sill.x,z:sill.z+.08,scale:.369,rx:1,rz:.83,pace:.815,linger:4.21,offset:0,watch:"cats"},
  {kind:"silver",site:"market",x:-18.14,z:-11.388,scale:.331,rx:1.776,rz:.65,pace:.546,linger:4.2,offset:5.78},
  {kind:"calico",site:"cafe",x:-8.45,z:17.99,scale:.317,rx:.76,rz:.72,pace:.74,linger:6.5,offset:3.2},
  {kind:"shiba",site:"beach",x:-11.274,z:42.256,scale:.568,rx:7.13,rz:.289,pace:1.508,linger:3.82,offset:1.482,watch:"dogs"},
  {kind:"retriever",site:"beach",x:21.431,z:42.18,scale:.751,rx:7.402,rz:.313,pace:1.497,linger:4.1,offset:11.613},
  {kind:"collie",site:"farm",x:40.419,z:18.96,scale:.652,rx:1.96,rz:1.03,pace:1.293,linger:3.38,offset:.77},
  {kind:"rabbit",site:"farm",x:41.784,z:7.287,scale:.281,rx:1.37,rz:.936,pace:.774,linger:2.74,offset:2},
  {kind:"tiger",site:"mountain",x:-84,z:-190,scale:1.479,rx:6.07,rz:3.295,pace:1.126,linger:3.818,offset:5.52,watch:"tiger"},
  {kind:"fox",site:"mountain",x:-162,z:-221,scale:.519,rx:5.361,rz:2.57,pace:1.344,linger:4.18,offset:2.44,watch:"fox"},
  {kind:"fox",site:"mountain",x:-161.893,z:-226.789,scale:.493,rx:2.801,rz:.889,pace:.832,linger:6.3,offset:5},
  {kind:"deer",site:"mountain",x:94.16,z:-193.88,scale:1.034,rx:2.568,rz:1.341,pace:.722,linger:4.33,offset:11},
  {kind:"deer",site:"mountain",x:178,z:-190,scale:1.09,rx:4.31,rz:2.686,pace:.933,linger:6.17,offset:2.43},
  {kind:"deer",site:"mountain",x:185,z:-189,scale:.834,rx:1.522,rz:1.609,pace:.856,linger:4.23,offset:5.9},
  {kind:"sheep",site:"mountain",x:89.637,z:-188.725,scale:.969,rx:2.484,rz:1.073,pace:.643,linger:5.192,offset:.53,watch:"pasture"},
  {kind:"sheep",site:"mountain",x:86.19,z:-191.19,scale:.881,rx:1.915,rz:.867,pace:.534,linger:5.946,offset:9.07},
  {kind:"goat",site:"mountain",x:93.853,z:-187.423,scale:.927,rx:1.391,rz:1.061,pace:.619,linger:7.412,offset:2.8},
  {kind:"sheep",site:"mountain",x:87.234,z:-185.732,scale:.732,rx:1.673,rz:.952,pace:.564,linger:3.745,offset:8.144},
  {kind:"rabbit",site:"mountain",x:88.43,z:-193.431,scale:.298,rx:1.34,rz:.718,pace:.847,linger:3.36,offset:4},
  {kind:"bluebird",site:"meadow",x:82,z:32,scale:.402,rx:10.46,rz:5.316,pace:5.281,linger:4.441,offset:2.41,rise:14,watch:"birds"},
  {kind:"bluebird",site:"meadow",x:88,z:29,scale:.347,rx:8.17,rz:4.34,pace:4.995,linger:3.914,offset:3.71,rise:12},
  {kind:"raven",site:"mountain",x:120,z:-225.5,scale:.748,rx:10.1,rz:6.32,pace:4.331,linger:3.887,offset:0,rise:17},
];
for(let i=0;i<6;i++)dens.push({
  kind:i%3===1?"sparrow":"pigeon",site:"plaza",x:i<3?-3.285:3.342,z:-2.452+2.38*(i%3),
  scale:i%3===1?.273:.441,rx:.684,rz:.817,pace:.548,linger:2.313+.222*i,offset:i*1.221,rise:2.843+.46*i
});
for(let i=0;i<15;i++)dens.push({
  kind:i<6?"sparrow":i<10?"raven":"pigeon",site:"sky",x:i<6?11:i<10?-93:-11,
  z:i<6?44:i<10?-198:-24,scale:i<6?.34:.623,rx:(i<6?14:38)+i*.6,rz:(i<6?6:22)-i*.213,
  pace:5.13+.07*i,linger:0,offset:i*.26,rise:i<6?3:7,altitude:i<6?8.2+i*.35:i<10?55+i:62+i*.73,
});

// Same route and speed as the first Shiba, half a circuit behind.
dens.push({kind:"shiba",site:"beach",x:-11.274,z:42.256,scale:.529,rx:7.13,rz:.289,
  pace:1.508,linger:3.82,offset:13.35,condition:-.86});

function groundOf(den:Den):Ground{
  switch(den.site){
    case "mountain":return (x,z)=>grounds.north(x,z);
    case "meadow":return (x,z)=>grounds.east(x,z);
    case "beach":return (x,z)=>grounds.beach(x,z);
    case "farm":return ()=>.034;
    case "plaza":return ()=>.307;
    default:return ()=>-.028;
  }
}

function route(den:Den,seed:number){
  const {kind,x,z,rx,rz,scale,pace,linger,offset,watch}=den;
  const cat=watch==="cats";
  const m=markings(kind);
  // A long shore trail has rounded ends instead of a 180 degree pivot.
  const shape=den.site==="beach"?
    [[-.985,.77],[-1,0],[-.985,-.77],[-.708,-.91],[.504,-.96],[.985,-.71],[1,0],[.985,.71],[.654,.96],[-.697,.922]]:
    [[-.941,.074],[-.532,-.844],[.221,-.943],[.904,-.398],[.879,.638],[.165,.918],[-.596,.746]];
  const points=cat?[[-.076,.961],[-.152,1.564],[-1.554,1.984],[-2.61,1.723],[-2.457,1.052],[-1.244,.948],[-.476,.728]]:shape;
  const path=new CatmullRomCurve3(points.map(([u,v])=>new Vector3(x+u*rx,0,z+v*rz)),!cat);
  const p=new Vector3(),a=new Vector3(),b=new Vector3();
  const length=path.getLength();
  const leg=length/pace;
  const ramp=clamp(leg*.167,.317,.721);
  const travel=leg+ramp;
  const airborne=den.site==="sky";
  const cycle=airborne?leg:travel+linger+(cat?1.015:0);
  const floor=groundOf(den);
  const stride=strideFor(kind);
  const s:AnimalFrame={kind,x,y:0,z,yaw:0,scale,time:0,phase:0,speed:0,forage:0,rest:0,attention:0,
    fly:0,flutter:0,roll:0,leap:0};
  const bed=cat?()=>s.y:floor;
  // The two sides of a closed trail meet at the same tangent. Clamping
  // the tangent samples here used to spin all four feet when a lap ended.
  function tangent(u:number){
    path.getPointAt(cat?Math.max(0,u-.013):mod(u-.013,1),a);
    path.getPointAt(cat?Math.min(1,u+.013):mod(u+.013,1),b);
    return atan2(b.x-a.x,b.z-a.z);
  }
  if(m.tiger||m.fox){
    // Register a planted paw at its mid-stance point on the real curve.
    // Even as the body brakes to a stop, that point remains stationary.
    s.pawArc=(frame,distance,out)=>{
      const u=mod((frame.pathPosition??0)+distance*scale/length,1);
      path.getPointAt(u,out);
      const dx=out.x-frame.x,dz=out.z-frame.z,cs=cos(frame.yaw),sn=sin(frame.yaw);
      out.set((dx*cs-dz*sn)/scale,0,(dx*sn+dz*cs)/scale);
      return tangent(u)-frame.yaw;
    };
  }
  function sample(t:number,storm=false){
    const q=t+offset;
    const age=mod(q,cycle);
    const segment=age-(cat?.451:0);
    const moving=clamp(segment,0,travel);
    const speed=airborne?1:clamp(Math.min(moving,travel-moving)/ramp,0,1);
    const dist=airborne?age:moving<ramp?.5*moving*moving/ramp:moving>leg?
      leg-.5*(travel-moving)*(travel-moving)/ramp:moving-.5*ramp;
    const u=clamp(dist/leg,0,1);
    path.getPointAt(u,p);
    const rest=age-travel-(cat?1.015:0);
    const stop=smoothstep(rest,0,.686)*(1-smoothstep(rest,linger-.633,linger));
    const count=Math.floor(q/cycle);
    const sniff=m.long||m.rabbit||m.bird||((seed+count)%3===1);
    s.time=t;s.x=p.x;s.z=p.z;s.y=floor(p.x,p.z);s.yaw=tangent(u);s.pathPosition=u;
    const ax=p.x-a.x,az=p.z-a.z,bx=b.x-p.x,bz=b.z-p.z;
    const product=Math.hypot(ax,az)*Math.hypot(bx,bz)*Math.hypot(ax+bx,az+bz);
    s.curvature=product>1e-8?clamp(2*scale*(az*bx-ax*bz)/product,-.84,.84):0;
    s.phase=mod((count*length+dist*pace)/(scale*stride),1);
    s.speed=pace*speed;
    s.attention=(.535+.439*cos(.874*t+seed))*(1-.59*speed);
    s.forage=stop*(sniff?(m.long?.871:.67)+.119*cos(5.28*rest):0);
    s.rest=!sniff&&m.tabby&&!cat?stop:0;
    if(cat){
      const jump=age<.451?age/.451:1;
      const at=clamp((segment-travel)/.564,0,1);
      const sillWeight=1-jump+at;
      s.x=lerp(p.x,sill.x,sillWeight);
      s.z=lerp(p.z,z,sillWeight);
      s.y=lerp(s.y,sill.top,sillWeight)+4.905*(.451**2*jump*(1-jump)+.564**2*at*(1-at));
      const home=smoothstep(sillWeight,.162,1);
      s.yaw+=Math.atan2(sin(1.228-s.yaw),cos(1.228-s.yaw))*home;
      s.forage=0;s.rest=.653*stop;s.attention=.741*stop;
    }
    if(m.bird){
      const flight=airborne?1:smoothstep(age,0,.398)*(1-smoothstep(age,travel-.364,travel));
      s.fly=flight;
      const cruise=airborne?1:smoothstep(Math.min(age,travel-age),.42,1.22);
      s.flutter=flight*(1-.81*cruise*smoothstep(sin(t*1.73+seed),.314,.853));
      s.phase=mod(t*(kind==="raven"?3.29:kind==="pigeon"?5.183:7.164),1);
      const lift=airborne?(.65+.32*sin(t*.523+seed)):(storm?.415:1)*sin(PI*u);
      const start=den.altitude??s.y;
      s.y=start+(den.rise??1)*lift;
      // Climb with the path, pitch forward into the glide and finally
      // flare just before touchdown, exposing the toes for landing.
      s.flightPitch=airborne?-.128*cos(t*.523+seed):
        -.411*cos(PI*u)-.637*smoothstep(u,.892,.989);
      s.roll=flight*(.243*cos(TAU*u+.581*seed)+.143*sin(.66*t));
    }
    return s;
  }
  sample(0);
  return {den,seed,frame:s,floor,bed,sample,cycle};
}
export type Roamer=ReturnType<typeof route>;
export const wildlife=dens.map((d,i)=>route(d,i+1));
const guides=Object.fromEntries(wildlife.filter(a=>a.den.watch).map(a=>[a.den.watch,a])) as Record<AnimalPlace,Roamer>;

export function animalPoint(id:AnimalPlace,t:number,storm:boolean,out:Vector3){
  const a=guides[id],s=a.sample(t,storm);
  const height=id==="birds"?.257:id==="cats"?.562:id==="pasture"?.657:.574;
  const toward=id==="birds"?.045:.131;
  return out.set(s.x+toward*s.scale*sin(s.yaw),s.y+(height-.196*s.rest-.154*s.forage)*s.scale,
    s.z+toward*s.scale*cos(s.yaw));
}
export function animalCamera(id:AnimalPlace,t:number,storm:boolean,aspect:number,eye:Vector3,aim:Vector3,lens:Lens,directed=false){
  animalPoint(id,t,storm,aim);
  const {scale}=guides[id].den;
  const wide=clamp(1.05/aspect,1,1.917);
  const body=guides[id].frame;
  const dt=clamp(t-(lens.animalTick??t),0,.088);
  const bearing=id==="cats"?.261:body.yaw+(directed?.738+.612*sin(.487*t):.871);
  const prev=lens.animalBearing??bearing;
  const max=dt*(directed?1.12:.704);
  const a=prev+clamp(atan2(sin(bearing-prev),cos(bearing-prev)),-max,max);
  lens.animalTick=t;lens.animalBearing=a;
  const radius=(id==="pasture"?4.066:id==="birds"?2.328:2.774)*scale*wide;
  const high=(id==="pasture"?1.44:id==="birds"?.64:id==="cats"?.935:.563)*scale;
  eye.set(aim.x+radius*sin(a),aim.y+high*wide,aim.z+radius*cos(a));
  clearHabitat(id,eye);
}
export function clearHabitat(id:AnimalPlace,eye:Vector3){
  const surface=guides[id].floor;
  eye.y=Math.max(eye.y,surface(eye.x,eye.z)+.24);
  if(id==="cats")eye.z=Math.max(16.799,eye.z);
  // Clear the side tables when the dog turns toward the beach chairs.
  if(id==="dogs")eye.y=Math.max(eye.y,1.384*(1-smoothstep(eye.z,40.61,41.947)));
}
