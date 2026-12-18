import {homeKeys,labKeys} from "./keyboard";
import {MeshBuilder,randomStream,TAU,type XYZ} from "./geometry";

// Positions relative to the chair, with y = 0 at the writing surface.
// A spun profile gives the plate a raised foot, a well and a glazed rim.
export function spun(b:MeshBuilder,x:number,z:number,profile:[number,number,string][],n=40){
  const point=(i:number,r:number,h:number):XYZ=>[x+r*Math.cos(i*TAU/n),h,z+r*Math.sin(i*TAU/n)];
  for(let j=1;j<profile.length;j++){
    const [r,h]=profile[j-1],[s,k,tint]=profile[j];
    for(let i=0;i<n;i++)b.quad(point(i,r,h),point(i,s,k),point(i+1,s,k),point(i+1,r,h),tint);
  }
}

function cutlery(b:MeshBuilder,x:number,z:number){
  const steel="#b9c3cc";
  b.cushion([x,.007,z-.031],[.016,.006,.121],.003,"#524236",[.042,0,0],2);
  b.box([x,.005,z+.019],[.013,.009,.014],"#c19c64");
  b.box([x,.005,z+.042],[.008,.005,.043],steel);
  b.cushion([x,.006,z+.066],[.025,.004,.014],.001,steel,undefined,2);
  for(let i=0;i<4;i++)b.box([x+.007*i-.0105,.009,z+.086],[.003,.003,.031],steel,[-.25,0,0]);
}

export function breakfast(){
  const b=new MeshBuilder(),rand=randomStream(224);
  const z=.604;
  const ivory="#fff8e6",teal="#508580";
  b.cushion([.006,.001,.623],[.484,.002,.353],.001,"#536d67",undefined,2);
  for(const x of [-.224,.236])for(const s of [0,.005])
    b.box([x+s,.0021,.623],[.0015,.0004,.347],"#cbb991");
  spun(b,0,z,[[.06,.002,ivory],[.064,.002,ivory],[.065,.006,"#bcb6a5"],[.097,.007,ivory],
    [.132,.021,ivory],[.131,.025,ivory],[.13,.026,teal],[.128,.026,teal],[.12,.023,ivory],
    [.119,.0226,teal],[.095,.012,ivory],[0,.011,ivory]]);
  cutlery(b,.167,z);
  const angle=.21;
  b.cushion([-.026,.024,z-.008],[.107,.02,.122],.008,"#aa5421",[0,angle,0]);
  b.cushion([-.026,.031,z-.008],[.1,.009,.116],.004,"#eeb362",[0,angle,0]);
  for(let i=0;i<43;i++){
    const x=(rand()-.5)*.089,w=(rand()-.5)*.106;
    b.ellipsoid([-.026+x*Math.cos(angle)+w*Math.sin(angle),.0354,z-.008+w*Math.cos(angle)-x*Math.sin(angle)],
      [.0009+.002*rand(),.0007,.0012+rand()*.003],i%3?"#cd8137":"#f9ca81");
  }
  b.ellipsoid([-.024,.036,z-.005],[.044,.007,.05],"#faf3e1");
  for(let i=0;i<12;i++){
    const a=i*TAU/12;
    b.ellipsoid([-.024+.033*Math.cos(a),.0362,z-.005+.037*Math.sin(a)],
      [.012+rand()*.004,.004,.012+rand()*.004],i%2?"#fff6dc":"#fff8e3");
  }
  b.ellipsoid([-.024,.043,z-.007],[.021,.016,.022],"#ffa116");
  for(let i=0;i<16;i++){
    const a=i*3.64,r=.014+.026*rand();
    b.ellipsoid([-.024+r*Math.cos(a),r<.02?.054:.042,z-.007+r*Math.sin(a)],[.001,.0009,.0011],"#70522d");
  }
  for(let i=0;i<9;i++){
    const a=i*.29-1.1;
    b.ellipsoid([.069*Math.cos(a),.019+rand()*.004,z+.084*Math.sin(a)],
      [.029,.006,.014],i%3?"#81a84c":"#527d40",[.33,a*.53,.22]);
    if(i%2===1)b.ellipsoid([.07*Math.cos(a),.038,z+.079*Math.sin(a)],[.015,.014,.016],i===1?"#fea031":"#e03924");
  }
  // A fluted jar with an amber lid and a folded napkin.
  b.cushion([-.173,.004,z+.031],[.066,.005,.192],.002,"#ded4b6",[0,.048,0],2);
  spun(b,-.174,z+.054,[[0,.007,""],[.026,.007,"#601f17"],[.031,.013,"#712319"],[.031,.028,"#84332b"],
    [.031,.057,"#f3d0a4"],[.031,.064,"#782612"],[.027,.071,"#6f3022"],[.03,.072,"#a15d26"],
    [.03,.084,"#daa459"],[.028,.086,"#ffcf69"],[0,.086,"#d09246"]],24);
  return b.build();
}

export function notebook(mode:"open"|"closed"|"screen"){
  const b=new MeshBuilder(),ink="#222b30";
  const point=(x:number,h:number,offset:number):XYZ=>[x,.017+Math.cos(.257)*h-offset*Math.sin(.257),.712+Math.sin(.257)*h+offset*Math.cos(.257)];
  if(mode==="screen"){
    // Screen faces the sitter. Positive local X points to the left.
    b.quad(point(.169,.022,-.0048),point(-.169,.022,-.0048),point(-.169,.216,-.0048),point(.169,.216,-.0048),"#ffffff");
    return b.build().translate(0,0,-.031);
  }
  b.cushion([0,.008,.578],[.36,.014,.257],.006,ink);
  b.cushion([0,.012,.578],[.359,.007,.256],.003,"#9da3aa");
  if(mode==="closed"){
    b.cushion([0,.021,.578],[.36,.009,.257],.004,"#656f7c");
    b.beam([0,.025,.578],[0,.026,.578],.022,"#a0acb7");
  }else{
    b.cushion(point(0,.116,0),[.36,.232,.008],.004,ink,[.257,0,0]);
    b.cushion(point(0,.116,.004),[.36,.232,.003],.0015,"#7a8791",[.257,0,0]);
    b.beam(point(0,.223,-.004),point(0,.223,-.005),.0026,"#456d78");
    b.box([0,.0156,.484],[.131,.001,.059],"#6a7579");
    b.box([0,.016,.484],[.128,.001,.056],"#929fa8");
    for(let i=0;i<6;i++)for(let j=0;j<15;j++){
      if(!i&&j>=4&&j<=10&&j!==7)continue;
      const x=(j-7)*.0215,z=homeKeys.depth+.031+(i-2.5)*.022;
      b.cushion([x,.017,z],[!i&&j===7?.147:.0198,.005,.019],.002,ink,undefined,1);
      if(i>0)b.box([x,.0196,z],[.003,.0004,.003],"#9ea4ac");
    }
  }
  return b.build().translate(0,0,-.031);
}

export function officeKeyboard(b:MeshBuilder,x:number,seatZ:number){
  const y=labKeys.height+.14,z=seatZ-labKeys.depth;
  b.cushion([x+.039,y-.014,z],[.433,.014,.147],.006,"#353c43");
  for(let i=0;i<6;i++)for(let j=0;j<19;j++){
    if(!i&&j>=4&&j<=10&&j!==7)continue;
    const u=x+(j-7)*.0215+(j>=15?.009:0),v=z-(i-2.5)*.022;
    const special=!i&&j===7;
    b.cushion([u,y-.0035,v],[special?.147:.0195,.007,.0195],.002,
      j===0&&i===5?"#c07858":j>=15||!i||!j||i===5?"#526064":"#b4b7b1",undefined,1);
    if(i>0)b.box([u,y+.0001,v],[.004,.0002,.003],j>=15||!j||i===5?"#cedccf":"#2d404b");
  }
  b.cushion([x+.382,y-.019,z],[.196,.004,.218],.002,"#38494c");
  b.ellipsoid([x+.353,y-.013,z+.003],[.041,.029,.065],"#c8cac5");
  b.ellipsoid([x+.353,y+.012,z-.026],[.005,.005,.012],"#47464e");
}
