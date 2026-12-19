// node scripts/bake-shelter.mjs [model ...]
// Bake the fitted outfit and the body together. Work in metres in the same
// pose as the vertex shader, before the skeleton starts moving.
import {writeFileSync} from "node:fs";
import {basename} from "node:path";
import {MeshoptEncoder} from "meshoptimizer";
import {DoubleSide,MathUtils,Ray,Vector3} from "three";
import {forEachRig} from "./fitted-rigs.mjs";
const {smoothstep,clamp}=MathUtils;

// Cosine-weighted Fibonacci samples. The large and small radii isolate
// ambient sky loss (e.g. under the chin) from millimetre-scale creases.
// Reverse rays estimate optical thickness for backlit skin.
function bake(body,mesh){
  const {bvh,coverage}=body;
  const {uv,position,normal}=mesh.geometry.attributes;
  // Position quantization is folded into the inverse binds by glTF-Transform.
  const scale=mesh.skeleton.boneInverses[0].getMaxScaleOnAxis();
  const point=new Vector3(),n=new Vector3(),ray=new Ray(),x=new Vector3(),y=new Vector3();
  const data=new Uint8Array(position.count*4);
  const near=.00052,far=.155;
  for(let i=0;i<position.count;i++){
    if(body.normal===normal)point.fromBufferAttribute(body.points,i);
    else point.fromBufferAttribute(position,i).multiplyScalar(scale);
    n.fromBufferAttribute(normal,i).normalize();
    x.set(0,0,1);
    if(Math.abs(n.z)>.96)x.set(0,1,0);
    x.cross(n).normalize();
    y.crossVectors(n,x);
    let sky=0,cavity=0,short=0,thin=0;
    const skin=uv.getX(i)<.5&&uv.getY(i)<2/3;
    const count=body.normal===normal?(skin?84:56):32;
    ray.origin.copy(point).addScaledVector(n,near);
    for(let j=0;j<count;j++){
      const a=j*2.399963229728653,r2=(j+.5)/count,r=Math.sqrt(r2);
      const dir=ray.direction.copy(n).multiplyScalar(Math.sqrt(1-r2))
        .addScaledVector(x,r*Math.cos(a)).addScaledVector(y,r*Math.sin(a));
      const hit=bvh.raycastFirst(ray,DoubleSide,near,far);
      if(hit){
        const d=hit.distance;
        const opacity=coverage(hit);
        const occ=opacity*(1-smoothstep(d,.006,far));
        sky+=occ*(.65+.35*dir.y);
        short+=occ;
        cavity+=opacity*(1-smoothstep(d,.001,.022));
      }
      if(skin&&j<count*.31){
        ray.origin.copy(point).addScaledVector(n,-near);
        dir.negate();
        const back=bvh.raycastFirst(ray,DoubleSide,near,.042);
        if(back&&back.uv.y<2/3&&back.uv.x<.5)thin+=1-smoothstep(back.distance,.003,.031);
        ray.origin.copy(point).addScaledVector(n,near);
      }
    }
    const put=(j,v)=>{data[4*i+j]=Math.round(63*clamp(v,0,1))*4};
    put(0,short/count);
    put(1,thin/Math.ceil(count*.31));
    put(2,cavity/count);
    put(3,sky/count);
  }
  return data;
}

// Append two meshopt streams. Leave joint order, vertex order, the embedded
// images and their original encodings intact. A rebake replaces just our tail.
function store(file,raw,streams){
  const end=20+raw.readUInt32LE(12);
  const pack=JSON.parse(raw.subarray(20,end));
  const [bin,decoded]=pack.buffers;
  const prim=pack.meshes.map(mesh=>mesh.primitives[0]);
  if(prim[0].attributes._SHELTER!==undefined){
    for(const p of prim.slice().reverse()){
      if(p.attributes._SHELTER!==pack.accessors.length-1 ||
        pack.accessors.at(-1).bufferView!==pack.bufferViews.length-1)throw Error("Unexpected GLB order");
      delete p.attributes._SHELTER;
      pack.accessors.pop();
      const v=pack.bufferViews.pop();
      bin.byteLength=v.extensions.EXT_meshopt_compression.byteOffset;
      decoded.byteLength=v.byteOffset;
    }
  }
  const parts=[raw.subarray(end+8,end+8+bin.byteLength)];
  for(let i=0;i<streams.length;i++){
    const bytes=streams[i],count=bytes.length/4;
    const encoded=MeshoptEncoder.encodeGltfBuffer(bytes,count,4,"ATTRIBUTES");
    const pad=Buffer.alloc((4-encoded.length%4)%4);
    const extension={buffer:0,byteOffset:bin.byteLength,byteLength:encoded.length,byteStride:4,count,mode:"ATTRIBUTES"};
    const view={buffer:1,byteOffset:decoded.byteLength,byteLength:bytes.length,byteStride:4,
      target:34962,extensions:{EXT_meshopt_compression:extension}};
    const bufferView=pack.bufferViews.push(view)-1;
    const accessor={type:"VEC4",componentType:5121,normalized:true,count,bufferView};
    prim[i].attributes._SHELTER=pack.accessors.push(accessor)-1;
    bin.byteLength+=encoded.length+pad.length;
    decoded.byteLength+=bytes.length;
    parts.push(encoded,pad);
  }
  const json=Buffer.from(JSON.stringify(pack));
  const pad=Buffer.alloc((4-json.length%4)%4,32);
  const len=json.length+pad.length;
  const header=Buffer.from(new Uint32Array([0x46546c67,2,28+len+bin.byteLength,len,0x4e4f534a]).buffer);
  const binary=Buffer.from(new Uint32Array([bin.byteLength,0x004e4942]).buffer);
  const result=Buffer.concat([header,json,pad,binary,...parts]);
  writeFileSync(file,result);
  console.log(basename(file),result.length-raw.length,"bytes");
}

await MeshoptEncoder.ready;
await forEachRig(({file,raw,body,distant,field})=>{
  store(file,raw,[bake(field,body),bake(field,distant)]);
});
