/**
 * Generate the extension icons: a watermelon slice (🍉 — a symbol of sharing)
 * on a cream rounded-square, drawn procedurally so we need no image deps. We
 * hand-build valid PNG bytes with Node's zlib.
 *
 * Palette:
 *   flesh       #bb5050 (187,80,80)
 *   cream bg    #edefe5 (237,239,229)
 *   inner rind  #9ab77d (154,183,125)
 *   outer rind  #5e795b (94,121,91)  (also seeds)
 */
import { deflateSync } from "node:zlib";
import { writeFileSync, mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
const outDir = resolve(here, "../src/assets");
mkdirSync(outDir, { recursive: true });

const CREAM = [237, 239, 229];
const FLESH = [187, 80, 80];
const RIND_IN = [154, 183, 125];
const RIND_OUT = [94, 121, 91];
const SEED = [74, 96, 73];

function crc32(buf) {
  let c = ~0;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return ~c >>> 0;
}

function chunk(type, data) {
  const typeBuf = Buffer.from(type, "ascii");
  const body = Buffer.concat([typeBuf, data]);
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body), 0);
  return Buffer.concat([len, body, crc]);
}

/** Pixel inside the rounded square? (corner radius r) */
function insideRoundedSquare(x, y, size, r) {
  const minx = r,
    maxx = size - r,
    miny = r,
    maxy = size - r;
  let dx = 0,
    dy = 0;
  if (x < minx) dx = minx - x;
  else if (x > maxx) dx = x - maxx;
  if (y < miny) dy = miny - y;
  else if (y > maxy) dy = y - maxy;
  return dx * dx + dy * dy <= r * r;
}

function pngSlice(size) {
  const radius = size * 0.22; // rounded-square corner
  const cx = size * 0.5; // slice (dome) centre
  const cy = size * 0.74;
  const R = size * 0.46; // slice radius
  // Seeds in flesh-local polar coords [angleDeg, radiusFraction].
  const seeds =
    size >= 32
      ? [
          [-55, 0.62],
          [-20, 0.66],
          [18, 0.66],
          [52, 0.62],
          [-36, 0.34],
          [34, 0.34],
        ]
      : [];
  const seedR = size * 0.045;

  const raw = Buffer.alloc(size * (size * 4 + 1));
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0; // filter: none
    for (let x = 0; x < size; x++) {
      const px = x + 0.5;
      const py = y + 0.5;
      let r, g, b, a;
      if (!insideRoundedSquare(px, py, size, radius)) {
        r = g = b = a = 0; // transparent outside the squircle
      } else {
        [r, g, b] = CREAM;
        a = 255;
        const dx = px - cx;
        const dy = py - cy;
        const d = Math.hypot(dx, dy);
        // Dome = upper half-disc (flat side along y = cy).
        if (py <= cy && d <= R) {
          if (d > R * 0.9) [r, g, b] = RIND_OUT;
          else if (d > R * 0.8) [r, g, b] = RIND_IN;
          else {
            [r, g, b] = FLESH;
            for (const [angDeg, rf] of seeds) {
              const ang = (angDeg * Math.PI) / 180;
              const sx = cx + Math.sin(ang) * R * rf;
              const sy = cy - Math.cos(ang) * R * rf;
              if ((px - sx) ** 2 + (py - sy) ** 2 <= seedR * seedR) {
                [r, g, b] = SEED;
                break;
              }
            }
          }
        }
      }
      const o = y * (size * 4 + 1) + 1 + x * 4;
      raw[o] = r;
      raw[o + 1] = g;
      raw[o + 2] = b;
      raw[o + 3] = a;
    }
  }
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // color type RGBA
  return Buffer.concat([
    sig,
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

for (const size of [16, 32, 48, 128]) {
  writeFileSync(resolve(outDir, `icon-${size}.png`), pngSlice(size));
}
console.log("Generated watermelon icons in", outDir);
