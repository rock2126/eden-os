import {it,expect} from "vitest";
import {PerspectiveCamera,Texture} from "three";
import {atlasNames,palette} from "../src/scene/anime/pigment";
import {animalInk,jointCount} from "../src/scene/anime/animalMesh";
import {Forms,Swatch as S} from "../src/scene/anime/forms";
import {tree,facade} from "../src/scene/anime/architecture";
import {makeGroves,volumeTypes} from "../src/scene/anime/groves";
import {mountTrunks} from "../src/scene/treeCollision";

function paint(){
  const maps=atlasNames.map(name=>Object.assign(new Texture(),{name}));
  return palette(maps);
}

it("binds the illustrated sheets to the corresponding live materials",()=>{
  const art=paint();
  const animal=animalInk(art,Array(jointCount));
  try{
    expect(animal.uniforms.animalFaces.value.name).toBe("animal-faces");
    expect(animal.uniforms.profiles.value.name).toBe("highland-animals");
    for(const [key,texture] of Object.entries({
      portraits:"portraits",neighbors:"neighbors",players:"players",coastFaces:"coast-faces",
      locks:"locks",wardrobe:"wardrobe",courtKnit:"court-knit",
      treetops:"treetops",fronds:"palm-leaves",trees:"groves",wildlife:"wildlife",
      companions:"companions",highlands:"highlands",marine:"marine",districts:"districts",
    }))expect(art.u[key].value.name,key).toBe(texture);
    const g=new Forms();
    for(let k=0;k<12;k++)facade(g,k*8,0,0,6,22,6,k%4,k);
    const geo=g.geometry();
    const {paint}=geo.attributes;
    const keys=new Set(Array.from({length:paint.count},(_,j)=>paint.getW(j)));
    expect([...keys].some(k=>k>=S.GardenFlat&&k<=S.Resort)).toBe(true);
    expect([...keys].some(k=>k>=S.Veranda&&k<=S.Deco)).toBe(true);
    geo.dispose();
  }finally{animal.dispose();art.dispose()}
});

it("keeps near branches rooted in 3D during an orbit and releases distant instances",()=>{
  const art=paint(),grove=makeGroves(art),g=new Forms();
  for(const type of volumeTypes)tree(g,type,0,0,0,6);
  const remove=mountTrunks(g.trunks);
  const camera=new PerspectiveCamera(46,1.55,.1,999);
  function view(x,z){
    camera.position.set(x,2,z);camera.lookAt(0,2.5,0);camera.updateMatrixWorld();
    grove.update(camera);
    return grove.group.children.map(m=>Array.from(m.instanceMatrix.array.slice(0,16)));
  }
  try{
    const front=view(1,10);
    expect(grove.group.children.length).toBe(volumeTypes.length);
    for(const m of grove.group.children){
      expect(m.count).toBe(1);
      m.geometry.computeBoundingBox();
      const {min,max}=m.geometry.boundingBox;
      expect(max.x-min.x).toBeGreaterThan(.23);
      expect(max.z-min.z).toBeGreaterThan(.23);
      expect(min.y).toBeLessThanOrEqual(0);
      expect(m.geometry.index.count/3).toBeLessThan(2400);
    }
    expect(view(8,-7)).toEqual(front);
    // A camera cut may occur between two draws without an intervening render.
    camera.lookAt(16,2,-14);
    grove.update(camera);
    expect(grove.group.children.every(m=>m.count===0)).toBe(true);
    expect(view(1,10)).toEqual(front);
    view(100,90);
    expect(grove.group.children.every(m=>!m.visible&&m.count===0)).toBe(true);
  }finally{remove();grove.dispose();art.dispose()}
});
