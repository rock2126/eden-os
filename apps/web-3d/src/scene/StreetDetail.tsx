import {useFrame,useThree} from "@react-three/fiber";
import {useLayoutEffect,useRef,type ReactNode} from "react";
import type {Group} from "three";
import {registerReflection} from "./reflection";

// Coordinates are the world-space centre of this cluster. Lights remain
// outside it so changing detail never changes the number of shader lights.
export function StreetDetail({x,z,mirror=0,range,children}:{
  x:number;z:number;mirror?:number;range?:number;children:ReactNode;
}){
  const ref=useRef<Group>(null);
  const scene=useThree(s=>s.scene);
  useLayoutEffect(()=>registerReflection(scene,ref.current!,x,z,mirror),[scene,x,z,mirror]);
  useFrame(({camera})=>{
    const g=ref.current;
    if(!g||range===undefined)return;
    const p=camera.position;
    g.visible=(p.x-x)**2+(p.z-z)**2+p.y*p.y<(range+(g.visible?2:0))**2;
  });
  return <group ref={ref}>{children}</group>;
}
