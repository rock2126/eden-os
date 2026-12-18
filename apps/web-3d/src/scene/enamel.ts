import * as THREE from "three";
import {faceOf} from "./facialShape";

// A short maxillary arch in eye-spacing units. The lip hides the roots.
// Smooth bevels stop each crown catching a razor-thin line of light.
function crowns(){
  const positions:number[]=[],colors:number[]=[],triangles:number[]=[];
  const steps=20;
  const round=(x:number)=>Math.sign(x)*Math.pow(Math.abs(x),.48);
  for(const sign of [-1,1]){
    let edge=.0007;
    for(const [i,width] of [.132,.102,.103,.096].entries()){
      const half=width/2;
      const x0=edge+half;
      const y0=[0,.009,.003,.011][i];
      const bottom=positions.length/3;
      for(const [j,[y,r,illumination]] of [
        [.003,.57,.47],[0,.77,.84],[.007,.946,1],[.031,1,.9],[.082,.976,.46],[.174,.79,.19],
      ].entries()){
        for(let k=0;k<steps;k++){
          const angle=Math.PI*2*k/steps;
          const a=round(Math.cos(angle)),b=round(Math.sin(angle));
          const x=x0+sign*r*half*a;
          const z=.036*(r*b-1)-.844*x*x;
          const bevel=.005*a*a+(i===2?.022*a*a:0);
          positions.push(sign*x,y+y0+bevel+.003*sign*a,z);
          const tint=illumination*(.83-.097*i)*(.43+.57*Math.max(0,b));
          colors.push(tint,tint*.845,tint*.734);
          const m=bottom+j*steps+k,n=bottom+j*steps+(k+1)%steps;
          if(j>0)triangles.push(m-steps,m,n,m-steps,n,n-steps);
          else if(k>0&&k<steps-1)triangles.push(bottom,m,n);
        }
      }
      edge+=width+.001;
    }
  }
  const shape=new THREE.BufferGeometry();
  shape.setAttribute("position",new THREE.Float32BufferAttribute(positions,3));
  shape.setAttribute("color",new THREE.Float32BufferAttribute(colors,3));
  shape.setIndex(triangles);
  shape.computeVertexNormals();
  return shape;
}

const arch=crowns();
const enamel=new THREE.MeshStandardMaterial({color:"#9e8e86",vertexColors:true,roughness:.88,metalness:0});
export function attachTeeth(body:THREE.SkinnedMesh,head:THREE.Bone){
  const {frame,landmarks}=faceOf(body.geometry);
  const i=landmarks.get(29617*65536+22577);
  if(i===undefined)throw Error("Missing upper lip");
  const teeth=new THREE.Mesh(arch,enamel);
  const system=body.skeleton;
  const bind=system.boneInverses[system.bones.indexOf(head)].clone().multiply(body.bindMatrix);
  teeth.position.fromBufferAttribute(body.geometry.attributes.position,i);
  teeth.position.y-=.015*frame.w;
  teeth.position.z-=.113*frame.w;
  teeth.position.applyMatrix4(bind);
  teeth.scale.setScalar(frame.w*bind.getMaxScaleOnAxis());
  teeth.raycast=()=>{};
  teeth.receiveShadow=true;
  teeth.name="Maxillary arch";
  head.add(teeth);
  return teeth;
}
