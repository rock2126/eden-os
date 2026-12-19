import {opaquePlate} from "../src/scene/plate";
import {readFileSync} from "node:fs";
import {describe,expect,it,vi} from "vitest";
import sharp from "sharp";
import * as THREE from "three";
import {residentModels} from "@eden/shared";
import {vinylSphere} from "../src/scene/beachBall";
import {sandCollider,shoreMesh,shoreDepth} from "../src/scene/coastLayout";
import {beachHeight} from "../src/scene/terrain";
import {palmTrunk,palmCrown} from "../src/scene/palm";
import {makeTracks} from "../src/scene/SandTracks";
import {portraitTile} from "../src/scene/faceMaterials";
import {tailoring} from "../src/scene/tailoring";
import {coastWardrobe} from "../src/scene/coastMotion";
import {GRAVITY,JUMP_VELOCITY} from "../src/scene/worldPhysics";

const local=url=>readFileSync(new URL("../public"+url,import.meta.url));
const image=name=>sharp(local("/materials/"+name+".webp"));

describe("local material library",()=>{
  it("supplies detail, normal/roughness tiles across all sixteen surface types",async()=>{
    for(const name of ["details","details-nr"]){
      const texture=image(name);
      expect(await texture.metadata(),name).toMatchObject({width:2048,height:2048,channels:3});
      const pixels=await texture.raw().toBuffer();
      const samples=new Set();
      for(let i=0;i<16;i++) {
        const x=i%4*512+208,y=Math.floor(i/4)*512+218;
        const at=(x+y*2048)*3;
        const line=pixels.subarray(at,at+288);
        expect(new Set(line).size,name+" "+i).toBeGreaterThan(3);
        samples.add(line.toString("base64"));
      }
      expect(samples.size,name).toBe(16);
    }
    for(const id of residentModels)expect(portraitTile(id),id).toBeGreaterThanOrEqual(0);
    expect(portraitTile("unknown")).toBe(-1);
  });
  it.each(["loader","bitmap"])("loads only local garment maps on approach and shares them using %s",async mode=>{
    vi.useFakeTimers();
    vi.stubGlobal("window",globalThis);
    const requested=new Set();
    const released=vi.fn();
    const inspect=url=>{
      requested.add(url);
      const bytes=local(url);
      expect(bytes.toString("ascii",8,12),url).toBe("WEBP");
    };
    const request=vi.fn(async url=>{
      inspect(url);
      return {ok:true,blob:async()=>({url})};
    });
    const decode=vi.fn(async()=>({width:128,height:128,close:released}));
    vi.stubGlobal("createImageBitmap",mode==="bitmap"?decode:undefined);
    vi.stubGlobal("fetch",request);
    const load=vi.spyOn(THREE.TextureLoader.prototype,"load").mockImplementation((url,done)=>{
      inspect(url);
      const t=new THREE.Texture();
      t.addEventListener("dispose",released);
      done(t);
      return t;
    });
    const material=new THREE.MeshStandardMaterial();
    const outfits=residentModels.map(id=>tailoring(id,material));
    try {
      for(const entry of outfits)entry.update(52,.04);
      expect(load).not.toHaveBeenCalled();
      expect(request).not.toHaveBeenCalled();
      for(const entry of outfits)entry.update(4,.04);
      await vi.advanceTimersByTimeAsync(0);
      for(const entry of outfits){
        entry.update(4,.04);
        expect(entry.uniforms.uFabricColor.value?.isTexture).toBe(true);
        expect(entry.uniforms.uLoom.value.x).toBeGreaterThan(0);
      }
      expect(requested.size).toBeGreaterThan(12);
      expect(load.mock.calls).toHaveLength(mode==="bitmap"?0:requested.size);
      expect(request.mock.calls).toHaveLength(mode==="bitmap"?requested.size:0);
      expect(decode.mock.calls).toHaveLength(request.mock.calls.length);
      for(const entry of outfits)entry.update(52,.04);
      vi.advanceTimersByTime(4000);
      expect(released).toHaveBeenCalledTimes(requested.size);
    } finally {
      for(const entry of outfits)entry.dispose();
      load.mockRestore();
      material.dispose();
      vi.unstubAllGlobals();
      vi.useRealTimers();
    }
  });
  it("retains close-up maps through a scheduled wide shot only while the same trip is active",async()=>{
    vi.useFakeTimers();
    vi.stubGlobal("window",globalThis);
    const close=vi.fn();
    vi.stubGlobal("fetch",vi.fn(async()=>({ok:true,blob:async()=>({})})));
    vi.stubGlobal("createImageBitmap",async()=>({close}));
    const detail=tailoring("harbor",new THREE.MeshStandardMaterial());
    try{
      detail.update(1600,.016,undefined,undefined,true);
      expect(fetch).not.toHaveBeenCalled();
      detail.update(5,.016);
      await vi.advanceTimersByTimeAsync(0);
      detail.update(5,.016);
      const source=detail.uniforms.uFabricColor.value;
      const total=fetch.mock.calls.length;
      expect(total).toBeGreaterThan(2);
      detail.update(1600,.016,undefined,undefined,true);
      await vi.advanceTimersByTimeAsync(30000);
      expect(close).not.toHaveBeenCalled();
      detail.update(4,.016);
      expect(detail.uniforms.uFabricColor.value).toBe(source);
      expect(fetch).toHaveBeenCalledTimes(total);
      detail.update(1600,.016);
      vi.advanceTimersByTime(4000);
      expect(close).toHaveBeenCalledTimes(total);
    }finally{
      detail.dispose();
      vi.unstubAllGlobals();
      vi.useRealTimers();
    }
  });
  it("keeps colors with their request and releases every pending job if an image worker fails",async()=>{
    vi.useFakeTimers();
    vi.stubGlobal("window",globalThis);
    let worker;
    const stop=vi.fn(),requests=[];
    vi.stubGlobal("OffscreenCanvas",class {});
    vi.stubGlobal("Worker",class {
      constructor(){worker=this}
      postMessage(job){requests.push(job.id)}
      terminate(){stop()}
    });
    try{
      const one=opaquePlate(new Blob()),two=opaquePlate(new Blob()),three=opaquePlate(new Blob());
      expect(requests).toHaveLength(3);
      const pixels=new Uint8Array([70,90,95,255]);
      worker.onmessage({data:{id:requests[1],pixels:pixels.buffer,width:1,height:1}});
      const result=await two;
      expect(result.image.data).toEqual(pixels);
      expect(result.generateMipmaps).toBe(true);
      expect(result.magFilter).toBe(THREE.LinearFilter);
      worker.onerror();
      expect(await one).toBeUndefined();
      expect(await three).toBeUndefined();
      expect(stop).toHaveBeenCalledTimes(1);
      result.dispose();
    }finally{
      vi.unstubAllGlobals();
      vi.useRealTimers();
    }
  });
  it("closes late bitmaps when a close-up leaves before the decode completes",async()=>{
    vi.useFakeTimers();
    vi.stubGlobal("window",globalThis);
    vi.stubGlobal("fetch",async()=>({ok:true,blob:async()=>({})}));
    const finish=[],close=vi.fn();
    vi.stubGlobal("createImageBitmap",()=>new Promise(resolve=>finish.push(()=>resolve({close}))));
    const material=new THREE.MeshStandardMaterial();
    const detail=tailoring("artist",material);
    try{
      detail.update(1,.04);
      await vi.advanceTimersByTimeAsync(0);
      expect(finish.length).toBeGreaterThan(2);
      detail.dispose();
      await vi.advanceTimersByTimeAsync(4000);
      for(const done of finish)done();
      await vi.advanceTimersByTimeAsync(0);
      expect(close).toHaveBeenCalledTimes(finish.length);
      expect(detail.uniforms.uLoom.value.x).toBe(0);
    }finally{
      detail.dispose();
      material.dispose();
      vi.unstubAllGlobals();
      vi.useRealTimers();
    }
  });
  it("packs nine independent room interiors in the expected glazing grid",async()=>{
    const texture=image("interiors");
    const {width,height}=await texture.metadata();
    expect(width).toBe(height);
    expect(width%3).toBe(0);
    const side=width/3;
    const tiles=new Set();
    for(let i=0;i<9;i++){
      const image=await texture.clone()
        .extract({left:i%3*side,top:Math.floor(i/3)*side,width:side,height:side})
        .resize(8,8).raw().toBuffer();
      tiles.add(image.toString("base64"));
    }
    expect(tiles.size).toBe(9);
  });
  it("keeps all adult beach outfits separate from the inherited wardrobe",()=>{
    for(const [id,visitor] of Object.entries(coastWardrobe)){
      expect(visitor.age).toBeGreaterThanOrEqual(18);
      expect(residentModels).not.toContain(id);
      expect(residentModels).toContain(visitor.skin);
      expect(local("/visitors/"+id+".glb").toString("ascii",0,4)).toBe("glTF");
    }
  });
  it("retains silhouette cutouts on both botanical maps",async()=>{
    for(const name of ["sprigs","frond"]){
      const {data,info}=await image(name).extractChannel(3).raw().toBuffer({resolveWithObject:true});
      const area=info.width*info.height;
      expect(data.filter(x=>x<32).length).toBeGreaterThan(area*.15);
      expect(data.filter(x=>x>192).length).toBeGreaterThan(area*.07);
    }
    for(const geometry of [palmTrunk(),palmCrown()]){
      for(const attr of Object.values(geometry.attributes))expect(attr.array.every(Number.isFinite)).toBe(true);
      expect(geometry.index.array.every(i=>i<geometry.attributes.position.count)).toBe(true);
      geometry.dispose();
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
