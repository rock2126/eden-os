import {readFileSync,readdirSync} from "node:fs";
import {fileURLToPath} from "node:url";
import {basename} from "node:path";
import {GLTFLoader} from "three/examples/jsm/loaders/GLTFLoader.js";
import {MeshoptDecoder} from "three/examples/jsm/libs/meshopt_decoder.module.js";
import sharp from "sharp";
import {MeshBVH} from "three-mesh-bvh";
import {Box3, BufferGeometry, Float32BufferAttribute, MathUtils, MeshStandardMaterial, Vector3} from "three";

const {smoothstep,lerp}=MathUtils;
const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  .register(()=>({name:"bake",loadMaterial:async()=>new MeshStandardMaterial()}));

async function surface(mesh,id,raw){
  const end=20+raw.readUInt32LE(12);
  const pack=JSON.parse(raw.subarray(20,end));
  const texture=pack.textures[pack.materials[0].pbrMetallicRoughness.baseColorTexture.index];
  const image=pack.images[texture.extensions.EXT_texture_webp.source];
  const view=pack.bufferViews[image.bufferView],start=end+8+(view.byteOffset??0);
  const {data:alpha,info:{width,height}}=await sharp(raw.subarray(start,start+view.byteLength))
    .ensureAlpha().extractChannel(3).raw().toBuffer({resolveWithObject:true});
  // Hair cards can be centimetres wider than the visible strands. Test
  // opacity at the actual ray hit so their corners never darken a cheek.
  function coverage(hit){
    const {x,y}=hit.uv;
    if(x>=.5 || y<=2/3)return 1;
    const a=alpha[Math.floor(y*height)*width+Math.floor(x*width)]/255;
    return smoothstep(a,.205,.886)*.82;
  }
  const shape=mesh.geometry,{uv,position,normal}=shape.attributes;
  // Position quantization is folded into the inverse binds by glTF-Transform.
  const scale=mesh.skeleton.boneInverses[0].getMaxScaleOnAxis();
  const eyes=new Box3(),p=new Vector3();
  const occluder=[],points=new Float32BufferAttribute(new Float32Array(position.count*3),3);
  for(let i=0;i<uv.count;i++){
    const u=uv.getX(i),v=uv.getY(i);
    // Brow, lash and eyelid cards have cut-outs. Use the socket itself.
    if(u>.75&&v>2/3){
      if(u<.875&&v<5/6)eyes.expandByPoint(p.fromBufferAttribute(position,i));
      continue;
    }
    occluder[i]=true;
  }
  const centre=eyes.getCenter(new Vector3()),span=eyes.getSize(new Vector3());
  centre.z=eyes.max.z;
  const w=span.x-span.y;
  const part=id==="coral"?.95:id==="journal"?1:["pearl","designer","dawn"].includes(id)?.9:
    ["student","broker"].includes(id)?.802:0;
  for(let i=0;i<position.count;i++){
    p.fromBufferAttribute(position,i);
    if(uv.getX(i)<.5&&uv.getY(i)>2/3){
      p.sub(centre).divideScalar(w);
      const {x,y,z}=p;
      const f=smoothstep(z,-1.18,.16)*(1-smoothstep(x,.27,.851))*(1-smoothstep(y,.1,1.51));
      const lift=1-smoothstep(y,-.16,1.23);
      const a=f*lerp(.268,.057+.201*lift,part);
      const sweep=-part*(.32+.429*lift)*f;
      const depth=-(y+.18)*Math.sin(a)+(z+1.18)*Math.cos(a);
      p.x=x*Math.cos(sweep)+depth*Math.sin(sweep);
      p.y=(y+.18)*Math.cos(a)+(z+1.18)*Math.sin(a)-.18+part*f*(.106-.139*p.x);
      p.z=depth*Math.cos(sweep)-x*Math.sin(sweep)-1.18;
      p.multiplyScalar(w).add(centre);
    }
    points.setXYZ(i,p.x*scale,p.y*scale,p.z*scale);
  }
  const indices=[];
  for(let i=0;i<shape.index.count;i+=3){
    const a=shape.index.getX(i);
    if(occluder[a])indices.push(a,shape.index.getX(i+1),shape.index.getX(i+2));
  }
  const g=new BufferGeometry();
  g.setAttribute("position",points);
  g.setAttribute("uv",uv);
  g.setIndex(indices);
  return {bvh:new MeshBVH(g,{maxLeafTris:6}),coverage,points,normal,uv,centre:centre.multiplyScalar(scale),spacing:w*scale};
}

export async function forEachRig(callback){
  const ids=process.argv.slice(2);
  for(const section of ["residents","visitors","tennis"]){
    const dir=fileURLToPath(new URL("../public/"+section+"/",import.meta.url));
    for(const name of readdirSync(dir).filter(n=>n.endsWith(".glb"))){
      const id=basename(name,".glb");
      if(ids.length&&!ids.includes(id))continue;
      const raw=readFileSync(dir+name);
      const {scene}=await loader.parseAsync(raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.length),"");
      scene.updateMatrixWorld(true);
      const body=scene.getObjectByName("Citizen"),distant=scene.getObjectByName("Distant");
      const field=await surface(body,id,raw);
      await callback({id,body,distant,field,file:dir+name,raw});
    }
  }
}
