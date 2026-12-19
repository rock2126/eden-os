import {inDetailView} from "../src/scene/detailCone";
import {clothTension} from "../src/scene/clothTension";
import {fitGarment} from "../src/scene/garmentFit";
import {clone} from "three/examples/jsm/utils/SkeletonUtils.js";
import {projectedShadows} from "../src/scene/lampShadows";
import {incidentAtFeet,streetProbe} from "../src/scene/streetLight";
import {promenadeHeight} from "../src/scene/westWalks";
import {eyeFrame} from "../src/scene/eyeContact";
import {slate} from "../src/scene/tablet";
import {studioRest,cafeBase,trainCushion,footrestHeight} from "../src/scene/seating";
import {readyForDraw} from "../src/scene/tailoring";
import {wheelFit} from "../src/scene/steering";
import {driverSeat} from "../src/scene/driving";
import {launchDimensions} from "../src/scene/waterTaxi";
import {apps,screenFor} from "../src/scene/desktop";
import {contactPoint,eyecup,fieldKit} from "../src/scene/reporting";
import {bench,clayRadius,pinDepth,rollingHeight,taskAt,tables} from "../src/scene/station";
import {measureHead} from "../src/scene/headgear";
import {apronPattern} from "../src/scene/apron";
import {homeKeys,labKeys} from "../src/scene/keyboard";
import {readFileSync} from "node:fs";
import {describe, beforeAll, expect, it} from "vitest";
import * as THREE from "three";
import {GLTFLoader} from "three/examples/jsm/loaders/GLTFLoader.js";
import {MeshoptDecoder} from "three/examples/jsm/libs/meshopt_decoder.module.js";
import {residentModels,wardrobe,placeById,publicSeatHeight} from "@eden/shared";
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

  it("keeps sleeve panels facing outwards through arm swings, reaching and seated poses",()=>{
    let total=0;
    const triangle=new THREE.Triangle();
    const normal=new V();
    for(const [model,source] of models){
      const root=clone(source),mesh=root.getObjectByName("Citizen");
      mesh.geometry=mesh.geometry.clone();
      const {position,uv,skinIndex,skinWeight}=mesh.geometry.attributes;
      fitGarment(mesh,model);
      const version=skinWeight.version;
      fitGarment(mesh,model);
      expect(skinWeight.version,model).toBe(version);
      const bone=name=>mesh.skeleton.getBoneByName(name);
      const hips=mesh.skeleton.bones.indexOf(bone("Hips"));
      const bind=mesh.skeleton.boneInverses[hips].clone().multiply(mesh.bindMatrix);
      const rest=[],moving=[],panel=[];
      let invalid=0,waist=0;
      for(let i=0;i<position.count;i++){
        if(uv.getY(i)>2/3)continue;
        let sum=0;
        for(let k=0;k<4;k++){
          sum+=skinWeight.array[4*i+k];
          if(skinIndex.array[4*i+k]>=mesh.skeleton.bones.length)invalid++;
        }
        if(sum!==255)invalid++;
        if(uv.getX(i)<.5)continue;
        const p=new V().fromBufferAttribute(position,i).applyMatrix4(bind);
        if(p.y>.056&&p.y<.078&&(model==="runner"||model==="ochre")){
          const h=[0,1,2,3].find(k=>skinIndex.getComponent(i,k)===hips);
          if(h!==undefined&&skinWeight.getComponent(i,h)>.98)waist++;
        }
        if(p.y<.197||p.y>.51||Math.abs(p.x)<.08||Math.abs(p.x)>.33)continue;
        panel.push(i);
        rest[i]=p;
        moving[i]=new V();
      }
      expect(invalid,model).toBe(0);
      if(model==="runner"||model==="ochre")expect(waist,model).toBeGreaterThan(25);
      const indices=mesh.geometry.index.array,front=[];
      for(let j=0;j<indices.length;j+=3){
        const a=indices[j],b=indices[j+1],c=indices[j+2];
        if(!rest[a]||!rest[b]||!rest[c])continue;
        const direction=THREE.Triangle.getNormal(rest[a],rest[b],rest[c],new V());
        if(direction.z>.246)front.push({a,b,c,direction});
      }
      expect(front.length).toBeGreaterThan(20);
      const gait=createGait(mesh,456,{value:0});
      for(const kind of ["idle","talk","computer","read","meal","walk"]){
        const walking=kind==="walk";
        const body={x:0,y:0,z:0,yaw:0,sitting:walking?0:1,seatHeight:.451,speaking:1};
        for(let k=0;k<6;k++)gait(2.6,.35,walking?1.25:0,walking?"idle":kind,false,kind==="talk"?.97:undefined,body);
        root.updateMatrixWorld(true);
        const chest=bone("Spine2").matrixWorld.clone().invert().multiply(mesh.matrixWorld);
        for(const i of panel)mesh.getVertexPosition(i,moving[i]).applyMatrix4(chest);
        // Sum the actual areas facing back in the moving chest frame,
        // excluding triangles that simply roll edge-on around the arm.
        let area=0;
        for(const {a,b,c,direction} of front){
          triangle.set(moving[a],moving[b],moving[c]).getNormal(normal);
          if(normal.z<-.28&&normal.dot(direction)<-.04)area+=triangle.getArea();
        }
        expect(area,model+" "+kind).toBeLessThan(.0015);
        total+=area;
      }
    }
    expect(total).toBeLessThan(.016);
  });

  it("drives clothing compression from the solved joints, even for the same activity",()=>{
    for(const [model,source] of models){
      const mesh=clone(source).getObjectByName("Citizen");
      const gait=createGait(mesh,456,{value:0});
      const {uniforms,update}=clothTension(mesh,model);
      const {uBends,uLoad,uTorso,uSleeve,uTrouser}=uniforms;
      const samples=[];
      for(const kind of ["idle","computer","read","idle"]){
        const body={x:0,y:0,z:0,yaw:0,sitting:kind==="idle"?0:1,seatHeight:.451};
        for(let j=0;j<8;j++)gait(2.6,.35,0,kind,false,undefined,body);
        update();
        samples.push([uBends.value.clone(),uLoad.value.clone(),uTorso.value.clone()]);
      }
      const [[neutral],[typing,reach,bend],[reading],[again]]=samples;
      expect(uSleeve.value.x).toBeLessThan(uSleeve.value.z);
      expect(uTrouser.value.y).toBeLessThan(-.25);
      expect(typing.x,model).toBeGreaterThan(neutral.x+.12);
      expect(typing.y,model).toBeGreaterThan(neutral.y+.4);
      expect(reach.x,model).toBeGreaterThan(.37);
      expect(bend.x,model).toBeGreaterThan(.19);
      expect(reading.z,model).toBeGreaterThan(neutral.z+.7);
      expect(again.sub(neutral).lengthSq()).toBeLessThan(.001);
    }
  });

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

  it("holds both sides of the wheel and reaches the actual footrests at full lock",()=>{
    const p=new V(),xAxis=new V(1,0,0);
    const hub=new V(0,wheelFit.height,wheelFit.depth);
    const parent=new THREE.Group();
    parent.position.set(-412.5,.345,44.3);
    parent.rotation.set(.062,1.956,-.059,"YXZ");
    const {height,footwell}=driverSeat;
    for(const [i,model] of residentModels.entries()){
      const root=models.get(model),mesh=root.getObjectByName("Citizen");
      const look=wardrobe((i+401)*145903,model,"#165e78","#85d198");
      parent.add(root);
      root.scale.set(look.width,look.height,.96+((look.seed>>>15)%14)*.006);
      parent.updateMatrixWorld(true);
      const gait=createGait(mesh,look.seed,{value:0});
      const {skinIndex,uv}=mesh.geometry.attributes;
      const bones=mesh.skeleton.bones;
      const monitor=[];
      for(let v=0;v<skinIndex.count;v++){
        const name=bones[skinIndex.getX(v)].name;
        const hand=name.includes("Hand")&&uv.getX(v)<.5&&uv.getY(v)<2/3;
        const leg=name.includes("Leg")||name.includes("Foot")||name.includes("Toe");
        if(hand||leg)monitor.push({v,hand,side:name.startsWith("Left")?0:1});
      }
      for(const floor of [footwell,launchDimensions.footwell]){
        for(const angle of [-.918,-.35,0,.4,.918]){
          const body={x:0,y:0,z:0,yaw:0,steering:angle,looking:-.47*angle,sitting:1,driving:1,
            seatHeight:height,footwell:floor};
          for(let j=0;j<3;j++)gait(10+j*.3,.31,0,"drive",false,undefined,body);
          parent.updateMatrixWorld(true);
          const local=parent.matrixWorld.clone().invert().multiply(mesh.matrixWorld);
          const grip=[Infinity,Infinity],soles=[Infinity,Infinity];
          let knee=Infinity;
          for(const {v,hand,side} of monitor){
            mesh.getVertexPosition(v,p).applyMatrix4(local);
            if(!hand)soles[side]=Math.min(soles[side],p.y);
            p.sub(hub).applyAxisAngle(xAxis,-wheelFit.tilt);
            const distance=Math.hypot(Math.hypot(p.x,p.y)-wheelFit.radius,p.z)-wheelFit.tube;
            if(hand)grip[side]=Math.min(grip[side],distance);
            else knee=Math.min(knee,distance);
          }
          const label=model+" @ "+angle+" / "+floor.height;
          for(const d of grip)expect(Math.abs(d),label).toBeLessThan(.006);
          for(const d of soles)expect(Math.abs(d-floor.height),label).toBeLessThan(.001);
          expect(knee,label).toBeGreaterThan(.003);
        }
      }
      root.removeFromParent();
    }
  },15000);

  it("keeps knees clear of different cushions and rests both hands on the visible garment",()=>{
    const p=new V();
    const carriage=new THREE.Group();
    carriage.position.set(-335.5,8.024,-20.355);
    carriage.rotation.y=2.88;
    for(const [i,model] of residentModels.entries()){
      const root=models.get(model),mesh=root.getObjectByName("Citizen");
      const look=wardrobe((i+401)*145903,model,"#004455","#445566");
      carriage.add(root);
      root.scale.set(look.width,look.height,.96+((look.seed>>>15)%14)*.006);
      carriage.updateMatrixWorld(true);
      const original=mesh.geometry;
      const gait=createGait(mesh,look.seed,{value:0});
      const {geo}=fitCloth(original,binary("materials/wardrobe/fit/"+model+".bin"));
      const bones=mesh.skeleton.bones.map(b=>b.name);
      for(const surface of [original,geo]){
        mesh.geometry=surface;
        const {skinIndex,uv}=surface.attributes;
        const used=new Set(surface.index.array);
        const names=Array.from(used,j=>[j,bones[skinIndex.getX(j)]]);
        for(const h of [.46,.501,.522]){
          for(let n=0;n<4;n++){
            gait(6+n*.48,.48,0,"idle",false,undefined,{x:0,y:0,z:0,yaw:0,sitting:1,seatHeight:h});
            carriage.updateMatrixWorld(true);
          }
          const local=carriage.matrixWorld.clone().invert().multiply(mesh.matrixWorld);
          for(const s of ["Left","Right"]){
            const label=model+" "+s+" @ "+h+(surface===geo?" fitted":" base");
            const knee=mesh.skeleton.getBoneByName(s+"Leg").getWorldPosition(p).y-carriage.position.y;
            expect(knee-h,label).toBeGreaterThan(.039);
            let floor=Infinity,gap=Infinity;
            const hand=[],lap=[];
            for(const [j,name] of names){
              if(name===s+"Foot"&&uv.getX(j)>.5&&uv.getY(j)>2/3){
                floor=Math.min(floor,mesh.getVertexPosition(j,p).applyMatrix4(local).y);
              }else if(name.startsWith(s+"Hand")){
                hand.push(mesh.getVertexPosition(j,new V()).applyMatrix4(local));
              }else if(name===s+"Leg"||name===s+"UpLeg"||name==="Hips"){
                mesh.getVertexPosition(j,p).applyMatrix4(local);
                if(p.z>.14&&p.y>h)lap.push(p.clone());
              }
            }
            for(const a of hand)for(const b of lap){
              if((a.x-b.x)**2+(a.z-b.z)**2<.023**2)gap=Math.min(gap,a.y-b.y);
            }
            expect(gap,label).toBeGreaterThan(-.009);
            expect(gap,label).toBeLessThan(.011);
            // On a high chair short shins can leave the forefoot dangling.
            expect(floor,label).toBeGreaterThan(-.002);
            expect(floor,label).toBeLessThan(.025+h-.46);
          }
        }
      }
      mesh.geometry=original;
      geo.dispose();
      root.removeFromParent();
    }
  },20000);

  it("lands both shoes on the actual seating supports and follows the sole through toe-off",()=>{
    const p=new V();
    for(const [i,model] of residentModels.entries()){
      const root=models.get(model),mesh=root.getObjectByName("Citizen");
      root.removeFromParent();root.position.setScalar(0);root.rotation.set(0,0,0);
      const look=wardrobe((i+401)*145903,model,"#004455","#445566");
      root.scale.set(look.width,look.height,.96+((look.seed>>>15)%14)*.006);
      const gait=createGait(mesh,look.seed);
      const {skinIndex,uv}=mesh.geometry.attributes;
      const shoes=[[],[]];
      for(let j=0;j<skinIndex.count;j++){
        if(uv.getX(j)<.5||uv.getX(j)>.75||uv.getY(j)<2/3)continue;
        const bone=mesh.skeleton.bones[skinIndex.getX(j)].name;
        if(bone==="LeftFoot")shoes[0].push(j);
        if(bone==="RightFoot")shoes[1].push(j);
      }
      for(const [seatId,seatHeight] of [
        ["bench",publicSeatHeight],["train",trainCushion],["table-1/1"],["desk0"],["sofa1"]
      ]){
        const seat={x:0,y:0,z:0,yaw:0,sitting:1,seatId,seatHeight:seatHeight??placeById.get(seatId).seat.height};
        for(let t=0;t<4;t++)gait(t*.34,.34,0,"idle",false,undefined,seat);
        root.updateMatrixWorld(true);
        for(const shoe of shoes){
          let low=Infinity,margin=Infinity;
          for(const v of shoe){
            const {x,y,z}=mesh.getVertexPosition(v,p).applyMatrix4(mesh.matrixWorld);
            low=Math.min(low,y);
            if(y>footrestHeight(seatId)+.031)continue;
            if(seatId==="desk0")margin=Math.min(margin,studioRest.width/2-Math.abs(x),
              studioRest.depth/2-Math.abs(z-studioRest.fromSeat));
            if(seatId==="table-1/1")margin=Math.min(margin,cafeBase.radius-Math.hypot(x,z-cafeBase.fromSeat));
          }
          expect(Math.abs(low-footrestHeight(seatId)),model+" @ "+seatId).toBeLessThan(.001);
          expect(margin,model+" @ "+seatId).toBeGreaterThan(.024);
        }
      }
      let maxError=0,contact=0,lift=0;
      for(let tick=0;tick<66;tick++){
        const speed=1.231;
        gait(tick/30,1/30,speed/look.height,"idle",false,undefined,{x:0,y:0,z:speed*tick/30,yaw:0});
        root.updateMatrixWorld(true);
        if(tick<16)continue;
        for(const [side,shoe] of shoes.entries()){
          let low=1;
          for(const v of shoe)low=Math.min(low,mesh.getVertexPosition(v,p).applyMatrix4(mesh.matrixWorld).y);
          const heel=gait.patches[2*side],toe=gait.patches[2*side+1];
          maxError=Math.max(maxError,Math.abs(low-Math.min(heel.gap,toe.gap)));
          if(low<.002)contact++;
          if(heel.gap>.04)lift++;
        }
      }
      expect(maxError,model).toBeLessThan(.001);
      expect(contact,model).toBeGreaterThan(38);
      expect(lift,model).toBeGreaterThan(11);
    }
  },10000);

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

  it("raises the hand facing a seated partner and returns to the lap after speaking",()=>{
    const a=new V(),b=new V();
    for(const [i,model] of residentModels.entries()){
      const root=models.get(model),mesh=root.getObjectByName("Citizen");
      root.removeFromParent();
      root.position.setScalar(0);root.rotation.set(0,0,0);
      const look=wardrobe((i+726)*52791,model,"#004455","#445566");
      root.scale.set(look.width,look.height,.96+((look.seed>>>15)%14)*.006);
      const gait=createGait(mesh,look.seed);
      for(const sign of [-1,1]){
        const near=mesh.skeleton.getBoneByName(sign>0?"LeftHandMiddle1":"RightHandMiddle1");
        const far=mesh.skeleton.getBoneByName(sign>0?"RightHandMiddle1":"LeftHandMiddle1");
        let height=0,other=0,separation=1;
        const body={x:0,y:0,z:0,sitting:1,seatHeight:.466,speaking:0};
        for(let j=-12;j<94;j++){
          body.speaking=+(j>=0&&j<64);
          gait(j*.08,.08,0,"talk",false,.817*sign,body);
          root.updateMatrixWorld(true);
          near.getWorldPosition(a);far.getWorldPosition(b);
          if(j<0)continue;
          height=Math.max(height,a.y);
          other=Math.max(other,b.y);
          separation=Math.min(separation,a.distanceTo(b));
        }
        expect(height-other,model).toBeGreaterThan(.084);
        expect(height-a.y,model).toBeGreaterThan(.143);
        expect(Math.abs(a.y-b.y),model).toBeLessThan(.042);
        expect(separation,model).toBeGreaterThan(.195);
      }
    }
  },10000);

  it("aligns the viewfinder with the right eye and follows a moving headset across the whole shift",()=>{
    const p=new V(),q=new V(),unit=new V(0,0,1);
    for(const [i,model] of residentModels.entries()){
      const root=models.get(model),mesh=root.getObjectByName("Citizen");
      root.removeFromParent();
      root.position.setScalar(0);root.rotation.set(0,0,0);
      const look=wardrobe((i+731)*26571,model,"#067777","#78c921");
      root.scale.set(look.width,look.height,.96+((look.seed>>>15)%14)*.006);
      const joint=name=>mesh.skeleton.getBoneByName(name);
      const head=joint("Head");
      head.scale.set(look.headWidth,look.headHeight,1);
      const {frame:f,eyeIndex}=faceOf(mesh.geometry);
      const {position,skinIndex}=mesh.geometry.attributes;
      const right=[],left=[],skull=[];
      for(let v=0;v<position.count;v++){
        const bone=mesh.skeleton.bones[skinIndex.getX(v)].name;
        if(bone.startsWith("RightHand"))right.push(v);
        if(bone.startsWith("LeftHand"))left.push(v);
        if(bone==="Head"&&position.getZ(v)>f.z-.46*f.w)skull.push(v);
      }
      for(const equipment of ["camera","recorder"]){
        const gait=createGait(mesh,look.seed);
        const seat={sitting:1,seatHeight:.467,yaw:0,equipment};
        let farthest=0,miss=0,nearest=1,raised=0,trigger=0;
        for(const t of [.08,.13,.42,.86,1.24,1.56,1.82,2.11,3.53,4.86,5.12,6.32,6.85,8.07]){
          gait(9.86*23+t-(look.seed%311)*.47,.51,0,"read",false,undefined,seat);
          root.updateMatrixWorld(true);
          const pose=gait.pose.equipment;
          if(gait.pose.read<.99999)continue;
          const inv=pose.rotation.clone().invert();
          const camera=equipment==="camera";
          for(const side of [1,-1]){
            const palm=joint((side>0?"Left":"Right")+"HandMiddle1").getWorldPosition(p);
            miss=Math.max(miss,palm.distanceTo(contactPoint(pose,side,q)));
            if(side===1&&!camera&&pose.lift<.999)continue;
            const monitor=!camera&&side===1;
            const turn=monitor?pose.aim.clone().invert():inv;
            let gap=1;
            for(const v of side>0?left:right){
              const {x,y,z}=mesh.getVertexPosition(v,p).applyMatrix4(mesh.matrixWorld)
                .sub(monitor?pose.ear:pose.center).applyQuaternion(turn);
              const d=camera
                ?side===1?Math.max(Math.hypot(x,y+.039)-.041,.02-z,z-.126):Math.max(Math.hypot(x+.057,z-.018)-.021,y,-.084-y)
                :monitor?Math.max(x,Math.hypot(y,z)-.035):Math.max(Math.abs(x)-.032,Math.abs(z)-.021,Math.abs(y+.008)-.076);
              gap=Math.min(gap,d);
            }
            farthest=Math.max(farthest,Math.abs(gap));
          }
          if(!camera)continue;
          if(pose.release>.99)trigger++;
          if(pose.lift>.999){
            const eye=mesh.applyBoneTransform(eyeIndex,p.set(f.x-.5*f.w,f.y,f.z)).applyMatrix4(mesh.matrixWorld);
            const cup=q.copy(unit).multiplyScalar(-pose.relief).applyQuaternion(pose.rotation).add(pose.center);
            expect(cup.distanceTo(eye),model).toBeLessThan(.0002);
            raised++;
          }
          for(const v of skull){
            const {x,y,z}=mesh.getVertexPosition(v,p).applyMatrix4(mesh.matrixWorld).sub(pose.center).applyQuaternion(inv);
            if(x<-.079||x>.064||y<-.087||y>.019)continue;
            const back=Math.abs(x)<.018&&Math.abs(y)<.012?-eyecup:x<.033&&x>-.047&&y<-.015&&y>-.072?-.028:-.021;
            nearest=Math.min(nearest,back-z);
          }
        }
        expect(miss,model+" "+equipment).toBeLessThan(.001);
        expect(farthest,model+" "+equipment).toBeLessThan(.005);
        if(equipment==="camera"){
          expect(raised).toBeGreaterThan(2);
          expect(trigger).toBe(2);
          expect(nearest,model).toBeGreaterThan(0);
        }
        gait(0,.2,0,"read",false,undefined,{...seat,equipment:undefined});
        expect(gait.pose.equipment).toBeUndefined();
      }
    }
  },20000);
  it("distinguishes field assignments from personal reading",()=>{
    const visit={venue:"coast",kind:"read"};
    expect(fieldKit(dressFor(visit,{profession:"导游"}))).toBeUndefined();
    expect(fieldKit(dressFor(visit,{profession:"编辑",service:"外景摄影"}))).toBe("camera");
    expect(fieldKit(dressFor(visit,{profession:"录音师"}))).toBe("recorder");
    expect(fieldKit(dressFor({...visit,venue:"home"},{profession:"摄影师"}))).toBeUndefined();
  });

  it("projects the moving skeleton onto both sides of a night crossing",()=>{
    const lights=incidentAtFeet(),origin=new THREE.Group(),p=new V();
    const body={x:-460,y:.814,z:82,yaw:Math.PI,groundAt:promenadeHeight};
    origin.position.set(body.x,body.y,body.z);
    origin.rotation.y=body.yaw;
    streetProbe(lights,body.x,body.y+1.33,body.z,1);
    for(const model of residentModels){
      const root=models.get(model),mesh=root.getObjectByName("Citizen");
      origin.add(root);
      root.rotation.set(0,0,0);
      root.position.setScalar(0);
      const gait=createGait(mesh,441);
      const shadows=projectedShadows(mesh.skeleton);
      const {pose}=shadows.uniforms;
      for(let i=0;i<=48;i++){
        gait(i/60,1/60,1.31,"idle",false,undefined,body);
        if(i%6)continue;
        origin.updateMatrixWorld(true);
        expect(shadows.update(origin,body,lights.sources,3)).toBe(true);
        const shape=shadows.mesh;
        expect(shape.drawRange.count).toBe(shape.index.count);
        expect(pose.value.every(v=>Number.isFinite(v.length()))).toBe(true);
        const n=pose.value.length/2;
        expect(pose.value[0].y*pose.value[n].y).toBeLessThan(0);
        // Both shadows of a planted foot converge. A projection
        // of the pelvis separates them much farther.
        const separation=k=>{
          const a=pose.value[k],b=pose.value[k+n];
          return Math.hypot(a.x-b.x,a.y-b.y);
        };
        expect(separation(0)).toBeGreaterThan(.78);
        expect(Math.min(separation(13),separation(17))).toBeLessThan(.15);
        const vertices=shape.attributes.position;
        for(let k=0;k<vertices.count;k++){
          p.fromBufferAttribute(vertices,k).applyMatrix4(origin.matrixWorld);
          const gap=p.y-promenadeHeight(p.x,p.z);
          if(gap<.003||gap>.006)throw Error(model+" shadow step "+gap);
        }
      }
      expect(shadows.update(origin,body,lights.sources,60)).toBe(false);
      shadows.mesh.dispose();
      origin.remove(root);
    }
  });

  it("keeps two hands on a single tablet and both visual axes on its page",()=>{
    const p=new V(),ray=new V(),matrix=new THREE.Matrix3();
    for(const [i,model] of residentModels.entries()){
      const root=models.get(model),mesh=root.getObjectByName("Citizen");
      const look=wardrobe((i+401)*145903,model,"#004455","#445566");
      root.removeFromParent();
      root.position.setScalar(0);
      root.rotation.set(0,0,0);
      root.scale.set(look.width,look.height,.96+((look.seed>>>15)%14)*.006);
      const head=mesh.skeleton.getBoneByName("Head");
      head.scale.set(look.headWidth,look.headHeight,1);
      const eyes=eyeFrame(mesh,head),gait=createGait(mesh,look.seed);
      const {uv,skinIndex}=mesh.geometry.attributes;
      const fingers=new Map();
      for(let v=0;v<uv.count;v++){
        if(uv.getX(v)>=.5||uv.getY(v)>=2/3)continue;
        const name=mesh.skeleton.bones[skinIndex.getX(v)].name.replace(/[1-4]$/,"");
        if(!name.includes("Hand"))continue;
        if(!fingers.has(name))fingers.set(name,[]);
        fingers.get(name).push(v);
      }
      expect(fingers.size,model).toBe(12);
      for(const t of [0,2,5.625,6.16,6.41,7.15,9.8,10.05,10.95,12.2]){
        const body={x:0,y:0,z:0,yaw:0,sitting:t<7?1:0,seatHeight:.451};
        for(let j=0;j<8;j++)gait(t-(look.seed%311)*.47,.35,0,"read",false,undefined,body);
        root.updateMatrixWorld(true);
        const book=gait.pose.tablet,inv=book.rotation.clone().invert();
        const {center,spacing}=eyes.update(),fix=eyes.lookAt(book.line);
        const span=spacing/new V().setFromMatrixColumn(head.matrixWorld,0).length();
        matrix.setFromMatrix4(head.matrixWorld);
        for(const sign of [-1,1]){
          const yaw=fix.x-sign*fix.z;
          ray.set(Math.sin(yaw),Math.cos(yaw)*Math.sin(fix.y),Math.cos(yaw)*Math.cos(fix.y))
            .transformDirection(head.matrixWorld).applyQuaternion(inv);
          p.set(sign*.5*span,0,-.248*span).applyMatrix3(matrix).add(center)
            .sub(book.center).applyQuaternion(inv);
          p.addScaledVector(ray,(slate.screen-p.z)/ray.z);
          expect(Math.abs(p.x),model).toBeLessThan(.116);
          expect(Math.abs(p.y),model).toBeLessThan(.0715);
          expect(p.applyQuaternion(book.rotation).add(book.center).distanceTo(book.line),model).toBeLessThan(.005);
        }
        for(const [name,points] of fingers){
          let min=Infinity;
          for(const v of points){
            mesh.getVertexPosition(v,p).applyMatrix4(mesh.matrixWorld).sub(book.center).applyQuaternion(inv);
            const x=Math.abs(p.x)-slate.width*.5,y=Math.abs(p.y)-slate.height*.5;
            const z=Math.abs(p.z)+slate.screen;
            if(x<-.002&&y<0&&Math.sign(p.z)!==(name.endsWith("Thumb")?-1:1))throw Error(model+" "+name);
            min=Math.min(min,Math.max(x,y,z));
          }
          const lifted=(t===6.16||t===9.8)&&name==="RightHandThumb";
          if(lifted)expect(min,model).toBeGreaterThan(.003);
          else expect(Math.abs(min),model+" "+name).toBeLessThan(.003);
        }
        expect(book.zoom).toBe(t>6.41&&t<=10.05?1:0);
      }
      gait(13,1,0,"idle",false);
      expect(gait.pose.tablet).toBeUndefined();
    }
  },20000);

  it("shares one screen layout between desks, tablets and notebooks, with a separate idle view",()=>{
    const choices={工程师:"code",自由画师:"art",会计:"ledger",医生:"clinic",心理咨询:"clinic",外景摄影:"photo",
      潮汐录音师:"sound",建筑师:"plans",律师:"brief",园艺师:"nursery",风帆缝制师:"notes"};
    expect(screenFor()).toBe("sleep");
    expect(apps).toHaveLength(12);
    for(const [profession,app] of Object.entries(choices)){
      expect(apps).toContain(app);
      for(const venue of ["lab","home"])expect(screenFor(dressFor({venue,kind:"work"},{profession}))).toBe(app);
    }
  });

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

it("defers details behind a turning camera without dropping a head or arm on screen",()=>{
  const point=new THREE.Vector3();
  for(const aspect of [1.77,1,.475]){
    const cam=new THREE.PerspectiveCamera(43,aspect,.1,500);
    for(const angle of [0,.62,1.79,3.5]){
      cam.position.set(-409.65,1.397,82.553);
      cam.rotation.set(-.12,angle,.034,"YXZ");
      cam.updateMatrixWorld();
      const at=(x,y,z)=>point.set(x,y,z).applyMatrix4(cam.matrixWorld);
      expect(inDetailView(cam,at(0,.1,3))).toBe(false);
      expect(inDetailView(cam,at(-4,0,-1))).toBe(false);
      expect(inDetailView(cam,at(0,-1,-2))).toBe(true);
      const a=new THREE.Vector3(),b=new THREE.Vector3();
      for(let i=1;i<240;i++){
        at(Math.sin(i*13)*4,Math.sin(i)*3-1,3*Math.cos(i*5)-1);
        if(inDetailView(cam,point))continue;
        for(const dx of [-.24,0,.24])for(const dz of [-.23,.23])for(const dy of [.03,.5,1,1.39,1.97]){
          b.copy(point).add(a.set(dx,dy,dz)).project(cam);
          expect(Math.max(Math.abs(b.x),Math.abs(b.y),Math.abs(b.z))).toBeGreaterThan(1);
        }
      }
    }
  }
});

it("reveals a large color map only after uploading every row and generating its mips",()=>{
  for(const [width,height] of [[1536,1536],[1024,1024],[896,896],[1721,1079]]){
    const original=new Uint8Array(4*width*height);
    const target=new THREE.DataTexture(original,width,height);
    target.generateMipmaps=true;
    const renderer=()=>({
      info:{render:{frame:0}},row:0,done:0,allocate:0,
      initTexture(t){
        expect(t).toBe(target);
        expect(t.source.dataReady).toBe(false);
        this.allocate++;
      },
      copyTextureToTexture(tile,t,_box,destination){
        expect(destination.toArray()).toEqual([0,this.row]);
        expect(t).toBe(target);
        expect(tile.image.data.buffer).toBe(original.buffer);
        expect(tile.image.width).toBe(width);
        expect(tile.image.data.byteOffset).toBe(this.row*width*4);
        expect(tile.image.data.byteLength).toBeLessThanOrEqual(1024*1024);
        this.row+=tile.image.height;
        if(t.generateMipmaps)this.done++;
        expect(t.generateMipmaps).toBe(this.row===height);
      },
    });
    const a=renderer(),b=renderer();
    for(const context of [a,b]){
      let previous=0;
      while(!readyForDraw(target,context)){
        expect(context.row).toBeGreaterThan(previous);
        expect(context.done).toBe(0);
        previous=context.row;
        expect(readyForDraw(target,context)).toBe(false);
        expect(context.row).toBe(previous);
        expect(target.source.dataReady&&target.generateMipmaps).toBe(true);
        context.info.render.frame++;
      }
      expect(context.row).toBe(height);
      expect(context.done).toBe(1);
      expect(context.allocate).toBe(1);
    }
    target.dispose();
  }
});

it("spreads new plates across frames without delaying shared textures or a second WebGL context",()=>{
  const skin=new THREE.Texture(),weave=new THREE.Texture();
  const renderer=()=>({
    info:{render:{frame:38}},
    seen:[],initTexture(t){this.seen.push(t)}
  });
  const a=renderer(),b=renderer();
  expect(readyForDraw(skin,a)).toBe(true);
  expect(readyForDraw(weave,a)).toBe(false);
  expect(readyForDraw(skin,a)).toBe(true);
  expect(readyForDraw(weave,b)).toBe(true);
  a.info.render.frame++;
  expect(readyForDraw(skin,a)).toBe(true);
  expect(readyForDraw(weave,a)).toBe(true);
  expect(a.seen).toEqual([skin,weave]);
  expect(b.seen).toEqual([weave]);
});
