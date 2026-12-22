import {bookTray} from "./suncare";
import {Euler,MathUtils,Quaternion,Vector3} from "three";

// Measurements in the device frame. The glass faces -Z. Both wrists,
// the reading line and the screen use the same rigid transform.
export const slate={width:.25,height:.163,thickness:.012,screen:-.0066};
export type TabletPose=ReturnType<typeof readingPose>;
const {smoothstep,euclideanModulo:cycle}=MathUtils;

export function readingPose(){
  const center=new Vector3(),rotation=new Quaternion(),angles=new Euler(),line=new Vector3();
  return {center,rotation,line,stroke:0,zoom:0,nod:0,turn:0,
    update(t:number,hip:number,arm:number,read:number){
      const lower=smoothstep(Math.sqrt(1-read),0,.601);
      const u=cycle(t,12.468);
      const tap=u>8.612?u-10.05:u-6.41;
      const move=smoothstep(tap,-.43,-.084)-smoothstep(tap,.073,.447);
      this.stroke=move;
      this.zoom=smoothstep(u,6.428,6.716)-smoothstep(u,10.069,10.351);
      center.set(.007*Math.sin(.81*t),hip+(.374-.15*lower+.005*Math.sin(1.52*t)+.008*move)*arm,
        (.396-.079*lower+.006*Math.cos(.67*t))*arm);
      angles.set(.767+.19*lower+.023*Math.cos(.833*t)+.04*move,.036*Math.sin(.951*t)+.022*move,
        .022*Math.sin(.74*t)-.018*move,"YXZ");
      rotation.setFromEuler(angles);
      // Follow the title, scan left to right, then inspect the inset.
      const row=cycle(u,1.039),photo=smoothstep(u,5.502,6.128)-smoothstep(u,10.69,11.41);
      const scan=.092-.063*smoothstep(row,.021,.946);
      const textY=.035-.013*Math.min(u,5.8)/1.039*(1-smoothstep(u,10.6,12.35));
      const y=MathUtils.lerp(textY,.011+.012*Math.sin(t*.84),photo);
      this.nod=.749-1.39*y;
      this.turn=.077-.164*photo;
      line.set(MathUtils.lerp(scan,-.048+.029*Math.sin(1.94*t),photo),y,slate.screen)
        .applyQuaternion(rotation).add(center);
    }
  };
}

// Blend from the stand into the reading frame, keeping the
// bottom edge clear of the wooden rail as the tablet leaves the tray.
export function placeOnTray(book:TabletPose,height:number,carry:number){
  const {center,rotation,line}=book;
  center.x=MathUtils.lerp(bookTray.x,center.x,carry);
  center.y=MathUtils.lerp(height+bookTray.y,center.y,carry)+.082*Math.sin(Math.PI*carry);
  center.z=MathUtils.lerp(bookTray.z,center.z,carry);
  rotation.slerp(docked,1-carry);
  line.copy(center);
  book.nod=.506;
}
const docked=new Quaternion().setFromEuler(new Euler(bookTray.angle,0,0));

export function tabletGrip(side:number,length:number){
  const point=new Vector3(),pointer=new Vector3(),face=new Vector3(),first=new Vector3(),second=new Vector3();
  const curl=[.465,.674,.765,.805];
  return {point,pointer,face,first,second,curl,
    update({center,rotation,stroke}:TabletPose,scale:Vector3){
      const move=side<0?stroke:0;
      // Offset the knuckle by the thickness of this particular palm.
      // A longer metacarpal also brings the thumb farther from the glass.
      const reach=length-.103;
      const depth=scale.y-scale.z;
      curl[0]=.457-.284*depth;
      curl[2]=.769+.349*depth;
      curl[3]=.805+.735*depth;
      const oppose=.18+2.13*reach-.198*(scale.x-1)+.094*(scale.y-1);
      const breadth=.143+.141*reach+.027*(scale.x-1)-.009*(scale.z-1);
      const offset=.0224+.147*reach+.019*(scale.z-1)+.005*(scale.y-1);
      point.set(side*breadth,-.012,offset).applyQuaternion(rotation).add(center).divide(scale);
      pointer.set(-side*.218,.45,1).applyQuaternion(rotation).divide(scale).normalize();
      face.set(-side,0,-.25).applyQuaternion(rotation).divide(scale).normalize();
      first.set(-side*.526,.74,.492).applyQuaternion(rotation).divide(scale).normalize();
      second.set(-side*.624,.48-.23*move,oppose-.024*move-.102*Math.sin(Math.PI*move)).applyQuaternion(rotation).divide(scale).normalize();
    }
  };
}
