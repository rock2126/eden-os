import {useFrame} from "@react-three/fiber";
import {useRef,type ReactNode} from "react";
import type {Group} from "three";

// Switch batches without remounting simulations or recompiling materials.
// Hysteresis avoids flickering when orbiting along a range boundary.
export function StreetDetail({x,z,range,children,distant}:{
  x:number;z:number;range:number;children:ReactNode;distant?:ReactNode;
}){
  const near=useRef<Group>(null),far=useRef<Group>(null);
  useFrame(({camera})=>{
    const g=near.current;
    if(!g)return;
    const p=camera.position;
    const on=(p.x-x)**2+(p.z-z)**2+p.y*p.y<(range+(g.visible?3:0))**2;
    g.visible=on;
    if(far.current)far.current.visible=!on;
  },-.04);
  return <>
    <group ref={near}>{children}</group>
    {distant&&<group ref={far} visible={false}>{distant}</group>}
  </>;
}
