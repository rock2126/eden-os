// See ASSETS.md for the CC0 source data and the matching post-process bakes.
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { NodeIO, Document } from "@gltf-transform/core";
import { ALL_EXTENSIONS, EXTTextureWebP } from "@gltf-transform/extensions";
import { prune, dedup, meshopt, simplifyPrimitive } from "@gltf-transform/functions";
import { MeshoptEncoder, MeshoptSimplifier } from "meshoptimizer-bake";
import fs from "node:fs";
import sharp from "sharp";
await Promise.all([MeshoptEncoder.ready, MeshoptSimplifier.ready]);
const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ "meshopt.encoder": MeshoptEncoder });
const dest = fileURLToPath(new URL("../public/tennis", import.meta.url));
const fit = fileURLToPath(new URL("./fit-tennis.py", import.meta.url));
fs.mkdirSync(dest, { recursive: true });
const work = fs.mkdtempSync(join(tmpdir(), "eden-kit-"));
const slots = [0, 1, 2, 3, 4, 5, 6];
async function atlas(inf, normal = false) {
  const layers = [];
  const scale = normal ? 0.375 : 0.625;
  for (const i of slots) {
    let [file, rect] = inf.images[i];
    if (normal) {
      if (![1, 2].includes(i)) continue;
      file = file.replace("_diffuse", "_normal");
      if (!fs.existsSync(file)) continue;
    }
    const [x, y, w, h] = rect.map((n) => n * scale);
    if (i === 1) {
      // Project the original crease maps into the two UV rows of the kit.
      const swatch = sharp(normal ? file : file.replace("_diffuse", "_ao")).removeAlpha();
      const input = await swatch
        .resize(w, Math.round(h * 0.476), { fit: "fill" })
        .png()
        .toBuffer();
      for (const row of [0.013, 0.516]) layers.push({ input, left: x, top: y + Math.round(h * row) });
      continue;
    }
    let image = sharp(file);
    if (!normal && i <= 2) image = image.removeAlpha();
    layers.push({ input: await image.resize(w, h, { fit: "fill" }).png().toBuffer(), left: x, top: y });
  }
  return await sharp({
    create: {
      width: 2048 * scale,
      height: 1536 * scale,
      channels: 4,
      background: normal ? "#8080ff" : { r: 0, g: 0, b: 0, alpha: 0 },
    },
  })
    .composite(layers)
    .webp({ quality: normal ? 79 : 89, alphaQuality: 89, effort: 4 })
    .toBuffer();
}
async function build(n) {
  const path = join(work, n) + "/";
  const info = JSON.parse(fs.readFileSync(path + "info.json"));
  const doc = new Document(),
    root = doc.getRoot(),
    scene = doc.createScene("Resident");
  root.getAsset().copyright = "CC0 1.0; EdenOS resident based on MakeHuman and MPFB CC0 system assets";
  doc.createExtension(EXTTextureWebP).setRequired(true);
  const buffer = doc.createBuffer();
  const acc = (type, arr) => doc.createAccessor().setType(type).setArray(arr).setBuffer(buffer);
  const load = (name, type = Float32Array) => {
    const b = fs.readFileSync(path + name);
    return new type(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength));
  };
  const bones = new Map(info.bones.map((b) => [b.name, { node: doc.createNode(b.name), pos: b.position }]));
  const skin = doc.createSkin(n);
  const bind = [];
  for (const b of info.bones) {
    const { node, pos } = bones.get(b.name),
      p = bones.get(b.parent);
    if (p) {
      p.node.addChild(node);
      node.setTranslation(pos.map((v, i) => v - p.pos[i]));
    } else {
      scene.addChild(node);
      skin.setSkeleton(node);
      node.setTranslation(pos);
    }
    skin.addJoint(node);
    bind.push(1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, -pos[0], -pos[1], -pos[2], 1);
  }
  skin.setInverseBindMatrices(acc("MAT4", new Float32Array(bind)));
  const tex = (name, data) =>
    doc.createTexture(name).setMimeType("image/webp").setImage(new Uint8Array(data));
  const [albedo, normals] = await Promise.all([atlas(info), atlas(info, true)]);
  const mat = doc
    .createMaterial(n)
    .setBaseColorTexture(tex("wardrobe", albedo))
    .setNormalTexture(tex("tailoring", normals))
    .setNormalScale(0.75)
    .setAlphaMode("MASK")
    .setAlphaCutoff(0.38)
    .setRoughnessFactor(0.72)
    .setMetallicFactor(0)
    .setDoubleSided(true);
  const prim = doc
    .createPrimitive()
    .setIndices(acc("SCALAR", load("idx", Uint32Array)))
    .setMaterial(mat);
  for (const [sem, type, name] of [
    ["POSITION", "VEC3", "pos"],
    ["NORMAL", "VEC3", "norms"],
    ["TEXCOORD_0", "VEC2", "uv"],
    ["JOINTS_0", "VEC4", "ids"],
    ["WEIGHTS_0", "VEC4", "inf"],
  ]) {
    prim.setAttribute(sem, acc(type, load(name, name === "ids" ? Uint16Array : Float32Array)));
  }
  prim.setAttribute("_KIT", acc("VEC4", load("kit", Uint8Array)).setNormalized(true));
  const low = prim.clone();
  simplifyPrimitive(low, { simplifier: MeshoptSimplifier, ratio: 0.11, error: 0.018, lockBorder: false });
  for (const [name, p] of [
    ["Citizen", prim],
    ["Distant", low],
  ]) {
    scene.addChild(doc.createNode(name).setMesh(doc.createMesh(name).addPrimitive(p)).setSkin(skin));
  }
  await doc.transform(
    prune(),
    dedup(),
    meshopt({
      encoder: MeshoptEncoder,
      level: "medium",
      quantizationVolume: "scene",
      quantizePosition: 15,
      quantizeNormal: 10,
      quantizeTexcoord: 14,
      quantizeWeight: 8,
    }),
  );
  const file = dest + "/" + n + ".glb";
  await io.write(file, doc);
  console.log(
    "saved",
    n,
    prim.getIndices().getCount() / 3,
    low.getIndices().getCount() / 3,
    albedo.length,
    normals.length,
    fs.statSync(file).size,
  );
}
try {
  execFileSync(process.env.PYTHON || "python3", [fit, work], { stdio: "inherit" });
  await Promise.all(["mei", "shawn"].map(build));
} finally {
  fs.rmSync(work, { recursive: true, force: true });
}
