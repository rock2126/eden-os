import {it,expect} from "vitest";
import {hotels,placeById} from "@eden/shared";
import {getGroundHeight} from "../src/scene/worldPhysics";
import {distance,livePedestrians,Walkways} from "../src/scene/pedestrians";
import {ResidentJourney} from "../src/scene/residentJourney";

it.each(hotels)("leaves a two-way route between both armchairs and the bed at $id",({id})=>{
  const layout=new Walkways();
  const guests=[-1,1].map((side,i)=>{
    const agent={id:"guest"+i,citizenNumber:1+i,traits:{},mood:75,energy:85};
    const seat=activity=>{
      const stop="hotel/"+id+"/"+activity+"/"+side;
      const place=placeById.get(stop);
      const visit={...place,id:stop,stop,day:0,arrivesAt:0,booking:{room:id,side},
        kind:activity==="sleep"?"sleep":"meet",companionId:"guest"+(1-i)};
      return {...place,visit};
    };
    const trip=new ResidentJourney(agent,seat("tea"),i+13);
    return {agent,trip,seat};
  });
  try{
    for(const {agent,trip} of guests)livePedestrians.set(agent.id,trip.body);
    for(const activity of ["sleep","tea"]){
      const goals=guests.map(g=>g.seat(activity));
      const dt=1/30;
      let closest=Infinity;
      for(let f=0;f<12/dt;f++){
        for(const [i,{agent,trip}] of guests.entries()){
          trip.advance(agent,goals[i],layout,1.25,dt,f*dt,1000*f*dt,getGroundHeight,true);
          if(trip.phase==="outside"&&!layout.canStand(trip.body))throw Error("blocked aisle");
        }
        closest=Math.min(closest,distance(guests[0].trip.body,guests[1].trip.body));
      }
      expect(closest).toBeGreaterThan(.55);
      for(const [i,{trip}] of guests.entries()){
        expect(trip.phase).toBe("rest");
        expect(trip.body.seatId).toBe(goals[i].visit.stop);
        expect(trip.body.lying).toBe(activity==="sleep"?1:0);
      }
    }
  }finally{
    for(const {trip} of guests)trip.dispose();
  }
});
