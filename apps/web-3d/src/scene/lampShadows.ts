import * as THREE from "three";
import type {WalkerPose} from "./pedestrians";

const {clamp,smoothstep}=THREE.MathUtils;
const joints=[
  "Hips","Spine2","Neck","Head",
  "LeftArm","LeftForeArm","LeftHand","RightArm","RightForeArm","RightHand",
  "LeftUpLeg","LeftLeg","LeftFoot","LeftToeBase","RightUpLeg","RightLeg","RightFoot","RightToeBase"
];
const radii=[.168,.192,.066,.116, .085,.059,.061,.085,.059,.061, .102,.082,.053,.071,.102,.082,.053,.071];
const segments=[[0,1],[1,2],[2,3],[4,7],[4,5],[5,6],[7,8],[8,9],
  [10,11],[11,12],[12,13],[14,15],[15,16],[16,17]];
const cells=5,vertices=(cells+1)**2;

// Each lamp casts one soft silhouette, not one layer of opacity per
// limb. Widen the penumbra as the joint moves away from the ground.
export const penumbra=/* glsl */`
  uniform vec4 pose[${joints.length*2}];
  varying vec2 coord;
  varying vec2 shadow;
  float limb(vec2 p,vec4 a,vec4 b){
    vec2 d=b.xy-a.xy;
    float f=clamp(dot(p-a.xy,d)/max(.00001,dot(d,d)),0.,1.);
    vec2 r=mix(a.zw,b.zw,f);
    float dist=length(p-a.xy-d*f);
    return (1.-smoothstep(r.x-r.y,r.x+r.y,dist))*min(1.,r.x/r.y);
  }
  void main(){
    int base=int(shadow.x+.5);
    float shade=0.;
    ${segments.map(([a,b])=>"shade=max(shade,limb(coord,pose[base+"+a+"],pose[base+"+b+"]));").join("\n")}
    gl_FragColor=vec4(0.,0.,0.,shade*shadow.y);
  }
`;
export const shadowVertex=/* glsl */`
  attribute vec2 source;
  varying vec2 coord;
  varying vec2 shadow;
  void main(){
    shadow=source;
    coord=position.xz;
    gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
  }
`;

export function projectedShadows(skeleton:THREE.Skeleton){
  const bones=joints.map(name=>skeleton.getBoneByName(name)!);
  const local=joints.map(()=>new THREE.Vector3());
  const pose=Array.from({length:joints.length*2},()=>new THREE.Vector4());
  const inverse=new THREE.Matrix4(),light=new THREE.Vector3();
  const mesh=new THREE.BufferGeometry();
  const p=new THREE.BufferAttribute(new Float32Array(2*vertices*3),3).setUsage(THREE.DynamicDrawUsage);
  const source=new THREE.BufferAttribute(new Float32Array(2*vertices*2),2).setUsage(THREE.DynamicDrawUsage);
  const index:number[]=[];
  for(const start of [0,vertices])for(let j=0;j<cells;j++)for(let i=0;i<cells;i++){
    const a=start+j*(cells+1)+i,b=a+cells+1;
    index.push(a,b,a+1,a+1,b,b+1);
  }
  mesh.setAttribute("position",p);
  mesh.setAttribute("source",source);
  mesh.setIndex(index);
  mesh.boundingSphere=new THREE.Sphere(new THREE.Vector3(),5.8);
  const uniforms={pose:new THREE.Uniform(pose)};
  function update(root:THREE.Object3D,body:WalkerPose,lamps:THREE.Vector4[],distance:number){
    const {groundAt,x,y,z,yaw}=body;
    if(distance>16||lamps[0].w<.036||body.lying||body.driving||body.dormant||!groundAt)return false;
    const s=Math.sin(yaw),c=Math.cos(yaw);
    inverse.copy(root.matrixWorld).invert();
    bones[0].updateWorldMatrix(true,true);
    for(let j=0;j<bones.length;j++){
      local[j].setFromMatrixPosition(bones[j].matrixWorld).applyMatrix4(inverse);
    }
    local[3].y+=.094;
    let count=0;
    for(const lamp of lamps){
      const opacity=(1-smoothstep(distance,10,16))*smoothstep(lamp.w,.036,.094)*lamp.w*.816;
      if(opacity<.008)continue;
      light.set(lamp.x,lamp.y,lamp.z).applyMatrix4(inverse);
      if(light.y<2.12)continue;
      let minX=Infinity,minZ=Infinity,maxX=-Infinity,maxZ=-Infinity;
      const base=count*joints.length;
      for(let j=0;j<bones.length;j++){
        const b=local[j],h=Math.max(0,b.y);
        const r=h/Math.max(.67,light.y-h);
        const px=b.x+r*(b.x-light.x),pz=b.z+r*(b.z-light.z);
        const extent=radii[j]*(1+.71*r),soft=.029+.064*h+.061*r;
        pose[base+j].set(px,pz,extent,soft);
        minX=Math.min(minX,px-extent-soft);maxX=Math.max(maxX,px+extent+soft);
        minZ=Math.min(minZ,pz-extent-soft);maxZ=Math.max(maxZ,pz+extent+soft);
      }
      // Conform the shadow to paving, the kerb and bridge slopes.
      for(let j=0;j<=cells;j++)for(let i=0;i<=cells;i++){
        const px=minX+(maxX-minX)*i/cells,pz=minZ+(maxZ-minZ)*j/cells;
        const floor=groundAt(x+px*c+pz*s,z+pz*c-px*s)-y;
        const v=count*vertices+j*(cells+1)+i;
        const fade=1-smoothstep(Math.hypot(px,pz),3.35,5.7);
        p.setXYZ(v,px,clamp(floor,-.18,.52)+.0047,pz);
        source.setXY(v,base,opacity*fade);
      }
      count++;
    }
    mesh.setDrawRange(0,count*6*cells*cells);
    p.needsUpdate=source.needsUpdate=!!count;
    return count>0;
  }
  return {mesh,uniforms,update};
}
