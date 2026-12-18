import {wheelFit} from "./steering";
import {MeshBuilder,TAU,type XYZ} from "./geometry";

export const launchDimensions={length:7.28,width:2.224,deck:.148,pilotZ:.619,seat:.402,footwell:{height:.128,ankleZ:.551}};
export const launchSeats=[[-.411,launchDimensions.pilotZ],[.411,launchDimensions.pilotZ],[-.594,-1.214],[.594,-1.214]] as const;
const {deck}=launchDimensions;
export const launchWheel:XYZ=[launchSeats[0][0],deck+wheelFit.height,launchDimensions.pilotZ+wheelFit.depth];

const chrome="#c4c8c5",cream="#f2e6d4",teak="#9b562f",tan="#b66d48",dark="#382a25";
const stops:[number,number][]=[[-3.598,.768],[-3.26,.875],[-2.56,.971],[-1.72,1.043],[-.46,1.082],
  [.35,1.112],[1.43,1.08],[1.993,.974],[2.45,.843],[3.011,.584],[3.36,.352],[3.682,.016]];
const height=(z:number)=>.689+.152*Math.max(0,z/3.682)**2+.055*Math.max(0,-z/3.598)**2;

export function waterTaxi(){
  const paint=new MeshBuilder(),wood=new MeshBuilder(),hardware=new MeshBuilder(),light=new MeshBuilder();
  const seat=new MeshBuilder(),glass=new MeshBuilder(),nav=new MeshBuilder(),rim=new MeshBuilder();
  const pt=(i:number,s:number,y:number,e=0):XYZ=>{
    const [z,w]=stops[i];
    return [s*(w-e),height(z)+y,z];
  };
  paint.hull(stops,-.663,-.041,[.647,.86,-.253],[.957,.989,-.038],"#eeeeee");
  paint.hull(stops,-.071,.098,[.957,.989,-.038],[.977,.998,-.003],"#ffffff");
  // Run the stringers and the mahogany inlay along the sheer line.
  for(let i=0;i<stops.length-1;i++){
    const a=i,b=i+1;
    for(const s of [-1,1]){
      const wall=(kit:MeshBuilder,low:number,high:number,w:number,v:number,colour:string)=>{
        const l=s===1?a:b,u=s===1?b:a;
        kit.quad(pt(l,s,low,w),pt(l,s,high,v),pt(u,s,high,v),pt(u,s,low,w),colour);
      };
      wall(paint,-.787,-.31,.061,.01,"#ffffff");
      wall(wood,-.31,-.103,.01,-.007,teak);
      wall(wood,-.103,-.034,-.007,0,"#74402a");
      wall(hardware,-.034,-.01,0,-.005,chrome);
      wall(wood,-.01,0,-.005,0,"#7b3c25");
      wall(wood,0,0,0,.143,"#af6840");
      if(i>=3&&i<6)wall(wood,0,-.553,.143,.157,"#794527");
      hardware.beam(pt(a,s,-.296,-.012),pt(b,s,-.296,-.012),.017,chrome);
      hardware.beam(pt(a,s,-.077,-.016),pt(b,s,-.077,-.016),.014,chrome);
      light.beam(pt(a,s,-.136,-.009),pt(b,s,-.136,-.009),.008,"#ffcf86");
    }
    if(i<3||i>=6){
      for(let j=0;j<15;j++){
        const u=j/7.5-1,v=(j+1)/7.5-1;
        wood.quad(pt(a,u,.001),pt(b,u,.001),pt(b,v,.001),pt(a,v,.001),j%3?"#b16c43":"#bb784b");
        if(j>0)wood.beam(pt(a,u,.004),pt(b,u,.004),.004,"#efd4ac",true);
      }
    }
  }
  wood.box([0,.325,-3.594],[1.531,.81,.022],teak);
  wood.box([0,.411,-1.721],[1.847,.581,.064],teak);
  wood.box([0,.418,1.433],[1.866,.578,.068],teak);
  for(let i=-9;i<=9;i++){
    wood.box([i*.101,deck-.041,-.11],[.101,.082,3.264],i%3?"#b78252":"#bd8b55");
    wood.box([i*.101+.05,deck,-.11],[.006,.003,3.261],"#e8d1b5");
  }
  for(const s of [-1,1]){
    for(const i of [1,5,8]){
      const a=pt(i,s,.059,.083);
      hardware.box(a,[.067,.042,.182],chrome);
      hardware.box([a[0],a[1]-.031,a[2]],[.042,.083,.074],chrome);
    }
    hardware.box([s*.778,.561,.56],[.094,.071,.321],chrome);
    for(let j=0;j<4;j++)hardware.box([s*(.147+j*.071),.467,-3.614],[.042,.152,.011],chrome);
    nav.ellipsoid([s*1.036,.712,1.402],[.057,.056,.114],s===1?"#f14d40":"#23d796");
    // Sidelights and a low wraparound windscreen in a split aluminium frame.
    const a:XYZ=[s*1.016,.718,1.402],b:XYZ=[s*.878,1.172,1.108];
    const c:XYZ=[s*1.018,.704,.538],d:XYZ=[s*1.031,.759,.548];
    glass.quad(a,b,d,c,"#adc9ce");
    hardware.beam(a,b,.027,chrome);
    hardware.beam(b,d,.022,chrome);
    hardware.beam(a,c,.018,chrome);
    const h:XYZ=[0,.717,1.554],k:XYZ=[0,1.25,1.228];
    hardware.beam(h,a,.033,chrome);
    hardware.beam(k,b,.026,chrome);
    glass.quad(h,k,b,a,"#a1bdc6");
  }
  hardware.beam([0,.714,1.556],[0,1.25,1.228],.023,chrome);
  wood.cushion([0,.808,1.324],[1.875,.255,.278],.068,"#8b482d",undefined,2);
  seat.cushion([0,.934,1.314],[1.862,.074,.271],.034,tan,undefined,2);
  for(let i=-2;i<3;i++){
    const at=(z:number):XYZ=>[-.442+.152*i,.826,z];
    const r=i===0?.073:.048;
    hardware.beam(at(1.191),at(1.161),r,chrome);
    seat.beam(at(1.166),at(1.149),r*.85,dark);
    light.beam(at(1.148),[-.445+.152*i+r*.34,.826+r*.52,1.148],.004,"#ffc17a");
  }
  const tread=deck+launchDimensions.footwell.height;
  const heel=launchDimensions.pilotZ+launchDimensions.footwell.ankleZ;
  wood.box([launchWheel[0],tread-.078,heel+.062],[.564,.133,.409],teak);
  hardware.box([launchWheel[0],tread-.012,heel+.062],[.574,.019,.413],chrome);
  for(let i=-5;i<=5;i++){
    seat.box([launchWheel[0],tread-.003,heel+.062+i*.036],[.557,.006,.031],dark);
  }
  for(const [x,z] of launchSeats){
    const w=z>0?.574:.614;
    const h=deck+launchDimensions.seat;
    seat.cushion([x,.336,z+.047],[w-.054,.342,.426],.051,tan,undefined,2);
    seat.cushion([x,h-.06,z+.07],[w,.121,.483],.051,cream,undefined,2);
    seat.cushion([x,h+.245,z-.251],[w,.55,.117],.057,"#ce895c",[-.123,0,0],2);
    for(let i=-3;i<=3;i++){
      seat.cushion([x+i*.071,h+.264,z-.186],[.071,.401,.041],.019,cream,[-.123,0,0],2);
    }
  }
  seat.cushion([0,.443,-1.263],[.631,.189,.461],.047,cream,undefined,2);
  seat.cushion([0,.751,-1.46],[.634,.541,.119],.047,tan,[-.123,0,0],2);
  hardware.beam(launchWheel,[-.411,.897,1.241],.056,chrome);
  for(let i=0;i<42;i++){
    const p=(j:number):XYZ=>[wheelFit.radius*Math.cos(j*TAU/42),wheelFit.radius*Math.sin(j*TAU/42),0];
    rim.beam(p(i),p(i+1),wheelFit.tube,teak);
    if(i%14===0)rim.beam([0,0,0],p(i),.014,chrome,true);
  }
  rim.beam([0,0,.031],[0,0,-.024],.048,chrome);
  hardware.beam([0,.74,-3.481],[0,.855,-3.481],.021,chrome);
  nav.ellipsoid([0,.842,-3.481],[.052,.054,.062],"#fff4d9");
  return {paint:paint.build(),wood:wood.build(),hardware:hardware.build(),seat:seat.build(),
    rim:rim.build(),light:light.build(),nav:nav.build(),glass:glass.build()};
}
