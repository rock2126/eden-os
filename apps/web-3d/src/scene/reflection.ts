import {Matrix4,Quaternion,Vector3,type Camera,type Object3D,type Scene} from "three";

// A projected reflection samples the last reflected camera's texture in
// world space. Reusing the image therefore preserves registration on the
// water plane. Never reuse it after a cut, projection change, tide datum
// change, or a move of the mesh's local origin.
export class ReflectionSchedule {
  private projection=new Matrix4();
  private previous=new Matrix4();
  private origin=new Vector3();
  private at=new Vector3();
  private rotation=new Quaternion();
  private age=Infinity;

  due(camera:Camera,origin:Vector3,small:boolean){
    const p=camera.position;
    const fixed=this.previous.equals(camera.matrixWorld);
    const high=p.y>9;
    const interval=fixed?(small?5:3):high?3:p.y>3?2:1;
    if(++this.age<interval&&this.origin.equals(origin)&&this.projection.equals(camera.projectionMatrix)
      &&(fixed||(this.at.distanceToSquared(p)<(high?.024:.008)&&Math.abs(this.rotation.dot(camera.quaternion))>.99995)))return false;
    this.previous.copy(camera.matrixWorld);
    this.projection.copy(camera.projectionMatrix);
    this.origin.copy(origin);
    this.at.copy(p);
    this.rotation.copy(camera.quaternion);
    this.age=0;
    return true;
  }
}

// Omit sheltered or subpixel details from the nested water pass. Keep
// skyline, ground, lamps, hulls and quay at every distance. The main camera
// and the shadow map never inherit the visibility changes.
type Details=Map<Object3D,{x:number;z:number;radius2:number}>;
const layers=new WeakMap<Scene,Details>();
export function registerReflection(scene:Scene,part:Object3D,x:number,z:number,radius:number){
  let set=layers.get(scene);
  if(!set){set=new Map();layers.set(scene,set)}
  const layer=set;
  layer.set(part,{x,z,radius2:radius*radius});
  return ()=>{layer.delete(part)};
}
export function restrictReflection(scene:Scene,camera:Camera,hidden:Object3D[]){
  const detail=layers.get(scene);
  if(!detail)return;
  const {x,y,z}=camera.position;
  detail.forEach((a,item)=>{
    if(item.visible&&(x-a.x)**2+(z-a.z)**2+y*y>a.radius2){
      item.visible=false;
      hidden.push(item);
    }
  });
}
export function restoreReflection(hidden:Object3D[]){
  for(const item of hidden)item.visible=true;
  hidden.length=0;
}
