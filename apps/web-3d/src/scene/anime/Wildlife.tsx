import {footTraffic} from "./wildPlaces";
import {useEffect,useMemo} from "react";
import {useFrame} from "@react-three/fiber";
import * as T from "three";
import {wildlife} from "./nature";
import {animalInk,animalMesh,markings,type Species} from "./animalMesh";
import {buildAnimalPose} from "./animalMotion";
import {useArt} from "./Illustration";
import {animalShade} from "./animalShade";
import type {Palette} from "./pigment";

function residents(art:Palette){
  const root=new T.Group(),clip=new T.Frustum(),matrix=new T.Matrix4(),bounds=new T.Sphere();
  root.name="山野与街巷";
  const surfaces=new Map<string,T.BufferGeometry>();
  const blank=new T.BufferGeometry();
  const shade=animalShade(wildlife.length);
  const contact=new T.Mesh(shade.geometry,art.shade);
  contact.frustumCulled=false;
  contact.raycast=()=>{};
  root.add(contact);
  function select(kind:Species,far:boolean,condition?:number){
    const key=kind+(far?"-low":"")+"/"+(condition??"default");
    let mesh=surfaces.get(key);
    if(!mesh)surfaces.set(key,mesh=animalMesh(kind,far,condition));
    return mesh;
  }
  const group=wildlife.map(route=>{
    const {kind,scale}=route.den;
    const movement=buildAnimalPose(kind,route.seed);
    const body=new T.Mesh(blank,animalInk(art,movement.pose));
    const shadow=shade.bind(kind,route.floor,route.den.watch==="cats");
    const bird=markings(kind).bird;
    const visibleAt=bird?121:scale*101+17;
    const start=route.den;
    const reach=visibleAt+Math.max(start.rx,start.rz);
    body.name="animal/"+kind+"/"+route.seed;
    body.scale.setScalar(scale);
    body.raycast=()=>{};
    body.visible=false;
    root.add(body);
    let last=-1,high=false;
    return (camera:T.Camera,time:number,storm:boolean)=>{
      const eye=camera.position;
      if((eye.x-start.x)**2+(eye.z-start.z)**2>reach*reach){
        body.visible=false;
        return;
      }
      const state=route.sample(time,storm);
      const {x,y,z,yaw}=state;
      bounds.center.set(x,y+.56*scale,z);
      bounds.radius=scale*1.535;
      const d2=eye.distanceToSquared(bounds.center);
      if(d2>visibleAt*visibleAt||!clip.intersectsSphere(bounds)){
        body.visible=false;
        return;
      }
      high=d2<(scale*(high?31:26))**2;
      const shown=body.visible;
      body.visible=true;
      body.geometry=select(kind,!high,start.condition);
      body.position.set(x,y,z);
      body.rotation.y=yaw;
      if(!shown||high||time-last>.042){
        movement.update(state,route.bed);
        body.material.uniforms.blink.value=movement.blinkAmount(time);
        last=time;
      }
      if(d2<1280)shadow(state,movement.pose,high);
    };
  });
  return {root,advance(camera:T.Camera,time:number,storm:boolean){
    matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
    clip.setFromProjectionMatrix(matrix);
    shade.begin();
    for(const update of group)update(camera,time,storm);
    shade.end();
  },dispose(){
    root.traverse(o=>{if(o instanceof T.Mesh&&o.material!==art.shade)o.material.dispose()});
    for(const geo of surfaces.values())geo.dispose();
    surfaces.clear();
    blank.dispose();shade.geometry.dispose();
  }};
}
const pets=wildlife.filter(r=>["market","cafe","beach","farm"].includes(r.den.site));
export function Wildlife(){
  const art=useArt();
  const pack=useMemo(()=>residents(art),[art]);
  useEffect(()=>{
    for(const pet of pets)footTraffic.add(pet.frame);
    return ()=>{
      for(const pet of pets)footTraffic.delete(pet.frame);
      pack.dispose();
    };
  },[pack]);
  useFrame(({clock})=>{
    for(const pet of pets)pet.sample(clock.elapsedTime,!!art.u.rain.value);
  },-2);
  useFrame(({clock,camera})=>pack.advance(camera,clock.elapsedTime,!!art.u.rain.value));
  return <primitive object={pack.root}/>;
}
