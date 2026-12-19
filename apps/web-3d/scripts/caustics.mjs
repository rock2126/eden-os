// Offline tileable water-light atlas. Rebuild with node scripts/caustics.mjs.
// Project equal-energy rays through a periodic wave field onto a flat bottom.
// Green and blue contain independent noise at two scales for the marine shaders.
import {fileURLToPath} from "node:url";
import sharp from "sharp";

const dim=768, tau=Math.PI*2;
let state=67433;
const rng=()=>((state=Math.imul(1664525,state)+1013904223)>>>0)/4294967296;
const pattern=new Float32Array(dim*dim);
const samples=dim*4;
const wave=[];
for (let i=0;i<42;i++){
  const x=Math.round((rng()-.5)*23),y=Math.round((rng()-.5)*23);
  if(x===0&&y===0)continue;
  const w=Math.hypot(x,y);
  const phase=rng()*tau;
  const scale=dim*(.0093+.013*rng())/w**1.67;
  wave.push({x,y,slopes:Float32Array.from({length:samples},(_,j)=>Math.sin(tau*j/samples+phase)*scale)});
}
function slot(ix,iy){
  return ((iy+dim)%dim)*dim+(ix+dim)%dim;
}
for(let i=0;i<samples;i++){
  for(let j=0;j<samples;j++){
    let u=i/4, v=j/4;
    for(const {x,y,slopes} of wave){
      const k=slopes[(x*i+y*j+24*samples)%samples];
      u+=x*k; v+=y*k;
    }
    const x=Math.floor(u), y=Math.floor(v), a=u-x, b=v-y;
    pattern[slot(x,y)]+=(1-a)*(1-b);
    pattern[slot(x+1,y)]+=a*(1-b);
    pattern[slot(x,y+1)]+=(1-a)*b;
    pattern[slot(x+1,y+1)]+=a*b;
  }
}
const fields=Array.from({length:8},(_,i)=>{
  const size=3<<i;
  const values=Float32Array.from({length:size*size},()=>rng()-.5);
  const smooth=t=>t*t*(3-2*t);
  const at=(x,y)=>values[(y%size)*size+(x%size)];
  return (s,t)=>{
    const u=s*size,v=t*size,x=Math.floor(u),y=Math.floor(v),a=smooth(u-x),b=smooth(v-y);
    return (at(x,y)*(1-a)+at(x+1,y)*a)*(1-b)+(at(x,y+1)*(1-a)+at(x+1,y+1)*a)*b;
  };
});
const pixels=new Uint8ClampedArray(dim*dim*3);
for(let y=0;y<dim;y++){
  for(let x=0;x<dim;x++){
    const f=fields.map(fn=>fn(x/dim,y/dim));
    const k=slot(x,y);
    pixels[k*3]=255*Math.tanh(.0147*pattern[k]);
    pixels[k*3+1]=128+121*f.reduce((v,n,i)=>v+n*.693**i,0);
    pixels[k*3+2]=128+162*(.7*f[5]+f[6]*.52+f[7]*.53+.38*(rng()-.5));
  }
}
await sharp(Buffer.from(pixels),{raw:{width:dim,height:dim,channels:3}})
  .webp({lossless:true}).toFile(fileURLToPath(new URL("../public/materials/lagoon.webp",import.meta.url)));
