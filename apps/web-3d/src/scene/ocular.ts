import {Vector3,Matrix4,type Camera,type Bone,type SkinnedMesh,type Vector4,type OrthographicCamera} from "three";

// Coefficients of each lid rim in units of the resident's own eye spacing.
// Average the two eyes after mirroring the inner and outer corners.
export function rim(points:Vector3[],out:Vector3){
  const [a,,b]=points,c=points[points.length-2];
  const x=Math.abs(a.x)-.5,y=Math.abs(b.x)-.5,z=Math.abs(c.x)-.5;
  const slope=(b.y-a.y)/(y-x);
  const curve=((c.y-b.y)/(z-y)-slope)/(z-x);
  const linear=slope-curve*(x+y);
  out.x+=(a.y-linear*x-curve*x*x)*.5;
  out.y+=linear*.5;
  out.z+=curve*.5;
}

// Transform the actual lens into the unscaled head frame. Re-evaluate
// in onBeforeRender so secondary cameras (including portraits) agree.
export function ocularCamera(mesh:SkinnedMesh,head:Bone,frame:Vector4){
  const bind=mesh.skeleton.boneInverses[mesh.skeleton.bones.indexOf(head)].clone().multiply(mesh.bindMatrix);
  const origin=new Vector3(frame.x,frame.y,frame.z).applyMatrix4(bind);
  const spacing=frame.w*bind.getMaxScaleOnAxis();
  const cameraPoint=new Vector3(0,0,10);
  const inverse=new Matrix4();
  function update(camera:Camera){
    inverse.copy(head.matrixWorld).invert();
    if((camera as OrthographicCamera).isOrthographicCamera){
      cameraPoint.setFromMatrixColumn(camera.matrixWorld,2).transformDirection(inverse).multiplyScalar(1e4);
    }else{
      cameraPoint.setFromMatrixPosition(camera.matrixWorld).applyMatrix4(inverse).sub(origin).divideScalar(spacing);
    }
  }
  return {cameraPoint,update};
}

// Shared by the skin, lash roots and the shadow cast on the globe.
// The upper lid follows a downward glance further than the lower lid.
// Leave both canthi anchored and relax this correction through a blink.
export const lidTravel=/* glsl */`
  uniform vec3 uUpper,uLower;
  vec2 trackLid(vec2 q,vec2 gaze){
    float cx=abs(q.x)-.5;
    float upper=smoothstep(-.064,.034,q.y);
    float centre=1.-smoothstep(.037,.236,abs(cx));
    float easeUpper=clamp((uUpper.x-.041)*.61,-.005,.019);
    float easeLower=clamp((-.081-uLower.x)*.38,.0,.01);
    float rise=mix(.039,mix(.149,.094,smoothstep(-.124,.034,gaze.y)),upper);
    float dy=(rise*gaze.y+mix(easeLower,-easeUpper,upper))*centre;
    dy+=.008*cx*sign(q.x)*gaze.x;
    float depth=clamp(-dy*(q.y+.5*dy)*4.19,-.009,.014);
    return vec2(dy,depth);
  }
`;
