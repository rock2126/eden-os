import {StreetDetail} from "./StreetDetail";
import {beforeCut} from "./ShotPreparation";
import { memo, useMemo } from "react";
import * as THREE from "three";
import { useCityTextures } from "./cityTextures";
import { ground, randomStream, type XYZ } from "./geometry";
import { eastHeight, islandHeight, noise, northHeight, smooth, type Island } from "./terrain";
import { Trees, type Tree } from "./Vegetation";

function landMesh(width:number, depth:number, x:number,z:number,step:number, height:(x:number,z:number)=>number, island = false) {
  const geo = ground(width,depth,18,Math.ceil(width/step),Math.ceil(depth/step));
  const {position,uv} = geo.attributes;
  const colors = [];
  const tint = new THREE.Color();
  for (let i=0;i<position.count;i++) {
    const px = position.getX(i)+x, pz = position.getZ(i)+z;
    const y = height(px,pz);
    position.setXYZ(i,px,y,pz);
    uv.setXY(i,(px + .21*y)/17,(pz + .44*y)/17);
  }
  geo.computeVertexNormals();
  const {normal} = geo.attributes;
  const green = new THREE.Color("#6e9b57");
  const sage = new THREE.Color("#b4b96e");
  const rock = new THREE.Color("#b5cad5");
  const snow = new THREE.Color().setRGB(2.35,3.15,3.8);
  const sand = new THREE.Color("#fff2d4");
  for(let i=0;i<position.count;i++){
    const px = position.getX(i), pz=position.getZ(i), y=position.getY(i);
    const rough = noise(px*.057,pz*.057);
    const slope = 1-normal.getY(i);
    tint.copy(green).lerp(sage,rough);
    if (island) {
      tint.lerp(sand,smooth(1.9,.8,y));
    } else {
      tint.lerp(rock,Math.max(smooth(11,39,y+7*rough),smooth(.06,.3,slope)));
      const frost = smooth(44,63,y+rough*16+3*noise(px*.38,pz*.38)) * smooth(.73,.29,slope);
      tint.lerp(snow,frost);
    }
    tint.multiplyScalar(.67+rough*.46);
    colors.push(tint.r,tint.g,tint.b);
  }
  geo.setAttribute("color",new THREE.Float32BufferAttribute(colors,3));
  return geo;
}

function plantForest() {
  const rand = randomStream(429);
  const north: Tree[] = [], east: Tree[] = [], palms:Tree[]=[];
  for (let i=0;i<3200;i++) {
    const x = rand()*670-335, z=-140-rand()*143;
    const y = northHeight(x,z);
    if (Math.abs(x)<7 || Math.hypot(x+28,z+172)<15 || y > 43 || y<0 || noise(x*.04,z*.04)<.20) continue;
    if (Math.abs(x)>104 && z > -152) continue;
    north.push([x, y-.28, z, .65+rand()*1.15]);
  }
  for (let i=0;i<430;i++){
    const x=148+rand()*209, z = -45+rand()*128;
    if (Math.abs(z-12)<8 || noise(x*.05,z*.03)<.31) continue;
    east.push([x, eastHeight(x,z)-.15, z, .85+rand()*1.32]);
  }
  for(let i=0;i<25;i++){
    const x=54.6+rand()*7.2,z=32.6+rand()*54;
    const y=eastHeight(x,z);
    if (y<-.32)continue;
    (i%3===0?east:palms).push([x,y-.13,z,.76+rand()*.61]);
  }
  return {north,east,palms};
}


function projectCliffs(shader: THREE.WebGLProgramParametersWithUniforms) {
  // Blend three orthogonal samples so the stone keeps its scale even on vertical cliffs.
  shader.vertexShader="varying vec3 worldLand,landNormal;\n"+shader.vertexShader.replace("#include <begin_vertex>",`
    #include <begin_vertex>
    worldLand = position;
    landNormal = normal;
  `);
  shader.fragmentShader="varying vec3 worldLand,landNormal;\n"+shader.fragmentShader.replace("#include <map_fragment>",`
    vec3 weights=pow(abs(landNormal),vec3(3.));
    weights /= max(.001,weights.x+weights.y+weights.z);
    vec3 p=worldLand*.061;
    diffuseColor.rgb *= texture2D(map,p.zy).rgb * weights.x
                      + texture2D(map,p.xz).rgb * weights.y
                      + texture2D(map,p.xy).rgb * weights.z;
  `);
}

export const Landscape = memo(function Landscape() {
  const tex = useCityTextures();
  const north = useMemo(()=>landMesh(820,412,0,-254,2.25,northHeight),[]);
  const east = useMemo(()=>landMesh(335,144,215.5,24,1.8,eastHeight),[]);
  const forest = useMemo(plantForest,[]);
  return (
    <group name="山林" userData={beforeCut}>
      <mesh geometry={north} receiveShadow>
        <meshStandardMaterial vertexColors map={tex.rock} roughness={.96} onBeforeCompile={projectCliffs} />
      </mesh>
      <mesh geometry={east} receiveShadow>
        <meshStandardMaterial vertexColors map={tex.rock} roughness={.93} />
      </mesh>
      <StreetDetail x={0} z={-210} mirror={185}><Trees type="pine" trees={forest.north} /></StreetDetail>
      <StreetDetail x={206} z={24} mirror={172}><Trees type="pine" trees={forest.east} /></StreetDetail>
      <Trees type="palm" trees={forest.palms} />
    </group>
  );
});

export const IslandTerrain = memo(function IslandTerrain({ island }: { island: Island }) {
  const tex = useCityTextures();
  const terrain = useMemo(()=>landMesh(island.r*2.65,island.r*2.65,0,0,1,
    (x,z)=>islandHeight(island,x+island.x,z+island.z),true),[island]);
  const {trees, palms, stones} = useMemo(()=>{
    const rand = randomStream(island.x*211);
    const trees:Tree[] = [], palms:Tree[] = [], stones:XYZ[] = [];
    for(let i=0; i<61; i++) {
      const t = rand()*Math.PI*2, r = (.23+rand()*.68)*island.r;
      const x = Math.cos(t)*r, z=Math.sin(t)*r;
      const y = islandHeight(island,x+island.x,z+island.z);
      if (r>island.r*.78) stones.push([x,y-.26,z]);
      else if (Math.abs(x)>4 && (island.x!==6 || Math.hypot(x,z-7)>7)) {
        (i%4===0 ? palms : trees).push([x,y-.12,z,.65+rand()*.74]);
      }
    }
    return {trees,palms,stones};
  },[island]);
  return (
    <group>
      <mesh geometry={terrain} receiveShadow>
        <meshStandardMaterial map={tex.sand} normalMap={tex.sandNormal} vertexColors roughness={.96}/>
      </mesh>
      <Trees trees={trees} type="oak" />
      <Trees trees={palms} type="palm" />
      {stones.map(([x,y,z],i)=>(
        <mesh key={i} position={[x,y,z]} rotation={[x,.8,z]} scale={[1.2+i%3,.72+i%2,1.24]}>
          <dodecahedronGeometry args={[1,0]} />
          <meshStandardMaterial map={tex.rock} color="#b2b1ac" flatShading />
        </mesh>
      ))}
    </group>
  );
});
