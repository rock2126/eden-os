import {attachLashes} from "../src/scene/lashes";
import {ocularCamera} from "../src/scene/ocular";
import {readFileSync} from "node:fs";
import {describe, beforeAll, expect, it} from "vitest";
import sharp from "sharp";
import * as THREE from "three";
import {GLTFLoader} from "three/examples/jsm/loaders/GLTFLoader.js";
import {MeshoptDecoder} from "three/examples/jsm/libs/meshopt_decoder.module.js";
import {residentModels,wardrobe,inheritAppearance} from "@eden/shared";
import {coastWardrobe} from "../src/scene/coastMotion";
import {combGeometry} from "../src/scene/hair";
import {hairStyle} from "../src/scene/groom";
import {faceOf,inheritFace} from "../src/scene/facialShape";
import {portraitTile} from "../src/scene/faceMaterials";
import {createGait} from "../src/scene/residentMotion";
import {lipRadius,lipHeight,positionCup} from "../src/scene/drink";
import cards from "../src/residentCards.json";
import {attachTeeth} from "../src/scene/enamel";
import {eyeFrame,conversation} from "../src/scene/eyeContact";
import {attachButtons,buttonPins} from "../src/scene/buttons";

const local=path=>readFileSync(new URL("../public/"+path,import.meta.url));
const binary=path=>{
  const b=local(path);
  return b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength);
};
const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  .register(()=>({name:"node",loadMaterial:async()=>new THREE.MeshStandardMaterial()}));
const cast=[...residentModels,...Object.keys(coastWardrobe)];
const models=new Map();
const V=THREE.Vector3;
describe("resident material and contact data",()=>{
  beforeAll(async()=>{
    for(const id of cast){
      const {scene}=await loader.parseAsync(binary((id in coastWardrobe?"visitors/":"residents/")+id+".glb"),"");
      models.set(id,scene);
    }
  },30000);

  it("includes contact, transmission and close-range fibre data for every model",()=>{
    for(const [id,scene] of models){
      for(const lod of ["Citizen","Distant"]){
        const {attributes}=scene.getObjectByName(lod).geometry;
        const field=attributes._shelter;
        expect(field.count,id).toEqual(attributes.position.count);
        expect(field.itemSize).toBe(4);
        expect(field.normalized).toBe(true);
        let skin=0,thick=0,clear=0,fold=0;
        for(let i=0;i<field.count;i++){
          const u=attributes.uv.getX(i),v=attributes.uv.getY(i);
          if(field.getX(i)<.05)clear++;
          if(field.getZ(i)>.26)fold++;
          if(u<.5&&v<2/3){
            skin++;
            if(field.getY(i)>.35)thick++;
          }else if(field.getY(i)>0)throw Error(id+" has transmission outside of skin");
        }
        expect(clear,id).toBeGreaterThan(40);
        expect(skin,id).toBeGreaterThan(200);
        expect(thick,id).toBeGreaterThan(20);
        expect(fold,id).toBeGreaterThan(12);
      }
      const hair=combGeometry(binary("materials/hair/paths/"+id+".bin"));
      expect(hair.instanceCount,id).toBeGreaterThan(600);
      for(let i=0;i<9;i++)expect(hair.getAttribute("k"+i).count).toBe(hair.instanceCount);
      hair.dispose();
    }
  });

  it("fits each resident and visitor with their own complexion at both distances",async()=>{
    const layers=new Set(cast.map(portraitTile));
    expect([...layers].sort((a,b)=>a-b)).toEqual(Array.from({length:28},(_,i)=>i));
    const atlas=sharp(local("materials/faces.webp"));
    expect(await atlas.metadata()).toMatchObject({width:7*288,height:4*288,channels:3});
    const signatures=new Set();
    for(const id of layers){
      const {data}=await atlas.clone().extract({left:id%7*288+97,top:Math.floor(id/7)*288+110,
        width:106,height:61}).raw().toBuffer({resolveWithObject:true});
      if(new Set(data).size<10)throw Error("Blank face "+id);
      signatures.add(data.toString("base64"));
      expect(await sharp(local("materials/portrait/"+id+".webp")).metadata())
        .toMatchObject({width:896,height:896,channels:3});
    }
    expect(signatures.size).toEqual(28);
    const styles=new Set(cast.map(id=>id in coastWardrobe?hairStyle(coastWardrobe[id].skin,id):hairStyle(id)));
    expect(styles.size).toBe(10);
    for(const id of styles){
      expect(await sharp(local("materials/hair/"+id+".webp")).metadata())
        .toMatchObject({width:1280,height:1280,channels:4});
    }
    for(const [id,width,height,channels] of [["textile",528,1584,3],["dermis",512,512,4]]){
      expect(await sharp(local("materials/"+id+".webp")).metadata())
        .toMatchObject({width,height,channels});
    }
  });

  it("packs eight different print masks below the four unlit fabric tiles",async()=>{
    const plates=sharp(local("materials/textile.webp"));
    const designs=new Set();
    for(let i=0;i<8;i++){
      const tile=await plates.clone().extract({
        left:i%2*264,top:528+264*Math.floor(i/2),width:264,height:264
      }).raw().toBuffer();
      let ink=0,border=0;
      for(let j=0;j<tile.length;j+=3){
        const x=j/3%264,y=Math.floor(j/792);
        if(tile[j]+tile[j+1]+tile[j+2]>0){
          ink++;
          if(x<3||y<3||x>260||y>260)border++;
        }
      }
      expect(border).toBe(0);
      expect(ink).toBeGreaterThan(1400);
      designs.add(ink);
    }
    expect(designs.size).toBe(8);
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

  it("fits both lid rims and maps the camera back into the unscaled head frame",()=>{
    const camera=new THREE.PerspectiveCamera();
    const flat=new THREE.OrthographicCamera();
    for(const [name,root] of models){
      const mesh=root.getObjectByName("Citizen"),head=mesh.skeleton.getBoneByName("Head");
      const {frame}=faceOf(mesh.geometry);
      const eyelids=attachLashes(mesh,head,frame,{value:0},new THREE.Vector4(),new THREE.Vector2());
      const {rimTop,rimBottom}=eyelids;
      const {position,lidRoot,closed}=eyelids.geometry.attributes;
      expect(lidRoot.count).toBe(position.count);
      expect(closed.count).toBe(position.count);
      // Sample within the iris on every face. At the outer corner a
      // narrower eye can be closed while the pupil is still exposed.
      for(const x of [-.08,0,.08]){
        const opening=rimTop.clone().sub(rimBottom).dot(new V(1,x,x*x));
        expect(opening,name).toBeGreaterThan(.047);
        expect(opening,name).toBeLessThan(.221);
      }
      const optics=ocularCamera(mesh,head,frame);
      const save=head.scale.clone();
      head.scale.set(.933,1.056,1);
      root.rotation.set(.19,-1.4,.077);
      root.updateMatrixWorld(true);
      const bind=mesh.skeleton.boneInverses[mesh.skeleton.bones.indexOf(head)].clone().multiply(mesh.bindMatrix);
      const point=new V(2.14,-.712,7.1);
      camera.position.copy(point).multiplyScalar(frame.w).add(new V(frame.x,frame.y,frame.z));
      camera.position.applyMatrix4(bind).applyMatrix4(head.matrixWorld);
      camera.updateMatrixWorld();
      optics.update(camera);
      expect(optics.cameraPoint.distanceTo(point),name).toBeLessThan(1e-5);
      flat.position.copy(camera.position);
      flat.quaternion.copy(head.getWorldQuaternion(new THREE.Quaternion()));
      flat.updateMatrixWorld();
      optics.update(flat);
      expect(optics.cameraPoint.z).toBeGreaterThan(9800);
      head.scale.copy(save);
      root.rotation.set(0,0,0);
      head.remove(eyelids);
      eyelids.material.dispose();
    }
  });

  it("keeps fitted eyes and teeth aligned in a rotated chair and while speaking",()=>{
    for(const [id,root] of models){
      const mesh=root.getObjectByName("Citizen"),head=mesh.skeleton.getBoneByName("Head");
      const vision=eyeFrame(mesh,head);
      const arch=attachTeeth(mesh,head);
      const speech={value:0},gait=createGait(mesh,512,speech);
      root.position.set(-2,9,-21);
      root.rotation.set(.046,1.686,-.013);
      let max=0,min=1;
      for(let i=0;i<108;i++){
        gait(i/36,1/36,0,"talk",false,.76,{sitting:1,seatHeight:.473,speaking:1});
        max=Math.max(max,speech.value);min=Math.min(min,speech.value);
        if(i%12!==0)continue;
        const {center,forward,right,spacing}=vision.update();
        const target=center.clone().addScaledVector(forward,1.18).addScaledVector(right,.137);
        const gaze=vision.lookAt(target);
        const depth=1.18+.248*spacing;
        for(const sign of [-1,1]){
          const x=sign*.5*spacing+Math.tan(gaze.x-sign*gaze.z)*depth;
          expect(x,id).toBeCloseTo(.137,5);
        }
        expect(gaze.y,id).toBeCloseTo(0,5);
        expect(vision.lookAt(center.clone().sub(forward))).toBeUndefined();
        const d=arch.getWorldPosition(new V()).distanceTo(center);
        expect(d,id).toBeGreaterThan(.042);
        expect(d,id).toBeLessThan(.102);
      }
      const moving=arch.geometry.attributes.mandible.array;
      expect(moving.some(x=>x===0)).toBe(true);
      expect(moving.some(x=>x===1)).toBe(true);
      expect(moving.some(x=>x>0&&x<1)).toBe(true);
      arch.material.dispose();
      expect(max,id).toBeGreaterThan(.84);
      expect(min,id).toBe(0);
      arch.removeFromParent();
      root.position.set(0,0,0);root.rotation.set(0,0,0);
    }
  });

  it("keeps a distinct square card for each original appearance",async()=>{
    expect(Object.keys(cards).sort()).toEqual([...residentModels].sort());
    expect(new Set(Object.values(cards)).size).toEqual(residentModels.length);
    for(const id of residentModels){
      const image=sharp(local("residents/"+id+".webp"));
      expect(await image.metadata()).toMatchObject({width:320,height:320});
      const {channels}=await image.stats();
      expect(channels[0].stdev,id).toBeGreaterThan(21);
    }
  });

  it("moves all buttons with the shirt through a reach and a turn",()=>{
    const matrix=new THREE.Matrix4();
    for(const id of ["student","journal","harbor","iris","pearl","director"]){
      const root=models.get(id),mesh=root.getObjectByName("Citizen"),gait=createGait(mesh,50);
      const buttons=attachButtons(mesh,id);
      expect(buttons.mesh.count,id).toBe(6);
      const anchor=new V(),center=new V(),point=new V();
      const pins=buttonPins(mesh.geometry,id);
      const origin=root.position.clone(),rotation=root.rotation.clone();
      for(let i=0;i<19;i++){
        // Move and yaw the parent *before* the renderer updates the
        // inverse bind. Include a jump to the first water taxi on frame 0.
        root.position.set(-457+i*.054,.8+i*.001,125+i*.036);
        root.rotation.set(.031,.337+i*.028,-.033);
        gait(i/10,.1,0,"meal",false,.66,{sitting:1,seatHeight:.465});
        buttons.update(.6);
        root.updateMatrixWorld(true);
        for(let j=0;j<buttons.mesh.count;j++){
          buttons.mesh.getMatrixAt(j,matrix);
          expect(matrix.elements.every(Number.isFinite),id).toBe(true);
          expect(matrix.determinant(),id).toBeGreaterThan(0);
          center.setFromMatrixPosition(matrix).applyMatrix4(mesh.matrixWorld);
          const {ids,weights}=pins[j];
          anchor.setScalar(0);
          ids.forEach((n,k)=>anchor.addScaledVector(mesh.getVertexPosition(n,point),weights.getComponent(k)));
          expect(center.distanceTo(anchor.applyMatrix4(mesh.matrixWorld)),id).toBeLessThan(.0011);
        }
      }
      root.position.copy(origin);root.rotation.copy(rotation);
      root.updateMatrixWorld(true);
      buttons.update(30);
      expect(buttons.mesh.visible).toBe(false);
      buttons.mesh.removeFromParent();
      buttons.mesh.dispose();
    }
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
    const source=name=>models.get(name).getObjectByName("Citizen").geometry;
    for(const [i,id] of [...residentModels,child.model].entries()){
      const root=models.get(id),mesh=root.getObjectByName("Citizen");
      table.add(root);
      const original=mesh.geometry;
      const look=i===residentModels.length?child:wardrobe((i+734)*26759,id,"#004455","#445566");
      if(look.blend)mesh.geometry=inheritFace(original,source(look.skin[0]),source(look.skin[1]),look);
      const index=faceOf(mesh.geometry).landmarks.get(29989*65536+22577);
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
          mesh.getVertexPosition(index,p).applyMatrix4(mesh.matrixWorld);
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
