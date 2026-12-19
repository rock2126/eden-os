import {useFrame} from "@react-three/fiber";
import {useEffect,useMemo} from "react";
import {WebGLRenderTarget,type Object3D} from "three";

// A camera cut can bring several new shader variants into view on one
// frame. Submit links ahead of time, including normally hidden details
// (lashes, teeth, individual locks). Do not draw or change their LOD.
export const beforeCut={prepareForCut:true};

export function ShotPreparation(){
  const plan=useMemo(()=>({
    buffer:new WebGLRenderTarget(1,1,{depthBuffer:false}),
    seen:new WeakSet<Object3D>(),queue:[] as Object3D[],scan:0,time:0,submit:0,
  }),[]);
  useEffect(()=>()=>plan.buffer.dispose(),[plan]);
  useFrame(({camera,scene,gl},delta)=>{
    if(plan.scan===4&&!plan.queue.length)return;
    plan.time+=Math.min(delta,.1);
    if(plan.time<1.2||plan.time<plan.submit||delta>.035)return;
    if(plan.scan<4&&plan.time>=1.2+plan.scan*2.6){
      // Later passes cover rigs mounted behind asset suspense boundaries.
      scene.traverseVisible(object=>{
        if(!object.userData.prepareForCut||plan.seen.has(object))return;
        if(!object.children.length&&!('material' in object))return;
        plan.seen.add(object);
        plan.queue.push(object);
      });
      plan.scan++;
    }
    const part=plan.queue.shift();
    if(!part)return;
    let root=part;
    while(root.parent)root=root.parent;
    if(root!==scene)return;
    const previous=gl.getRenderTarget();
    try{
      // Match the composer's linear render target. Compiling against
      // the canvas creates an sRGB program that the shot cannot reuse.
      gl.setRenderTarget(plan.buffer);
      gl.compile(part,camera,scene);
    }finally{
      gl.setRenderTarget(previous);
    }
    plan.submit=plan.time+.243;
  });
  return null;
}
