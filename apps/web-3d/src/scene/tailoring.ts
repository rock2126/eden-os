import {opaquePlate,uploadPlate} from "./plate";
import {portraitTile} from "./faceMaterials";
import type {Visitor} from "./coastMotion";
import {hairStyle} from "./groom";
import * as THREE from "three";
import type {ResidentModel} from "@eden/shared";

const clothes:Record<ResidentModel,string>={
  architect:"male_casualsuit05",artist:"female_casualsuit01",atlas:"male_casualsuit05",
  bay:"male_elegantsuit01",broker:"male_elegantsuit01",courier:"male_casualsuit06",
  cove:"female_casualsuit02",dawn:"female_casualsuit01",designer:"female_casualsuit02",
  director:"female_elegantsuit01",fern:"male_casualsuit02",harbor:"male_casualsuit03",
  iris:"female_elegantsuit01",journal:"female_elegantsuit01",lake:"male_casualsuit04",
  maker:"male_worksuit01",ochre:"female_sportsuit01",orchid:"female_casualsuit02",
  pearl:"female_elegantsuit01",runner:"female_sportsuit01",student:"male_casualsuit01",
  timber:"male_worksuit01",willow:"female_casualsuit01",writer:"male_casualsuit04"
};

type Detail={count:number;color?:THREE.Texture;normal?:THREE.Texture;retired?:number};
const cache=new Map<string,Detail>();
const loader=new THREE.TextureLoader();

// Keep decoding and format conversion off the frame that first draws
// the face. The bitmap already uses glTF's top-left UV orientation.
async function readPlate(path:string){
  if(typeof createImageBitmap==="function"){
    try{
      const res=await fetch(path);
      if(!res.ok)return;
      const blob=await res.blob();
      // Hair encodes strand coverage in alpha. An opaque canvas would
      // discard its colour along the transparent edges.
      if(!path.startsWith("/materials/hair/")){
        const plate=await opaquePlate(blob);
        if(plate)return plate;
      }
      const bitmap=await createImageBitmap(blob,{colorSpaceConversion:"none",premultiplyAlpha:"none"});
      const texture=new THREE.Texture(bitmap);
      texture.needsUpdate=true;
      texture.addEventListener("dispose",()=>bitmap.close());
      return texture;
    }catch{
      // Some browsers expose ImageBitmap without a WebP decoder.
    }
  }
  return loader.loadAsync(path).catch(()=>undefined);
}

// Only close-ups pay for the original fabric weave and seam normals. Moving
// between rooms never blocks a character's rig or changes the shader variant.
function acquire(name:string){
  let entry=cache.get(name);
  if(!entry){
    const item:Detail={count:0};
    cache.set(name,item);
    const hair=name.startsWith("hair/");
    const singular=hair||name.startsWith("portrait/");
    const load=async(key:"color"|"normal",suffix:string)=>{
      const tex=await readPlate("/materials/"+(singular?"":"wardrobe/")+name+suffix+".webp");
      if(!tex)return;
      if(cache.get(name)!==item){tex.dispose();return}
      tex.flipY=false;
      tex.anisotropy=4;
      tex.colorSpace=!hair&&key==="color"?THREE.SRGBColorSpace:THREE.NoColorSpace;
      item[key]=tex;
    };
    load("color","");
    if(!singular&&name!=="male_elegantsuit01")load("normal","-n");
    entry=item;
  }
  window.clearTimeout(entry.retired);
  entry.count++;
  return entry;
}
function release(name:string,entry:Detail){
  if(--entry.count!==0)return;
  entry.retired=window.setTimeout(()=>{
    if(entry.count||cache.get(name)!==entry)return;
    cache.delete(name);
    entry.color?.dispose();
    entry.normal?.dispose();
  },3600);
}

// Never expose a batch of freshly decoded plates to a material on the
// same frame. Their first use uploads the full mip pyramid. Limit that
// work per WebGL context, including when several actors share a jacket.
const uploads=new WeakMap<THREE.WebGLRenderer,{frame:number;ready:WeakSet<THREE.Texture>;row:WeakMap<THREE.DataTexture,number>}>();
export function readyForDraw(tex:THREE.Texture,renderer?:THREE.WebGLRenderer){
  if(!renderer)return true;
  let batch=uploads.get(renderer);
  if(!batch){
    batch={frame:-1,ready:new WeakSet(),row:new WeakMap()};
    uploads.set(renderer,batch);
  }
  if(batch.ready.has(tex))return true;
  const frame=renderer.info.render.frame;
  if(frame===batch.frame)return false;
  batch.frame=frame;
  if(tex instanceof THREE.DataTexture){
    const row=uploadPlate(renderer,tex,batch.row.get(tex)??0);
    if(row<tex.image.height){
      batch.row.set(tex,row);
      return false;
    }
    batch.row.delete(tex);
  }else renderer.initTexture(tex);
  batch.ready.add(tex);
  return true;
}

export function tailoring(model:ResidentModel,material:THREE.MeshStandardMaterial,visitor?:Visitor,skin:ResidentModel[]=[model],kit?:"mei"|"shawn"){
  let name=clothes[model];
  const cut="hair/"+hairStyle(model,visitor);
  const factors=new THREE.Vector2();
  const faces=kit?[kit==="mei"?28:29]:visitor?[portraitTile(visitor)]:skin.map(portraitTile);
  const detail=new THREE.Vector2();
  const portraits:(Detail|undefined)[]=[];
  const faceMaps=[{value:material.map},{value:material.map}];
  const uniforms={uPlateA:faceMaps[0],uPlateB:faceMaps[1],uPortrait:{value:detail},
    uFibre:{value:material.map},uFocus:{value:0},
    uFabricColor:{value:material.map},uSeams:{value:material.normalMap},uLoom:{value:factors}};
  let current:Detail|undefined,hair:Detail|undefined;
  function dispose(){
    for(const [i,entry] of portraits.entries()){
      if(entry)release("portrait/"+faces[i],entry);
      faceMaps[i].value=material.map;
    }
    portraits.length=0;
    detail.set(0,0);
    if(current)release(name,current);
    if(hair)release(cut,hair);
    hair=current=undefined;
    uniforms.uFibre.value=material.map;
    uniforms.uFocus.value=0;
    uniforms.uFabricColor.value=material.map;
    uniforms.uSeams.value=material.normalMap;
    factors.set(0,0);
  }
  function update(d2:number,dt:number,cutName=clothes[model],renderer?:THREE.WebGLRenderer,hold=false){
    if(hold&&d2>36)return;
    if(name!==cutName){
      if(current)release(name,current);
      name=cutName;
      current=undefined;
      factors.set(0,0);
      uniforms.uFabricColor.value=material.map;
      uniforms.uSeams.value=material.normalMap;
    }
    if(d2>(kit?240:36)){if(current||hair)dispose();return}
    if(d2<(kit?169:15)){
      for(let i=0;i<faces.length;i++){
        if(faces[i]<0)continue;
        const entry=portraits[i]??=acquire("portrait/"+faces[i]);
        if(entry.color&&readyForDraw(entry.color,renderer)){
          faceMaps[i].value=entry.color;
          detail.setComponent(i,THREE.MathUtils.damp(detail.getComponent(i),1,10,dt));
        }
      }
    }
    if(!hair&&d2<22)hair=acquire(cut);
    if(hair?.color&&readyForDraw(hair.color,renderer)){
      uniforms.uFibre.value=hair.color;
      uniforms.uFocus.value=THREE.MathUtils.damp(uniforms.uFocus.value,1,9,dt);
    }
    if(!kit&&!visitor&&!current&&d2<22)current=acquire(name);
    if(current?.color&&readyForDraw(current.color,renderer)){
      uniforms.uFabricColor.value=current.color;
      factors.x=THREE.MathUtils.damp(factors.x,1,9,dt);
    }
    if(current?.normal&&readyForDraw(current.normal,renderer)){
      uniforms.uSeams.value=current.normal;
      factors.y=THREE.MathUtils.damp(factors.y,1,9,dt);
    }
  }
  return {uniforms,update,dispose};
}

export const surfaceNormal=/* glsl */`
  #ifdef USE_NORMALMAP_TANGENTSPACE
    if(vMapUv.y < .6666667 && vMapUv.x>=.5){
      vec2 tailor=(vMapUv-vec2(.5,0.))*vec2(2.,1.5);
      float fade=(1.-smoothstep(2.15,5.1,length(vViewPosition)));
      // Two shadowed floodlights consume two additional samplers.
      // Retain the baked normal and the fine weave at a lit court.
      #if NUM_SPOT_LIGHT_SHADOWS < 2
      if(uCut>.5)normal=normalize(tbn[2]);
      if(uLoom.y>.0 && fade>.0){
        vec3 n=texture2D(uSeams,tailor).rgb*2.-1.;
        n.xy*=normalScale;
        normal=normalize(mix(normal,tbn*n,fade*uLoom.y));
      }
      #endif
      normal=normalize(normal+tbn*vec3(yarnBump,0.));
    }
  #endif
`;

// x = upper fabric, y = lower fabric, z = the specific placket pattern.
// UVs stay in the garment's sewing pattern through every pose.
export function clothPattern(model:ResidentModel,visitor?:Visitor){
  if(visitor)return new THREE.Vector3(2,2,0);
  const suit=clothes[model];
  const striped=suit==="female_elegantsuit01"||suit==="male_casualsuit03";
  const casual=suit==="male_casualsuit01";
  const formal=suit==="male_elegantsuit01"||suit==="female_elegantsuit01";
  return new THREE.Vector3(striped||casual?0:formal||suit==="male_casualsuit05"?3:2,
    formal?3:suit==="female_sportsuit01"?2:1,striped?1:casual?2:0);
}

export const textileDeclarations=/* glsl */`
  uniform sampler2D uWeave;
  uniform vec3 uSewing;
  vec2 yarnBump=vec2(0.);
  float textileRoughness=.736;
`;
export const textileFinish=/* glsl */`
  vec2 flatUV=(vMapUv-vec2(.5,.0))*vec2(2.,1.5);
  float fabricId=vRest.y<-.061?uSewing.y:uSewing.x;
  float twill=1.-step(.5,abs(fabricId-1.));
  float knit=1.-step(.5,abs(fabricId-2.));
  vec2 repeats=flatUV*(66.-12.*twill-17.*knit);
  vec2 plateOrigin=vec2(mod(fabricId,2.),floor(fabricId*.5))*.5;
  vec2 dx=dFdx(repeats)*.484848,dy=dFdy(repeats)*.484848;
  float level=(1.-smoothstep(.012,.066,max(length(dx),length(dy))))*
    (1.-smoothstep(1.84,4.36,length(vViewPosition)));
  float dyeStep=.0;
  if(level>.0){
    vec2 fabricUV=plateOrigin+(.00757576+.484848*fract(repeats));
    const vec2 threads=vec2(1.,1./3.);
    vec3 weave=textureGrad(uWeave,fabricUV*threads,dx*threads,dy*threads).rgb;
    // A second, much broader scale breaks up the perfectly uniform dye.
    vec2 m=vec2(.69*repeats.x-.12*repeats.y,.12*repeats.x+.69*repeats.y)*.176;
    vec3 slub=textureGrad(uWeave,(plateOrigin+.00757576+.484848*fract(m))*threads,dx*.123*threads,dy*.123*threads).rgb;
    dyeStep=(weave.b-.49)*(.45+.25*twill)+(slub.b-.49)*.17;
    diffuseColor.rgb*=1.+dyeStep*level;
    yarnBump=((weave.xy-.502)*.82+(slub.xy-.502)*.23)*level;
  }
  textileRoughness=clamp(.666+.102*twill+.115*knit+dyeStep*.18,.48,.922);

  // Narrow lines of topstitching either side of the button band. Work in
  // unwrapped atlas pixels and integrate over the pixel footprint at range.
  vec2 pixels=flatUV*1536.;
  float across=.0,along=.0,mask=.0;
  vec2 perpendicular=vec2(1.,0.);
  if(uSewing.z==1.){
    along=pixels.y-1179.;
    across=pixels.x-(186.+.021*along-1.65*sin(.024*along));
    mask=smoothstep(-17.,4.,along)*(1.-smoothstep(292.,308.,along));
  }else if(uSewing.z==2.){
    perpendicular=vec2(.668,.744);
    vec2 origin=pixels-vec2(128.,1177.);
    along=dot(origin,vec2(-.744,.668));
    across=dot(origin,perpendicular)+.00042*along*along-.14;
    mask=smoothstep(-174.,-146.,along)*(1.-smoothstep(116.,137.,along));
  }
  float distanceToEdge=abs(across)-7.52;
  float phase=along*3.01;
  float stitch=.5+.5*cos(phase);
  float cover=1.-smoothstep(1.51,4.81,fwidth(phase));
  float hem=mask*exp(-.621*distanceToEdge*distanceToEdge);
  float cotton=mask*exp(-4.8*pow(abs(distanceToEdge+.91),2.))*stitch*cover;
  yarnBump+=perpendicular*sign(across)*(.38*hem*distanceToEdge-.28*cotton);
  diffuseColor.rgb*=1.-.257*hem+.368*cotton;
`;
