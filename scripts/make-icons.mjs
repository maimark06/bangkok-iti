// Generates the PWA icons procedurally (no canvas dependency): a flat
// amber map-pin on the app's dark slate, full-bleed for maskable use.
// Run: node scripts/make-icons.mjs

import { writeFileSync, mkdirSync } from 'node:fs';
import { deflateSync } from 'node:zlib';

const BG = [17, 24, 39]; // #111827
const AMBER = [251, 191, 36]; // #fbbf24
const WHITE = [255, 255, 255];

// Drawing in a 512-unit space: pin head circle, dark inner dot, tail triangle.
function colorAt(x, y, s) {
  const u = x / s ** 0 / (s / 512); // scale to 512-space
  const v = y / (s / 512);
  const dx = u - 256;
  const dyHead = v - 210;
  const head = dx * dx + dyHead * dyHead <= 130 * 130;
  const inner = dx * dx + dyHead * dyHead <= 52 * 52;
  // tail: triangle (256±78, 300) -> (256, 432)
  const inTail = v >= 300 && v <= 432 && Math.abs(dx) <= 78 * (1 - (v - 300) / 132);
  if (inner) return BG;
  if (head || inTail) return AMBER;
  // small white base dot under the pin
  const dyBase = v - 452;
  if (dx * dx + dyBase * dyBase <= 16 * 16) return WHITE;
  return BG;
}

// --- minimal PNG encoder (RGB, 8-bit) --------------------------------------
const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = (buf) => {
  let c = 0xffffffff;
  for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
const chunk = (type, data) => {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
};

function png(size) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // color type: truecolor RGB
  const raw = Buffer.alloc(size * (1 + size * 3));
  for (let y = 0; y < size; y++) {
    const row = y * (1 + size * 3);
    raw[row] = 0; // filter: none
    for (let x = 0; x < size; x++) {
      const [r, g, b] = colorAt(x, y, size);
      const o = row + 1 + x * 3;
      raw[o] = r;
      raw[o + 1] = g;
      raw[o + 2] = b;
    }
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

mkdirSync(new URL('../public/icons/', import.meta.url), { recursive: true });
for (const [name, size] of [
  ['icon-192.png', 192],
  ['icon-512.png', 512],
  ['apple-touch-icon.png', 180],
]) {
  const out = new URL(`../public/icons/${name}`, import.meta.url);
  writeFileSync(out, png(size));
  console.log(`${name} (${size}x${size})`);
}
