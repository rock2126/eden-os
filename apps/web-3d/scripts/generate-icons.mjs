// Run pnpm icons in apps/web-3d after editing public/favicon.svg.
import { readFile, writeFile } from "node:fs/promises";
import sharp from "sharp";

const asset = name => new URL("../public/" + name, import.meta.url);
const svg = await readFile(asset("favicon.svg"), "utf8");
const square = svg.replace(' rx="15"', "");
// The OS cuts the silhouette. Keep all of the foreground within a circle
// with diameter 80% of the canvas for circular and other launcher masks.
const maskable = square.replace('<g id="mark">', '<g id="mark" transform="translate(9.6 9.6) scale(.7)">');
if (svg === square || square === maskable) throw new Error("Check the background radius and mark group in favicon.svg");

function render(size, source = svg) {
  // Render the viewBox directly. A preview sheet would add a white margin.
  return sharp(Buffer.from(source), { density: 1152 })
    .resize(size, size).png({ compressionLevel: 9 }).toBuffer();
}

const sizes = [16, 32, 48, 64, 128, 256];
const frames = await Promise.all(sizes.map(size => render(size)));
const directory = Buffer.alloc(6 + 16 * sizes.length);
directory.writeUInt16LE(1, 2);
directory.writeUInt16LE(sizes.length, 4);
let offset = directory.length;
for (const [i, frame] of frames.entries()) {
  const entry = 6 + i * 16;
  const dimension = sizes[i] === 256 ? 0 : sizes[i];
  directory[entry] = directory[entry + 1] = dimension;
  directory.writeUInt16LE(1, entry + 4);
  directory.writeUInt16LE(32, entry + 6);
  directory.writeUInt32LE(frame.length, entry + 8);
  directory.writeUInt32LE(offset, entry + 12);
  offset += frame.length;
}

await writeFile(asset("favicon.ico"), Buffer.concat([directory, ...frames]));
await writeFile(asset("favicon-16x16.png"), frames[0]);
await writeFile(asset("favicon-32x32.png"), frames[1]);
await writeFile(asset("apple-touch-icon.png"), await render(180, square));
await writeFile(asset("icon-192.png"), await render(192));
await writeFile(asset("icon-512.png"), await render(512));
await writeFile(asset("icon-maskable-512.png"), await render(512, maskable));
