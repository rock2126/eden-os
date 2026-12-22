import {readFileSync} from "node:fs";
import {expect,it} from "vitest";
import {PerspectiveCamera,Texture,Vector3} from "three";
import {GLTFLoader} from "three/examples/jsm/loaders/GLTFLoader.js";
import {MeshoptDecoder} from "three/examples/jsm/libs/meshopt_decoder.module.js";
import {wardrobe} from "@eden/shared";
import {figure} from "../src/scene/anime/actors";
import {illustration} from "../src/scene/anime/casting";
import {atlasNames,palette} from "../src/scene/anime/pigment";
import {trawlerWheel} from "../src/scene/steering";
import {FishingTrip,deckPoint,fishingTrip,operations,sailingTimes} from "../src/scene/seamanship";
import {liveFrame} from "../src/scene/sights";

it("keeps the standing skipper's hands in contact with the wheel at both locks",async()=>{
  const file=readFileSync(new URL("../public/anime/fern.glb",import.meta.url));
  const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const {scene}=await loader.parseAsync(file.buffer.slice(file.byteOffset,file.byteOffset+file.byteLength),"");
  const look=wardrobe(2461,"harbor","#327880","#e2e0cb");
  const art=palette(atlasNames.map(()=>new Texture()));
  const rig=figure(scene,art,look,illustration(look,undefined,undefined,"pilot"),"fern",undefined,"pilot");
  const p=new Vector3(),xAxis=new Vector3(1,0,0);
  const {height,depth,tilt,tube,radius}=trawlerWheel;
  const centre=new Vector3(0,height,depth);
  try{
    for(const d2 of [4,64]){
      rig.animate(d2,0,0,0);
      const {skinIndex}=rig.body.geometry.attributes;
      const hands=[];
      for(let i=0;i<skinIndex.count;i++){
        const bone=rig.body.skeleton.bones[skinIndex.getX(i)].name;
        if(bone.includes("Hand"))hands.push([i,bone.startsWith("Left")?0:1]);
      }
      for(const steering of [-.68,-.39,0,.39,.68]){
        for(let i=0;i<6;i++)rig.gait(i*.16,.16,0,"helm",false,undefined,{steering,looking:-.43*steering});
        rig.root.updateMatrixWorld(true);
        const gap=[Infinity,Infinity];
        for(const [i,hand] of hands){
          rig.body.getVertexPosition(i,p).applyMatrix4(rig.body.matrixWorld);
          p.sub(centre).applyAxisAngle(xAxis,-tilt);
          const distance=Math.hypot(Math.hypot(p.x,p.y)-radius,p.z)-tube;
          gap[hand]=Math.min(gap[hand],distance);
        }
        for(const d of gap)expect(Math.abs(d)).toBeLessThan(.004);
      }
    }
  }finally{rig.dispose();art.dispose()}
});

it("checks the running lines with the net stowed before signalling the dock",()=>{
  expect(operations(3)).toMatchObject({handling:1,watch:"haul",deploy:0,down:0});
  expect(operations(10)).toMatchObject({handling:0,watch:"signal",gangway:1});
  expect(operations(20).gangway).toBe(0);
  expect(operations(70)).toMatchObject({handling:1,watch:"haul",deploy:1});
  const trip=new FishingTrip();
  let maxTurn=0,maxChange=0;
  for(let i=0;i<sailingTimes.cycle*30;i++){
    const last=trip.helm;
    trip.update(1/30,i/30,"clear");
    maxTurn=Math.max(maxTurn,Math.abs(trip.helm));
    maxChange=Math.max(maxChange,Math.abs(trip.helm-last));
  }
  expect(maxTurn).toBeGreaterThan(.3);
  expect(maxChange).toBeLessThan(.1);
  expect(trip.helm).toBeCloseTo(0,4);
});

it.each([390/844,16/9])("tracks the crew and deployed net at aspect %f",aspect=>{
  const camera=new PerspectiveCamera(aspect<1?58:46,aspect,.095,2200);
  const aim=new Vector3();
  let edge=0,outer=0;
  try{
    for(let i=0;i<sailingTimes.cycle*6;i++){
      const t=i/6;
      fishingTrip.elapsed=t;
      fishingTrip.update(0,t,"clear");
      const {boat,ops}=fishingTrip;
      liveFrame("fishing",t,"clear",false,aspect,camera.position,aim,{});
      camera.lookAt(aim);
      camera.updateMatrixWorld();
      const check=(u,v,h)=>{
        const p=deckPoint(boat,u,v,h);
        const ndc=new Vector3(p.x,p.y,p.z).project(camera);
        edge=Math.max(edge,Math.abs(ndc.x),Math.abs(ndc.y));
      };
      check(-.37,-1.877,2.46);
      if(ops.deploy>.05)check(0,-3.24-1.486*ops.deploy-6.315*ops.down,1.255-3.8*ops.down);
      else check(0,.91,2.34);
      outer=Math.max(outer,camera.position.z);
    }
  }finally{fishingTrip.reset()}
  expect(edge).toBeLessThan(.96);
  expect(outer,"camera enters the container stacks").toBeLessThan(78);
});
