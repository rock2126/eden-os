// node scripts/surfaces.mjs DIRECTORY
// Input names are {id}_{Diffuse,nor_gl,Rough}.jpg from the 1k CC0 sets in
// ASSETS.md. The atlas repeats with 8px gutters on every side of each tile.
import sharp from "sharp";
import {fileURLToPath} from "node:url";
import {resolve,dirname} from "node:path";

const output=resolve(dirname(fileURLToPath(import.meta.url)),"../public/materials/");
const id=[
  "weathered_brown_planks","european_walnut_veneer_04","concrete_wall_006","grey_plaster_02",
  "marble_01","metal_plate_02","rusty_painted_metal","palm_tree_bark",
  "white_plaster_02","terry_cloth","brown_leather","brick_wall_005",
  "granite_tile_02","seaside_rock","palm_bark","oak_wood_planks"
];
const load=(name,channel,size)=>sharp(resolve(process.argv[2],name+"_"+channel+".jpg")).resize(size,size);
const raw={width:512,height:512,channels:3};
async function compile(name,tile,color,finish){
  const diffuse=await load(name,"Diffuse",496).removeAlpha().raw().toBuffer();
  const normal=await load(name,"nor_gl",496).removeAlpha().raw().toBuffer();
  const rough=await load(name,"Rough",496).greyscale().raw().toBuffer();
  const base=Buffer.alloc(512*512*3),relief=Buffer.alloc(512*512*3);
  // Normalize only the broad tint, leaving the color of individual
  // inclusions intact. The material gets its final hue from the mesh.
  const mean=[0,0,0];
  for(let i=0;i<diffuse.length;i++)mean[i%3]+=diffuse[i]/(496*496);
  for(let y=0;y<512;y++)for(let x=0;x<512;x++){
    const src=((x+488)%496+((y+488)%496)*496)*3;
    const k=(x+y*512)*3;
    for(let c=0;c<3;c++){
      base[k+c]=Math.min(255,Math.round(diffuse[src+c]*128/Math.max(9,mean[c])));
      relief[k+c]=c===2?rough[src/3]:normal[src+c];
    }
  }
  const left=tile%4*512,top=Math.floor(tile/4)*512;
  color.push({input:base,raw,left,top});
  finish.push({input:relief,raw,left,top});
}

const color=[],finish=[];
for(const [i,name] of id.entries())await compile(name,i,color,finish);
for(const [name,layers] of [["details",color],["details-nr",finish]]){
  await sharp({create:{width:2048,height:2048,channels:3,background:"black"}})
    .composite(layers).webp({quality:88,smartSubsample:true,effort:5}).toFile(resolve(output,name+".webp"));
}
for(const [file,name] of [["dunes","dense_sand"],["wash","damp_beach_sand"]]){
  await load(name,"Diffuse",1024).webp({quality:89,effort:5}).toFile(resolve(output,file+".webp"));
  await load(name,"nor_gl",768).webp({quality:86,effort:5,smartSubsample:true}).toFile(resolve(output,file+"-n.webp"));
}
