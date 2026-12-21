import * as THREE from "three";
import type { ResidentAppearance } from "@eden/shared";

// Skin panels in all resident atlases share the same MakeHuman UVs. Mesh
// optimization reorders vertices and deletes skin hidden by different clothes,
// so vertex indices are not interchangeable between two people.
type Face = {
  frame: THREE.Vector4;
  eyeIndex: number;
  landmarks: Map<number,number>;
  mouth: number;
};

const { lerp, smoothstep }=THREE.MathUtils;
const cache=new WeakMap<THREE.BufferGeometry,Face>();
const uvKey=(u:number,v:number)=>Math.round(u*65535)*65536+Math.round(v*65535);

export function faceOf(geometry:THREE.BufferGeometry):Face{
  const prior=cache.get(geometry);
  if(prior)return prior;
  const {uv,position}=geometry.attributes;
  const eyes=new THREE.Box3();
  let eyeIndex=-1;
  const point=new THREE.Vector3();
  const landmarks=new Map<number,number>();
  for(let i=0;i<uv.count;i++){
    const u=uv.getX(i),v=uv.getY(i);
    if(u>.75&&u<.875&&v>2/3&&v<5/6){
      eyes.expandByPoint(point.fromBufferAttribute(position,i));
      eyeIndex=i;
    }
    else if(u<.5&&v<2/3&&position.getY(i)>.45)landmarks.set(uvKey(u,v),i);
  }
  // Quantized position attributes use separate origins and scales for each
  // GLB. Work in units of eye spacing with the corneas as the depth datum.
  const centre=eyes.getCenter(new THREE.Vector3());
  const span=eyes.getSize(new THREE.Vector3());
  const width=span.x-span.y;
  if(width<=.01||!Number.isFinite(width))throw new Error("Missing resident eye geometry");
  const frame=new THREE.Vector4(centre.x,centre.y,eyes.max.z,width);
  const lip=landmarks.get(29489*65536+22577);
  const mouth=lip===undefined?-1.12:(position.getY(lip)-centre.y)/width;
  const result={frame,mouth,landmarks,eyeIndex};
  cache.set(geometry,result);
  return result;
}

// Apply the actual eye weights to the centre of the eyeballs, including the
// fitted head scale and each model's quantization transform.
export function eyeLevel(mesh:THREE.SkinnedMesh) {
  const {frame,eyeIndex}=faceOf(mesh.geometry);
  const centre=new THREE.Vector3(frame.x,frame.y,frame.z);
  return mesh.applyBoneTransform(eyeIndex,centre).applyMatrix4(mesh.matrixWorld).y;
}

function relative(p:THREE.Vector3,mesh:THREE.BufferGeometry,index:number,frame:THREE.Vector4){
  const attr=mesh.attributes.position;
  return p.set(attr.getX(index)-frame.x,attr.getY(index)-frame.y,attr.getZ(index)-frame.z).divideScalar(frame.w);
}

// Fit both parental profiles into the child's own rig. Ease out at the
// eyelids, ears, neck and hairline to keep fitted accessories in place.
export function inheritFace(
  base:THREE.BufferGeometry, first:THREE.BufferGeometry, second:THREE.BufferGeometry,
  appearance:ResidentAppearance
){
  if(!appearance.blend)return base;
  const child=faceOf(base),a=faceOf(first),b=faceOf(second);
  const out=base.clone();
  const {position,normal}=out.attributes;
  const p=new THREE.Vector3(),pa=new THREE.Vector3(),pb=new THREE.Vector3();
  const n=new THREE.Vector3(),na=new THREE.Vector3(),nb=new THREE.Vector3();
  const f=child.frame;
  const {blend,seed}=appearance;
  const bridge=((seed>>>9)%101-50)/1550;
  const jaw=((seed>>>17)%101-50)/1220;
  const cheeks=(seed%101-50)/1900;
  for(const [key,i] of child.landmarks){
    const j=a.landmarks.get(key),k=b.landmarks.get(key);
    if(j===undefined||k===undefined)continue;
    relative(p,base,i,f);
    const x=Math.abs(p.x);
    const exposure=smoothstep(p.z,-.98,-.33)*(1-smoothstep(p.y,.05,.66))
      *smoothstep(p.y,-2.33,-1.65)*(1-smoothstep(x,.92,1.32));
    if(!exposure)continue;
    const weight=exposure*.74*smoothstep(Math.hypot(x-.5,p.y*1.38),.26,.49);
    if(weight<=0)continue;
    relative(pa,first,j,a.frame);
    relative(pb,second,k,b.frame);
    const target=pa.lerp(pb,blend);
    // Correct only local profile features. Registration mismatches at UV seams
    // cannot pull a vertex across the face.
    const amount=weight*Math.min(1,.26/Math.max(.001,target.distanceTo(p)));
    const nose=Math.exp(-x*x*12-(p.y+.52)**2*3);
    const chin=smoothstep(-p.y,1.16,1.58);
    const cheek=Math.exp(-((x-.61)**2+(p.y+.53)**2)*5);
    p.lerp(target,amount);
    p.z+=weight*(bridge*nose+cheeks*cheek);
    p.x*=1+weight*chin*jaw;
    position.setXYZ(i,f.x+f.w*p.x,f.y+f.w*p.y,f.z+f.w*p.z);
    n.fromBufferAttribute(base.attributes.normal,i);
    na.fromBufferAttribute(first.attributes.normal,j);
    nb.fromBufferAttribute(second.attributes.normal,k);
    n.lerp(na.lerp(nb,blend),amount).normalize();
    normal.setXYZ(i,n.x,n.y,n.z);
  }
  cache.set(out,{...child,mouth:lerp(child.mouth,lerp(a.mouth,b.mouth,blend),.74)});
  return out;
}

export function blinkAt(time:number,seed:number){
  const cycle=3.08+(seed%185)*.014;
  const t=(time+(seed%819)*.027)%cycle;
  return smoothstep(t,0,.067)*(1-smoothstep(t,.078,.194));
}

// Work in bind space before skinning so gaze, glabellar movement, jaw
// opening and the swept fringe all follow the same head through a turn.
export const expressionVertex=/* glsl */`
  if (position.y > .45) {
    vec3 q=(position-uEyes.xyz)/uEyes.w;
    float ax=abs(q.x);
    bool skin=uv.x<.5 && uv.y<.66667;
    bool iris=uv.x>.75 && uv.x<.875 && uv.y>.66667 && uv.y<.83333;
    bool lashes=uv.x>.75 && uv.x<.875 && uv.y>.83333;
    bool brow=uv.x>.875 && uv.y>.66667;
    if(iris) {
      vec3 centre=vec3(sign(q.x)*.5,0.,-.248);
      vec3 eye=q-centre;
      vec2 fixation=uGaze-vec2(sign(q.x)*uVergence,0.);
      vec2 c=cos(fixation),s=sin(fixation);
      eye.xz=mat2(c.x,-s.x,s.x,c.x)*eye.xz;
      eye.yz=mat2(c.y,-s.y,s.y,c.y)*eye.yz;
      transformed+=uEyes.w*(centre+eye-q);
      transformed.z-=uEyes.w*.158*uBlink;
    } else if(skin||lashes||brow) {
      float lid=brow?0.:(1.-smoothstep(.174,.349,abs(ax-.5)))*
        (1.-smoothstep(.102,.184,abs(q.y)))*smoothstep(-.27,-.091,q.z);
      float closing=uBlink+(1.-uBlink)*uFeeling.z;
      float outside=clamp(abs(ax-.498)*3.94,0.,1.);
      float open=lid*(smoothstep(-.064,.044,q.y)*.013-.005);
      float fold=-.051+.034*outside*outside+.018*(ax-.5);
      transformed.y+=uEyes.w*(open*(1.-closing)-lid*(q.y-fold)*closing);
      transformed.yz+=uEyes.w*lid*trackLid(q.xy,uGaze)*(1.-closing);
      transformed.z+=uEyes.w*lid*.033*closing;
      if(lashes){
        float root=smoothstep(-.007,.021,q.y);
        transformed.y-=uEyes.w*lid*root*closing*.027*smoothstep(.034,.085,q.y);
      }
      float arch=(1.-smoothstep(.276,.521,abs(ax-.512)))*
        smoothstep(.086,.231,q.y)*(1.-smoothstep(.336,.64,q.y))*smoothstep(-.49,-.18,q.z);
      float inner=1.-smoothstep(.205,.755,ax);
      // Brow cards are a separate surface. Lids may never pull them down.
      float browY=(.138+.115*inner)*uFeeling.y+.041*uFeeling.w*sign(q.x);
      transformed.y+=uEyes.w*(brow?browY:arch*browY);
      if(brow)transformed.z-=uEyes.w*.017;
      transformed.x+=uEyes.w*arch*sign(q.x)*min(.0,uFeeling.y)*.067;
      float face=smoothstep(-.618,-.17,q.z);
      float jaw=face*(1.-smoothstep(.34,1.,ax))*
        smoothstep(uMouth-.103,uMouth+.047,2.*uMouth-q.y)*smoothstep(-2.25,-1.51,q.y);
      float corner=face*exp(-14.*pow(abs(ax-.374),2.)-19.*pow(abs(q.y-uMouth),2.));
      float cheek=face*exp(-7.1*pow(abs(ax-.626),2.)-7.8*pow(abs(q.y+.584),2.));
      // Topology, not height, separates the lips. They often share the
      // same Y in the resting pose, particularly at the corners. Follow
      // the lower UV island with the jaw and keep the upper one in place.
      float lipRow=uv.x*4096.-1504.;
      bool inside=uv.y>.574&&uv.y<.659&&uv.x>.377&&uv.x<.462;
      // The oral cavity has duplicate vertices along the cut. Map their
      // UVs back to the matching fold to keep both sides welded on speech.
      float archDistance=abs(lipRow-215.71);
      if(inside)lipRow=mix(361.,350.,smoothstep(68.,81.,archDistance));
      float lower=smoothstep(354.,360.,lipRow);
      float opening=face*(1.-smoothstep(.161,.336,ax));
      float lips=opening*smoothstep(306.,333.,lipRow)*(1.-smoothstep(379.,401.,lipRow));
      float seal=(1.-uArticulation.y)*(1.-smoothstep(.0,.48,uSpeech));
      float purse=uArticulation.x;
      float smile=uFeeling.x*(1.-uArticulation.y);
      float grin=uDelight*(1.-uArticulation.y);
      jaw=mix(jaw,lower,lips);
      float closeIn=mix(-.009,.022,lower)*seal;
      // A speaking jaw opens about the rear of the mandible. The
      // commissures stay coupled to the cheeks as the teeth separate.
      float depth=.116-.021*purse;
      float hinge=jaw*(1.-0.527*corner);
      float topLift=.008+.011*(1.-purse)+.021*max(0.,smile)+.077*grin;
      float cupid=.008*exp(-217.*ax*ax)-.006*exp(-179.*pow(abs(ax-.133),2.));
      float spread=.076*smile-.085*purse-.009*uSpeech+.028*grin;
      float pull=smile*(.122*corner+.095*cheek)+grin*(.056*corner+.029*cheek);
      // Round the upper lip during a smile. Its centre rises a little
      // while the lower lip wraps back against the jaw near the corners.
      float bow=grin*lips*exp(-84.*ax*ax);
      pull+=bow*mix(.032,.012,lower);
      float sideLift=.012*corner*uFeeling.w*sign(q.x);
      transformed.y+=uEyes.w*(pull+sideLift-depth*hinge*uSpeech+
        lips*(closeIn+(cupid+topLift*(1.-lower))*uSpeech));
      transformed.x+=uEyes.w*sign(q.x)*(corner*spread+.018*cheek*smile);
      transformed.z+=uEyes.w*(.048*cheek*smile-.055*corner*smile-jaw*.021*uSpeech+
        lips*(lower*seal*.013+0.053*purse)*(1.-smoothstep(.071,.158,abs(q.y-uMouth))));
    } else if(uv.x<.5 && uv.y>.66667) {
      // Comb the long front sweep up and out from the cornea while keeping
      // its roots and the silhouette behind each ear in the original pose.
      float fringe=smoothstep(-1.18,.16,q.z)*(1.-smoothstep(.27,.851,q.x));
      float f=fringe*(1.-smoothstep(.1,1.51,q.y));
      float lift=1.-smoothstep(-.16,1.23,q.y);
      float arc=f*mix(.268,.057+.201*lift,uPart);
      vec2 hair=q.yz+vec2(.18,1.18);
      vec2 combed=mat2(cos(arc),-sin(arc),sin(arc),cos(arc))*hair;
      float sweep=-uPart*(.32+.429*lift)*f;
      vec2 side=mat2(cos(sweep),-sin(sweep),sin(sweep),cos(sweep))*vec2(q.x,combed.y);
      vec3 style=vec3(side.x,combed.x-.18,side.y-1.18);
      style.y+=uPart*f*(.106-.139*style.x);
      transformed+=uEyes.w*(style-q);
    }
  }
`;
