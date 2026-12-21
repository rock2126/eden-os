// This is an illustration, not a uniform satellite projection. Register
// both ends of the bridge, the canal, pier, downtown and lighthouse to
// the drawing. Forward and inverse use the same monotone survey.
const east=[[-544,.043],[-412.5,.196],[-227.5,.317],[-62,.501],[-38.48,.536],
  [0,.593],[35,.788],[112,.819],[375,1]];
const south=[[-325,0],[-172,.163],[-70.5,.342],[-40.5,.379],[-9,.404],[18,.443],
  [44,.509],[63,.552],[94.5,.574],[185,.732],[244,.783],[435,.988]];
function interpolate(points:number[][],value:number,flip:boolean){
  const a=flip?1:0,b=1-a;
  if(value<=points[0][a])return points[0][b];
  for(let i=1;i<points.length;i++){
    const l=points[i-1],r=points[i];
    if(value>r[a])continue;
    return l[b]+(r[b]-l[b])*(value-l[a])/(r[a]-l[a]);
  }
  return points.at(-1)![b];
}
export function onChart(x:number,z:number){
  return [interpolate(east,x,false),interpolate(south,z,false)];
}
export function inWorld(u:number,v:number){
  return [interpolate(east,u,true),interpolate(south,v,true)];
}
export const chartMarks=[
  ["西湾",-412.5,-40.5],["山脉",-28,-172],["市区",0,-12],["农庄",39,13],
  ["海滩",7,38],["港口",-49,36],["群岛",6,185],["鲸湾",-52,363],
] as const;
export const viewPosition={x:-7,z:-4,yaw:0};
