"""Bake a relaxed second cut for each anatomical template, in its own bind pose."""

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
    skeleton,
    weights_base,
)

# The proportions and the shoe last match the shipped rigs. Use the resident's
# existing head, hands, shoes and inherited skin, even when changing at work.
sizes = {
    "harbor": ("young_asian_male", 4, 1.025, 0.85),
    "journal": ("young_caucasian_female", 3, 1.013, 0.86),
    "broker": ("young_caucasian_male", 3, 1.04, 0.9),
    "artist": ("young_asian_female", 5, 1.03, 0.89),
    "courier": ("young_african_male", 5, 1.013, 0.81),
    "runner": ("young_african_female", 6, 1.047, 0.87),
    "architect": ("middleage_asian_male", 1, 1.03, 0.96),
    "designer": ("young_caucasian_female", 6, 1.018, 0.81),
    "maker": ("young_caucasian_male", 2, 1.02, 0.7),
    "student": ("young_asian_male", 5, 1.012, 0.69),
    "director": ("middleage_caucasian_female", 3, 1.06, 0.74),
    "writer": ("young_african_male", 1, 1.052, 0.73),
    "cove": ("middleage_african_female", 6, 1.005, 0.94),
    "pearl": ("middleage_asian_female", 3, 1.08, 0.86),
    "fern": ("young_asian_male", 1, 1.026, 0.95),
    "willow": ("young_african_female", 4, 1.03, 0.8),
    "bay": ("middleage_caucasian_male", 3, 0.998, 0.82),
    "ochre": ("young_caucasian_female", 5, 1.093, 0.63),
    "atlas": ("middleage_african_male", 3, 0.99, 0.9),
    "orchid": ("young_asian_female", 4, 1.05, 0.98),
    "lake": ("young_caucasian_male", 2, 0.985, 0.86),
    "iris": ("young_african_female", 3, 1.07, 0.71),
    "dawn": ("old_caucasian_female", 6, 1.074, 0.79),
    "timber": ("old_asian_male", 3, 1.014, 0.81),
}


def garment(label, size):
    skin, shoe, height, blend = size
    rest = fit_body(skin, blend)
    sk = skeleton(rest)
    weights = weights_base.copy()
    female = skin.endswith("female")
    suit = "female_casualsuit01" if female else "male_casualsuit06"
    exclude = set()
    shoe_name = f"shoes{shoe:02}"
    part(rest, assets / "clothes" / shoe_name / shoe_name, False, exclude)
    layers = part(rest, assets / "clothes" / suit / suit, False, exclude)
    edge = np.zeros((len(layers[0]), 4))
    (points, tex, face, bind), edge, _ = fit_collar(layers, edge, suit)
    pants = np.arange(len(points))
    pants = (pants >= (1311 if female else 2822)) & (pants < (2197 if female else 3708))
    fit_sleeves(points, face, bind, pants, edge, sk, rest, weights, exclude)

    # Redistribute cloth at the waist. The hems must rotate with the same
    # joint when the hip closes against a desk or the chest leans over a bed.
    x, y, z = points.T
    grip = ease(-0.49, 0.12, y) * ease(1.32, 0.51, y)
    anchor = np.zeros(len(bones))
    anchor[bones.index("mixamorig:Hips")] = 0.88
    anchor[bones.index("mixamorig:Spine")] = 0.12
    bind = bind * (1 - grip[:, None]) + grip[:, None] * anchor
    near = ease(1.51, 0.372, y) * ease(-0.5, 0.33, y)
    waist = 0.146 + 0.024 * np.sin(8 * x + 5 * y)
    stretch = near * np.where(pants, -0.064, waist)
    x += stretch * np.sign(x) * ease(0.415, 1.51, np.abs(x))
    z += stretch * np.sign(z - 0.17) * ease(0.06, 0.734, np.abs(z - 0.17))
    y[~pants] -= 0.247 * near[~pants]
    # Loose calves and shallow horizontal compression folds at the knees.
    for side in [-1, 1]:
        sel = pants & (x * side > 0.061)
        free = ease(-0.83, -3.36, y[sel])
        x[sel] += (x[sel] - side * (1.11 - 0.061 * y[sel])) * free * 0.188
        z[sel] += (z[sel] - 0.019) * free * 0.147 + 0.027 * np.sin(12 * y[sel] + 4 * x[sel]) * free
    # Encode the rib collar, cuff distance and fabric panel in the lamp
    # transmission channels unused by cloth. Crease occlusion is baked in JS.
    edge[:, 1] = np.where(pants, 0.0, 0.5 + 0.5 * edge[:, 1])
    corners = np.unique(face.reshape(-1, 2), axis=0)[:, 0]
    material = edge[corners, :2]
    cloth = indexed(points, tex, face, bind, [1024, 0, 1024, 1024])
    faces = F[~np.isin(F[:, :, 0], list(exclude)).all(axis=1)]
    skin_data = indexed(rest, UV, faces, weights, [0, 0, 1024, 1024])
    pos, norms, uv, ids, inf = [
        np.concatenate(items) for items in list(zip(skin_data, cloth, strict=True))[:-1]
    ]
    hip = sk[bones.index("mixamorig:Hips")]
    pos = (pos - hip) * 0.1 * height
    idx = np.r_[skin_data[-1], cloth[-1] + len(skin_data[0])]
    out = Path(sys.argv[1]) / label
    out.mkdir(parents=True, exist_ok=True)
    data = np.hstack((pos, norms, uv, ids, inf))
    assert np.isfinite(data).all()
    data.astype("<f4").tofile(out / "vertices")
    idx.astype("<u4").tofile(out / "indices")
    material.astype("<f4").tofile(out / "cloth")
    (out / "fit.json").write_text(
        json.dumps({"joints": [n[10:] for n in bones], "skinCount": len(skin_data[0]), "cut": suit})
    )


for label in sys.argv[2:] or sorted(sizes):
    garment(label, sizes[label])
