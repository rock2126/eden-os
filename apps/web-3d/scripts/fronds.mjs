// Folds and veins for the palm leaflets. Local coordinates run from
// the root of the petiole (bottom) to the terminal pair (top).
import sharp from "sharp";
import {dirname,resolve} from "node:path";
import {fileURLToPath} from "node:url";
let seed=404;
const random=()=>((seed=Math.imul(1664525,seed)+1013904223)>>>0)/4294967296;
const w=768,h=2048;
const svg=[`<svg width="${w*2}" height="${h*2}" viewBox="0 0 ${w} ${h}" xmlns="http://www.w3.org/2000/svg">`];
const color=(r,g,b,t)=>"rgb("+[r,g,b].map(v=>Math.min(255,Math.round(t*v))).join(",")+")";
for(const side of [-1,1]){
  for(let i=68;i>=0;i--){
    const f=(i+.25*random())/69;
    const u=.078+.884*f;
    const base=h*(1-u);
    const sweep=(.78+random()*.29)*Math.sin(Math.PI*(.024+.962*f)**.831)**.543;
    const out=side*335*sweep;
    const width=(19+15*random())*(1-.41*f);
    // Keep the terminal leaflets intact when the lookup is minified.
    const lift=Math.min((48+295*f+41*random())*sweep,base-12);
    const curl=(random()-.57)*59+15;
    function point(t,d){
      const bow=Math.sin(t*Math.PI);
      const y=base-lift*(t*.785+t*t*.215)+curl*bow;
      const x=w*.5+out*(t+.032*bow);
      return [x,y+d*width*(1.-t*t)*(.63+bow*.32)].map(a=>a.toFixed(1)).join(",");
    }
    const vein=d=>Array.from({length:10},(_,k)=>point(k/9,d));
    const tone=(.58+.46*random())*(.84+.16*f);
    const t=i%7===1?1.18:1;
    for(const [d,k] of [[-.61,1.11],[.69,.81]]){
      const edge=[...vein(0),...vein(d).reverse()];
      svg.push(`<polygon points="${edge.join(" ")}" fill="${color(151*t,194,103,tone*k)}"/>`);
    }
    for(const d of [-.52,-.37,-.19,.0,.19,.34,.51]){
      svg.push(`<polyline points="${vein(d).join(" ")}" stroke="${color(194,208,116,tone*(d===0?1.48:1.08))}" stroke-width="${d===0?2:1}" fill="none" opacity=".71"/>`);
    }
  }
}
svg.push(`<path d="M366,2048 Q377,1024 384,0 Q392,1024 402,2048Z" fill="#a3a15c"/>
<path d="M377,2048L384,0L391,2048Z" fill="#d8c677"/></svg>`);
await sharp(Buffer.from(svg.join(""))).resize(w,h).webp({quality:91,alphaQuality:97,smartSubsample:true})
  .toFile(resolve(dirname(fileURLToPath(import.meta.url)),"../public/materials/frond.webp"));
