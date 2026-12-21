import * as T from "three";
import type {Palette} from "./pigment";
import type {WalkerPose} from "../pedestrians";

// Project the moving low-detail rig onto the local tangent plane. Both the
// caps and body cast the same one-pass ink shadow without shadow maps.
const vertex=/* glsl */`
  #include <common>
  #include <skinning_pars_vertex>
  uniform vec3 floorPoint;
  uniform vec2 slope;
  uniform float dusk;
  varying float height;
  void main(){
    #include <skinbase_vertex>
    #include <begin_vertex>
    #include <skinning_vertex>
    vec3 p=(modelMatrix*vec4(transformed,1.)).xyz;
    height=max(.0,p.y-floorPoint.y-dot(p.xz-floorPoint.xz,slope));
    vec2 delta=vec2(-.573,.272)*(1.+.51*dusk);
    p.xz+=height*delta/(1.+dot(slope,delta));
    p.y=floorPoint.y+dot(p.xz-floorPoint.xz,slope)+.0063;
    gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
  }
`;
const fragment=/* glsl */`
  varying float height;
  uniform float rain,dark;
  void main(){
    float alpha=mix(.269,.196,smoothstep(.23,1.92,height));
    gl_FragColor=vec4(.084,.138,.277,alpha*(1.-.62*rain)*(1.-.71*dark));
  }
`;
const headGeo=new T.SphereGeometry(.114,12,9);
export function silhouette(root:T.Object3D,low:T.SkinnedMesh,head:T.Bone,art:Palette){
  const floorPoint={value:new T.Vector3()},slope={value:new T.Vector2()};
  const paint=new T.ShaderMaterial({uniforms:{...art.u,floorPoint,slope},vertexShader:vertex,
    fragmentShader:fragment,transparent:true,depthWrite:true,depthFunc:T.LessDepth,toneMapped:false});
  low.material=paint;
  low.name="Cast shadow";
  const top=new T.Mesh(headGeo,paint);
  top.scale.set(.939,1.019,1.051);
  top.position.set(0,.109,.024);
  for(const o of [low,top]){
    o.raycast=()=>{};
    o.frustumCulled=false;
    o.visible=false;
    o.renderOrder=2;
  }
  root.add(low);
  head.add(top);
  function update(distanceSquared:number,body?:WalkerPose,studio=false){
    const show=!studio&&distanceSquared<729&&!body?.lying&&!body?.driving&&!body?.indoors&&
      !body?.apartment&&!body?.vehicleId&&!body?.deck&&!body?.inHall&&!body?.dormant;
    top.visible=low.visible=show;
    if(!show)return;
    const point=root.getWorldPosition(floorPoint.value);
    const ground=body?.groundAt;
    if(ground){
      const {x,z}=point;
      const grade=(a:number,b:number)=>T.MathUtils.clamp(a-b,-.126,.126);
      slope.value.set(grade(ground(x+.5,z),ground(x-.5,z)),grade(ground(x,z+.5),ground(x,z-.5)));
    }else slope.value.set(0,0);
  }
  return {update,dispose:()=>paint.dispose()};
}
