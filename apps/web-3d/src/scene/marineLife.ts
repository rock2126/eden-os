import * as THREE from "three";
import {schools} from "./shoals";
import {randomStream} from "./geometry";
import {BLOW_AT, podPosition, swimStroke, whaleBones, whaleGeometry} from "./humpback";
import {whaleFragment, whaleVertex,
  siltFragment,siltVertex,plumeFragment,plumeVertex} from "./seaLight";
import type {getAtmosphere} from "./Atmosphere";
import {getOceanWaveHeight} from "./worldPhysics";

const layer=9;
type Light=ReturnType<typeof getAtmosphere>;

function seaUniforms(atlas:THREE.Texture,ripples:THREE.Texture,scales:THREE.Texture){
  return {
    scales:{value:scales},fauna:{value:atlas},uLagoon:{value:ripples},uRipples:{value:ripples},uTime:{value:0},uDay:{value:1},uDusk:{value:0},
    uAmp:{value:.22},uFreq:{value:1.15},uTint:{value:new THREE.Color()},
    px:{value:840},uSun:{value:new THREE.Vector3()},
  };
}
export type SeaUniforms=ReturnType<typeof seaUniforms>;

function plankton(uniforms:SeaUniforms,small:boolean){
  const rng=randomStream(12892);
  const silt=new THREE.BufferGeometry();
  silt.setAttribute("position",new THREE.Float32BufferAttribute(Float32Array.from({length:(small?560:1840)*3},rng),3));
  const dust=new THREE.Points(silt,new THREE.ShaderMaterial({
    uniforms,vertexShader:siltVertex,fragmentShader:siltFragment,
    blending:THREE.AdditiveBlending,transparent:true,depthWrite:false,
  }));
  dust.frustumCulled=false;
  return dust;
}

function breath(uniforms:SeaUniforms,small:boolean,index:number){
  const rng=randomStream(2189+index);
  const geo=new THREE.BufferGeometry();
  const data:number[]=[],variation:number[]=[];
  for(let i=0;i<(small?320:731);i++){
    const angle=rng()*Math.PI*2;
    const r=Math.sqrt(-Math.log(1-rng()));
    data.push(rng(),Math.cos(angle)*r,Math.sin(angle)*r);
    variation.push(rng(),rng(),rng());
  }
  geo.setAttribute("position",new THREE.Float32BufferAttribute(data,3));
  geo.setAttribute("variation",new THREE.Float32BufferAttribute(variation,3));
  const velocity={value:new THREE.Vector2()},life={value:0},source={value:new THREE.Vector3()},size={value:1};
  const plume=new THREE.Points(geo,new THREE.ShaderMaterial({
    uniforms:{...uniforms,velocity,life,source,size},vertexShader:plumeVertex,fragmentShader:plumeFragment,
    transparent:true,depthWrite:false,
  }));
  plume.renderOrder=4;
  plume.frustumCulled=false;
  return {plume,life,source,size,velocity};
}

function makeWhale(geo:THREE.BufferGeometry,uniforms:SeaUniforms,small:boolean,index:number){
  const bones=whaleBones();
  const jet=breath(uniforms,small,index);
  const animal=new THREE.Mesh(geo,new THREE.ShaderMaterial({
    uniforms:{...uniforms,bones:{value:bones},pattern:{value:index}},
    vertexShader:whaleVertex,fragmentShader:whaleFragment,
  }));
  animal.name="座头鲸 "+(index+1);
  animal.layers.enable(layer);
  const back=new THREE.Vector4(0,0,0,-20);
  const wash=new THREE.Vector4(0,0,0,0);
  const position=new THREE.Vector3();
  const temp=whaleBones();
  const matrix=new THREE.Matrix4();
  let oldBlow=-1;
  function advance(t:number,camera:THREE.Camera,light:Light){
    const weather=light.storm?"typhoon":"clear";
    const {x,y,z,yaw,phase,size}=podPosition(t,index,weather);
    animal.position.set(x,y,z);
    animal.visible=camera.position.distanceToSquared(animal.position)<235**2;
    jet.plume.visible=false;
    if(!animal.visible){
      back.w=-30;wash.w=0;
      return false;
    }
    animal.scale.setScalar(size);
    animal.rotation.y=yaw;
    animal.updateMatrixWorld();
    swimStroke(bones,t,phase);
    // Surface disturbance centres on the exposed section of back, shifting
    // aft towards the flukes as the whale sounds.
    let highest=-20;
    let height=0;
    for(let i=2;i<=26;i+=2){
      const d=i-16;
      const h=1.408-.007*d*d;
      position.set(0,h,d*.5).applyMatrix4(bones[i]).applyMatrix4(animal.matrixWorld);
      const surface=-.7+getOceanWaveHeight(position.x,position.z,t,weather);
      if(position.y-surface>highest){
        highest=position.y-surface;
        height=h;
        back.set(position.x,position.z,yaw,highest);
      }
    }
    wash.set(x,z,size,THREE.MathUtils.smoothstep(highest,-.324,.356)*Math.max(.18,height));
    const age=phase-BLOW_AT;
    if(age>=0&&age<3.56&&camera.position.y>-.3){
      jet.plume.visible=true;
      jet.life.value=age;jet.size.value=size;
      const release=t-age;
      if(Math.abs(release-oldBlow)>.001){
        const at=podPosition(release,index,weather);
        swimStroke(temp,release,BLOW_AT);
        matrix.makeRotationY(at.yaw).setPosition(at.x,at.y,at.z);
        jet.source.value.set(0,1.381,2.72).applyMatrix4(temp[21]).multiplyScalar(size).applyMatrix4(matrix);
        const next=podPosition(release+.8,index,weather);
        jet.velocity.value.set(next.x-at.x,next.z-at.z).multiplyScalar(1.25);
        oldBlow=release;
      }
    }
    return y>-6.9||highest>-.3;
  }
  return {animal,plume:jet.plume,back,wash,advance};
}

// One render of the whales and fish supplies both the view through the
// water and the submerged view. No mirrored camera or offscreen target.
export function marineLife(atlas:THREE.Texture,ripples:THREE.Texture,small:boolean,scales:THREE.Texture){
  const uniforms=seaUniforms(atlas,ripples,scales);
  const group=new THREE.Group();
  const whale=whaleGeometry();
  const fish=schools(uniforms,small);
  const pod=[makeWhale(whale,uniforms,small,0),makeWhale(whale,uniforms,small,1)];
  const silt=plankton(uniforms,small);
  silt.layers.set(layer);
  group.add(silt,fish.group);
  for(const {animal,plume} of pod)group.add(animal,plume);
  const pixels=new THREE.Vector2();
  function advance(t:number,gl:THREE.WebGLRenderer,camera:THREE.Camera,light:Light,amp:number,freq:number){
    uniforms.uTime.value=t;
    uniforms.uDay.value=light.night?0:light.storm?.46:light.sunset?.798:1;
    uniforms.uDusk.value=Number(light.sunset);
    uniforms.uAmp.value=amp;uniforms.uFreq.value=freq;
    uniforms.uTint.value.copy(light.sunColor);
    uniforms.uSun.value.copy(light.sun);
    gl.getDrawingBufferSize(pixels);
    uniforms.px.value=pixels.y*camera.projectionMatrix.elements[5]*.5;
    silt.visible=camera.position.y<-.75;
    fish.advance(t,camera.position);
    for(const w of pod)w.advance(t,camera,light);
  }
  function dispose(){
    group.traverse(o=>{
      if(o instanceof THREE.Mesh||o instanceof THREE.Points){
        o.geometry.dispose();o.material.dispose();
        if(o instanceof THREE.InstancedMesh)o.dispose();
      }
    });
  }
  return {group,advance,dispose,pod};
}
