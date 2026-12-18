# EdenOS surface and sky assets

These materials are local WebP derivatives of [Poly Haven CC0 assets](https://polyhaven.com/license). The renderer uses the upper hemispheres of the skies, encoded with c / (1 + c) in linear RGB, for visible skies and environment lighting. Surface maps use sRGB albedo, OpenGL normals and linear roughness.

| Files | Original | Contributors |
| --- | --- | --- |
| `asphalt` | [Asphalt 02](https://polyhaven.com/a/asphalt_02) | Rob Tuytel |
| `slabs` | [Concrete Pavement](https://polyhaven.com/a/concrete_pavement) | Charlotte Baglioni |
| `sand` | [Coast Sand 01](https://polyhaven.com/a/coast_sand_01) | Rob Tuytel |
| `stone` | [Rock Face 03](https://polyhaven.com/a/rock_face_03) | Dario Barresi, Rico Cilliers |
| `wood` | [Oak Wood Planks](https://polyhaven.com/a/oak_wood_planks) | Dimitrios Savva |
| `lawn` | [Grass Ground](https://polyhaven.com/a/grass_ground) | Charlotte Baglioni |
| `soil` | [Farm Soil](https://polyhaven.com/a/farm_soil) | Amal Kumar |
| `concrete` | [Concrete Slab Wall](https://polyhaven.com/a/concrete_slab_wall) | Dimitrios Savva |
| `dusk` | [Wasteland Clouds (Pure Sky)](https://polyhaven.com/a/wasteland_clouds_puresky) | Jarod Guest, Sergej Majboroda |
| `day` | [Kloofendal 48d Partly Cloudy (Pure Sky)](https://polyhaven.com/a/kloofendal_48d_partly_cloudy_puresky) | Greg Zaal, Jarod Guest |
| `rain` | [Kloofendal Overcast (Pure Sky)](https://polyhaven.com/a/kloofendal_overcast_puresky) | Greg Zaal |

`ripples.webp` is generated from a periodic sum of 280 directional waves. Red and green store signed slope components around 0.5. Blue stores a phase-shifted height signal for the foam.

## Residents

The 24 fully clothed adult characters in `public/residents/` are local derivatives of the [MakeHuman system assets](https://static.makehumancommunity.org/assets/assetpacks/makehuman_system_assets.html) and the base mesh, morph targets, skin weights and skeleton from [MPFB data](https://github.com/makehumancommunity/mpfb2/tree/232321450cb8f1090efb30dd70465c6749dc94d6/src/mpfb/data). See [MakeHuman asset packs](https://static.makehumancommunity.org/assets/assetpacks.html) and the [CC0 asset and export terms](https://static.makehumancommunity.org/about/license.html). Portraits are rendered from the same models.

Each file contains a fitted full mesh named `Citizen` and a reduced mesh named `Distant`. Both use one 52-bone skeleton with the same rest pose, metric scale and positive-Z forward direction. The single albedo atlas has skin and clothing in the top two thirds, with hair, footwear and eyes below. Fabric and footwear use a tangent-space normal atlas. The files use WebP and EXT_meshopt_compression and decode locally. Wardrobe color and gait are driven by the identity seed. Model filenames only identify assets.

### Appearance and playback

The public identifier `E02-0029` denotes generation 2 and citywide registration number 29. The Worker assigns the number before it creates a new resident and stores a versioned `traits.appearance` record with that resident. Existing profiles without the record keep their deterministic base look. Job changes have no effect on the geometry or wardrobe.

For new births the shared generator mixes both parents' appearance records with the new generation and registration number. The renderer aligns the parents' face meshes by UV and eye spacing, deforms the resident's own mesh, mixes the inherited skin atlases and applies clothing dyes. Siblings can choose the same base model. Their shape and materials can still differ. The city and family views use the same rig. These are adult-form digital citizens with no physical ageing simulation.

The walk cycle uses metres travelled, a two-link leg solver and a swinging foot that rolls off the toe. Hands follow the current activity. When a resident's portrait is needed, a small render target captures their actual rig and replaces the placeholder thumbnail. Outside the near field, each character switches to its reduced mesh.

### Checking the scene locally

Run `pnpm db:migrate:local` and `pnpm dev` from the repository root. D1 migrations `0006` and `0007` add the public registry and open careers. The local asset paths need no external decoder service. To test with a populated world, keep the API and WebSocket on the same origin through the Vite proxy.

Use **1–8** for camera presets, **V** for street level, **L** for labels and **H** for a clean view. Press **⌘K** or **Ctrl+K** and type a number to follow a resident. In **家族谱系**, select a descendant and switch between **全身合影** and **面容对照**. **同胞对照** appears when both parents have another child together. The table shows the hair and clothing dyes and the individual walking speed in metres per second. **城乡工坊 → 职业与日常** accepts a free-text occupation and optional service. An AI resident can decline an invitation.

`pnpm --filter @eden/web-3d test` checks the delivered rigs, inherited face deformation, paths, sight lines and road clearance. `pnpm --filter @eden/world-worker test` exercises the registry, inheritance, careers and service bookings. Use Node 22.13 or newer for the SQLite integration cases.

## Vehicles

Local derivatives of the CC0 vehicles from Tevy include [Family Sedan](https://tevy.dev/models/family-sedan), [Electric GT](https://tevy.dev/models/electric-gt), [SUV](https://tevy.dev/models/suv), [Hatchback](https://tevy.dev/models/hatchback), [Yellow Taxi](https://tevy.dev/models/yellow-taxi), [Pickup Truck](https://tevy.dev/models/pickup-truck) and [Farm Tractor](https://tevy.dev/models/farm-tractor).

The local GLBs preserve metric wheel pivots, bake occlusion and trim color into the geometry and store roughness, metalness and paint/lamp selection in `_FINISH`. The wheels rotate by distance, independently from steering and suspension. Texture data is encoded in WebP.

## Motion, faces and the coast

The data used in this project was obtained from mocap.cs.cmu.edu. The database was created with funding from NSF EIA-0196217.

The locomotion samples are derived from [CMU Graphics Lab](https://mocap.cs.cmu.edu/) trials 07_01, 07_05, 07_12, 16_47 and 16_45. The bake discards translation, fits periodic joint curves and retains phase information for contact IK. The shipped file contains derived curves. The original database files are not distributed. See `scripts/bake-locomotion.py`.

The face atlas in `public/materials/faces.webp` is baked from the same CC0 MakeHuman system skin assets used by the resident models. See `scripts/face-atlas.mjs` and `scripts/face-sources.json`.

Four adult beach visitors have a separate wardrobe and are excluded from the inheritance pool. See the [asset credits](public/visitors/credits.txt) for the original garments by Mindfront and punkduck, the applicable CC BY 4.0 or CC BY 3.0 licenses and details of the changes. Each GLB also carries its clothing attribution.
