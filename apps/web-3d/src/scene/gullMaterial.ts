import * as THREE from "three";
import {gullShape} from "./gullShape";
import type {GullPose} from "./gullMotion";

// Shared by the colour and shadow passes. Motion is driven at the shoulder,
// carpal joint and primaries. Head stabilization is independent of the wing.
const vertex=/* glsl */`
  attribute vec4 stroke,stance,facePose;
  attribute vec3 zone,tucked,tuckedNormal;
  varying vec3 vQuill,vPlumage;
  mat2 rotateBird(float a){
    float c=cos(a),s=sin(a);
    return mat2(c,s,-s,c);
  }
  void poseBird(inout vec3 p,inout vec3 n){
    float part=zone.x;
    if(part>5.5){
      float side=sign(p.x);
      float u=zone.y;
      mat2 hand=rotateBird(side*stroke.z*smoothstep(.385,.557,u));
      mat2 arm=rotateBird(side*stroke.y);
      mat2 bend=rotateBird(stroke.w*smoothstep(.14,.84,u));
      vec2 wrist=vec2(.361*side,.094);
      vec2 shoulder=vec2(.052*side,.05);
      p.yz=bend*(p.yz-vec2(.065,-.025))+vec2(.065,-.025);
      p.xy=hand*(p.xy-wrist)+wrist;
      p.xy=arm*(p.xy-shoulder)+shoulder;
      n.yz=bend*n.yz;
      n.xy=arm*hand*n.xy;
      float unfold=stroke.x;
      p=mix(tucked,p,unfold);
      n=normalize(mix(tuckedNormal,n,unfold));
    }else if(part==4.){
      p.x*=(.65+.62*stance.x)*(.58+.42*stroke.x);
      mat2 fan=rotateBird(-.122*stance.x+.027*stroke.y);
      p.yz=fan*(p.yz-vec2(.02,-.112))+vec2(.02,-.112);
      n.yz=fan*n.yz;
    }else if(part==3.){
      // Fold web, tarsus and thigh in local space in that order.
      if(zone.y>1.5){
        mat2 web=rotateBird(1.106*stance.y);
        p.yz=web*(p.yz-vec2(-.150,-.024))+vec2(-.150,-.024);
        n.yz=web*n.yz;
      }
      if(zone.y>.5){
        mat2 hock=rotateBird(1.372*stance.y);
        p.yz=hock*(p.yz-vec2(-.102,-.053))+vec2(-.102,-.053);
        n.yz=hock*n.yz;
      }
      mat2 retract=rotateBird(.88*stance.y);
      p.yz=retract*(p.yz-vec2(-.049,-.026))+vec2(-.049,-.026);
      n.yz=retract*n.yz;
    }else if(part>.5){
      if(part==2.)p.y=.111+(p.y-.111)*(1.-.967*facePose.x);
      float mask=part==1.?zone.y:1.;
      mat2 tilt=rotateBird(stance.w*mask);
      mat2 gaze=rotateBird(-stance.z*mask);
      vec3 origin=vec3(0.,.076,.137);
      p-=origin;
      p.yz=tilt*p.yz;p.xz=gaze*p.xz;
      n.yz=tilt*n.yz;n.xz=gaze*n.xz;
      p+=origin;
      p.yz+=vec2(-.064,.031)*mask*stance.y;
    }
    vQuill=zone;vPlumage=position;
  }
`;
const shade=/* glsl */`
  if(vQuill.x<1.5||vQuill.x>5.5){
    vec2 grain=vec2(.012,.512)+.476*fract(vPlumage.xz*vec2(3.73,5.9));
    diffuseColor.rgb*=.592+.515*texture2D(uFeathers,grain).rgb;
  }
  if(vQuill.x<1.5){
    vec3 down=vPlumage;
    vec2 uv=vec2((down.y-.105*abs(down.x))*.95-.235*down.z,down.z-.092*down.x);
    float row=uv.x*376.+.89*sin(uv.y*96.+uv.x*33.)+.23*cos(uv.x*412.+sin(uv.y*345.));
    float f=1.-smoothstep(.18,.551,fwidth(row));
    float filament=sin(6.28318*row+2.83*sin(uv.y*166.+uv.x*312.));
    float light=.024*sin(uv.y*341.+2.56*sin(uv.x*199.))+.012*cos(row*2.5);
    diffuseColor.rgb*=1.+f*(filament*.023+.46*light);
  }
  if(vQuill.x>5.5){
    // Barbs slant away from the shaft. Suppress the pattern below
    // pixel scale to avoid stripes during fast banks.
    float vane=vQuill.z*71.+vQuill.y*83.;
    float fine=1.-smoothstep(.079,.48,fwidth(vane));
    float teeth=sin(6.28318*vane)*.041+.034*cos(8.619*vane);
    diffuseColor.rgb*=1.+fine*teeth;
  }
`;
function rig(shader:THREE.WebGLProgramParametersWithUniforms){
  shader.vertexShader=vertex+shader.vertexShader.replace("#include <begin_vertex>",`
    vec3 transformed=position;
    vec3 quillNormal=normal;
    poseBird(transformed,quillNormal);
  `).replace("#include <beginnormal_vertex>",`
    vec3 objectNormal=normal;
    vec3 quillPosition=position;
    poseBird(quillPosition,objectNormal);
  `);
}
export function gullBatch(detailed:boolean,capacity:number,plumage?:THREE.Texture){
  const shape=gullShape(detailed);
  const feathers=new THREE.MeshStandardMaterial({
    vertexColors:true,side:THREE.DoubleSide,roughness:.782,metalness:.012,
  });
  feathers.onBeforeCompile=shader=>{
    rig(shader);
    shader.uniforms.uFeathers={value:plumage};
    shader.fragmentShader="uniform sampler2D uFeathers; varying vec3 vQuill,vPlumage;\n"+shader.fragmentShader
      .replace("#include <color_fragment>","#include <color_fragment>\n"+shade)
      .replace("#include <roughnessmap_fragment>",`
        #include <roughnessmap_fragment>
        if(vQuill.x==2.)roughnessFactor=.116;
        if(vQuill.x==5.)roughnessFactor=.39;
      `);
  };
  const shadow=new THREE.MeshDepthMaterial({depthPacking:THREE.RGBADepthPacking,side:THREE.DoubleSide});
  shadow.onBeforeCompile=rig;
  const mesh=new THREE.InstancedMesh(shape,feathers,capacity);
  mesh.customDepthMaterial=shadow;
  mesh.castShadow=detailed;
  mesh.receiveShadow=true;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const fields=["stroke","stance","facePose"].map(key=>{
    const attr=new THREE.InstancedBufferAttribute(new Float32Array(capacity*4),4);
    attr.setUsage(THREE.DynamicDrawUsage);
    shape.setAttribute(key,attr);
    return attr;
  });
  const size=new THREE.Vector3(),m=new THREE.Matrix4();
  function pose(i:number,g:GullPose,scale=1){
    mesh.setMatrixAt(i,m.compose(g.position,g.rotation,size.setScalar(scale)));
    fields[0].setXYZW(i,g.span,g.arm,g.hand,g.twist);
    fields[1].setXYZW(i,g.tail,g.legs,g.neck,g.nod);
    fields[2].setXYZW(i,g.lid,0,0,0);
  }
  function submit(count:number){
    mesh.visible=count>0;
    if(!count)return;
    mesh.count=count;
    mesh.instanceMatrix.needsUpdate=true;
    for(const field of fields)field.needsUpdate=true;
    mesh.computeBoundingSphere();
    mesh.boundingSphere!.radius+=.38;
  }
  function dispose(){
    mesh.dispose();shape.dispose();feathers.dispose();shadow.dispose();
  }
  return {mesh,pose,submit,dispose};
}
