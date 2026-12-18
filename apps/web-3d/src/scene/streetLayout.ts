// A road's axis, lateral coordinate, width, and endpoints in world metres.
export const streets: ["x"|"z",number,number,number,number][] = [
  ["x",-20,6.8,-49,48], ["x",4,7.4,-50,23], ["x",28,6.4,-42,19.18], ["x",29.15,4.1,19.18,53], ["x",19,6,-55,-36],
  ["z",0,7.4,-35,31.2], ["z",20,5.7,-23.4,19.9], ["z",17.67,3.02,19.9,24.95], ["z",-46.4,6.4,-23.4,22], ["z",-39.1,6.4,16,31.2],
];
export const lamps = [
  [-4.45,12], [4.45,12], [-4.45,23], [4.45,23], [-4.45,-12], [4.45,-12],
  [-16,8.25], [16,8.25], [-23,-.45], [-11,-.45], [11,-.45],
  [-15,-15.95], [15,-15.95], [-28,-15.95], [28,-15.95],
  ...Array.from({length:10}, (_,i)=>[i===2?-16.8:-34+i*8,31.98]),
];

export const planterRows=[-14,13.3,18.5,22];

export function inStreet(x:number,z:number,clearance=0) {
  const r2=x*x+z*z;
  if(r2<(6.28-clearance)**2)return false;
  if(r2<(10.15+clearance)**2)return true;
  for(const [axis,center,width,from,to] of streets){
    const a=axis==="x"?x:z,b=axis==="x"?z:x;
    if(a>from-clearance&&a<to+clearance&&Math.abs(b-center)<width*.5+clearance)return true;
  }
  return false;
}

export const marketStalls=[[-22,-13],[-18,-13.8],[-14,-13]];
export const cityStands=[[26,-11],[29.4,-11],[26,-7]];
export const restPods=[[-10.8,-26],[-8.2,-26],[-5.6,-26]];

// Shared by the rail meshes, pedestrian routing, avatar and prop collisions.
// The breaks in the rail are real gates into the paths between the beds.
export const farmRails=[
  [29.2,.94,11.8,.079],[42.18,.94,9.17,.079],
  [29.6,22.1,8.6,.079],[41.92,22.1,9.7,.079],
  [23.32,1.88,.079,1.88],[23.32,7.09,.079,3.72],
  [23.32,15.07,.079,6.90],
  [46.76,5.31,.079,8.74],[46.76,17.7,.079,8.8],
];
