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

### Detail textures

The paired local atlases `details.webp` and `details-nr.webp` hold colour variation, OpenGL normals and roughness. The shader samples the tiles in object metres so the grain stays attached to moving boats. `dunes` and `wash` each have a separate normal map on the beach.

| Tile or file | Poly Haven original | Contributors |
| --- | --- | --- |
| 0 | [Weathered Brown Planks](https://polyhaven.com/a/weathered_brown_planks) | Dimitrios Savva, Rico Cilliers |
| 1 | [European Walnut Veneer 04](https://polyhaven.com/a/european_walnut_veneer_04) | Jenelle van Heerden |
| 2 | [Concrete Wall 006](https://polyhaven.com/a/concrete_wall_006) | Dario Barresi, Charlotte Baglioni |
| 3 | [Grey Plaster 02](https://polyhaven.com/a/grey_plaster_02) | Rob Tuytel |
| 4 | [Marble 01](https://polyhaven.com/a/marble_01) | Rob Tuytel |
| 5 | [Metal Plate 02](https://polyhaven.com/a/metal_plate_02) | Rob Tuytel |
| 6 | [Rusty Painted Metal](https://polyhaven.com/a/rusty_painted_metal) | Amal Kumar |
| 7 | [Palm Tree Bark](https://polyhaven.com/a/palm_tree_bark) | Dimitrios Savva, Rico Cilliers |
| 8 | [White Plaster 02](https://polyhaven.com/a/white_plaster_02) | Rob Tuytel |
| 9 | [Terry Cloth](https://polyhaven.com/a/terry_cloth) | colormass, Rico Cilliers |
| 10 | [Brown Leather](https://polyhaven.com/a/brown_leather) | Rob Tuytel |
| 11 | [Brick Wall 005](https://polyhaven.com/a/brick_wall_005) | Dario Barresi, Dimitrios Savva |
| 12 | [Granite Tile 02](https://polyhaven.com/a/granite_tile_02) | Charlotte Baglioni |
| 13 | [Seaside Rock](https://polyhaven.com/a/seaside_rock) | Dimitrios Savva |
| 14 | [Palm Bark](https://polyhaven.com/a/palm_bark) | Charlotte Baglioni |
| 15 | [Oak Wood Planks](https://polyhaven.com/a/oak_wood_planks) | Dimitrios Savva |
| dunes | [Dense Sand](https://polyhaven.com/a/dense_sand) | Dimitrios Savva |
| wash | [Damp Beach Sand](https://polyhaven.com/a/damp_beach_sand) | Dimitrios Savva |

To rebuild these maps, supply the 1K JPGs as `ID_Diffuse.jpg`, `ID_nor_gl.jpg` and `ID_Rough.jpg` in one folder, then run `node scripts/surfaces.mjs /path/to/textures` in `apps/web-3d`. The sand sets need only diffuse and normal. Run `node scripts/fronds.mjs` and `node scripts/sprigs.mjs` to draw the original palm leaflets, broadleaf branches and flowers. No source images have to be fetched at runtime.

### Tower glazing

`interiors.webp` is an original AI-generated atlas of nine empty rooms, each 418 × 418 pixels. Upper floors project the view ray into a recessed box behind a pair of panes. The main towers also test reflected rays against the nearby building envelopes. Those reflections approximate the silhouettes and window lights. The accessible hotel lobbies, furnished suites and public rooms use separate 3D geometry.

## Residents

The 24 fully clothed adult characters in `public/residents/` are local derivatives of the [MakeHuman system assets](https://static.makehumancommunity.org/assets/assetpacks/makehuman_system_assets.html) and the base mesh, morph targets, skin weights and skeleton from [MPFB data](https://github.com/makehumancommunity/mpfb2/tree/232321450cb8f1090efb30dd70465c6749dc94d6/src/mpfb/data). See [MakeHuman asset packs](https://static.makehumancommunity.org/assets/assetpacks.html) and the [CC0 asset and export terms](https://static.makehumancommunity.org/about/license.html). Portraits are rendered from the same models.

Each file contains a fitted full mesh named `Citizen` and a reduced mesh named `Distant`. Both use one 52-bone skeleton with the same rest pose, metric scale and positive-Z forward direction. The single albedo atlas has skin and clothing in the top two thirds, with hair, footwear and eyes below. Fabric and footwear use a tangent-space normal atlas. The files use WebP and EXT_meshopt_compression and decode locally. Wardrobe color and gait are driven by the identity seed. Model filenames only identify assets.

### Appearance and playback

The public identifier `E02-0029` denotes generation 2 and citywide registration number 29. The Worker assigns the number before it creates a new resident and stores a versioned `traits.appearance` record with that resident. Existing profiles without the record keep their deterministic base look. Job changes have no effect on the geometry or wardrobe.

For new births the shared generator mixes both parents' appearance records with the new generation and registration number. The renderer aligns the parents' face meshes by UV and eye spacing, deforms the resident's own mesh, mixes the inherited skin atlases and applies clothing dyes. Siblings can choose the same base model. Their shape and materials can still differ. The city and family views use the same rig. These are adult-form digital citizens with no physical ageing simulation.

The walk cycle uses metres travelled, a two-link leg solver and a swinging foot that rolls off the toe. Hands follow the current activity. If the saved portrait differs from a resident's appearance, a small render target captures the current rig and replaces the placeholder thumbnail. Outside the near field, each character switches to its reduced mesh.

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

### Resident materials and portraits

The first two rows of `public/materials/textile.webp` store four woven or knit surfaces. The next four rows contain eight original three-ink designs from `scripts/prints.mjs`. Both are built with `node scripts/weave.mjs`. Each resident's appearance seed determines the print, size and dyes on casual tops. The rig adjusts sleeve and collar binding at load time. The shader reads arm, knee and spine angles after posing to shade local compression folds and ease a loose hem over a raised leg. The folds use a surface gradient and a limited hem adjustment, without a cloth solver.

The first seven original AI-generated reference sheets in `scripts/materials/skin-studio-*.png` show 28 fictional adults. Sheet 7 adds the two athletes. The offline baker registers brows, nose, lip contours and skin detail to the CC0 MakeHuman maps in `scripts/face-sources.json`. It removes the eye openings from the texture. The live eye meshes, lid fringe and jaw respond to gaze, blinking, speech and the position of a cup. The fitted dental arch and skin and cloth relief are procedural. No reference sheet is fetched by the application.

To rebuild from `apps/web-3d`, set `MH_ASSETS` to the local MakeHuman assets folder containing `hair`, `skins` and `clothes`. Run these after fitting the GLBs. Rebuilding the face atlas regenerates the individual tiles before packing the lower-resolution copy.

```sh
node scripts/face-atlas.mjs "$MH_ASSETS"
node scripts/wardrobe.mjs "$MH_ASSETS"
node scripts/groom.mjs "$MH_ASSETS"
node scripts/bake-shelter.mjs
node scripts/comb.mjs
node scripts/dermis.mjs
node scripts/weave.mjs
```

`bake-shelter.mjs` casts short and long rays against the fitted body and outfit, accounting for the cutouts in hair cards. It packs ambient exposure, optical transmission, creases and sky occlusion into the normalized `_SHELTER` attribute of both meshes. `comb.mjs` follows the measured strand directions over the fitted head and stores nine signed 16-bit XYZ knots per guide. Both commands accept optional model names. The camera requests close-range material maps only as it approaches. Base portrait files and their appearance hashes in `src/residentCards.json` come from the same WebGL rigs. A different appearance is rendered on demand.

Four adult beach visitors have a separate wardrobe and are excluded from the inheritance pool. See the [asset credits](public/visitors/credits.txt) for the original garments by Mindfront and punkduck, the applicable CC BY 4.0 or CC BY 3.0 licenses and details of the changes. Each GLB also carries its clothing attribution.

### West Bay tennis

Mei and Shawn in `public/tennis` are adult guest athletes with separate rigs. They do not take up slots in the resident registry. Both use the MakeHuman and MPFB CC0 sources linked above. Mei wears a fitted adaptation of `female_casualsuit02`, with `ponytail01` and a generated cap. Shawn wears a recut `male_casualsuit06` with `short01`. Both use `shoes05`. The jaw shapes, waist, collar, cuffs, crew socks, wrist twist bones and garment weights are fitted offline. The renderer uses each outfit's geodesic edge distances for the binding tape and stitches.

To rebuild, set `MPFB_DATA` to the MPFB checkout's `src/mpfb/data` directory at the revision above. Set `MH_ASSETS` to the extracted system assets directory. Use Python 3 with NumPy (tested with Python 3.11 and NumPy 2.4.6). The optional `PYTHON` environment variable selects the interpreter. In `apps/web-3d` run

```sh
node scripts/tennis.mjs
node scripts/bake-shelter.mjs mei shawn
node scripts/comb.mjs mei shawn
node scripts/studio.mjs "$MH_ASSETS" 7
```

The hard court uses the dimensions in [ITF Rules of Tennis](https://www.itftennis.com/media/7221/2026-rules-of-tennis-english.pdf). The scene builds the net, fences, seats, ball, strings, grips and lights in metres. Stroke curves in `src/scene/tennis/strokes.ts` were authored for this drill. The landing point, speed, rebound, footwork and contact frames share a clock. The balls are scripted for practice. There is no competitive scoring. Court sound is synthesized locally on request.

To watch, use 观景 → 西湾网球 or open `/?view=tennis`. The automatic camera follows the rallies and the changeover. The other three buttons hold a wide view or follow a player. Use H to hide the interface and Escape to leave the tour.

## Second outfits and close shots

Each file under `public/materials/wardrobe/fit` describes the difference between the corresponding resident mesh and a fitted crew neck with trousers. The patterns start from the CC0 MakeHuman `female_casualsuit01` or `male_casualsuit06`. The fitter cuts the sleeves and hem, shapes the neckline and trousers, restores visible arms and computes occlusion on the new cuffs and wrists. The client keeps the head, hair, hands, skeleton and expressions. Knit colour, ribbing and seams use the fabric shader. The renderer fetches a particular fit only at close range.

Use the same paths and Python environment as the tennis fitter. After baking the resident GLBs and their shelter attribute run `node scripts/second-cut.mjs`. Regenerate these files whenever the source geometry or vertex order changes. Run `pnpm test` to check mesh compatibility, pillow contact and portrait framing.

Select a resident, then use 人物特写 to follow the eye line. In a bedroom the camera favours the open side of the bed, and the pillow mesh uses the same compressed profile as the head support solver.
