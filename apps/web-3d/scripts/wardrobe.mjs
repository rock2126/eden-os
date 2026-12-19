// Optional weave and seam maps used within arm's reach of a resident.
// Usage: node scripts/wardrobe.mjs /path/to/MakeHuman/assets
import {existsSync,mkdirSync} from "node:fs";
import {resolve,dirname} from "node:path";
import {fileURLToPath} from "node:url";
import sharp from "sharp";
const dest=resolve(dirname(fileURLToPath(import.meta.url)),"../public/materials/wardrobe");
mkdirSync(dest,{recursive:true});
const sets={
  male:{casualsuit:6,elegantsuit:1,worksuit:1},
  female:{casualsuit:2,elegantsuit:1,sportsuit:1}
};
for(const [base,items] of Object.entries(sets)){
  for(const [key,count] of Object.entries(items))for(let j=1;j<=count;j++){
    const name=base+"_"+key+"0"+j;
    const file=resolve(process.argv[2],"clothes",name,name);
    const albedo=await sharp(file+"_diffuse.png").removeAlpha()
      .resize(1536,1536).webp({quality:91,smartSubsample:true}).toFile(resolve(dest,name+".webp"));
    let normal;
    if(existsSync(file+"_normal.png")){
      normal=await sharp(file+"_normal.png").removeAlpha()
        .resize(1024,1024).webp({quality:90,smartSubsample:true}).toFile(resolve(dest,name+"-n.webp"));
    }
    console.log(name,albedo.size,normal?.size);
  }
}
