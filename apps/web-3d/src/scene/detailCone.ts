import type {Camera,Vector3} from "three";

// An orbiting camera can pass within arm's reach of a passenger on a
// different boat. The hull and skinned base stay in reflections and in
// shadow maps. Only defer close-up details outside the lens, with some
// lead on all four edges for a moving head, a raised arm or a pan.
export function inDetailView(camera:Camera,feet:Vector3){
  const p=camera.projectionMatrix.elements;
  if(p[11]!==-1)return true;
  const v=camera.matrixWorldInverse.elements;
  const x=feet.x,y=feet.y+.93,z=feet.z;
  const depth=-(v[2]*x+v[6]*y+v[10]*z+v[14]);
  const reach=depth+.73+.98*Math.abs(v[6]);
  if(reach<=0)return false;
  const across=v[0]*x+v[4]*y+v[8]*z+v[12];
  if(Math.abs(across*p[0]-p[8]*depth)>reach+p[0]*(.52+.98*Math.abs(v[4])))return false;
  const up=v[1]*x+v[5]*y+v[9]*z+v[13];
  return Math.abs(up*p[5]-p[9]*depth)<=reach+p[5]*(.52+.98*Math.abs(v[5]));
}
