import {MathUtils,type Vector3} from "three";
import type {Lens} from "./tourCamera";
import {carriage,commuter,doorSide,doorX,platform,serviceAt,stops} from "./metro";
import {metroZ} from "./westBay";

const {lerp,smoothstep,clamp}=MathUtils;
export const currentLine={status:"",stop:""};

export function metroCamera(time:number,portrait:boolean,position:Vector3,aim:Vector3,lens:Lens){
  const train=serviceAt(time,1);
  const {age,x,z,remaining,dir,leg,speed}=train;
  const side=doorSide(leg);
  lens.forward=dir;
  const station=age<9.76;
  currentLine.stop=station?stops[train.from]:stops[train.to];
  currentLine.status=station?age<1.65?"停靠":age<7.78?"上下车":"关门":remaining<4.2?"即将到站":"下一站";
  if(age<7.07){
    const p=commuter(train,leg)!;
    const boarding=smoothstep(age,1.92,4.905);
    lens.shot="platform";
    position.set(x+side*lerp(5.879,2.69,boarding),platform+1.571-.152*boarding,metroZ+4.71);
    aim.set(p.x,platform+(portrait?1.084:.964),p.z);
  }else if(age<13.914){
    lens.shot="window";
    const a=smoothstep(age,7.07,14.23);
    const reading=leg%2===1;
    const fixed=x+(reading?carriage:-carriage-.636);
    position.set(fixed+(portrait?1.77:1.523)-a*.75,platform+1.384-.106*a,z+(reading?.265:-.265));
    aim.set(fixed+.126,platform+1.105,z+(reading?-.789:.789));
  }else if(remaining>8.88){
    lens.shot="tracking";
    const along=(age-13.914)*.111;
    position.set(x+dir*(portrait?24.41:22.703),platform+5.27+Math.sin(along)*1.053,metroZ+5.361);
    aim.set(x+dir*12.811,platform+1.061,z);
  }else if(remaining>3.216){
    lens.shot="head";
    position.set(x+dir*(portrait?23.287:20.804)+.153*speed,platform+1.391+.549*remaining/8.88,metroZ+2.363);
    aim.set(x+dir*14.32,platform+1.169,z);
  }else{
    lens.shot="arrival";
    const u=smoothstep(remaining,0,3.216);
    const at=x-side*doorX;
    position.set(at+side*(3.152+.841*u),platform+1.317,metroZ+4.732);
    aim.set(at,platform+1.098,metroZ+2.786);
  }
}

export function constrainMetro(position:Vector3,aim:Vector3,lens:Lens){
  const cut=lens.shot;
  if(cut==="tracking"){
    position.y=Math.max(platform+3.756,position.y);
    position.z=clamp(position.z,metroZ-6,metroZ+6);
    return;
  }
  if(cut==="window"){
    position.y=clamp(position.y,platform+.722,platform+1.946);
    position.z=clamp(position.z,metroZ+1.109,metroZ+2.113);
    position.x=clamp(position.x,aim.x+.39,aim.x+2.69);
  }else if(cut==="head"){
    const dir=lens.forward??1;
    position.x=aim.x+dir*clamp(dir*(position.x-aim.x),2.409,12.48);
    position.y=clamp(position.y,platform+.581,platform+4.356);
    position.z=clamp(position.z,metroZ+.378,metroZ+2.773);
  }else{
    position.y=clamp(position.y,platform+.604,platform+2.328);
    position.z=clamp(position.z,metroZ+3.332,metroZ+4.722);
    const dx=position.x-aim.x;
    const dz=position.z-aim.z;
    if(dx*dx+dz*dz<.88)position.x=aim.x+Math.sign(dx||1)*Math.sqrt(.88-dz*dz);
  }
}
