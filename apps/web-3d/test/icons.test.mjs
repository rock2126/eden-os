import { readFileSync } from "node:fs";
import sharp from "sharp";
import { describe, expect, it } from "vitest";

const asset = name => readFileSync(new URL("../public/" + name, import.meta.url));

// An image can have the right dimensions but only contain a tiny drawing
// in one corner. Check the actual pixel distribution, not just headers.
async function checkIcon(image, size, fullBleed = false) {
  const { data, info } = await sharp(image).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  expect([info.width, info.height]).toEqual([size, size]);
  const quadrants = [0, 0, 0, 0];
  let clear = 0;
  for (let i = 0; i < size * size; i++) {
    const offset = i * 4;
    if (data[offset + 3] < 255) clear++;
    if (data[offset + 3] > 127 && Math.min(data[offset], data[offset + 1], data[offset + 2]) < 235) {
      quadrants[Number(i % size >= size / 2) + 2 * Number(i >= size * size / 2)]++;
    }
  }
  expect(Math.min(...quadrants)).toBeGreaterThan(size * size * .1);
  if (fullBleed) expect(clear).toBe(0);
}

describe("EdenOS browser and launcher icons", () => {
  it("fills the canvas at tab and launcher sizes", async () => {
    await checkIcon(asset("favicon.svg"), 64);
    for (const size of [16, 32]) await checkIcon(asset(`favicon-${size}x${size}.png`), size);
    await checkIcon(asset("apple-touch-icon.png"), 180, true);
    const manifest = JSON.parse(asset("site.webmanifest").toString());
    for (const icon of manifest.icons) {
      await checkIcon(asset(icon.src.slice(1)), parseInt(icon.sizes, 10), icon.purpose === "maskable");
    }
  });

  it("decodes every bundled ICO resolution and matches the standalone PNGs", async () => {
    const ico = asset("favicon.ico");
    const sizes = [16, 32, 48, 64, 128, 256];
    expect(ico.readUInt32LE(0)).toBe(0x10000);
    expect(ico.readUInt16LE(4)).toBe(sizes.length);
    for (const [i, size] of sizes.entries()) {
      const entry = 6 + i * 16;
      expect([ico[entry] || 256, ico[entry + 1] || 256]).toEqual([size, size]);
      const start = ico.readUInt32LE(entry + 12);
      const frame = ico.subarray(start, start + ico.readUInt32LE(entry + 8));
      await checkIcon(frame, size);
      if (size <= 32) expect(frame.equals(asset(`favicon-${size}x${size}.png`))).toBe(true);
    }
  });
});
