import {afterEach,describe,expect,it} from "vitest";
import * as THREE from "three";
import {computeFrontierSpiralCoords,FISH_PIER,TRAWLER,placeById,reserveVisit} from "@eden/shared";
import {courses,yachtMooring,navigate,hull,deckPoint,fishingTrip,sailingTimes,trawlerPosition} from "../src/scene/seamanship";
import {resetLens,tourFrame} from "../src/scene/tourCamera";
import {ResidentJourney} from "../src/scene/residentJourney";
import {Walkways} from "../src/scene/pedestrians";
import {getGroundHeight,isOnOpenWorldLand,onFishingPier,getOceanWaveHeight} from "../src/scene/worldPhysics";
import {beachHeight} from "../src/scene/terrain";
import {podPosition,whaleBones,swimStroke,whaleGeometry,BLOW_AT} from "../src/scene/humpback";
import {gardens,Shoal} from "../src/scene/shoals";
import {reefFloor} from "../src/scene/reef";
import {fishGeometry,species} from "../src/scene/fish";

const sectors=Array.from({length:480},(_,i)=>computeFrontierSpiralCoords(i));
function overlapsChart(x,z){
  return sectors.some(s=>Math.max(Math.abs(x-s.centerX),Math.abs(z-s.centerZ))<=s.size*.5);
}

describe("shipping lanes and catches",()=>{
  afterEach(()=>fishingTrip.reset());
  it("retains the original plots when reserving the offshore shipping lanes",()=>{
    const legacy=[
      [80,-80],[80,-40],[80,0],[80,54],[80,94],[40,-80],[0,-80],[-40,-80],
      [-80,-80],[-80,-40],[-80,0],[-80,54],[-80,94],[-40,94],[0,94],[40,94],
      [120,-120],[120,-80],[120,-40],[120,0],[120,54],[120,94],[120,134],[80,-120],
    ];
    expect(sectors.slice(0,24).map(s=>[s.centerX,s.centerZ])).toEqual(legacy);
    expect(new Set(sectors.map(s=>s.gridX+","+s.gridZ)).size).toBe(sectors.length);
    expect(()=>computeFrontierSpiralCoords(-1)).toThrow();
  });

  it("keeps the anchored yacht out of the launch and fishing routes",()=>{
    const yacht=hull(yachtMooring.x,yachtMooring.z,yachtMooring.heading);
    const boat=hull(0,0);
    const distanceToYacht=(p)=>Math.hypot(Math.max(0,Math.abs(p.x-yacht.x)-4.63),
      Math.max(0,Math.abs(p.z-yacht.z)-1.59));
    let clearance=Infinity;
    for(const x of [-1.59,1.59])for(const z of [-4.63,4.63]){
      const p=deckPoint(yacht,x,z,0);
      expect(isOnOpenWorldLand(p.x,p.z).land||overlapsChart(p.x,p.z)).toBe(false);
    }
    for(let t=0;t<sailingTimes.cycle;t+=.11){
      trawlerPosition(boat,t,t,"clear");
      clearance=Math.min(clearance,distanceToYacht(boat)-4.4);
      navigate(boat,"launch",t*2.2,2.2,t,"clear");
      for(const x of [-1.59,1.59])for(const z of [-4.63,0,4.63])
        clearance=Math.min(clearance,distanceToYacht(deckPoint(boat,x,z,0)));
    }
    expect(clearance).toBeGreaterThan(1);
  });

  it("maintains room for both ends of every moving hull as the map grows",()=>{
    const problems=[];
    for(const [id,course] of Object.entries(courses)){
      const ship=hull(0,0);
      const dx=id==="freight"?3.26:1.56,dz=id==="freight"?11.26:4.62;
      for(let s=0;s<course.getLength();s+=.467){
        navigate(ship,id,s,2.34,s/2.34,"clear");
        for(const [l,w] of [[dx,dz],[-dx,dz],[dx,-dz],[-dx,-dz],[0,0]]){
          const {x,z}=deckPoint(ship,l,w,0);
          if(isOnOpenWorldLand(x,z).land||overlapsChart(x,z)||
            (x>=-62&&x<60&&z<56&&beachHeight(x,z)>-1.486)){
            if(problems.length<3)problems.push({id,x,z});
          }
        }
      }
    }
    expect(problems).toEqual([]);
  });

  it.each(["clear","typhoon"])("has clearance at the bow, beam and stern in %s",weather=>{
    let closest=Infinity,peak=0,turn=0;
    const ship=hull(0,0);
    for(let j=0;j<=sailingTimes.cycle*30;j++){
      const t=j/30;
      const {x:oldX,z:oldZ,yaw}=ship;
      trawlerPosition(ship,t,t,weather);
      if(j>0){
        peak=Math.max(peak,30*Math.hypot(ship.x-oldX,ship.z-oldZ));
        const a=ship.yaw-yaw;
        turn=Math.max(turn,30*Math.abs(Math.atan2(Math.sin(a),Math.cos(a))));
      }
      for(const [u,v] of [[0,4.15],[.96,-4.02],[-.96,-4.02],[1.28,2.46],[-1.28,2.46],[1.24,-2.41],[-1.24,-2.41]]){
        const {x,y,z}=deckPoint(ship,u,v,0);
        closest=Math.min(closest,y-beachHeight(x,z));
        if(onFishingPier(x,z)||z<41||(z<48.55&&x<-39.35)||x< -62.84||z>76.9)
          throw Error("quay contact at "+t);
      }
    }
    expect(peak).toBeLessThan(4.2);
    expect(turn).toBeLessThan(1.4);
    expect(closest).toBeGreaterThan(2.5);
    expect(ship.x).toBeCloseTo(TRAWLER.x,4);
    expect(ship.z).toBeCloseTo(TRAWLER.z,4);
  });

  it.each([16/9,9/16,390/844])("keeps catch and receiver clear of the wheelhouse at aspect %f",aspect=>{
    const camera=new THREE.PerspectiveCamera(aspect<1?58:46,aspect,.14,2200);
    const target=new THREE.Vector3();
    const wheelhouse=new THREE.Box3(
      new THREE.Vector3(TRAWLER.x-.974,0,TRAWLER.z+.218),
      new THREE.Vector3(TRAWLER.x+.974,2.39,TRAWLER.z+2.57));
    const frame=[];
    for(const side of [-1,1]){
      const peak=new THREE.Vector3(TRAWLER.x+side*.773,2.89,TRAWLER.z-3.689);
      for(const z of [-3.728,-2.315]){
        frame.push([new THREE.Vector3(TRAWLER.x+side*.95,.094,TRAWLER.z+z),peak]);
      }
    }
    for(let t=117.5;t<=127.71;t+=.125){
      fishingTrip.elapsed=t;
      tourFrame("quay",t,"clear",aspect<1,camera.position,target,resetLens(),aspect);
      camera.lookAt(target);
      camera.updateMatrixWorld();
      const swing=THREE.MathUtils.smoothstep(t,120.8,124.83);
      const z=THREE.MathUtils.lerp(TRAWLER.z-2.135,46.849,swing);
      const x=THREE.MathUtils.lerp(TRAWLER.x+.721,FISH_PIER.x+.63,swing);
      const y=1+1.021*(THREE.MathUtils.smoothstep(t,117.37,120.8)-THREE.MathUtils.smoothstep(t,124.83,127.18));
      for(const point of [new THREE.Vector3(x,y,z),new THREE.Vector3(FISH_PIER.x+.182,1.6,46.849)]){
        const ray=new THREE.Line3(camera.position,point);
        const direction=ray.delta(new THREE.Vector3()).normalize();
        const sight=new THREE.Ray(ray.start,direction);
        for(const [base,peak] of frame){
          const between=new THREE.Vector3();
          const d2=sight.distanceSqToSegment(base,peak,between);
          if(d2<.0081&&between.distanceTo(ray.start)<ray.distance())throw Error("winch blocks transfer at "+t);
        }
        const hit=sight.intersectBox(wheelhouse,new THREE.Vector3());
        if(hit&&hit.distanceTo(ray.start)<ray.distance())throw Error("cabin blocks transfer at "+t);
        const screen=point.project(camera);
        if(Math.max(Math.abs(screen.x),Math.abs(screen.y))>.954)
          throw Error("off-screen transfer at "+t+" ("+screen.x+","+screen.y+")");
      }
    }
  });

  it("reserves one crew place and walks the resident back down the gangway",()=>{
    const agent={id:"deckhand",citizenNumber:5,traits:{},mood:78,energy:95,position:{x:0,z:0}};
    const schedule={kind:"work",venue:"fishing",title:"夜钓",startHour:8,endHour:12,id:"shift"};
    const reserved=new Set();
    const ctx={reserved,plots:[]};
    const visit=reserveVisit(agent,schedule,1,0,ctx);
    expect(visit.stop).toBe("trawler");
    reserved.add(visit.stop);
    expect(reserveVisit({...agent,id:"other"},schedule,1,0,ctx).venue).toBe("dock");
    const dest={...placeById.get(visit.stop),visit:{...visit,endsAt:140000}};
    const layout=new Walkways(),dt=1/30;
    const trip=new ResidentJourney(agent,dest,1374);
    let deviation=0,peakSpeed=0;
    const phases=new Set();
    for(let i=0;i<132/dt;i++){
      const t=i*dt;
      const last={...trip.body};
      fishingTrip.update(dt,t,"clear");
      trip.advance(agent,dest,layout,1.32,dt,t,t*1000,getGroundHeight,false);
      const p=trip.body;
      phases.add(trip.phase);
      if(i>0)peakSpeed=Math.max(peakSpeed,Math.hypot(p.x-last.x,p.y-last.y,p.z-last.z)/dt);
      if(trip.phase==="aboard"){
        const mark=deckPoint(fishingTrip.boat,.508,-1.286);
        deviation=Math.max(deviation,Math.hypot(p.x-mark.x,p.y-mark.y,p.z-mark.z));
        if(!p.deck)throw Error("missing hull orientation");
      }
    }
    expect([...phases]).toEqual(["boarding","aboard","disembark","rest"]);
    expect(deviation).toBeLessThan(.001);
    expect(peakSpeed).toBeLessThan(6);
    expect(trip.body.y).toBeCloseTo(FISH_PIER.deck);
    expect(trip.body.vehicleId).toBeUndefined();
    expect(fishingTrip.guest).toBeUndefined();
    trip.dispose();
  });

  it("cancels a departure when a storm warning arrives during preparation",()=>{
    fishingTrip.update(7,7,"clear");
    fishingTrip.update(.05,7.05,"typhoon");
    expect(fishingTrip.board("second")).toBe(false);
    expect(fishingTrip.weatherHold).toBe(true);
    expect(fishingTrip.ops.gangway).toBe(1);
    expect(fishingTrip.elapsed).toBe(0);
    fishingTrip.update(.05,8,"clear");
    expect(fishingTrip.board("first")).toBe(true);
    expect(fishingTrip.board("second")).toBe(false);
    fishingTrip.elapsed=62;
    fishingTrip.update(.05,89,"typhoon");
    expect(fishingTrip.elapsed).toBeGreaterThan(62);
  });
});

describe("sea life",()=>{
  it("keeps the centreline at constant length through each stroke and dive",()=>{
    const joints=whaleBones();
    const p=new THREE.Vector3(),prior=new THREE.Vector3();
    let error=0,surfaced=false,sounded=false;
    for(let i=0;i<34*36;i++){
      const t=i/36;
      const {phase,y}=podPosition(t,0,"clear");
      swimStroke(joints,t,phase);
      for(let j=0;j<joints.length;j++){
        p.set(0,0,(j-16)*.5).applyMatrix4(joints[j]);
        if(j)error=Math.max(error,Math.abs(prior.distanceTo(p)-.5));
        prior.copy(p);
        if(j===2&&y+p.y>-.39)surfaced=true;
        if(j===16&&y+p.y< -8.7)sounded=true;
      }
    }
    expect(error).toBeLessThan(.012);
    expect(surfaced&&sounded).toBe(true);
  });
  it("keeps both blowholes above the surface at exhalation and off land",()=>{
    for(const idx of [0,1]){
      for(let t=0;t<156;t+=.47){
        const {x,z}=podPosition(t,idx,"clear");
        if(overlapsChart(x,z)||isOnOpenWorldLand(x,z).land)throw Error("stranded whale");
      }
      for(let lap=0;lap<10;lap++){
        const t=lap*34+BLOW_AT-5.5+11.5*idx;
        const {x,y,z,yaw,phase,size}=podPosition(t,idx,"clear");
        const joints=whaleBones();
        swimStroke(joints,t,phase);
        const p=new THREE.Vector3(0,1.381,2.72).applyMatrix4(joints[21]).multiplyScalar(size)
          .applyAxisAngle(new THREE.Vector3(0,1,0),yaw);
        expect(y+p.y).toBeGreaterThan(-.7+getOceanWaveHeight(x+p.x,z+p.z,t,"clear"));
      }
    }
  });
  it("builds finite, indexed surfaces for each species",()=>{
    for(const geometry of [whaleGeometry(),...species.map((_,i)=>fishGeometry(i))]){
      for(const a of Object.values(geometry.attributes))expect(a.array.every(Number.isFinite)).toBe(true);
      expect(geometry.index.count%3).toBe(0);
      expect(geometry.index.array.every(v=>v<geometry.attributes.position.count)).toBe(true);
      geometry.dispose();
    }
  });
  it("shoals avoid the sea floor, accelerate near the viewer, and stay in their habitat",()=>{
    let closest=Infinity,speed=0,alarm=0;
    for(const school of gardens){
      const swarm=new Shoal(school,10,0);
      const p=swarm.members[0],viewer=new THREE.Vector3(p.x+.1,p.y,p.z);
      for(let i=0;i<60*30;i++){
        const prior=[p.x,p.y,p.z];
        swarm.advance(1/30,viewer);
        speed=Math.max(speed,30*Math.hypot(p.x-prior[0],p.y-prior[1],p.z-prior[2]));
        for(const b of swarm.members){
          closest=Math.min(closest,b.y-reefFloor(b.x,b.z),-.7-b.y);
          if(Math.hypot(b.x-school.x,b.z-school.z)>10)throw Error("lost shoal");
          alarm=Math.max(alarm,b.alarm);
        }
      }
    }
    expect(closest).toBeGreaterThan(.04);
    expect(speed).toBeLessThan(3.7);
    expect(alarm).toBeGreaterThan(.75);
  });
});
