import {terrace,terraceY} from "../terraceRoute";
import {Forms,Swatch as S,TAU,type Point} from "./forms";
import {APARTMENTS,benches,publicSeatHeight} from "@eden/shared";
import {SKYLINE_BUILDINGS,ENTERABLE_INTERIORS} from "../worldPhysics";
import {randomStream} from "../geometry";
import {lamps,marketStalls,cityStands,streets} from "../streetLayout";

const {sin,cos,PI}=Math;
export const cream=0xfff3cf,rail=0x395671,roof=0xff8871;
const officeTints=[0xe1fbff,0xffe5cc,0xdde7ff,0xe3fffc,0xfff2db,0xcde0ff];

export function tree(g:Forms,s:S,x:number,y:number,z:number,h:number,tint=0xffffff){
  const width=h*(s>=S.Citrus?1:s===S.Pine?.548:s===S.Palm?.737:s===S.Cherry?.966:.932);
  // Vary the silhouette without moving the trunk away from its footprint.
  const seed=sin(x*12.9898+z*78.233);
  const flip=seed<0?-1:1;
  // Trunk centres in the four irregular crops of groves.webp.
  const root=s===S.Palm?.30:s===S.Shade?.45:s===S.Pine?.51:s===S.Cherry?.49:.5;
  const dx=(.5-root)*width;
  const a=g.count;
  // Only trees need depth across the crown. Keep flowers and ground
  // cover on a single quad. The normal attribute packs offset, depth, height.
  const canopy=s>=S.Palm&&s<=S.Cherry;
  if(canopy||s===S.Citrus)g.trunks.push({x,y,z,height:h,species:s,
    radius:canopy?Math.min(.42,h*(s===S.Palm?.026:.037)):0});
  const cols=canopy?3:1,rows=canopy?3:1;
  for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){
    const u=i/cols,v=j/rows;
    const side=((u-.5)*width+flip*dx)*(1+.074*seed);
    const crown=canopy?sin(PI*u)*sin(PI*v)*v:0;
    const depth=width*crown*(s===S.Palm?.104:.18);
    g.vertex([x+side,y+h*v-.018*h,z],[side,depth,h],s,tint,flip<0?1-u:u,v,.88+.12*v+.07*crown);
    if(i&&j){
      const k=a+j*(cols+1)+i;
      g.tri(k-cols-2,k-cols-1,k);
      g.tri(k-cols-2,k,k-1);
    }
  }
}

export function street(g:Forms,x:number,y:number,z:number,length:number,width:number,east=true){
  const dir=east?0:PI*.5;
  g.plane(x,y,z,length,width,S.Asphalt,0xcdcbd6,5,dir);
  for(const p of [-1,1]){
    const side=(width*.5-.178)*p;
    g.plane(x+(east?0:side),y+.008,z+(east?side:0),length,.074,S.Paint,0xfff0ba,0,dir);
  }
  for(let i=1.9;i<length-1;i+=5.35){
    const a=i-length*.5;
    g.plane(x+(east?a:0),y+.012,z+(east?0:a),2.52,.083,S.Paint,0xfffbec,0,dir);
  }
}

export function facade(g:Forms,x:number,y:number,z:number,w:number,h:number,d:number,style:number,k:number,rich=true,plants?:Forms){
  const tint=officeTints[k%officeTints.length];
  const floors=Math.max(1,Math.round(h/2.97));
  // Three-storey district paintings alternate with the taller six-storey
  // facades. Keep window rows aligned with the physical floor ledges.
  const district=style===1?[S.Azure,S.Workshop]:style===2?[S.Hotel,S.Resort]:
    style===3?[S.Loft,S.Lilac]:[S.GardenFlat,S.Inn];
  const alternate=district[(Math.abs(k)>>>1)&1];
  const tiers=h>29?(k%4===0?[.62,1]:[.61+.042*(k%3),.86,1]):h>15?[.71+.044*(k%4),1]:[1];
  const levels=tiers.map(t=>Math.round(t*floors)/floors);
  let foot=y;
  for(let i=0;i<levels.length;i++){
    const f=y+h*levels[i],count=Math.max(1,Math.round(floors*(f-foot)/h));
    const local=count<=3||((k+i)%3!==0&&style!==1)||(style===1&&k%4===1);
    const type=local?alternate:S.Veranda+style;
    const span=local?5.32:style===1?3.26:4.5;
    g.block(x,foot,z,w,f-foot,d,tint,type,span,count/(local?3:6),S.Tile);
    g.block(x,f-.17,z,w+.19,.224,d+.19,cream,S.Paint,0,1,S.Paint,true);
    g.block(x,f-.254,z,w+.1,.086,d+.1,rail);
    if(rich&&style===1){
      for(const sign of [-1,1])for(const front of [-1,1])
        g.block(x+sign*w*.495,foot,z+front*d*.495,.229,f-foot,.229,k%2?rail:cream);
    }
    if(rich&&style!==1&&count>2)for(let j=1;j<count;j+=2){
      const line=foot+(f-foot)*j/count;
      g.block(x,line-.072,z,w+.22,.107,d+.22,k%2===0?0xd9cabb:0xfff8ea);
    }
    // Planted setbacks on apartments, deeper stepped cornices on offices.
    const setback=style===1?.86:style===0?.74:.81;
    if(plants&&i<levels.length-1&&style!==1){
      const edge=z+d*(1+setback)*.25;
      const boxWidth=w*.34;
      for(const sign of [-1,1]){
        const cx=x+sign*w*.245;
        g.block(cx,f+.054,edge,boxWidth,.28,d*(1-setback)*.39,0xc38c68);
        for(let j=-1;j<=1;j++){
          const flower=(k+j+i)%2===0?S.Hydrangea:S.Bougainvillea;
          tree(plants,flower,cx+j*boxWidth*.307,f+.311,edge,.68+.135*(1+j));
        }
      }
    }
    foot=f;w*=setback;d*=setback;
  }
  if(!rich)return;
  g.block(x,foot,z,w*.601,.75,d*.642,0xacc9cc,S.Tile,4);
  if(k%3===0||h>45){
    g.post(x,foot+.72,z,.099,h*.129,rail,.053);
    g.post(x,foot+.721+h*.129,z,.128,.226,roof,.065,6,S.Lamp);
  }else{
    g.block(x+.11,foot+.74,z,w*.27,.64,d*.32,0x7c9dba);
    for(const sign of [-1,1])g.post(x+sign*w*.36,foot+.02,z,.398,.648,0xe3eeeb);
  }
}

export function shop(g:Forms,x:number,y:number,z:number,w:number,h:number,d:number,k:number){
  g.block(x,y,z,w,h,d,0xfffbf6,S.Cafe+(k%4),4.9,1,S.Roof);
  const awning=[0xfa7465,0x368ebd,0xffd787,0x589481][k%4];
  const m=y+h*.741;
  g.block(x,m,z+d*.5+.145,w,.08,.48,awning,S.Paint,0,1,S.Paint,true);
  g.block(x,m-.156,z+d*.5+.36,w,.166,.08,awning);
  for(let i=0;i<w-.29;i+=.52)
    g.block(x-w*.5+.17+i,m-.157,z+d*.5+.401,.226,.159,.02,k%2?0xb3f2dc:0xfff9df);
  g.block(x,y+h,z,w+.29,.193,d+.34,cream);
}
export function roofTop(g:Forms,x:number,y:number,z:number,w:number,d:number,h:number){
  for(const sign of [-1,1]){
    const a=x+w*.5+.28,b=x-w*.5-.28,c=z+sign*(d*.5+.3);
    g.quad([b,y,c],[a,y,c],[a,y+h,z],[b,y+h,z],S.Roof,0xfff2e5,w/3.7,1);
    const x1=x+.5*w*sign;
    g.quad([x1,y,z-d*.5],[x1,y,z+d*.5],[x1,y+h,z],[x1,y+h,z],S.Paint,cream);
  }
  g.block(x,y+h-.042,z,w+.7,.18,.18,0xc85d49);
}

export function bench(g:Forms,x:number,y:number,z:number,angle:number,h=publicSeatHeight,w=1.9){
  const at=(a:number,b:number,q:number):Point=>[x+a*cos(angle)+q*sin(angle),y+b,z-a*sin(angle)+q*cos(angle)];
  for(const side of [-1,1]){
    g.tube(at(side*w*.393,0,-.12),at(side*w*.393,h+.442,-.245),.044,rail,.044,4);
    g.tube(at(side*w*.393,0,.159),at(side*w*.393,h,.159),.044,rail,.044,4);
  }
  g.plane(x,y+h,z,w,.49,S.Deck,0xffdfbb,1.5,angle);
  g.wall(x-.256*sin(angle),y+h+.159,z-.256*cos(angle),w,.307,S.Deck,0xffdfbb,angle);
}

export function downtown(g:Forms,plants:Forms,shadow:Forms,highest:number){
  g.block(-6,-1.94,-7.55,111.99,1.9,81.1,0xb2d1ce,S.Stone,4,1,S.Tile);
  g.plane(-6,-.031,-7.55,111.99,81.1,S.Tile,0xe8edff,4.17);
  for(const [axis,a,w,l,r] of streets){
    if(axis==="x")street(g,(l+r)*.5,.04,a,r-l,w);
    else street(g,a,.022,(l+r)*.5,r-l,w,false);
  }
  const rand=randomStream(9186);
  for(const [k,building] of SKYLINE_BUILDINGS.entries()){
    const {x,z,w,d,h}=building;
    const style=building.openLobby?0:[1,3,1,1,2,3,2,0,3,0][k]??k%2*2+1;
    const y=building.openLobby?3.7:3.329;
    if(!building.openLobby)shop(g,x,-.029,z,w,y,d,k);
    if(x===terrace.x&&z===terrace.z){
      g.block(x,y,z,w,h-y,d,0xfff1df,S.Veranda,4.27,1,S.Tile);
      sunRoom(g,plants,shadow,w,d);
    }else facade(g,x,y,z,w,h-y,d,style,k,true,plants);
    if(x===0){
      g.post(x,h+.15,z,2.41,5.093,0x67b5d4,.22,8);
      g.post(x,h+5.2,z,.102,3.17,cream,.018);
    }
    shadow.blob(x-w*.16,.087,z-d*.119,w*2.2,d*2.2,.43);
    const a=x-w*.49,b=x+w*.49,c=z-d*.5,e=z+d*.5;
    const dx=h*.42,dz=h*.12;
    const projected=(x:number,z:number):Point=>[x,.083,z];
    shadow.quad(projected(a,c),projected(a,e),projected(a-dx,e+dz),projected(a-dx,c+dz),S.Ink,0x454545);
    shadow.quad(projected(b,e),projected(a,e),projected(a-dx,e+dz),projected(b-dx,e+dz),S.Ink,0x454545);
  }
  // The home block keeps its full width even on the highest residential
  // floor. Furniture, lift, collision and balconies share one datum.
  const a=APARTMENTS;
  const top=a.lobbyHeight+a.floor*highest+.14,depth=a.depth+.62;
  g.wall(a.x,a.lobbyHeight+.126,a.z+depth*.5,a.width,highest*a.floor,S.Veranda,0xffffff,0,2,highest/6);
  g.wall(a.x,.093,a.z-depth*.5,a.width,top,S.Deco,0xbddcec,Math.PI,2,(highest+1)/6);
  for(const side of [-1,1])g.wall(a.x+side*(a.width*.5+.251),.094,a.z,depth,top,S.Veranda,0xffefe7,side*PI*.5,2,(highest+1)/6);
  g.block(a.x,top,a.z,a.width+.7,.173,depth+.43,cream,S.Tile,3,1,S.Tile,true);
  for(let floor=0;floor<highest;floor++){
    const y=a.lobbyHeight+floor*a.floor;
    g.block(a.x,y,a.z+depth*.5,a.width+.26,.137,.89,cream);
    for(const k of [-1,1])g.block(a.x+k*(a.width*.5-.053),y,a.z+depth*.5,.16,a.floor,.961,rail);
  }
  for(const r of ENTERABLE_INTERIORS){
    if(r.id==="interior-lobby"||r.id.startsWith("hotel"))continue;
    roofTop(g,r.cx,r.h+.418,r.cz,r.w+.6,r.d+.57,1.287);
  }
  for(let j=0;j<7;j++)for(let i=0;i<25;i++){
    if(i<=12||rand()<.2||i>16||j>0)continue;
    const x=(i-12)*13.5,z=-56.7-j*12.99;
    const w=6.1+rand()*5.76,d=5.4+rand()*5.88;
    const h=4+Math.pow(rand(),2.2)*(j>1?43:18);
    facade(g,x,.092,z,w,h,d,i%4,Math.floor(rand()*22),false);
    if(i%2===0)tree(plants,S.Shade,x+6,.1,z+4,6+rand()*4);
  }
  // An open stall has a low sales counter. Keep it inside the reserved
  // footprint, so a shopper facing the produce is visible from the aisle.
  for(const [x,z] of [...marketStalls,...cityStands]){
    const market=x<0,w=market?2.79:2.63,d=market?1.79:1.48;
    const tint=market?0xf4775b:0x318686;
    const rear=z-d*.5+.044;
    g.block(x,-.032,z,w,.771,d,tint,S.Deck,1.83);
    g.wall(x,.73,rear,w,1.65,market?S.Market:S.Library);
    g.block(x,2.39,z,w+.45,.082,d+.47,cream,S.Fabric);
    for(const sign of [-1,1]){
      g.post(x+sign*(w*.5-.043),.706,rear,.043,1.736,rail,.048,4);
      g.post(x+sign*(w*.5-.043),.706,z+d*.341,.043,1.736,rail,.048,4);
    }
    for(let i=0;i<13;i++){
      const u=x+(i-6)*(w+.457)/13;
      g.block(u,2.124,z+d*.5+.23,(w+.46)/13,.297,.06,i%2?cream:tint);
      if(i%4===0||!market)continue;
      for(let j=0;j<3;j++){
        g.post(u,.746,z+.027+j*.175,.095,.156,[0xe94844,0xffaf32,0x89bf53][j],.072,7);
      }
    }
    shadow.blob(x-.127,-.021,z,w*1.66,d*1.65,.327);
  }
  for(const [x,z] of lamps){
    g.post(x,0,z,.086,3.601,rail,.041,5);
    g.post(x,3.601,z,.2,.497,0xfff3bc,.184,5,S.Lamp);
    g.post(x,4.094,z,.288,.213,rail,.023,6);
  }
  for(let i=0;i<10;i++){
    const z=-12+i*3.9;
    if(Math.abs(z-4)>4.36)for(const a of [-1,1])
      if(Math.hypot(4.61,z)>7.18)tree(plants,i%3===0?S.Cherry:S.Shade,a*4.8,.02,z,3.81+.89*rand());
  }
  for(let i=0;i<16;i++){
    const x=-33.5+5.31*i;
    if(Math.abs(x-6)>2.2){
      tree(plants,S.Palm,x,-.03,32.561,5.3+rand()*2.914);
      shadow.blob(x-.66,-.008,32.61,5.8,3.3,.25);
      shadow.blob(x,-.012,32.561,1.38,.84,.57);
    }
    if(Math.abs(x)>5&&Math.abs(x-19)>3){
      tree(plants,i%5===2?S.Cherry:S.Shade,x,-.025,24.14,4.62+rand()*2.1);
      shadow.blob(x-.64,-.012,24.22,5.6,3.5,.32);
      shadow.blob(x,-.008,24.14,1.54,1.02,.51);
    }
  }
  for(const b of benches){
    bench(g,b.x,b.ground,b.z,b.yaw);
    shadow.blob(b.x-.11,b.ground+.012,b.z,2.68,1.02,.46,b.yaw);
  }
  g.post(0,.023,0,10.15,.029,0xd5d4e2,10.15,40,S.Asphalt);
  g.post(0,.054,0,6.35,.246,0xffebcd,6.35,40);
  g.plane(0,.302,0,8.8,8.8,S.Tile,0xfff5e3,3.65);
  for(const [r,y,h,c] of [[2.12,.303,.298,cream],[1.192,.586,.176,0x7ae7eb],[.55,.645,.84,cream],[.877,1.48,.19,0x93e4ea]])
    g.post(0,y,0,r,h,c,r,24);
  for(let i=0;i<14;i++){
    const a=TAU*i/14;
    g.tube([0,1.69,0],[sin(a)*.77,2.28,cos(a)*.77],.043,0xaff5ff,.032,4);
  }
}

// Furniture origins and sliding screens use the same transforms as the
// guests' paths. Every sitting pose has a real cushion and backrest.
export function sunRoom(g:Forms,p:Forms,s:Forms,w:number,d:number){
  const {x,z,seat,chair,tableZ,slab,doorX,shutterZ,doorWidth}=terrace;
  const y=terraceY,f=z+tableZ;
  g.block(x,y-slab,z,w+.15,slab,d+.16,0xffe3c1,S.Deck,1.9,1,S.Deck,true);
  const a=x+doorX;
  g.block(a,y,z-1.91,3.26,2.419,1.086,0xfcedde,S.Library,4);
  g.block(a,y+2.186,z-1.39,3.623,.209,1.858,0xd79261);
  g.block(a,y+2.025,z+shutterZ,3.35,.163,.137,rail);
  for(const side of [-1,1]){
    const u=x+side*chair;
    g.block(a+side*(doorWidth*.5+.54),y,z+shutterZ,1.08,2.141,.126,0xfff3e0,S.Deck,2);
    g.block(a+side*(doorWidth*.5+.035),y,z+shutterZ+.066,.07,2.028,.06,rail);
    g.block(u,y+seat-.137,f,.588,.137,.668,0x6daba3,S.Fabric);
    g.block(u+side*.279,y+seat,f,.108,.595,.681,0x8ccdc8,S.Fabric);
    for(const l of [-1,1])for(const k of [-1,1])
      g.post(u+l*.224,y,f+k*.261,.026,seat-.088,rail,.027,6);
    s.blob(u,y+.008,f,1.288,1.031,.428);
    // Cup handles, saucers and contact on the tabletop.
    const cup=x+side*.263;
    g.post(cup,y+.698,f,.121,.008,cream,.126,20);
    s.blob(cup-.015,y+.6978,f,.352,.32,.52);
    for(let i=0;i<8;i++){
      const at=(a:number):Point=>[cup+side*(.078+.057*sin(a)),y+.764+.042*cos(a),f];
      g.tube(at(i*PI/8),at((i+1)*PI/8),.009,cream,.009,6,S.Paint,false);
    }
    g.post(x+side*.263,y+.697,f,.083,.126,cream,.089,12);
    g.post(x+side*.263,y+.823,f,.072,.002,0x683e31,.072,12);
    for(const j of [-1,1]){
      const tx=x+side*(w*.5-.448),tz=z+j*(d*.5-.671);
      g.block(tx,y,tz,.773,.477,.739,0xe6a16f);
      g.block(tx,y+.421,tz,.826,.072,.795,0xffc58f);
      g.plane(tx,y+.494,tz,.726,.689,S.Soil,0x885947);
      s.blob(tx,y+.012,tz,1.37,1.18,.48);
      tree(p,j>0?S.Hydrangea:S.Citrus,tx,y+.494,tz,j>0?.873:1.744);
    }
  }
  g.post(x,y,f,.062,.685,rail);
  g.post(x,y+.655,f,.486,.042,0xfedbb4,.481,24,S.Deck);
  s.blob(x,y+.017,f,1.231,1.023,.435);
  for(const sign of [-1,1]){
    const x1=x+.5*w*sign,z1=z+.5*d*sign;
    g.block(x1,y+1.04,z,.045,.052,d,rail);
    g.block(x,y+1.04,z1,w,.052,.049,rail);
    for(let i=0;i<7;i++){
      g.post(x1,y,z+(i/6-.5)*d,.027,1.042,rail,.027,5);
      g.post(x+(i/6-.5)*w,y,z1,.027,1.042,rail,.027,5);
    }
  }
}
