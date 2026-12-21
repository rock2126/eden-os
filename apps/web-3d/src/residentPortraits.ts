import { useCallback, useSyncExternalStore } from "react";
import * as THREE from "three";
import cards from "./residentCards.json";
import { currentLook } from "./residents";
import { residentSeed,type AgentProfile,type ResidentAppearance } from "@eden/shared";

// Only build a portrait when the corresponding card is visible. A single
// GPU readback per idle callback keeps the cost out of the first city frame.
const portraits=new Map<number,string>();
const listeners=new Map<number,Set<()=>void>>();
const renderers=new Map<number,()=>void>();
const waiting=new Set<number>();
let scheduled=false;

function queue(seed:number){
  if(portraits.has(seed)||!renderers.has(seed)||!listeners.has(seed))return;
  waiting.add(seed);
  scheduleNext();
}

function scheduleNext(){
  if(scheduled||!waiting.size)return;
  scheduled=true;
  const advance=()=>{
    scheduled=false;
    const seed=waiting.values().next().value;
    if(seed===undefined)return;
    waiting.delete(seed);
    try {
      if(listeners.has(seed)&&!portraits.has(seed))renderers.get(seed)?.();
    } finally {
      scheduleNext();
    }
  };
  if(window.requestIdleCallback)window.requestIdleCallback(advance,{timeout:250});
  else window.setTimeout(advance,65);
}

// A shipped headshot is usable only for the exact combination of
// geometry, skin and clothes that was rendered into it. This also avoids
// GPU readbacks when a list containing the original 24 people opens.
export const portraitKey=(look:ResidentAppearance)=>residentSeed(JSON.stringify(look));
export function registerPortrait(look:ResidentAppearance,render:()=>void) {
  const seed=portraitKey(look);
  if(seed===cards[look.model]||portraits.has(seed))return;
  renderers.set(seed,render);
  queue(seed);
  return ()=>{
    if(renderers.get(seed)===render)renderers.delete(seed);
  };
}

export function usePortrait(person:AgentProfile) {
  const look=currentLook(person);
  const {model}=look,seed=portraitKey(look);
  const subscribe=useCallback((listener:()=>void)=>{
    const group=listeners.get(seed)??new Set<()=>void>();
    listeners.set(seed,group);
    group.add(listener);
    queue(seed);
    return ()=>{
      group.delete(listener);
      if(!group.size)listeners.delete(seed);
    };
  },[seed]);
  return useSyncExternalStore(subscribe,()=>portraits.get(seed)??`/residents/${model}.webp?v=${cards[model]}`);
}

// New citizens have a personalized material and silhouette. Capture their
// portrait once while rendering the loaded rig, without a second WebGL context.
export function renderPortrait(gl:THREE.WebGLRenderer,look:ResidentAppearance,build:()=> {
  root:THREE.Object3D;mesh:THREE.SkinnedMesh;dispose:()=>void;
  gait:(t:number,dt:number,speed:number,activity:"portrait",selected:boolean)=>number
}){
  const key=portraitKey(look);
  if(gl.getContext().isContextLost() || portraits.has(key))return;
  const size=256;
  const canvas=document.createElement("canvas");
  canvas.width=canvas.height=size;
  const ctx=canvas.getContext("2d");
  if(!ctx)return;
  const scene=new THREE.Scene();
  const rig=build();
  const target=new THREE.WebGLRenderTarget(size,size,{colorSpace:THREE.SRGBColorSpace,samples:2});
  const prior=gl.getRenderTarget();
  const autoClear=gl.autoClear;
  try{
    const camera=new THREE.OrthographicCamera(-.192,.192,.192,-.192,.1,5);
    const light=new THREE.DirectionalLight(0xfff6e0,2.78);
    light.position.set(-.66,.75,.8);
    const rim=new THREE.DirectionalLight(0xd8e9ff,1.75);
    rim.position.set(1,.75,-.45);
    scene.background=new THREE.Color("#c6d5d6");
    scene.add(rig.root,light,rim,new THREE.HemisphereLight("#f4faff","#ffddba",1.64));
    rig.root.rotation.y=-.214;
    rig.gait(5,.8,0,"portrait",false);
    scene.updateMatrixWorld(true);
    rig.mesh.skeleton.getBoneByName("Head")!.getWorldPosition(camera.position);
    camera.position.y+=.055;
    camera.position.z=.71;
    gl.setRenderTarget(target);
    gl.autoClear=true;
    gl.render(scene,camera);
    const bytes=new Uint8Array(size*size*4);
    gl.readRenderTargetPixels(target,0,0,size,size,bytes);
    const frame=ctx.createImageData(size,size);
    for(let i=0;i<size;i++) frame.data.set(bytes.subarray(i*size*4,(i+1)*size*4),(size-1-i)*size*4);
    ctx.putImageData(frame,0,0);
    portraits.set(key,canvas.toDataURL("image/webp",.93));
    for(const listener of listeners.get(key)??[])listener();
  }finally{
    gl.setRenderTarget(prior);
    gl.autoClear=autoClear;
    target.dispose();
    rig.dispose();
  }
}
