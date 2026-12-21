import {describe, expect, it} from "vitest";
import {DoubleSide, Mesh, MeshBasicMaterial, Raycaster, Vector3} from "three";
import {automobile} from "../src/scene/FleetDisplay";
import {vessel} from "../src/scene/anime/BlueWater";
import {Forms, Swatch} from "../src/scene/anime/forms";
import {sculpt} from "../src/scene/anime/head";
import {tree} from "../src/scene/anime/architecture";
import {uplands} from "../src/scene/anime/shore";

const material = new MeshBasicMaterial({side: DoubleSide});
function surface(geometry, origin, direction) {
  const ray = new Raycaster(new Vector3(...origin), new Vector3(...direction));
  return ray.intersectObject(new Mesh(geometry, material), false)[0];
}

describe("geometry visible from street level and the coast", () => {
  it("keeps hair outside a broad skull from the temple to the crown", () => {
    for (const far of [false, true]) {
      const geo = sculpt(4, "none", far, 8);
      for (const y of [.175, .187, .195, .202, .209]) {
        for (const sign of [-1, 1]) {
          const hit = surface(geo, [sign, y, .023], [-sign, 0, 0]);
          expect(geo.attributes.paint.getW(hit.face.a), "hair at y=" + y).toBe(3);
        }
      }
    }
  });

  it("fits every painted door to the roof and both bumpers", () => {
    for (let type = 0; type < 4; type++) {
      const geo = automobile(type);
      const vertices = geo.attributes.position;
      const paint = geo.attributes.paint;
      for (let i = 0; i < vertices.count; i++) {
        if (paint.getW(i) !== Swatch.Mint + type) continue;
        expect(Math.abs(vertices.getZ(i))).toBeLessThan(2.16);
        expect(vertices.getY(i)).toBeGreaterThan(0);
      }
      for (const sign of [-1, 1]) {
        expect(surface(geo, [0,.52,sign*4], [0,0,-sign])).toBeDefined();
        const side = surface(geo, [sign*2,1.16,0], [-sign,0,0]);
        expect(geo.attributes.paint.getW(side.face.a)).toBe(Swatch.Mint + type);
        expect(Math.abs(side.point.x)).toBeLessThan(.875);
      }
      geo.dispose();
    }
  });

  it("closes the stern and carries the hull print around the bow", () => {
    for (const kind of [Swatch.Ferry, Swatch.Freighter]) {
      const g = new Forms();
      vessel(g, kind, 14);
      const geo = g.geometry();
      const hit = surface(geo, [0,.4,-15], [0,0,1]);
      expect(hit.point.z).toBeCloseTo(-7);
      const bow = surface(geo, [4,.6,6.5], [-1,0,0]);
      expect(bow.point.x).toBeLessThan(.75);
      expect(geo.attributes.paint.getW(bow.face.a)).toBe(kind);
      geo.dispose();
    }
  });

  it("samples both rendered triangles when planting on a steep hillside", () => {
    const terrain = new Forms();
    const ground = terrain.terrain(0, 0, 2, 2, 1, 1,
      (x, z) => x * z + x, () => [Swatch.Grass, 0xffffff]);
    const geo = terrain.geometry();
    for (const [x,z] of [[.3,.1],[1.9,1.3],[1,1],[.8,1.7]]) {
      const hit = surface(geo, [x,10,z], [0,-1,0]);
      expect(ground(x,z)).toBeCloseTo(hit.point.y, 5);
    }
    expect(ground(2,2)).toBe(6);
    geo.dispose();
  });

  it("anchors the painted trunk to its planted position on both mirrored variants", () => {
    for (const [kind, root] of [[Swatch.Palm,.30],[Swatch.Shade,.45],[Swatch.Pine,.51],[Swatch.Cherry,.49]]) {
      const orientations = new Set();
      for (const x of [-2,2]) {
        const g = new Forms();
        tree(g,kind,x,0,0,6);
        const geo = g.geometry();
        const {position,uv,normal} = geo.attributes;
        const base = Array.from({length:position.count},(_,i)=>i).filter(i=>uv.getY(i)===0);
        const left = base.find(i=>uv.getX(i)===0),right = base.find(i=>uv.getX(i)===1);
        expect(base.every(i=>normal.getY(i)===0)).toBe(true);
        expect(normal.array.some((n,i)=>i%3===1&&n>0)).toBe(true);
        orientations.add(left);
        expect(position.getX(left)*(1-root)+position.getX(right)*root).toBeCloseTo(x,5);
        geo.dispose();
      }
      expect(orientations.size).toBe(2);
    }
  });

  it("keeps the full width of rotating pines clear of the highway and observatory", () => {
    const land = new Forms(), plants = new Forms();
    uplands(land, plants);
    const terrain = land.geometry();
    // The former western cutoff at -269 left a hole below the walker.
    for (const x of [-355, -318, -280]) {
      expect(surface(terrain, [x,200,-116], [0,-1,0]).point.y).toBeCloseTo(.1);
    }
    terrain.dispose();
    const geo = plants.geometry();
    const {position, normal, paint, uv} = geo.attributes;
    let pines = 0;
    for (let i = 0; i < position.count; i++) {
      if (paint.getW(i) !== Swatch.Pine) continue;
      const radius = Math.hypot(normal.getX(i),normal.getY(i));
      const x = position.getX(i) - normal.getX(i), z = position.getZ(i);
      expect(Math.abs(x) - radius).toBeGreaterThan(5.25);
      expect(Math.hypot(x + 28, z + 172) - radius).toBeGreaterThan(8);
      if(uv.getX(i)===0&&uv.getY(i)===0)pines++;
    }
    expect(pines).toBeGreaterThan(600);
    geo.dispose();
  });
});
