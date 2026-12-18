import {projectedShadows,penumbra,shadowVertex} from "./lampShadows";
import {footrestHeight} from "./seating";
import {useMemo,useRef} from "react";
import {useFrame} from "@react-three/fiber";
import * as THREE from "three";
import type {SupportPatch} from "./footPlant";
import type {WalkerPose} from "./pedestrians";

function contactMap(){
  const bytes=new Uint8Array(64*64*4);
  for(let y=0;y<64;y++)for(let x=0;x<64;x++){
    const r=Math.hypot(x-31.5,y-31.5)/32;
    bytes[(y*64+x)*4+3]=Math.round(255*Math.max(0,1-r*r)**2.66);
  }
  const tex=new THREE.DataTexture(bytes,64,64);
  tex.magFilter=tex.minFilter=THREE.LinearFilter;
  tex.needsUpdate=true;
  return tex;
}
const shadow=contactMap();
const corners=[[-1,1],[1,1],[1,-1],[-1,-1]];

// One draw for the body, both pressure areas under each shoe and the
// seat. Keep the exact ground sampler used by the ankle solver. A walker
// going uphill should neither drop a dark spot below the hill nor shadow
// a vertical step between a kerb and the road.
export function contactGeometry(){
  const mesh=new THREE.BufferGeometry();
  const p=new THREE.BufferAttribute(new Float32Array(6*4*3),3).setUsage(THREE.DynamicDrawUsage);
  const color=new THREE.BufferAttribute(new Float32Array(6*4*4),4).setUsage(THREE.DynamicDrawUsage);
  const index:number[]=[],uv:number[]=[];
  for(let i=0;i<24;i+=4){
    index.push(i,i+1,i+2,i,i+2,i+3);
    uv.push(0,1,1,1,1,0,0,0);
  }
  mesh.setAttribute("position",p);
  mesh.setAttribute("color",color);
  mesh.setAttribute("uv",new THREE.Float32BufferAttribute(uv,2));
  mesh.setIndex(index);
  mesh.boundingSphere=new THREE.Sphere(new THREE.Vector3(0,.28,.17),1.37);
  function update(body:WalkerPose,pads:SupportPatch[],near:boolean){
    const {groundAt,yaw,x,y,z}=body;
    const s=Math.sin(yaw),c=Math.cos(yaw);
    let count=0;
    function ellipse(cx:number,cz:number,angle:number,w:number,d:number,opacity:number,h?:number){
      const sin=Math.sin(angle),cos=Math.cos(angle);
      for(let j=0;j<4;j++){
        const u=corners[j][0]*w,v=corners[j][1]*d;
        const px=cx+u*cos+v*sin,pz=cz+v*cos-u*sin;
        const floor=h??(groundAt?groundAt(x+px*c+pz*s,z+pz*c-px*s)-y:0);
        p.setXYZ(count,px,THREE.MathUtils.clamp(floor,-.18,.66)+.004,pz);
        color.setW(count++,opacity);
      }
    }
    const sitting=body.sitting??0;
    ellipse(0,.018+sitting*.19,0,.547,.462,.419-.217*sitting);
    if(near){
      const rest=sitting>.43?footrestHeight(body.seatId):0;
      for(const pad of pads){
        const width=.106+Math.min(.07,pad.gap*.57);
        const strength=.77*Math.exp(-30*pad.gap)+.127*Math.exp(-10*pad.gap);
        ellipse(pad.x,pad.z,pad.yaw,width,.156+.55*pad.gap,strength,rest||undefined);
      }
      if(sitting>.88&&body.seatHeight!=null)
        ellipse(0,.009,0,.273,.205,.617*THREE.MathUtils.smoothstep(sitting,.88,1),body.seatHeight);
    }
    p.needsUpdate=color.needsUpdate=true;
    mesh.setDrawRange(0,count/4*6);
  }
  return {mesh,update};
}

export function ContactShade({body,pads,lamps,skeleton}:{
  body:WalkerPose;pads:SupportPatch[];lamps:THREE.Vector4[];skeleton:THREE.Skeleton;
}){
  const source=useRef<THREE.Mesh>(null);
  const projection=useMemo(()=>projectedShadows(skeleton),[skeleton]);
  const node=useRef<THREE.Mesh>(null);
  const data=useMemo(contactGeometry,[]);
  const world=useMemo(()=>new THREE.Vector3(),[]);
  useFrame(({camera})=>{
    const mesh=node.current;
    if(!mesh)return;
    if(source.current)source.current.visible=false;
    mesh.visible=!(body.lying||body.driving||body.dormant);
    if(!mesh.visible)return;
    const distance=mesh.getWorldPosition(world).distanceToSquared(camera.position);
    if(distance>48**2){mesh.visible=false;return}
    data.update(body,pads,distance<14**2);
    if(source.current&&distance<16**2)
      source.current.visible=projection.update(mesh,body,lamps,Math.sqrt(distance));
  });
  return <>
    <mesh ref={source} geometry={projection.mesh} visible={false} raycast={()=>{}}>
      <shaderMaterial uniforms={projection.uniforms} vertexShader={shadowVertex} fragmentShader={penumbra}
        transparent depthWrite={false} polygonOffset polygonOffsetFactor={-1}/>
    </mesh>
    <mesh ref={node} geometry={data.mesh} raycast={()=>{}}>
      <meshBasicMaterial map={shadow} vertexColors transparent depthWrite={false} polygonOffset polygonOffsetFactor={-1}/>
    </mesh>
  </>;
}
