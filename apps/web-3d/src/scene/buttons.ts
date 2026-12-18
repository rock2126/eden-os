import * as THREE from "three";
import type {ResidentModel} from "@eden/shared";

// Button centres in the 1536px source garment panels. The front placket
// bends across several joints. Reconstruct the current surface from the
// barycentric coordinates in its UV triangle instead of following one bone.
const striped=[[186,1179],[185,1228],[187,1273],[188,1322],[191,1370],[190,1421]];
const blue=[[274,909],[253,1062],[220,1100],[173,1138],[128,1177],[84,1217],[43,1257]];
const pattern:Partial<Record<ResidentModel,number[][]>>={
  journal:striped,pearl:striped,iris:striped,director:striped,harbor:striped,
  student:blue
};

const V=THREE.Vector3;
interface Pin {ids:number[];weights:THREE.Vector3}
const cache=new WeakMap<THREE.BufferGeometry,Pin[]>();
export function buttonPins(source:THREE.BufferGeometry,model:ResidentModel){
  const template=pattern[model];
  if(!template)return [];
  const known=cache.get(source);
  if(known)return known;
  const {uv}=source.attributes,index=source.index!;
  const points=template.map(([x,y])=>new V(.5+x/3072,y/2304,0));
  const pins:Pin[]=[];
  const a=new V(),b=new V(),c=new V();
  const xy=(p:THREE.Vector3,i:number)=>p.set(uv.getX(i),uv.getY(i),0);
  const w=new V();
  for(let i=0;i<index.count&&points.length;i+=3){
    const j=index.getX(i);
    if(uv.getX(j)<.5||uv.getY(j)>2/3)continue;
    const k=index.getX(i+1),l=index.getX(i+2);
    xy(a,j);xy(b,k);xy(c,l);
    for(let n=points.length-1;n>=0;n--){
      if(!THREE.Triangle.getBarycoord(points[n],a,b,c,w))continue;
      if(Math.min(w.x,w.y,w.z)<-1.e-5)continue;
      pins.push({ids:[j,k,l],weights:w.clone()});
      points.splice(n,1);
    }
  }
  cache.set(source,pins);
  return pins;
}

function buttonShape() {
  const verts:number[]=[],colors:number[]=[],indices:number[]=[];
  const slices=24;
  // Slightly bevelled rim, sunken centre, two holes and a bridge of thread.
  const dye=new THREE.Color("#afa795");
  const push=(x:number,y:number,z:number,c:THREE.Color,light:number)=>{
    verts.push(x,y,z);
    colors.push(c.r*light,c.g*light,c.b*light);
  };
  const profile=[[.01,-.32,.19],[.91,-.32,.23],[1,-.13,.61],[1,.15,.76],
    [.93,.23,1.14],[.83,.235,1],[.74,.11,.69],[.66,.084,.88],[.01,.088,.93]];
  for(let j=0;j<profile.length;j++){
    const [r,z,gain]=profile[j];
    for(let i=0;i<slices;i++){
      const a=2*Math.PI*i/slices;
      push(r*Math.cos(a),r*Math.sin(a),z,dye,gain);
      if(j===0)continue;
      const prev=(j-1)*slices+i,next=(j-1)*slices+(i+1)%slices;
      indices.push(prev,next,prev+slices,prev+slices,next,next+slices);
    }
  }
  for(const sign of [-1,1]){
    const off=verts.length/3;
    push(.335*sign,0,.095,dye,.034);
    for(let i=0;i<11;i++){
      const a=2*Math.PI*i/10;
      push(.335*sign+.161*Math.cos(a),.161*Math.sin(a),.096,dye,.127);
      if(i>0)indices.push(off,off+i,off+i+1);
    }
  }
  const start=verts.length/3;
  for(const x of [-.346,0,.346]){
    for(const y of [-.069,.069])push(x,y,x===0?.205:.103,dye,1.15);
  }
  for(const i of [start,start+2])indices.push(i,i+2,i+1,i+1,i+2,i+3);
  const shape=new THREE.BufferGeometry();
  shape.setAttribute("position",new THREE.Float32BufferAttribute(verts,3));
  shape.setAttribute("color",new THREE.Float32BufferAttribute(colors,3));
  shape.setIndex(indices);
  shape.computeVertexNormals();
  return shape;
}

const shell=buttonShape();
const finish=new THREE.MeshStandardMaterial({roughness:.33,vertexColors:true,side:THREE.DoubleSide});
const M=new THREE.Matrix4(),toWorld=new THREE.Matrix4(),inv=new THREE.Matrix4(),a=new V(),b=new V(),c=new V(),h=new V();
const x=new V(),y=new V(),z=new V();
export function attachButtons(body:THREE.SkinnedMesh,model:ResidentModel) {
  const source=body.geometry,pins=buttonPins(source,model);
  if(!pins.length)return;
  // The lower row follows the pelvis and even gets a small weight
  // from the upper leg on one of the shirts. Update just these joints.
  const joints=new Set<THREE.Bone>();
  const {skinIndex,skinWeight}=source.attributes;
  for(const {ids} of pins)for(const vertex of ids)for(let k=0;k<4;k++){
    if(skinWeight.getComponent(vertex,k)>0)
      joints.add(body.skeleton.bones[skinIndex.getComponent(vertex,k)]);
  }
  const radius=.00553;
  const mesh=new THREE.InstancedMesh(shell,finish,pins.length);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.frustumCulled=false;
  mesh.name="Sewn fasteners";
  mesh.raycast=()=>{};
  mesh.visible=false;
  body.add(mesh);
  function at(i:number,out:THREE.Vector3){
    out.fromBufferAttribute(source.attributes.position,i);
    return body.applyBoneTransform(i,out).applyMatrix4(toWorld);
  }
  function update(d2:number) {
    const visible=d2<22&&body.geometry===source;
    mesh.visible=visible;
    if(!visible)return;
    body.updateWorldMatrix(true,false);
    for(const joint of joints)joint.updateWorldMatrix(true,false);
    // R3F has moved the boat, train or walker, but the renderer has
    // not refreshed the skinned mesh's inverse binding yet. Cancel the
    // exact matrix used by applyBoneTransform, then use this frame's
    // body transform for the instanced children.
    toWorld.copy(body.bindMatrixInverse).invert();
    inv.copy(body.matrixWorld).invert();
    const scale=radius*(1-THREE.MathUtils.smoothstep(d2,14,22));
    for(let i=0;i<pins.length;i++){
      const {ids,weights}=pins[i];
      at(ids[0],a);at(ids[1],b);at(ids[2],c);
      h.copy(a).multiplyScalar(weights.x).addScaledVector(b,weights.y).addScaledVector(c,weights.z);
      x.subVectors(b,a).normalize();
      z.crossVectors(x,y.subVectors(c,a)).normalize();
      y.crossVectors(z,x);
      h.addScaledVector(z,scale*.156);
      M.makeBasis(x.multiplyScalar(scale),y.multiplyScalar(scale),z.multiplyScalar(scale));
      mesh.setMatrixAt(i,M.setPosition(h).premultiply(inv));
    }
    mesh.instanceMatrix.needsUpdate=true;
  }
  return {mesh,update};
}
