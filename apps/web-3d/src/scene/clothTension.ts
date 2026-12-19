import {MathUtils,Vector2,Vector3,Vector4,type SkinnedMesh} from "three";
import type {ResidentModel} from "@eden/shared";

// Read the actual solved joints, including IK targets and mixed poses.
// An elbow crease should not reset at a change of activity or camera.
export function clothTension(mesh:SkinnedMesh,model:ResidentModel){
  const {bones,boneInverses}=mesh.skeleton;
  const id=(name:string)=>bones.findIndex(b=>b.name===name);
  const hip=id("Hips");
  const rest=(name:string)=>new Vector3().setFromMatrixPosition(boneInverses[id(name)].clone().invert())
    .applyMatrix4(boneInverses[hip]);
  const arm=rest("LeftArm"),elbow=rest("LeftForeArm"),knee=rest("LeftLeg");
  // Atlas panels differ between the loose, fitted and long sleeve tees.
  const cut=model==="courier"?2:model==="lake"||model==="writer"?1:model==="fern"?4:
    ["artist","dawn","willow"].includes(model)?3:["designer","cove","orchid"].includes(model)?5:0;
  const bends=new Vector4(),load=new Vector4(),torsion=new Vector2();
  const uniforms={
    uNeckline:{value:rest("Neck")},
    uSleeve:{value:new Vector4(arm.x,arm.y,elbow.x,elbow.y)},
    uTrouser:{value:new Vector4(knee.x,knee.y,hip,cut)},
    uBends:{value:bends},uLoad:{value:load},uTorso:{value:torsion}
  };
  const v=new Vector3();
  function limb(parent:string,joint:string,child:string,shoulder?:string){
    const proximal=bones[id(parent)],hinge=bones[id(joint)],end=bones[id(child)];
    const upper=hinge.position.clone().normalize(),lower=end.position.clone().normalize();
    const clavicle=shoulder?bones[id(shoulder)]:undefined;
    return (channel:number)=>{
      const cosine=upper.dot(v.copy(lower).applyQuaternion(hinge.quaternion));
      bends.setComponent(channel,MathUtils.clamp(1-cosine,0,1.42));
      v.copy(upper).applyQuaternion(proximal.quaternion);
      if(clavicle)v.applyQuaternion(clavicle.quaternion);
      load.setComponent(channel,v.z);
    };
  }
  const leftArm=limb("LeftArm","LeftForeArm","LeftHand","LeftShoulder");
  const rightArm=limb("RightArm","RightForeArm","RightHand","RightShoulder");
  const leftLeg=limb("LeftUpLeg","LeftLeg","LeftFoot");
  const rightLeg=limb("RightUpLeg","RightLeg","RightFoot");
  const lumbar=bones[id("Spine")],thoracic=bones[id("Spine1")];
  function update(){
    leftArm(0);leftLeg(1);rightArm(2);rightLeg(3);
    torsion.set(lumbar.rotation.x+thoracic.rotation.x,lumbar.rotation.y+thoracic.rotation.y);
  }
  return {uniforms,update};
}

export const loadDeclarations=/* glsl */`
  uniform vec4 uSleeve,uTrouser,uBends,uLoad;
  uniform vec3 uNeckline;
  uniform vec2 uTorso;
  uniform mat4 uCutBind;
`;

// The loose shirts hang past the hip. During a stride, don't let
// the thigh carry half the hem. Release the front over a raised knee.
export const looseHem=/* glsl */`
  if(uv.x>=.5&&uv.y<.6666667){
    vec3 panel=(uCutBind*vec4(position,1.)).xyz;
    float layer=uCut>.5?step(.25,_shelter.g):step(.5,uTrouser.w)*(1.-step(2.5,uTrouser.w))*(1.-step(.274,uv.y));
    if(layer>.5&&panel.y<.097&&panel.y>-.16){
      float reach=mix(uLoad.w,uLoad.y,smoothstep(-.07,.07,panel.x));
      float lift=smoothstep(.48,.914,reach);
      float stay=1.-smoothstep(-.037,.096,panel.y);
      mat4 pelvis=bindMatrixInverse*getBoneMatrix(uTrouser.z);
      vec3 fixedPoint=(pelvis*skinVertex).xyz;
      vec3 outward=vec3(panel.x,0.,panel.z);
      float flare=stay*(.04+.039*smoothstep(.08,.6,abs(reach)));
      transformed=mix(transformed,fixedPoint,.662*stay*(1.-lift));
      transformed+=(pelvis*vec4(outward*flare,0.)).xyz;
    }
  }
`;

// Asymmetric crests with a shallow valley on one side. Distances in the
// garment's rest pose and normal perturbation in deformed view space.
export const creaseDeclarations=/* glsl */`
  float foldHeight=0.;
  float pleat(float d,float invWidth){
    float a=d*invWidth,b=a-1.18;
    return exp(-a*a)-.536*exp(-1.49*b*b);
  }
  float fabricFolds(vec3 p,float seed){
    float side=p.x>0.?1.:-1.;
    vec2 bend=side>0.?uBends.xy:uBends.zw;
    vec2 force=side>0.?uLoad.xy:uLoad.zw;
    float size=uSleeve.y/.416;
    float x=abs(p.x)/size,y=p.y/size,z=p.z/size;
    float front=smoothstep(-.05,.068,z);
    float seam=uSleeve.x/size;
    float ease=seed*.018+.006*side;
    float fold=0.;
    if(y>.088&&x>seam-.076){
      float span=x-seam;
      float flex=bend.x;
      float raise=force.x;
      float t=.66*span-.75*(y-.416);
      float radial=.75*span+.66*(y-.416);
      float pinch=t+.56*radial-.19*z+.009*raise+ease;
      float pit=smoothstep(-.076,-.008,span)*(1.-smoothstep(.085,.163,t))*
        (1.-smoothstep(-.008,.103,radial));
      fold+=pit*(.00142+.00211*abs(raise))*
        (pleat(pinch-.028,93.)+.763*pleat(pinch+.38*radial-.066,109.));
      // The inside of the elbow compresses and the outside stretches.
      vec2 arm=(vec2(abs(p.x),p.y)-uSleeve.zw)/size;
      float dist=dot(arm,vec2(.663,-.747))+.32*z;
      float around=dot(arm,vec2(.747,.663));
      float d=dist+.29*around-.24*z+.008*flex;
      float region=smoothstep(.088,.137,y)*smoothstep(.038,.116,span)*(1.-smoothstep(.075,.164,abs(dist)));
      float crook=.29+.71*smoothstep(-.049,.063,z+.37*around);
      float ridge=pleat(d+.017+.32*z,62.)+.73*pleat(d-.019-.17*around,92.)
        +.532*pleat(d+.044+.295*around,127.)+.44*pleat(d-.041+.236*z,115.);
      fold+=region*crook*(.00154+.0026*flex)*ridge;
    }
    if(y>-.126&&y<.47&&x<seam+.06){
      float sideSeam=smoothstep(.008,seam-.024,x)*(1.-smoothstep(seam-.007,seam+.06,x));
      float pull=force.x;
      float curl=uTorso.x;
      float twist=side*uTorso.y;
      float lean=front*(.014*force.y+.037*curl);
      float fall=.44*x+.008*sin(32.*x+side)+.137*z;
      float h=y+lean+.23*ease+.352*p.x*uTorso.y;
      // Diagonal tension lines running down from each armhole.
      float dart=y-.224-.534*x+.213*z-.022*pull-.064*twist;
      fold+=sideSeam*(.00132+.0025*max(pull,0.))*
        (pleat(dart,71.)+.593*pleat(dart+.046-.114*z,99.));
      // Creases cluster over the belt when the trunk bends.
      float lap=smoothstep(-.125,-.059,y)*(1.-smoothstep(.143,.259,y));
      float waist=pleat(h-.106+fall*.563,56.)+.726*pleat(h-.077-.247*fall,78.)
        +.54*pleat(h-.128-.332*fall+.123*z,84.);
      float valley=pleat(h-.031+.42*fall+.007*sin(p.x*48.+.81),65.);
      float slack=.00317+.0035*max(curl,0.)+.00126*force.y;
      fold+=lap*slack*(sideSeam*waist+(.57+.13*side)*valley*smoothstep(.0,.06,x));
    }
    if(y<-.073){
      float h=(p.y-uTrouser.y)/size;
      float offset=(abs(p.x)-uTrouser.x)/size;
      float angle=.247*offset+.317*z;
      float contact=1.-smoothstep(.086,.223,abs(h));
      float flex=bend.y;
      float rear=1.-smoothstep(-.056,.044,z);
      float knee=pleat(h+.032-angle,54.)+.712*pleat(h+.08+.44*angle,84.)+
        .621*pleat(h-.039+.276*z-.29*offset,72.);
      fold+=contact*(.0016+.0028*flex)*knee*mix(1.-.75*front*flex,.98,rear);
      float thigh=1.-smoothstep(.0,.126,abs(y+.165));
      float hip=y+.176+.277*offset+.26*z+.041*force.y;
      fold+=smoothstep(.073,.131,-y)*thigh*front*(.0014+.0028*abs(force.y))*
        (pleat(hip+.031,62.)+.657*pleat(hip-.006+.117*offset,103.));
    }
    return fold*size;
  }
`;

export const clothRelief=/* glsl */`
  {
    vec3 fit=(uCutBind*vec4(vRest,1.)).xyz;
    float pixel=max(length(dFdx(fit)),length(dFdy(fit)));
    float cottonWeight=(1.-smoothstep(.004,.019,pixel))*(1.-smoothstep(3.1,6.,length(vViewPosition)));
    if(cottonWeight>.0){
      float clothHeight=fabricFolds(fit,uSeed)*cottonWeight;
      float firm=uSewing.x==3.?.728:1.;
      foldHeight=firm*clothHeight;
      float trough=clamp(-foldHeight*472.,0.,1.);
      diffuseColor.rgb*=1.-.17*trough;
      textileRoughness=clamp(textileRoughness+.057*trough,.42,.927);
    }
  }
`;


// Recover a gradient in view space even as the cloth stretches under skinning.
export const tensionNormal=/* glsl */`
  if(clothLayer){
    vec3 du=dFdx(-vViewPosition),dv=dFdy(-vViewPosition);
    vec3 across=cross(dv,normal),along=cross(normal,du);
    float det=dot(du,across);
    vec3 grad=sign(det)*(dFdx(foldHeight)*across+dFdy(foldHeight)*along)/max(1.e-10,abs(det));
    normal=normalize(normal-grad*min(1.,.48/max(1.e-6,length(grad))));
  }
`;

// The press screens occupy the bottom four rows of the thread atlas.
// Use the original cut coordinates so prints follow the ribs when turning.
export const inkPrint=/* glsl */`
  if((uTrouser.w>.5&&uCut<.5)||uCut>9.5){
    vec3 q=(uCutBind*vec4(vRest,1.)).xyz*(.416/uSleeve.y);
    float width=.183/uSleeve.x*(uSleeve.y/.416);
    float X=q.x*width,Y=q.y,Z=q.z;
    float collarStep=mix(.275,.287,step(2.5,uTrouser.w)*step(uTrouser.w,3.5));
    float panel=uCut>.5?step(.25,vShelter.g):
      max(step(.059,Y),step(-.105,Y)*(1.-step(collarStep,vMapUv.y)));
    if(panel>.5){
      vec3 garment=diffuseColor.rgb;
      if(uCut<.5){
        // A fine rolled edge follows the original circular neck opening.
        float fitted=max(step(4.5,uTrouser.w),step(2.5,uTrouser.w)*step(uTrouser.w,3.5));
        vec3 pigment=mix(uOutfit,uAccent,.225+.205*uSeed);
        float acid=step(.697,fract(2.348*uSeed));
        vec3 indigo=vec3(.018,.027,.044)+pigment*.126;
        vec3 ash=vec3(.407,.373,.328)+pigment*.22;
        vec3 jersey=mix(indigo,ash,acid);
        float marl=Y*673.+sin(127.*q.x+3.*sin(15.*Y));
        float slub=sin(marl)*sin(marl*.264+X*193.)*(1.-smoothstep(.87,2.36,fwidth(marl)));
        float shade=.96+.031*sin(71.*X+sin(23.*Y)+3.*Z)+.016*cos(112.*Z+116.*Y)+.051*slub;
        vec3 neck=q-uNeckline*(.416/uSleeve.y);
        vec2 collarAxis=vec2(neck.x*width,neck.z-mix(.009,.026,fitted));
        float neckRadius=length(collarAxis*vec2(.918,1.161));
        float collar=(1.-smoothstep(.086,.091,neckRadius))*smoothstep(.427,.452,Y);
        float rib=sin(132.*atan(collarAxis.y,collarAxis.x));
        float stitches=1.-smoothstep(.0008,.0022,abs(neckRadius-.095));
        float trim=mix(.61,.76+.114*rib,1.-smoothstep(.001,.0036,fwidth(X)));
        shade*=mix(1.,trim,collar)*(1.-.113*stitches*smoothstep(.428,.455,Y));
        float band=1.-smoothstep(.006,.0071,abs(Z-.009));
        float accent=band*smoothstep(.186,.206,abs(X))*smoothstep(.213,.34,Y);
        float back=smoothstep(.15,.211,abs(X))*(1.-smoothstep(.011,.021,abs(Z)));
        float seam=smoothstep(.005,.009,abs(Z-.009))*(1.-smoothstep(.009,.012,abs(Z-.009)));
        shade*=1.-.12*seam*back;
        garment=jersey*shade;
        garment=mix(garment,vec3(.709,.592,.432)*shade,accent*.748*step(2.5,uPattern));
        if(fitted>.5){
          float binding=1.-smoothstep(.009,.015,Y);
          garment*=1.-binding*.124;
        }
      }
      float small=step(.511,fract(uSeed*4.183));
      vec2 point=(vec2(X,Y)-mix(vec2(.0,.284),vec2(.069,.344),small))/mix(.184,.072,small);
      vec2 screen=point*vec2(1.,-1.)+.5;
      float index=floor(uSeed*8.);
      vec2 plate=vec2(mod(index,2.),2.+floor(index*.5));
      vec2 uv=(plate+clamp(screen,.008,.992))/vec2(2.,6.);
      vec2 dx=dFdx(screen)/vec2(2.,6.),dy=dFdy(screen)/vec2(2.,6.);
      if(Z>.023&&max(abs(point.x),abs(point.y))<.5&&uSeed>.123){
        vec3 masks=textureGrad(uWeave,uv,dx,dy).rgb;
        float worn=.865+.094*cos(541.*Y)*sin(715.*X)*(1.-smoothstep(.002,.006,fwidth(Y)));
        float wash=1.-smoothstep(.224,.546,max(length(dx),length(dy)));
        float light=smoothstep(.217,.292,dot(garment,vec3(.28,.61,.11)));
        vec3 paper=mix(vec3(.79,.735,.616),vec3(.029,.051,.067),light);
        vec3 second=mix(vec3(.711,.158,.046),vec3(.908,.502,.141),uVariation);
        vec3 third=mix(vec3(.033,.242,.242),vec3(.04,.092,.178),uSeed);
        vec3 print=masks.r*second+masks.g*paper+masks.b*third;
        float opacity=min(1.,dot(masks,vec3(1.)));
        garment+=worn*wash*(print-opacity*garment);
      }
      diffuseColor.rgb=garment;
    }
  }
`;
