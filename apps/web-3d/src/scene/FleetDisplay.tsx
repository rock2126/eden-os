import {useEffect,useMemo} from "react";
import {useFrame} from "@react-three/fiber";
import * as T from "three";
import {motorHeight} from "./driving";
import type {VehicleType} from "./routes";
import {Forms,Swatch as S,type Point} from "./anime/forms";
import {useArt} from "./anime/Illustration";

interface Car {
  spec:{paint:string;type:VehicleType;length:number};
  pose:{x:number;z:number;y?:number;yaw?:number};
  pitch?:number;
  motion:{speed:number;distance:number;steer:number;acceleration:number};
}
function style(type:VehicleType){
  return type==="yellow-taxi"?1:type==="electric-gt"?2:type==="pickup-truck"||type==="suv"?3:0;
}

// The side drawings wrap the broad faces of a tapered volume. The roof,
// front lights, screen, bumpers, wheel wells and tail are actual geometry.
function automobile(i:number){
  const g=new Forms(),base=[0x98dcc8,0xffbd35,0xe85352,0x93cdef][i];
  const end=i===3?1.97:i===2?1.34:1.687;
  const h=i===2?.784:.916,r=i===3?1.931:1.226;
  const dark=0x233b51;
  const span:[number,number,number][]=[
    [2.13,.259,.716],[2.13,h-.211,.785],[1.162,h,.847],
    [.576,end-.118,.692],[-r,end-.104,.701],[-1.976,h+.03,.843],[-2.187,h-.16,.793],[-2.187,.245,.751],
  ];
  for(let j=1;j<span.length;j++){
    const pt=(k:number,s:number):Point=>[s*span[k][2],span[k][1],span[k][0]];
    g.quad(pt(j-1,-1),pt(j-1,1),pt(j,1),pt(j,-1),S.Paint,j===3||j===5&&i!==3?dark:base);
  }
  g.block(0,.197,0,1.596,h-.274,3.899,dark);
  const w=i===3?5.94:4.741,high=i===3?2.244:i===2?1.796:1.885;
  for(const side of [-1,1]){
    // In the atlas +U points to the rear bumper.
    const x=side*.875;
    g.quad([x,-.051,w*.5],[x,-.051,-w*.5],[x,high-.051,-w*.5],[x,high-.051,w*.5],S.Mint+i);
    g.block(.537*side,h-.406,2.137,.341,.132,.04,0xfff6bf,S.Lamp);
    g.block(.546*side,h-.33,-2.19,.291,.144,.053,0xf83644);
    for(const k of [-1,1]){
      const a:Point=[side*.59,.34,k*1.443],b:Point=[side*.829,.34,k*1.443];
      g.tube(a,b,.333,0x202436,.338,12);
    }
  }
  g.block(0,.273,2.163,1.589,.143,.146,dark);
  g.block(0,.29,-2.193,1.517,.12,.094,dark);
  if(i===1)g.block(0,end-.103,.182,.489,.134,.218,0xffc555,S.Lamp);
  return g.geometry();
}

export function FleetDisplay({cars,west=false}:{cars:Car[];west?:boolean}){
  const art=useArt();
  const {root,fleets,shade,dummy}=useMemo(()=>{
    const root=new T.Group();
    const instance=(geo:T.BufferGeometry,material:T.Material)=>{
      const group=new T.InstancedMesh(geo,material,cars.length);
      group.instanceMatrix.setUsage(T.DynamicDrawUsage);
      group.frustumCulled=false;
      group.raycast=()=>{};
      root.add(group);
      return group;
    };
    const fleets=[0,1,2,3].map(i=>instance(automobile(i),art.solid));
    const shade=instance(new Forms().blob(0,.036,0,3.128,5.83,.738).geometry(),art.shade);
    return {root,fleets,shade,dummy:new T.Object3D()};
  },[cars,art]);
  useEffect(()=>()=>{for(const mesh of [...fleets,shade]){mesh.geometry.dispose();mesh.dispose()}},[fleets,shade]);
  useFrame(({camera})=>{
    root.visible=west?camera.position.x< -63:camera.position.x> -226;
    if(!root.visible)return;
    for(const fleet of fleets)fleet.count=0;
    shade.count=0;
    for(const {pose:{x,z,y,yaw},spec,pitch} of cars){
      if((x-camera.position.x)**2+(z-camera.position.z)**2>246**2)continue;
      dummy.position.set(x,y??motorHeight(x,z),z);
      dummy.rotation.set(pitch??0,yaw??0,0,"YXZ");
      dummy.scale.set(1,1,spec.length/4.42);
      dummy.updateMatrix();
      const group=fleets[style(spec.type)];
      group.setMatrixAt(group.count++,dummy.matrix);
      shade.setMatrixAt(shade.count++,dummy.matrix);
    }
    for(const mesh of [...fleets,shade])mesh.instanceMatrix.needsUpdate=true;
  },-.27);
  return <primitive object={root}/>;
}
