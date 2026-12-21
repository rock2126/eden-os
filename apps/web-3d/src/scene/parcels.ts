// Two legacy permits predate the hotel and the farm rail. Keep their
// saved address and ownership, and use one physical footprint in the
// mesh, the camera, pathfinding, first-person and movable-prop physics.
export function parcel(posX:number,posZ:number){
  let x=posX,z=posZ,width=5.3,depth=4.7;
  if(x===-22&&z===25){x=-25.274;z=22.078;width=3.461;depth=4.019}
  if(x===32&&z===24){z=24.349;width=4.621;depth=3.314}
  return {x,z,width,depth,scaleX:width/5.3,scaleZ:depth/4.7};
}
