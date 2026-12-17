import * as THREE from "three";

export interface CityTexturePack {
  asphalt: THREE.CanvasTexture;
  asphaltNormal: THREE.CanvasTexture;
  sidewalk: THREE.CanvasTexture;
  sidewalkNormal: THREE.CanvasTexture;
  grass: THREE.CanvasTexture;
  grassNormal: THREE.CanvasTexture;
  windowsCyan: THREE.CanvasTexture;
  windowsPink: THREE.CanvasTexture;
  windowsAmber: THREE.CanvasTexture;
  windowRoughness: THREE.CanvasTexture;
  windowNormal: THREE.CanvasTexture;
  sand: THREE.CanvasTexture;
  sandNormal: THREE.CanvasTexture;
  woodFloor: THREE.CanvasTexture;
  woodNormal: THREE.CanvasTexture;
  concreteWall: THREE.CanvasTexture;
  concreteNormal: THREE.CanvasTexture;
}

let cachedPack: CityTexturePack | null = null;

/**
 * Generates a real Tangent-Space PBR Normal Map from a grayscale height canvas using a 3x3 Sobel kernel.
 */
function buildNormalMapFromHeight(
  heightCanvas: HTMLCanvasElement,
  strength = 2.2,
  repeatX = 1,
  repeatY = 1
): THREE.CanvasTexture {
  const w = heightCanvas.width;
  const h = heightCanvas.height;
  const srcCtx = heightCanvas.getContext("2d")!;
  const src = srcCtx.getImageData(0, 0, w, h).data;

  const outCanvas = document.createElement("canvas");
  outCanvas.width = w;
  outCanvas.height = h;
  const outCtx = outCanvas.getContext("2d")!;
  const outImg = outCtx.createImageData(w, h);
  const dst = outImg.data;

  const sample = (x: number, y: number) => {
    const cx = ((x % w) + w) % w;
    const cy = ((y % h) + h) % h;
    return src[(cy * w + cx) * 4] / 255;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const tl = sample(x - 1, y - 1);
      const t = sample(x, y - 1);
      const tr = sample(x + 1, y - 1);
      const l = sample(x - 1, y);
      const r = sample(x + 1, y);
      const bl = sample(x - 1, y + 1);
      const b = sample(x, y + 1);
      const br = sample(x + 1, y + 1);

      const dX = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
      const dY = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;
      const dZ = 1.0;
      const invLen = 1 / Math.sqrt(dX * dX + dY * dY + dZ * dZ);

      const idx = (y * w + x) * 4;
      dst[idx] = Math.round(((-dX * invLen) * 0.5 + 0.5) * 255);
      dst[idx + 1] = Math.round(((-dY * invLen) * 0.5 + 0.5) * 255);
      dst[idx + 2] = Math.round(((dZ * invLen) * 0.5 + 0.5) * 255);
      dst[idx + 3] = 255;
    }
  }
  outCtx.putImageData(outImg, 0, 0);

  const tex = new THREE.CanvasTexture(outCanvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = 8;
  return tex;
}

function createAsphaltPair(): { map: THREE.CanvasTexture; normal: THREE.CanvasTexture } {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext("2d")!;

  const hCanvas = document.createElement("canvas");
  hCanvas.width = 256;
  hCanvas.height = 256;
  const hCtx = hCanvas.getContext("2d")!;
  hCtx.fillStyle = "#808080";
  hCtx.fillRect(0, 0, 256, 256);

  ctx.fillStyle = "#161a24";
  ctx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 16000; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const v = 18 + Math.floor(Math.random() * 24);
    ctx.fillStyle = `rgb(${v},${v + 2},${v + 6})`;
    ctx.fillRect(x, y, 2, 2);

    if (i < 7000) {
      const hv = 100 + Math.floor(Math.random() * 55);
      hCtx.fillStyle = `rgb(${hv},${hv},${hv})`;
      hCtx.fillRect(x * 0.5, y * 0.5, 2, 2);
    }
  }

  // Subtle tire wear tracks
  ctx.fillStyle = "rgba(0, 0, 0, 0.16)";
  ctx.fillRect(72, 0, 52, 512);
  ctx.fillRect(156, 0, 52, 512);
  ctx.fillRect(304, 0, 52, 512);
  ctx.fillRect(388, 0, 52, 512);

  // Double amber center divider
  ctx.fillStyle = "#eab308";
  ctx.fillRect(249, 0, 4, 512);
  ctx.fillRect(259, 0, 4, 512);

  // Crisp dashed white lane markings
  ctx.fillStyle = "rgba(241, 245, 249, 0.78)";
  for (let y = 16; y < 512; y += 64) {
    ctx.fillRect(126, y, 4, 30);
    ctx.fillRect(382, y, 4, 30);
  }

  // Raised concrete curbs on height & albedo
  ctx.fillStyle = "#334155";
  ctx.fillRect(0, 0, 14, 512);
  ctx.fillRect(498, 0, 14, 512);
  hCtx.fillStyle = "#f0f0f0";
  hCtx.fillRect(0, 0, 7, 256);
  hCtx.fillRect(249, 0, 7, 256);

  const map = new THREE.CanvasTexture(canvas);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 8;
  map.colorSpace = THREE.SRGBColorSpace;

  const normal = buildNormalMapFromHeight(hCanvas, 2.4, 1, 1);
  return { map, normal };
}

function createSidewalkPair(): { map: THREE.CanvasTexture; normal: THREE.CanvasTexture } {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext("2d")!;

  const hCanvas = document.createElement("canvas");
  hCanvas.width = 256;
  hCanvas.height = 256;
  const hCtx = hCanvas.getContext("2d")!;
  hCtx.fillStyle = "#c8c8c8";
  hCtx.fillRect(0, 0, 256, 256);

  ctx.fillStyle = "#222938";
  ctx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 8000; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const v = 30 + Math.floor(Math.random() * 16);
    ctx.fillStyle = `rgb(${v},${v + 5},${v + 14})`;
    ctx.fillRect(x, y, 2, 2);
    if (i < 4000) {
      const hv = 180 + Math.floor(Math.random() * 25);
      hCtx.fillStyle = `rgb(${hv},${hv},${hv})`;
      hCtx.fillRect(x * 0.5, y * 0.5, 2, 2);
    }
  }

  // Deep recessed tile grout lines in both albedo & heightmap
  ctx.strokeStyle = "rgba(71, 85, 105, 0.55)";
  ctx.lineWidth = 2;
  hCtx.strokeStyle = "#303030";
  hCtx.lineWidth = 2;
  for (let i = 0; i <= 512; i += 64) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 512);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(512, i);
    ctx.stroke();

    const hi = i * 0.5;
    hCtx.beginPath();
    hCtx.moveTo(hi, 0);
    hCtx.lineTo(hi, 256);
    hCtx.stroke();
    hCtx.beginPath();
    hCtx.moveTo(0, hi);
    hCtx.lineTo(256, hi);
    hCtx.stroke();
  }

  const map = new THREE.CanvasTexture(canvas);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(24, 24);
  map.anisotropy = 8;
  map.colorSpace = THREE.SRGBColorSpace;

  const normal = buildNormalMapFromHeight(hCanvas, 2.8, 24, 24);
  return { map, normal };
}

function createGrassPair(): { map: THREE.CanvasTexture; normal: THREE.CanvasTexture } {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext("2d")!;

  const hCanvas = document.createElement("canvas");
  hCanvas.width = 256;
  hCanvas.height = 256;
  const hCtx = hCanvas.getContext("2d")!;
  hCtx.fillStyle = "#707070";
  hCtx.fillRect(0, 0, 256, 256);

  ctx.fillStyle = "#166534";
  ctx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 14000; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const g = 90 + Math.floor(Math.random() * 52);
    const r = 18 + Math.floor(Math.random() * 34);
    const b = 34 + Math.floor(Math.random() * 24);
    ctx.fillStyle = `rgb(${r},${g},${b})`;
    ctx.fillRect(x, y, 3, 2);
    if (i < 5000) {
      const hv = 90 + Math.floor(Math.random() * 90);
      hCtx.fillStyle = `rgb(${hv},${hv},${hv})`;
      hCtx.fillRect(x * 0.5, y * 0.5, 2, 2);
    }
  }

  const map = new THREE.CanvasTexture(canvas);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(8, 8);
  map.anisotropy = 8;
  map.colorSpace = THREE.SRGBColorSpace;

  const normal = buildNormalMapFromHeight(hCanvas, 1.8, 8, 8);
  return { map, normal };
}

function createBuildingWindowTexture(accentA: string, accentB: string, seed: number): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 1024;
  const ctx = canvas.getContext("2d")!;

  const grad = ctx.createLinearGradient(0, 0, 0, 1024);
  grad.addColorStop(0, "#121c33");
  grad.addColorStop(0.55, "#0d1527");
  grad.addColorStop(1, "#080d1a");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 1024);

  const cols = 10;
  const rows = 28;
  const padX = 10;
  const padY = 10;
  const w = (512 - padX * (cols + 1)) / cols;
  const h = (1024 - padY * (rows + 1)) / rows;

  let rng = seed;
  const nextRand = () => {
    rng = (rng * 16807) % 2147483647;
    return (rng - 1) / 2147483646;
  };

  for (let r = 0; r < rows; r++) {
    const isMechFloor = r > 0 && r % 9 === 0;
    for (let c = 0; c < cols; c++) {
      const x = padX + c * (w + padX);
      const y = padY + r * (h + padY);
      if (isMechFloor) {
        ctx.fillStyle = "#0a101d";
        ctx.fillRect(x, y, w, h);
        continue;
      }
      const lit = nextRand();
      if (lit > 0.62) {
        const winGrad = ctx.createLinearGradient(x, y, x, y + h);
        const col = lit > 0.87 ? accentB : accentA;
        winGrad.addColorStop(0, col);
        winGrad.addColorStop(1, "#1e293b");
        ctx.fillStyle = winGrad;
        ctx.globalAlpha = 0.52 + nextRand() * 0.44;
      } else {
        ctx.fillStyle = "#17233b";
        ctx.globalAlpha = 0.92;
      }
      ctx.fillRect(x, y, w, h);
    }
  }
  ctx.globalAlpha = 1;

  ctx.fillStyle = "rgba(148, 163, 184, 0.2)";
  for (let r = 0; r < rows; r++) {
    ctx.fillRect(0, r * (h + padY) + 2, 512, 3);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createWindowRoughnessAndNormal(): { roughness: THREE.CanvasTexture; normal: THREE.CanvasTexture } {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext("2d")!;

  ctx.fillStyle = "#e0e0e0"; // raised matte structural mullions
  ctx.fillRect(0, 0, 256, 512);

  const cols = 10;
  const rows = 28;
  const padX = 5;
  const padY = 5;
  const w = (256 - padX * (cols + 1)) / cols;
  const h = (512 - padY * (rows + 1)) / rows;

  ctx.fillStyle = "#222222"; // recessed shiny glass panes
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      ctx.fillRect(padX + c * (w + padX), padY + r * (h + padY), w, h);
    }
  }

  const roughness = new THREE.CanvasTexture(canvas);
  roughness.wrapS = THREE.RepeatWrapping;
  roughness.wrapT = THREE.RepeatWrapping;

  const normal = buildNormalMapFromHeight(canvas, 3.2, 1, 1);
  return { roughness, normal };
}

function createSandPair(): { map: THREE.CanvasTexture; normal: THREE.CanvasTexture } {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext("2d")!;

  const hCanvas = document.createElement("canvas");
  hCanvas.width = 256;
  hCanvas.height = 256;
  const hCtx = hCanvas.getContext("2d")!;

  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0, "#d6b588");
  grad.addColorStop(0.7, "#c7a172");
  grad.addColorStop(1, "#9b7a52");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  // Subtle wind-carved sand ripples in heightmap
  for (let y = 0; y < 256; y++) {
    const wave = Math.round(128 + Math.sin(y * 0.45) * 28);
    hCtx.fillStyle = `rgb(${wave},${wave},${wave})`;
    hCtx.fillRect(0, y, 256, 1);
  }

  for (let i = 0; i < 10000; i++) {
    const v = Math.floor(Math.random() * 24);
    ctx.fillStyle = `rgba(${200 + v}, ${166 + v}, ${122 + v}, 0.55)`;
    ctx.fillRect(Math.random() * 512, Math.random() * 512, 2, 2);
  }

  const map = new THREE.CanvasTexture(canvas);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(16, 1);
  map.colorSpace = THREE.SRGBColorSpace;

  const normal = buildNormalMapFromHeight(hCanvas, 1.8, 16, 1);
  return { map, normal };
}

function createWoodPair(): { map: THREE.CanvasTexture; normal: THREE.CanvasTexture } {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext("2d")!;

  const hCanvas = document.createElement("canvas");
  hCanvas.width = 256;
  hCanvas.height = 256;
  const hCtx = hCanvas.getContext("2d")!;

  ctx.fillStyle = "#8a5a36";
  ctx.fillRect(0, 0, 256, 256);
  hCtx.fillStyle = "#c4c4c4";
  hCtx.fillRect(0, 0, 256, 256);

  const plankCount = 8;
  const plankH = 256 / plankCount;
  for (let i = 0; i < plankCount; i++) {
    const y = i * plankH;
    const tone = 118 + ((i * 19) % 34);
    ctx.fillStyle = `rgb(${tone}, ${Math.round(tone * 0.65)}, ${Math.round(tone * 0.38)})`;
    ctx.fillRect(0, y + 1, 256, plankH - 2);

    // Wood grain streaks
    ctx.fillStyle = "rgba(48, 26, 12, 0.16)";
    for (let g = 0; g < 6; g++) {
      ctx.fillRect(0, y + 4 + g * 4, 256, 1);
    }

    // Recessed plank seam in heightmap
    hCtx.fillStyle = "#242424";
    hCtx.fillRect(0, y, 256, 2);
    const jointX = (i * 97) % 220 + 16;
    hCtx.fillRect(jointX, y, 2, plankH);
    ctx.fillStyle = "rgba(35, 18, 8, 0.55)";
    ctx.fillRect(jointX, y, 2, plankH);
  }

  const map = new THREE.CanvasTexture(canvas);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(3, 3);
  map.anisotropy = 8;
  map.colorSpace = THREE.SRGBColorSpace;

  const normal = buildNormalMapFromHeight(hCanvas, 2.5, 3, 3);
  return { map, normal };
}

function createConcreteWallPair(): { map: THREE.CanvasTexture; normal: THREE.CanvasTexture } {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext("2d")!;

  const hCanvas = document.createElement("canvas");
  hCanvas.width = 256;
  hCanvas.height = 256;
  const hCtx = hCanvas.getContext("2d")!;

  ctx.fillStyle = "#293548";
  ctx.fillRect(0, 0, 256, 256);
  hCtx.fillStyle = "#b8b8b8";
  hCtx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 4000; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const v = 38 + Math.floor(Math.random() * 18);
    ctx.fillStyle = `rgb(${v},${v + 8},${v + 18})`;
    ctx.fillRect(x, y, 2, 2);
    const hv = 165 + Math.floor(Math.random() * 32);
    hCtx.fillStyle = `rgb(${hv},${hv},${hv})`;
    hCtx.fillRect(x, y, 2, 2);
  }

  // Architectural concrete formwork panels
  ctx.strokeStyle = "rgba(15, 23, 42, 0.5)";
  ctx.lineWidth = 2;
  hCtx.strokeStyle = "#363636";
  hCtx.lineWidth = 2;
  for (let i = 0; i <= 256; i += 64) {
    ctx.strokeRect(i, 0, 64, 128);
    ctx.strokeRect(i, 128, 64, 128);
    hCtx.strokeRect(i, 0, 64, 128);
    hCtx.strokeRect(i, 128, 64, 128);
  }

  const map = new THREE.CanvasTexture(canvas);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(2, 2);
  map.anisotropy = 8;
  map.colorSpace = THREE.SRGBColorSpace;

  const normal = buildNormalMapFromHeight(hCanvas, 2.2, 2, 2);
  return { map, normal };
}

export function getCityTextures(): CityTexturePack {
  if (cachedPack) return cachedPack;
  const asphalt = createAsphaltPair();
  const sidewalk = createSidewalkPair();
  const grass = createGrassPair();
  const sand = createSandPair();
  const winMaps = createWindowRoughnessAndNormal();
  const wood = createWoodPair();
  const concrete = createConcreteWallPair();

  cachedPack = {
    asphalt: asphalt.map,
    asphaltNormal: asphalt.normal,
    sidewalk: sidewalk.map,
    sidewalkNormal: sidewalk.normal,
    grass: grass.map,
    grassNormal: grass.normal,
    windowsCyan: createBuildingWindowTexture("#38bdf8", "#fef08a", 1337),
    windowsPink: createBuildingWindowTexture("#f472b6", "#fde68a", 4242),
    windowsAmber: createBuildingWindowTexture("#fbbf24", "#7dd3fc", 8888),
    windowRoughness: winMaps.roughness,
    windowNormal: winMaps.normal,
    sand: sand.map,
    sandNormal: sand.normal,
    woodFloor: wood.map,
    woodNormal: wood.normal,
    concreteWall: concrete.map,
    concreteNormal: concrete.normal,
  };
  return cachedPack;
}
