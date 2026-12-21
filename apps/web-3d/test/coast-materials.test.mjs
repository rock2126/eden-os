import {readFileSync} from "node:fs";
import {describe,expect,it} from "vitest";
import sharp from "sharp";
import * as THREE from "three";
import {residentModels} from "@eden/shared";
import {vinylSphere} from "../src/scene/beachBall";
import {sandCollider,shoreMesh,shoreDepth} from "../src/scene/coastLayout";
import {beachHeight} from "../src/scene/terrain";
import {makeTracks} from "../src/scene/SandTracks";
import {coastWardrobe} from "../src/scene/coastMotion";
import {GRAVITY,JUMP_VELOCITY} from "../src/scene/worldPhysics";
const local=url=>readFileSync(new URL("../public"+url,import.meta.url));
const image=name=>sharp(local("/anime/"+name+".webp"));
describe("local material library",()=>{
  it("keeps all adult beach outfits separate from the inherited wardrobe",()=>{
    for(const [id,visitor] of Object.entries(coastWardrobe)){
      expect(visitor.age).toBeGreaterThanOrEqual(18);
      expect(residentModels).not.toContain(id);
      expect(residentModels).toContain(visitor.skin);
      expect(local("/anime/"+id+".glb").toString("ascii",0,4)).toBe("glTF");
    }
  });
  it("retains silhouette cutouts on both botanical maps",async()=>{
    for(const name of ["groves","botany"]){
      const {data,info}=await image(name).extractChannel(3).raw().toBuffer({resolveWithObject:true});
      const area=info.width*info.height;
      expect(data.filter(x=>x<32).length).toBeGreaterThan(area*.15);
      expect(data.filter(x=>x>192).length).toBeGreaterThan(area*.07);
    }
  });
});

describe("shore contact",()=>{
  it("matches Rapier to the rendered vertices, slopes and triangle winding",()=>{
    const surface=shoreMesh();
    const [p,indices]=sandCollider();
    const equal=(a,b)=>a.length===b.length&&a.every((value,i)=>value===b[i]);
    expect(equal(surface.attributes.position.array,p)).toBe(true);
    expect(equal(surface.index.array,indices)).toBe(true);
    let error=0;
    for(let i=0;i<p.length;i+=3)error=Math.max(error,Math.abs(p[i+1]-beachHeight(p[i],p[i+2])));
    expect(error).toBeLessThan(.00001);
    expect(surface.attributes.normal.array.every((v,i)=>i%3!==1||v>0)).toBe(true);
    surface.dispose();
    expect(JUMP_VELOCITY**2/(-2*GRAVITY)).toBeCloseTo(.59,2);
  });
  it("projects the shallow water map onto the Rapier sand grid within 4 mm",()=>{
    const {map,uv}=shoreDepth();
    const {width,height,data}=map.image;
    const surface=shoreMesh(),p=surface.attributes.position;
    let error=0;
    for(let i=0;i<p.count;i++){
      const u=Math.floor((p.getX(i)*uv.x+uv.z)*width);
      const v=Math.floor((p.getZ(i)*uv.y+uv.w)*height);
      const bed=-2*data[u+width*v]/255;
      error=Math.max(error,Math.abs(bed-Math.max(-2,p.getY(i))));
    }
    expect(error).toBeLessThan(.004);
    surface.dispose();
    map.dispose();
  });
  it("keeps the inflated panels on or just inside the rolling sphere",()=>{
    const radius=.25;
    const g=vinylSphere(radius);
    const {position:p,normal}=g.attributes;
    const point=new THREE.Vector3();
    let low=Infinity,high=0;
    for(let i=0;i<p.count;i++) {
      const d=point.fromBufferAttribute(p,i).length();
      low=Math.min(low,d);
      high=Math.max(high,d);
    }
    expect(high).toBeCloseTo(radius,6);
    expect(low).toBeGreaterThan(.98*radius);
    expect(normal.array.every(Number.isFinite)).toBe(true);
    g.dispose();
  });
  it("wraps the footprint buffer without moving old contacts off the slope",()=>{
    const {geo,plant,uniforms}=makeTracks();
    const {stamp,strike,grade}=geo.attributes;
    for(let i=0;i<stamp.count+5;i++){
      uniforms.time.value=i;
      plant(-21+i/8,45+Math.sin(i*.71),i*.34,i%2===1?-1:1,.96);
    }
    expect(geo.instanceCount).toBe(stamp.count);
    expect(strike.getZ(4)).toBe(stamp.count+4);
    expect(strike.getZ(5)).toBe(5);
    for(let i=0;i<stamp.count;i++){
      expect(stamp.getY(i)).toBeCloseTo(beachHeight(stamp.getX(i),stamp.getZ(i)),5);
    }
    expect(grade.array.every(Number.isFinite)).toBe(true);
    geo.dispose();
  });
});
