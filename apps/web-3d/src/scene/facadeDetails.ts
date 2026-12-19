import {terrace} from "./terraceRoute";
import {MeshBuilder,randomStream,type XYZ} from "./geometry";
import type {BuildingSpec} from "./worldPhysics";

interface Batches {
  steel:MeshBuilder;
  roofs:MeshBuilder;
  strips:MeshBuilder;
  glass:MeshBuilder;
}

type Edge=(x:number,z:number)=>[number,number][];

// Trace an offset slab around the chamfered glass core. Keep the radius
// in metres so the profile of a recessed penthouse matches lower floors.
function rounded(w:number,d:number,r:number):Edge{
  return (a,b)=>{
    const points:[number,number][]=[];
    for(let corner=0;corner<4;corner++){
      const side=(corner===0||corner===3)?1:-1;
      const face=corner<2?1:-1;
      for(let i=0;i<=4;i++){
        const theta=(corner+i/4)*Math.PI/2;
        points.push([a+side*(w/2-r)+r*Math.cos(theta),b+face*(d/2-r)+r*Math.sin(theta)]);
      }
    }
    return points;
  };
}

function rim(builder:MeshBuilder,x:number,y:number,z:number,edge:Edge,h:number,tint:string,cap=false,thickness=0){
  const points=edge(x,z);
  for(let i=0;i<points.length;i++){
    const [a,b]=points[i],[c,d]=points[(i+1)%points.length];
    // Outward-facing quads, a shaded soffit and a separate top surface.
    builder.quad([a,y,b],[a,y+h,b],[c,y+h,d],[c,y,d],tint);
    if(!cap&&thickness){
      // A rolled return hides the back of the rail when looking out
      // from a balcony. Close the top and the reveal below the rail.
      const r=thickness/Math.hypot(a-x,b-z),s=thickness/Math.hypot(c-x,d-z);
      const u=a+(x-a)*r,v=b+(z-b)*r,w=c+(x-c)*s,q=d+(z-d)*s;
      builder.quad([w,y,q],[w,y+h,q],[u,y+h,v],[u,y,v],tint);
      builder.quad([a,y+h,b],[u,y+h,v],[w,y+h,q],[c,y+h,d],tint);
      builder.quad([a,y,b],[c,y,d],[w,y,q],[u,y,v],tint);
    }
    if(cap){
      builder.triangle([x,y+h,z],[c,y+h,d],[a,y+h,b],tint);
      builder.triangle([x,y,z],[a,y,b],[c,y,d],"#938579");
    }
  }
}

function foliage(target:MeshBuilder,x:number,y:number,z:number,seed:number){
  const random=randomStream(seed);
  for(let i=0;i<14;i++){
    const a=random()*Math.PI*2;
    const cx=x+(random()-.5)*.61,cz=z+(random()-.5)*.19;
    const s=Math.sin(a),c=Math.cos(a),r=.14+random()*.16;
    const dy=random()*.374-.108;
    const tip:XYZ=[cx+r*s,y+dy,cz+r*c];
    const side:XYZ=[cx+c*.081,y+.05,cz-s*.081];
    const top:XYZ=[cx+s*.14,y+.209+dy*.39,cz+c*.14];
    const root:XYZ=[cx,y-.063,cz];
    const shade=["#487341","#80934c","#426137","#305432"][i%4];
    target.quad(root,side,top,tip,shade);
    target.quad(tip,top,side,root,shade);
  }
}

export function loggias(parts:Batches,b:BuildingSpec,w:number,d:number,start:number,end:number,floors:number,seed:number){
  const {x,z}=b,{roofs,steel,strips}=parts;
  const bay=x>0;
  const wall=bay?"#eee7ce":"#dfbaa0";
  const trim=bay?"#619795":"#b56b51";
  const metal=bay?"#485959":"#735244";
  const pitch=(end-start)/floors;
  const depth=d+1.39;
  const deck=rounded(w+1.1,depth,.74);
  const returnEdge=rounded(w+.914,depth-.18,.648);
  for(let i=0;i<floors;i++){
    const y=start+i*pitch;
    rim(roofs,x,y,z,deck,.152,wall,true);
    rim(steel,x,y+.152,z,deck,.041,trim,false,.032);
    rim(parts.glass,x,y+.22,z,returnEdge,.729,"#91b7be");
    rim(steel,x,y+.151,z,returnEdge,.068,metal,false,.033);
    rim(steel,x,y+.984,z,returnEdge,.047,metal,false,.033);
    rim(steel,x,y+.928,z,returnEdge,.034,metal,false,.028);
    for(const f of [-1,1]){
      const front=z+f*(depth/2-.094);
      for(let j=-3;j<=3;j++){
        const u=x+j*(w-.39)/6;
        steel.box([u,y+.556,front],[.036,.858,.036],metal);
      }
      for(const side of [-1,1]){
        const u=x+side*(w/2+.435);
        steel.box([u,y+.56,z+f*(d/2-.064)],[.042,.86,.042],metal);
        steel.box([u,y+.56,z+f*d*.173],[.041,.858,.041],metal);
      }
      // Stagger the louvres for privacy without sealing the loggia.
      const side=((i+seed)%3?f:-f);
      const cx=x+side*(w*.5-.522);
      for(let n=0;n<5;n++)steel.box([cx+side*(.178*n-.274),y+pitch*.5,front-f*.093],
        [.063,pitch,.169],n%3===0?trim:metal,[0,.412*side,0]);
      if((i+f+seed)%3!==0){
        const pot=x-side*w*.259;
        roofs.box([pot,y+.329,front-f*.195],[.893,.332,.337],wall);
        foliage(roofs,pot,y+.496,front-f*.195,seed*451+i*31+f*97);
      }
      strips.box([x,y+pitch-.041,front-f*.26],[w*.631,.034,.067],"#fec78f");
    }
  }
  if(end===b.h)rim(roofs,x,end,z,deck,terrace.slab,wall,true);
}

function drink({steel,glass,roofs}:Batches,x:number,y:number,z:number,sign:number){
  const sectors=16;
  function at(i:number,r:number,h:number):XYZ{
    const a=i*Math.PI*2/sectors;
    return [x+Math.cos(a)*r,y+h,z+Math.sin(a)*r];
  }
  const nectar=sign<0?"#c6855c":"#edb250";
  for(let i=0;i<sectors;i++){
    const j=i+1;
    const tint="#c6e1dd";
    glass.quad(at(i,.033,0),at(i,.041,.169),at(j,.041,.169),at(j,.033,0),tint);
    glass.quad(at(i,.044,.167),at(i,.044,.174),at(j,.044,.174),at(j,.044,.167),"#eafaf4");
    steel.quad(at(i,.033,.006),at(i,.033,.017),at(j,.033,.017),at(j,.033,.006),"#d8dfd8");
    roofs.quad(at(i,.031,.017),at(i,.036,.104),at(j,.036,.104),at(j,.031,.017),nectar);
    roofs.triangle([x,y+.104,z],at(j,.036,.104),at(i,.036,.104),nectar);
  }
  for(const side of [-1,1])glass.box([x+side*.014,y+.108,z+side*.009],
    [.028,.023,.023],"#f4f3e7",[.031,.461*side,.21]);
  steel.beam([x,y+.019,z],[x+sign*.052,y+.235,z-.014],.00268,"#ebdfca");
  roofs.ellipsoid([x-sign*.038,y+.143,z+.016],[.006,.028,.029],sign<0?"#b9c86c":"#fdc354",[.14,.19,-.16*sign]);
}

export function roofGarden(parts:Batches,b:BuildingSpec,w:number,d:number){
  const {roofs,steel,strips,glass}=parts;
  const {x,z,h}=b;
  const batten=x<0?"#785247":"#487673";
  const level=h+terrace.slab;
  const plaster=x<0?"#d4b7a1":"#e1d8c6";
  const ledge=rounded(w+.914,d+1.21,.65);
  const edge=w/2+.457,front=d/2+.604;
  rim(glass,x,level+.098,z,ledge,.927,"#9ab6be");
  rim(steel,x,level+.012,z,ledge,.081,batten,false,.039);
  rim(steel,x,level+1.021,z,ledge,.062,batten,false,.05);
  for(const side of [-1,1])for(let j=-3;j<=3;j++){
    const a=x+(edge-.65)*j/3,c=z+(front-.65)*j/3;
    steel.box([a,level+.541,z+side*front],[.034,1.082,.034],batten);
    steel.box([x+side*edge,level+.541,c],[.034,1.082,.034],batten);
  }
  // A shaded elevator landing and a small planted deck facing the water.
  if(x===terrace.x){
    const mid=x+terrace.doorX;
    for(const f of [-1,1]){
      roofs.box([mid+f*1.232,level+1.151,z-1.639],[.11,2.302,1.644],plaster);
      roofs.box([mid+f*.94,level+1.151,z-.713],[.672,2.302,.097],plaster);
      steel.box([mid+f*.615,level+1.021,z-.641],[.042,2.042,.037],batten);
    }
    roofs.box([mid,level+2.182,z-.713],[1.24,.24,.093],plaster);
    steel.box([mid,level+1.163,z-2.463],[2.468,2.326,.121],"#484444");
    steel.box([mid,level+.014,z-1.542],[2.356,.026,1.766],"#76736b");
    strips.box([mid,level+2.238,z-1.443],[.628,.027,.263],"#ffdfb9");
  }else{
    roofs.box([x-.703,level+1.151,z-1.639],[2.271,2.302,1.644],plaster);
    steel.box([x-.68,level+1.01,z-.801],[1.21,2.02,.064],"#26353d");
    for(const f of [-1,1])
      steel.box([x-.68+f*.28,level+.974,z-.767],[.543,1.948,.027],"#899493");
  }
  strips.box([x-.68,level+2.123,z-(x===terrace.x?.652:.774)],[.486,.07,.039],"#ffe2bd");
  roofs.box([x-.703,level+2.326,z-1.639],[2.675,.072,1.931],plaster);
  for(const side of [-1,1]){
    const a=x+side*2.241;
    for(const end of [-1,1]){
      steel.box([a,level+1.181,z+end*1.74],[.097,2.362,.098],batten);
      const q=x+side*2.497;
      const c=z+end*1.079;
      roofs.box([q,level+.237,c],[.586,.474,.823],plaster);
      steel.box([q,level+.481,c],[.56,.023,.77],"#594334");
      for(let i=0;i<5;i++)
        foliage(roofs,q,level+.51+(i%2)*.093,c+i*.14-.28,Math.round(642*x)+side+end*43+i*191);
    }
    steel.box([a,level+2.313,z],[.104,.132,3.939],batten);
    strips.box([a-side*.051,level+2.248,z],[.052,.04,3.17],"#ffca86");
  }
  for(let j=-6;j<=6;j++)steel.box([x,level+2.427,z+j*.306],[4.934,.09,.19],batten);
  // Two upholstered chairs share a low table under the pendants.
  const linen=x<0?"#cf8169":"#84b3a9";
  const cushion="#e6d6b8";
  const seat=level+terrace.seat;
  const hardware="#634539";
  const at=z+terrace.tableZ;
  for(const sign of [-1,1]){
    const a=x+sign*terrace.chair;
    for(const sx of [-1,1])for(const dz of [-1,1])
      steel.box([a+sx*.294,level+.184,at+dz*.317],[.045,.368,.045],hardware);
    roofs.cushion([a,seat-.069,at],[.718,.138,.75],.057,cushion);
    roofs.cushion([a+sign*.337,seat+.195,at],[.116,.555,.761],.053,linen,[0,0,-sign*.143]);
    for(const dz of [-1,1]){
      steel.box([a,seat+.127,at+dz*.351],[.649,.041,.048],hardware);
      steel.box([a-sign*.297,seat+.055,at+dz*.351],[.041,.131,.042],hardware);
    }
  }
  steel.box([x,level+.289,at],[.108,.578,.108],hardware);
  steel.cushion([x,level+.051,at],[.521,.057,.497],.024,hardware);
  roofs.cushion([x,level+.578,at],[1.042,.069,.729],.027,plaster);
  for(const f of [-1,1]){
    const u=x+f*.325;
    steel.box([u,level+.618,at],[.183,.012,.151],batten,[0,.24*f,0]);
    drink(parts,u,level+.624,at,f);
  }
  steel.box([x,level+.65,at+.221],[.163,.069,.163],batten);
  for(const a of [-1,1])for(const f of [-1,1])
    steel.box([x+a*.054,level+.787,at+.221+f*.054],[.011,.232,.011],batten);
  strips.box([x,level+.786,at+.221],[.103,.21,.103],"#ffbb7f");
  steel.box([x,level+.912,at+.221],[.145,.035,.145],batten);
  for(let i=0;i<7;i++){
    const u=x-1.65+i*.55;
    const k=level+2.135-.183*Math.sin(Math.PI*i/6);
    steel.box([u,(level+2.384+k)/2,z+1.523],[.016,level+2.384-k,.016],hardware);
    steel.box([u,k,z+1.523],[.068,.07,.068],hardware);
    strips.ellipsoid([u,k-.071,z+1.523],[.058,.071,.058],"#ffd09d");
  }
}

// The west side of the old financial district has stepped stone piers.
// To the east, smaller fins follow the outer mullions and taper at the roof.
export function officeFront(parts:Batches,b:BuildingSpec,w:number,d:number,start:number,end:number,k:number,level:number){
  const {x,z,theme}=b;
  const {roofs,steel,strips}=parts;
  const amber=theme==="amber";
  const pearl=amber?(k%2?"#cfac84":"#c09473"):theme==="pink"?"#d7d4cb":"#b6cbc9";
  const trim=amber?"#604237":theme==="pink"?"#655450":"#3c5259";
  const height=end-start;
  const centre=(end+start)/2;
  if(amber){
    for(const side of [-1,1]){
      const lip=z+side*(d/2+.084);
      // Alternating bays of pale terra cotta. Keep the corners behind the
      // existing diagonal mullions on the chamfered buildings.
      const count=k%2===0?5:6;
      for(let i=0;i<count;i++){
        const t=i/(count-1);
        const u=x+(t-.5)*w*.681;
        const outer=i===0||i===count-1;
        const size=outer?.395:.186;
        roofs.box([u,centre,lip],[size,height,.312],pearl);
        steel.box([u,centre,lip+side*.16],[size*.343,height,.036],trim);
        if(outer){
          roofs.box([u,end-.432,lip],[size+.181,.815,.428],pearl);
          strips.box([u,end-.432,lip+side*.216],[.051,.657,.012],"#ffbe72");
        }
      }
      const edge=x+side*(w/2+.052);
      roofs.box([edge,centre,z],[.301,height,d*.287],pearl);
      for(const f of [-1,1]){
        steel.box([edge+side*.152,centre,z+f*d*.076],[.051,height,.184],trim);
      }
    }
    for(let y=start+2.45;y<end-.26;y+=2.45)
      roofs.box([x,y,z],[w+.17,.286,d+.17],pearl);
    roofs.box([x,end-.188,z],[w+.52,.42,d+.52],pearl);
    steel.box([x,end-.427,z],[w+.41,.13,d+.41],trim);
  }else if(k%3===1){
    for(const side of [-1,1]){
      const u=x+side*(w*.5+.096);
      roofs.box([u,centre,z-d*.16],[.381,height,d*.311],pearl);
      for(let i=0;i<7;i++){
        const dz=z+(i/6-.5)*d*.716;
        steel.box([u+side*.151,centre,dz],[.724,height,.062],i%2?trim:pearl,[0,.334*side,0]);
      }
    }
  }else if(k%3===2){
    for(const side of [-1,1]){
      const line=z+side*(d/2+.091);
      for(let j=0;j<5;j++){
        const u=x+(j-2)*w*.155;
        const lift=(j===2?.575:Math.abs(j-2)===2?.139:.358);
        const extension=b.hasHelipad||level===0?.09:lift*2;
        roofs.box([u,centre+extension/2,line],[.116,height+extension,.208+lift],pearl);
      }
    }
  }
}

// A folded sail over each side of the central tower. The tips meet in
// pairs below the antenna, leaving an open slit for the beacon.
export function lantern(parts:Batches,b:BuildingSpec,w:number,d:number){
  const {x,z,h}=b,{roofs,steel,strips}=parts;
  for(let j=0;j<4;j++){
    const angle=j*Math.PI/2,c=Math.cos(angle),s=Math.sin(angle);
    const point=(u:number,y:number,v:number):XYZ=>[x+c*u+s*v,h+y,z+c*v-s*u];
    const a=(j%2?d:w)*.339,breadth=(j%2?w:d)*.46;
    const left=point(-a,-.018,breadth),right=point(a,-.018,breadth);
    const summit=point(.056,7.781,.671);
    const tip=point(a*.67,4.397,breadth*.819);
    steel.triangle(left,right,tip,"#929aa2");
    steel.triangle(left,tip,summit,"#739198");
    steel.triangle(left,summit,tip,"#60707b");
    roofs.beam(right,tip,.092,"#c8d2d3",true);
    steel.beam(tip,summit,.087,"#b6cec9",true);
    strips.beam(left,summit,.051,"#ffde9f",true);
    for(let idx=1;idx<=4;idx++){
      const mix=idx*.175;
      const u=-a+(a+.056)*mix;
      const near=point(u,mix*7.78,breadth*(1-mix)+.671*mix+.039);
      const far=point(a*(1-mix*.33),4.397*mix,breadth*(1-.181*mix)+.039);
      steel.beam(near,far,.046,"#d4cebf",true);
    }
  }
}

export function crown(parts:Batches,b:BuildingSpec,w:number,d:number,cap:number){
  if(b.hasHelipad)return;
  const {roofs,steel,strips}=parts,{x,z,h}=b;
  const stone=b.theme==="amber";
  const top=h+cap;
  const color=stone?"#d8ba99":"#9cabaf";
  if(stone){
    for(let i=0;i<3;i++){
      const f=.749-.158*i;
      roofs.box([x,top+cap*(.44*i-.37),z],[w*f,cap*.549,d*f],color);
      steel.box([x,top+cap*(.44*i-.091),z],[w*(f+.017),cap*.12,d*(f+.017)],"#5e5350");
    }
    for(const side of [-1,1])
      strips.box([x,top+.36*cap,z+side*d*.304],[w*.536,.079,.042],"#ffbd7e");
  }else{
    for(let j=0;j<5;j++){
      const ridge=(3-j)*.31;
      const u=x+(j-2)*w*.123;
      steel.box([u,top+(ridge-cap)*.5,z],[.108,cap+ridge,d*.647],"#637680");
      steel.box([u,top+ridge,z],[.158,.197,d*.685],color);
    }
  }
}
