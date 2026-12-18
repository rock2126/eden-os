"""Fit Eden's two adult tennis guests. Invoked by tennis.mjs with a fresh output directory."""

import json
import sys
from pathlib import Path

import numpy as np
from rig_source import (
    UV,
    F,
    assets,
    bones,
    ease,
    fit_body,
    fit_collar,
    fit_sleeves,
    indexed,
    part,
    rig,
    skeleton,
    weights_base,
)

output = Path(sys.argv[1])

# Name, skin, outfit, hairstyle, shoes, iris, scale, population blend, eyebrow style.
cast = [
    ("mei", "young_asian_female", "female_casualsuit02", "ponytail01", 5, "brown", 1.099, 0.882, 5),
    ("shawn", "young_asian_male", "male_casualsuit06", "short01", 5, "brown", 1.087, 0.892, 6),
]


def build(row):
    W = weights_base.copy()
    name, skin, coat, hair, shoe, eye, height, blend, brow = row
    rest = fit_body(skin, blend)
    # Square off the mandibular angle, widen the masseter and chin in
    # local cranial coordinates. Leave the sockets, ears and lips alone.
    centre = skeleton(rest)[bones.index("mixamorig:Head")]
    x, y, z = (rest - centre).T.copy()

    if name == "shawn":
        cheek = (
            np.exp(-(((y - 0.258) / 0.408) ** 2))
            * ease(0.207, 0.578, np.abs(x))
            * ease(-0.154, 0.37, z)
            * (1 - ease(0.876, 1.57, np.abs(x)))
        )
        chin = np.exp(-(((y + 0.042) / 0.228) ** 2)) * ease(0.761, 1.07, z)
        rest[:, 0] += np.sign(x) * (0.089 * cheek + 0.069 * chin * ease(0.037, 0.27, np.abs(x)))
        rest[:, 1] -= 0.084 * cheek + 0.017 * chin
        rest[:, 2] += 0.044 * cheek + 0.029 * chin
        body = ease(1.07, 3.28, rest[:, 1]) * (1 - ease(4.7, 5.86, rest[:, 1]))
        rest[:, 0] *= 1 + 0.037 * body
        rest[:, 2] += 0.038 * body
    else:
        rest[:, 0] *= 1 - 0.016 * ease(4.83, 5.36, rest[:, 1])
    sk = skeleton(rest)
    exclude = set()
    meshes = []
    pics = []
    extras = []
    for prefix, asset, size in [
        ("clothes", coat, [1024, 0, 1024, 1024]),
        ("clothes", f"shoes{shoe:02}", [1024, 1024, 512, 512]),
        ("eyes", "high-poly", [1536, 1024, 256, 256]),
        ("eyebrows", f"eyebrow{brow:03}", [1792, 1024, 256, 256]),
        ("eyelashes", "eyelashes01", [1536, 1280, 256, 256]),
        ("hair", hair, [0, 1024, 1024, 512]),
    ]:
        loc = Path(assets, prefix, asset, asset)
        parts = part(rest, loc, prefix != "clothes", exclude)
        pts, tex, face, inf = parts
        kit = np.zeros((len(pts), 4))
        if asset == "shoes05":
            # A rigid shoe and a deformable rib-knit cuff. The instep follows
            # the foot and the top edge follows the tibia, even on a deep lunge.
            sock = np.arange(len(pts)) >= 1306
            for sg, bn in [(1, "Left"), (-1, "Right")]:
                v = sock & (sg * pts[:, 0] > 0)
                joint = bones.index("mixamorig:" + bn + "Foot")
                foot = sk[joint]
                shin = bones.index("mixamorig:" + bn + "Leg")
                rise = pts[v, 1] - foot[1]
                strength = ease(-0.24, 0.521, rise)
                inf[v, :] = 0
                inf[v, joint] = 1 - strength
                inf[v, shin] = strength
                kit[v, 0] = 1
                kit[v, 3] = ease(-0.054, 1.348, rise)
                pts[v, 1] -= ease(0.43, 1.26, rise) * 0.063
                pts[v, 0] += 0.014 * sg * strength
                pts[v, 2] += (pts[v, 2] - foot[2]) * 0.068 * strength
        if asset == coat:
            parts, kit, cut = fit_collar(parts, kit, coat)
        if asset == coat:
            pts, tex, face, inf = parts
            if name == "shawn":
                cloth = (np.arange(len(pts)) >= 2822) & (np.arange(len(pts)) < 3708)
                # Cut above the kneecap, reskin the hem to the thigh and restore
                # the underlying lower leg geometry previously hidden by trousers.
                hem = -1.801
                keep = ~cloth[face[:, :, 0]].all(axis=1) | (pts[face[:, :, 0], 1].max(1) > hem + 0.113)
                face = face[keep]
                low = cloth & (pts[:, 1] < hem + 0.53)
                pts[low, 1] = np.maximum(pts[low, 1], hem + 0.015) + 0.039 * (
                    np.abs(pts[low, 0]) - 1.178
                )
                # Widen the trouser leg around the thigh after cropping the long legs.
                flare = ease(-0.64, hem + 0.16, pts[cloth, 1])
                pts[cloth, 0] += (pts[cloth, 0] - np.sign(pts[cloth, 0]) * 1.157) * 0.138 * flare
                pts[cloth, 2] += (pts[cloth, 2] - 0.226) * 0.187 * flare
                pts[low, 0] += np.sign(pts[low, 0]) * 0.019
                for sg, bn in [(1, "Left"), (-1, "Right")]:
                    region = low & (sg * pts[:, 0] > 0)
                    inf[region, :] = 0
                    inf[region, bones.index("mixamorig:" + bn + "UpLeg")] = 1
                exclude.difference_update(np.flatnonzero(rest[:, 1] < hem + 0.227))
            else:
                cloth = np.arange(len(pts)) < 1565
                # Flare the shorts slightly and move the hem below the hip joint.
                face = face[~((face[:, :, 0] >= 422) & (face[:, :, 0] <= 666)).all(axis=1)]
                lower = cloth & (pts[:, 1] < -0.68)
                slide = ease(-0.69, -1.765, pts[lower, 1])
                pts[lower, 1] -= 0.049 * slide
                pts[lower, 0] += np.sign(pts[lower, 0]) * 0.066 * slide
                pts[lower, 2] += (pts[lower, 2] - 0.18) * 0.057 * slide
            # Rib waistband and the line of stitching at the split hem.
            kit[cloth, 2] = (
                ease(-0.62, -0.398, pts[cloth, 1]) if name == "mei" else ease(0.09, 0.231, pts[cloth, 1])
            )
            if name == "mei":
                # Keep the shirt tucked into a raised elastic waistband.
                belt = cloth & (pts[:, 1] > -0.56)
                expand = ease(-0.56, -0.116, pts[belt, 1])
                pts[belt, 0] *= 1 + 0.147 * expand
                pts[belt, 2] += (pts[belt, 2] - 0.201) * 0.164 * expand
                pts[belt, 1] += 0.194 * expand
                pts[~cloth, 1] = np.where(pts[~cloth, 1] < 0.21, pts[~cloth, 1] + 0.145, pts[~cloth, 1])
            # Offset stress points along the surface at the shoulders, sleeve
            # openings, side seams and the rounded edge of the shorts.
            tri = pts[face[:, :, 0]]
            norm = np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0])
            normals = np.zeros_like(pts)
            for u in range(3):
                np.add.at(normals, face[:, u, 0], norm)
            normals /= np.maximum(1e-9, np.linalg.norm(normals, axis=1, keepdims=True))
            y0 = cut
            padding = 0.043 * ease(0.55, 0.83, np.abs(pts[:, 0])) * ease(y0 - 2.13, y0 - 1.36, pts[:, 1])
            padding += (
                0.048 * ease(1.21, 1.73, np.abs(pts[:, 0])) * ease(y0 - 2.51, y0 - 1.83, pts[:, 1])
            )
            padding += 0.027 * ease(-0.218, -1.04, pts[:, 1])
            pts += padding[:, None] * normals
            length = fit_sleeves(pts, face, inf, cloth, kit, sk, rest, W, exclude)
            # Seam allowance, measured on the skinning mesh in decimetres.
            # Below the sternum the hem can billow, while both the neck and
            # waistband are pinned. Keep the ends above the upper legs.
            warp = pts[:, 1]
            side = pts[:, 0]
            flex = (
                ease(-0.35, 0.74, warp) * ease(cut - 0.78, 2.39, warp) * ease(2.03, 1.42, np.abs(side))
            )
            slope = warp + 0.23 * side + 0.11 * np.sin(2.48 * side - 0.49 * warp)
            taper = ease(0.11, 1.09, np.abs(side))
            fold = (
                (0.026 * np.sin(12.61 * slope) + 0.012 * np.sin(25.22 * slope + 0.714))
                * flex
                * (0.23 + 0.71 * taper)
            )
            pleat = 6.71 * side + 2.03 * warp + 0.6 * np.sin(4.6 * side + 2.97 * warp)
            fold += 0.018 * np.sin(pleat) * flex
            fold += 0.026 * np.sin(13.01 * side - 1.36 * warp) * cloth * ease(0.29, -1.49, warp)
            pts += (fold + 0.012 * np.exp(-(((length - 0.11) / 0.14) ** 2)))[:, None] * normals
            kit[:, 3] = np.where(cloth, ease(0.09, -1.64, warp), flex)
            # Keep the two fabrics in separate UV rows. A procedural rib and
            # hem are projected in binding space by the match material.
            legTex = np.unique(face[cloth[face[:, 0, 0]], :, 1])
            tex[:, 1] = 0.511 + 0.476 * tex[:, 1]
            tex[legTex, 1] -= 0.503
            # The two patterns originally follow different thigh weights.
            # Share a waist anchor or glancing views during rotation can
            # expose alternating slivers of the two fabrics.
            anchor = np.zeros(len(bones))
            anchor[bones.index("mixamorig:Hips")] = 0.85
            anchor[bones.index("mixamorig:Spine")] = 0.15
            attach = ease(-0.714, -0.039, warp) * ease(1.076, 0.52, warp)
            inf = inf * (1 - attach[:, None]) + anchor * attach[:, None]
            if name == "mei":
                # Turn the shirt inside the band. Both surfaces follow
                # a fitted elliptical opening along its whole perimeter.
                zone = ease(0.847, 0.394, warp) * ease(-0.651, -0.073, warp)
                ring = np.column_stack((pts[:, 0] / 1.603, (pts[:, 2] - 0.191) / 1.108))
                gain = np.where(cloth, 0.987, 0.899 + 0.151 * ease(0.332, 0.529, warp))
                gain /= np.maximum(1.0e-5, np.linalg.norm(ring, axis=1))
                scale = 1 + zone * (gain - 1)
                pts[:, 0] *= scale
                pts[:, 2] = 0.191 + (pts[:, 2] - 0.191) * scale
                # Sew on a folded elastic band. Its upper edge rolls
                # inward and closes the opening against the jersey.
                rows = [
                    (-0.006, 1.023, 0.45),
                    (0.023, 1.033, 0.32),
                    (0.056, 1.026, 0.48),
                    (0.11, 1.023, 0.39),
                    (0.394, 1.019, 0.31),
                    (0.426, 1.023, 0.45),
                    (0.464, 1.015, 0.39),
                    (0.478, 0.991, 0.41),
                    (0.47, 0.925, 0.69),
                    (0.378, 0.882, 0.93),
                ]
                segments = 112
                u = np.arange(segments)
                t = 2 * np.pi * u / segments
                extra = []
                for j, (bottom, span, dark) in enumerate(rows):
                    radial = span + 0.006 * np.sin(41 * t) + 0.0045 * np.cos(23 * t)
                    strip = np.column_stack(
                        (
                            1.603 * radial * np.sin(t),
                            bottom + 0.049 * np.sin(t) ** 2 - 0.042 * np.cos(t) + 0.013 * np.cos(11 * t),
                            0.191 + 1.108 * radial * np.cos(t),
                        )
                    )
                    if j:
                        for k in u:
                            v = (k + 1) % segments
                            a = np.array([len(pts), len(tex)]) + k
                            b = a - k + v
                            extra.extend([[a - segments, b - segments, a], [b - segments, b, a]])
                    pts = np.vstack((pts, strip))
                    inf = np.vstack((inf, np.tile(anchor, (segments, 1))))
                    tex = np.vstack(
                        (
                            tex,
                            np.column_stack(
                                (0.195 + 0.11 * u / segments, np.full(segments, 0.16 + 0.003 * j))
                            ),
                        )
                    )
                    kit = np.vstack((kit, np.tile([1, 0, dark, 0], (segments, 1))))
                face = np.concatenate((face, np.array(extra)))
            parts = (pts, tex, face, inf)
        extras.append(
            kit[np.unique(face.reshape(-1, 2), axis=0)[:, 0]]
            if asset == coat
            else kit[np.unique(parts[2].reshape(-1, 2), axis=0)[:, 0]]
        )
        image = (
            loc.parent
            / next(
                (
                    line.split()[1]
                    for line in loc.with_suffix(".mhmat").read_text().splitlines()
                    if line.startswith("diffuseTexture ")
                ),
                asset + ".png",
            )
            if prefix != "eyes"
            else assets / ("eyes/materials/" + eye + "_eye.png")
        )
        pics.append([str(image), size])
        meshes.append(indexed(*parts, size))
    # Keep a continuous elastic skin under the crew neck. The collar
    # overlaps this lining even at maximum head rotation.
    # Remove faces hidden by the fitted clothes and shoes.
    faces = F[~np.isin(F[:, :, 0], list(exclude)).all(axis=1)]
    meshes.insert(0, indexed(rest, UV, faces, W, [0, 0, 1024, 1024]))
    pics.insert(0, [str(next(Path(assets, "skins", skin).glob("*.png"))), [0, 0, 1024, 1024]])
    extras.insert(0, np.zeros((len(meshes[0][0]), 4)))
    offset = 0
    indexes = []
    for m in meshes:
        indexes.append(m[-1] + offset)
        offset += len(m[0])
    pos, norms, uv, ids, influence = [np.concatenate(column) for column in list(zip(*meshes))[:-1]]
    inds = np.concatenate(indexes)
    origin = np.array(
        [sk[bones.index("mixamorig:Hips")][0], pos[:, 1].min(), sk[bones.index("mixamorig:Hips")][2]]
    )
    pos = (pos - origin) * 0.1 * height
    sk = (sk - origin) * 0.1 * height
    # Distribute forearm pronation over the radius/ulna. Four slices share
    # the same elbow pivot, so the wrist and finger IK chain is unmodified.
    anatomy = []
    for side in ["Right", "Left"]:
        arm = bones.index("mixamorig:" + side + "ForeArm")
        wrist = bones.index("mixamorig:" + side + "Hand")
        pivot = sk[arm]
        ray = sk[wrist] - pivot
        v = np.any((ids == arm) & (influence > 0), axis=1)
        turn = 3 * ease(0.119, 0.836, (pos[v] - pivot) @ ray / (ray @ ray))
        indices = []
        for k in range(3):
            indices.append(len(bones) + len(anatomy))
            anatomy.append(
                {
                    "name": side + "Radius" + str(k),
                    "parent": side + "ForeArm",
                    "position": pivot.tolist(),
                }
            )
        indices.append(arm)
        a = ids[v]
        w = influence[v]
        cols = len(indices)
        new = np.zeros((len(a), 4 + cols))
        pre = np.zeros_like(new, dtype="i4")
        pre[:, :4] = a
        new[:, :4] = w * (a != arm)
        weights = np.sum(w * (a == arm), 1)
        for k, q in enumerate(indices):
            pre[:, 4 + k] = q
            new[:, 4 + k] = weights * np.maximum(0.0, 1 - np.abs(turn - k))
        where = np.argsort(-new, axis=1)[:, :4]
        ids[v] = np.take_along_axis(pre, where, axis=1)
        ss = np.take_along_axis(new, where, axis=1)
        influence[v] = ss / ss.sum(1, keepdims=True)
    print(name, len(pos), len(inds) // 3, pos[:, 1].max().round(3), len(faces))
    out = output / name
    out.mkdir(exist_ok=True, parents=True)
    att = np.concatenate(extras)
    assert len(att) == len(pos)
    (np.clip(att, 0, 1) * 255).round().astype("u1").tofile(out / "kit")
    for field, arr, dtype in [
        ("pos", pos, "f4"),
        ("norms", norms, "f4"),
        ("uv", uv, "f4"),
        ("ids", ids, "u2"),
        ("inf", influence, "f4"),
        ("idx", inds, "u4"),
    ]:
        arr.astype(dtype).tofile(out / field)
    info = {
        "images": pics,
        "bones": [
            {
                "name": b[10:],
                "parent": rig[b]["parent"][10:] if rig[b]["parent"] else None,
                "position": p.tolist(),
            }
            for b, p in zip(bones, sk)
        ],
    }
    info["bones"] += anatomy
    (out / "info.json").write_text(json.dumps(info))


for model in cast:
    build(model)
