# EdenOS · Star Bay

## Illustrated world

The shipped art is under [public/anime](public/anime). All WebP images in that directory were generated for this project with the built-in OpenAI imagegen tool. They are packed as local textures. No external image service, account or key is used by the running application.

| Sheets | Use |
| --- | --- |
| `arrival`, `coast-map`, `excursions` | Loading art, surveyed interactive chart and 12 location pictures |
| `summer`, `ranges`, `abyss`, `tide` | Panoramic sky, ridgeline, deep sea and moving water |
| `ground`, `facades`, `shops`, `rooms`, `court` | Roads, beaches, building elevations, interiors and tennis court |
| `groves`, `botany` | Tree silhouettes, flowers, fruit, crops and coral |
| `harbor`, `marine`, `mobility`, `wildlife` | Ships, articulated sea life, coastal birds and road transport |
| `portraits`, `neighbors`, `locks` | 32 portrait references, hair and the matching profile cards |
| `costume`, `wardrobe` | Cloth, everyday outfits, workwear and athletic kits |

The chart was illustrated independently of the simulation. Coordinates in `scene/anime/chart.ts` tie the bridge, canal, coastline and islands to the illustration. A leader line separates each control from the moving point it tracks. Selecting a point in the world and selecting it on the chart both use `scene/sights.ts`. The camera, IK, waves, expressions, traffic and schedules are computed at runtime.

Brand icons use the EdenOS SVG. The icon builder is `node scripts/generate-icons.mjs`. Interface controls use Lucide. Signs and live station or workstation text use local rendering so names and destinations remain legible.

## Rigs and motion

The seven GLBs contain skeletons and two levels of geometry. They contain no image or material data. The normal build consumes these checked-in assets directly. For optional re-import of fitted source rigs stored outside the public tree, run `node scripts/anime-rigs.mjs /path/to/source` from this directory. It requires the original source hierarchy with the two tennis athletes, four town rigs and adult beach rig. Use the same quantization volume for both levels to keep ankle positions continuous across a switch.

The body surfaces, joints and base weights are derivatives of the [MakeHuman system assets](https://static.makehumancommunity.org/assets/assetpacks/makehuman_system_assets.html) and [MPFB data](https://github.com/makehumancommunity/mpfb2/tree/232321450cb8f1090efb30dd70465c6749dc94d6/src/mpfb/data). See the [CC0 assets and export terms](https://static.makehumancommunity.org/about/license.html). The separate adult visitor `dune.glb` uses the Bandeau Bikini by punkduck, CC BY 3.0, with fitted, simplified and retextured geometry. See the [distributed credits](public/anime/credits.txt).

Mei and Shawn are adult guest athletes. The court dimensions follow the [ITF Rules of Tennis](https://www.itftennis.com/media/7221/2026-rules-of-tennis-english.pdf). Racket targets and the ball share one trajectory. Each ankle solver reads the outline of its actual shoe. The ancestry record, appearance seed and resident number select the portrait, jaw proportions and dyes for the other residents. Their career is chosen independently of the model.

The data used in this project was obtained from mocap.cs.cmu.edu. The database was created with funding from NSF EIA-0196217.

The locomotion samples are derived from [CMU Graphics Lab](https://mocap.cs.cmu.edu/) trials 07_01, 07_05, 07_12, 16_47 and 16_45. The bake discards translation, fits periodic joint curves and retains phase information for contact IK. The shipped file contains derived curves. The original database files are not distributed. See `scripts/bake-locomotion.py`.

## Local verification

Run `pnpm --filter @eden/web-3d test` for the asset inventory, body contact, gesture and scene tests. Build with `pnpm --filter @eden/web-3d build`. Physics props load on entering first person. The regular view renders the animated sea and city in a single WebGL canvas without a reflection pass or an effects composer.
