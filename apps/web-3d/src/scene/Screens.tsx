import type {ArmPose} from "./residentArms";
import {slate} from "./tablet";
import * as THREE from "three";
import {createContext,useContext,useEffect,useMemo,useRef,type ReactNode} from "react";
import {useFrame} from "@react-three/fiber";
import {apps,paperAtlas,sourceRows,workNotes,screenFor,type Desktop} from "./desktop";
import {livePedestrians} from "./pedestrians";

export function cursor(app:Desktop,count:number){
  if(count<0||app==="sleep")return -1;
  if(app!=="code"){
    const n=workNotes[app].length;
    return Math.min(count%(n+9),n);
  }
  const cells=sourceRows.reduce((n,line)=>n+line.length+1,0);
  let col=count%(cells+14);
  for(const [i,line] of sourceRows.entries()){
    if(col<=line.length)return 100*i+col;
    col-=line.length+1;
  }
  return 600;
}

const materialContext=createContext<THREE.MeshBasicMaterial|undefined>(undefined);

export function Screens({children,small}:{children:ReactNode;small:boolean}){
  const output=useMemo(()=>{
    const map=paperAtlas(small);
    const time={value:0};
    const material=new THREE.MeshBasicMaterial({map});
    material.name="Workstation displays";
    material.onBeforeCompile=(shader)=>{
      shader.uniforms.uElapsed=time;
      shader.vertexShader="attribute vec2 application; varying float vApp,vCursor;\n"+shader.vertexShader.replace(
        "#include <uv_vertex>","#include <uv_vertex>\n vApp = application.x; vCursor=application.y;");
      shader.fragmentShader="varying float vApp,vCursor;uniform float uElapsed;\n"+shader.fragmentShader.replace(
        "#include <map_fragment>",`
          vec2 page=vec2(mod(vApp,4.),2.-floor(vApp*.25));
          vec2 local=vMapUv*.982+.009;
          vec2 px=vec2(local.x,1.-local.y)*vec2(640.,360.);
          vec3 rgb=texture2D(map,(page+local)/vec2(4.,3.)).rgb;
          if(vCursor>=0. && vApp>0.){
            bool code=vApp==2.;
            float line=code?floor(vCursor/100.):0.;
            float row=code?floor((px.y-186.)/17.5):0.;
            float caret=code?173.+mod(vCursor,100.)*7.225:82.+14.*vCursor;
            bool region=code?px.x>166.&&row>=0.&&row<6.:px.y>=338.&&px.x>77.;
            if(region){
              if(row>line||(row==line&&px.x>=caret))rgb=code?vec3(.013,.018,.025):vec3(.034,.045,.059);
              if(row==line&&abs(px.x-caret)<1.1&&fract(uElapsed*1.12)<.57)rgb=vec3(.38,.91,.78);
            }
          }
          if(vApp==5. && abs(px.x-(146.+465.*fract(uElapsed*.074)))<1.1 && abs(px.y-191.)<135.)rgb=vec3(1.,.73,.4);
          if(vApp==9. && mod(px.x-140.*uElapsed,486.)<31. && px.x>12. && px.x<494. && px.y>42. && px.y<331.)rgb*=.32;
          diffuseColor.rgb*=rgb*(vApp==0.?.61:1.17);
        `);
    };
    return {map,material,time};
  },[small]);
  useEffect(()=>()=>{output.map.dispose();output.material.dispose()},[output]);
  useFrame(({clock})=>{output.time.value=clock.elapsedTime;});
  return <materialContext.Provider value={output.material}>{children}</materialContext.Provider>;
}

export function applicationAttribute(count:number){
  return new THREE.InstancedBufferAttribute(new Float32Array(count*2),2).setUsage(THREE.DynamicDrawUsage);
}
export function useScreen(){
  return useContext(materialContext);
}

export function ReadingScreen({app,pose}:{app:Desktop;pose?:ArmPose}){
  const display=useScreen();
  const plane=useMemo(()=>{
    const face=new THREE.PlaneGeometry(.233,.143);
    face.setAttribute("application",new THREE.BufferAttribute(new Float32Array(Array(4).fill([apps.indexOf(app),-1]).flat()),2));
    (face.attributes.uv as THREE.BufferAttribute).setUsage(THREE.DynamicDrawUsage);
    return face;
  },[app]);
  // Match the right thumb's two taps to the picture inside the article.
  // Move only these four UVs. Other tablets retain their own page and zoom.
  useFrame(()=>{
    const a=app==="brief"||app==="notes"?pose?.tablet?.zoom??0:0;
    const uv=plane.attributes.uv;
    const left=a*.486;
    if(Math.abs(uv.getX(0)-left)<.00001)return;
    const right=1-a*.034,top=1-a*.223,bottom=a*.221;
    uv.setXY(0,left,top);uv.setXY(1,right,top);
    uv.setXY(2,left,bottom);uv.setXY(3,right,bottom);
    uv.needsUpdate=true;
  });
  return <mesh geometry={plane} material={display} position={[0,0,slate.screen]} rotation={[0,Math.PI,0]}/>;
}

export function Workstations(){
  const display=useScreen();
  const screens=useRef<THREE.InstancedMesh>(null);
  const panel=useMemo(()=>{
    const geo=new THREE.PlaneGeometry(1.063,.627);
    geo.setAttribute("application",applicationAttribute(3));
    return geo;
  },[]);
  useEffect(()=>{
    const set=screens.current!;
    for(let i=-1;i<=1;i++)set.setMatrixAt(1+i,new THREE.Matrix4().makeTranslation(1.7*i,1.45,-.899));
    set.instanceMatrix.needsUpdate=true;
    set.computeBoundingSphere();
  },[]);
  useFrame(()=>{
    const content=panel.getAttribute("application");
    for(let i=0;i<3;i++){
      let index=0,typed=0;
      const id="desk"+(i-1);
      for(const body of livePedestrians.values()){
        if(body.seatId===id&&body.activity==="computer"){
          index=apps.indexOf(screenFor(body.duty));
          typed=body.typed??0;
          break;
        }
      }
      const progress=cursor(apps[index],typed);
      if(content.getX(i)!==index||content.getY(i)!==progress){
        content.setXY(i,index,progress);
        content.needsUpdate=true;
      }
    }
  },-.29);
  return <instancedMesh args={[panel,display,3]} ref={screens}/>;
}
