import {dailyBodies as residentModels} from "../src/scene/anime/casting";
import {wardrobe,inheritAppearance} from "@eden/shared";
import {lowerLip} from "../src/scene/drink";
import {readFileSync} from "node:fs";
import {describe, beforeAll, expect, it} from "vitest";
import * as THREE from "three";
import {GLTFLoader} from "three/examples/jsm/loaders/GLTFLoader.js";
import {MeshoptDecoder} from "three/examples/jsm/libs/meshopt_decoder.module.js";
import {createGait} from "../src/scene/residentMotion";
import {lipRadius,lipHeight,positionCup} from "../src/scene/drink";
import {eyeFrame,conversation} from "../src/scene/eyeContact";

const V=THREE.Vector3;
const models=new Map();
describe("illustrated rig and contact data",()=>{
  beforeAll(async()=>{
    const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
    for(const model of residentModels){
      const b=readFileSync(new URL("../public/anime/"+model+".glb",import.meta.url));
      const {scene}=await loader.parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),"");
      models.set(model,scene);
    }
  });
  it("tracks the other moving seat without passing local boat positions into street traffic",()=>{
    const [left,right]=conversation();
    const a={center:new V(-301,1.9,16)},b={center:new V(-302,1.894,16.2)};
    expect(left(a)).toBeUndefined();
    expect(right(b)).toBe(a.center);
    b.center.z+=.43;
    expect(left(a)).toEqual(new V(-302,1.894,16.63));
    right();
    expect(left(a)).toBeUndefined();
  });

  it("keeps the rim on the fitted lower lip while looking at either companion",()=>{
    const rim=new V(0,lipHeight,-lipRadius);
    const p=new V(),q=new V(),finger=new V();
    const table=new THREE.Group(),cup=new THREE.Group();
    table.position.set(-3,12,5);
    table.rotation.set(.045,2.541,-.06);
    table.add(cup);
    const a={traits:{appearance:wardrobe(12,"journal","#123456","#445566")}};
    const b={traits:{appearance:wardrobe(37,"atlas","#333333","#223355")}};
    const child=inheritAppearance(a,b,32,2);
    for(const [i,id] of [...residentModels,"artist"].entries()){
      const root=models.get(id),mesh=root.getObjectByName("Citizen");
      table.add(root);
      const original=mesh.geometry;
      const look=i===residentModels.length?child:wardrobe((i+734)*26759,id,"#004455","#445566");
      const head=mesh.skeleton.getBoneByName("Head");
      head.scale.set(look.headWidth,look.headHeight,1);
      root.scale.set(look.width,look.height,.96+((look.seed>>>15)%14)*.006);
      const hand=mesh.skeleton.getBoneByName("RightHandMiddle1");
      const fingers=["Index","Middle","Ring","Pinky"].map(k=>mesh.skeleton.getBoneByName("RightHand"+k+"3"));
      const speech={value:0};
      const gait=createGait(mesh,look.seed,speech);
      const duration=8.07+((look.seed>>>6)%71)*.01;
      let max=0,clearance=1,samples=0;
      for(const angle of [0,-.64,.68]){
        for(let step=0;step<=76;step++){
          const time=27*duration+1.287+step/36-(look.seed%311)*.47;
          gait(time,1/36,0,"meal",false,angle,{sitting:1,seatHeight:.467,speaking:.64});
          if(gait.pose.sip<.999)continue;
          samples++;
          table.updateMatrixWorld(true);
          p.copy(lowerLip()).applyMatrix4(head.matrixWorld);
          positionCup(cup,hand,gait.pose.sip);
          max=Math.max(max,cup.localToWorld(q.copy(rim)).distanceTo(p));
          for(const bone of fingers){
            cup.worldToLocal(bone.getWorldPosition(finger));
            clearance=Math.min(clearance,Math.hypot(finger.x,finger.z));
          }
          if(speech.value>.003)throw Error("Speaking while sipping");
        }
      }
      expect(samples,id).toBeGreaterThan(69);
      expect(cup.rotation.x,id).toBeLessThan(0);
      expect(max,id).toBeLessThan(.001);
      expect(clearance,id).toBeGreaterThan(.046);
      if(mesh.geometry!==original)mesh.geometry.dispose();
      mesh.geometry=original;
      head.scale.setScalar(1);
      root.scale.setScalar(1);
      table.remove(root);
    }
  });
});
