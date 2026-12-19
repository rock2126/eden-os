import {type WebGLRenderer,Vector2,DataTexture,LinearFilter,LinearMipmapLinearFilter} from "three";

type Decoded={id:number;width:number;height:number;pixels?:ArrayBuffer};
type Finish=(texture:DataTexture|undefined)=>void;
let decoder:Worker|undefined;
let ticket=0;
let disabled=false;
let idle:number|undefined;
const requests=new Map<number,Finish>();

function stop(){
  decoder?.terminate();
  decoder=undefined;
}

function fallback(){
  stop();
  disabled=true;
  for(const done of requests.values())done(undefined);
  requests.clear();
}

function decode({data:{id,width,height,pixels}}:MessageEvent<Decoded>){
  const done=requests.get(id);
  if(!done)return;
  requests.delete(id);
  if(!requests.size)idle=window.setTimeout(stop,10000);
  if(!pixels||pixels.byteLength!==width*height*4)return done(undefined);
  const texture=new DataTexture(new Uint8Array(pixels),width,height);
  texture.generateMipmaps=true;
  texture.minFilter=LinearMipmapLinearFilter;
  texture.magFilter=LinearFilter;
  texture.needsUpdate=true;
  done(texture);
}

export function opaquePlate(blob:Blob){
  if(disabled||typeof Worker==="undefined"||typeof OffscreenCanvas==="undefined")return;
  window.clearTimeout(idle);
  try{
    if(!decoder){
      decoder=new Worker(new URL("./plate.worker.ts",import.meta.url),{type:"module"});
      decoder.onmessage=decode;
      decoder.onerror=fallback;
      decoder.onmessageerror=fallback;
    }
    const id=++ticket;
    decoder.postMessage({id,blob});
    return new Promise<DataTexture|undefined>(done=>requests.set(id,done));
  }catch{
    fallback();
  }
}


// Keep the resident's ordinary atlas in use until the last row has a
// complete mip chain. Avoid a single transfer of 9 MiB on a moving shot.
const transferBytes=1024*1024;
export function uploadPlate(renderer:WebGLRenderer,texture:DataTexture,first:number){
  const {data,width,height}=texture.image;
  if(!(data instanceof Uint8Array)||data.byteLength<=transferBytes){
    renderer.initTexture(texture);
    return height;
  }
  if(!first){
    texture.source.dataReady=false;
    try{renderer.initTexture(texture)}finally{texture.source.dataReady=true}
  }
  const stride=4*width;
  const next=Math.min(height,first+Math.max(1,Math.floor(transferBytes/stride)));
  const rows=new DataTexture(data.subarray(first*stride,next*stride),width,next-first);
  const mips=texture.generateMipmaps;
  try{
    texture.generateMipmaps=mips&&next===height;
    // The row view remains CPU-only. Copying from the destination texture
    // itself would attempt a framebuffer copy in WebGLRenderer.
    renderer.copyTextureToTexture(rows,texture,null,new Vector2(0,first),0,0);
  }finally{
    texture.generateMipmaps=mips;
  }
  return next;
}
