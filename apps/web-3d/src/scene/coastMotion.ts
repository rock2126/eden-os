import * as THREE from "three";

/** The fitted visitor rigs are a closed set of adult assets. No resident
 * appearance or family record is converted into one of these models. */
export const coastWardrobe={
  maris:{age:33,skin:"director",suit:"#9d221c",trim:"#f38b58",hair:"#221f2e",sway:.84},
  dune:{age:31,skin:"cove",suit:"#f2ae23",trim:"#ffd583",hair:"#603327",sway:.68},
  coral:{age:35,skin:"pearl",suit:"#086a70",trim:"#68b7b9",hair:"#ecc399",sway:.59},
  lagoon:{age:27,skin:"journal",suit:"#1a4277",trim:"#abd2e2",hair:"#ad462c",sway:.77}
} as const;
export type Visitor=keyof typeof coastWardrobe;

const {clamp}=THREE.MathUtils;

/** Follow the animated base rather than a sine wave or the render clock.
 * The moving target is interpolated on bounded substeps, so stopping,
 * turning and changing speed also change the amplitude and phase. */
function follower(frequency:number,damping:number,limit:number){
  let x=0,v=0,last=NaN;
  return (target:number,dt:number)=>{
    if(!Number.isFinite(last)||dt>.134){
      last=x=target;
      v=0;
      return 0;
    }
    const n=Math.max(1,Math.ceil(dt*180)),h=dt/n;
    for(let i=1;i<=n;i++){
      const drive=last+(target-last)*i/n;
      v+=(frequency*frequency*(drive-x)-2*damping*frequency*v)*h;
      x+=v*h;
    }
    last=target;
    return clamp(x-target,-limit,limit);
  };
}

export function fabricMotion(mesh:THREE.SkinnedMesh,visitor:Visitor){
  const hips=mesh.skeleton.getBoneByName("Hips")!,spine=mesh.skeleton.getBoneByName("Spine2")!;
  hips.updateWorldMatrix(true,false);
  spine.updateWorldMatrix(true,false);
  const bind=hips.matrixWorld.clone().multiply(mesh.skeleton.boneInverses[mesh.skeleton.bones.indexOf(hips)])
    .multiply(mesh.bindMatrix);
  const height=spine.matrixWorld.elements[13]-.044;
  const shape=new THREE.Vector3(hips.position.y,height,1/bind.elements[0]);
  const {sway}=coastWardrobe[visitor];
  const offset=new THREE.Vector4();
  const vertical=follower(16.8,.37,.023);
  const across=follower(15.4,.53,.016);
  const hip=follower(18.3,.63,.013);
  const hair=follower(9.2,.49,.062);
  return {bind,shape,offset,sway,update(dt:number){
    const dx=hips.position.x;
    const chest=dx-.25*hips.rotation.z;
    offset.set(vertical(hips.position.y,dt),across(chest,dt),hip(dx,dt),hair(dx-.18*hips.rotation.y,dt));
  }};
}

// Displace the textile and the skin with the same continuous field in rest
// space, before skinning. Fade to zero at the rib cage, straps and spine.
export const coastVertex=/* glsl */`
  vec3 m=(uBind*vec4(position,1.)).xyz;
  if(uv.y<.666667){
    float horizontal=1.-smoothstep(.144,.204,abs(m.x));
    float chest=horizontal*(1.-smoothstep(.035,.132,abs(m.y-uForm.y)))*smoothstep(.018,.103,m.z);
    float hips=horizontal*(1.-smoothstep(.041,.166,abs(m.y-uForm.x+.044)))*(1.-smoothstep(-.112,-.024,m.z));
    transformed.y+=uForm.z*(chest*uLag.x+hips*uLag.z*sign(m.x)*.29);
    transformed.x+=uForm.z*(chest*uLag.y+hips*uLag.z);
    transformed.z-=uForm.z*chest*uLag.x*.19;
  }else if(uv.x<.5){
    float tips=1.-smoothstep(uForm.y+.03,uForm.y+.301,m.y);
    transformed.x+=uForm.z*tips*uLag.w*.6;
  }
`;
