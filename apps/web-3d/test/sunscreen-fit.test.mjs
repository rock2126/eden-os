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
import {lowerLip,lipHeight,lipRadius,positionCup} from "../src/scene/drink";
import {bookTray,bottleWidth,chair,chairPose,cupTray,nozzle} from "../src/scene/suncare";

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

it.each(sandSeats)("keeps $name supported and returns each prop to its tray without a jump",async seat=>{
  const rig=await guest(seat.name),life=beachLife(seat.name),b=life.current;
  const base=new Group(),cup=new Group();
  base.add(rig.root,cup);
  const bone=name=>rig.body.skeleton.getBoneByName(name);
  const arms=["Left","Right"].map(side=>({
    elbow:bone(side+"ForeArm"),hand:bone(side+"Hand"),middle:bone(side+"HandMiddle1"),
    previous:new Vector3(),lastWrist:new Quaternion()
  }));
  const p=new Vector3(),q=new Vector3(),w=new Vector3(),rotation=new Quaternion();
  const rim=new Vector3(0,lipHeight,-lipRadius);
  const dt=1/60;
  const legs=[];
  const {skinIndex}=rig.body.geometry.attributes;
  for(let i=0;i<skinIndex.count;i++){
    if(/(Leg|Foot)$/.test(rig.body.skeleton.bones[skinIndex.getX(i)].name))legs.push(i);
  }
  let maxTurn=0,maxSlide=0,maxBend=0,frames=0,handovers=0,drinking=0;
  let closest=Infinity,heel=Infinity,stow=0,miss=0,bow=0,held=false;
  for(let i=0;i<90*60;i++){
    life.tick(dt);
    if(b.sitting!==1){if(frames)break;continue}
    rig.gait(b.clock,dt,0,b.activity,false,undefined,b);
    base.position.set(0,.001-b.seatHeight,0);
    base.updateMatrixWorld(true);
    for(const {elbow,hand,middle,previous,lastWrist} of arms){
      hand.getWorldQuaternion(rotation);
      elbow.getWorldPosition(p);
      if(frames){
        maxTurn=Math.max(maxTurn,rotation.angleTo(lastWrist));
        maxSlide=Math.max(maxSlide,p.distanceTo(previous));
      }
      previous.copy(p);lastWrist.copy(rotation);
      hand.getWorldPosition(w);
      maxBend=Math.max(maxBend,middle.getWorldPosition(q).sub(w).angleTo(w.sub(p)));
    }
    const {tray}=b;
    if(tray){
      const reader=seat.name==="lagoon";
      const {tablet,sip}=rig.gait.pose;
      if(!reader)positionCup(cup,rig.knuckle,sip);
      if(held!==(tray.carry>0)){
        const place=reader?bookTray:cupTray;
        const actual=reader?tablet.center:cup.position;
        stow=Math.max(stow,actual.distanceTo(p.set(place.x,place.y+b.seatHeight,place.z)));
        handovers++;
      }
      held=tray.carry>0;
      if(!reader&&sip===1){
        drinking++;
        miss=Math.max(miss,cup.localToWorld(p.copy(rim)).distanceTo(rig.head.localToWorld(lowerLip())));
      }
    }
    if(b.lounge>0){
      const {extension,lift}=chairPose(b.lounge);
      if(extension>.008&&(b.lounge<1||heel===Infinity)){
        for(const id of legs){
          rig.body.getVertexPosition(id,p).applyMatrix4(rig.body.matrixWorld);
          if(p.z<chair.front||p.z>chair.front+(chair.reach-chair.front)*extension)continue;
          closest=Math.min(closest,p.y-lift);
          if(extension===1&&b.lounge===1&&p.z>.6)heel=Math.min(heel,p.y-lift);
        }
      }
      if(b.lounge===1){
        bow=Math.max(bow,Math.abs(bone("LeftLeg").getWorldPosition(p).x-bone("LeftFoot").getWorldPosition(q).x));
      }
    }
    frames++;
  }
  rig.dispose();
  expect(frames).toBeGreaterThan(1100);
  expect(handovers).toBe(2);
  expect(stow).toBeLessThan(.004);
  if(seat.name==="coral"){
    expect(drinking).toBeGreaterThan(10);
    expect(miss).toBeLessThan(.001);
  }
  expect(closest).toBeGreaterThan(-.006);
  expect(heel).toBeLessThan(.01);
  expect(bow).toBeLessThan(.034);
  expect(maxSlide).toBeLessThan(.036);
  expect(maxTurn).toBeLessThan(.30);
  expect(maxBend).toBeLessThan(1.4);
});

it.each(sandSeats)("turns $name by stepping around a planted foot before sitting",async seat=>{
  const life=beachLife(seat.name),b=life.current,rig=await guest(seat.name);
  const parent=new Group().add(rig.root);
  const feet=["LeftFoot","RightFoot"].map(name=>rig.body.skeleton.getBoneByName(name));
  const prev=feet.map(()=>new Vector3()),pos=new Vector3();
  let frames=0,slide=0;
  const lift=[0,0];
  for(let i=0;i<100*60;i++){
    life.tick(1/60);
    if(b.sitting)break;
    if(b.chairTurn==null)continue;
    parent.position.set(b.x,b.y,b.z);
    parent.rotation.y=b.yaw;
    rig.gait(b.clock,1/60,0,b.activity,false,undefined,b);
    parent.updateMatrixWorld(true);
    let planted=Infinity;
    feet.forEach((foot,j)=>{
      foot.getWorldPosition(pos);
      lift[j]=Math.max(lift[j],pos.y-b.y);
      planted=Math.min(planted,Math.hypot(prev[j].x-pos.x,prev[j].z-pos.z));
      prev[j].copy(pos);
    });
    if(b.chairTurn>.1)slide=Math.max(slide,planted);
    frames++;
  }
  rig.dispose();
  expect(frames).toBeGreaterThan(90);
  expect(Math.min(...lift)).toBeGreaterThan(.122);
  expect(slide).toBeLessThan(.004);
});
