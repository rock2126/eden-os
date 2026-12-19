// Build the mid-distance atlas from the same fitted tiles used in
// close-ups. A changing camera distance must never change identities.
// node scripts/face-atlas.mjs /path/to/MakeHuman/assets
import {fileURLToPath} from "node:url";
import sharp from "sharp";
import "./studio.mjs";

const root=fileURLToPath(new URL("../public/materials/",import.meta.url));
const layers=[];
const side=288,columns=7,rows=4;
for(let id=0;id<columns*rows;id++){
  const input=await sharp(root+"portrait/"+id+".webp").resize(side,side).png().toBuffer();
  layers.push({input,left:(id%columns)*side,top:Math.floor(id/columns)*side});
}
await sharp({create:{width:columns*side,height:rows*side,channels:3,background:"#824035"}})
  .composite(layers).removeAlpha().webp({quality:91,effort:6,smartSubsample:true})
  .toFile(root+"faces.webp");
