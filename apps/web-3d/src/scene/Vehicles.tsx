import * as THREE from "three";
export interface DriveState {
  speed:number;
  acceleration:number;
  steer:number;
  distance:number;
}

function contact(){
  const bytes=new Uint8Array(64*128*4);
  for(let y=0;y<128;y++)for(let x=0;x<64;x++){
    const dist=Math.max(Math.abs(x-31.5)/32,Math.abs(y-63.5)/64);
    bytes[(x+y*64)*4+3]=175*(1-THREE.MathUtils.smoothstep(dist,.48,.99));
  }
  const t=new THREE.DataTexture(bytes,64,128);
  t.magFilter=t.minFilter=THREE.LinearFilter;
  t.needsUpdate=true;
  return t;
}
const undercarriage=contact();

export function VehicleShadow(){
  return (
    <mesh rotation={[-Math.PI/2,0,0]} position={[0,.05,0]} raycast={()=>{}}>
      <planeGeometry args={[2.72,5.49]}/>
      <meshBasicMaterial map={undercarriage} transparent depthWrite={false}/>
    </mesh>
  );
}

