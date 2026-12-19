// node scripts/groom.mjs /path/to/MakeHuman/assets
// Encode the fibre direction as the double angle of the local structure
// tensor. A strand has no preferred end, so filtering across +/- pi is safe.
import {readdirSync,mkdirSync} from "node:fs";
import {resolve} from "node:path";
import {fileURLToPath} from "node:url";
import sharp from "sharp";

const out=fileURLToPath(new URL("../public/materials/hair",import.meta.url));
mkdirSync(out,{recursive:true});
const n=1280,area=n*n;
function blur(data,radius){
  const stride=new Float32Array(area);
  for(const [infield,target] of [[data,stride],[stride,data]]){
    // Horizontal running average and matrix transpose.
    for(let y=0;y<n;y++){
      const base=y*n;
      let total=0;
      for(let i=-radius;i<=radius;i++)total+=infield[base+Math.max(i,0)];
      for(let j=0;j<n;j++){
        target[j*n+y]=total/(radius*2+1);
        total+=infield[base+Math.min(n-1,j+radius+1)]-infield[base+Math.max(0,j-radius)];
      }
    }
  }
  return data;
}

for(const name of ["afro01","bob01","bob02","braid01","long01","ponytail01","short01","short02","short03","short04"]){
  const folder=resolve(process.argv[2],"hair",name);
  const input=resolve(folder,readdirSync(folder).find(p=>p.endsWith("_diffuse.png")));
  const image=await sharp(input).ensureAlpha().resize(n,n).raw().toBuffer();
  const l=new Float32Array(area),dx=new Float32Array(area),dy=new Float32Array(area);
  const strength=new Float32Array(area);
  for(let i=0;i<area;i++){
    const k=i*4;
    l[i]=.36*image[k]+.51*image[k+1]+.13*image[k+2];
  }
  for(let i=n+1;i<area-n-1;i++){
    const gx=l[i+1]-l[i-1],gy=l[i+n]-l[i-n];
    const weight=image[i*4+3]/255;
    dx[i]=weight*(gy*gy-gx*gx);
    dy[i]=weight*(-2*gx*gy);
    strength[i]=weight*(gy*gy+gx*gx);
  }
  for(const f of [dx,dy,strength])blur(blur(f,3),4);
  const macro=blur(blur(l.slice(),9),10);
  const fine=blur(l.slice(),1);
  const flow=new Uint8ClampedArray(area*4);
  for(let i=0;i<area;i++){
    const k=i*4;
    const contrast=127/(strength[i]+.15);
    flow[k]=128+dx[i]*contrast;
    flow[k+1]=128+dy[i]*contrast;
    // Keep the photographic highlights subordinate to the travelling lobe.
    flow[k+2]=l[i]+.7*(l[i]-fine[i])-.29*(macro[i]-65);
    flow[k+3]=image[k+3];
  }
  const stats=await sharp(Buffer.from(flow.buffer),{raw:{width:n,height:n,channels:4}})
    .webp({quality:90,alphaQuality:89,effort:5,smartSubsample:true}).toFile(resolve(out,name+".webp"));
  console.log(name,stats.size);
}
