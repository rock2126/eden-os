import * as THREE from "three";
import {ground} from "./geometry";
import {beachHeight} from "./terrain";

// Shared footprints for the parasols, furniture, navigation and Rapier.
export const umbrellas=[-24,-17,-10,-3,15,22,29].map((x,i)=>{
  const z=39.35+.58*Math.sin(i*3.7);
  return {x,z,y:beachHeight(x,z),color:["#984330","#235266","#bc8242","#b8493b","#317061","#b98950","#2e4e67"][i]};
});
export const beachFurniture=umbrellas.flatMap(({x,z,y})=>[
  [x,z,.125,.125,2.51,y],
  [x,z+1.077,.475,.482,.479,y],
  ...[-1,1].map(s=>[x+s*.923,z+.608,.795,2.062,.43,y])
]);

export function shoreMesh(){
  const geometry=ground(130,26,4.18,320,100).translate(3,0,46);
  const p=geometry.attributes.position;
  for(let i=0;i<p.count;i++)p.setY(i,beachHeight(p.getX(i),p.getZ(i)));
  geometry.computeVertexNormals();
  return geometry;
}

export function sandCollider():[Float32Array,Uint32Array]{
  const source=shoreMesh();
  const data=source.attributes.position.array as Float32Array;
  const index=Uint32Array.from(source.getIndex()!.array);
  source.dispose();
  return [data,index];
}

// Single shared uniform buffer. W is the radius, XYZ the current centre.
export const beachBalls=Array.from({length:5},()=>new THREE.Vector4(0,0,0,0));
