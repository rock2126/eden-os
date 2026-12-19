import {lidTravel,rim} from "./ocular";
import * as THREE from "three";
import {faceOf} from "./facialShape";

const {smoothstep,clamp,lerp}=THREE.MathUtils;
const cache=new WeakMap<THREE.BufferGeometry,{
  geometry:THREE.BufferGeometry;top:THREE.Vector3;bottom:THREE.Vector3
}>();
// Points along the two rims of the cut in the skin UV island. Use the
// fitted eyelids instead of assuming identical eye spacing, slant or depth.
const upper=[[53,204],[59,203],[66,203],[72,203],[77,203],[81.4,205],[85,205.8],[87,206]];
const lower=[[58,221],[63,221],[68,221.8],[73.5,221.8],[79,221],[83,219],[85,217]];

function lashes(shape:THREE.BufferGeometry) {
  const prior=cache.get(shape);
  if(prior)return prior;
  const {uv,position}=shape.attributes;
  const {frame,landmarks}=faceOf(shape);
  const lid:number[]=[];
  for(const i of landmarks.values()){
    const x=Math.abs(1058.32-uv.getY(i)*3072);
    const y=uv.getX(i)*4096-1504;
    if(x>43&&x<93&&y>191&&y<229)lid.push(i);
  }
  const profiles=[new THREE.Vector3(),new THREE.Vector3()];
  const roots:number[]=[];
  const points:number[]=[],colors:number[]=[],shut:number[]=[],index:number[]=[];
  let seed=3722;
  const random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
  const signed=()=>random()-.5;
  for(const sign of [-1,1])for(const top of [true,false]){
    const coords=(top?upper:lower).map(([x,y])=>{
      let best=Infinity,key=0;
      for(const i of lid){
        const cost=(x*sign-(1058.32-uv.getY(i)*3072))**2+(y-(uv.getX(i)*4096-1504))**2;
        if(cost<best){key=i;best=cost}
      }
      const p=new THREE.Vector3().fromBufferAttribute(position,key);
      return p.sub(new THREE.Vector3(frame.x,frame.y,frame.z)).divideScalar(frame.w);
    });
    rim(coords,profiles[top?0:1]);
    const arc=new THREE.CatmullRomCurve3(coords);
    const count=top?71:32;
    for(let j=0;j<count;j++){
      const f=(j+.5+.85*signed())/count;
      const root=arc.getPointAt(f);
      const eye=Math.abs(root.x)-.5;
      const out=clamp(Math.abs(eye)*3.94,0,1);
      const amount=(1-smoothstep(Math.abs(eye),.174,.349))*
        (1-smoothstep(Math.abs(root.y),.102,.184))*smoothstep(root.z,-.27,-.091);
      const fold=-.051+.034*out*out+.018*eye;
      const open=root.y+amount*(.013*smoothstep(root.y,-.064,.044)-.005);
      const closed=lerp(root.y,fold,amount);
      const span=(top?.119:.063)*(.49+.39*Math.sin(f*2.61)+.29*random());
      const sideways=sign*(f*.79-.22+signed()*.28);
      const curl=top?.57+.39*random():-.48-.25*random();
      const width=(top?.0036:.0024)*(.55+.62*random());
      for(let k=0;k<=5;k++){
        const u=k/5,w=width*(1-.907*u);
        const dx=(u*span)*sideways;
        const dy=span*u*(top?.065+curl*u:curl);
        const dz=span*(.95*u-.4*u*u*u)+.001;
        const start=points.length/3;
        for(const offset of [-w,w]){
          const x=root.x+offset+dx;
          points.push(x,open+dy,root.z+dz);
          roots.push(root.x,root.y,amount);
          shut.push(x,closed+dy-(top?.47:0)*u*span,root.z+amount*.033+dz);
          colors.push(1,1,1,(top?.74:.44)*(1-u*u));
        }
        if(k>0)index.push(start-2,start-1,start,start,start-1,start+1);
      }
    }
  }
  const result=new THREE.BufferGeometry();
  result.setAttribute("position",new THREE.Float32BufferAttribute(points,3));
  result.setAttribute("lidRoot",new THREE.Float32BufferAttribute(roots,3));
  result.setAttribute("closed",new THREE.Float32BufferAttribute(shut,3));
  result.setAttribute("color",new THREE.Float32BufferAttribute(colors,4));
  result.setIndex(index);
  const fitted={geometry:result,top:profiles[0],bottom:profiles[1]};
  cache.set(shape,fitted);
  return fitted;
}

export function attachLashes(body:THREE.SkinnedMesh,head:THREE.Bone,eyes:THREE.Vector4,
    blink:{value:number},feeling:THREE.Vector4,gaze:THREE.Vector2){
  const {geometry,top,bottom}=lashes(body.geometry);
  const material=new THREE.MeshBasicMaterial({
    color:"#271713",vertexColors:true,side:THREE.DoubleSide,transparent:true,depthWrite:false
  });
  material.forceSinglePass=true;
  material.onBeforeCompile=shader=>{
    shader.uniforms.uBlink=blink;
    shader.uniforms.uFeeling={value:feeling};
    shader.uniforms.uUpper={value:top};
    shader.uniforms.uLower={value:bottom};
    shader.uniforms.uGaze={value:gaze};
    shader.vertexShader=`${lidTravel}
      attribute vec3 closed,lidRoot;
      uniform vec2 uGaze;
      uniform float uBlink;
      uniform vec4 uFeeling;
    `+shader.vertexShader.replace("#include <begin_vertex>",
      `float shut=uBlink+(1.-uBlink)*uFeeling.z;
       vec3 transformed=mix(position,closed,shut);
       transformed.yz+=trackLid(lidRoot.xy,uGaze)*lidRoot.z*(1.-shut);`);
  };
  const mesh=new THREE.Mesh(geometry,material);
  const bind=body.skeleton.boneInverses[body.skeleton.bones.indexOf(head)].clone().multiply(body.bindMatrix);
  mesh.position.set(eyes.x,eyes.y,eyes.z).applyMatrix4(bind);
  mesh.scale.setScalar(eyes.w*bind.getMaxScaleOnAxis());
  mesh.name="Lid fringe";
  mesh.raycast=()=>{};
  head.add(mesh);
  return Object.assign(mesh,{rimTop:top,rimBottom:bottom});
}
