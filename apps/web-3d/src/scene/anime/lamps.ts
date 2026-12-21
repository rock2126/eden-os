import {APARTMENTS,COMMUNITY_COURT,WEST_BAY,hotels} from "@eden/shared";
import {houseDepth,houseWidth,houseX,place,roomZ} from "../tennis/clubWalk";
import {court} from "../tennis/rally";

// Author lamp locations in the same metres as the fixtures. Localised
// irradiance is evaluated only at dusk and night, without shadow maps or
// any additional pass over the screen.
const v=(n:number)=>n.toFixed(4);
const litCourt=({x,z}:{x:number;z:number})=>`
    vec2 grounds=abs(p.xz-vec2(${v(x)},${v(z)}));
    if(grounds.x<19.8&&grounds.y<10.6&&p.y<9.81){
      float flood=1.-smoothstep(.86,1.,max(grounds.x/19.8,grounds.y/10.6));
      light+=vec3(.741,.814,.993)*flood;
    }`;
const rooms=([0,1] as const).map(id=>{
  const desk=place(id,"work"),bed=place(id,"sleep");
  return `
    if(abs(p.x-${v(houseX(id))})<${v(houseWidth*.5+.02)}&&abs(p.z-${v(roomZ)})<${v(houseDepth*.5+.09)}){
      float reading=pool(p-vec3(${v(desk.x+.603)},${v(WEST_BAY.level+1.141)},${v(desk.z+.868)}),1.228);
      float bed=pool(p-vec3(${v(bed.x+.998)},${v(WEST_BAY.level+.914)},${v(bed.z-.783)}),1.126);
      light+=vec3(1.,.746,.438)*(.091+reading*1.147+bed*.957);
    }`;
}).join("").replaceAll("--","- -");
const hotel=hotels.map(h=>`
    if(abs(p.x-${v(h.x)})<${v(h.w*.5)}&&abs(p.z-${v(h.z)})<${v(h.d*.5)})
      light+=vec3(.794,.526,.334)*(.361+pool(p-vec3(${v(h.x)},2.323,${v(h.z)}),2.176));`).join("").replaceAll("--","- -");
export const lamplight=/* glsl */`
  float pool(vec3 v,float span){
    float r=dot(v,v)/(span*span);
    return (1.-smoothstep(1.2,6.3,r))/(1.+r);
  }
  vec3 localLight(vec3 rgb,vec3 p){
    vec3 c=hour(rgb);
    if(dark+.26*dusk<.001)return c;
    vec3 light=vec3(0.);
    if(p.x< -385.&&p.x> -440.){
      ${litCourt(court)}
      if(p.z< -63.7&&p.y<4.03){
        ${rooms}
        vec3 tea=vec3(abs(p.x-${v(court.x)}),p.y,p.z-${v(roomZ+.184)});
        if(tea.x<4.5){
          float lantern=pool(vec3(tea.x-2.103,tea.y-3.02,abs(tea.z)-1.73),2.02);
          light+=vec3(1.,.796,.482)*(.158+lantern*1.205);
        }
      }
    }else if(p.x> -57.&&p.x<36.){
      ${litCourt(COMMUNITY_COURT)}
      vec2 buildingOffset=abs(p.xz-vec2(${v(APARTMENTS.x)},${v(APARTMENTS.z)}));
      if(buildingOffset.x<3.838&&buildingOffset.y<3.81){
        vec2 room=buildingOffset-vec2(2.31,1.86);
        float level=mod(p.y-${v(APARTMENTS.lobbyHeight)},${v(APARTMENTS.floor)});
        light+=vec3(.861,.658,.452)*(.284+pool(vec3(room.x,level-1.869,room.y),1.70));
      }
      if(p.y<4.184){
        ${hotel}
        light+=vec3(.819,.622,.376)*pool(p-vec3(-11.,2.41,13.665),4.583);
        light+=vec3(.608,.866,1.)*pool(p-vec3(11.,2.31,-12.23),3.306);
        if(abs(p.x)<8.&&p.z> -19.&&p.z<27.){
          vec3 lamp=vec3(abs(p.x)-4.45,p.y-3.8,abs(p.z)-12.);
          light+=vec3(1.,.771,.459)*pool(lamp,2.44);
        }
      }
    }
    return mix(c,rgb*vec3(1.046,.958,.842)+vec3(.046,.016,.014),
      min(vec3(.969),light)*(.88*dark+.249*dusk));
  }
`.replaceAll("--","- -");
