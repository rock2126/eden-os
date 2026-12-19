import {useMemo} from "react";
import {useFrame} from "@react-three/fiber";
import * as THREE from "three";
import {MeshBuilder,type XYZ} from "./geometry";
import {crossings,signalAt,type Crossing} from "./trafficRules";

type Lamp={crossing:Crossing;aspect:"green"|"amber"|"red"|"walk"|"wait";point:XYZ;size:number;rotation:number};

function buildSignals(){
  const paint=new MeshBuilder(),metal=new MeshBuilder();
  const lamps:Lamp[]=[];
  for(const q of crossings){
    const yaw=Math.atan2(q.nx,q.nz);
    const street=q.id.startsWith("ring")?.069:.052;
    function locate(along:number,across:number,height:number):XYZ {
      return [q.x+q.nx*across+q.nz*along,height,q.z+q.nz*across-q.nx*along];
    }
    const n=Math.floor(q.span/.57);
    for(let i=0;i<n;i++){
      const across=(i-(n-1)*.5)*.57;
      paint.box(locate(0,across,street),[2.04,.006,.31],"#ebe8d5",[0,yaw,0]);
    }
    for(const side of [-1,1]){
      const line=-side*1.68;
      paint.box(locate(line,side*q.span*.25,street),[.174,.006,q.span*.5-.17],"#edead7",[0,yaw,0]);
      if(q.offset===undefined)continue;
      const t=1.41*side,c=(q.span*.5+.36)*side;
      const point=(h:number)=>locate(t,c,h);
      const facing=yaw-side*Math.PI/2;
      const foot="#263139";
      metal.beam(point(-.06),point(3.98),.052,"#454d51");
      metal.beam(point(-.06),point(.25),.111,foot);
      for(let i=0;i<4;i++)metal.beam(point(.49+i*.145),point(.551+i*.145),.055,"#daab4e");
      metal.box(point(3.52),[.37,1.074,.22],foot,[0,facing,0]);
      for(const [i,aspect] of (["green","amber","red"] as const).entries()){
        const y=3.189+i*.336;
        const lamp=locate(t-side*.116,c,y);
        metal.beam(locate(t-side*.1,c,y),lamp,.147,"#101921");
        metal.box(locate(t-side*.166,c,y+.152),[.285,.021,.207],foot,[0,facing,0]);
        lamps.push({crossing:q,aspect,point:locate(t-side*.128,c,y),size:.113,rotation:facing});
      }
      const front=yaw+(side>0?Math.PI:0);
      metal.box(point(2.031),[.333,.696,.199],foot,[0,front,0]);
      for(const [i,aspect] of (["walk","wait"] as const).entries()){
        const h=1.871+i*.326;
        lamps.push({crossing:q,aspect,point:locate(t,c-side*.116,h),size:.124,rotation:front});
      }
      metal.box(point(1.23),[.18,.273,.195],"#df9925",[0,front,0]);
      metal.beam(locate(t,c-side*.089,1.23),locate(t,c-side*.115,1.23),.044,foot);
    }
  }
  const lens=new MeshBuilder();
  const channels:{lamp:Lamp;start:number;end:number;last?:boolean}[]=[];
  for(const lamp of lamps){
    const [x,y,z]=lamp.point;
    const axis=(dx:number,dy:number):XYZ=>[x+dx*Math.cos(lamp.rotation),y+dy,z-dx*Math.sin(lamp.rotation)];
    if(lamp.aspect==="walk"||lamp.aspect==="wait"){
      const wide=lamp.aspect==="walk"?.069:.026;
      lens.ellipsoid(axis(0,.093),[.03,.03,.03],"#ffffff")
        .beam(axis(0,.044),axis(0,-.012),.023,"#ffffff");
      for(const s of [-1,1]){
        lens.beam(axis(0,-.007),axis(s*wide,-.107),.016,"#ffffff");
        lens.beam(axis(0,.038),axis(s*(wide+.024),-.019),.014,"#ffffff");
      }
    }else lens.ellipsoid(lamp.point,[lamp.size,lamp.size,.025],"#ffffff",[0,lamp.rotation,0]);
    channels.push({lamp,start:channels.at(-1)?.end??0,end:lens.vertexCount});
  }
  return {road:paint.build(),poles:metal.build(),lens:lens.build(),channels};
}

const palette={
  red:new THREE.Color(5.5,.043,.015),wait:new THREE.Color(5.8,.03,.01),
  amber:new THREE.Color(4.1,1.29,.002),
  green:new THREE.Color(.007,3.18,1.135),walk:new THREE.Color(.007,3.9,1.5)
};
const dark=new THREE.Color("#192025");

export function TrafficLights(){
  const details=useMemo(buildSignals,[]);
  useFrame(({clock})=>{
    const color=details.lens.attributes.color;
    let dirty=false;
    for(const item of details.channels){
      const {aspect,crossing}=item.lamp;
      const {car,walk,flashing}=signalAt(crossing,clock.elapsedTime);
      const lit=aspect==="walk"?walk&&(!flashing||clock.elapsedTime%1<.61):aspect==="wait"?!walk:car===aspect;
      if(item.last===lit)continue;
      item.last=lit;
      const c=lit?palette[aspect]:dark;
      for(let i=item.start;i<item.end;i++)color.setXYZ(i,c.r,c.g,c.b);
      dirty=true;
    }
    if(dirty)color.needsUpdate=true;
  });
  return <group name="Crosswalks">
    <mesh geometry={details.road} receiveShadow><meshStandardMaterial vertexColors roughness={.69}/></mesh>
    <mesh geometry={details.poles} castShadow receiveShadow><meshStandardMaterial vertexColors metalness={.57} roughness={.42}/></mesh>
    <mesh geometry={details.lens}><meshBasicMaterial vertexColors/></mesh>
  </group>;
}

