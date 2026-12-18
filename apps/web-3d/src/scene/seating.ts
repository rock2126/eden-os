// Equipment shared by the furniture, feet and contact shadows. All
// measurements are relative to the finished floor, never world Y.
export const studioRest={height:.082,width:.642,depth:.502,fromSeat:.507};
export const cafeBase={height:.072,radius:.516,fromSeat:.75};
export const trainCushion=.444;

export function footrestHeight(seat?:string){
  if(seat?.startsWith("desk"))return studioRest.height;
  if(seat?.startsWith("table"))return cafeBase.height;
  return 0;
}
