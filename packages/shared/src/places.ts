import type { AgentProfile, FarmPlotRecord } from "./index";
import { residentSeed } from "./appearance";
import { venues, WORLD_DAY_MS, WORLD_HOUR_MS, type DailyPlanSlot, type ResidentVisit, type Venue } from "./dailyLife";

/** Coordinates of the chair itself and the adjacent free point in the aisle.
 * x,z form the public navigation graph. Only the seat's occupant travels the
 * final stretch to its cushion, with a separate approach for a table or desk.
 */
export interface Place {
  id: string;
  venue: Venue;
  x: number;
  z: number;
  yaw?: number;
  seat?: { x:number; z:number; height:number; style:"bench"|"cafe"|"desk"|"sofa" };
  pair?: string;
}

export const APARTMENTS = { x:-29, z:12, width:7.64, depth:7.56, lobbyHeight:3.66, floor:3.09 };
export const LIFT = {x:APARTMENTS.x,z:APARTMENTS.z-2.55};
export const BERTH = {x:-19.79,z:32.974};
export function apartmentFor(number:number) {
  const index=Math.max(0,number-1);
  const floor=Math.floor(index/4)+1;
  const side=index%2?1:-1;
  const wing=index%4<2?-1:1;
  return {
    number:floor*100+index%4+1, floor, side, wing,
    y:APARTMENTS.lobbyHeight+(floor-1)*APARTMENTS.floor+.14,
    x:APARTMENTS.x+side*2.31,z:APARTMENTS.z+wing*1.86,
  };
}

// Public benches and lobby seating are shared with collision, rendering and
// reservation code. The clockwise yaw is measured from positive Z.
export const benches = [
  {id:"west",venue:"plaza",x:-4.92,z:.15,yaw:Math.PI/2,ground:.3},
  {id:"east",venue:"plaza",x:4.92,z:.15,yaw:-Math.PI/2,ground:.3},
  {id:"north",venue:"plaza",x:0,z:-4.89,yaw:0,ground:.3},
  {id:"reading",venue:"lobby",x:-31.98,z:12.23,yaw:Math.PI/2,ground:.14},
  {id:"meeting",venue:"lobby",x:-26.02,z:12.23,yaw:-Math.PI/2,ground:.14},
  ...Array.from({length:10},(_,i)=>({id:"sea-"+i,venue:"coast" as const,x:-30.5+i*8,z:36.06,yaw:0,ground:-.067})),
] as const;

function makePlaces(): Place[] {
  const places:Place[]=[];
  for(const {id,venue,x,z,yaw} of benches){
    const dx=Math.sin(yaw),dz=Math.cos(yaw);
    for(const offset of [-.49,.49]){
      const sx=x+offset*dz,sz=z-offset*dx;
      places.push({id:id+(offset<0?"-a":"-b"),pair:id,venue,x:sx+.86*dx,z:sz+.86*dz,yaw,
        seat:{x:sx,z:sz,height:.47,style:venue==="lobby"?"sofa":"bench"}});
    }
  }
  for(const s of [-1,1]){
    const x=-11+s*2.15;
    for(const j of [-1,1]){
      const z=14.2+j*.75;
      places.push({venue:"cafe",id:"table"+s+"/"+j,pair:"table"+s,x:x-1.02*s,z,yaw:j>0?Math.PI:0,
        seat:{x,z,height:.511,style:"cafe"}});
    }
  }
  for(const i of [-1,0,1]){
    const x=12+i*1.7;
    places.push({id:"desk"+i,venue:"lab",x:x+(i===1?-.76:.76),z:-10.82,yaw:Math.PI,
      seat:{x,z:-11.635,height:.522,style:"desk"}});
    places.push({id:"sofa"+i,venue:"lounge",x:8.9+i*.94,z:12.945,yaw:0,
      seat:{x:8.9+i*.94,z:12.095,height:.493,style:"sofa"},pair:"sofa"});
  }
  function stand(venue:Venue, x:number,z:number,yaw?:number) {
    places.push({id:venue+"@"+x+","+z,venue,x,z,yaw});
  }
  stand("cafe",-11,12.73,Math.PI);
  stand("cafe",-12.07,12.69,Math.PI);
  stand("cafe",-9.93,12.69,Math.PI);
  stand("lab",10,-10.03,Math.PI);
  stand("lab",14,-10.03,Math.PI);
  stand("lobby",-30.73,10.18,Math.PI);
  stand("lobby",-27.23,10.18,Math.PI);
  stand("lounge",12.68,13.18,0);
  for(let k=0;k<12;k++){
    const angle=k*Math.PI/6;
    stand("plaza",3.06*Math.sin(angle),3.06*Math.cos(angle));
  }
  for(const x of [-22,-18,-14])for(const dx of [-.72,.72])stand("market",x+dx,x===-18?-12.12:-11.27,Math.PI);
  for(const x of [-30,-25,-22.88,-16,-12,-4,1,5,12,17,20,27])stand("coast",x,32.32,0);
  places.push({venue:"road",id:"roadster",x:BERTH.x-1.24,z:BERTH.z,yaw:Math.PI});
  return places;
}
export const places=makePlaces();
export const placeById=new Map(places.map(p=>[p.id,p]));

export interface ReservationContext {
  reserved: Set<string>;
  plots: Pick<FarmPlotRecord,"id"|"posX"|"posZ"|"ownerAgentId"|"growthStage">[];
  otherSeat?: string;
}

function findPlace(agent:AgentProfile,slot:DailyPlanSlot,day:number,ctx:ReservationContext):Place{
  const seed=residentSeed(day+"/"+agent.id+"/"+slot.id);
  const home:Place={id:"home/"+(agent.citizenNumber??agent.id),venue:"home",...LIFT};
  if(slot.venue==="home")return home;
  if(slot.venue==="farm"){
    const open=ctx.plots.filter(p=>(!p.ownerAgentId||p.ownerAgentId===agent.id)&&!ctx.reserved.has("plot/"+p.id))
      .sort((a,b)=>Number(b.ownerAgentId===agent.id)-Number(a.ownerAgentId===agent.id)||a.id.localeCompare(b.id));
    const plot=open.find(p=>p.ownerAgentId===agent.id)??open[seed%open.length];
    if(plot)return {id:"plot/"+plot.id,venue:"farm",x:plot.posX,z:plot.posZ};
  }
  const pair=ctx.otherSeat?placeById.get(ctx.otherSeat)?.pair:undefined;
  const wantsSeat=["work","meal","read","rest","meet"].includes(slot.kind);
  const available=places.filter(p=>!ctx.reserved.has(p.id)&&Boolean(p.seat)===wantsSeat);
  // First try the intended venue, then alternatives which support this action.
  const alternatives:Venue[]=slot.kind==="meal"?["cafe"]:slot.kind==="drive"?["road","coast"]:
    slot.kind==="meet"?["lounge","lobby","cafe","plaza"]:
    slot.kind==="rest"||slot.kind==="read"?["lobby","lounge","plaza","coast"]:[];
  for(const venue of new Set([slot.venue,...alternatives])){
    const options=available.filter(p=>p.venue===venue);
    if(!options.length)continue;
    const together=options.find(p=>pair&&p.pair===pair);
    if(together)return together;
    const freePair=slot.companionId&&!pair
      ?options.filter(p=>p.pair&&options.some(q=>q!==p&&q.pair===p.pair)):[];
    const candidates=freePair.length?freePair:options;
    return candidates[seed%candidates.length];
  }
  return home;
}

export function reserveVisit(agent:AgentProfile,slot:DailyPlanSlot,day:number,now:number,ctx:ReservationContext):ResidentVisit {
  const place=findPlace(agent,slot,day,ctx);
  ctx.reserved.add(place.id);
  const {venue,x,z}=place;
  const location=venue==="home"?"海湾公馆 "+apartmentFor(agent.citizenNumber??1).number+" 室":venues[venue][0];
  const districtId=venues[venue][1];
  const result={...slot};
  if(slot.kind==="drive" && venue!=="road"){
    result.kind="walk";
    result.title="沿着海湾慢慢走";
    result.reason="车还没空出来，改走滨海步道。";
  }
  if(venue==="home" && slot.venue!=="home"){
    if(["tend","craft","shop","walk","jog","meet"].includes(result.kind)){
      result.kind="read";
      result.title="回家整理手边的事情";
      result.companionId=undefined;
    }else if(result.kind==="meal"){
      result.title=slot.id==="break"?"在家喝杯茶":"在家吃饭";
    }
    result.reason="附近暂时没有合适的空位，换个地方。";
  }
  const endsAt=day*WORLD_DAY_MS+Math.round(slot.endHour*WORLD_HOUR_MS);
  const distance=Math.hypot(agent.position.x-x,agent.position.z-z);
  const travel=Math.min(80,distance/1.22+(place.seat?3:0)+(venue==="home"&&distance>.01?7:0));
  return {...result,day,stop:place.id,venue,x,z,location,districtId,startedAt:now,endsAt,
    arrivesAt:Math.min(endsAt,now+Math.round(travel*1000))};
}

