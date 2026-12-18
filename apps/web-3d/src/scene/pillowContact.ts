import {Matrix4,SkinnedMesh,Vector3,MathUtils,type Bone} from "three";
import {faceOf} from "./facialShape";

const sq=(v:number)=>v*v;
const bell=(x:number,w:number)=>Math.exp(-sq(x/w));
const {abs,sin,cos}=Math;
const {smoothstep}=MathUtils;

export const pillowCenter=(hotel:boolean)=>hotel?.765:.711;

// Coordinates relative to the centre of a pillow, measured from the
// mattress. This same surface guides the pose and the cloth morph.
export function pillowHeight(x:number,z:number,top:number,load:number){
  const u=x/.416,v=z/.264;
  const edge=Math.min(.426-abs(x),.273-abs(z));
  const rise=Math.max(0,1-sq(u))*Math.max(0,1-sq(v));
  const gathered=sin(75*x+31*z+1.4*sin(39*z))*cos(26*x+78*z+sin(x*37));
  const folds=(.0035+.0067*abs(u*v))*gathered+.0034*sin(63*z-11*x)*cos(35*x);
  const slack=.004*sin(12*x+sin(19*z))+.0016*cos(28*z+u*19);
  const depth=(.089+.017*top)*rise**.395;
  const seam=bell(edge-.009,.0065);
  const y=.086+top*(.002+depth+seam*.002+folds*smoothstep(edge,0,.024))+slack;
  if(!load||top<0)return y;
  const r=Math.hypot(x,(z-.022)*1.123);
  const a=Math.atan2(z-.022,x);
  const press=bell(r,.155)*smoothstep(edge,0,.054);
  const roll=bell(r-.168,.09)*smoothstep(edge,0,.034);
  const pleat=.0059*cos(19*a+.72*sin(7*a)+14*r)+.0036*sin(11*a+8.1*r);
  return y+load*(-.058*press+(.0098+pleat)*roll);
}

// Collect just the back of the skull in head-local coordinates. An
// inherited width, a sideways turn or a different shoe last all change
// the point where the scalp first rests against the pillow.
export function pillowContact(mesh:SkinnedMesh){
  const head=mesh.skeleton.getBoneByName("Head")!;
  const spine=mesh.skeleton.getBoneByName("Spine")!;
  const piece=new Vector3(),base=new Matrix4(),p=new Vector3(),pivot=new Vector3();
  const samples:{bone:Bone;point:Vector3;weight:number}[][]=[];
  const full=mesh.geometry;
  function prepare(){
    const binds=mesh.skeleton.boneInverses.map(b=>b.clone().multiply(mesh.bindMatrix));
    const {frame}=faceOf(full);
    const {position,uv,skinIndex,skinWeight}=full.attributes;
    for(let i=0;i<position.count;i++){
      if(uv.getX(i)>.5||uv.getY(i)>2/3)continue;
      if(position.getZ(i)>frame.z-frame.w*1.51||position.getY(i)<frame.y-1.73*frame.w)continue;
      const support=[];
      for(let k=0;k<4;k++){
        const joint=skinIndex.getComponent(i,k),weight=skinWeight.getComponent(i,k);
        if(!weight)continue;
        const point=new Vector3().fromBufferAttribute(position,i).applyMatrix4(binds[joint]);
        support.push({bone:mesh.skeleton.bones[joint],point,weight});
      }
      samples.push(support);
    }
  }
  // The actor's parent frame is the mattress frame. The lower spine is
  // the hinge, leaving both the pelvis and the covered legs stationary.
  return (bed:Matrix4,height:number,hotel:boolean,amount:number)=>{
    if(amount<=.84)return;
    if(!samples.length)prepare();
    const depth=pillowCenter(hotel),load=smoothstep(amount,.84,.986);
    for(let step=0;step<2;step++){
      head.updateWorldMatrix(true,false);
      base.copy(bed).invert();
      pivot.setFromMatrixPosition(spine.matrixWorld).applyMatrix4(base);
      let gap=Infinity,lever=0;
      for(const sample of samples){
        p.setScalar(0);
        for(const {bone,point,weight} of sample)
          p.addScaledVector(piece.copy(point).applyMatrix4(bone.matrixWorld),weight);
        p.applyMatrix4(base);
        if(p.y-height>.217+gap)continue;
        if(p.y>height+.3||p.z>-.36||abs(p.x)>.23||abs(p.z+depth)>.258)continue;
        const h=p.y-height-pillowHeight(p.x,p.z+depth,1,load);
        if(h<gap){gap=h;lever=pivot.z-p.z}
      }
      if(!isFinite(gap)||lever<.23)return;
      const correction=MathUtils.clamp((gap-.001)/lever,-.052,.099);
      spine.rotation.x-=correction*load;
    }
  };
}
