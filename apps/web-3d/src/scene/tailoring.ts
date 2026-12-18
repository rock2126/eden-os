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

// Only close-ups pay for the original fabric weave and seam normals. Moving
// between rooms never blocks a character's rig or changes the shader variant.
function acquire(name:string){
  let entry=cache.get(name);
  if(!entry){
    const item:Detail={count:0};
    cache.set(name,item);
    const load=(key:"color"|"normal",suffix:string)=>
      loader.load("/materials/wardrobe/"+name+suffix+".webp",tex=>{
        if(cache.get(name)!==item){tex.dispose();return}
        tex.flipY=false;
        tex.anisotropy=4;
        tex.colorSpace=key==="color"?THREE.SRGBColorSpace:THREE.NoColorSpace;
        item[key]=tex;
      });
    load("color","");
    if(name!=="male_elegantsuit01")load("normal","-n");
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

export function tailoring(model:ResidentModel,material:THREE.MeshStandardMaterial){
  const name=clothes[model];
  const factors=new THREE.Vector2();
  const uniforms={uFabricColor:{value:material.map},uSeams:{value:material.normalMap},uLoom:{value:factors}};
  let current:Detail|undefined;
  function dispose(){
    if(current)release(name,current);
    current=undefined;
    uniforms.uFabricColor.value=material.map;
    uniforms.uSeams.value=material.normalMap;
    factors.set(0,0);
  }
  function update(d2:number,dt:number){
    if(d2>36){if(current)dispose();return}
    if(!current&&d2<22)current=acquire(name);
    if(current?.color){
      uniforms.uFabricColor.value=current.color;
      factors.x=THREE.MathUtils.damp(factors.x,1,9,dt);
    }
    if(current?.normal){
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
      if(uLoom.y>.0 && fade>.0){
        vec3 n=texture2D(uSeams,tailor).rgb*2.-1.;
        n.xy*=normalScale;
        normal=normalize(mix(normal,tbn*n,fade*uLoom.y));
      }
      // Warp and weft recede independently under foreshortening.
      vec2 threads=tailor*vec2(1150.,953.);
      vec2 contrast=1.-smoothstep(vec2(.16),vec2(.54),fwidth(threads));
      vec2 fibre=cos(6.2831853*threads)*contrast;
      normal=normalize(normal+tbn*vec3(fibre*.114,0.));
    } else if(vMapUv.x<.5&&length(vViewPosition)<3.5){
      // Break up a uniform specular lobe on skin and on the hair mass.
      bool face=vMapUv.y<.6666667;
      vec2 size=face?vec2(20970.,15212.):vec2(2470.,317.);
      vec2 uv=vMapUv*size;
      vec2 pixel=1.-smoothstep(vec2(.25),vec2(1.65),fwidth(uv));
      vec2 bump=sin(6.28318*uv+sin(uv.yx*3.7))*pixel;
      normal=normalize(normal+tbn*vec3(bump*(face?.097:.14),0.));
    }
  #endif
`;
