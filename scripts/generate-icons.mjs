import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

// Minimal pure-Node PNG encoder for crisp anti-aliased extension icons.
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crc]);
}

function encodePng(width, height, rgba) {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0;
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }
  const idat = deflateSync(raw, { level: 9 });
  return Buffer.concat([sig, pngChunk('IHDR', ihdr), pngChunk('IDAT', idat), pngChunk('IEND', Buffer.alloc(0))]);
}

function clamp(v, lo = 0, hi = 1) {
  return Math.max(lo, Math.min(hi, v));
}

function roundedRectSdf(x, y, cx, cy, hw, hh, r) {
  const dx = Math.abs(x - cx) - hw + r;
  const dy = Math.abs(y - cy) - hh + r;
  return Math.hypot(Math.max(dx, 0), Math.max(dy, 0)) + Math.min(Math.max(dx, dy), 0) - r;
}

function lineDist(px, py, ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  const t = clamp(((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

function blend(dst, r, g, b, a) {
  const sa = clamp(a);
  const inv = 1 - sa;
  dst[0] = Math.round(r * sa + dst[0] * inv);
  dst[1] = Math.round(g * sa + dst[1] * inv);
  dst[2] = Math.round(b * sa + dst[2] * inv);
  dst[3] = Math.round((sa + (dst[3] / 255) * inv) * 255);
}

function renderIcon(size) {
  const buf = Buffer.alloc(size * size * 4);
  const scale = size;
  const aa = 1 / scale;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = (x + 0.5) / scale;
      const v = (y + 0.5) / scale;
      const pixel = [0, 0, 0, 0];

      // Rounded blue badge background with subtle gradient
      const bg = roundedRectSdf(u, v, 0.5, 0.5, 0.45, 0.45, 0.22);
      if (bg < aa) {
        const alpha = clamp(0.5 - bg / (aa * 1.4));
        const t = clamp(u * 0.4 + v * 0.6);
        const r = Math.round(37 + (22 - 37) * t);   // #2563EB -> #1648B8
        const g = Math.round(99 + (72 - 99) * t);
        const b = Math.round(235 + (184 - 235) * t);
        blend(pixel, r, g, b, alpha);
      }

      // Soft top sheen highlight
      const sheen = roundedRectSdf(u, v, 0.5, 0.28, 0.36, 0.14, 0.1);
      if (sheen < aa && bg < 0) {
        blend(pixel, 255, 255, 255, clamp(0.5 - sheen / (aa * 1.8)) * 0.14);
      }

      // Magnifying glass ring (representing scout + contact lookup)
      const ringDist = Math.abs(Math.hypot(u - 0.44, v - 0.44) - 0.185) - 0.052;
      if (ringDist < aa) {
        blend(pixel, 255, 255, 255, clamp(0.5 - ringDist / (aa * 1.3)));
      }

      // Search handle
      const handleDist = lineDist(u, v, 0.585, 0.585, 0.745, 0.745) - 0.055;
      if (handleDist < aa) {
        blend(pixel, 255, 255, 255, clamp(0.5 - handleDist / (aa * 1.3)));
      }

      // Bright emerald spark dot inside lens (matches Posts blue + Jobs green brand!)
      const dotDist = Math.hypot(u - 0.44, v - 0.44) - 0.072;
      if (dotDist < aa) {
        blend(pixel, 52, 211, 153, clamp(0.5 - dotDist / (aa * 1.3)));
      }

      const idx = (y * size + x) * 4;
      buf[idx] = pixel[0];
      buf[idx + 1] = pixel[1];
      buf[idx + 2] = pixel[2];
      buf[idx + 3] = pixel[3];
    }
  }
  return encodePng(size, size, buf);
}

const outDir = resolve(process.cwd(), 'public/icons');
mkdirSync(outDir, { recursive: true });
for (const size of [16, 32, 48, 128]) {
  writeFileSync(resolve(outDir, `icon-${size}.png`), renderIcon(size));
}
console.log('Generated icons: 16, 32, 48, 128 in', outDir);
