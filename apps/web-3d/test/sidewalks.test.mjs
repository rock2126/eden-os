import {expect,it} from "vitest";
import {residentSeed} from "@eden/shared";
import {ambientJourney,createCitizens} from "../src/scene/ambientRoutes";
import {Walkways,distance,livePedestrians,takeStep} from "../src/scene/pedestrians";
import {inStreet} from "../src/scene/streetLayout";

it("keeps the shop, port and farm footpaths moving without cutting through buildings or other walkers",()=>{
  const plots=[7,11.5,16].flatMap(posZ=>[26,30,34].map(posX=>({posX,posZ})));
  const layout=new Walkways([{posX:22,posZ:24},{posX:-30,posZ:22}],plots);
  const walkers=createCitizens().map(citizen=>{
    const journey=ambientJourney(citizen,layout,residentSeed(citizen.id));
    const {body}=journey;
    expect(journey.loop.length,citizen.id).toBeGreaterThan(2);
    expect(inStreet(body.x,body.z),citizen.id).toBe(false);
    return {...journey,citizen,from:{x:body.x,z:body.z},stationary:0,metres:0};
  });
  const dt=1/24;
  let bad=0,closest=Infinity,maxWait=0;
  try {
    for(const {body,citizen} of walkers)livePedestrians.set(citizen.id,body);
    for(let frame=0;frame<120/dt;frame++) {
      for(let i=0;i<walkers.length;i++) {
        const walker=walkers[i];
        const {body,path,loop,citizen}=walker;
        const x=body.x,z=body.z;
        if(!path.length)path.push(...loop);
        takeStep(body,path,citizen.speed,dt,layout,frame*dt);
        if(!layout.canStand(body))bad++;
        walker.metres+=Math.hypot(x-body.x,z-body.z);
        // Moving in place from side to side is also a blocked path.
        if(distance(body,walker.from)>.84||body.wait==="signal"||body.wait==="car"){
          walker.from={x:body.x,z:body.z};
          walker.stationary=0;
        }else{
          walker.stationary+=dt;
          maxWait=Math.max(maxWait,walker.stationary);
        }
        for(let k=0;k<i;k++)closest=Math.min(closest,distance(body,walkers[k].body));
      }
    }
    expect(bad).toBe(0);
    expect(closest).toBeGreaterThan(.45);
    expect(maxWait).toBeLessThan(10);
    for(const walker of walkers)expect(walker.metres,walker.citizen.id).toBeGreaterThan(40);
  }finally{
    for(const {citizen} of walkers)livePedestrians.delete(citizen.id);
  }
},30000);
