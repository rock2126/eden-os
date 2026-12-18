import {Bone,Matrix4,Vector4,type Object3D,type SkinnedMesh} from "three";

// Both the opaque hair cards and the fine filaments are addressed in
// eye spacings. Project them into the moving chest's metric frame. Only
// the roots are rigidly attached to the skull. Preserve depth through
// the layers as the lower locks drag against the back of the shirt.
export const fallShader=/* glsl */`
  uniform mat4 uRestChest,uFromEyes,uToEyes;
  uniform vec4 uDrag;
  vec3 drapeHair(vec3 local) {
    if(local.y>-.52)return local;
    vec3 rest=(uRestChest*vec4(local,1.)).xyz;
    float weight=1.-smoothstep(-.067,.212,rest.y);
    if(weight<=.001)return local;
    vec3 moving=(uFromEyes*vec4(local,1.)).xyz;
    vec3 p=mix(moving,rest,vec3(.81,.95,.93)*weight);
    float t=clamp((.181-rest.y)*2.,0.,1.);
    float fall=t*t;
    p.x+=fall*(uDrag.x+.005*sin(uDrag.z*2.57+rest.y*13.27+5.*rest.x));
    p.z+=fall*(uDrag.y+.003*sin(uDrag.z*3.31+rest.y*14.+7.*rest.x));
    float back=.104-.019*smoothstep(.045,.162,abs(p.x))-.018*smoothstep(.08,.18,p.y);
    float clearance=-back+.41*(rest.z+.066);
    // Smooth minimum. Avoid a hard break where a strand meets a shoulder.
    float blend=clamp(.5+.5*(p.z-clearance)/.021,0.,1.);
    float limited=mix(p.z,clearance,blend)-.021*blend*(1.-blend);
    float mantle=(1.-smoothstep(.099,.202,rest.y))*(1.-smoothstep(.004,.039,rest.z));
    p.z=mix(p.z,limited,mantle);
    p.x*=1.+uDrag.w*.176*weight;
    p.z=mix(p.z,max(-.107,p.z),uDrag.w*weight);
    return (uToEyes*vec4(p,1.)).xyz;
  }
`;

export function looseHair(body:SkinnedMesh,head:Bone,frame:Vector4,origin:Object3D){
  const spine=body.skeleton.getBoneByName("Spine2")!;
  const eyeToMesh=new Matrix4().makeScale(frame.w,frame.w,frame.w).setPosition(frame.x,frame.y,frame.z);
  const rest=body.skeleton.boneInverses[body.skeleton.bones.indexOf(spine)].clone()
    .multiply(body.bindMatrix).multiply(eyeToMesh);
  const chest=rest.clone(),inverse=rest.clone().invert();
  const drag=new Vector4(0,0,0,0);
  const uniforms={uRestChest:{value:rest},uFromEyes:{value:chest},uToEyes:{value:inverse},uDrag:{value:drag}};
  let vx=0,vz=0,last=NaN;
  function update(dt:number,time:number,speed:number,yaw:number,lying:number){
    origin.updateWorldMatrix(true,false);
    chest.copy(spine.matrixWorld).invert().multiply(origin.matrixWorld);
    inverse.copy(chest).invert();
    const angle=yaw+head.rotation.y;
    const turn=Number.isFinite(last)&&dt>.0001?Math.sin(angle-last)/dt:0;
    last=angle;
    const x=.007*Math.max(-3,Math.min(3,turn));
    const z=-.019*Math.min(2.2,speed);
    if(dt>.23)vx=vz=drag.x=drag.y=0;
    let step=Math.min(.135,dt);
    while(step>0){
      const h=Math.min(step,.01);
      vx+=h*(141*(x-drag.x)-17*vx);
      vz+=h*(114*(z-drag.y)-14*vz);
      drag.x+=h*vx;
      drag.y+=h*vz;
      step-=h;
    }
    drag.z=time;
    drag.w=lying;
  }
  return {uniforms,update};
}
