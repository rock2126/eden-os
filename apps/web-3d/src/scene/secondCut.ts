import {BufferAttribute,BufferGeometry} from "three";
import {MeshoptDecoder} from "three/examples/jsm/libs/meshopt_decoder.module.js";
import type {ResidentModel} from "@eden/shared";

// A compact difference against the high-detail base. The first 28 bytes
// describe the base and the two meshopt streams. A bit per triangle keeps
// the inherited face, hands, hair and shoes on the original vertex indices.
export function fitCloth(base:BufferGeometry,data:ArrayBuffer){
  const [version,original,source,count,indexCount,length,female]=new Uint32Array(data,0,7);
  if(version!==0x31444557||original!==base.attributes.position.count||source!==base.index?.count||
    !count||count+original>65535||indexCount>source*2||indexCount%3)throw new Error("Incompatible garment");
  const offset=28+Math.ceil(source/24);
  const used=new Uint8Array(data,28,offset-28);
  const additions=new Uint8Array(count*28);
  const indices=new Uint16Array(indexCount);
  MeshoptDecoder.decodeGltfBuffer(additions,count,28,new Uint8Array(data,offset,length),"ATTRIBUTES");
  MeshoptDecoder.decodeGltfBuffer(new Uint8Array(indices.buffer),indexCount,2,new Uint8Array(data,offset+length),"TRIANGLES");
  const geo=new BufferGeometry();
  const stride=28;
  let start=0;
  for(const key of ["position","normal","uv","skinIndex","skinWeight","_shelter"]){
    const src=base.attributes[key];
    const size=src.itemSize;
    const packed="isInterleavedBufferAttribute" in src;
    const num=packed?src.data.stride:size,from=packed?src.offset:0;
    const input=src.array;
    const Type=input.constructor as Uint8ArrayConstructor|Uint16ArrayConstructor|Int16ArrayConstructor;
    const result=new Type((original+count)*size);
    if(packed){
      for(let i=0;i<original;i++)for(let k=0;k<size;k++)result[i*size+k]=input[i*num+from+k];
    }else result.set(input);
    const detail=new Type(additions.buffer);
    const step=stride/Type.BYTES_PER_ELEMENT;
    const origin=start/Type.BYTES_PER_ELEMENT;
    for(let i=0;i<count;i++)for(let k=0;k<size;k++)result[(original+i)*size+k]=detail[origin+i*step+k];
    geo.setAttribute(key,new BufferAttribute(result,size,src.normalized));
    start+=Type.BYTES_PER_ELEMENT*size;
  }
  const keep=(j:number)=>used[j>>3]&(1<<(j%8));
  let n=0;
  for(let j=0;j<source/3;j++)if(keep(j))n+=3;
  const triangles=new Uint16Array(n+indexCount);
  triangles.set(indices,n);
  let at=0;
  for(let j=0;j<source/3;j++)if(keep(j)){
    triangles[at++]=base.index.array[j*3];
    triangles[at++]=base.index.array[j*3+1];
    triangles[at++]=base.index.array[j*3+2];
  }
  geo.setIndex(new BufferAttribute(triangles,1));
  return {geo,cut:female?"female_casualsuit01":"male_casualsuit06"};
}

const clothFiles=new Map<ResidentModel,Promise<ArrayBuffer>>();
function request(model:ResidentModel){
  const prior=clothFiles.get(model);
  if(prior)return prior;
  const load=Promise.all([
    fetch("/materials/wardrobe/fit/"+model+".bin?v=2").then(r=>{
      if(!r.ok)throw Error("Unavailable garment "+model);
      return r.arrayBuffer();
    }),MeshoptDecoder.ready,
  ]).then(([data])=>data);
  clothFiles.set(model,load);
  load.catch(()=>clothFiles.delete(model));
  return load;
}

// Keep the current outfit until the complete replacement has arrived.
// Never suspend the actor, or rebuild the skeleton in the middle of a step.
export function createChange(model:ResidentModel,body:BufferGeometry){
  let active:ReturnType<typeof fitCloth>|undefined;
  let deferred=false,retry=0,serial=0;
  function dispose(){
    serial++;
    deferred=false;
    active?.geo.dispose();
    active=undefined;
  }
  function choose(needed:boolean,d2:number,time:number){
    if((!needed||d2>841)&&(active||deferred))dispose();
    if(needed&&d2<625&&!active&&!deferred&&time>retry){
      const ticket=++serial;
      deferred=true;
      request(model).then(data=>{
        if(ticket===serial)active=fitCloth(body,data);
      }).catch(error=>{
        if(ticket===serial){
          console.warn("Resident keeps their current outfit",error);
          retry=time+45;
        }
      }).finally(()=>{if(ticket===serial)deferred=false});
    }
    return needed?active:undefined;
  }
  return {choose,dispose};
}
