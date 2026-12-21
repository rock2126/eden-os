import {Matrix4,SkinnedMesh,Vector3,MathUtils,type BufferGeometry} from "three";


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
export function pillowContact(mesh:SkinnedMesh,scalp:BufferGeometry){
  const head=mesh.skeleton.getBoneByName("Head")!;
  const spine=mesh.skeleton.getBoneByName("Spine")!;
  const base=new Matrix4(),p=new Vector3(),pivot=new Vector3();
  const samples:Vector3[]=[];
  const {position,paint}=scalp.attributes;
  function prepare(){
    for(let i=0;i<position.count;i++){
      if(paint.getW(i)!==2||position.getZ(i)>.014)continue;
      samples.push(new Vector3().fromBufferAttribute(position,i));
    }
  }
  // The actor's parent frame is the mattress frame. The lower spine is
  // the hinge, leaving both the pelvis and the covered legs stationary.
  return (bed:Matrix4,height:number,hotel:boolean,amount:number,embrace=0)=>{
    if(amount<=.84)return;
    if(!samples.length)prepare();
    const depth=pillowCenter(hotel),load=smoothstep(amount,.84,.986);
    for(let step=0;step<2;step++){
      head.updateWorldMatrix(true,false);
      base.copy(bed).invert();
      pivot.setFromMatrixPosition(spine.matrixWorld).applyMatrix4(base);
      let gap=Infinity,lever=0;
      for(const sample of samples){
        p.copy(sample).applyMatrix4(head.matrixWorld).applyMatrix4(base);
        p.x=(p.x-embrace*.156)/(1-.16*Math.abs(embrace));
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
