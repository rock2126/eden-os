import {readFileSync} from "node:fs";
import {beforeAll,expect,it} from "vitest";
import {Group,Quaternion,Texture,Vector3} from "three";
import {GLTFLoader} from "three/examples/jsm/loaders/GLTFLoader.js";
import {MeshoptDecoder} from "three/examples/jsm/libs/meshopt_decoder.module.js";
import {residentSeed,wardrobe} from "@eden/shared";
import {figure} from "../src/scene/anime/actors";
import {illustration} from "../src/scene/anime/casting";
import {Forms} from "../src/scene/anime/forms";
import {atlasNames,palette} from "../src/scene/anime/pigment";
import {coast} from "../src/scene/anime/shore";
import {sandSeats} from "../src/scene/coastLayout";
import {coastWardrobe} from "../src/scene/coastMotion";
import {beachLife} from "../src/scene/shoreStroll";
import {bottleWidth,nozzle} from "../src/scene/suncare";

beforeAll(()=>{coast(new Forms(),new Forms(),new Forms())});

async function guest(id){
  const file=readFileSync(new URL("../public/anime/"+id+".glb",import.meta.url));
  const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const {scene}=await loader.parseAsync(file.buffer.slice(file.byteOffset,file.byteOffset+file.byteLength),"");
  const {skin,suit,trim,hair}=coastWardrobe[id];
  const look={...wardrobe(residentSeed("visitor/"+id),skin,suit,trim),hair,pattern:0,complexion:.42};
  const art=palette(atlasNames.map(()=>new Texture()));
  const rig=figure(scene,art,look,illustration(look,undefined,id),id,id);
  rig.animate(4,0,0,0); // Use the smoothed close-up geometry.
  return rig;
}

// Measure the skinned fingers in the rotating dispenser frame. The barrel
// carries a raised label and compresses across one axis during the squeeze.
function gap(p,care,c,s){
  const x=p.x-care.x,y=p.y-care.y,h=y*c-x*s;
  if(h<-.079||h>nozzle)return Infinity;
  const radius=h<.043?.0355:h<.064?.034-.016*(h-.043)/.021:h<.088?.022:.013;
  return Math.hypot((x*c+y*s)/(1-.079*care.squeeze),p.z-care.z)-radius*bottleWidth;
}

it.each(sandSeats)("checks wrist motion and dispenser contact through pickup, squeeze and release for $name",async seat=>{
  const rig=await guest(seat.name);
  const root=new Group().add(rig.root),mesh=rig.body;
  const {skinIndex}=mesh.geometry.attributes;
  const right=[],left=[];
  for(let i=0;i<skinIndex.count;i++){
    const bone=mesh.skeleton.bones[skinIndex.getX(i)].name;
    if(bone.startsWith("RightHand"))right.push({i,thumb:bone.includes("Thumb"),palm:bone==="RightHand"});
    if(bone.startsWith("LeftHand"))left.push(i);
  }
  const life=beachLife(seat.name),body=life.current,dt=1/60;
  const middle=mesh.skeleton.getBoneByName("RightHandMiddle1");
  const finger=mesh.skeleton.getBoneByName("RightHandIndex3");
  const wrist=rig.right,previous=new Quaternion(),open=new Quaternion();
  const p=new Vector3(),hand=new Vector3(),fore=new Vector3(),dose=new Vector3();
  let frames=0,held=0,squeezed=0,nearest=Infinity,miss=0,dry=0,curl=0,turn=0,bend=0;
  let released=false;
  for(let i=0;i<90*60;i++){
    life.tick(dt);
    const {care}=body;
    if(frames&&!care)break;
    if(body.sitting!==1)continue;
    rig.gait(body.clock,dt,0,body.activity,false,undefined,body);
    if(!care)continue;
    root.position.set(body.x-seat.x,body.y+.001-seat.y,body.z-seat.z);
    root.rotation.y=body.yaw;
    root.updateMatrixWorld(true);
    if(frames)turn=Math.max(turn,previous.angleTo(wrist.quaternion));
    frames++;
    previous.copy(wrist.quaternion);
    wrist.getWorldPosition(hand);
    fore.subVectors(hand,wrist.parent.getWorldPosition(p));
    bend=Math.max(bend,fore.angleTo(middle.getWorldPosition(p).sub(hand)));
    const c=Math.cos(care.angle),s=Math.sin(care.angle);
    let thumbGap=Infinity,fingerGap=Infinity;
    for(const {i,thumb,palm} of right){
      mesh.getVertexPosition(i,p).applyMatrix4(mesh.matrixWorld);
      const d=gap(p,care,c,s);
      nearest=Math.min(nearest,d);
      if(thumb)thumbGap=Math.min(thumbGap,d);
      else if(!palm)fingerGap=Math.min(fingerGap,d);
    }
    if(care.grip===1){
      miss=Math.max(miss,thumbGap,fingerGap);
      if(!care.squeeze&&!squeezed){
        held++;
        open.copy(finger.quaternion);
      }
    }
    if(squeezed&&!care.reach&&Math.min(thumbGap,fingerGap)>.02)released=true;
    if(care.squeeze===1){
      squeezed++;
      curl=Math.max(curl,open.angleTo(finger.quaternion));
      dose.set(care.x-nozzle*s,care.y+nozzle*c-.049,care.z);
      let distance=Infinity;
      for(const i of left){
        mesh.getVertexPosition(i,p).applyMatrix4(mesh.matrixWorld);
        distance=Math.min(distance,p.distanceTo(dose));
      }
      dry=Math.max(dry,distance);
    }
  }
  rig.dispose();
  expect(held).toBeGreaterThan(0);
  expect(squeezed).toBeGreaterThan(5);
  expect(released).toBe(true);
  expect(nearest,"finger penetration").toBeGreaterThan(-.0015);
  expect(miss,"opposed thumb and fingers").toBeLessThan(.006);
  expect(dry,"drop to receiving palm").toBeLessThan(.012);
  expect(curl,"finger flexion under pressure").toBeGreaterThan(.002);
  expect(turn,"wrist rotation per 60 Hz frame").toBeLessThan(Math.PI/20);
  expect(bend,"forearm to knuckles").toBeLessThan(75*Math.PI/180);
});
