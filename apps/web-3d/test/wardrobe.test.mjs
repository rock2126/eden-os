import {bench,clayRadius,pinDepth,rollingHeight,taskAt,tables} from "../src/scene/station";
import {measureHead} from "../src/scene/headgear";
import {apronPattern} from "../src/scene/apron";
import {homeKeys,labKeys} from "../src/scene/keyboard";
import {readFileSync} from "node:fs";
import {describe, beforeAll, expect, it} from "vitest";
import * as THREE from "three";
import {GLTFLoader} from "three/examples/jsm/loaders/GLTFLoader.js";
import {MeshoptDecoder} from "three/examples/jsm/libs/meshopt_decoder.module.js";
import {residentModels,wardrobe} from "@eden/shared";
import {createGait} from "../src/scene/residentMotion";
import {faceOf} from "../src/scene/facialShape";
import {pillowContact,pillowHeight,pillowCenter} from "../src/scene/pillowContact";
import {fitCloth} from "../src/scene/secondCut";
import {currentDress,dressFor} from "../src/scene/duty";
import {portraitFrame,PortraitTracker} from "../src/scene/portraitCamera";

const binary=path=>{
  const b=readFileSync(new URL("../public/"+path,import.meta.url));
  return b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength);
};
const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  .register(()=>({name:"node",loadMaterial:async()=>new THREE.MeshStandardMaterial()}));
const models=new Map();
const V=THREE.Vector3;
describe("dressing and resting at home",()=>{
  beforeAll(async()=>{
    for(const model of residentModels){
      const {scene}=await loader.parseAsync(binary("residents/"+model+".glb"),"");
      models.set(model,scene);
    }
  },30000);

  it("fits each second outfit to the same face and skeleton, with complete triangle and weight streams",()=>{
    for(const [model,root] of models){
      const mesh=root.getObjectByName("Citizen");
      const base=mesh.geometry;
      const data=binary("materials/wardrobe/fit/"+model+".bin");
      expect(data.byteLength).toBeLessThan(188000);
      const {geo}=fitCloth(base,data);
      const {position,skinIndex,skinWeight,uv}=geo.attributes;
      expect(faceOf(geo).frame.equals(faceOf(base).frame),model).toBe(true);
      const used=new Set(geo.index.array);
      let bad=0,cloth=0,weightError=0;
      for(const v of used){
        if(v>=position.count)bad++;
        if(uv.getX(v)>.5&&uv.getY(v)<2/3)cloth++;
        if(v<base.attributes.position.count)continue;
        let sum=0;
        for(let k=0;k<4;k++){
          if(skinIndex.getComponent(v,k)>=mesh.skeleton.bones.length)bad++;
          sum+=skinWeight.getComponent(v,k);
        }
        weightError=Math.max(weightError,Math.abs(1-sum));
      }
      expect(bad,model).toBe(0);
      expect(used.has(faceOf(base).eyeIndex),model).toBe(true);
      expect(weightError,model).toBeLessThan(1e-5);
      expect(cloth,model).toBeGreaterThan(2000);
      expect(geo.index.count%3).toBe(0);
      geo.dispose();
    }
    const mismatch=binary("materials/wardrobe/fit/student.bin");
    expect(()=>fitCloth(models.get("journal").getObjectByName("Citizen").geometry,mismatch)).toThrow();
  });

  it("rests the skinned skull on the compressed pillow throughout a breath in both room layouts",()=>{
    const p=new V();
    const parent=new THREE.Group(),cot=new THREE.Group();
    parent.add(cot);
    parent.position.set(-29,15,12);
    parent.rotation.y=Math.PI;
    for(const [i,model] of residentModels.entries()){
      const root=models.get(model),mesh=root.getObjectByName("Citizen");
      const look=wardrobe((i+734)*26759,model,"#004455","#445566");
      cot.add(root);
      const head=mesh.skeleton.getBoneByName("Head"),hips=mesh.skeleton.getBoneByName("Hips");
      head.scale.set(look.headWidth,look.headHeight,1);
      root.scale.set(look.width,look.height,.96+((look.seed>>>15)%14)*.006);
      const gait=createGait(mesh,look.seed,{value:0});
      const fit=pillowContact(mesh);
      const {frame}=faceOf(mesh.geometry);
      const {position,uv}=mesh.geometry.attributes;
      const sample=[];
      for(let i=0;i<position.count;i++){
        if(uv.getX(i)<.5&&uv.getY(i)<2/3&&position.getY(i)>frame.y-1.73*frame.w&&
          position.getZ(i)<frame.z-1.01*frame.w)sample.push(i);
      }
      for(const hotel of [false,true]){
        const height=hotel?.517:.506;
        const body={x:0,y:0,z:0,yaw:0,lying:1,sitting:0,seatHeight:height};
        let error=0;
        for(let k=0;k<9;k++){
          gait(.6*k,.6,0,"sleep",false,undefined,body);
          cot.rotation.x=-Math.PI/2;
          cot.position.set(0,height+.142,hips.position.y*look.height-(hotel?.065:0));
          parent.updateMatrixWorld(true);
          fit(parent.matrixWorld,height,hotel,1);
          parent.updateMatrixWorld(true);
          const space=new THREE.Matrix4().copy(parent.matrixWorld).invert().multiply(mesh.matrixWorld);
          let gap=1;
          for(const j of sample){
            mesh.getVertexPosition(j,p);
            p.applyMatrix4(space);
            gap=Math.min(gap,p.y-height-pillowHeight(p.x,p.z+pillowCenter(hotel),1,1));
          }
          error=Math.max(error,Math.abs(gap));
        }
        expect(error,model).toBeLessThan(.004);
      }
      root.removeFromParent();
    }
  },15000);

  it("presses keys with both sets of fingertips above the desk on each skeleton",()=>{
    const point=new V();
    for(const [i,model] of residentModels.entries()){
      const root=models.get(model);
      const mesh=root.getObjectByName("Citizen");
      const {skinIndex,uv}=mesh.geometry.attributes;
      const names=mesh.skeleton.bones.map(b=>b.name);
      const fingers=[[],[]];
      for(let j=0;j<skinIndex.count;j++){
        if(uv.getX(j)>.5||uv.getY(j)>2/3)continue;
        const name=names[skinIndex.getX(j)];
        if(!/Hand(Index|Middle|Ring|Pinky|Thumb)3$/.test(name))continue;
        fingers[name.startsWith("Left")?0:1].push({index:j,thumb:name.includes("Thumb")});
      }
      const look=wardrobe((i+734)*26759,model,"#002233","#224433");
      root.scale.set(look.width,look.height,.96+((look.seed>>>15)%14)*.006);
      const gait=createGait(mesh,look.seed);
      for(const [seatId,seatHeight,keys] of [["home/1",.46,homeKeys],["desk0",.522,labKeys]]){
        const body={sitting:1,x:0,y:0,z:0,yaw:0,seatId,seatHeight};
        const contact=[1,1],lift=[0,0];
        let through=0,edge=0;
        for(let n=-4;n<=27;n++){
          gait(n/16,.25,0,"computer",false,undefined,body);
          if(n<0)continue;
          root.updateMatrixWorld(true);
          for(let k=0;k<2;k++){
            let lowest=1;
            for(const {index,thumb} of fingers[k]){
              mesh.getVertexPosition(index,point).applyMatrix4(mesh.matrixWorld);
              const gap=point.y-keys.height;
              through=Math.min(through,gap);
              if(thumb)continue;
              lowest=Math.min(lowest,gap);
              if(gap<.001)edge=Math.max(edge,Math.abs(point.x)-.163,Math.abs(point.z-keys.depth)-.073);
            }
            contact[k]=Math.min(contact[k],lowest);
            lift[k]=Math.max(lift[k],lowest);
          }
        }
        expect(through,model).toBeGreaterThan(-.002);
        expect(Math.max(...contact),model).toBeLessThan(.002);
        expect(Math.min(...lift),model).toBeGreaterThan(.0015);
        expect(edge,model).toBeLessThan(.003);
      }
    }
  },12000);

  it("drapes the work apron over a second shirt and fits glasses above the bridge of each nose",()=>{
    for(const [model,root] of models){
      const body=root.getObjectByName("Citizen");
      const size=measureHead(body,body.skeleton.getBoneByName("Head"));
      expect(size.nose,model).toBeGreaterThan(0);
      expect(size.crown,model).toBeGreaterThan(.098);
      expect(size.ear,model).toBeGreaterThan(.07);
      const {geo}=fitCloth(body.geometry,binary("materials/wardrobe/fit/"+model+".bin"));
      const apron=apronPattern(body,geo);
      const {position,skinWeight,skinIndex}=apron.attributes;
      let error=0;
      for(let i=0;i<position.count;i++){
        let sum=0;
        for(let j=0;j<4;j++){
          sum+=skinWeight.getComponent(i,j);
          if(!body.skeleton.bones[skinIndex.getComponent(i,j)])throw Error(model+" missing apron joint");
        }
        error=Math.max(error,Math.abs(sum-1));
      }
      expect(error,model).toBeLessThan(1e-6);
      apron.computeBoundingBox();
      expect(apron.boundingBox.min.y,model).toBeLessThan(-.2);
      expect(apron.boundingBox.max.y,model).toBeGreaterThan(.38);
      geo.dispose();
      apron.dispose();
    }
  });

  it("keeps both hands on the roller and pot through the stroke and off the worktop",()=>{
    const point=new V();
    for(const [i,model] of residentModels.entries()){
      const root=models.get(model),mesh=root.getObjectByName("Citizen");
      const {skinIndex,uv}=mesh.geometry.attributes;
      const names=mesh.skeleton.bones.map(b=>b.name);
      const fingers=[[],[]];
      for(let j=0;j<skinIndex.count;j++){
        if(uv.getX(j)>.5||uv.getY(j)>2/3)continue;
        const name=names[skinIndex.getX(j)];
        if(!name.includes("Hand"))continue;
        fingers[name.startsWith("Left")?0:1].push(j);
      }
      const look=wardrobe((i+734)*26759,model,"#002233","#224433");
      root.scale.set(look.width,look.height,.96+((look.seed>>>15)%14)*.006);
      const gait=createGait(mesh,look.seed);
      for(const task of ["pour","roll","throw","polish"]){
        const state={x:0,y:0,z:0,yaw:Math.PI,task};
        let maxError=0,above=1;
        for(let k=-12;k<14;k++){
          gait(k*.14,.15,0,"craft",false,undefined,state);
          if(k<0)continue;
          const {t}=gait.pose;
          root.updateMatrixWorld(true);
          for(const hand of fingers){
            let gap=Infinity;
            for(const j of hand){
              mesh.getVertexPosition(j,point).applyMatrix4(mesh.matrixWorld);
              const {x,y,z}=point;
              above=Math.min(above,y-bench);
              if(task==="roll"){
                const radius=Math.abs(x)<.14?.036:.016;
                gap=Math.min(gap,Math.hypot(y-rollingHeight,z-pinDepth(t))-radius);
              }else if(task==="throw"&&y<bench+.151){
                gap=Math.min(gap,Math.hypot(x,z-.401)-clayRadius(y-bench));
              }
            }
            if(task==="roll"||task==="throw")maxError=Math.max(maxError,Math.abs(gap));
          }
        }
        expect(above,model+" "+task).toBeGreaterThan(-.001);
        expect(maxError,model+" "+task).toBeLessThan(.004);
      }
    }
  },20000);

  it("selects the current service at a reserved station",()=>{
    const visit=venue=>({kind:"craft",venue,title:"加工",stop:tables.find(p=>p.venue===venue).id});
    expect(taskAt(visit("cafe"),"bar")).toBe("pour");
    expect(taskAt(visit("cafe"),"kitchen")).toBe("roll");
    expect(taskAt(visit("market"),"workshop")).toBe("throw");
    expect(taskAt({...visit("market"),title:"修理木柜"},"workshop")).toBe("polish");
    expect(taskAt({...visit("market"),kind:"shop"},"workshop")).toBeUndefined();
    expect(taskAt({...visit("cafe"),stop:"home/24"},"kitchen")).toBeUndefined();
  });
  it("matches the current activity and chosen service, keeping off-duty clothing",()=>{
    const chef={profession:"chef",service:"咖啡烘焙与手冲"};
    expect(dressFor({kind:"work",venue:"cafe"},chef)).toBe("bar");
    expect(dressFor({kind:"work",venue:"lounge"},{profession:"临床护士"})).toBe("medical");
    expect(dressFor({kind:"read",venue:"plaza"},{profession:"纪录片摄影"})).toBe("press");
    expect(dressFor({kind:"work",venue:"lab"},{profession:"海水淡化研究员"})).toBe("everyday");
    expect(dressFor({kind:"meet",venue:"cafe"},chef)).toBe("everyday");
    expect(dressFor({kind:"meal",venue:"home"},chef)).toBe("knit");
    expect(currentDress("knit","idle",{inHall:true,apartment:102})).toBe("everyday");
    expect(currentDress("knit","idle",{seatId:"hotel/luna/sleep/-1"})).toBe("knit");
    expect(currentDress("kitchen","idle",{lying:.9})).toBe("knit");
  });

  it("keeps the eye line in the unobscured rectangle while turning and lying down",()=>{
    const camera=new THREE.PerspectiveCamera(),tracker=new PortraitTracker();
    const center=new V(1,1.63,-4),up=new V(),forward=new V();
    const body={x:1,y:0,z:-4,eyeFrame:{center,forward,up}};
    for(const [w,h,top] of [[320,780,95],[390,844,102],[1440,900,63],[890,802,72]]){
      for(const clean of [false,true]){
        const frame=portraitFrame(w,h,top,clean);
        for(let i=0;i<=120;i++){
          body.lying=i/120;
          const angle=-body.lying*Math.PI/2;
          forward.set(0,-Math.sin(angle),Math.cos(angle));
          up.set(0,Math.cos(angle),Math.sin(angle));
          const shot=tracker.update("subject",body,{walls:[]},frame,i/60,1/60);
          camera.position.copy(tracker.position);
          camera.quaternion.copy(tracker.orientation);
          camera.fov=shot.fov;
          camera.aspect=w/h;
          camera.updateProjectionMatrix();
          camera.updateMatrixWorld(true);
          const pixel=center.clone().project(camera);
          const px=(1+pixel.x)*w/2,py=(1-pixel.y)*h/2;
          expect(px).toBeGreaterThan(52);
          expect(px).toBeLessThan(w-(!clean&&w>820?398:0)-52);
          expect(py).toBeGreaterThan((clean?0:top)+56);
          expect(py).toBeLessThan(h*(!clean&&w<=820?.54:1)-56);
          expect(shot.depth).toBeGreaterThan(.34);
        }
      }
    }
  });
});
