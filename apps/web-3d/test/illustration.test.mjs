import {closeBody} from "../src/scene/anime/closeBody";
import {describe,expect,it} from "vitest";
import {readFileSync,readdirSync,statSync} from "node:fs";
import {BufferGeometry,Mesh,Texture,Vector3,Raycaster,DoubleSide,MeshBasicMaterial} from "three";
import sharp from "sharp";
import {GLTFLoader} from "three/examples/jsm/loaders/GLTFLoader.js";
import {MeshoptDecoder} from "three/examples/jsm/libs/meshopt_decoder.module.js";
import {inheritAppearance,wardrobe,ADULT_AGE_YEARS} from "@eden/shared";
import {atlasNames,palette} from "../src/scene/anime/pigment";
import {dailyBodies,features,figureType,illustration,skinTones} from "../src/scene/anime/casting";
import {eyeY,spacing,sculpt,jawProfile,hairCells,portraitUV} from "../src/scene/anime/head";
import {figure} from "../src/scene/anime/actors";
import {garmentZones} from "../src/scene/anime/tailoring";
import {coastWardrobe} from "../src/scene/coastMotion";
import {bench,downtown} from "../src/scene/anime/architecture";
import {Forms} from "../src/scene/anime/forms";

const base=new URL("../public/anime/",import.meta.url);
const path=name=>new URL(name,base);
const files=readdirSync(base).filter(k=>!k.startsWith("."));
const binary=name=>readFileSync(path(name));
const bodies=[...dailyBodies,...Object.keys(coastWardrobe)];
async function template(name){
  const b=binary(name+".glb");
  const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  return (await loader.parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.length),"")).scene;
}

describe("the published art inventory",()=>{
  it("ships only the required illustrated sheets and texture-free motion rigs",async()=>{
    const expected=[...atlasNames,"coast-map","excursions","arrival","nature-walks"];
    const names=files.filter(k=>k.endsWith(".webp")).map(k=>k.replace(".webp",""));
    expect(names.sort()).toEqual([...expected].sort());
    expect(files.filter(k=>k.endsWith(".glb")).sort()).toEqual(bodies.map(id=>id+".glb").sort());
    const bytes=files.reduce((n,key)=>n+statSync(path(key)).size,0);
    // Count the extra coast and mountain sheets and each new rig, even
    // those that only load when the beach is open.
    const extra=["treetops.webp","palm-leaves.webp","animal-faces.webp","highland-animals.webp","fibers.webp","woodland.webp","nature-walks.webp","players.webp","court-knit.webp","coast-faces.webp","highlands.webp","maris.glb","coral.glb","lagoon.glb"];
    expect(bytes-extra.reduce((i,f)=>i+binary(f).length,0)).toBeLessThan(5.5*1024*1024);
    expect(bytes).toBeLessThan(6.25*1024*1024);
    for(const name of names){
      const meta=await sharp(binary(name+".webp")).metadata();
      expect(meta.width,name).toBeGreaterThanOrEqual(680);
      expect(meta.format,name).toBe("webp");
      if(["treetops","palm-leaves","highland-animals","woodland","botany","groves","ranges","mobility","harbor","marine"].includes(name))expect(meta.hasAlpha,name).toBe(true);
    }
    expect(readdirSync(new URL("../public/",import.meta.url),{withFileTypes:true})
      .filter(p=>p.isDirectory()&&!p.name.startsWith(".")).map(p=>p.name)).toEqual(["anime"]);
  });

  it("keeps the two levels registered to one skin and discards embedded material data",()=>{
    for(const model of bodies){
      const b=binary(model+".glb");
      const data=JSON.parse(b.subarray(20,20+b.readUInt32LE(12)).toString());
      for(const key of ["textures","images","materials"])expect(data[key]??[]).toHaveLength(0);
      const [a,bare]=["Citizen","Distant"].map(id=>data.nodes.find(n=>n.name===id));
      expect(a.skin).toBe(bare.skin);
      expect(data.skins[a.skin].joints.length).toBeGreaterThanOrEqual(52);
      const triangles=n=>data.accessors[data.meshes[n.mesh].primitives[0].indices].count/3;
      expect(triangles(a),model).toBeLessThan(9000);
      expect(triangles(bare),model).toBeLessThan(1000);
    }
    expect(binary("credits.txt").toString()).toContain("punkduck");
  });

  it("leaves the chin to the sculpted head on both levels of every body rig",async()=>{
    const point=new Vector3();
    for(const model of bodies){
      const root=await template(model);
      for(const name of ["Citizen","Distant"]){
        const mesh=root.getObjectByName(name);
        const {skeleton,geometry}=mesh;
        const head=skeleton.getBoneByName("Head");
        const toHead=skeleton.boneInverses[skeleton.bones.indexOf(head)].clone().multiply(mesh.bindMatrix);
        const {position,uv}=geometry.attributes;
        let front=-Infinity;
        for(const i of geometry.index.array){
          if(uv.getX(i)>=.5)continue;
          point.fromBufferAttribute(position,i).applyMatrix4(toHead);
          if(Math.abs(point.x)<.09 && point.y>-.04 && point.y<.027)
            front=Math.max(front,point.z);
        }
        // The throat remains present but must fit inside the neck at z=.055.
        expect(front,model+" "+name).toBeGreaterThan(.02);
        expect(front,model+" "+name).toBeLessThan(.055);
      }
    }
  });
});

describe("anime residents",()=>{
  it("uses the actual portrait landmarks on each 3D face and a separate silver hair swatch",()=>{
    expect(features).toHaveLength(36);
    expect(hairCells).toHaveLength(features.length);
    expect(skinTones).toHaveLength(features.length);
    for(const [id,[nose,eyes,,,width,half]] of features.entries()){
      for(const sign of [-1,1]){
        const [u,v]=portraitUV(id,sign*spacing*.5,eyeY);
        expect(u).toBeCloseTo(nose+sign*half,6);
        expect(v).toBeCloseTo(eyes,6);
        expect(Math.abs(u-nose)).toBeLessThan(width);
      }
      const head=sculpt(id,"none"),far=sculpt(id,"none",true);
      expect(head).toBe(sculpt(id,"none"));
      expect(head.index.count).toBeGreaterThan(far.index.count*4);
      head.computeBoundingBox();
      expect(head.boundingBox.getSize(new Vector3()).z).toBeGreaterThan(.188);
      for(const attr of Object.values(head.attributes))expect(attr.array.every(Number.isFinite)).toBe(true);
    }
    for(const id of [8,12,13,16,17,18,19,20,22,23])expect(hairCells[id]).toBeGreaterThanOrEqual(7);
  });

  it("casts from age, both parental traits and citizen number, independent of activity",()=>{
    const source=(seed,model)=>({traits:{appearance:wardrobe(seed,model,"#336688","#224477")}});
    const a=source(87,"artist"),b=source(26,"broker");
    const baseline=JSON.stringify([a,b]);
    const looks=new Set();
    for(let n=31;n<71;n++){
      const look=inheritAppearance(a,b,n,3);
      const resident={citizenNumber:n,gender:n%2?"male":"female",ageYears:21};
      const face=illustration(look,resident);
      expect(illustration(look,{...resident,status:"working"})).toBe(face);
      expect(figureType(face,look.seed)).not.toBe("dune");
      const child=illustration(look,{...resident,ageYears:ADULT_AGE_YEARS-1});
      expect([10,11,14,15]).toContain(child);
      expect(figureType(child,look.seed)).not.toBe("dune");
      looks.add([face,jawProfile(face,look),look.headWidth,look.height].join("/"));
    }
    expect(looks.size).toBeGreaterThan(30);
    expect(JSON.stringify([a,b])).toBe(baseline);
    for(const [id,kit] of Object.entries(coastWardrobe)){
      expect(kit.age).toBeGreaterThanOrEqual(18);
      const face=illustration(wardrobe(77,"artist","#775588","#e3d7cc"),undefined,id);
      expect(face).toBeGreaterThanOrEqual(32);
      expect(figureType(face,0,id)).toBe(id);
    }
  });

  it("keeps a whole sewn panel in one garment region on every cut and both detail levels",async()=>{
    for(const name of bodies){
      const rig=await template(name);
      rig.updateMatrixWorld(true);
      for(const part of ["Citizen","Distant"]){
        const {skeleton,geometry,bindMatrix}=rig.getObjectByName(part);
        const hips=skeleton.getBoneByName("Hips");
        const rest=hips.matrixWorld.clone().multiply(skeleton.boneInverses[skeleton.bones.indexOf(hips)]).multiply(bindMatrix);
        garmentZones(geometry,rest,hips.position.y);
        if(part==="Citizen"){
          const detail=closeBody(geometry,rest);
          expect(closeBody(geometry,rest)).toBe(detail);
          expect(detail.index.count).toBeGreaterThan(geometry.index.count);
          const {skinWeight,skinIndex}=detail.attributes;
          let error=0,largest=0;
          for(let i=geometry.attributes.position.count;i<skinWeight.count;i++){
            let total=0;
            for(let k=0;k<4;k++){
              total+=skinWeight.getComponent(i,k);
              largest=Math.max(largest,skinIndex.getComponent(i,k));
            }
            error=Math.max(error,Math.abs(total-1));
          }
          expect(error).toBeLessThan(.00001);
          expect(largest).toBeLessThan(skeleton.bones.length);
        }
        const {garment}=geometry.attributes;
        const indices=geometry.index.array;
        let seams=0;
        const pieces=new Set();
        for(let k=0;k<indices.length;k+=3){
          const zone=garment.getX(indices[k]);
          if(zone!==garment.getX(indices[k+1])||zone!==garment.getX(indices[k+2]))seams++;
          pieces.add(zone);
        }
        expect(seams,name).toBe(0);
        if(dailyBodies.includes(name))expect(pieces,name).toEqual(new Set([0,1,2,3]));
      }
    }
  });
  it("keeps the baked heads out of both LODs, including their old chins",async()=>{
    const p=new Vector3();
    for(const name of bodies){
      const rig=await template(name);
      for(const level of ["Citizen","Distant"]){
        const {geometry,skeleton,bindMatrix}=rig.getObjectByName(level);
        const transform=skeleton.boneInverses[skeleton.bones.findIndex(b=>b.name==="Head")].clone().multiply(bindMatrix);
        const {position,uv}=geometry.attributes;
        let highest=-Infinity,chin=-Infinity,rim=-Infinity;
        for(const i of geometry.index.array){
          if(uv.getX(i)>=.5)continue; // A raised shirt collar is not part of the jaw.
          p.fromBufferAttribute(position,i).applyMatrix4(transform);
          highest=Math.max(highest,p.y);
          if(p.y>-.028)chin=Math.max(chin,p.z);
          if(p.y>-.06)rim=Math.max(rim,p.z);
        }
        expect(highest,name+"/"+level).toBeLessThan(.0056);
        expect(chin,name+"/"+level).toBeLessThan(.0315);
        expect(rim,name+"/"+level).toBeLessThan(.0445);
      }
    }
  });

  it("assigns portrait coordinates to one contiguous front hemisphere only, even on uncovered skulls",()=>{
    for(let id=0;id<features.length;id++)for(const far of [false,true]){
      const geo=sculpt(id,"none",far);
      const {paint,normal,uv,position}=geo.attributes;
      let painted=0,rear=0,bad=0;
      const ix=geo.index.array;
      for(let i=0;i<ix.length;i+=3){
        const face=paint.getW(ix[i])===1;
        for(let j=0;j<3;j++){
          const k=ix[i+j];
          if((paint.getW(k)===1)!==face)bad++;
          if(face){
            if(normal.getZ(k)<-.00001)bad++;
            painted++;
          }else if(paint.getW(k)===2&&position.getZ(k)<0&&position.getY(k)>.1){
            if(uv.getX(k)||uv.getY(k))bad++;
            rear++;
          }
        }
      }
      expect(bad).toBe(0);
      expect(painted).toBeGreaterThan(0);
      expect(rear).toBeGreaterThan(0);
    }
  });

  it("covers the temples and crown without a hole when the player bends down",()=>{
    const coat=new MeshBasicMaterial({side:DoubleSide});
    for(const far of [false,true]){
      const geo=sculpt(4,"none",far,8,true),model=new Mesh(geo,coat);
      for(const y of [.156,.172,.184,.193,.206,.211]){
        for(let i=0;i<10;i++){
          const a=i*Math.PI/5,d=new Vector3(Math.cos(a),0,Math.sin(a));
          const outer=new Raycaster(new Vector3(0,y,.023).add(d),d.negate()).intersectObject(model,false)[0];
          expect(geo.attributes.paint.getW(outer.face.a),[far,y,i].join("/")).toBe(3);
        }
      }
    }
    coat.dispose();
  });

  it("attaches the face, sleeves, cap and projected shadows to the same animated hands and head",async()=>{
    const art=palette(atlasNames.map(()=>new Texture()));
    for(const [mode,face] of [["mei",0],["shawn",4]]){
      const source=await template(mode);
      const look=wardrobe(54,mode,"#4499bb","#667788");
      const actor=figure(source,art,look,face,mode,undefined,undefined,true);
      expect(jawProfile(face,look,true)).toBe(mode==="shawn"?8:1);
      expect(actor.head.children.some(o=>o instanceof Mesh&&o.geometry instanceof BufferGeometry)).toBe(true);
      for(const side of ["Left","Right"]){
        const arm=actor.body.skeleton.getBoneByName(side+"ForeArm");
        expect(arm.getObjectByName("网球护腕")).toBeTruthy();
      }
      const full=actor.body.geometry;
      actor.gait(3,.016,1,"idle",false);
      actor.animate(1800,3,.016,1);
      expect(actor.body.geometry).not.toBe(full);
      actor.animate(12,3.017,.017,1);
      expect(actor.body.geometry).toBe(full);
      actor.shadow.update(12);
      expect(actor.root.getObjectByName("Cast shadow").visible).toBe(true);
      actor.shadow.update(12,{lying:1});
      expect(actor.root.getObjectByName("Cast shadow").visible).toBe(false);
      expect(source.getObjectByName("Distant")).toBeTruthy();
      actor.dispose();
    }
    art.dispose();
  });
});

it("batches geometry with valid normals, material codes and floor coordinates",()=>{
  const g=new Forms(),p=new Forms(),shade=new Forms();
  downtown(g,p,shade,17);
  bench(g,0,.3,0,0);
  for(const sink of [g,p,shade]){
    const geo=sink.geometry();
    for(const attr of Object.values(geo.attributes))expect(attr.array.every(Number.isFinite)).toBe(true);
    expect(geo.index.array.every(i=>i<geo.attributes.position.count)).toBe(true);
    geo.dispose();
  }
});
