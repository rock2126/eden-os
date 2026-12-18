import {looseHair,fallShader} from "./looseHair";
import * as THREE from "three";
import {hairTie,tieMotion} from "./ponytail";
import type {ResidentAppearance} from "@eden/shared";
import type {Visitor} from "./coastMotion";
import {hairPigment,hairStyle} from "./groom";

const cache=new Map<string,THREE.InstancedBufferGeometry>();
const retryAt=new Map<string,number>();
const loader=new THREE.FileLoader().setResponseType("arraybuffer");
const placeholder=new THREE.BufferGeometry();

// Nine signed XYZ knots per lock, one knot every few millimetres.
// Store the tiny base ribbon once, then apply real curves in the vertex shader.
export function combGeometry(buffer:ArrayBuffer){
  if(!buffer.byteLength||buffer.byteLength%54!==0)throw new Error("Invalid hair curves");
  const stream=new THREE.InstancedInterleavedBuffer(new Int16Array(buffer),27,1);
  const shape=new THREE.InstancedBufferGeometry();
  const vertices:number[]=[],indices:number[]=[];
  for(let strand=0;strand<5;strand++){
    for(let i=0;i<9;i++){
      const a=vertices.length/3;
      vertices.push(-1,i,strand,1,i,strand);
      if(i>0)indices.push(a-2,a-1,a,a,a-1,a+1);
    }
  }
  for(let i=0;i<9;i++)
    shape.setAttribute("k"+i,new THREE.InterleavedBufferAttribute(stream,3,3*i));
  shape.setAttribute("position",new THREE.Float32BufferAttribute(vertices,3));
  shape.setIndex(indices);
  shape.instanceCount=stream.count;
  shape.boundingSphere=new THREE.Sphere(new THREE.Vector3(0,-.5,-1.17),5.6);
  return shape;
}

function load(id:string){
  if(cache.has(id)||performance.now()<(retryAt.get(id)??0))return;
  retryAt.set(id,Infinity);
  const failed=()=>retryAt.set(id,performance.now()+15_000);
  loader.load("/materials/hair/paths/"+id+".bin",file=>{
    if(!(file instanceof ArrayBuffer) || !file.byteLength || file.byteLength%54!==0){
      failed();
      return;
    }
    cache.set(id,combGeometry(file));
    retryAt.delete(id);
  },undefined,failed);
}

const vertex=/* glsl */`
  attribute vec3 k0,k1,k2,k3,k4,k5,k6,k7,k8;
  varying vec3 vFibre;
  uniform vec3 uMotion;
  uniform float uTime;
  float hash(float x) {
    vec3 p=fract(vec3(x)*vec3(.1031,.103,.0973));
    p+=dot(p,p.yzx+33.33);
    return fract((p.x+p.y)*p.z);
  }
`;
const guide=/* glsl */`
  vec3 knots[9]=vec3[9](k0,k1,k2,k3,k4,k5,k6,k7,k8);
  int stepId=int(position.y);
  vec3 p=knots[stepId]/4096.;
  vec3 a=knots[max(0,stepId-1)]/4096.;
  vec3 b=knots[min(8,stepId+1)]/4096.;
  vec3 axis=normalize(b-a+vec3(.000001));
  vec3 radial=normalize(p-vec3(0.,.262,-1.29));
  vec3 across=normalize(cross(axis,radial)+vec3(.000001));
  vec3 follicle=cross(across,axis);
  float t=position.y*.125;
  float arch=sin(3.141592*t);
  float index=float(gl_InstanceID)+position.z*2305.;
  float roll=hash(index+36.);
  float lift=hash(index+59.);
  float hue=hash(index+17.);
  float lengthScale=mix(.044,.109,lift);
  float phase=hash(float(gl_InstanceID)+11.)*6.283;
  float envelope=.29+.71*arch;
  float side=(roll-.5)*lengthScale+.007*sin(phase+roll+t*7.);
  vec3 centre=p+envelope*(across*side+follicle*(.057*lift-.022));
  float gust=sin(1.9*uTime+phase+p.y)*.31+sin(1.36*uTime+p.z)*.69;
  centre+=arch*lift*(uMotion+.012*gust*across);
  vec3 view=normalize((vec4(normalize((modelViewMatrix*vec4(centre,1.)).xyz),0.)*modelViewMatrix).xyz);
  vec3 ribbon=normalize(cross(axis,view)+vec3(.000001));
  float radius=(.0036+.0049*roll)*(.2+.8*arch);
  centre+=ribbon*position.x*radius;
  vec3 objectNormal=normalize(.67*follicle+.33*radial+.18*across*(2.*lift-1.));
  vFibre=vec3(position.x,.31+1.66*hue*hue,smoothstep(.0,.65,arch)*(.225+.384*roll));
`;

export function attachLocks(body:THREE.SkinnedMesh,head:THREE.Bone,eyes:THREE.Vector4,look:ResidentAppearance,guest?:Visitor,athlete?:"mei"|"shawn") {
  const id=athlete??guest??look.model;
  const {hue}=hairPigment(look,guest);
  if(athlete)hue.set(look.hair);
  const cut=hairStyle(look.model,guest);
  const pony=cut==="ponytail01"?tieMotion(head):undefined;
  const material=new THREE.MeshStandardMaterial({
    color:hue,side:THREE.DoubleSide,roughness:.495,transparent:true,depthWrite:false,opacity:0
  });
  material.forceSinglePass=true;
  const time={value:0},motion=new THREE.Vector3();
  material.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,{uTime:time,uMotion:{value:motion}});
    if(pony)shader.uniforms.uTail={value:pony.bend};
    if(fall)Object.assign(shader.uniforms,fall.uniforms);
    shader.vertexShader=(pony?hairTie:fall?fallShader:"")+vertex+shader.vertexShader
      .replace("#include <beginnormal_vertex>",guide+(pony?"centre=swayTail(centre);":fall?"centre=drapeHair(centre);":""))
      .replace("#include <begin_vertex>","vec3 transformed=centre;");
    shader.fragmentShader="varying vec3 vFibre;\n"+shader.fragmentShader
      // View-facing ribbons can flip winding as the tangent changes sign.
      // The light, however, always sees the outside of the hair mass.
      .replace("#include <normal_fragment_begin>",`#include <normal_fragment_begin>
        if(!gl_FrontFacing)normal=-normal;
      `)
      .replace("#include <color_fragment>",`#include <color_fragment>
        diffuseColor.rgb*=vFibre.y;
        diffuseColor.a*=vFibre.z*(1.-smoothstep(.15,1.,abs(vFibre.x)));
      `);
  };
  const mesh=new THREE.Mesh(placeholder,material);
  mesh.visible=false;
  mesh.name="Hair fibres";
  const bind=body.skeleton.boneInverses[body.skeleton.bones.indexOf(head)].clone().multiply(body.bindMatrix);
  mesh.position.set(eyes.x,eyes.y,eyes.z).applyMatrix4(bind);
  mesh.scale.setScalar(eyes.w*bind.getMaxScaleOnAxis());
  mesh.raycast=()=>{};
  head.add(mesh);
  const fall=cut==="long01"||cut==="braid01"?looseHair(body,head,eyes,mesh):undefined;
  material.customProgramCacheKey=()=>pony?"tied":fall?"loose":"short";
  let last=NaN;
  function update(d2:number,dt:number,elapsed:number,speed:number,yaw:number,lying=0){
    if(fall&&d2<784)fall.update(dt,elapsed,speed,yaw,lying);
    pony?.advance(dt,d2);
    const near=d2<14;
    if(!near){
      last=NaN;
      mesh.visible=false;
      material.opacity=0;
      return;
    }
    const curves=cache.get(id);
    if(!curves){load(id);return}
    mesh.geometry=curves;
    mesh.visible=true;
    material.opacity=THREE.MathUtils.damp(material.opacity,1-THREE.MathUtils.smoothstep(d2,4.9,14),13,dt);
    const turn=Number.isFinite(last)&&dt>.001?Math.sin(yaw-last)/dt:0;
    last=yaw;
    const give=cut.startsWith("short")?.009:.025;
    motion.x=THREE.MathUtils.damp(motion.x,-give*THREE.MathUtils.clamp(turn,-2.2,2.2),8,dt);
    motion.z=THREE.MathUtils.damp(motion.z,-Math.min(speed,2)*give,6.3,dt);
    time.value=elapsed;
  }
  return {material,update,pony,fall};
}
