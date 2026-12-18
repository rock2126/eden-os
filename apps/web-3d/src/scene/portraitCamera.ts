import {MathUtils,Matrix4,Quaternion,Vector3} from "three";
import {APARTMENTS as A} from "@eden/shared";
import {livePedestrians,unobstructed,type WalkerPose,type Walkways} from "./pedestrians";
import type {EyeFrame} from "./eyeContact";

const up=new Vector3(0,1,0),forward=new Vector3(0,0,-1);
const {clamp,lerp,smoothstep}=MathUtils;

// Compose in the *uncovered* rectangle, then solve a rotation that places
// the bridge of the nose at that pixel without sliding the physical camera
// around the subject. The frustum still spans the whole canvas.
export function portraitFrame(width:number,height:number,bar:number,clean:boolean){
  const narrow=width<=820;
  const left=0,right=clean||narrow?width:width-398;
  const top=clean?0:Math.min(height*.27,bar+6);
  const bottom=!clean&&narrow?height*.54:clean?height:height-37;
  const fraction=Math.max(.234,(bottom-top)/height);
  return {
    x:(left+right)/width-1,
    y:1-2*lerp(top,bottom,.403)/height,
    span:Math.max(.51/fraction,.335*height/(right-left)),
    aspect:width/height,
  };
}

type Frame=ReturnType<typeof portraitFrame>;

function apartmentWall(p:Vector3,where:Vector3){
  const x=p.x-A.x,z=p.z-A.z,a=where.x-A.x,b=where.z-A.z;
  if(Math.abs(a)>A.width*.5-.176||Math.abs(b)>A.depth*.5-.166)return true;
  if(Math.abs(a)>.84&&Math.abs(x)>.84&&Math.sign(z)!==Math.sign(b))return true;
  for(const side of [-.89,.89]){
    if((x-side)*(a-side)>=0)continue;
    const at=Math.abs(lerp(z,b,(side-x)/(a-x)));
    if(at<.67||at>1.56)return true;
  }
  return false;
}

// Distances are measured from the eyes, not the resident origin. Favour
// the same shoulder across frames, especially when two people converse.
export class PortraitTracker {
  readonly eye=new Vector3();
  readonly position=new Vector3();
  readonly orientation=new Quaternion();
  readonly focus=new Vector3();
  private readonly offset=new Quaternion();
  private readonly matrix=new Matrix4();
  private readonly ray=new Vector3();
  private readonly vertical=new Vector3();
  private readonly axis=new Vector3();
  private readonly test=new Vector3();
  private readonly direction=new Vector3();
  private readonly facing=new Vector3();
  private side=.256;
  private radius=1;
  private distance=1;
  private last="";
  private next=0;
  private cached:Frame|undefined;
  private fov=38;
  reset(){this.last=""}

  private choose(body:WalkerPose,head:EyeFrame,layout:Walkways,far:number){
    let cost=Infinity;
    const previous=this.side;
    if((body.driving??0)>.6){
      this.side=1.028;
      this.radius=.714;
      return;
    }
    if(body.task){
      // The espresso machine or pastry case can be taller than the actor's
      // eye line. Keep the lens on the working side of the counter.
      this.side=body.x< -11? -1.183:1.183;
      this.radius=Math.min(far,.813);
      return;
    }
    for(const r of [far,far*.8,far*.61,.424]){
      const base=(far-r)*2.147;
      if(base>=cost)break;
      for(const angle of [.256,-.256,.524,-.524,0,.886,-.886,1.226,-1.226]){
        let score=base+Math.abs(angle-.18)*.291+Math.abs(angle-previous)*.156;
        if(score>=cost)continue;
        const pos=this.test.copy(this.facing).applyAxisAngle(this.vertical,angle);
        pos.multiplyScalar(r).add(head.center);
        if(body.apartment?apartmentWall(head.center,pos):!unobstructed(head.center,pos,layout.walls))score+=12;
        if(body.seatId?.startsWith("desk")&&pos.z<-12.79)score+=8;
        if(body.apartment&&body.seatId){
          // The desk lamp rises to seated eye level. Avoid looking through
          // its shade, including when framing the shot to the left of the UI.
          const x=body.x-.286*Math.sign(body.x-A.x),z=body.z+.82*Math.sign(body.z-A.z);
          const d=this.axis.subVectors(pos,head.center);
          const t=clamp(((x-head.center.x)*d.x+(z-head.center.z)*d.z)/(r*r),0,1);
          const gap=Math.hypot(head.center.x+t*d.x-x,head.center.z+t*d.z-z);
          if(gap<.215&&pos.y<body.y+1.54)score+=5;
        }
        if(score>=cost)continue;
        for(const other of livePedestrians.values()){
          if(other===body||!other.eyeFrame)continue;
          const p=other.eyeFrame.center;
          const along=clamp(this.ray.subVectors(p,head.center).dot(this.axis.subVectors(pos,head.center))/r**2,0,1);
          const distance=this.axis.lerpVectors(head.center,pos,along).distanceTo(p);
          score+=Math.max(0,.39-distance)*16;
          if(score>=cost)break;
        }
        if(score<cost){
          this.side=angle;this.radius=r;cost=score;
        }
      }
    }
  }

  update(id:string,body:WalkerPose,layout:Walkways,frame:Frame,time:number,dt:number){
    const head=body.eyeFrame;
    if(!head)return false;
    const cut=this.last!==id||this.eye.distanceToSquared(head.center)>1.35||this.cached!==frame;
    const ride=(body.driving??0)>.19;
    const lying=body.lying??0;
    const reach=clamp(frame.span*1.88,.891,1.249)+.157*lying;
    // Preserve headroom through a reclining transition without a polar flip.
    this.vertical.copy(up).lerp(head.up,smoothstep(lying,.04,.76)).normalize();
    this.facing.copy(head.forward);
    const gardener=body.activity==="tend";
    const pitch=body.task?.194:gardener?-.063:.076;
    const level=body.task?.876:gardener?.193:.78;
    this.facing.addScaledVector(this.vertical,pitch-.316*lying-this.vertical.dot(this.facing)*level).normalize();
    this.vertical.applyAxisAngle(this.facing,.143*lying);
    if(cut||time>this.next){
      this.choose(body,head,layout,reach);
      this.next=time+.109;
    }
    const n=cut?1:1-Math.exp(-dt*(ride?33:10.24));
    this.axis.copy(this.facing).applyAxisAngle(this.vertical,this.side);
    this.direction.lerp(this.axis,n).normalize();
    this.eye.lerp(head.center,cut||ride?1:1-Math.exp(-dt*23));
    this.distance=lerp(this.distance,this.radius,n);
    this.position.copy(this.eye).addScaledVector(this.direction,this.distance);
    this.fov=lerp(this.fov,clamp(2*Math.atan2(frame.span*.5,this.radius)*180/Math.PI,25,91),n);
    const extent=Math.tan(this.fov*Math.PI/360);
    this.ray.set(frame.x*extent*frame.aspect,frame.y*extent,-1).normalize();
    this.offset.setFromUnitVectors(this.ray,forward);
    this.orientation.setFromRotationMatrix(this.matrix.lookAt(this.position,this.eye,this.vertical)).multiply(this.offset);
    this.focus.copy(forward).applyQuaternion(this.orientation).multiplyScalar(this.distance).add(this.position);
    this.cached=frame;
    this.last=id;
    return {fov:this.fov,depth:this.distance*-this.ray.z};
  }
}
