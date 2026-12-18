import * as THREE from "three";
import type {Duty} from "./duty";

const {abs,min,max,hypot}=Math;
const {lerp,smoothstep}=THREE.MathUtils;
type XYZ=[number,number,number];
const canvas="#ffffff",steel="#cf9e63",strap="#895232";
const picks={kitchen:"#32494c",bar:"#925831",market:"#4c535b",workshop:"#79503b",counter:"#35586a",garden:"#526347"};

// Measure the actual sewn shirt in pelvis space. Discard sleeves and
// project a cloth envelope over the torso with space to bend and breathe.
export function apronPattern(body:THREE.SkinnedMesh,source:THREE.BufferGeometry){
  const joints=body.skeleton.bones.map(b=>b.name);
  const hip=joints.indexOf("Hips");
  const pelvis=body.skeleton.boneInverses[hip];
  const toBody=pelvis.clone().multiply(body.bindMatrix);
  const bind=(id:string)=>new THREE.Vector3().setFromMatrixPosition(
    body.skeleton.boneInverses[joints.indexOf(id)].clone().invert().premultiply(pelvis));
  const shoulder=bind("LeftArm");
  const width=THREE.MathUtils.clamp(shoulder.x,.146,.198);
  const {position,uv,skinIndex}=source.attributes;
  const samples:THREE.Vector3[]=[];
  const p=new THREE.Vector3();
  for(const i of new Set(source.index!.array)){
    if(uv.getX(i)<.5||uv.getY(i)>2/3||joints[skinIndex.getX(i)].includes("Arm"))continue;
    p.fromBufferAttribute(position,i).applyMatrix4(toBody);
    if(abs(p.x)<width+.023&&p.y>-.207)samples.push(p.clone());
  }
  const bib=shoulder.y-.061;
  const hem=-.251;
  const wide=(y:number)=>lerp(width*.935,.103,smoothstep(y,.076,bib-.011));
  function surface(x:number,y:number,facing=1){
    let best=.027;
    // A narrow cone supports the linen between nearby garment vertices.
    for(const p of samples){
      if(facing*p.z<=best-.004)continue;
      const dx=p.x-x,dy=p.y-max(-.074,y);
      if(abs(dy)>.126||abs(dx)>.104)continue;
      best=max(best,facing*p.z-6.42*dx*dx-4.81*dy*dy);
    }
    return facing*(best+.013);
  }
  const pts:number[]=[],colors:number[]=[],coords:number[]=[],index:number[]=[],ids:number[]=[],weights:number[]=[];
  const spine=["Hips","Spine","Spine1","Spine2"].map(n=>joints.indexOf(n));
  const color=new THREE.Color();
  function point(pos:XYZ,u:number,v:number,c:string){
    const [x,y,z]=pos;
    pts.push(x,y,z);
    const upper=smoothstep(y,.174,bib*.93);
    const chest=smoothstep(y,.037,.227);
    const belt=smoothstep(y,-.022,.165);
    ids.push(...spine);
    weights.push(1-belt,belt*(1-chest),belt*chest*(1-upper),belt*chest*upper);
    coords.push(u,v);
    color.set(c);colors.push(color.r,color.g,color.b);
  }
  function panel(cols:number,rows:number,channel:number,tint:string,at:(u:number,v:number)=>XYZ){
    for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){
      const u=i/cols,v=j/rows;
      point(at(u,v),u,2*channel+v,tint);
      if(i===0||j===0)continue;
      const n=pts.length/3-1;
      index.push(n-2-cols,n-1-cols,n,n-2-cols,n,n-1);
    }
  }
  function front(x:number,y:number){
    const loose=1-smoothstep(y,-.181,.042);
    return surface(x,y)+loose*(.014+.007*Math.sin(103*x+y*12))+.002*Math.sin(x*71+y*3);
  }
  panel(22,40,0,canvas,(u,v)=>{
    const y=lerp(hem,bib,v),x=(2*u-1)*wide(y);
    return [x,y,front(x,y)];
  });
  panel(16,9,1,canvas,(u,v)=>{
    const x=(u-.5)*.232,y=lerp(-.126,.029,v)-.011*Math.sin(Math.PI*u)*v;
    return [x,y,front(x,y)+.005+.014*Math.sin(Math.PI*u)*v];
  });
  // Neck loop bends over each shoulder. The belt wraps past both
  // side seams and knots at the back.
  for(const sign of [-1,1]){
    const pos=(y:number)=>sign*(.084+.019*smoothstep(y,bib,shoulder.y+.069));
    let top=shoulder.y;
    for(const p of samples)if(abs(p.x-sign*.103)<.032)top=max(top,p.y-abs(p.x-sign*.103)*.34);
    panel(2,26,2,strap,(u,v)=>{
      const angle=Math.PI*(v-.36)/.28;
      const y=v<.36?lerp(bib-.014,top-.03,v/.36):
        v>.64?lerp(top-.03,.104,(v-.64)/.36):top-.03+.034*Math.sin(angle);
      const x=pos(y)+(u-.5)*.026;
      const z=v<.36?surface(x,y)+.004-.015*smoothstep(y,bib,top):v>.64?surface(x,y,-1)+.012:lerp(surface(x,top-.03,-1)+.012,surface(x,top-.03)-.009,.5+.5*Math.cos(angle));
      return [x,y,z];
    });
    panel(30,2,2,strap,(u,v)=>{
      const x=sign*width*1.076*Math.sin(u*Math.PI*.8+.59);
      const y=.052+v*.031;
      const z=lerp(surface(x,y),surface(x,y,-1),smoothstep(u,.22,.527));
      return [x,y,z];
    });
    panel(10,2,2,strap,(u,v)=>{
      const x=sign*(.008+.053*u+.018*Math.sin(5*u+v*.581));
      const y=.079-.216*u;
      return [x,y,surface(x,y,-1)-.012-.026*v];
    });
    panel(16,2,3,steel,(u,v)=>{
      const x=sign*.084+Math.cos(u*2*Math.PI)*v*.006,y=bib-.013+Math.sin(u*2*Math.PI)*v*.006;
      return [x,y,front(x,y)+.008-.002*v];
    });
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute("position",new THREE.Float32BufferAttribute(pts,3));
  geo.setAttribute("uv",new THREE.Float32BufferAttribute(coords,2));
  geo.setAttribute("color",new THREE.Float32BufferAttribute(colors,3));
  geo.setAttribute("skinIndex",new THREE.Uint16BufferAttribute(ids,4));
  geo.setAttribute("skinWeight",new THREE.Float32BufferAttribute(weights,4));
  geo.setIndex(index);
  geo.computeVertexNormals();
  return geo;
}
export function workApron(body:THREE.SkinnedMesh){
  const hip=body.skeleton.getBoneByName("Hips")!;
  const tint=new THREE.Color();
  let apron:THREE.SkinnedMesh<THREE.BufferGeometry,THREE.MeshStandardMaterial>|undefined;
  function update(duty:Duty,source:THREE.BufferGeometry|undefined,d2:number){
    if(!source||!(duty in picks)||d2>216){
      if(apron)apron.visible=false;
      return;
    }
    tint.set(picks[duty as keyof typeof picks]);
    if(!apron){
      const material=new THREE.MeshStandardMaterial({side:THREE.DoubleSide,vertexColors:true,roughness:.824});
      material.onBeforeCompile=s=>{
        s.uniforms.apronTint={value:tint};
        s.vertexShader="varying vec2 tailoring;\n"+s.vertexShader.replace("#include <begin_vertex>",
          "#include <begin_vertex>\n tailoring=uv;");
        s.fragmentShader="varying vec2 tailoring; uniform vec3 apronTint;\n"+s.fragmentShader.replace(
          "#include <color_fragment>",`#include <color_fragment>
          float panel=floor(.5*tailoring.y);
          vec2 cut=tailoring-vec2(0.,2.*panel);
          vec2 metres=cut*(panel<.5?vec2(.294,.607):panel<1.5?vec2(.232,.155):vec2(.642,.028));
          vec2 edge=min(cut,1.-cut)*(metres/max(cut,vec2(.0001)));
          float twill=sin(dot(metres,vec2(1811.,-1382.)));
          float fade=1.-smoothstep(.00042,.00183,max(fwidth(metres.x),fwidth(metres.y)));
          float shade=1.+fade*(twill*.107+.058*cos(metres.y*2468.));
          if(panel<1.5)diffuseColor.rgb=apronTint*mix(.88,1.032,cut.y);
          if(panel<2.5){
            vec2 aa=max(vec2(.00003),fwidth(edge));
            vec2 tape=1.-smoothstep(vec2(.0005),aa+.0008,abs(edge-(panel<1.5?.005:.003)));
            vec2 thread=smoothstep(vec2(-.47),vec2(.09),cos(metres.yx*1482.));
            shade*=.83+.17*smoothstep(.002,.013,min(edge.x,edge.y));
            diffuseColor.rgb*=shade;
            diffuseColor.rgb+=vec3(.317,.228,.143)*dot(tape,thread);
          }else diffuseColor.rgb*=1.24;`);
      };
      const mesh=apron=new THREE.SkinnedMesh(apronPattern(body,source),material);
      mesh.name="Sewn apron";
      mesh.bind(body.skeleton,body.skeleton.boneInverses[body.skeleton.bones.indexOf(hip)].clone().invert());
      mesh.frustumCulled=false;
      mesh.castShadow=mesh.receiveShadow=true;
      mesh.raycast=()=>{};
      hip.add(mesh);
    }
    apron.visible=true;
  }
  function dispose(){apron?.removeFromParent();apron?.geometry.dispose();apron?.material.dispose()}
  return {update,dispose};
}
