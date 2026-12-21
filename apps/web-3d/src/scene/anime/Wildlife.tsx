import {footTraffic} from "./wildPlaces";
import {useEffect,useMemo} from "react";
import {useFrame} from "@react-three/fiber";
import * as T from "three";
import {wildlife} from "./nature";
import {animalInk,animalMesh,markings,type Species} from "./animalMesh";
import {buildAnimalPose} from "./animalMotion";
import {useArt} from "./Illustration";
import {Forms} from "./forms";
import type {Palette} from "./pigment";

function residents(art:Palette){
  const root=new T.Group(),clip=new T.Frustum(),matrix=new T.Matrix4(),bounds=new T.Sphere();
  root.name="山野与街巷";
  const surfaces=new Map<string,T.BufferGeometry>();
  const blank=new T.BufferGeometry();
  const shade=new Forms().blob(0,0,0,1,1,.443).geometry();
  function select(kind:Species,far:boolean){
    const key=kind+(far?"-low":"");
    let mesh=surfaces.get(key);
    if(!mesh)surfaces.set(key,mesh=animalMesh(kind,far));
    return mesh;
  }
  const group=wildlife.map(route=>{
    const {kind,scale}=route.den;
    const movement=buildAnimalPose(kind,route.seed);
    const body=new T.Mesh(blank,animalInk(art,movement.pose));
    const shadow=new T.Mesh(shade,art.shade);
    const bird=markings(kind).bird;
    const visibleAt=bird?121:scale*101+17;
    const start=route.den;
    const reach=visibleAt+Math.max(start.rx,start.rz);
    body.name="animal/"+kind+"/"+route.seed;
    body.scale.setScalar(scale);
    body.raycast=shadow.raycast=()=>{};
    body.visible=shadow.visible=false;
    root.add(body,shadow);
    let last=-1,high=false;
    return (camera:T.Camera,time:number,storm:boolean)=>{
      const eye=camera.position;
      if((eye.x-start.x)**2+(eye.z-start.z)**2>reach*reach){
        body.visible=shadow.visible=false;
        return;
      }
      const state=route.sample(time,storm);
      const {x,y,z,yaw}=state;
      bounds.center.set(x,y+.56*scale,z);
      bounds.radius=scale*1.535;
      const d2=eye.distanceToSquared(bounds.center);
      if(d2>visibleAt*visibleAt||!clip.intersectsSphere(bounds)){
        body.visible=shadow.visible=false;
        return;
      }
      high=d2<(scale*(high?31:26))**2;
      const shown=body.visible;
      body.visible=true;
      body.geometry=select(kind,!high);
      body.position.set(x,y,z);
      body.rotation.y=yaw;
      if(!shown||high||time-last>.042){
        movement.update(state,route.bed);
        body.material.uniforms.blink.value=movement.blinkAmount(time);
        last=time;
      }
      const h=route.floor(x,z);
      const top=route.den.watch==="cats"&&Math.abs(x-start.x)<.859&&Math.abs(z-start.z)<.292;
      const floor=top?route.bed(x,z):h;
      shadow.visible=d2<1280&&y-floor<1.36;
      if(!shadow.visible)return;
      const fade=1-T.MathUtils.smoothstep(y-floor,.185,1.36);
      shadow.position.set(x,floor+.006,z);
      shadow.scale.set(.732*scale*fade,1,(bird?1.07:1.766)*scale*fade);
      const a=.15*scale;
      const dx=top?0:(route.floor(x+a,z)-route.floor(x-a,z))/(2*a);
      const dz=top?0:(route.floor(x,z+a)-route.floor(x,z-a))/(2*a);
      shadow.rotation.set(-Math.atan(dz),yaw,Math.atan(dx),"ZXY");
    };
  });
  return {root,advance(camera:T.Camera,time:number,storm:boolean){
    matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
    clip.setFromProjectionMatrix(matrix);
    for(const update of group)update(camera,time,storm);
  },dispose(){
    root.traverse(o=>{if(o instanceof T.Mesh&&o.material!==art.shade)o.material.dispose()});
    for(const geo of surfaces.values())geo.dispose();
    surfaces.clear();
    blank.dispose();shade.dispose();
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
