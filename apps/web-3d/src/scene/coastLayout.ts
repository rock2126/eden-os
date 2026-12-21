import * as THREE from "three";
import {ground} from "./geometry";
import {beachHeight} from "./terrain";

// Shared footprints for the parasols, furniture, navigation and Rapier.
export const umbrellas=[-24,-17,-10,-3,15,22,29].map((x,i)=>{
  const z=39.35+.58*Math.sin(i*3.7);
  return {x,z,y:beachHeight(x,z),color:["#984330","#235266","#bc8242","#b8493b","#317061","#b98950","#2e4e67"][i]};
});
// Two reclining seats, with a clear walking lane on their seaward side.
// The mesh, reservation, collision and foot placement use this same plan.
export const sandSeats=([["lagoon",0,-1],["coral",5,1]] as const).map(([name,index,side])=>{
  const {x,y,z}=umbrellas[index];
  return {name,x:x+.923*side,y:y+.418,z:z+.607,side,index};
});
export const beachFurniture=umbrellas.flatMap(({x,z,y},index)=>[
  [x,z,.125,.125,2.51,y],
  [x,z+1.077,.475,.482,.479,y],
  ...[-1,1].map(side=>{
    const seat=sandSeats.find(a=>a.index===index&&a.side===side);
    return seat?[seat.x,seat.z+.054,.781,1.81,.978,y]:[x+side*.923,z+.608,.795,2.062,.43,y];
  })
]);

const extent={x:-62,z:33,width:130,depth:26,nx:320,nz:100};

export function shoreMesh(){
  const {x,z,width,depth,nx,nz}=extent;
  const geometry=ground(width,depth,4.18,nx,nz).translate(x+width/2,0,z+depth/2);
  const p=geometry.attributes.position;
  for(let i=0;i<p.count;i++)p.setY(i,beachHeight(p.getX(i),p.getZ(i)));
  geometry.computeVertexNormals();
  return geometry;
}

// The first two metres below the waterline share the rendered sand grid.
// Sampling at texel centres keeps the edge of the wash fixed in world space
// even when the camera re-centres the much coarser, moving sea mesh.
export function shoreDepth(){
  const {x,z,width,depth,nx,nz}=extent;
  const data=new Uint8Array((nx+1)*(nz+1));
  for(let j=0;j<=nz;j++)for(let i=0;i<=nx;i++){
    const bed=beachHeight(x+width*i/nx,z+depth*j/nz);
    data[j*(nx+1)+i]=Math.min(255,Math.round(-bed*127.5));
  }
  const map=new THREE.DataTexture(data,nx+1,nz+1,THREE.RedFormat);
  map.minFilter=map.magFilter=THREE.LinearFilter;
  map.needsUpdate=true;
  const dx=nx/(width*(nx+1)),dz=nz/(depth*(nz+1));
  const uv=new THREE.Vector4(dx,dz,.5/(nx+1)-x*dx,.5/(nz+1)-z*dz);
  return {map,uv};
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
