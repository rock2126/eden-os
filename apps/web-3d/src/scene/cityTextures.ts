import * as THREE from "three";

export interface CityTexturePack {
  asphalt: THREE.CanvasTexture;
  sidewalk: THREE.CanvasTexture;
  grass: THREE.CanvasTexture;
  windowsCyan: THREE.CanvasTexture;
  windowsPink: THREE.CanvasTexture;
  windowsAmber: THREE.CanvasTexture;
  windowRoughness: THREE.CanvasTexture;
  sand: THREE.CanvasTexture;
}

let cachedPack: CityTexturePack | null = null;

function createAsphaltTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext("2d")!;

  ctx.fillStyle = "#161a24";
  ctx.fillRect(0, 0, 512, 512);

  // Realistic fine asphalt aggregate
  for (let i = 0; i < 18000; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const v = 18 + Math.floor(Math.random() * 24);
    ctx.fillStyle = `rgb(${v},${v + 2},${v + 6})`;
    ctx.fillRect(x, y, 2, 2);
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

  // Concrete road edge curbs
  ctx.fillStyle = "#334155";
  ctx.fillRect(0, 0, 14, 512);
  ctx.fillRect(498, 0, 14, 512);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSidewalkTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext("2d")!;

  ctx.fillStyle = "#222938";
  ctx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 9000; i++) {
    const v = 30 + Math.floor(Math.random() * 16);
    ctx.fillStyle = `rgb(${v},${v + 5},${v + 14})`;
    ctx.fillRect(Math.random() * 512, Math.random() * 512, 2, 2);
  }

  ctx.strokeStyle = "rgba(71, 85, 105, 0.55)";
  ctx.lineWidth = 2;
  for (let i = 0; i <= 512; i += 64) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 512);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(512, i);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(24, 24);
  tex.anisotropy = 8;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createGrassTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext("2d")!;

  ctx.fillStyle = "#166534";
  ctx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 16000; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const g = 90 + Math.floor(Math.random() * 52);
    const r = 18 + Math.floor(Math.random() * 34);
    const b = 34 + Math.floor(Math.random() * 24);
    ctx.fillStyle = `rgb(${r},${g},${b})`;
    ctx.fillRect(x, y, 3, 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(8, 8);
  tex.anisotropy = 8;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createBuildingWindowTexture(accentA: string, accentB: string, seed: number): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 1024;
  const ctx = canvas.getContext("2d")!;

  // Architectural dark tinted glass base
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
    // Occasional dark mechanical floor band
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

  // Metallic spandrel mullions every floor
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

/**
 * Companion PBR roughness map: glass panes are shiny (dark = low roughness 0.14),
 * structural mullions are matte (bright = high roughness 0.85).
 */
function createWindowRoughnessTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 1024;
  const ctx = canvas.getContext("2d")!;

  ctx.fillStyle = "#dcdcdc"; // matte frame
  ctx.fillRect(0, 0, 512, 1024);

  const cols = 10;
  const rows = 28;
  const padX = 10;
  const padY = 10;
  const w = (512 - padX * (cols + 1)) / cols;
  const h = (1024 - padY * (rows + 1)) / rows;

  ctx.fillStyle = "#242424"; // reflective glass panes
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      ctx.fillRect(padX + c * (w + padX), padY + r * (h + padY), w, h);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function createSandTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext("2d")!;

  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0, "#d6b588");
  grad.addColorStop(0.7, "#c7a172");
  grad.addColorStop(1, "#9b7a52"); // wet shoreline sand
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 12000; i++) {
    const v = Math.floor(Math.random() * 24);
    ctx.fillStyle = `rgba(${200 + v}, ${166 + v}, ${122 + v}, 0.55)`;
    ctx.fillRect(Math.random() * 512, Math.random() * 512, 2, 2);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(16, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function getCityTextures(): CityTexturePack {
  if (cachedPack) return cachedPack;
  cachedPack = {
    asphalt: createAsphaltTexture(),
    sidewalk: createSidewalkTexture(),
    grass: createGrassTexture(),
    windowsCyan: createBuildingWindowTexture("#38bdf8", "#fef08a", 1337),
    windowsPink: createBuildingWindowTexture("#f472b6", "#fde68a", 4242),
    windowsAmber: createBuildingWindowTexture("#fbbf24", "#7dd3fc", 8888),
    windowRoughness: createWindowRoughnessTexture(),
    sand: createSandTexture(),
  };
  return cachedPack;
}
