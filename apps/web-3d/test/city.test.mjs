import {fitCuffs} from "../src/scene/footPlant";
import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { BUILDABLE_LOTS,residentModels, wardrobe, WORLD_DISTRICTS } from "@eden/shared";
import { citizenCode,matchesCitizenCode,siblingsOf } from "../src/residents";
import { blinkAt,eyeLevel,faceOf,inheritFace } from "../src/scene/facialShape";
import { activityFor, createGait, strideAt } from "../src/scene/residentMotion";
import {findView,followFrame} from "../src/scene/followCamera";
import { unobstructed,distance,makePose,Walkways, residentDestinations,takeStep } from "../src/scene/pedestrians";
import { inStreet } from "../src/scene/streetLayout";
import { lanes } from "../src/scene/routes";
import { ENTERABLE_INTERIORS, getGroundHeight, resolveHorizontalCollision } from "../src/scene/worldPhysics";

function shoesOf(mesh,name){
  const {position,uv,skinIndex}=mesh.geometry.attributes;
  return ["LeftFoot","RightFoot"].map(label=>{
    const bone=mesh.skeleton.getBoneByName(label);
    const id=mesh.skeleton.bones.indexOf(bone);
    const inv=new THREE.Matrix4().multiplyMatrices(mesh.skeleton.boneInverses[id],mesh.bindMatrix);
    const sole=[];
    for(let i=0;i<position.count;i++){
      if(skinIndex.getX(i)!==id||uv.getX(i)<.5||uv.getX(i)>.75||uv.getY(i)<2/3)continue;
      const v=new THREE.Vector3().fromBufferAttribute(position,i).applyMatrix4(inv);
      if(v.y<-.008)sole.push(v);
    }
    expect(sole.length,name).toBeGreaterThan(4);
    return {bone,sole};
  });
}

describe("street-level identity and animation",()=>{
  it("looks up the public number with or without a generation prefix",()=>{
    const id=citizenCode({generation:2,citizenNumber:29});
    expect(id).toBe("E02-0029");
    for(const q of ["29","#0029","E02-0029","e020029","e02 0029"])expect(matchesCitizenCode(id,q)).toBe(true);
    expect(matchesCitizenCode(id,"E01-0029")).toBe(false);
    expect(matchesCitizenCode("E03-10001","10001")).toBe(true);
  });
  it("drives movement from the activity instead of a permanent character class",()=>{
    for(const [text,mode] of [["市场买菜","carry"],["播种浇水","tend"],["修理机械表","craft"],["与邻居会面","talk"],["在码头阅读","read"]])
      expect(activityFor("active",text)).toBe(mode);
    expect(activityFor("hibernated","阅读")).toBe("rest");
  });
  it("compares only children of the same pair, in either order",()=>{
    const base={id:"29",parentAId:"a",parentBId:"b"};
    const other={id:"30",parentAId:"b",parentBId:"a"};
    const residents=[base,{id:"31",parentAId:"a",parentBId:"c"},other,{id:"a"},{id:"b"}];
    expect(siblingsOf(base,residents)).toEqual([other]);
    expect(siblingsOf(other,residents)).toEqual([base]);
    expect(siblingsOf({id:"a"},residents)).toEqual([]);
  });
  it("plants the supporting foot as the hips move forward and lifts the foot on swing",()=>{
    for(const speed of [.86,1.33,2.58]){
      const a=strideAt(.12,speed,.85),b=strideAt(.28,speed,.85);
      expect(b.z-a.z+.16*a.distance).toBeCloseTo(0,8);
      expect(strideAt(.765,speed,.85).y).toBeGreaterThan(.075);
      expect(strideAt(0,speed,.85).z).toBeCloseTo(strideAt(1,speed,.85).z,6);
    }
    expect(blinkAt(.07,0)).toBeGreaterThan(.95);
    expect(blinkAt(.72,0)).toBe(0);
  });
});

describe("resident assets",()=>{
  const models=new Map();
  // Decode the shipped binary GLBs with the application's meshopt decoder.
  // Browser-only WebP upload is the only loader step stubbed for Node.
  beforeAll(async()=>{
    const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
      .register(()=>({name:"headless",loadMaterial:async()=>new THREE.MeshStandardMaterial()}));
    for(const name of residentModels){
      const path=new URL("../public/residents/"+name+".glb",import.meta.url);
      const bytes=readFileSync(path);
      const {scene}=await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),"");
      models.set(name,scene);
    }
  },30000);
  it("fits the view to the eye geometry of every body and respects inherited height",()=>{
    for(const [name,root] of models){
      const mesh=root.getObjectByName("Citizen");
      root.updateMatrixWorld(true);
      const level=eyeLevel(mesh);
      const head=mesh.skeleton.getBoneByName("Head").getWorldPosition(new THREE.Vector3()).y;
      expect(level-head,name).toBeGreaterThan(.06);
      expect(level-head,name).toBeLessThan(.13);
      root.scale.y=1.067;
      root.updateMatrixWorld(true);
      expect(eyeLevel(mesh),name).toBeCloseTo(level*1.067,4);
      root.scale.y=1;
      root.updateMatrixWorld(true);
    }
  });
  it("has two detail levels, compatible hands, face coordinates and full walk cycles for every body",()=>{
    for(const [name,root] of models){
      const main=root.getObjectByName("Citizen"),far=root.getObjectByName("Distant");
      expect(main.skeleton.bones,name).toHaveLength(52);
      expect(far.geometry.index.count).toBeLessThan(main.geometry.index.count*.5);
      expect(faceOf(main.geometry).landmarks.size).toBeGreaterThan(1800);
      const gait=createGait(main,345);
      for(let i=0;i<48;i++){
        gait(i/24,1/24,i<24?1.3:2.41,"idle",false);
        root.updateMatrixWorld(true);
        for(const side of ["Left","Right"]){
          const foot=main.skeleton.getBoneByName(side+"Foot").matrixWorld.elements;
          expect(foot.every(Number.isFinite),name).toBe(true);
          expect(foot[13],name).toBeGreaterThan(0);
          expect(foot[13],name).toBeLessThan(.53);
        }
      }
    }
  });
  it("keeps sock tops on each calf and soles on the foot, on both resident LODs",()=>{
    const p=new THREE.Vector3(),q=new THREE.Vector3();
    for(const [name,root] of models){
      const mesh=root.getObjectByName("Citizen");
      const gait=createGait(mesh,345);
      const far=root.getObjectByName("Distant");
      fitCuffs(far);
      for(let k=0;k<3;k++)gait(1.2+k*.6,.6,0,"idle",false,undefined,
        {x:0,y:0,z:0,yaw:0,sitting:1,seatHeight:.522});
      root.updateMatrixWorld(true);
      for(const body of [mesh,far]){
        const {skinIndex,position,uv}=body.geometry.attributes;
        for(const side of ["Left","Right"]){
          const bone=s=>body.skeleton.getBoneByName(side+s);
          const foot=body.skeleton.bones.indexOf(bone("Foot"));
          const leg=body.skeleton.bones.indexOf(bone("Leg"));
          const inverse=i=>body.skeleton.boneInverses[i].clone().multiply(body.bindMatrix);
          const toFoot=inverse(foot),toLeg=inverse(leg);
          let top=0,sole=0,worst=0;
          for(let i=0;i<position.count;i++){
            if(uv.getX(i)<.5||uv.getX(i)>.75||uv.getY(i)<2/3||skinIndex.getX(i)!==foot)continue;
            p.fromBufferAttribute(position,i).applyMatrix4(toFoot);
            if(p.y>.085){
              top++;
              q.fromBufferAttribute(position,i).applyMatrix4(toLeg).applyMatrix4(bone("Leg").matrixWorld);
            }else if(p.y<-.045){
              sole++;
              q.copy(p).applyMatrix4(bone("Foot").matrixWorld);
            }else continue;
            body.getVertexPosition(i,p).applyMatrix4(body.matrixWorld);
            worst=Math.max(worst,p.distanceTo(q));
          }
          expect(top,name).toBeGreaterThan(2);
          expect(sole,name).toBeGreaterThan(2);
          expect(worst,name+" "+body.name).toBeLessThan(.001);
        }
      }
    }
  });
  it("anchors the supporting foot through each stride and limits abrupt head motion",()=>{
    const point=new THREE.Vector3();
    for(const [name,root] of models){
      const mesh=root.getObjectByName("Citizen");
      const shoes=shoesOf(mesh,name);
      const head=mesh.skeleton.getBoneByName("Head");
      const seed=241+(residentModels.indexOf(name)+1)*271627;
      const {width,height}=wardrobe(seed,name,"#334455","#889977");
      root.scale.set(width,height,.96+((seed>>>15)%14)*.006);
      const gait=createGait(mesh,seed);
      const speed=1.12+.01*(seed%41),dt=1/120;
      const heads=[];
      const plants=shoes.map(()=>({frames:0,angle:0,z:0,steps:0}));
      let gap=0,slide=0,headStep=0;
      for(let i=0;i<480;i++){
        const z=i*speed*dt;
        root.position.set(0,0,z);
        gait(i*dt,dt,speed/height,"idle",false,undefined,{x:0,y:0,z,yaw:0});
        root.updateMatrixWorld(true);
        if(i<120)continue;
        let low=Infinity;
        for(const [k,{bone,sole}] of shoes.entries()){
          let bottom=Infinity;
          for(const v of sole)bottom=Math.min(bottom,point.copy(v).applyMatrix4(bone.matrixWorld).y);
          low=Math.min(low,bottom);
          const state=plants[k],m=bone.matrixWorld.elements;
          const angle=Math.atan2(m[6],m[5]);
          if(bottom<.002&&Math.abs(state.angle-angle)<.00032){
            if(state.frames++===0)state.z=m[14];
            if(state.frames===15)state.steps++;
            if(state.frames>=15)slide=Math.max(slide,Math.abs(state.z-m[14]));
          }else state.frames=0;
          state.angle=angle;
        }
        gap=Math.max(gap,Math.abs(low));
        heads.push(head.matrixWorld.elements[13]);
        if(heads.length>6)headStep=Math.max(headStep,Math.abs(heads[heads.length-1]-heads[heads.length-7]));
      }
      root.scale.setScalar(1);root.position.setScalar(0);root.updateMatrixWorld(true);
      expect(plants.every(p=>p.steps>=2),name).toBe(true);
      expect(gap,name).toBeLessThan(.002);
      expect(slide,name).toBeLessThan(.003);
      expect(headStep,name).toBeLessThan(.026);
    }
  },15000);
  it("rolls the supporting shoe along a compound slope for each resident",()=>{
    const floor=(x,z)=>.051*x+.094*z;
    const point=new THREE.Vector3();
    for(const [name,root] of models){
      const mesh=root.getObjectByName("Citizen");
      const shoes=shoesOf(mesh,name);
      const gait=createGait(mesh,345);
      const speed=1.34,dt=1/30;
      let error=0;
      for(let i=0;i<72;i++) {
        const z=i*dt*speed,y=floor(0,z);
        root.position.set(0,y,z);
        gait(i*dt,dt,speed,"idle",false,undefined,{x:0,y,z,yaw:0,groundAt:floor});
        root.updateMatrixWorld(true);
        if(i<22)continue;
        let clearance=Infinity;
        for(const {bone,sole} of shoes)for(const v of sole){
          point.copy(v).applyMatrix4(bone.matrixWorld);
          clearance=Math.min(clearance,point.y-floor(point.x,point.z));
        }
        error=Math.max(error,Math.abs(clearance));
      }
      root.position.set(0,0,0);
      root.updateMatrixWorld(true);
      expect(error,name).toBeLessThan(.003);
    }
  });
  it("leaves the face unobstructed when switching from a wave to a close-up",()=>{
    for(const [name,root] of models){
      const mesh=root.getObjectByName("Citizen");
      const gait=createGait(mesh,0);
      gait(0,1,0,"wave",true);
      gait(.2,1/60,0,"portrait",false);
      root.updateMatrixWorld(true);
      const head=mesh.skeleton.getBoneByName("Head");
      expect(Math.abs(head.rotation.y),name).toBeLessThan(.045);
      for(const hand of ["LeftHand","RightHand"]){
        const wrist=mesh.skeleton.getBoneByName(hand).getWorldPosition(new THREE.Vector3());
        expect(wrist.y,name).toBeLessThan(head.getWorldPosition(new THREE.Vector3()).y-.24);
      }
    }
  });
  it("blends real geometry with both parents without altering shared GLBs",()=>{
    const geo=id=>models.get(id).getObjectByName("Citizen").geometry;
    const a=geo("journal"),b=geo("student");
    const look={...wardrobe(29,"atlas","#ab4455","#667788"),blend:.62};
    for(const id of residentModels){
      const g=geo(id);
      const ref=g.attributes.position,src=ref.getY(7);
      const out=inheritFace(g,a,b,look),dst=out.attributes.position;
      expect(out===g).toBe(false);
      const mesh=models.get(id).getObjectByName("Citizen");
      const initialLevel=eyeLevel(mesh);
      mesh.geometry=out;
      expect(eyeLevel(mesh),id).toBeCloseTo(initialLevel,5);
      mesh.geometry=g;
      let changed=0,peak=0;
      for(let i=0;i<dst.count;i++){
        const d=Math.hypot(ref.getX(i)-dst.getX(i),ref.getY(i)-dst.getY(i),ref.getZ(i)-dst.getZ(i));
        if(d)changed++;
        peak=Math.max(peak,d);
      }
      expect(ref.getY(7)).toBe(src);
      expect(changed,id).toBeGreaterThan(1100);
      expect(peak,id).toBeLessThan(.04);
      out.dispose();
    }
  });
});

describe("city movement",()=>{
  const houses=[{posX:22,posZ:24},{posX:-30,posZ:22}];
  const network=new Walkways(houses);
  const locations=[...Object.values(WORLD_DISTRICTS).map(d=>d.center),
    ...ENTERABLE_INTERIORS.map(r=>({x:r.cx,z:r.cz})),{x:28,z:12},{x:30,z:7},{x:-23,z:36},
    {x:-11,z:17.8},{x:22,z:24},{x:-30,z:22}];
  it("separates residents at the same coordinates and finds unobstructed paths",()=>{
    const agents=[...locations,...locations].map(position=>({position,traits:{}}));
    const positions=residentDestinations(agents,network);
    for(const a of positions){
      expect(network.canStand(a)).toBe(true);
      expect(inStreet(a.x,a.z,.35)).toBe(false);
      for(const b of positions){
        if(a===b)continue;
        expect(distance(a,b)).toBeGreaterThan(.8);
        const route=network.route(a,b);
        expect(route.length).toBeGreaterThan(0);
        expect(route.every((pt,i)=>network.clear(i===0?a:route[i-1],pt))).toBe(true);
      }
    }
  });
  it("walks around the market and through the café entrance at different frame rates",()=>{
    const start=network.nearest({x:-24,z:-9}),end=network.nearest({x:-11,z:13.8});
    for(const fps of [20,60,90]){
      const pose=makePose(start,1.94),steps=network.route(pose,end);
      let clear=true;
      for(let i=0;i<120*fps&&steps.length;i++){
        takeStep(pose,steps,1.28,1/fps,network);
        if(!network.canStand(pose))clear=false;
      }
      expect(clear).toBe(true);
      expect(distance(pose,end)).toBeLessThan(.03);
    }
  });
  it("keeps the traffic lanes on the road and clear of buildings, benches and the raised plaza",()=>{
    const a=new THREE.Vector3(),direction=new THREE.Vector3();
    for(const lane of lanes){
      for(let i=0;i<2000;i++){
        const t=lane.length*i/2000;
        lane.at(t,a);
        lane.at(t+.12,direction).sub(a).normalize();
        if(!inStreet(a.x,a.z,.08))throw Error("Lane leaves road at "+a.toArray());
        for(const side of [-.93,.93])for(const length of [-2.4,0,2.4]){
          const x=a.x+direction.x*length+direction.z*side;
          const z=a.z+direction.z*length-direction.x*side;
          const intersects=network.solids.some(f=>x>=f.minX+.32&&x<=f.maxX-.32&&z>=f.minZ+.32&&z<=f.maxZ-.32);
          if(intersects||Math.hypot(x,z)<6.6)throw Error("Vehicle conflict at "+[x,z]);
        }
      }
    }
  });
  it("grounds walkers on farm beds, interior floors, the plaza and the sand",()=>{
    expect(getGroundHeight(26,7,[{posX:26,posZ:7}])).toBeCloseTo(.36);
    expect(getGroundHeight(-11,13.8)).toBeCloseTo(.14);
    expect(getGroundHeight(3.3,2.8)).toBeCloseTo(.3);
    expect(getGroundHeight(-19,43)).toBeLessThan(0);
  });
  it("keeps default house sites clear of the existing skyline and traffic",()=>{
    const empty=new Walkways();
    for(const site of BUILDABLE_LOTS){
      const {x,z}=site;
      for(const other of BUILDABLE_LOTS){
        if(other===site)continue;
        expect(Math.abs(other.x-x)>5.7||Math.abs(other.z-z)>5.1).toBe(true);
      }
      expect(empty.solids.some(b=>x+2.67>b.minX&&x-2.67<b.maxX&&z+2.35>b.minZ&&z-2.35<b.maxZ),String([x,z])).toBe(false);
      for(const a of [-2.67,0,2.67])for(const b of [-2.35,0,2.35])expect(inStreet(x+a,z+b),String([x,z])).toBe(false);
    }
  });
  it("keeps heads between the top bar and the inspector at every follow distance",()=>{
    for(const [w,h,fov,top] of [[390,844,58,94],[360,640,58,94],[430,932,58,144],
                                 [740,375,58,94],[767,940,46,94],[1280,720,46,65]]){
      const camera=new THREE.PerspectiveCamera(fov,w/h,.14,2200);
      for(const radius of [1.42,1.86,2.46,3.58,4.94])for(const head of [1.24,1.52,1.84]){
        const mobile=w<=820;
        const {height,aim}=followFrame(radius,head,fov,h,mobile,top);
        camera.position.set(0,height,radius);
        camera.lookAt(0,aim,0);
        camera.updateMatrixWorld();
        const project=y=>(1-new THREE.Vector3(0,y,0).project(camera).y)*.5*h;
        expect(project(head+.265)).toBeGreaterThan(top+5);
        expect(project(head-.025)).toBeLessThan(h*(mobile?.54:.85));
        expect(aim).toBeLessThan(height);
      }
    }
  });
  it("finds unobstructed views in the apartment, market and farm aisles",()=>{
    const scene=new Walkways(houses,[26,30,34].flatMap(posX=>[7,11.5,16].map(posZ=>({posX,posZ}))));
    for(const [x,z] of [[12.19,13.8],[-19.23,-8.62],[28,12],[34,8.98],[9.61,11.53]]){
      for(const mobile of [false,true])for(let i=0;i<24;i++){
        const p=makePose(scene.nearest({x,z}),Math.PI*i/12);
        const {radius,angle}=findView(p,scene,mobile);
        const at={x:p.x+radius*Math.sin(angle),z:p.z+radius*Math.cos(angle)};
        expect(unobstructed(p,at,scene.walls)).toBe(true);
        expect(unobstructed(p,at,scene.scenery)).toBe(true);
      }
    }
  });
  it("approaches the crop rows from a free aisle and faces the plants",()=>{
    const plots=[26,30,34].flatMap(posX=>[7,11.5,16].map(posZ=>({posX,posZ})));
    const farm=new Walkways(houses,plots);
    const gardeners=plots.map(b=>({position:{x:b.posX,z:b.posZ},traits:{},currentAction:"浇水照料"}));
    const poses=residentDestinations(gardeners,farm);
    for(const [i,p] of poses.entries()){
      const b=gardeners[i].position;
      expect(farm.canStand(b)).toBe(false);
      expect(farm.canStand(p)).toBe(true);
      expect(distance(b,p)).toBeGreaterThan(1.9);
      expect(distance(b,p)).toBeLessThan(2.25);
      expect(Math.cos(p.yaw)*(b.z-p.z)+Math.sin(p.yaw)*(b.x-p.x)).toBeCloseTo(distance(b,p));
      expect(farm.route({x:24,z:3.5},p).length).toBeGreaterThan(0);
    }
  });
  it("keeps each bridge landing smooth even above a registered sector",()=>{
    const islands=[{id:"pier",size:34,centerX:0,centerZ:94,elevation:.12,sectorIndex:1}];
    for (const [start,end,position] of [[-239,-53,t=>[t,18]],[40,164,t=>[6,t]]]){
      const at=t=>getGroundHeight(...position(t),[],islands);
      for(let t=start;t<end;t+=.25)expect(Math.abs(at(t+.25)-at(t))).toBeLessThan(.126);
    }
    expect(getGroundHeight(6,94,[],islands)).toBeCloseTo(.88);
    expect(getGroundHeight(-145,18)).toBeCloseTo(2.95);
  });
  it("slides along the causeway without teleporting to the mainland",()=>{
    const result=resolveHorizontalCollision(8.93,131,.32,[],[],{x:8.71,z:130.94});
    expect(result).toEqual({x:8.71,z:131,collided:true});
  });
});
