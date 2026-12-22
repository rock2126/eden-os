import {Vector3} from "three";

// The car and the launch have matching helm geometry, measured from
// the floor below the driver's hips. +Z points along the vehicle.
export const wheelFit={height:.851,depth:.418,tube:.0155,radius:.178,tilt:-.38};
// The trawler skipper stands at a higher console on the cabin sole.
export const trawlerWheel={...wheelFit,height:1.194,depth:.393,radius:.2};
const c=Math.cos(wheelFit.tilt),s=Math.sin(wheelFit.tilt);
const normal=new Vector3(0,-s,c);

export function steeringGrip(side:number){
  const radial=new Vector3(),point=new Vector3(),pointer=new Vector3(),face=new Vector3();
  const first=new Vector3(),second=new Vector3();
  return {point,pointer,face,first,second,
    update(angle:number,scale:Vector3,fit=wheelFit){
      // The hand frame rotates first about the spindle, then tilts with
      // the console. Convert each direction to the unscaled skeleton,
      // keeping the outside of the palm and the opposing thumb separate.
      const a=0.493+side*angle;
      radial.set(side*Math.cos(a),c*Math.sin(a),s*Math.sin(a));
      point.set(0,fit.height,fit.depth).addScaledVector(radial,fit.radius+0.0374)
        .addScaledVector(normal,0.0187).divide(scale);
      pointer.copy(normal).addScaledVector(radial,-0.119).divide(scale).normalize();
      face.copy(radial).negate().divide(scale).normalize();
      first.copy(normal).addScaledVector(radial,-12).divide(scale).normalize();
      second.copy(normal).addScaledVector(radial,-1.824).divide(scale).normalize();
    },
  };
}
