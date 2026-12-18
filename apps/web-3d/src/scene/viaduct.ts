import {CanvasTexture,SRGBColorSpace} from "three";
import {MeshBuilder,type XYZ} from "./geometry";
import {liftZ,metroPiers,metroZ,railStations,walkTop} from "./westBay";
import {stops,english,trackSpacing,railTop,edge,platform,carriage} from "./metro";

const iron="#485357",cement="#d0c7b9",stone="#8e8c85",ink="#273640",copper="#b97444";
const white="#f2f3df",mint="#7cd8c9",glass="#447282",blue="#095661";
const orange="#ffb13d",stripe="#efaf42",gold="#ffce76";

export function viaduct(){
  const deck=new MeshBuilder(),rail=new MeshBuilder(),glow=new MeshBuilder();
  const a=-538,b=-245,w=b-a,c=(a+b)/2,z=metroZ;
  const y=railTop;
  // Continuous prestressed box girders. The two independent running
  // lines terminate at buffer stops beyond the last car of each train.
  deck.box([c,y-1.05,z],[w,.69,3.71],stone);
  deck.box([c,y-.527,z],[w,.39,6.28],cement);
  for(const s of [-1,1]){
    deck.box([c,y-.893,z+2.206*s],[w,.463,1.04],cement,[.56*s,0,0]);
    deck.box([c,y-.42,z+3.142*s],[w,.727,.165],stone);
    rail.box([c,y-.651,z+3.229*s],[w,.138,.029],ink);
    glow.box([c,y-.654,z+3.245*s],[w,.027,.009],gold);
    const line=z+s*trackSpacing;
    for(const k of [-1,1]){
      const track=line+k*.7175;
      rail.box([c,y-.108,track],[w,.182,.078],iron);
      rail.box([c,y-.021,track],[w,.042,.097],"#b8b9b5");
      rail.box([c,y-.194,track],[w,.025,.146],ink);
    }
    for(const x of [a+1.37,b-1.37]){
      rail.box([x,y+.449,line],[.31,.884,1.536],iron);
      rail.box([x,y+.859,line],[.44,.276,1.83],orange);
      rail.box([x,y+.86,line],[.464,.085,1.873],ink);
      glow.box([x,y+1.095,line],[.13,.19,.33],"#fc3924");
    }
  }
  for(let x=a+.28;x<b;x+=.74)
    rail.box([x,y-.276,z],[.155,.145,5.68],"#817b77");
  for(const x of metroPiers){
    deck.cushion([x,walkTop+.256,z],[2.1,.512,1.09],.156,stone,undefined,2);
    deck.cushion([x,walkTop+2.619,z],[1.52,5.23,.819],.171,cement,undefined,2);
    for(const s of [-1,1]){
      deck.box([x,y-1.872,z+s*.669],[1.52,1.651,.546],s>0?cement:"#bbb6ab",[s*.743,0,0]);
      rail.box([x,walkTop+.314,z+s*.547],[1.728,.146,.012],stripe);
      for(let i=-3;i<=3;i+=2)rail.box([x+i*.196,walkTop+.314,z+s*.556],[.156,.153,.011],ink,[0,0,-.444]);
      rail.box([x,y-1.452,z+s*1.279],[1.751,.127,.784],iron);
    }
    deck.box([x,y-1.682,z],[1.874,.369,3.576],stone);
    for(const side of [-1,1])glow.box([x+side*.941,y-1.637,z],[.024,.037,3.118],white);
  }
  return {deck:deck.build(),rail:rail.build(),glow:glow.build()};
}

// Coordinates relative to the platform floor at the track centre plane.
// Rotate the entire assembly 180° for the opposite direction.
export function stationKit(){
  const floor=new MeshBuilder(),shell=new MeshBuilder(),lights=new MeshBuilder(),panes=new MeshBuilder();
  const outer=5.69,span=3*carriage+.5;
  const drop=platform-walkTop;
  floor.box([0,-.203,(edge+outer)/2],[span,.406,outer-edge],"#afa9a1");
  shell.box([0,-.196,outer],[span,.479,.098],blue);
  shell.box([0,-.368,outer+.061],[span,.072,.034],copper);
  lights.box([0,-.074,outer+.061],[span,.029,.028],mint);
  shell.box([0,.006,edge+.246],[span,.012,.29],stripe);
  shell.box([0,.009,edge+.053],[span,.018,.083],white);
  for(let k=-22;k<=22;k++)shell.box([k*.65,.004,edge+.25],[.024,.014,.297],"#93652e");
  for(const s of [-1,1]){
    const x=s*span*.5;
    for(const y of [.12,.57,1.084])shell.box([x,y,4.37],[.064,.048,2.631],iron);
    for(const z of [3.126,4.411,5.63])shell.box([x,.544,z],[.047,1.09,.047],iron);
    for(let i=0;i<5;i++){
      const u=s*(1.303+i*2.886);
      shell.box([u,1.472,outer-.034],[.092,2.944,.121],iron);
      shell.beam([u,2.076,outer-.034],[u,2.961,3.67],.042,iron,true);
    }
    const mid=span*.25+.63,length=span*.5-1.26;
    panes.box([s*mid,.643,outer-.031],[length,1.217,.03],glass);
    shell.box([s*mid,1.271,outer],[length,.072,.066],iron);
    for(const k of [-1,1])shell.box([s*mid,.286+k*.046,outer],[length,.03,.066],white);
    // Split canopy, gutters and light tubes under the rafters.
    shell.box([s*mid,3.041,4.382],[length+.132,.146,2.934],"#365961",[.052,0,0]);
    shell.box([s*mid,3.149,5.78],[length+.158,.182,.066],copper);
    lights.box([s*mid,2.894,3.221],[length,.04,.086],white);
    lights.box([s*mid,2.932,5.442],[length,.036,.078],gold);
    shell.box([s*mid,2.941,3.02],[length,.258,.113],blue);
    shell.box([s*mid,2.884,2.958],[length,.053,.017],stripe);
    for(let i=0;i<12;i++)shell.box([s*(1.534+i*1.162),3.14,4.39],[.033,.089,2.858],iron,[.052,0,0]);
    const u=s*8.005;
    for(const x1 of [-1.11,1.11])shell.box([u+x1,.246,5.075],[.103,.492,.367],iron);
    for(let i=0;i<5;i++)shell.box([u,.481,4.877+i*.102],[2.867,.041,.088],"#ac6741");
    for(let i=0;i<4;i++)shell.box([u,.642+i*.108,5.327],[2.867,.094,.045],"#925738",[-.103,0,0]);
    for(const offset of [-1.19,1.19])shell.box([u+offset,.67,5.348],[.049,.721,.044],iron,[-.091,0,0]);
    shell.box([u,1.985,5.393],[4.238,.662,.139],ink);
    for(const offset of [-1.805,1.805])shell.box([u+offset,2.494,5.39],[.048,1.067,.055],iron);
  }
  // Service cores end at the actual sidewalk. The opaque tower hides the
  // shaft only. A passenger can walk into either recessed top landing.
  const z=liftZ;
  const front=z-1.006;
  floor.box([0,-.189,z+.371],[2.44,.378,1.315],stone);
  floor.box([0,-drop*.5-.165,z],[2.44,drop-.33,2.012],"#aaa69e");
  shell.box([0,1.556,z+.95],[2.433,3.11,.133],ink);
  shell.box([0,3.166,z],[2.524,.208,2.183],blue);
  shell.box([0,1.547,front+1.795],[2.37,3.079,.091],"#465862");
  for(const s of [-1,1]){
    shell.box([s*1.145,1.552,z],[.148,3.11,1.927],ink);
    shell.box([s*.999,1.549,front],[.414,3.09,.127],blue);
    shell.box([s*.796,1.241,front-.073],[.055,2.44,.053],"#a9b7b7");
    shell.box([s*1.108,-drop*.5,z+.984],[.132,drop,.088],ink);
    shell.box([s*.432,1.223-drop,z+1.009],[.849,2.447,.06],"#54636a");
    shell.box([s*.452,1.621-drop,z+1.043],[.502,.66,.008],glass);
    shell.box([s*1.231,-drop*.5,z],[.042,drop,1.938],blue);
    for(let i=0;i<12;i++)shell.box([s*1.274,-i*.304-.417,z],[.083,.059,1.945],iron);
    lights.box([s*1.076,1.156,front-.081],[.05,1.37,.022],mint);
    lights.box([s*1.108,1.604-drop,z+1.076],[.061,2.146,.015],gold);
  }
  shell.box([0,2.785,front],[2.336,.713,.148],blue);
  lights.box([0,2.716,front-.078],[1.636,.064,.022],white);
  shell.box([0,2.986-drop,z+1.056],[2.525,.781,.123],ink);
  lights.box([0,2.966-drop,z+1.122],[2.397,.663,.015],mint);
  return {floor:floor.build(),shell:shell.build(),panes:panes.build(),lights:lights.build()};
}

export function stationSigns(){
  const labels=document.createElement("canvas");
  labels.width=1024;labels.height=640;
  const c=labels.getContext("2d")!;
  stops.forEach((title,i)=>{
    const y=160*i;
    c.fillStyle=blue;c.fillRect(0,y,1024,160);
    c.fillStyle=white;c.fillRect(26,y+18,114,114);
    c.fillStyle=blue;c.textAlign="center";c.font="bold 65px system-ui";
    c.fillText("0"+(i+1),83,y+98);
    c.fillStyle=white;c.font="bold 73px system-ui";
    c.fillText(title,500,y+86);
    c.font="600 36px system-ui";c.fillText(english[i],500,y+131);
    c.textAlign="right";c.font="800 39px system-ui";c.fillStyle=mint;
    c.fillText("W   西湾线",986,y+88);
    c.fillStyle=stripe;c.fillRect(0,y+149,1024,11);
  });
  const tex=new CanvasTexture(labels);
  tex.colorSpace=SRGBColorSpace;
  tex.anisotropy=4;
  const signs=new MeshBuilder();
  for(const [i,x] of railStations.entries())for(const lane of [-1,1]){
    const put=(u:number,z:number,y:number,w:number,h:number,side:number)=>{
      const p=(s:number,t:number):XYZ=>[u+s*side*w*.5,y+t*h*.5,metroZ+lane*z];
      signs.quad(p(-1,-1),p(1,-1),p(1,1),p(-1,1),white,1,1-.25*i-.002,0,.75-.25*i+.002);
    };
    for(const s of [-1,1]){
      put(x+s*8.005,5.321,platform+1.985,4.2,.636,-lane);
      put(x+s*8.005,5.465,platform+1.985,4.2,.636,lane);
    }
    put(x,liftZ+1.131,walkTop+2.966,2.39,.441,lane);
  }
  return {tex,geo:signs.build()};
}

export function landingDoors(){
  const door=new MeshBuilder();
  door.box([0,1.205,0],[.799,2.41,.041],"#687883");
  door.box([0,1.523,0],[.533,.687,.044],"#1e383f");
  for(const y of [.372,1.129])door.box([0,y,0],[.794,.019,.046],"#afbec1");
  return door.build();
}
