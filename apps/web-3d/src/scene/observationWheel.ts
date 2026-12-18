import {MeshBuilder,TAU,type XYZ} from "./geometry";
import {boardingHeight,walkTop,wheel} from "./westBay";

const {sin,cos}=Math;
const {r,count,period}=wheel;
const ivory="#e4e5df",brass="#b78556",metal="#425057",aqua="#215665";
const filament="#ffcf89",pearl="#fff3cc",mint="#6bede3";
const rim=(theta:number,radius:number,z:number):XYZ=>[radius*cos(theta),radius*sin(theta),z];

export function wheelAngle(time:number){
  return TAU*(time/period-.25);
}
export function suspension(time:number,id:number){
  const angle=wheelAngle(time)+TAU*id/count;
  return {x:r*cos(angle),y:r*sin(angle),
    // A hanging cabin rights itself as the rim turns. Residual swing at
    // the 1.4 m pendulum period is damped to less than half a degree.
    swing:.0052*sin(time*2.643+id*1.76)+.00197*cos(1.67*time+angle)};
}

export function supports(){
  const steel=new MeshBuilder(),deck=new MeshBuilder(),light=new MeshBuilder(),timber=new MeshBuilder();
  const y=walkTop-wheel.y,platform=boardingHeight-wheel.y;
  deck.box([0,(y+platform)/2-.129,0],[8.39,platform-y+.22,4.069],"#757570");
  for(let i=-12;i<=12;i++)timber.box([i*.334,platform-.042,0],[.327,.084,4.012],"#bc855b");
  for(const k of [-1,1]){
    const z=k*1.886;
    steel.beam([0,0,z],[0,0,2.194*k],.964,metal);
    light.beam([0,0,k*2.169],[0,0,k*2.199],.763,filament);
    steel.beam([0,0,k*2.191],[0,0,k*2.226],.524,brass);
    for(const s of [-1,1]){
      const x=s*8.4;
      deck.cushion([x,y+.543,z],[2.23,1.086,1.386],.109,"#aaa69d",undefined,2);
      steel.box([x,y+1.068,z],[1.18,.204,.986],metal);
      steel.beam([x,y+.946,z],[0,0,k*1.677],.334,ivory);
      steel.beam([x+s*.347,y+.81,z],[0,-1.89,k*1.732],.107,brass);
      light.beam([x,y+1.147,z+.36*k],[0,0,k*2.036],.047,filament);
      for(const l of [-1,1])steel.beam([x+.432*l,y+1.162,z-.27],[x+.432*l,y+1.162,z+.27],.033,metal);
      for(let i=0;i<=4;i++){
        const dx=4.16+i*.736;
        const rail=platform+.941-i*(platform-y)/4;
        steel.beam([s*dx,rail-.968,z],[s*dx,rail,z],.032,metal);
      }
      steel.beam([s*4.16,platform+.941,z],[s*7.104,y+.941,z],.047,ivory);
      steel.beam([s*4.16,platform+.48,z],[s*7.104,y+.48,z],.021,metal);
      steel.beam([s*1.342,platform+.952,z],[s*4.16,platform+.952,z],.047,ivory);
      for(let i=0;i<=8;i++){
        const dx=s*(1.342+.341*i);
        steel.beam([dx,platform,z],[dx,platform+.952,z],.028,metal);
      }
    }
    for(let i=0;i<10;i++){
      const h=(platform-y)*(10-i)*.1;
      const x=k*(4.323+.298*i);
      deck.box([x,y+h*.5,0],[.303,h,3.82],"#b8b2a6");
      light.box([x+k*.153,y+h-.029,0],[.014,.031,3.78],pearl);
    }
    light.box([0,platform-.132,k*2.043],[8.331,.049,.022],filament);
    steel.box([0,platform-.294,k*2.039],[8.378,.172,.031],aqua);
  }
  return {steel:steel.build(),deck:deck.build(),light:light.build(),boards:timber.build()};
}

export function spindle(){
  const frame=new MeshBuilder(),motor=new MeshBuilder(),cables=new MeshBuilder(),light=new MeshBuilder();
  frame.beam([0,0,-1.678],[0,0,1.678],1.217,ivory);
  for(const side of [-1,1]){
    const z=side*1.167;
    for(let i=0;i<count;i++){
      const a=TAU*i/count,b=TAU*(i+1)/count,h=.5*(a+b);
      if(side===1)frame.beam(rim(a,r,-1.382),rim(a,r,1.382),.103,metal);
      motor.beam(rim(a,r,1.28*side),rim(a,r,1.386*side),.179,brass);
      frame.beam(rim(a,r,z),rim(h,r,z),.102,ivory);
      frame.beam(rim(h,r,z),rim(b,r,z),.102,ivory);
      frame.beam(rim(a,r,z),rim(h,r+.739,1.281*side),.064,ivory);
      frame.beam(rim(b,r,z),rim(h,r+.739,1.281*side),.064,ivory);
      for(const t of [a,h]){
        const next=t+(b-a)*.5;
        frame.beam(rim(t,r+.739,1.281*side),rim(next,r+.739,1.281*side),.085,ivory);
        frame.beam(rim(t,r+.739,1.281*side),rim(next,r+.739,-1.281*side),.051,ivory);
        light.beam(rim(t,r+.742,1.368*side),rim(next,r+.742,1.368*side),.047,filament,true);
        light.beam(rim(t,r,z+.103*side),rim(next,r,z+.103*side),.042,i%2===0?mint:pearl,true);
        frame.beam(rim(t,2.337,z),rim(next,2.337,z),.059,ivory);
      }
      frame.beam(rim(a,1.124,z),rim(a,r,z),.076,ivory);
      for(const s of [-1,1])cables.beam(rim(a,1.21,z),rim(a+s*(b-a)*1.61,r-.038,z),.022,brass);
      light.beam(rim(a,1.3,z+.09*side),rim(a,r-.27,z+.09*side),.032,i%2?mint:filament,true);
      frame.beam(rim(a,3.117,z),rim(b,3.117,z),.08,ivory);
      light.beam(rim(a,3.117,z+.083*side),rim(b,3.117,z+.083*side),.042,pearl);
    }
  }
  return {frame:frame.build(),metal:motor.build(),cables:cables.build(),light:light.build()};
}

export function gondola(){
  const shell=new MeshBuilder(),glass=new MeshBuilder(),lamp=new MeshBuilder(),trim=new MeshBuilder();
  const y=-2.637;
  for(const side of [-1,1]){
    const z=.794*side;
    shell.beam([0,0,z],[0,-.41,z],.092,metal);
    for(const s of [-1,1]){
      shell.beam([0,-.106,z],[s*.566,-.423,z],.047,ivory);
      shell.beam([s*.837,y+.646,z],[s*.854,-.487,z],.037,ivory,true);
      shell.beam([s*.322,y+.631,z],[s*.322,-.494,z],.023,metal,true);
      shell.beam([s*.965,y+.67,side*.612],[s*.965,-.507,side*.612],.032,ivory,true);
      const x=.965*s;
      const corner:XYZ=[.837*s,0,z],edge:XYZ=[x,0,side*.612];
      const point=(p:XYZ,h:number):XYZ=>[p[0],h,p[2]];
      glass.quad(point(corner,-.47),point(edge,-.47),point(edge,y+.64),point(corner,y+.64),"#84afbf");
    }
    glass.box([0,-1.236,z],[1.67,1.482,.009],"#92bbca");
    glass.box([.965*side,-1.236,0],[.012,1.482,1.216],"#85a8be");
    // Door seals, waist strip and grab rails.
    shell.box([0,y+.72,z],[1.719,.068,.057],brass);
    shell.box([side*.962,y+.72,0],[.052,.063,1.264],brass);
    shell.box([0,y+.711,z+side*.032],[.647,.056,.053],metal);
    shell.box([side*.681,y+.334,0],[.432,.394,1.388],"#485666");
    lamp.box([0,-.511,side*.73],[1.646,.057,.075],pearl);
  }
  shell.cushion([0,y+.092,0],[1.811,.184,1.533],.076,metal,undefined,2);
  trim.cushion([0,y+.406,0],[1.976,.593,1.631],.159,"#ffffff",undefined,3);
  trim.cushion([0,-.443,0],[2.022,.195,1.683],.092,"#f4f2e5",undefined,2);
  shell.cushion([0,-.364,0],[1.904,.129,1.647],.059,ivory,undefined,2);
  lamp.cushion([0,y+.177,0],[1.899,.064,1.563],.024,filament,undefined,2);
  return {shell:shell.build(),trim:trim.build(),lamp:lamp.build(),glass:glass.build()};
}
