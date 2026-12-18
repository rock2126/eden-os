// Close-up faces for both inherited skin layers. Coordinates of the facial
// midline and the eye, nostril, mouth and brow centres are in scan pixels.
// The remap never puts a stationary eyeball or an open mouth on the skin.
import {mkdirSync,readFileSync} from "node:fs";
import {resolve,dirname} from "node:path";
import {fileURLToPath} from "node:url";
import sharp from "sharp";

const root=resolve(dirname(fileURLToPath(import.meta.url)),"..");
const files=JSON.parse(readFileSync(resolve(root,"scripts/face-sources.json"),"utf8"));
const scans=[
  [
    [12,321,198,118,353,33,452,91,136],
    [11,950,197,114,357,34,460,86,134],
    [4,322,812,119,972,34,1072,93,746],
    [13,953,804,116,957,36,1060,95,755],
  ],
  [
    [0,322,214,126,370,45,477,101,142],
    [1,948,208,125,348,48,464,103,144],
    [2,315,843,111,1010,34,1107,86,773],
    [3,951,831,115,992,37,1104,91,762],
  ],
  [
    [5,326,190,112,337,36,430,94,143],
    [6,951,191,107,347,36,453,85,121],
    [7,322,822,116,976,35,1076,95,753],
    [8,948,835,122,982,43,1093,97,763],
  ],
  [
    [9,322,191,129,337,46,453,101,132],
    [10,941,197,112,363,34,460,84,121],
    [14,318,817,124,982,37,1077,94,745],
    [15,947,809,122,972,38,1076,97,759],
  ],
  [
    [16, 315, 118, 147, 320, 46, 448, 113, 38, 11],
    [17, 946, 119, 141, 313, 44, 446, 105, 32, 11],
    [18, 320, 739, 146, 921, 46, 1056, 115, 675, 13],
    [19, 947, 744, 150, 918, 55, 1059, 130, 664, 9],
  ],
  [
    [20, 320, 207, 129, 373, 35, 487, 104, 143, 12],
    [21, 950, 207, 136, 382, 40, 492, 104, 130, 12],
    [22, 318, 837, 139, 1007, 44, 1118, 108, 748, 8],
    [23, 952, 832, 142, 993, 48, 1114, 106, 737, 8],
  ],
  [
    [24, 332, 205, 129, 383, 36, 486, 107, 137, 4],
    [25, 946, 207, 138, 352, 45, 473, 107, 107, 0],
    [26, 327, 844, 128, 1028, 40, 1145, 102, 758, 2],
    [27, 952, 847, 129, 1026, 37, 1141, 103, 774, 12],
  ],
  [
    [28,449,233,188,506,60,677,150,103,10],
    [29,1337,217,188,474,62,648,154,114,11],
  ],
];
const clamp=(n,l=0,h=1)=>Math.min(Math.max(n,l),h);
const mix=(a,b,f)=>a+(b-a)*f;
function ramp(v,a,b){const t=clamp((v-a)/(b-a));return t*t*(3-2*t)}
const n=1024;
const dest=resolve(root,"public/materials/portrait");
mkdirSync(dest,{recursive:true});
for(const [index,group] of scans.entries()){
  if(process.argv[3]!==undefined&&Number(process.argv[3])!==index)continue;
  const rows=group.length/2;
  const file=resolve(root,"scripts/materials/skin-studio-"+index+".png");
  const {data:sheet,info:{width,height}}=await sharp(file).removeAlpha().raw().toBuffer({resolveWithObject:true});
  for(const [cell,[id,cx,eye,half,nose,nw,lip,lw,brow,baseId]] of group.entries()){
    const input=files[baseId??id]??files[id===14?10:13];
    const data=await sharp(resolve(process.argv[2],input))
      .extract({left:1504,top:800,width:512,height:512})
      .resize(n,n,{kernel:sharp.kernel.lanczos3}).removeAlpha().raw().toBuffer();
    const ox=cell%2*width/2,oy=Math.floor(cell/2)*height/rows;
    function color(x,y,c){
      x=clamp(x,ox+1,ox+width/2-2);
      y=clamp(y,oy+1,oy+height/rows-2);
      const k=((x|0)+(y|0)*width)*3+c,dx=x%1,dy=y%1;
      return mix(mix(sheet[k],sheet[k+3],dx),mix(sheet[k+3*width],sheet[k+3*width+3],dx),dy);
    }
    const tone=[0,1,2].map(c=>{
      let src=0,base=0;
      for(const sign of [-1,1])for(let j=-20;j<=20;j++)for(let i=-20;i<=20;i++){
        src+=color(cx+sign*half*1.1+i,eye+89+j,c);
        base+=data[((522+j)+(516+sign*148+i)*n)*3+c];
      }
      return clamp((base/src)**.81,.72,1.44);
    });
    for(let v=80;v<960;v++)for(let u=80;u<968;u++){
      const t=(u+.5)/2;
      const x=258.32-(v+.5)/2,ax=Math.abs(x);
      const edge=ramp(t,55,135)*ramp(t,452,410)*ramp(ax,139,91);
      if(edge<=0)continue;
      const orbit=Math.hypot((ax-66)/37,(t-211)/23);
      const lid=ramp(orbit,1.34,.94);
      const bridge=ramp(t,241,287)*ramp(t,327,301)*ramp(ax,73,24);
      const mouth=ramp(t,301,344)*ramp(t,421,374)*ramp(ax,104,48);
      const k=mix(mix(half/66,nw/16.4,bridge),lw/44.6,mouth);
      // The jaw wraps around the head. Compress its projection towards
      // the ear so that stubble can reach the side of the cheek.
      const curve=ramp(t,229,341);
      const lateral=Math.max(0,ax-51);
      const projected=51+64*Math.tanh(lateral/64);
      const sx=cx+Math.sign(x)*mix(ax,ax>51?projected:ax,curve)*mix(k,Math.max(1.846,half/67),ramp(ax,49,98));
      const seam=356.5-2*ramp(ax,12,47);
      let sy;
      if(t<=174)sy=brow+(t-174)*(id===13||id===5?2.47:1.87);
      else if(t<=211)sy=mix(brow,eye,(t-174)/37);
      else if(t<=295)sy=mix(eye,nose,(t-211)/84);
      else {
        const fold=ramp(ax,45,10);
        const upper=seam-fold*(rows===1?3.3:15.2),lower=seam+fold*(rows===1?3.1:9.1);
        if(t<upper)sy=mix(nose,lip,(t-295)/(upper-295));
        else if(t<=lower)sy=lip;
        else sy=lip+(t-lower)*(rows===1?2.79:1.82);
      }
      // Leave only the skin outside the eyelid margin. Animated lids
      // sweep this skin across the separately shaded cornea.
      const lashArea=half*.304;
      sy+=lid*(t<212?-1:1)*Math.max(0,lashArea-Math.abs(sy-eye)*.768);
      // Compress the vertical projection of thick eyebrows while
      // retaining the individual follicles and their natural arch.
      if(id===5||id===13)sy+=ramp(t,174,185)*ramp(t,202,186)*7.95;
      if(rows===1){
        // The outer brow curves away around the temple. Account for
        // this in both scans to retain their relaxed expression.
        const arch=ramp(t,131,168)*ramp(t,202,180);
        sy+=arch*((id===29?37:27)*(.5-ramp(ax,30,99))+.274*(sy-brow));
      }
      const scale=rows===1?1.42:1;
      const cheek=ramp(Math.hypot((sx-cx)/(277*scale),Math.max(0,sy-nose+7)/(302*scale)),1.06,.82);
      // Stay inside the projecting jaw. The original dark collar must not
      // appear as a crease on the chin when the model turns sideways.
      const cheekX=Math.abs(sx-cx);
      const jaw=height/rows-31-.00368/scale*cheekX*cheekX-.139*cheekX;
      const fade=edge*cheek*ramp(sy-oy,jaw,jaw-48)*ramp(sx-ox,38,95)*ramp(sx-ox,width/2-38,width/2-95)*
        ramp(sy-oy,0,index===4?17:51)*ramp(sy-oy,height/rows-25,height/rows-59);
      if(fade<=0)continue;
      const brows=ramp(t,142,165)*ramp(t,195,179)*ramp(ax,8,29)*ramp(ax,151,111);
      const line=Math.exp(-.136*Math.max(0,Math.abs(t-seam)-ramp(ax,43,3)*12)**2)*ramp(ax,47,33);
      const f=fade*Math.max(.821,mouth*.93,brows*.975);
      for(let c=0;c<3;c++){
        const j=(v*n+u)*3+c,value=color(sx,sy,c)*tone[c];
        const fine=value-.25*tone[c]*(color(sx-1,sy,c)+color(sx+1,sy,c)+color(sx,sy+1,c)+color(sx,sy-1,c));
        const high=(value+.53*fine)*(1-(rows===1?.103:.438)*line);
        const fadeBrow=(id===5||id===13?.187:index===4?.117:0)*brows;
        data[j]=clamp(Math.round(mix(data[j],high,f*(1-fadeBrow))),0,255);
      }
    }
    const stats=await sharp(data,{raw:{width:n,height:n,channels:3}})
      .resize(896,896).webp({quality:94,effort:5,smartSubsample:true}).toFile(resolve(dest,id+".webp"));
    console.log(id,stats.size);
  }
}
