import {memo,useMemo} from "react";
import {fishGeometry} from "./fish";
import {mergeGeometries} from "three/examples/jsm/utils/BufferGeometryUtils.js";
import * as THREE from "three";
import {MeshBuilder} from "./geometry";

export type Uniform="quay"|"deck"|"pilot";
const orange="#f97413",dark="#173444",iron="#657481",white="#e6e7d9";
const ice="#b5d8df";

// A rigid shell follows the actual head bone, including glances and nods.
export const HardHat=memo(function HardHat({duty}:{duty:Uniform}){
  const geometry=useMemo(()=>{
    const m=new MeshBuilder();
    const color=duty==="deck"?"#e8791c":duty==="pilot"?"#e6e9df":"#fcca36";
    m.ellipsoid([0,.166,.028],[.108,.084,.135],color);
    m.ellipsoid([0,.155,.049],[.12,.016,.159],color);
    m.ellipsoid([0,.175,.022],[.114,.017,.139],duty==="pilot"?dark:color);
    if(duty!=="pilot"){
      for(const s of [-1,0,1])m.ellipsoid([s*.043,.226-.007*s*s,.022],[.009,.032,.081],color);
    }else m.ellipsoid([0,.15,.13],[.097,.012,.079],dark);
    m.box([0,.197,.156],[.042,.024,.004],dark,[-.2,0,0]);
    m.box([0,.198,.159],[.032,.006,.004],white,[-.2,0,0]);
    return m.build();
  },[duty]);
  return <mesh castShadow geometry={geometry}><meshStandardMaterial vertexColors roughness={.322}/></mesh>;
});

const chest=new MeshBuilder();
chest.box([0,-.086,0],[.502,.031,.352],dark);
for(const s of [-1,1]){
  chest.box([0,-.021,s*.168],[.501,.163,.019],"#266b8b");
  chest.box([s*.237,-.034,0],[.021,.124,.344],"#25638a");
  for(let i=-5;i<=5;i++)chest.box([i*.042,-.02,s*.181],[.01,.151,.012],"#3983a0");
  chest.box([0,.066,s*.169],[.534,.026,.039],"#528e9f");
  chest.box([s*.25,.062,0],[.027,.026,.353],"#528e9f");
  chest.box([s*.237,.029,0],[.026,.062,.154],dark);
  chest.box([s*.237,.05,0],[.021,.029,.113],white);
  chest.box([.104,.008,s*.194],[.16,.063,.009],white);
  chest.box([.076,.008,s*.201],[.069,.028,.006],orange);
  for(let k=0;k<5;k++)chest.box([.132+k*.008,.008,s*.201],[.004,.037,.005],iron);
}
const icedFish=[];
for(let i=0;i<5;i++){
  const x=-.169+i*.084,z=.014*Math.sin(4*i),s=i%2?1:-1;
  const fish=fishGeometry(0,true);
  fish.deleteAttribute("surface");
  fish.scale(.313,.285,.273);
  fish.rotateZ(s*1.321);
  fish.rotateY((s<0?Math.PI:0)+Math.sin(i*3.68)*.094);
  fish.translate(x,.047+.009*Math.sin(i*2.35),z);
  icedFish.push(fish);
  for(let j=0;j<4;j++)chest.box([x-.039,.023+.013*Math.sin(i+j),-.118+j*.066],[.032,.031,.029],ice,[j*.54,i*.92,j*.6]);
}
const box=chest.build();
box.deleteAttribute("uv");
const fishBox=mergeGeometries([box,...icedFish]);
export const FishBox=memo(function FishBox(){
  return <mesh geometry={fishBox} castShadow receiveShadow>
    <meshStandardMaterial vertexColors roughness={.452} metalness={.126}/>
  </mesh>;
});

export const jacket=/* glsl */`
  vec3 m=(uBind*vec4(vRest,1.)).xyz;
  float up=m.y-uRig.x;
  float isVest=(1.-smoothstep(.152,.217,abs(m.x)))*
    smoothstep(-.052,-.041,up)*(1.-smoothstep(uRig.y-.009,uRig.y+.01,m.y));
  float belt=1.-smoothstep(.013,.017,min(abs(up-.039),abs(up-.105)));
  float strap=1.-smoothstep(.016,.021,abs(abs(m.x)-.095));
  float zipper=1.-smoothstep(.007,.011,abs(m.x));
  vec3 cloth=mix(vec3(.029,.069,.107),vec3(.076,.145,.164),smoothstep(-.14,.34,up));
  vec3 jacket=mix(uVest,vec3(.738,.84,.82),max(belt,strap*.86));
  float seam=step(.027,m.z)*zipper;
  vec3 layer=mix(cloth,jacket,isVest*(1.-seam));
  diffuseColor.rgb=layer*(.56+1.38*lightness)+diffuseColor.rgb*.076;
`;

export function uniformData(mesh:THREE.SkinnedMesh,role:Uniform){
  const hip=mesh.skeleton.getBoneByName("Hips")!,neck=mesh.skeleton.getBoneByName("Neck")!;
  hip.updateWorldMatrix(true,false);
  neck.updateWorldMatrix(true,false);
  const matrix=hip.matrixWorld.clone().multiply(mesh.skeleton.boneInverses[mesh.skeleton.bones.indexOf(hip)]).multiply(mesh.bindMatrix);
  return {matrix,rig:new THREE.Vector2(hip.position.y,neck.matrixWorld.elements[13]+.016),
    color:new THREE.Color(role==="quay"?"#fa731f":role==="deck"?"#efa112":"#d9d2ae")};
}
