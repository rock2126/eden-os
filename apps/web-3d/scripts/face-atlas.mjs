// Build the shared high-detail skin tiles once. No facial registration or
// individual texture downloads are needed on the client.
// node scripts/face-atlas.mjs /path/to/MakeHuman/assets
import {readFileSync} from "node:fs";
import {resolve,dirname} from "node:path";
import {fileURLToPath} from "node:url";
import sharp from "sharp";

const root=resolve(dirname(fileURLToPath(import.meta.url)),"..");
const files=JSON.parse(readFileSync(resolve(root,"scripts/face-sources.json"),"utf8"));
const {data:sheet,info:{width,height}}=await sharp(resolve(root,"scripts/materials/complexions.png"))
  .removeAlpha().raw().toBuffer({resolveWithObject:true});
// Per tile, in source pixels: midline, pupil height, half eye spacing,
// nostrils (y, half width), mouth seam (y, half width), brow height.
const guides=[
  [159,108,62,185,22,239,51,70],[160,104,62,176,24,234,52,70],
  [158,112,55,195,17,244,43,73],[161,105,56,187,18,242,45,71],
  [159,107,57,182,17,232,46,72],[160,99,57,177,17,224,47,75],
  [161,101,54,182,18,237,44,66],[160,104,56,180,16,228,51,73],
  [161,112,60,184,20,240,47,69],[162,108,62,178,23,236,48,77],
  [160,114,57,196,17,243,43,74],[161,105,57,186,19,238,45,70],
  [158,112,59,189,17,240,45,80],[161,106,58,182,17,233,47,76],
  [157,110,59,189,18,236,46,72],[161,103,60,182,19,234,50,71],
];
const clamp=(n,l=0,h=1)=>Math.min(Math.max(n,l),h);
const mix=(a,b,f)=>a+(b-a)*f;
function ramp(v,a,b){const t=clamp((v-a)/(b-a));return t*t*(3-2*t)}
function sample(src,w,x,y,c){
  const i=((x|0)+(y|0)*w)*3+c,dx=x%1,dy=y%1;
  return mix(mix(src[i],src[i+3],dx),mix(src[i+3*w],src[i+3*w+3],dx),dy);
}
function compile(data,id){
  const [cx,eye,half,nose,nw,lip,lw,brow]=guides[id];
  const left=(id%4)*width/4,top=Math.floor(id/4)*height/4;
  const color=(x,y,c)=>sample(sheet,width,left+x,top+y,c);
  const tone=[0,1,2].map(c=>{
    let src=0,base=0;
    for(const sign of [-1,1])for(let j=-8;j<=8;j++)for(let i=-8;i<=8;i++){
      src+=color(cx+sign*half+i,eye+46+j,c);
      base+=sample(data,512,261+j,258+sign*74+i,c);
    }
    return clamp((base/src)**.76,.72,1.42);
  });
  // The face UV island is rotated. The upper/lower eyelid seam follows
  // the eyeball. Never bake a second iris or sclera onto the skin.
  for(let v=40;v<478;v++)for(let u=42;u<484;u++){
    const x=258.32-v,ax=Math.abs(x);
    const aroundEye=Math.hypot((ax-66)/37,(u-211)/27);
    const edge=ramp(u,55,134)*ramp(u,461,405)*ramp(ax,158,103);
    if(edge<=0)continue;
    const lid=ramp(aroundEye,1.37,.88);
    const noseZone=ramp(u,242,291)*ramp(u,324,297)*ramp(ax,77,23);
    const mouthZone=ramp(u,301,346)*ramp(u,421,374)*ramp(ax,104,48);
    const k=mix(mix(half/66,nw/16.4,noseZone),lw/44.6,mouthZone);
    const sx=cx+x*k;
    const seam=357.5-3.5*ramp(ax,13,47);
    let sy;
    if(u<=174)sy=brow+(u-174)*.86;
    else if(u<=211)sy=mix(brow,eye,(u-174)/37);
    else if(u<=295)sy=mix(eye,nose,(u-211)/84);
    else {
      // The mouth has an inner lining. Most of the range between the
      // two vermilion borders belongs to the inside of the mouth.
      const fold=ramp(ax,45,10);
      const upper=seam-fold*15.2,lower=seam+fold*9.1;
      if(u<upper)sy=mix(nose,lip,(u-295)/(upper-295));
      else if(u<=lower)sy=lip;
      else sy=lip+(u-lower)*.884;
    }
    const temple=ramp(ax,38,85)*ramp(ax,132,99);
    sy-=ramp(u,134,164)*ramp(u,205,176)*temple*3.5;
    // Continue each lid across the margin of the aperture. The animated
    // geometry can then close the eye using skin on both sides of the cut.
    sy+=lid*(u<212?-1:1)*Math.max(0,16-Math.abs(sy-eye)*.69);
    const cheek=ramp(Math.hypot((sx-cx)/127,Math.max(0,sy-173)/140),1.03,.77);
    const fade=edge*cheek*ramp(sx,18,54)*ramp(sx,width/4-18,width/4-54)*
      ramp(sy,0,27)*ramp(sy,height/4-10,height/4-41);
    if(fade<=0)continue;
    const brows=ramp(u,142,165)*ramp(u,196,177)*ramp(ax,8,28)*ramp(ax,152,111);
    const line=Math.exp(-((Math.max(0,Math.abs(u-seam)-ramp(ax,43,3)*13))**2)*.13)*ramp(ax,47,33);
    const lash=Math.exp(-((u-202.8-((ax-66)/15)**2)**2)*.12)*ramp(Math.abs(ax-66),32,17);
    const factor=fade*Math.max(.83,mouthZone*.945,brows*.91);
    for(let c=0;c<3;c++){
      const n=(v*512+u)*3+c;
      const value=color(sx,sy,c)*tone[c];
      const pore=value-.25*tone[c]*(color(sx-1,sy,c)+color(sx+1,sy,c)+color(sx,sy+1,c)+color(sx,sy-1,c));
      data[n]=clamp(Math.round(mix(data[n],(value+.28*pore)*(1-.34*line-.53*lash),factor)),0,255);
    }
  }
}

const layers=[];
for(const [id] of guides.entries()){
  const data=await sharp(resolve(process.argv[2],files[id]??files[id===14?10:13]))
    .extract({left:1504,top:800,width:512,height:512}).removeAlpha().raw().toBuffer();
  compile(data,id);
  layers.push({input:data,raw:{width:512,height:512,channels:3},left:id%4*512,top:Math.floor(id/4)*512});
}
await sharp({create:{width:2048,height:2048,channels:3,background:"#805450"}})
  .composite(layers).webp({quality:96,effort:6,smartSubsample:true})
  .toFile(resolve(root,"public/materials/faces.webp"));
