import { LIVE_VEHICLES } from "./worldPhysics";
import { livePedestrians,unobstructed,type WalkerPose,type Walkways } from "./pedestrians";

// Frame the head in the visible strip between the top bar and the
// resident sheet (bottom 46% on narrow screens). The closest camera may
// be only 1.42 m away in a furnished room.
export function followFrame(radius:number, headY:number, fov:number, viewportHeight:number,
                            sheet:boolean, topBarBottom:number) {
  const close=Math.max(0,Math.min(1,(3.4-radius)/1.6));
  const height=Math.max(1.36,headY-.09+.21*close);
  const top=Math.min(.33, Math.max(sheet ? .163 : .125, (topBarBottom+14)/viewportHeight));
  const crownAngle=Math.atan2(headY+.27-height,radius);
  const angleToTop=Math.atan((1-2*top)*Math.tan(fov*Math.PI/360));
  const headroom=height+radius*Math.tan(crownAngle-angleToTop);
  const centred=1.02+close*(headY-1.18);
  const aim=Math.min(height-.02,sheet ? headroom : Math.max(centred,headroom));
  return {height,aim};
}

// Score views from the walker's actual feet. A side view in an aisle is
// preferable to a frontal shot hidden by furniture or another pedestrian.
export function findView(body:WalkerPose,layout:Walkways,mobile:boolean,previousAngle?:number){
  const preferred=mobile?4.94:3.58;
  let best=Infinity;
  const view={angle:body.yaw,radius:1.48};
  for(const radius of [preferred,preferred*.81,2.46,1.86,1.42]){
    for(let i=0;i<28;i++){
      const angle=body.yaw+.31+i*Math.PI/14;
      const x=Math.sin(angle),z=Math.cos(angle);
      const eye={x:body.x+x*radius,z:body.z+z*radius};
      if(!unobstructed(body,eye,layout.walls))continue;
      const frontal=1-Math.cos(angle-body.yaw-.31);
      let cost=frontal*1.24+(preferred-radius)*.56;
      if(previousAngle!==undefined)cost+=.52*(1-Math.cos(angle-previousAngle));
      // Only tolerate low cover when there is no unobstructed viewpoint
      // (for instance when a moving crowd has filled a very narrow room).
      if(!unobstructed(body,eye,layout.scenery))cost+=16;
      if(cost>=best)continue;
      for(const person of livePedestrians.values()){
        if(person===body||Math.abs(person.y-body.y)>.67)continue;
        const dx=person.x-body.x+.18*person.speed*Math.sin(person.yaw);
        const dz=person.z-body.z+.18*person.speed*Math.cos(person.yaw);
        const forward=dx*x+dz*z;
        if(forward<.1||forward>radius+.42)continue;
        cost+=Math.max(0,.68-Math.abs(dx*z-dz*x))*6;
      }
      for(const car of LIVE_VEHICLES.values()){
        if(body.vehicleId===car.id)continue;
        const dx=car.x-body.x+car.vx*.21,dz=car.z-body.z+car.vz*.21;
        const forward=dx*x+dz*z;
        if(forward<.5||forward>radius+1.97)continue;
        cost+=Math.max(0,1.53-Math.abs(dx*z-dz*x))*2.15;
      }
      if(cost<best){
        best=cost;view.angle=angle;view.radius=radius;
      }
    }
    if(best<.44)break;
  }
  return view;
}
