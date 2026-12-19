import * as THREE from "three";
import {schools} from "./shoals";
import {reef} from "./reef";
import type {useCityTextures} from "./cityTextures";
import {randomStream} from "./geometry";
import {BLOW_AT, podPosition, swimStroke, whaleBones, whaleGeometry} from "./humpback";
import {whaleFragment, whaleVertex, deepSkyFragment, deepSkyVertex,
  siltFragment,siltVertex,plumeFragment,plumeVertex} from "./seaLight";
import type {getAtmosphere} from "./Atmosphere";
import {getOceanWaveHeight} from "./worldPhysics";

const layer=9;
type Light=ReturnType<typeof getAtmosphere>;

function seaUniforms(atlas:THREE.Texture,ripples:THREE.Texture){
  return {
    uLagoon:{value:atlas},uRipples:{value:ripples},uTime:{value:0},uDay:{value:1},uDusk:{value:0},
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

/** Marine-only refraction pass. The visible whale in air and its refracted
 * continuation underneath share one mesh and one animated skeleton. */
export function marineLife(atlas:THREE.Texture,ripples:THREE.Texture,small:boolean,maps:ReturnType<typeof useCityTextures>){
  atlas.wrapS=atlas.wrapT=THREE.RepeatWrapping;
  const uniforms=seaUniforms(atlas,ripples);
  const group=new THREE.Group();
  const whale=whaleGeometry();
  const coral=reef(uniforms,small,maps);
  const fish=schools(uniforms,small);
  group.add(coral,fish.group);
  const pod=[makeWhale(whale,uniforms,small,0),makeWhale(whale,uniforms,small,1)];
  const sky=new THREE.Mesh(new THREE.SphereGeometry(1,48,32),new THREE.ShaderMaterial({
    uniforms,side:THREE.BackSide,depthWrite:false,
    vertexShader:deepSkyVertex,fragmentShader:deepSkyFragment,
  }));
  sky.frustumCulled=false;
  sky.renderOrder=101;
  const silt=plankton(uniforms,small);
  sky.layers.set(layer);silt.layers.set(layer);
  group.add(sky,silt);
  for(const {animal,plume} of pod)group.add(animal,plume);
  const refraction=new THREE.WebGLRenderTarget(1,1,{depthBuffer:true});
  const clear=new THREE.Color();
  const pixels=new THREE.Vector2();
  let above=false, refract=false, savedMask=1;
  function advance(t:number,gl:THREE.WebGLRenderer,camera:THREE.Camera,light:Light,amp:number,freq:number){
    uniforms.uTime.value=t;
    uniforms.uDay.value=light.night?0:light.storm?.46:light.sunset?.798:1;
    uniforms.uDusk.value=light.sunset?1:0;
    uniforms.uAmp.value=amp;uniforms.uFreq.value=freq;
    uniforms.uTint.value.copy(light.sunColor);
    uniforms.uSun.value.copy(light.sun);
    gl.getDrawingBufferSize(pixels);
    uniforms.px.value=pixels.y*camera.projectionMatrix.elements[5]*.5;
    above=camera.position.y>=-.31;
    if(!above&&camera.layers.mask!==1<<layer){
      savedMask=camera.layers.mask;
      camera.layers.set(layer);
    }else if(above&&camera.layers.mask===1<<layer)camera.layers.mask=savedMask;
    sky.visible=silt.visible=!above;
    const {x,y,z}=camera.position;
    coral.visible=(x+11.92)**2+(y+3)**2+(z-63.17)**2<(above?21:32)**2;
    let water=fish.advance(t,camera.position)||coral.visible;
    for(const w of pod)water=w.advance(t,camera,light)||water;
    refract=above&&water;
    if(refract){
      const ratio=Math.min((small?512:1056)/Math.max(pixels.x,pixels.y),.85);
      refraction.setSize(Math.ceil(pixels.x*ratio),Math.ceil(pixels.y*ratio));
    }
    return refract;
  }
  function draw(renderer:THREE.WebGLRenderer,camera:THREE.Camera){
    if(!refract||camera.layers.mask===1<<layer)return;
    const mask=camera.layers.mask;
    const target=renderer.getRenderTarget();
    const auto=renderer.shadowMap.autoUpdate;
    const alpha=renderer.getClearAlpha();
    renderer.getClearColor(clear);
    try{
      camera.layers.set(layer);
      renderer.setRenderTarget(refraction);
      renderer.setClearColor(0,0);
      renderer.clear();
      renderer.shadowMap.autoUpdate=false;
      renderer.render(group,camera);
    }finally{
      renderer.shadowMap.autoUpdate=auto;
      renderer.setRenderTarget(target);
      renderer.setClearColor(clear,alpha);
      camera.layers.mask=mask;
    }
  }
  function dispose(camera:THREE.Camera){
    if(camera.layers.mask===1<<layer)camera.layers.mask=savedMask;
    refraction.dispose();
    group.traverse(obj=>{
      if(obj instanceof THREE.Mesh||obj instanceof THREE.Points){
        obj.geometry.dispose();obj.material.dispose();
        if(obj instanceof THREE.InstancedMesh)obj.dispose();
      }
    });
  }
  return {group,advance,draw,dispose,pod,texture:refraction.texture};
}
