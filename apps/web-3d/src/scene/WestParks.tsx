import type {LightMap} from "./streetLight";
import {memo,useMemo,useRef} from "react";
import {useFrame} from "@react-three/fiber";
import * as THREE from "three";
import {Fountain} from "./Fountain";
import {promenade} from "./parks";
import {Surface} from "./Surface";
import {Trees} from "./Vegetation";
import {useAtmosphere} from "./Atmosphere";
import {useCityTextures} from "./cityTextures";

export const WestParks=memo(function WestParks({street}:{street:LightMap}){
  const {lights}=useAtmosphere();
  const tex=useCityTextures();
  const kit=useMemo(promenade,[]);
  const group=useRef<THREE.Group>(null);
  useFrame(({camera})=>{
    if(group.current)group.current.visible=camera.position.x< -131;
  });
  return <group ref={group} name="喷泉与海堤花园">
    <mesh geometry={kit.masonry} castShadow receiveShadow><Surface street={street} kind="cement" roughness={.753}/></mesh>
    <mesh geometry={kit.wood} castShadow receiveShadow><Surface street={street} kind="walnut" roughness={.637}/></mesh>
    <mesh geometry={kit.metal} castShadow receiveShadow><Surface street={street} kind="steel" metalness={.382}/></mesh>
    <mesh geometry={kit.light}><meshBasicMaterial vertexColors color={new THREE.Color().setScalar(.34+3.11*lights)}/></mesh>
    <mesh geometry={kit.grass} receiveShadow><meshStandardMaterial map={tex.grass} vertexColors roughness={.913}/></mesh>
    <mesh geometry={kit.grout} receiveShadow><meshStandardMaterial vertexColors roughness={.758}/></mesh>
    <mesh geometry={kit.tile} receiveShadow><Surface street={street} kind="cement" roughness={.822} bevel={.003}/></mesh>
    <Trees trees={kit.oak} type="oak"/>
    <Trees trees={kit.palm} type="palm"/>
    <Trees trees={kit.shrubs} type="bush"/>
    <Fountain/>
  </group>;
});
