// From the project's motion rigs keep only skeletons, fitted body
// surfaces, UV regions and skin weights. No original material, face,
// hair, photo, or normal map is copied into the illustrated renderer.
import {resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {NodeIO} from "@gltf-transform/core";
import {ALL_EXTENSIONS} from "@gltf-transform/extensions";
import {prune,dedup,meshopt,simplifyPrimitive} from "@gltf-transform/functions";
import {MeshoptDecoder,MeshoptEncoder,MeshoptSimplifier} from "meshoptimizer-bake";
await Promise.all([MeshoptDecoder.ready,MeshoptEncoder.ready,MeshoptSimplifier.ready]);
const io=new NodeIO().registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({"meshopt.decoder":MeshoptDecoder,"meshopt.encoder":MeshoptEncoder});
const pub=fileURLToPath(new URL("../public/",import.meta.url));
// Import is optional. The distributable rigs are self-contained. Keep
// incoming source models outside the public directory.
if(!process.argv[2])throw Error("Usage: node scripts/anime-rigs.mjs <source directory>");
const sourceDir=resolve(process.argv[2]);
const bodies=["tennis/mei","tennis/shawn","residents/artist","residents/broker",
  "residents/designer","residents/fern","visitors/dune","visitors/maris","visitors/coral","visitors/lagoon"];
for(const source of bodies){
  if(process.argv[3]&&!source.startsWith(process.argv[3]))continue;
  const doc=await io.read(resolve(sourceDir,source+".glb"));
  const root=doc.getRoot();
  const coast=source.startsWith("visitors/");
  if(coast){
    const author=source.endsWith("/maris")?"Mindfront":"punkduck";
    const license=source.endsWith("/maris")||source.endsWith("/coral")?"4.0":"3.0";
    root.getAsset().copyright="EdenOS. CC0 MakeHuman and MPFB data. Swimwear by "+author+" CC BY "+license+". See /anime/credits.txt";
  }
  const node=n=>root.listNodes().find(i=>i.getName()===n);
  const head=node("Head"),actor=node("Citizen"),skin=actor.getSkin();
  node("Distant").dispose();
  const body=actor.getMesh().listPrimitives()[0];
  body.setMaterial(null);
  body.setAttribute("_KIT",null);
  body.setAttribute("_SHELTER",null);
  root.listMaterials().forEach(m=>m.dispose());
  root.listTextures().forEach(m=>m.dispose());
  root.listExtensionsUsed().filter(e=>e.extensionName==="EXT_texture_webp").forEach(e=>e.dispose());
  const uv=body.getAttribute("TEXCOORD_0");
  const pos=body.getAttribute("POSITION");
  const inv=skin.getInverseBindMatrices().getElement(skin.listJoints().indexOf(head),[]);
  const original=body.getIndices().getArray();
  const remove=[];
  for(let i=0;i<uv.getCount();i++){
    const [u,v]=uv.getElement(i,[]);
    const [x,y,z]=pos.getElement(i,[]);
    const h=y*inv[5]+inv[13],ahead=z*inv[10]+inv[14];
    // Preserve the throat but remove the original jaw, including its
    // lower front rim below the pivot of the replacement head.
    const skull=h>.005||h>-.029&&ahead>.031;
    remove[i]=v>=2/3?u<.5||u>.75:u<.5&&skull;
    // The original jaw continues into the throat below the head joint.
    // Tuck its remaining vertices inside the new neck without cutting
    // open the collar seam. Keep the same skin weights at both LODs.
    if(!remove[i]&&u<.5&&v<2/3&&h>-.073&&ahead>.04){
      const limit=.04+.73*Math.max(0,-h-.055);
      if(ahead>limit)pos.setElement(i,[x,y,(limit-inv[14])/inv[10]]);
    }
  }
  const keep=[];
  for(let i=0;i<original.length;i+=3){
    const a=original[i],b=original[i+1],c=original[i+2];
    if(!remove[a]&&!remove[b]&&!remove[c])keep.push(a,b,c);
  }
  body.getIndices().setArray(new Uint32Array(keep));
  const low=body.clone();
  const lod=doc.createNode("Distant").setSkin(skin).setMesh(doc.createMesh("Distant").addPrimitive(low));
  actor.getParentNode()?.addChild(lod)??root.listScenes()[0].addChild(lod);
  // Free seam vertices on very small garment panels only in the far LOD.
  const distantSimplifier={...MeshoptSimplifier,simplify:(i,v,stride,count,error,flags)=>
    MeshoptSimplifier.simplify(i,v,stride,count,error,[...(flags??[]),"Permissive","Prune"])};
  const simplify=(p,target,error)=>simplifyPrimitive(p,{
    simplifier:p===low&&source.endsWith("/lagoon")?distantSimplifier:MeshoptSimplifier,
    ratio:Math.min(1,target*3/keep.length),error,lockBorder:false});
  simplify(low,810,.037);
  simplify(body,coast?8890:source.startsWith("tennis/")?8800:6200,coast?.0039:.005);
  await doc.transform(prune(),dedup(),meshopt({encoder:MeshoptEncoder,level:"medium",quantizationVolume:"scene",
    quantizePosition:14,quantizeNormal:8,quantizeTexcoord:13,quantizeWeight:8}));
  const name=source.split("/")[1];
  await io.write(pub+"anime/"+name+".glb",doc);
  console.log(name,body.getIndices().getCount()/3,low.getIndices().getCount()/3);
}
