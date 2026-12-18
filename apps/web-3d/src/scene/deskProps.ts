import {CatmullRomCurve3,Vector3} from "three";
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

const brassTone="#b0884f";

// The monitor is carried from its back, clear of the screen plane. Small
// objects share the existing opaque and illuminated furniture batches.
export function officeAccessories(b:MeshBuilder,light:MeshBuilder,x:number,slot:number){
  const y=.9605,rand=randomStream(8523+slot*713);
  const graphite="#2c363d",alloy="#8997a0",rubber="#172027";
  b.cushion([x,y+.009,-.962],[.43,.018,.278],.008,graphite);
  b.cushion([x,y+.019,-.974],[.351,.006,.218],.003,"#3c454c");
  b.cushion([x,1.192,-1.081],[.092,.453,.089],.014,graphite);
  b.box([x,1.36,-1.029],[.098,.132,.079],rubber);
  b.cushion([x,1.45,-.95],[1.128,.687,.092],.022,graphite);
  b.cushion([x,1.45,-.911],[1.102,.669,.02],.008,rubber);
  b.beam([x,1.775,-.904],[x,1.775,-.898],.005,alloy);
  light.ellipsoid([x+.51,1.123,-.902],[.003,.002,.002],"#a4e9d8");
  // Rubber cable jacket, relieved at the connector and routed into a grommet.
  b.beam([x+.25,y,-.96],[x+.25,y+.004,-.96],.035,rubber);
  for(const side of [-1,1]){
    const path=new CatmullRomCurve3([
      new Vector3(x+side*.071,1.235,-1.013),new Vector3(x+.076*side,1.052,-1.119),
      new Vector3(x+.169,.981,-1.171+side*.026),new Vector3(x+.253,.972,-1.055),
      new Vector3(x+.251+side*.011,y+.003,-.963)
    ]);
    const pts=path.getPoints(23);
    for(let i=1;i<pts.length;i++)b.beam(pts[i-1].toArray(),pts[i].toArray(),.004,rubber);
  }
  const x1=x-.471,z=-.35;
  // Elastic-bound notebook, paper layers, page tabs and a knurled pencil.
  const ink=["#366b68","#934d3a","#425564"][slot+1];
  const paper="#e3d7c0";
  b.cushion([x1,y+.015,z],[.211,.029,.277],.004,ink,undefined,2);
  b.cushion([x1+.003,y+.015,z],[.205,.024,.274],.003,paper,undefined,2);
  b.box([x1+.078,y+.023,z],[.008,.018,.281],"#2e3636");
  b.box([x1+.024,y+.01,z+.142],[.006,.002,.035],"#cda44e");
  b.box([x1-.004,y+.031,z-.032],[.103,.002,.038],"#ddc999");
  for(const h of [0,.004,.008])b.box([x1,y+.01+h,z+.137],[.201,.0006,.001],"#bdab92");
  b.beam([x1-.077,y+.035,z+.064],[x1+.056,y+.035,z+.101],.005,brassTone);
  b.beam([x1-.094,y+.035,z+.059],[x1-.077,y+.035,z+.064],.003,alloy);
  if(slot===-1){
    const colors=["#c25647","#e99e48","#dac95b","#80af86","#274a63","#93689b","#d29b9a","#d9c9b5"];
    for(let j=0;j<8;j++){
      const z=-.081;
      b.box([x-.733+j*.056,y+.001,z],[.053,.002,.091],paper);
      b.box([x-.733+j*.056,y+.0024,z-.008],[.05,.0009,.071],colors[j]);
    }
    // A pot of sharpened pencils of varying lengths.
    for(let j=0;j<15;j++){
      const d=j*2.4,r=.018+.049*rand(),a=.13+.097*rand();
      const tip:XYZ=[x-.647+r*Math.cos(d),y+a,-.717+r*Math.sin(d)];
      const p:XYZ=[x-.647,y+.011,-.717];
      b.beam(p,tip,.0047,colors[j%8]);
      b.beam(tip,[tip[0]+.004*Math.cos(d),tip[1]+.009,tip[2]+.004*Math.sin(d)],.0029,paper);
    }
    b.beam([x-.647,y,-.717],[x-.647,y+.108,-.717],.056,ink);
    b.beam([x-.647,y+.104,-.717],[x-.647,y+.109,-.717],.057,brassTone);
    b.beam([x-.647,y+.109,-.717],[x-.647,y+.11,-.717],.051,rubber);
  }else if(slot===1){
    // Financial calculator with a recessed display and alternating banks.
    const u=x+.6,z=-.312;
    b.cushion([u,y+.012,z],[.158,.024,.207],.009,graphite);
    b.box([u,y+.023,z-.068],[.134,.004,.042],"#7b8a7d");
    for(let j=0;j<6;j++)for(let i=0;i<5;i++)b.box([u-.054+.027*i,y+.026,z-.026+.022*j],
      [.022,.01,.018],i===4?j===5?"#bd632f":ink:j%3?alloy:paper);
  }
  if(slot!==1){
    const cx=x+.569,cz=-.494;
    b.beam([cx,y,cz],[cx,y+.007,cz],.076,"#936b46");
    const glaze=slot===0?"#dfd7b8":"#346d6a";
    spun(b,cx,cz,[[.034,y+.007,glaze],[.046,y+.011,glaze],[.047,y+.104,glaze],
      [.044,y+.108,glaze],[.041,y+.106,glaze],[.04,y+.094,glaze],[0,y+.094,"#452516"]],20);
    const tab=(a:number):XYZ=>[cx+.042+.035*Math.sin(a),y+.057+.031*Math.cos(a),cz];
    for(let i=0;i<14;i++)b.beam(tab(i*Math.PI/14),tab((i+1)*Math.PI/14),.006,glaze);
  }
}
