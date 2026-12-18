import * as THREE from "three";
import type {ResidentAppearance} from "@eden/shared";
import type {Visitor} from "./coastMotion";

type Cut="bob"|"layers"|"sweep"|"long"|"tied"|"crop"|"curls";
type Knot=[number,number,number];

function haircut(model:string,guest?:Visitor):Cut{
  if(guest)return guest==="coral"?"layers":guest==="lagoon"?"long":"tied";
  if(model==="journal")return "bob";
  if(["designer","pearl","dawn"].includes(model))return "layers";
  if(["student","broker"].includes(model))return "sweep";
  if(["director","willow"].includes(model))return "long";
  if(["runner","orchid","artist","iris","ochre"].includes(model))return "tied";
  return model==="cove"?"curls":"crop";
}
const cache=new Map<Cut,THREE.BufferGeometry>();
const V=THREE.Vector3;

// Thin, tapered locks over the opaque mass. Guides are in units of the
// fitted face's interocular distance. Neighboring strands share the flow
// but vary in length, thickness, curl, pigment and distance from the head.
function createLocks(cut:Cut){
  const existing=cache.get(cut);
  if(existing)return existing;
  const verts:number[]=[],normals:number[]=[],colors:number[]=[],idx:number[]=[];
  let state=173;
  function random(){
    state=(Math.imul(1664525,state)+1013904223)>>>0;
    return state/4294967296;
  }
  const signed=()=>2*random()-1;
  const tangent=new V(),out=new V(),side=new V(),p=new V(),prev=new V();
  const root=new V(0,.41,-1.19);
  function locks(count:number,spread:number,points:Knot[]){
    const steps=4*points.length;
    for(let j=0;j<count;j++){
      const w=signed(),dx=.75*signed(),dz=signed();
      const curl=random()**4;
      const width=(.0018+.004*random())*(1-.42*curl);
      const path=new THREE.CatmullRomCurve3(points.map(([x,y,z],i)=>{
        const t=i/(points.length-1),mass=spread*(.32+.68*t);
        return new V(x+mass*(dx+.263*signed()),y+mass*(w+.205*signed()),z+mass*(dz+curl*.6+.19*signed()));
      }));
      const tint=.33+random()**2*1.75;
      const extent=1-.17*random();
      const phase=random()*6.28;
      for(let i=0;i<=steps;i++){
        const t=i/steps;
        path.getPoint(extent*t,p);
        path.getTangent(extent*t,tangent);
        out.subVectors(p,root).normalize();
        side.crossVectors(tangent,out).normalize();
        if(i>0&&side.dot(prev)<0)side.negate();
        prev.copy(side);
        p.addScaledVector(side,(.002+.016*curl)*Math.sin(t*10+phase));
        out.addScaledVector(tangent,-out.dot(tangent)).normalize();
        const thick=width*(1-t**3);
        const c=tint*(.81+.19*Math.sin(t*5.3));
        const k=verts.length/3;
        for(const d of [-thick,thick]){
          verts.push(p.x+d*side.x,p.y+d*side.y,p.z+d*side.z);
          normals.push(out.x,out.y,out.z);
          colors.push(c,c,c);
        }
        if(i>0)idx.push(k-2,k-1,k,k,k-1,k+1);
      }
    }
  }
  if(["bob","layers","sweep"].includes(cut)){
    const short=cut==="sweep",full=cut==="bob";
    const front=full?.526:short?.328:.215;
    const y=full?.58:short?.708:.812;
    locks(87,.265,[[.55,1.38,-.26],[.42,1.11,front-.124],[.22,y+.142,front],[0,y,front+.047],
      [-.64,y-.117,front-.056],[-.96,.239,front-.277],[-1.156,short?-.08:-.524,short?-.73:-.33]]);
    locks(35,.226,[[.47,1.47,-.148],[.074,1.462,.148],[-.47,1.15,front-.08],
      [-.952,.798,front-.276],[-1.213,.38,front-.53],[-1.241,short?.04:-.87,-.633]]);
    if(!short){
      const z=full?-.67:-.25;
      locks(48,.156,[[.49,1.218,.08],[.855,.861,.03],[1.04,.28,z+.163],[1.15,-.48,z],
        [1.15,-1.09,z-.21],[.902,-1.671,z-.423]]);
      locks(81,.198,[[-.57,1.36,.017],[-1.003,.83,front-.32],[-1.162,-.02,front-.41],
        [-1.32,-.74,front-.73],[-1.096,-1.533,front-1.113]]);
    }
  }else if(cut==="long"||cut==="tied"){
    for(const s of [-1,1]){
      locks(23,.132,[[s*.39,1.36,-.21],[s*.77,1.071,-.162],[s*.989,.55,-.31],[s*1.098,.035,-.484],
        [s*1.01,-.69,-.561],[s*1.103,cut==="long"?-2.156:-1.038,-.845]]);
      locks(29,.118,[[s*.19,1.182,-.065],[s*.47,1.324,.014],[s*.71,1.658,-.501],[s*.82,1.41,-1.84]]);
    }
  }else if(cut==="crop"){
    for(let i=-4;i<=4;i++){
      const x=i*.204;
      const y=.907-.315*x*x,z=.144-.46*x*x;
      locks(13,.119,[[x,y-.13,z-.082],[x+.048,y+.034,z+.059],[x+.129,y+.266,z-.025],[x+.064,y+.504,z-.36]]);
    }
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute("position",new THREE.Float32BufferAttribute(verts,3));
  geo.setAttribute("normal",new THREE.Float32BufferAttribute(normals,3));
  geo.setAttribute("color",new THREE.Float32BufferAttribute(colors,3));
  geo.setIndex(idx);
  cache.set(cut,geo);
  return geo;
}

const shades:Record<Cut,string>={bob:"#352422",layers:"#c3ae92",sweep:"#502d21",tied:"#301f17",long:"#452c22",curls:"#271b15",crop:"#2c231e"};
export function attachLocks(body:THREE.SkinnedMesh,head:THREE.Bone,eyes:THREE.Vector4,look:ResidentAppearance,guest?:Visitor) {
  const cut=haircut(look.model,guest);
  if(cut==="curls")return;
  const pigment=new THREE.Color(shades[cut]).lerp(new THREE.Color(look.hair),look.blend?.64:.25);
  const material=new THREE.MeshStandardMaterial({color:pigment,side:THREE.DoubleSide,
    roughness:.55,vertexColors:true,transparent:true,opacity:cut==='layers'?.48:.61,depthWrite:false});
  material.forceSinglePass=true;
  const mesh=new THREE.Mesh(createLocks(cut),material);
  mesh.name="Temple hair";
  const bind=body.skeleton.boneInverses[body.skeleton.bones.indexOf(head)].clone().multiply(body.bindMatrix);
  mesh.position.set(eyes.x,eyes.y,eyes.z).applyMatrix4(bind);
  mesh.scale.setScalar(eyes.w*bind.getMaxScaleOnAxis());
  mesh.raycast=()=>{};
  head.add(mesh);
  return mesh;
}
