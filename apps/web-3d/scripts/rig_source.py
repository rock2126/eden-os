"""Shared MakeHuman fitting routines. See ASSETS.md for the CC0 inputs."""

import gzip
import json
import os
import re
from collections import defaultdict
from functools import lru_cache
from heapq import heappop, heappush
from pathlib import Path

import numpy as np

mpfb = Path(os.environ["MPFB_DATA"])
assets = Path(os.environ["MH_ASSETS"])


# Set up bind-pose vertices and joint pivots in metres. Source coordinates are Y-up, decimetres.
def obj(path):
    verts = []
    uvs = []
    groups = defaultdict(set)
    tris = []
    g = ""
    base = "base.obj" in str(path)
    for ln in path.read_text().splitlines():
        data = ln.split()
        if not data:
            continue
        if data[0] == "v":
            verts.append([float(x) for x in data[1:4]])
        elif data[0] == "vt":
            uvs.append([float(x) for x in data[1:3]])
        elif data[0] == "g":
            g = data[1]
        elif data[0] == "f":
            pairs = [tuple(int(q) - 1 for q in v.split("/")[:2]) for v in data[1:]]
            groups[g].update(p[0] for p in pairs)
            if base and g != "body":
                continue
            for i in range(2, len(pairs)):
                tris.append([pairs[0], pairs[i - 1], pairs[i]])
    return np.array(verts), np.array(uvs), groups, np.array(tris)


P, UV, groups, F = obj(mpfb / "3dobjs/base.obj")
rig = json.loads((mpfb / "rigs/standard/rig.mixamo.json").read_text())["bones"]
weights = json.loads((mpfb / "rigs/standard/weights.mixamo.json").read_text())["weights"]
bones = list(rig.keys())
weights_base = np.zeros((len(P), len(bones)))
for id, entries in weights.items():
    for i, w in entries:
        weights_base[i, bones.index(id)] = w


@lru_cache(None)
def target(name):
    f = Path(mpfb, "targets", "macrodetails", name + ".target.gz")
    if not gzip.decompress(f.read_bytes()).strip():
        return np.zeros_like(P)
    data = np.loadtxt(f)
    delta = np.zeros_like(P)
    delta[data[:, 0].astype(int)] = data[:, 1:]
    return delta


def skeleton(body):
    pos = []
    for bone in rig.values():
        h = bone["head"]
        if h["strategy"] == "CUBE":
            ids = list(groups[h["cube_name"]])
        else:
            ids = h["vertex_indices"]
        point = body[ids].mean(0)
        pos.append(point)
    return np.array(pos)


def part(body, path, fixed, exclude):
    lines = path.with_suffix(".mhclo").read_text().splitlines()
    scale = np.ones(3)
    refs = []
    ws = []
    offset = []
    state = "meta"
    for line in lines:
        s = line.strip().split()
        if not s or s[0].startswith("#"):
            continue
        if s[0] in ("x_scale", "y_scale", "z_scale"):
            ax = "xyz".index(s[0][0])
            scale[ax] = abs(body[int(s[1]), ax] - body[int(s[2]), ax]) / float(s[3])
            continue
        if s[0] in ("delete_verts", "verts", "weights"):
            state = s[0]
            continue
        if state == "verts" and s[0].isdigit():
            if len(s) == 1:
                refs.append([int(s[0])] * 3)
                ws.append([1, 0, 0])
                offset.append([0, 0, 0])
            else:
                refs.append(list(map(int, s[:3])))
                ws.append(list(map(float, s[3:6])))
                offset.append(list(map(float, s[6:9])))
        if state == "delete_verts" and s[0].isdigit():
            for a, b in re.findall(r"(\d+)(?:\s*-\s*(\d+))?", line):
                exclude.update(range(int(a), int(b or a) + 1))
    orig, uv, _, faces = obj(path.with_suffix(".obj"))
    assert len(orig) == len(refs), (path, len(orig), len(refs))
    points = np.einsum("ij,ijk->ik", np.array(ws), body[refs]) + scale * np.array(offset)
    if fixed:
        ww = np.zeros((len(refs), len(bones)))
        ww[:, bones.index("mixamorig:Head")] = 1
    else:
        ww = np.einsum("ij,ijk->ik", np.array(ws).clip(0, 1), weights_base[refs]).clip(0, 1)
        if "shoes" in str(path):
            # Keep soles rigid so the toes do not collapse on contact.
            ww.fill(0)
            ww[points[:, 0] > 0, bones.index("mixamorig:LeftFoot")] = 1
            ww[points[:, 0] <= 0, bones.index("mixamorig:RightFoot")] = 1
    return points, uv, faces, ww


def indexed(P, U, T, W, rect):
    # Smooth normals across UV seams before splitting by UV index.
    triangles = P[T[:, :, 0]]
    norms = np.cross(triangles[:, 1] - triangles[:, 0], triangles[:, 2] - triangles[:, 0])
    vertexnorm = np.zeros_like(P)
    for i in range(3):
        np.add.at(vertexnorm, T[:, i, 0], norms)
    vertexnorm /= np.maximum(np.linalg.norm(vertexnorm, axis=1, keepdims=True), 1e-9)
    pairs, inds = np.unique(T.reshape(-1, 2), axis=0, return_inverse=True)
    idx = pairs[:, 0]
    tex = U[pairs[:, 1]].clip(0, 1)
    tex[:, 1] = 1 - tex[:, 1]
    coords = (np.array(rect[:2]) + 1.5 + tex * (np.array(rect[2:]) - 3)) / [2048, 1536]
    inf = np.argsort(-W[idx], axis=1)[:, :4]
    sw = np.take_along_axis(W[idx], inf, axis=1)
    sw /= np.maximum(sw.sum(axis=1, keepdims=True), 0.000001)
    sw[sw.sum(axis=1) < 0.9, 0] = 1.0
    return P[idx], vertexnorm[idx], coords, inf, sw, inds.flatten()


def fit_body(skin, blend):
    age, origin, sex = skin.split("_")
    rest = P.copy()
    for stage, q in (
        [("young", 1)]
        if age == "young"
        else [("old", 1)]
        if age == "old"
        else [("young", 0.58), ("old", 0.42)]
    ):
        rest += q * (
            target(f"universal-{sex}-{stage}-averagemuscle-averageweight")
            + blend * target(f"{origin}-{sex}-{stage}")
            + (1 - blend) * target(f"{'asian' if origin == 'caucasian' else 'caucasian'}-{sex}-{stage}")
        )
    return rest


def ease(a, b, t):
    u = np.clip((t - a) / (b - a), 0, 1)
    return u * u * (3 - 2 * u)


def fit_collar(parts, kit, suit):
    pts, tex, face, inf = parts
    female = suit.startswith("female")
    # Preserve the original sewing pattern and smooth bind weights.
    # Keep a little breathing space on the shirt and between the layers.
    top = pts[:, 1].copy()
    ax = np.abs(pts[:, 0])
    mask = (
        np.arange(len(pts)) >= 1565
        if suit == "female_casualsuit02"
        else np.arange(len(pts)) < (1311 if female else 2822)
    )
    neck = (
        np.arange(2355, 2375)
        if suit == "female_casualsuit02"
        else (np.arange(790, 810) if female else np.arange(2670, 2710))
    )
    v = mask & (ax < 2.25)
    loose = ease(3.97, 2.09, top) * ease(-0.263, 0.374, top)
    hem = ease(0.693, 0.126, top)
    clear = (0.039 + (0.102 if female else 0.049) * loose + 0.022 * hem) * ease(2.22, 1.54, ax)
    # Shallow gravity folds and diagonal tension from the side seams.
    tension = 0.031 * np.sin(
        10.11 * top + 0.92 * np.sin(2.67 * pts[:, 0]) + 0.99 * pts[:, 0]
    ) + 0.016 * np.cos(15.6 * top - 3.22 * pts[:, 0] + 0.92 * np.sin(3.1 * pts[:, 0]))
    clear += tension * ease(0.034, 0.631, top) * ease(3.12, 1.146, top) * ease(2.07, 1.62, ax)
    pts[v, 0] += np.sign(pts[v, 0]) * clear[v] * ease(0.307, 1.15, ax[v])
    pts[v, 2] += np.sign(pts[v, 2] - 0.171) * clear[v] * ease(0.141, 0.62, np.abs(pts[v, 2] - 0.171))
    # A true rib collar, inset from the exterior neck loop, with a
    # turned-under inner lip for the open angles under the chin.
    cut = 4.379 if female else 5.492
    inset = ease(0.86, 0.52, ax) * ease(cut - 0.222, cut + 0.094, top)
    near = mask & (inset > 0.00001)
    collar = np.zeros((len(pts), len(bones)))
    collar[:, bones.index("mixamorig:Spine2")] = 0.61
    collar[:, bones.index("mixamorig:Neck")] = 0.39
    inf[near] = inf[near] * (1 - inset[near, None]) + collar[near] * inset[near, None]
    collarMask = mask & (ax < 1.95) & (top > cut - 0.405)
    pts[collarMask, 1] += (
        0.069 * ease(cut - 0.405, cut + 0.24, top[collarMask]) * ease(0.393, 0.881, ax[collarMask])
    )
    pts[neck, 1] += 0.079
    pts[neck, 0] *= 1.038
    pts[neck, 2] += (pts[neck, 2] - 0.19) * 0.069
    # Anchor the opening independently of the arms to stop a cross-body
    # backhand pulling the shirt through the neck.
    inf[neck] = collar[neck]
    kit[neck, 1] = 1
    ring = neck[np.argsort(np.arctan2(pts[neck, 0], pts[neck, 2] - 0.186))]
    prev = ring
    extra = []
    cols = np.arange(len(ring))
    for w, h in [
        (0.983, 0.045),
        (0.918, 0.072),
        (0.834, 0.069),
        (0.717, 0.033),
        (0.643, -0.065),
    ]:
        add = pts[ring].copy()
        add[:, 0] *= w
        add[:, 1] += h
        add[:, 2] = 0.181 + (add[:, 2] - 0.181) * w
        indices = cols + len(pts)
        q = np.arange(len(ring)) * 1.0 / len(ring)
        t = np.stack((0.072 + q * 0.213, np.full(len(q), 0.388 + h * 0.31)), 1)
        UVs = cols + len(tex)
        for j in cols:
            a, b = prev[j - 1], prev[j]
            c, d = indices[j - 1], indices[j]
            u, t1 = UVs[j - 1], UVs[j]
            extra.extend([[(a, u), (b, t1), (c, u)], [(b, t1), (d, t1), (c, u)]])
        pts = np.vstack((pts, add))
        tex = np.vstack((tex, t))
        inf = np.vstack((inf, inf[ring]))
        kit = np.vstack((kit, kit[ring]))
        prev = indices
    face = np.concatenate((face, np.array(extra)))
    return (pts, tex, face, inf), kit, cut


def fit_sleeves(pts, face, inf, cloth, kit, sk, rest, W, exclude):
    # Relax skinning weights geodesically on the garment. Nearest-skin
    # transfer alone can bind two sides of a single, short underarm edge
    # to the opposing torso and humerus when the arm is raised.
    first = face[:, :, 0].flatten()
    other = np.roll(face[:, :, 0], 1, axis=1).flatten()
    count = np.bincount(np.r_[first, other], minlength=len(pts))
    roots = inf / np.maximum(1e-6, np.sum(inf, axis=1, keepdims=True))
    smooth = roots.copy()
    region = (~cloth) & (kit[:, 1] < 0.5) & (np.abs(pts[:, 0]) > 1.065)
    for it in range(10):
        neighbour = np.zeros_like(inf)
        np.add.at(neighbour, first, smooth[other])
        np.add.at(neighbour, other, smooth[first])
        average = neighbour / np.maximum(1.0, count[:, None])
        smooth[region] = 0.768 * average[region] + 0.232 * smooth[region]
    inf[region] = smooth[region]
    # Distance to real openings, measured over the garment rather than
    # across the air gap to the opposite panel. Used for binding tape,
    # cover stitching and to pin the loose cloth next to the cut edge.
    edge = np.sort(np.stack((first, other), 1), axis=1)
    edges, n = np.unique(edge, axis=0, return_counts=True)
    adj = defaultdict(list)
    for start, stop in edges:
        distance = np.linalg.norm(pts[start] - pts[stop])
        adj[start].append((stop, distance))
        adj[stop].append((start, distance))
    length = np.full(len(pts), 1.1)
    queue = []
    for point in np.unique(edges[n == 1]):
        if cloth[point] and pts[point, 1] < -1.09 or not cloth[point] and abs(pts[point, 0]) > 1.95:
            length[point] = 0
            heappush(queue, (0, point))
    while queue:
        dist, v = heappop(queue)
        if dist > length[v]:
            continue
        for neighbor, segment in adj[v]:
            if dist + segment < length[neighbor]:
                length[neighbor] = dist + segment
                heappush(queue, (dist + segment, neighbor))
    kit[:, 0] = length / 1.1
    # Size each actual sleeve independently. Its turn-under is
    # a second, smaller ring. Bind both sides to the humerus as
    # the shoulder rises, without pulling the underarm with it.
    for sign, sideName in ((1, "Left"), (-1, "Right")):
        joint = bones.index("mixamorig:" + sideName + "Arm")
        axis = sk[bones.index("mixamorig:" + sideName + "ForeArm")] - sk[joint]
        axis /= np.linalg.norm(axis)

        def cylinder(points, axis=axis, joint=joint):
            offset = points - sk[joint]
            h = offset @ axis
            return h, offset - h[:, None] * axis

        sleeve = (~cloth) & (sign * pts[:, 0] > 1.86) & (length < 0.72)
        rim = sleeve & (length < 0.0001)
        h, radial = cylinder(pts)
        h0, body_radial = cylinder(rest)
        upper = (W[:, joint] > 0.278) & (np.linalg.norm(body_radial, axis=1) < 0.841)
        edge = h[rim].mean()
        near_rim = upper & (abs(h0 - edge) < 0.28)
        center = body_radial[near_rim].mean(0)
        radius = np.linalg.norm(body_radial[near_rim] - center, axis=1).max()
        u = radial[sleeve] - center
        r = np.linalg.norm(u, axis=1)
        # Avoid the cuff shrinking below the skin on the inside.
        allowance = radius + 0.046 + 0.057 * ease(0, 0.37, length[sleeve])
        weight = 1 - ease(0.246, 0.639, length[sleeve])
        pts[sleeve] += u * (np.maximum(0, allowance / r - 1) * weight)[:, None]
        inf[sleeve] *= 1 - weight[:, None]
        inf[sleeve, joint] += weight
        # Only remove triangles completely beneath the closed
        # sleeve. Keep a generous overlap at the rolled edge.
        beneath = upper & (h0 < edge - 0.17) & (h0 > -0.13)
        exclude.update(np.flatnonzero(beneath))
        show = upper & (h0 > edge - 0.41) & (h0 < edge + 0.47)
        strength = ease(edge + 0.47, edge + 0.07, h0[show])
        W[show] *= 1 - strength[:, None]
        W[show, joint] += strength
    return length
