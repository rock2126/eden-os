import {useFrame} from "@react-three/fiber";
import {useEffect,useMemo} from "react";
import * as T from "three";
import {useEdenStore} from "../store";
import {journeys} from "./residentJourney";
import {distance,type FootPoint} from "./pedestrians";
import {getGroundHeight} from "./worldPhysics";

function ribbon(){
  const positions=new T.BufferAttribute(new Float32Array(3*4096),3).setUsage(T.DynamicDrawUsage);
  const colors=new T.BufferAttribute(new Float32Array(3*4096),3).setUsage(T.DynamicDrawUsage);
  const g=new T.BufferGeometry().setAttribute("position",positions).setAttribute("color",colors);
  const m=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,transparent:true,
    opacity:.97,depthTest:false,depthWrite:false,toneMapped:false});
  m.forceSinglePass=true;
  const mesh=new T.Mesh(g,m);
  mesh.name="当段步行路径";mesh.renderOrder=305;mesh.frustumCulled=false;mesh.raycast=()=>{};
  const ink=new T.Color(0x103f58),mint=new T.Color(0x73ffda),crossing=new T.Color(0xffe08b);
  const destination=new T.Color(0xffa134),white=new T.Color(0xffffff);
  let count=0;
  function v(x:number,y:number,z:number,c:T.Color){
    positions.setXYZ(count,x,y,z);colors.setXYZ(count++,c.r,c.g,c.b);
  }
  function cap(p:FootPoint,y:number,r:number,c:T.Color){
    for(let k=0;k<22;k++){
      const a=k*Math.PI/11,b=(k+1)*Math.PI/11;
      v(p.x,y,p.z,c);v(p.x+r*Math.cos(a),y,p.z+r*Math.sin(a),c);v(p.x+r*Math.cos(b),y,p.z+r*Math.sin(b),c);
    }
  }
  function draw(id:string,t:number,ratio:number){
    const trip=journeys.get(id);
    if(!trip?.path.length||trip.body.vehicleId){mesh.visible=false;return;}
    const {body,path}=trip;
    const snap=useEdenStore.getState().snapshot;
    const floor=(p:FootPoint)=>body.apartment?body.y+.07:getGroundHeight(p.x,p.z,snap?.farmPlots,snap?.mapSectors)+.073;
    mesh.visible=true;
    count=0;
    let p:FootPoint=body,s=0;
    const width=T.MathUtils.clamp(ratio,.061,.717);
    for(const q of path){
      if(count>3100)break;
      const len=distance(p,q);
      if(len<.002)continue;
      const x=(q.z-p.z)*width/len,z=-(q.x-p.x)*width/len;
      const a=floor(p),b=floor(q),color=q.crossing?crossing:mint;
      for(const k of [1.6,1]){
        const dx=x*k,dz=z*k,c=k>1?ink:color;
        v(p.x-dx,a,p.z-dz,c);v(p.x+dx,a,p.z+dz,c);v(q.x+dx,b,q.z+dz,c);
        v(p.x-dx,a,p.z-dz,c);v(q.x+dx,b,q.z+dz,c);v(q.x-dx,b,q.z-dz,c);
      }
      const step=Math.max(2.47,18*width);
      for(let u=((t*1.127-s)%step+step)%step;u<len-width&&count<3100;u+=step){
        const f=u/len,px=p.x+f*(q.x-p.x),pz=p.z+f*(q.z-p.z),h=a+f*(b-a);
        v(px-z*2,h,pz+x*2,white);v(px+x*1.63+z,h,pz+z*1.63-x,white);v(px-x*1.63+z,h,pz-z*1.63-x,white);
      }
      s+=len;p=q;
    }
    const to=path.at(-1)!;
    cap(body,floor(body),3.13*width,ink);
    cap(body,floor(body),2.29*width,mint);
    cap(to,floor(to),(4.44+.45*Math.sin(t*3.5))*width,ink);
    cap(to,floor(to),3.23*width,white);
    cap(to,floor(to),2.19*width,destination);
    g.setDrawRange(0,count);positions.needsUpdate=colors.needsUpdate=true;
  }
  return {mesh,draw,dispose:()=>{m.dispose();g.dispose()}};
}

export function RouteGuide({clean}:{clean:boolean}){
  const trail=useMemo(ribbon,[]);
  const id=useEdenStore(s=>s.cameraMode==="follow"&&s.routeView?s.selectedAgentId:null);
  useEffect(()=>()=>trail.dispose(),[trail]);
  useFrame(({clock,camera,size})=>{
    if(!id||clean)return;
    const y=journeys.get(id)?.body.y??0;
    trail.draw(id,clock.elapsedTime,2.2*(camera.position.y-y)/size.height);
  },-.02);
  return id&&!clean?<primitive object={trail.mesh}/>:null;
}
