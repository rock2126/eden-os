import * as THREE from "three";

export interface CityTexturePack {
  asphalt: THREE.CanvasTexture;
  sidewalk: THREE.CanvasTexture;
  windowsCyan: THREE.CanvasTexture;
  windowsPink: THREE.CanvasTexture;
  windowsAmber: THREE.CanvasTexture;
  sand: THREE.CanvasTexture;
}

let cachedPack: CityTexturePack | null = null;

function createAsphaltTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext("2d")!;

  ctx.fillStyle = "#181c26";
  ctx.fillRect(0, 0, 512, 512);

  // Fine asphalt grain
  for (let i = 0; i < 14000; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const v = 20 + Math.floor(Math.random() * 28);
    ctx.fillStyle = `rgb(${v},${v + 2},${v + 7})`;
    ctx.fillRect(x, y, 2, 2);
  }

  // Center double yellow Miami road divider
  ctx.fillStyle = "#eab308";
  ctx.fillRect(250, 0, 4, 512);
  ctx.fillRect(258, 0, 4, 512);

  // Outer dashed lane stripes
  ctx.fillStyle = "rgba(226, 232, 240, 0.72)";
  for (let y = 16; y < 512; y += 64) {
    ctx.fillRect(128, y, 4, 32);
    ctx.fillRect(380, y, 4, 32);
  }

  // Subtle wet road curb highlights
  ctx.fillStyle = "rgba(56, 189, 248, 0.16)";
  ctx.fillRect(0, 0, 12, 512);
  ctx.fillRect(500, 0, 12, 512);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSidewalkTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext("2d")!;

  ctx.fillStyle = "#262d3d";
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = "#364156";
  ctx.lineWidth = 3;
  for (let i = 0; i <= 256; i += 64) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 256);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(256, i);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(22, 22);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createBuildingWindowTexture(accentA: string, accentB: string, seed: number): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext("2d")!;

  // Dark glass curtain wall base
  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0, "#10172b");
  grad.addColorStop(1, "#090d1a");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 512);

  const cols = 8;
  const rows = 20;
  const padX = 6;
  const padY = 7;
  const w = (256 - padX * (cols + 1)) / cols;
  const h = (512 - padY * (rows + 1)) / rows;

  let rng = seed;
  const nextRand = () => {
    rng = (rng * 16807) % 2147483647;
    return (rng - 1) / 2147483646;
  };

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x = padX + c * (w + padX);
      const y = padY + r * (h + padY);
      const lit = nextRand();
      if (lit > 0.58) {
        ctx.fillStyle = lit > 0.85 ? accentB : accentA;
        ctx.globalAlpha = 0.65 + nextRand() * 0.35;
      } else {
        ctx.fillStyle = "#1a2540";
        ctx.globalAlpha = 0.85;
      }
      ctx.fillRect(x, y, w, h);
    }
  }
  ctx.globalAlpha = 1;

  // Horizontal architectural mullions
  ctx.fillStyle = "rgba(148, 163, 184, 0.14)";
  for (let r = 0; r < rows; r += 4) {
    ctx.fillRect(0, r * (h + padY), 256, 3);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSandTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#c9a87c";
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 6000; i++) {
    const v = Math.floor(Math.random() * 22);
    ctx.fillStyle = `rgb(${192 + v}, ${158 + v}, ${114 + v})`;
    ctx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(16, 4);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function getCityTextures(): CityTexturePack {
  if (cachedPack) return cachedPack;
  cachedPack = {
    asphalt: createAsphaltTexture(),
    sidewalk: createSidewalkTexture(),
    windowsCyan: createBuildingWindowTexture("#38bdf8", "#fef08a", 1337),
    windowsPink: createBuildingWindowTexture("#f472b6", "#c084fc", 4242),
    windowsAmber: createBuildingWindowTexture("#fbbf24", "#38bdf8", 8888),
    sand: createSandTexture(),
  };
  return cachedPack;
}
