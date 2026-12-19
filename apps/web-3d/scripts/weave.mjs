// Analytic thread crossings in an unlit tile. RG contains the two
// derivatives of the thread height; B contains local dye uptake.
import {printPlates} from "./prints.mjs";
import sharp from "sharp";
import {fileURLToPath} from "node:url";
const n=256,margin=4,tile=n+2*margin,side=2*tile;
const rgb=new Uint8ClampedArray(side*side*3);
const phase=a=>Math.cos(2*Math.PI*a);
let state=20871;
const noise=()=>((state=(Math.imul(1664525,state)+1013904223)>>>0)/2147483648-1);
const mod=(i,m)=>((i%m)+m)%m;
const pix=(x,y)=>mod(y,n)*n+mod(x,n);
for(let kind=0;kind<4;kind++){
  const heights=new Float32Array(n*n),dye=new Float32Array(n*n);
  const warp=Float32Array.from({length:32},noise);
  const weft=Float32Array.from({length:32},noise);
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){
    const x=i/8+.028*phase(j/32)+.018*noise();
    const y=j/8+.023*phase(i/64+.3)+.017*noise();
    const a=Math.round(x),b=Math.round(y);
    const thread=warp[mod(a,32)],cross=weft[mod(b,32)];
    const ax=.5+.5*phase(x),ay=.5+.5*phase(y);
    let h=0,ink=0;
    if(kind===0){
      // Alternating over and under cotton poplin.
      const top=(a+b)%2===0;
      h=top?ax+.31*ay:ay+.31*ax;
      ink=(top?thread:cross)*.19;
    }else if(kind===1){
      // A 3:1 diagonal, with pale weft appearing through indigo.
      const top=mod(a-b,4)!==0;
      h=(top?ax+.3*ay:ay+.2*ax)+.23*phase((x-y)/4);
      ink=top?-.18+.45*thread:.49+.19*cross;
    }else if(kind===2){
      // Two legs of a knit loop.
      const p=x-.5;
      h=.53+.42*phase(2*p+.273*phase(y*.5))+.23*phase(y);
      ink=thread*.26+cross*.08;
    }else{
      // A tightly woven wool twill.
      h=.51+.22*phase(x-y)+.16*phase(.5*x+y)+.22*noise();
      ink=(thread+cross)*.146;
    }
    const k=pix(i,j);
    heights[k]=h+.108*noise();
    dye[k]=.78*(h-.58)+ink+.25*noise();
  }
  for(let y=-margin;y<n+margin;y++)for(let x=-margin;x<n+margin;x++){
    const i=((x+margin+kind%2*tile)+(y+margin+Math.floor(kind/2)*tile)*side)*3;
    rgb[i]=128+122*(heights[pix(x-1,y)]-heights[pix(x+1,y)]);
    rgb[i+1]=128+122*(heights[pix(x,y-1)]-heights[pix(x,y+1)]);
    rgb[i+2]=120+104*dye[pix(x,y)];
  }
}
// Share a single sampler between the weave tiles and the eight prints.
// Keep two full rows of unlit fibre data above four rows of ink masks.
const panels=await printPlates(tile);
await sharp({create:{width:side,height:3*side,channels:3,background:"#000"}})
  .composite([
    {input:Buffer.from(rgb.buffer),raw:{width:side,height:side,channels:3},left:0,top:0},
    ...panels.map(p=>({...p,top:p.top+side}))
  ]).removeAlpha()
  .webp({lossless:true,effort:6}).toFile(fileURLToPath(new URL("../public/materials/textile.webp",import.meta.url)));
