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

// A closed cross-section at each change of slope. Project the side artwork
// onto the body itself so the window edges always meet the roof and pillars.
export function automobile(i:number){
  const g=new Forms(),base=[0x98dcc8,0xffbd35,0xe85352,0x93cdef][i];
  const van=i===3,gt=i===2;
  const top=van?1.97:gt?1.31:1.58;
  const belt=gt?.764:.919;
  const pane=0x28475f,dark=0x1f2d3a,trim=0xbcd1d7;
  // Front and rear in the corresponding atlas cell, excluding transparent margins.
  const [u0,u1,v0,v1]=[[.053,.956,.026,.899],[.018,.986,.026,.864],
    [.039,.972,.066,.88],[.103,.896,.026,.988]][i];
  const sections=[
    [2.15,belt-.198,.788],[1.92,belt-.042,.845],[van?1.52:1.11,belt,.862],
    [van?.89:.51,top-.052,.718],[-.25,top,.742],
    [van?-1.89:-1.056,top-.047,.72],
    [van?-2.08:-1.632,belt+.038,.847],[-2.14,belt-.057,.802]
  ];
  const lower=.232;
  const corner=(j:number,tier:number,side:number):Point=>{
    const [z,h,w]=sections[j];
    if(tier===0)return [side*(Math.abs(z)>2?.757:.846),lower,z];
    if(tier===1)return [side*(Math.abs(z)>2?.81:.875),Math.min(belt-.109,h-.032),z];
    return [side*w,h,z];
  };
  const cap=(j:number,side:number)=>corner(j,2,side);
  for(let j=1;j<sections.length;j++){
    const glass=j===3||j===6;
    g.quad(cap(j-1,-1),cap(j-1,1),cap(j,1),cap(j,-1),S.Paint,glass?pane:base);
    g.quad(corner(j-1,0,1),corner(j-1,0,-1),corner(j,0,-1),corner(j,0,1),S.Paint,dark);
    for(const side of [-1,1]){
      for(let tier=0;tier<2;tier++){
        const start=g.count;
        for(const [k,t] of [[j-1,tier],[j,tier],[j,tier+1],[j-1,tier+1]]){
          const point=corner(k,t,side);
          const u=T.MathUtils.lerp(u0,u1,(2.15-point[2])/4.29);
          const v=T.MathUtils.lerp(v0,v1,point[1]/top);
          g.vertex(point,[side,0,0],S.Mint+i,base,u,v);
        }
        g.tri(start,start+1,start+2);g.tri(start,start+2,start+3);
      }
      if(glass)g.tube(cap(j-1,side),cap(j,side),.034,base,.034,5,S.Paint,false);
    }
  }
  for(const j of [0,sections.length-1])for(let t=0;t<2;t++)
    g.quad(corner(j,t,-1),corner(j,t,1),corner(j,t+1,1),corner(j,t+1,-1),S.Paint,base);
  // Window frames, rear hatch, registration recess and bumper details.
  for(const j of [2,3,5,6])g.tube(cap(j,-1),cap(j,1),.027,base,.027,5,S.Paint,false);
  g.block(0,.37,2.154,.876,.198,.025,dark);
  g.block(0,.394,-2.148,.489,.18,.037,trim);
  g.block(0,.421,-2.169,.401,.118,.01,0x364966);
  g.block(0,.265,2.169,1.598,.118,.115,dark);
  g.block(0,.263,-2.15,1.549,.102,.12,dark);
  for(const side of [-1,1]){
    g.block(.594*side,belt-.416,2.158,.33,.124,.041,0xfff6bf,S.Lamp);
    g.block(.581*side,belt-.312,-2.151,.315,.153,.039,0xdd2437);
    g.block(.904*side,belt+.04,.898,.157,.113,.24,base);
    for(const z of [van?1.543:1.319,van?-1.526:-1.407]){
      const center=(x:number):Point=>[side*x,.339,z];
      g.tube(center(.573),center(.899),.337,0x202436,.337,16);
      g.tube(center(.896),center(.913),.219,trim,.211,12);
      g.tube(center(.911),center(.919),.138,dark,.138,10);
      g.tube(center(.917),center(.923),.072,trim,.068,8);
    }
  }
  if(van)g.block(0,.38,-2.166,.023,.47,.018,dark);
  if(i===1)g.block(0,top-.03,.151,.486,.133,.218,0xffc555,S.Lamp);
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
