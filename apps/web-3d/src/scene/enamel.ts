import * as THREE from "three";
import {faceOf} from "./facialShape";

// A short maxillary arch in eye-spacing units. The lip hides the roots.
// Smooth bevels stop each crown catching a razor-thin line of light.
function crowns(){
  const positions:number[]=[],colors:number[]=[],triangles:number[]=[],jaw:number[]=[];
  const steps=20;
  const round=(x:number)=>Math.sign(x)*Math.pow(Math.abs(x),.48);
  for(const upper of [true,false])for(const sign of [-1,1]){
    const widths=upper?[.131,.103,.102,.096]:[.086,.094,.1,.092];
    const direction=upper?1:-1;
    let edge=.00042;
    for(const [i,width] of widths.entries()){
      const half=width/2;
      const x0=edge+half;
      const y0=[0,.009,.003,.011][i];
      const bottom=positions.length/3;
      for(const [j,[y,r,illumination]] of [
        [.002,.59,.52],[0,.8,.89],[.007,.977,1],[.031,1,.92],[.072,.982,.79],[.128,.78,.28],
      ].entries()){
        for(let k=0;k<steps;k++){
          const angle=Math.PI*2*k/steps;
          const a=round(Math.cos(angle)),b=round(Math.sin(angle));
          const x=x0+sign*r*half*a*direction;
          const z=.036*(r*b-1)-.844*x*x;
          const bevel=.004*a*a+(i===2?.018*a*a:0);
          positions.push(sign*x,direction*(y+y0+bevel+.003*sign*a)+(upper?-.002:-.029),z-(upper?0:.032));
          const tint=illumination*(.913-.092*i)*(.72+.28*Math.max(0,b))*(upper?1:.49);
          colors.push(tint,tint*.917,tint*.804);
          jaw.push(upper?0:1);
          const m=bottom+j*steps+k,n=bottom+j*steps+(k+1)%steps;
          if(j>0)triangles.push(m-steps,m,n,m-steps,n,n-steps);
          else if(k>0&&k<steps-1)triangles.push(bottom,m,n);
        }
      }
      edge+=width+.0007;
    }
  }
  // A shaded tongue behind the lower incisors keeps the mouth from
  // turning into a black cut-out at the peak of an open vowel.
  const tongue=new THREE.SphereGeometry(1,22,12);
  const start=positions.length/3;
  const p=new THREE.Vector3();
  for(let i=0;i<tongue.attributes.position.count;i++){
    p.fromBufferAttribute(tongue.attributes.position,i);
    positions.push(.264*p.x,.064*p.y-.075-.009*Math.exp(-52*p.x*p.x),.143*p.z-.212);
    const tint=.238+.151*p.y;
    colors.push(tint,.263*tint,.229*tint);
    jaw.push(.588);
  }
  for(const i of tongue.index!.array)triangles.push(start+i);
  tongue.dispose();
  const shape=new THREE.BufferGeometry();
  shape.setAttribute("position",new THREE.Float32BufferAttribute(positions,3));
  shape.setAttribute("color",new THREE.Float32BufferAttribute(colors,3));
  shape.setAttribute("mandible",new THREE.Float32BufferAttribute(jaw,1));
  shape.setIndex(triangles);
  shape.computeVertexNormals();
  return shape;
}

const arch=crowns();
export function attachTeeth(body:THREE.SkinnedMesh,head:THREE.Bone,
  speech={value:0},articulation=new THREE.Vector2()){
  const enamel=new THREE.MeshStandardMaterial({color:"#e4ded4",vertexColors:true,roughness:.639});
  enamel.onBeforeCompile=shader=>{
    shader.uniforms.uSpeech=speech;
    shader.uniforms.uArticulation={value:articulation};
    shader.vertexShader=`attribute float mandible;
      uniform float uSpeech;
      varying vec3 vCrown;
      uniform vec2 uArticulation;
    `+shader.vertexShader.replace("#include <begin_vertex>",`
      vec3 transformed=position;
      vCrown=vec3(position.xy,mandible);
      transformed.y-=mandible*uSpeech*(.098-.02*uArticulation.x);
      transformed.z-=mandible*uSpeech*.023;
    `);
    shader.fragmentShader=`varying vec3 vCrown;
      uniform float uSpeech;
      uniform vec2 uArticulation;
    `+shader.fragmentShader.replace("#include <color_fragment>",`
      #include <color_fragment>
      float cheekShade=smoothstep(.112,.368,abs(vCrown.x));
      float upper=1.-step(.5,vCrown.z);
      float root=smoothstep(.004,.079,vCrown.y+.031*cheekShade);
      float exposure=mix(.512,1.,smoothstep(.014,.681,uSpeech));
      float shade=exposure*(1.-.47*cheekShade)*(1.-.34*upper*root);
      diffuseColor.rgb*=shade*(1.-.32*uArticulation.x)*vec3(1.,.986,.971);
    `).replace("#include <lights_fragment_end>",`
      #include <lights_fragment_end>
      // Deep under both lips most rays miss the direct lights. Soft light
      // entering through the opening scatters through the enamel and dentin.
      float day=.58;
      #if NUM_DIR_LIGHTS > 0
        day=mix(.26,1.,smoothstep(.36,2.14,directionalLights[0].color.r));
      #endif
      float archLight=mix(.186,.382,upper)*(1.-.23*cheekShade);
      reflectedLight.indirectDiffuse+=diffuseColor.rgb*day*archLight;
      reflectedLight.directSpecular*=.36*shade;
    `);
  };
  const {frame,landmarks}=faceOf(body.geometry);
  const i=landmarks.get(29617*65536+22577);
  if(i===undefined)throw Error("Missing upper lip");
  const teeth=new THREE.Mesh(arch,enamel);
  const system=body.skeleton;
  const bind=system.boneInverses[system.bones.indexOf(head)].clone().multiply(body.bindMatrix);
  teeth.position.fromBufferAttribute(body.geometry.attributes.position,i);
  teeth.position.y-=.015*frame.w;
  teeth.position.z-=0.124*frame.w;
  teeth.position.applyMatrix4(bind);
  teeth.scale.setScalar(frame.w*bind.getMaxScaleOnAxis());
  teeth.raycast=()=>{};
  teeth.receiveShadow=true;
  teeth.name="Maxillary arch";
  head.add(teeth);
  return teeth;
}
