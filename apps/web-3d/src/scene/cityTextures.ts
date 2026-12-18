import { useMemo } from "react";
import { useLoader } from "@react-three/fiber";
import * as THREE from "three";

const names = [
  "asphalt", "asphalt-n", "asphalt-r", "slabs", "slabs-n", "slabs-r",
  "lawn", "lawn-n", "sand", "sand-n", "wood", "wood-n",
  "concrete", "concrete-n", "stone", "soil",
] as const;
const paths = names.map((name) => `/materials/${name}.webp`);

/** Shared local surface maps. Texture transforms are fixed here, never mutated by individual meshes. */
export function useCityTextures() {
  const maps = useLoader(THREE.TextureLoader, paths);
  return useMemo(() => {
    function tile(name: typeof names[number], x = 1, y = x) {
      const map = maps[names.indexOf(name)];
      map.wrapS = map.wrapT = THREE.RepeatWrapping;
      map.anisotropy = 8;
      map.colorSpace = name.includes("-") ? THREE.NoColorSpace : THREE.SRGBColorSpace;
      map.repeat.set(x, y);
      return map;
    }
    return {
      asphalt: tile("asphalt"), asphaltNormal: tile("asphalt-n"), asphaltRough: tile("asphalt-r"),
      sidewalk: tile("slabs"), sidewalkNormal: tile("slabs-n"), sidewalkRough: tile("slabs-r"),
      grass: tile("lawn", 5), grassNormal: tile("lawn-n", 5),
      sand: tile("sand"), sandNormal: tile("sand-n"),
      woodFloor: tile("wood", 2), woodNormal: tile("wood-n", 2),
      concreteWall: tile("concrete", 2), concreteNormal: tile("concrete-n", 2),
      rock: tile("stone"), soil: tile("soil"),
    };
  }, [maps]);
}
