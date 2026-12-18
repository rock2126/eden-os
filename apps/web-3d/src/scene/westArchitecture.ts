import * as THREE from "three";
import {MeshBuilder,TAU,type XYZ} from "./geometry";
import {lots,walkTop,type Lot} from "./westBay";

const glazing=["#517581","#747e90","#997468","#7096a5","#586574","#737b79","#467179","#718b9d"];
const metals=["#a69984","#d8d4c9","#45565b","#827974","#925947","#88a49e"];
const signs=[
  ["潮生","TIDE & TABLE"],["音屿","SOUND ISLAND"],["西湾书房","WEST BAY BOOKS"],["微光","GLOW COFFEE"],
  ["季岛花铺","KITO FLORIST"],["澜亭","LAN HOUSE"],["风帆中心","SAIL TOWER"],["渔火市集","FISH MARKET"],
  ["海上邮局","OCEAN POST"],["星湾酒店","BAY HOTEL"],["旅人","THE TRAVELLER"],["白砂","BAY BAKERY"],
  ["蓝鲸影社","CINEMATHEQUE"],["雾岛茶室","MIST LOVES TEA"],["航海家","MARINERS"],["望潮","SALT & SPICE"],
];
const backgrounds=["#934e33","#203d48","#584133","#f4ebd2","#283f35","#432f33","#234f53","#91392b"];
export function nameplates(){
  const c=document.createElement("canvas");
  c.width=2048;c.height=512;
  const g=c.getContext("2d")!;
  for(let i=0;i<signs.length;i++){
    const x=(i%4)*512,y=Math.floor(i/4)*128;
    g.fillStyle=backgrounds[i%8];g.fillRect(x,y,512,128);
    g.fillStyle=i%8===3?"#402c1b":"#fff2cc";
    g.textAlign="center";
    g.font="650 64px system-ui";
    g.fillText(signs[i][0].split("").join(" "),x+256,y+71,440);
    g.font="500 21px system-ui";
    g.fillText(signs[i][1].split("").join(" "),x+256,y+108,450);
    g.lineWidth=2;g.strokeStyle=g.fillStyle;
    for(const u of [x+22,x+490]){
      g.beginPath();g.moveTo(u,y+41);g.lineTo(u,y+86);g.stroke();
    }
  }
  const tex=new THREE.CanvasTexture(c);
  tex.anisotropy=8;tex.colorSpace=THREE.SRGBColorSpace;
  return tex;
}

function ring(site:Lot,t:number,y:number,n:number){
  const {x,z,w,d,style,height}=site;
  const sail=height>116;
  const swell=Math.sin(Math.PI*t);
  const angle=sail?t*.689:style===11&&site.kind==="financial"?.414*t:0;
  const taper=sail?1-.49*t*t+.039*swell:1-.082*t;
  const cut=style%3===1?.921:sail?.764:.567;
  const p=(u:number)=>Math.sign(u)*Math.pow(Math.abs(u),cut);
  const a=taper*w*.493,b=taper*d*.494;
  const dx=sail?3.21*Math.sin(t*2.976):0;
  const dz=sail?-5.617*t*t:0;
  const shape:XYZ[]=[];
  for(let j=0;j<n;j++){
    const phi=TAU*j/n;
    const ox=a*p(Math.sin(phi)),oz=b*p(Math.cos(phi));
    shape.push([x+dx+ox*Math.cos(angle)-oz*Math.sin(angle),y,z+dz+ox*Math.sin(angle)+oz*Math.cos(angle)]);
  }
  return shape;
}

function rect(site:Lot,y:number,w:number,d:number,x=site.x,z=site.z){
  const cut=Math.min(1.217,w*.112,d*.112);
  const a=w*.5,b=d*.5;
  return [[-a+cut,b],[a-cut,b],[a,b-cut],[a,-b+cut],[a-cut,-b],[-a+cut,-b],[-a,-b+cut],[-a,b-cut]]
    .map(([u,v]):XYZ=>[x+u,y,z+v]);
}

export function buildingsWest(){
  const glazingGrid=new MeshBuilder(),cladding=new MeshBuilder(),metal=new MeshBuilder(),
    warm=new MeshBuilder(),cold=new MeshBuilder(),air=new MeshBuilder(),boards=new MeshBuilder(),
    trim=new MeshBuilder(),plants=new MeshBuilder(),shade=new MeshBuilder();
  const faces:number[]=[];
  let face=3007;
  function windows(lower:XYZ[],upper:XYZ[],floors:number,tint:string,span=1.469){
    for(let i=0;i<lower.length;i++){
      const k=(i+1)%lower.length;
      const a=lower[i],b=lower[k];
      const columns=Math.max(1,Math.round(Math.hypot(a[0]-b[0],a[2]-b[2])/span));
      glazingGrid.quad(a,b,upper[k],upper[i],tint,columns,floors);
      faces.push(face,face,face,face);
      face++;
    }
  }
  function edge(from:XYZ[],to:XYZ[],m:MeshBuilder,col:string){
    for(let i=0;i<from.length;i++){
      const j=(i+1)%from.length;
      m.quad(from[i],from[j],to[j],to[i],col);
    }
  }
  function lid(r:XYZ[],m:MeshBuilder,col:string){
    const centre:XYZ=[(r[0][0]+r[r.length/2][0])*.5,r[0][1],(r[0][2]+r[r.length/2][2])*.5];
    for(let i=0;i<r.length;i++)m.quad(r[i],r[(i+1)%r.length],centre,centre,col);
  }
  function board(x:number,y:number,z:number,w:number,h:number,sign:number,id:number){
    const a:XYZ=[x-w*sign/2,y-h/2,z],b:XYZ=[x+w*sign/2,y-h/2,z];
    const i=id%signs.length;
    const cellX=(i%4)/4,cellY=1-Math.floor(i/4)/4;
    boards.quad(a,b,[b[0],y+h/2,z],[a[0],y+h/2,z],"#fff",cellX+.247,cellY-.006,cellX+.003,cellY-.244);
  }
  for(const site of lots){
    const {x,z,w,d,height,style,id,kind,entrance}=site;
    const top=walkTop+height;
    const office=kind==="financial",market=kind==="market";
    const sail=height>116;
    const tint=glazing[(id*3+style)%glazing.length],alloy=metals[style%metals.length];
    const podium=walkTop+(office?4.593:market?4.173:3.587);
    const dark="#2b3740";
    const crown=style%3===0?cold:warm;
    const glow=style%3===0?"#a2e6ff":"#ffd397";
    const brick=style%2?"#c2b19d":"#984e39";

    // Solid street-level podium, recessed window bays and two glazed doors.
    cladding.box([x,walkTop+.145,z],[w+.154,.29,d+.154],"#797774");
    windows(rect(site,walkTop+.221,w-.07,d-.07),rect(site,podium,w-.07,d-.07),1,"#546b70",1.278);
    const h=podium-walkTop;
    for(const side of [-1,1]){
      const front=z+side*d*.5;
      const shop=market||!office||side===entrance;
      const columns=Math.max(3,Math.round(w/3.67));
      for(let j=0;j<=columns;j++){
        const sx=x-w/2+j*w/columns;
        if(Math.abs(sx-x)<.92)continue;
        trim.box([sx,walkTop+h*.5,front],[.271,h,.316],office?alloy:brick);
      }
      for(const dx of [-.821,0,.821]){
        trim.box([x+dx,walkTop+1.349,front+side*.054],[.057,2.701,.092],dark);
        if(dx===0)for(const u of [-.146,.146])trim.box([x+u,walkTop+1.323,front+side*.166],[.046,.604,.054],"#ddc491");
      }
      trim.box([x,walkTop+2.67,front+side*.054],[1.78,.083,.083],dark);
      metal.box([x,podium-.176,front+side*.386],[w+.21,.176,1.063],dark);
      warm.box([x,podium-.283,front+side*.677],[w-.279,.041,.061],"#ffbf70");
      if(shop){
        const plate=market?7:sail?6:office?9:(id*5+(side+1)*3)%16;
        const length=Math.min(.82*w,office?5.3:3.21);
        board(x,podium-.53,front+side*.246,length,office?1.146:.672,side,plate);
        if(!office){
          for(const q of [-1,1]) {
            const sx=x+q*(w/4+.51),awningW=w*.5-1.433;
            const color=backgrounds[(id+2)%8];
            if(awningW>1.2){
              trim.box([sx,walkTop+2.656,front+side*.484],[awningW,.1,1.162],color,[side*.213,0,0]);
              trim.box([sx,walkTop+2.445,front+side*1.039],[awningW,.259,.066],color);
              if(id%3===0)for(let k=1;k<awningW/.492;k++){
                trim.box([sx-awningW/2+k*.492,walkTop+2.716,front+side*.484],[.142,.024,1.16],"#e3dbbd",[side*.213,0,0]);
              }
            }
          }
        }
      }
      for(let i=0;i<2;i++){
        trim.box([x+side*w*.499,walkTop+h/2,z+(i-.5)*d*.67],[.123,h,.267],alloy);
      }
    }

    if(market){
      const gableTop=top-1.713;
      cladding.box([x,(gableTop+podium)*.5,z],[w,gableTop-podium,d],"#bca487");
      for(const side of [-1,1]){
        const angle=Math.atan2(1.713,w*.5);
        metal.box([x+side*w*.252,top-.87,z],[Math.hypot(w*.507,1.713)+.396,.228,d+.4],
          style%2?"#985540":"#556771",[0,0,-side*angle]);
        for(let i=0;i<=6;i++){
          const k=i/6;
          metal.box([x+side*w*.502*k,top-k*1.716+.117,z],[.093,.092,d+.401],"#75625a");
        }
        const front=z+side*(d*.5+.039);
        const centre:XYZ=[x,top,front];
        cladding.quad([x-w*.5*side,gableTop-.016,front],[x+w*.5*side,gableTop-.016,front],centre,centre,"#ceb399");
        warm.box([x,top-1.18,front+side*.019],[w*.482,.244,.031],"#ffdf9b");
      }
      continue;
    }
    if(office&&(style%3===2||style%3===0||sail)){
      const levels=Math.round((top-podium)/3.266);
      const n=sail?32:20;
      const step=sail?2:3;
      let lower=ring(site,0,podium,n);
      for(let j=0;j<levels;j+=step){
        const next=Math.min(j+step,levels);
        const t=next/levels,h=podium+t*(top-podium);
        const upper=ring(site,t,h,n);
        windows(lower,upper,next-j,tint);
        for(let i=0;i<n;i++){
          if(sail&&(i===2||i===14||i===18||i===30)){
            metal.beam(lower[i],upper[i],.249,"#cbced0",true);
            cold.beam(lower[(i+1)%n],upper[(i+1)%n],.086,"#94f5fa",true);
          }else if(i%2===0)metal.beam(lower[i],upper[i],.083,alloy,true);
        }
        const rail=ring(site,t,h+.158,n);
        edge(upper,rail,next===levels||next%9===0?crown:metal,next===levels||next%9===0?glow:alloy);
        lower=upper;
      }
      const cap=ring(site,1,top+1.316,n);
      edge(lower,cap,metal,dark);lid(cap,metal,"#8c9494");
      if(sail){
        const tip:XYZ=[x-4.109,top+18.56,z-3.775];
        for(let i=0;i<n;i+=2){
          const p=cap[i];
          metal.beam(p,tip,.14,alloy,true);
          if(i%8===0)cold.beam(cap[(i+1)%n],tip,.105,"#baf8ff",true);
        }
        warm.ellipsoid(tip,[.267,.266,.267],"#f64424");
        board(x+.57,podium+5,z+d*.56,7.276,1.772,1,6);
      }
    }else{
      const stepped=office||kind==="terrace";
      const floors=Math.max(2,Math.round((top-podium)/3.141));
      const cuts=stepped&&floors>6?[Math.floor(floors*.67),floors-1,floors]:[floors];
      let start=podium,completed=0;
      for(let tier=0;tier<cuts.length;tier++){
        const end=podium+(top-podium)*cuts[tier]/floors;
        const width=w*(1-tier*.149),depth=d*(1-tier*.132);
        const bottom=rect(site,start,width,depth),upper=rect(site,end,width,depth);
        windows(bottom,upper,cuts[tier]-completed,tint,office?1.42:1.716);
        for(let k=0;k<8;k++)metal.beam(bottom[k],upper[k],.11,alloy,true);
        for(let j=1;j<=cuts[tier]-completed;j++){
          const y=podium+(completed+j)*(top-podium)/floors;
          if(!office||j%3===0)cladding.box([x,y,z],[width+.089,.233,depth+.18],style%2?"#beafa0":"#84949b");
          if(office)continue;
          const s=entrance;
          const front=z+s*(depth*.5+.424);
          const len=width-1.516;
          if(j+completed!==floors){
            cladding.box([x,y,front],[len,.178,1.19],"#dcc6ad");
            metal.box([x,y+.772,front+s*.489],[len,.053,.047],dark);
            if((j+id)%3===1)plants.box([x+.114*len,y+.36,front+s*.289],[len*.31,.46,.24],"#4e683d");
            for(let k=0;k<=4;k++)trim.box([x+len*(k/4-.5),y+.376,front+s*.494],[.053,.759,.06],dark);
          }
        }
        cladding.box([x,end,z],[width+.277,.264,depth+.284],"#aca9a1");
        crown.box([x,end-.157,z],[width+.261,.047,depth+.31],glow);
        completed=cuts[tier];start=end;
      }
      metal.box([x,top+.683,z],[w*.346,1.472,d*.367],"#687078");
      if(office)metal.beam([x-.778,top,z],[x-.778,top+7.7,z],.081,"#a6adab");
      for(const q of [-1,1]){
        air.box([x+q*w*.264,top+.57,z+d*.213],[1.348,1.051,1.461],"#b4babb");
        air.ellipsoid([x+q*w*.264,top+1.088,z+d*.213],[.47,.052,.51],"#363844");
      }
    }
    for(const q of [-1,1]){
      shade.box([x,podium+.068,z+q*.494*d],[w+.176,.26,.477],"#393e44");
    }
  }
  const walls=glazingGrid.build();
  walls.setAttribute("facade",new THREE.Float32BufferAttribute(faces,1));
  return {walls,shell:metal.build(),masonry:cladding.build(),trim:trim.build(),
    warm:warm.build(),cold:cold.build(),green:plants.build(),plates:boards.build(),roof:air.build(),shade:shade.build()};
}
