// A tileable 82 mm patch of skin. A sparse field of elliptical depressions
// has a shallow rim, with a second field for fine intersecting creases.
// Store derivatives, not colour, so every complexion can share the surface.
import sharp from "sharp";
import {fileURLToPath} from "node:url";

let state=921574;
const random=()=>((state=(Math.imul(1664525,state)+1013904223)>>>0)/4294967296);
const n=512,size=n*n,relief=new Float32Array(size),pigment=new Float32Array(size);
const at=(x,y)=>(y&(n-1))*n+(x&(n-1));
const mix=(a,b,t)=>a+(b-a)*t;
function grain(field,res,strength){
  const map=Float32Array.from({length:res*res},()=>random()*2-1);
  const sample=(x,y)=>map[(y%res)*res+x%res];
  const ease=t=>t*t*(3-2*t);
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const fx=x*res/n,fy=y*res/n,i=fx|0,j=fy|0;
    const a=mix(sample(i,j),sample(i+1,j),ease(fx-i));
    const b=mix(sample(i,j+1),sample(i+1,j+1),ease(fx-i));
    field[at(x,y)]+=mix(a,b,ease(fy-j))*strength;
  }
}
grain(relief,102,.092);
grain(relief,53,.108);
grain(relief,240,.053);
grain(pigment,13,.23);
grain(pigment,28,.19);
grain(pigment,62,.18);
grain(pigment,127,.12);
for(let i=0;i<14900;i++){
  const fx=random()*n,fy=random()*n;
  const stretch=i>14100;
  const sx=stretch?2+random()*6:.52+.62*random();
  const sy=stretch?.48+.42*random():.76+.75*random();
  const a=(random()-.5)*(stretch?3.14:1.12),c=Math.cos(a),s=Math.sin(a);
  const d=(stretch?.31:1)*(.185+random()**2*.346);
  const r=Math.ceil(3*Math.max(sx,sy));
  for(let j=-r;j<=r;j++)for(let k=-r;k<=r;k++){
    const x=(fx|0)+k,y=(fy|0)+j,dx=x-fx,dy=y-fy;
    const q=((dx*c+dy*s)/sx)**2+((dy*c-dx*s)/sy)**2;
    if(q>8)continue;
    relief[at(x,y)]+=d*(.84*q-1)*Math.exp(-q);
    pigment[at(x,y)]-=d*Math.exp(-.78*q)*.74;
  }
}
const rgb=new Uint8ClampedArray(size*3);
for(let y=0;y<n;y++)for(let x=0;x<n;x++){
  const p=at(x,y)*3;
  rgb[p]=128+214*(relief[at(x-1,y)]-relief[at(x+1,y)]);
  rgb[p+1]=128+214*(relief[at(x,y-1)]-relief[at(x,y+1)]);
  rgb[p+2]=132+137*pigment[at(x,y)];
}
// Keep independent channels at full resolution, including the fine pores.
await sharp(Buffer.from(rgb.buffer),{raw:{width:n,height:n,channels:3}})
  .webp({lossless:true,effort:5}).toFile(fileURLToPath(new URL("../public/materials/dermis.webp",import.meta.url)));
