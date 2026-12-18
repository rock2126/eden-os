// Refit the interchangeable cotton set to the residents' existing skeletons.
// Only new vertices, triangles and a list of covered faces are shipped.
import {execFileSync} from "node:child_process";
import {readFileSync,writeFileSync,mkdirSync,mkdtempSync,rmSync,existsSync} from "node:fs";
import {fileURLToPath} from "node:url";
import {join} from "node:path";
import {tmpdir} from "node:os";
import {MeshoptEncoder} from "meshoptimizer";
import {Box3,Vector3,BufferGeometry,Float32BufferAttribute,DoubleSide,Ray,MathUtils} from "three";
import {MeshBVH} from "three-mesh-bvh";
import {forEachRig} from "./fitted-rigs.mjs";

const directory=fileURLToPath(new URL("../public/materials/wardrobe/fit/",import.meta.url));
const script=fileURLToPath(new URL("./fit-wardrobe.py",import.meta.url));
const work=mkdtempSync(join(tmpdir(),"eden-cloth-"));
mkdirSync(directory,{recursive:true});
const bytes=array=>new Uint8Array(array.buffer,array.byteOffset,array.byteLength);
const vertexKey=(u,v)=>Math.round(u*16383)*16384+Math.round(v*16383);
const triKey=(i,j,k)=>Math.min(i,j,k)*2**32+(i+j+k-Math.min(i,j,k)-Math.max(i,j,k))*65536+Math.max(i,j,k);

function dimples(vertices,indices){
  const g=new BufferGeometry();
  const pos=new Float32BufferAttribute(new Float32Array(vertices.length/16*3),3);
  for(let i=0;i<pos.count;i++)pos.setXYZ(i,...vertices.subarray(i*16,i*16+3));
  g.setAttribute("position",pos);
  g.setIndex(Array.from(indices));
  const bvh=new MeshBVH(g,{maxLeafTris:6});
  const ray=new Ray(),n=new Vector3(),a=new Vector3(),b=new Vector3();
  return i=>{
    n.fromArray(vertices,i*16+3).normalize();
    a.set(0,0,1);
    if(Math.abs(n.z)>.92)a.set(0,1,0);
    a.cross(n).normalize();
    b.crossVectors(n,a);
    ray.origin.fromBufferAttribute(pos,i).addScaledVector(n,.0006);
    let shelter=0,fine=0;
    const count=36;
    for(let j=0;j<count;j++){
      const r2=(j+.5)/count,r=Math.sqrt(r2),t=j*2.399963;
      ray.direction.copy(n).multiplyScalar(Math.sqrt(1-r2)).addScaledVector(a,r*Math.cos(t)).addScaledVector(b,r*Math.sin(t));
      const hit=bvh.raycastFirst(ray,DoubleSide,.00052,.155);
      if(hit){
        shelter+=1-MathUtils.smoothstep(hit.distance,.006,.155);
        fine+=1-MathUtils.smoothstep(hit.distance,.001,.022);
      }
    }
    return [shelter/count,fine/count];
  };
}

function bake(body,id){
  const root=join(work,id);
  if(!existsSync(root))return;
  const {joints,skinCount,cut}=JSON.parse(readFileSync(join(root,"fit.json")));
  const read=(name,Type=Float32Array)=>{
    const data=readFileSync(join(root,name));
    return new Type(data.buffer,data.byteOffset,data.byteLength/4);
  };
  const vertices=read("vertices"),triangles=read("indices",Uint32Array),cloth=read("cloth");
  const geo=body.geometry,{uv,position}=geo.attributes,base=geo.index.array;
  const bones=joints.map(name=>body.skeleton.bones.findIndex(b=>b.name===name));
  if(bones.some(i=>i<0))throw Error("Missing joint "+id);
  const bind=body.skeleton.boneInverses[bones[joints.indexOf("Hips")]].clone().multiply(body.bindMatrix).invert();
  const eyes=new Box3();
  const vertex=new Vector3();
  const map=new Map();
  for(let i=0;i<uv.count;i++){
    if(uv.getX(i)>.75&&uv.getX(i)<.875&&uv.getY(i)>2/3&&uv.getY(i)<5/6)
      eyes.expandByPoint(vertex.fromBufferAttribute(position,i));
    if(uv.getX(i)>=.5||uv.getY(i)>2/3)continue;
    const key=vertexKey(uv.getX(i),uv.getY(i));
    if(!map.has(key))map.set(key,[]);
    map.get(key).push(i);
  }
  // UV seam splits can share a value. Disambiguate by bind-space position.
  const old=new Vector3(),p=new Vector3();
  function match(u,v){
    const key=vertexKey(u,v);
    for(const i of map.get(key)??[])if(old.fromBufferAttribute(position,i).distanceToSquared(p)<1.e-7)return i;
    return -1;
  }
  const center=eyes.getCenter(new Vector3()),span=eyes.getSize(new Vector3());
  const eyeWidth=span.x-span.y;
  const patches=[],addresses=new Uint32Array(vertices.length/16);
  const shadow=dimples(vertices,triangles);
  let extraSkin=0;
  for(let i=0;i<addresses.length;i++){
    const offset=i*16,skin=i<skinCount;
    p.fromArray(vertices,offset).applyMatrix4(bind);
    const material=vertices.subarray(offset+6,offset+8);
    // The old cuffs and high collars cast contact shadows onto bare
    // wrists and necks. Resample the skin next to the new sleeve openings.
    const joint=joints[vertices[offset+8]];
    // The nape spans two joints. Some vertices that touched the raised
    // collar in the original GLB are weighted primarily to the head.
    const nape=joint==="Head"&&p.y<center.y-.91*eyeWidth&&p.z<eyes.max.z-1.85*eyeWidth;
    const redrape=skin&&(nape||/(ForeArm|Arm|Hand|Shoulder|Neck|Spine2)$/.test(joint));
    const shared=skin&&!redrape?match(material[0],material[1]):-1;
    if(shared>=0){addresses[i]=shared;continue}
    if(skin)extraSkin++;
    addresses[i]=position.count+patches.length;
    const block=Buffer.alloc(28);
    const normal=vertices.subarray(offset+3,offset+6);
    for(let k=0;k<3;k++){
      block.writeInt16LE(Math.round(p.getComponent(k)*32767),k*2);
      block.writeInt16LE(Math.round(normal[k]*32767),6+k*2);
    }
    for(let k=0;k<2;k++)block.writeUInt16LE(Math.round(material[k]*65535),12+k*2);
    let total=0;
    for(let k=0;k<4;k++){
      block[16+k]=bones[vertices[offset+8+k]];
      block[20+k]=Math.round(255*vertices[offset+12+k]);
      total+=block[20+k];
    }
    block[20]+=255-total;
    const [a,b]=shadow(i);
    block[24]=Math.round(a*63)*4;
    block[26]=Math.round(b*63)*4;
    block[25]=skin?0:Math.round(255*cloth[(i-skinCount)*2+1]);
    block[27]=skin?Math.round(a*127):Math.round(255*cloth[(i-skinCount)*2]);
    patches.push(block);
  }
  if(position.count+patches.length>=65536||extraSkin>4600)throw Error(id+" unexpected fit "+extraSkin);
  const kept=new Uint8Array(Math.ceil(base.length/24));
  const preserve=i=>{kept[i>>3]|=1<<(i%8)};
  const refs=new Map();
  for(let i=0;i<base.length;i+=3){
    if(uv.getY(base[i])>2/3)preserve(i/3);
    else if(uv.getX(base[i])<.5)refs.set(triKey(base[i],base[i+1],base[i+2]),i/3);
  }
  const extra=[];
  for(let i=0;i<triangles.length;i+=3){
    const a=addresses[triangles[i]],b=addresses[triangles[i+1]],c=addresses[triangles[i+2]];
    const slot=refs.get(triKey(a,b,c));
    if(slot!==undefined)preserve(slot);
    else extra.push(a,b,c);
  }
  const indices=new Uint16Array(extra);
  const attr=MeshoptEncoder.encodeGltfBuffer(Buffer.concat(patches),patches.length,28,"ATTRIBUTES");
  const encoded=MeshoptEncoder.encodeGltfBuffer(bytes(indices),indices.length,2,"TRIANGLES");
  const header=new Uint32Array([0x31444557,position.count,base.length,patches.length,indices.length,attr.length,cut.startsWith("female")?1:0]);
  const file=Buffer.concat([bytes(header),kept,attr,encoded]);
  writeFileSync(join(directory,id+".bin"),file);
  console.log(id,patches.length,extraSkin,extra.length/3,file.length+" bytes");
}

try {
  await MeshoptEncoder.ready;
  execFileSync(process.env.PYTHON||"python3",[script,work,...process.argv.slice(2)],{stdio:"inherit"});
  await forEachRig(({id,body})=>bake(body,id));
} finally {
  rmSync(work,{recursive:true,force:true});
}
