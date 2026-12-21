import * as THREE from "three";
import {eyeY,eyeZ} from "./anime/head";

export function eyeLevel(mesh:THREE.SkinnedMesh) {
  const head=mesh.skeleton.getBoneByName("Head")!;
  return head.localToWorld(new THREE.Vector3(0,eyeY,eyeZ)).y;
}

const {smoothstep}=THREE.MathUtils;
export function blinkAt(time:number,seed:number){
  const cycle=3.08+(seed%185)*.014;
  const t=(time+(seed%819)*.027)%cycle;
  return smoothstep(t,0,.067)*(1-smoothstep(t,.078,.194));
}
