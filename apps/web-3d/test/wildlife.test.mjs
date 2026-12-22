import {describe,expect,it,afterEach} from "vitest";
import {Vector3,DoubleSide,MeshBasicMaterial,Mesh,Raycaster} from "three";
import {Forms} from "../src/scene/anime/forms";
import {coast,uplands} from "../src/scene/anime/shore";
import {animalMesh,coats,jointCount,legAnchor,markings} from "../src/scene/anime/animalMesh";
import {buildAnimalPose,pawStep} from "../src/scene/anime/animalMotion";
import {animalPoint,wildlife,grounds} from "../src/scene/anime/nature";
import {animalShade} from "../src/scene/anime/animalShade";
import {sill,footTraffic} from "../src/scene/anime/wildPlaces";
import {Walkways,makePose,takeStep} from "../src/scene/pedestrians";

const land=new Forms();
uplands(land,new Forms());
coast(land,new Forms(),new Forms());
const hill=new Mesh(land.geometry(),new MeshBasicMaterial({side:DoubleSide}));
afterEach(()=>footTraffic.clear());

describe("wildlife in the panorama",()=>{
  it("animates every vertex on a bounded palette with a lower detail model on long shots",()=>{
    expect([...new Set(wildlife.map(a=>a.den.kind))].sort()).toEqual(Object.keys(coats).sort());
    for(const kind of Object.keys(coats)){
      const full=animalMesh(kind),far=animalMesh(kind,true);
      expect(full.index.count,kind).toBeGreaterThan(far.index.count);
      expect(far.index.count,kind).toBeLessThan(9000);
      for(const geo of [full,far]){
        const {position,joint}=geo.attributes;
        expect(position.count,kind).toBe(joint.count);
        expect(joint.array.every(j=>j>=0&&Math.ceil(j)<jointCount)).toBe(true);
        expect(geo.index.array.every(i=>i<position.count)).toBe(true);
        for(const a of Object.values(geo.attributes))expect(a.array.every(Number.isFinite)).toBe(true);
        geo.dispose();
      }
    }
  });
  it("keeps distinct beach dog cheek and chest widths at both distances",()=>{
    const dogs=wildlife.filter(a=>a.den.kind==="shiba");
    expect(dogs).toHaveLength(2);
    for(const far of [false,true]){
      const [full,lean]=dogs.map(({den})=>{
        const geo=animalMesh(den.kind,far,den.condition);
        const {position,joint,paint}=geo.attributes;
        let chest=0,cheeks=0;
        for(let i=0;i<position.count;i++){
          const width=Math.abs(position.getX(i));
          if(joint.getX(i)===0)chest=Math.max(chest,width);
          if(paint.getW(i)===120+coats.shiba)cheeks=Math.max(cheeks,width);
        }
        geo.dispose();
        return {chest,cheeks};
      });
      expect(full.chest).toBeGreaterThan(lean.chest*1.05);
      expect(full.cheeks).toBeGreaterThan(lean.cheeks*1.05);
    }
  });
  it("wraps each mammal skull in one coat and blends both ends of the neck",()=>{
    for(const kind of Object.keys(coats)){
      if(markings(kind).bird)continue;
      for(const far of [false,true]){
        const geo=animalMesh(kind,far);
        const {position,paint,joint,normal}=geo.attributes;
        const skull=[],neck=[];
        for(let i=0;i<position.count;i++){
          const bone=joint.getX(i);
          if(bone>0&&bone<2)neck.push(bone);
          if(paint.getW(i)===120+coats[kind])skull.push(i);
        }
        // A triangle must never span different legs or jump a joint.
        let span=0;
        const indices=geo.index.array;
        for(let i=0;i<indices.length;i+=3){
          const a=joint.getX(indices[i]),b=joint.getX(indices[i+1]),c=joint.getX(indices[i+2]);
          span=Math.max(span,Math.max(a,b,c)-Math.min(a,b,c));
        }
        expect(span,kind).toBeLessThanOrEqual(1);
        expect(neck.some(j=>j<1),kind).toBe(true);
        expect(neck.some(j=>j>1),kind).toBe(true);
        const rows=new Map();
        for(const i of skull){
          const y=position.getY(i);
          if(!rows.has(y))rows.set(y,[]);
          rows.get(y).push(i);
        }
        expect(rows.size,kind).toBeGreaterThan(8);
        for(const row of rows.values()){
          const a=row[0],b=row.at(-1);
          for(const attr of [position,normal]){
            const first=new Vector3().fromBufferAttribute(attr,a);
            const last=new Vector3().fromBufferAttribute(attr,b);
            expect(first.distanceTo(last),kind).toBeLessThan(.00001);
          }
        }
        geo.dispose();
      }
    }
  });
  it("anchors each shoulder to the chest and each pad to its own foot",()=>{
    for(const kind of Object.keys(coats)){
      const {bird,long}=markings(kind);
      for(const far of [false,true]){
        const geo=animalMesh(kind,far);
        const {position,joint,torsoWeight}=geo.attributes;
        expect(torsoWeight.count).toBe(position.count);
        expect(torsoWeight.array.every(x=>x>=0&&x<=1)).toBe(true);
        const shoulders=new Set(),pads=new Set();
        for(let i=0;i<position.count;i++){
          const bone=joint.getX(i),weight=torsoWeight.getX(i);
          if(weight>0&&weight<1)shoulders.add(Math.floor(bone));
          if(position.getY(i)<.0001&&weight===0)pads.add(bone);
        }
        if(bird)expect(shoulders.has(2),kind).toBe(true);
        else for(let i=0;i<4;i++){
          expect(shoulders.has(5+4*i),kind).toBe(true);
          if(!long)expect(pads.has(8+4*i),kind).toBe(true);
        }
        geo.dispose();
      }
    }
  });
  it("keeps each moving map target on the same path and the exact rendered slope",()=>{
    const out=new Vector3(),down=new Vector3(0,-1,0);
    for(const {den,cycle,sample} of wildlife){
      if(!den.watch)continue;
      for(const t of [.111,cycle*.37,cycle*.81,cycle*1.88]){
        const s=sample(t);
        animalPoint(den.watch,t,false,out);
        expect(Math.hypot(s.x-out.x,s.z-out.z)).toBeLessThan(.2);
        if(den.site==="mountain"||den.site==="beach"){
          const hit=new Raycaster(new Vector3(s.x,99,s.z),down).intersectObject(hill,false)[0];
          expect(hit.point.y).toBeCloseTo(s.y,4);
        }
      }
    }
    expect(grounds.north(-84,-190)).toBeGreaterThan(10);
  });
  it("makes a continuous return for a paw and does not reverse on a loop boundary",()=>{
    for(const stance of [.44,.609]){
      expect(pawStep(1,stance,.948)).toBeCloseTo(pawStep(0,stance,.948),7);
      expect(pawStep(stance,stance,1)).toBeCloseTo(-stance*.5);
      for(const q of [.002,.283,stance-.023])
        expect(pawStep(q+.001,stance,1)).toBeCloseTo(pawStep(q,stance,1)-.001,6);
    }
    for(const {den,cycle,sample} of wildlife){
      const t=cycle*10-den.offset;
      const a={...sample(t-.0001)},b=sample(t+.0001);
      expect(Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z),den.kind).toBeLessThan(.01);
    }
  });
  it("keeps rear knees close to the hip-to-paw line while lowering the head",()=>{
    for(const kind of ["tabby","shiba","deer","sheep"]){
      const actor=buildAnimalPose(kind,3);
      for(const forage of [0,.45,.75,.94]){
        actor.update({kind,scale:1,x:0,y:0,z:0,yaw:0,time:1,phase:.36,speed:0,
          forage,rest:0,attention:0,leap:0},()=>0);
        for(const i of [2,3]){
          const [x,h,z]=legAnchor(kind,i),j=5+4*i;
          const hip=new Vector3(x,h,z).applyMatrix4(actor.pose[0]);
          const paw=new Vector3(x,.059,z).applyMatrix4(actor.pose[j+3]);
          const knee=new Vector3(x,.581*h,z+.097).applyMatrix4(actor.pose[j]);
          const offset=knee.sub(hip).cross(paw.sub(hip).normalize()).length();
          expect(offset/h,kind).toBeLessThan(.2);
        }
      }
    }
  });
  it("projects each paw onto a slope and removes hidden or airborne contacts",()=>{
    const ground=(x,z)=>.14*x-.09*z;
    const shade=animalShade(1),draw=shade.bind("shiba",ground,false);
    const actor=buildAnimalPose("shiba",4);
    const state={x:0,y:0,z:0,scale:.6,yaw:1.22,speed:0,time:1,phase:0,rest:0,attention:0,forage:0,leap:0};
    actor.update(state,ground);
    shade.begin();draw(state,actor.pose,true);shade.end();
    const {position}=shade.geometry.attributes;
    expect(shade.geometry.drawRange.count).toBe(30);
    for(let i=0;i<20;i++){
      expect(position.getY(i)).toBeCloseTo(ground(position.getX(i),position.getZ(i))+.004,5);
    }
    const cat=shade.bind("tabby",()=>0,true);
    shade.begin();cat({...state,x:sill.x,y:sill.top+.25,z:sill.z},actor.pose,true);shade.end();
    expect(shade.geometry.drawRange.count).toBe(6);
    for(let i=0;i<4;i++)expect(position.getY(i)).toBeCloseTo(sill.top+.004,5);
    shade.begin();shade.end();
    expect(shade.geometry.drawRange.count).toBe(0);
    shade.geometry.dispose();
  });

  it("plants paws while moving, and articulates the legs, tails, wings and head during a rest",()=>{
    let lowest=5,highest=-5;
    for(const {den,seed,cycle,sample,bed} of wildlife){
      const actor=buildAnimalPose(den.kind,seed),m=markings(den.kind);
      const poses=new Set();
      const p=new Vector3();
      for(let j=0;j<58;j++){
        const s=sample(cycle*j/57);
        actor.update(s,bed);
        poses.add(actor.pose[m.bird?6:21].elements.map(v=>v.toFixed(2)).join(","));
        if(!actor.pose.every(M=>M.elements.every(Number.isFinite)))throw Error(den.kind);
        if(m.bird||m.rabbit)continue;
        let low=5;
        for(let i=0;i<4;i++){
          const [x,,z]=legAnchor(den.kind,i);
          p.set(x,0,z+.031).applyMatrix4(actor.pose[8+i*4]);
          const a=s.x+(p.x*Math.cos(s.yaw)+p.z*Math.sin(s.yaw))*s.scale;
          const b=s.z+(p.z*Math.cos(s.yaw)-p.x*Math.sin(s.yaw))*s.scale;
          low=Math.min(low,s.y+p.y*s.scale-bed(a,b));
        }
        lowest=Math.min(low,lowest);highest=Math.max(low,highest);
      }
      expect(poses.size,den.kind).toBeGreaterThan(4);
    }
    expect(lowest).toBeGreaterThan(-.022);
    expect(highest).toBeLessThan(.022);
  });
  it("keeps the café, beach, farm and market paths clear of fixed furniture",()=>{
    const plots=[7,11.5,16].flatMap(posZ=>[26,30,34].map(posX=>({posX,posZ})));
    const layout=new Walkways([],plots);
    for(const {den,cycle,sample} of wildlife){
      if(!["cafe","beach","farm","market"].includes(den.site))continue;
      for(let j=0;j<320;j++){
        const point=sample(cycle*j/320);
        if(point.y<.3&&!layout.canStand(point))throw Error(den.kind+" at "+point.x+", "+point.z);
      }
    }
  });
  it("lets a pedestrian pass a pet on the pavement without queueing forever",()=>{
    const b=makePose({x:-15.34,z:18.35},Math.PI/2),layout=new Walkways();
    const cat={x:-13.31,z:18.35,y:-.028,speed:0,yaw:0};
    const path=[{x:-11,z:18.35}];
    footTraffic.add(cat);
    let closest=Infinity;
    for(let j=0;j<450&&path.length;j++){
      takeStep(b,path,1.391,1/30,layout,j/30);
      closest=Math.min(closest,Math.hypot(b.x-cat.x,b.z-cat.z));
      if(!layout.canStand(b))throw Error("Left the pavement");
    }
    expect(closest).toBeGreaterThan(.298);
    expect(path).toHaveLength(0);
  });
});

it("walks cats in four beats and keeps supporting paws still on a circular path",()=>{
  for(const kind of ["tabby","silver","calico","tiger"]){
    const actor=buildAnimalPose(kind,7);
    const feet=[8,12,16,20].map((joint,i)=>({joint,point:new Vector3(...legAnchor(kind,i)),prev:null}));
    const landings=[];
    for(let j=0;j<=240;j++){
      const phase=j/240,angle=.5*actor.stride*phase;
      const x=2*(1-Math.cos(angle)),z=2*Math.sin(angle);
      actor.update({kind,scale:1,curvature:.5,x,y:0,z,yaw:angle,time:phase,phase,speed:1.2,forage:0,rest:0,attention:0,leap:0},()=>0);
      for(const f of feet){
        const here=f.point.clone().setY(.059).applyMatrix4(actor.pose[f.joint])
          .applyAxisAngle(new Vector3(0,1,0),angle).add(new Vector3(x,0,z));
        const planted=here.y<=.05900001;
        if(planted&&f.prev)expect(f.prev.distanceTo(here),kind).toBeLessThan(.0001);
        if(planted&&!f.prev&&j)landings.push(j);
        f.prev=planted?here:null;
      }
    }
    expect(landings).toHaveLength(4);
    for(let i=1;i<4;i++)expect(landings[i]-landings[i-1]).toBeGreaterThan(54);
  }
});

it.each(["tiger","fox"])("holds the %s pads against the actual hillside through turns and a full stop",kind=>{
  const route=wildlife.find(({den})=>den.kind===kind&&den.watch);
  const actor=buildAnimalPose(kind,route.seed);
  const feet=[8,12,16,20].map((joint,i)=>{
    const [x,,z]=legAnchor(kind,i);
    return {joint,pad:new Vector3(x,0,z+.031),last:null};
  });
  const p=new Vector3();
  let peak=0,slide=0,contacts=0;
  // Begin mid-lap and continue beyond the seam where the animal sets
  // off again. A test that only samples steady locomotion misses this.
  for(let i=0;i<=route.cycle*60;i++){
    const s=route.sample(i/60);
    actor.update(s,route.bed);
    let low=Infinity;
    for(const f of feet){
      p.copy(f.pad).applyMatrix4(actor.pose[f.joint]).multiplyScalar(s.scale);
      const cs=Math.cos(s.yaw),sn=Math.sin(s.yaw);
      const x=s.x+cs*p.x+sn*p.z,z=s.z+cs*p.z-sn*p.x;
      const gap=s.y+p.y-route.bed(x,z);
      low=Math.min(low,gap);
      if(Math.abs(gap)<1e-7){
        if(f.last){
          slide=Math.max(slide,Math.hypot(x-f.last.x,z-f.last.z));
          contacts++;
        }
        f.last={x,z};
      }else f.last=null;
    }
    peak=Math.max(peak,Math.abs(low));
  }
  expect(contacts).toBeGreaterThan(1200);
  expect(peak).toBeLessThan(.0001);
  expect(slide).toBeLessThan(.004);
});

it("skins across both wing hinges and folds the tips back while the bird pecks",()=>{
  const route=wildlife.find(({den})=>den.watch==="birds");
  const rig=buildAnimalPose("bluebird",route.seed);
  for(const far of [false,true]){
    const geo=animalMesh("bluebird",far);
    const weights=geo.attributes.joint.array;
    for(const joint of [5,6,8,9])
      expect(weights.some(w=>w>joint&&w<joint+1)).toBe(true);
    geo.dispose();
  }
  const point=new Vector3();
  let pecks=0,spread=0,folded=0,drift=0;
  for(let i=0;i<=route.cycle*60;i++){
    const s=route.sample(i/60);
    rig.update(s,route.bed);
    for(const side of [-1,1]){
      point.set(.67*side,.21,-.11).applyMatrix4(rig.pose[side<0?7:10]);
      if(s.fly===1)spread=Math.max(spread,Math.abs(point.x));
      if(s.fly===0&&s.forage>.3){
        pecks++;
        folded=Math.max(folded,Math.abs(point.x));
        point.set(.05*side,.006,.108).applyMatrix4(rig.pose[side<0?11:12]);
        drift=Math.max(drift,Math.abs(point.y-.006),Math.abs(point.z-.108));
      }
    }
  }
  expect(pecks).toBeGreaterThan(100);
  expect(spread).toBeGreaterThan(.6);
  expect(folded).toBeLessThan(.18);
  expect(drift).toBeLessThan(.001);
});
