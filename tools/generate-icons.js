// Regenerates icons/icon{16,32,48,128}.png with zero dependencies.
// Design (white & yellow, sharp corners): yellow gradient tile with a black
// border, a white application-form card with black lines, and a black square
// check badge with a yellow tick. Rendered analytically with supersampling for
// smooth edges at every icon size.
// Usage: node tools/generate-icons.js
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');

// ---------- PNG encoder ----------
function crc32(buf) {
  let c;
  const table = crc32.table || (crc32.table = (() => {
    const t = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      t[n] = c >>> 0;
    }
    return t;
  })());
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) crc = table[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function encodePng(width, height, rgba) {
  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0; // filter: none
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // color type: RGBA
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

// ---------- math helpers ----------
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const mix3 = (c1, c2, t) => [lerp(c1[0], c2[0], t), lerp(c1[1], c2[1], t), lerp(c1[2], c2[2], t)];

// Signed distance to a rounded rectangle centred at (cx, cy) with half sizes.
function sdRoundRect(x, y, cx, cy, hw, hh, r) {
  const qx = Math.abs(x - cx) - (hw - r);
  const qy = Math.abs(y - cy) - (hh - r);
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r;
}

function insideRoundRect(x, y, cx, cy, hw, hh, r) {
  return sdRoundRect(x, y, cx, cy, hw, hh, Math.min(r, hw, hh)) <= 0;
}

// Distance from point (x, y) to the segment (ax, ay)-(bx, by).
function distToSegment(x, y, ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy || 1;
  const t = clamp(((x - ax) * dx + (y - ay) * dy) / len2, 0, 1);
  return Math.hypot(x - (ax + t * dx), y - (ay + t * dy));
}

// Composite a straight-alpha source over a straight-alpha destination.
function over(dst, src) {
  const sa = src[3];
  if (sa <= 0) return dst;
  if (!dst || dst[3] <= 0) return src;
  const da = dst[3];
  const oa = sa + da * (1 - sa);
  return [
    (src[0] * sa + dst[0] * da * (1 - sa)) / oa,
    (src[1] * sa + dst[1] * da * (1 - sa)) / oa,
    (src[2] * sa + dst[2] * da * (1 - sa)) / oa,
    oa,
  ];
}

// ---------- palette ----------
const INK = [17, 17, 17];
const YELLOW = [255, 210, 31];
const YELLOW_LIGHT = [255, 231, 112];
const YELLOW_DARK = [244, 184, 0];
const WHITE = [255, 255, 255];
const PAPER = [246, 243, 232];

// Tile: sharp-cornered square with a small radius (less rounded).
const TILE_HALF = 0.46;
const TILE_RADIUS = 0.085;
const TILE_BORDER = 0.034;

// Form card geometry.
const CARD = { cx: -0.045, cy: -0.035, hw: 0.215, hh: 0.29, r: 0.028 };
const CARD_BORDER = 0.03;

// Check badge geometry.
const BADGE = { cx: 0.175, cy: 0.175, half: 0.165, r: 0.035 };

function tileColor(x, y) {
  const sd = sdRoundRect(x, y, 0, 0, TILE_HALF, TILE_HALF, TILE_RADIUS);
  if (sd > 0) return null;

  if (sd > -TILE_BORDER) return [INK[0], INK[1], INK[2], 1];

  // Diagonal yellow gradient, lighter at the top-left.
  const t = clamp((x + y + TILE_HALF * 2) / (TILE_HALF * 4), 0, 1);
  let c = mix3(YELLOW_LIGHT, YELLOW_DARK, t * 0.85 + 0.08);
  // Keep the centre bright yellow rather than orange.
  c = mix3(c, YELLOW, 0.45);
  return [c[0], c[1], c[2], 1];
}

function colorAt(x, y) {
  let c = tileColor(x, y);
  if (!c) return null;

  // ---- form card (white sheet with black border) ----
  const cardSd = sdRoundRect(x, y, CARD.cx, CARD.cy, CARD.hw, CARD.hh, CARD.r);
  // Hard offset shadow down-right.
  if (cardSd <= 0 && sdRoundRect(x, y, CARD.cx + 0.028, CARD.cy + 0.028, CARD.hw, CARD.hh, CARD.r) <= 0) {
    c = over(c, [INK[0], INK[1], INK[2], 0.9]);
  }
  if (cardSd <= 0) {
    if (cardSd > -CARD_BORDER) {
      c = over(c, [INK[0], INK[1], INK[2], 1]);
    } else {
      // Slight paper gradient.
      const g = clamp((y - (CARD.cy - CARD.hh)) / (2 * CARD.hh), 0, 1);
      const fill = mix3(WHITE, PAPER, g * 0.65);
      c = over(c, [fill[0], fill[1], fill[2], 1]);

      // Three form lines, top to bottom (the badge covers the bottom-right).
      const lines = [
        { y: CARD.cy - 0.155, x0: CARD.cx - 0.135, x1: CARD.cx + 0.135 },
        { y: CARD.cy - 0.055, x0: CARD.cx - 0.135, x1: CARD.cx + 0.135 },
        { y: CARD.cy + 0.045, x0: CARD.cx - 0.135, x1: CARD.cx - 0.03 },
      ];
      const lineHalf = 0.026;
      for (const line of lines) {
        if (x >= line.x0 - lineHalf && x <= line.x1 + lineHalf && Math.abs(y - line.y) <= lineHalf) {
          c = over(c, [INK[0], INK[1], INK[2], 1]);
        }
      }
    }
  }

  // ---- black check badge (with a white keyline so it pops off the card) ----
  const badgeSdOuter = sdRoundRect(x, y, BADGE.cx, BADGE.cy, BADGE.half + 0.024, BADGE.half + 0.024, BADGE.r + 0.012);
  if (badgeSdOuter <= 0) {
    c = over(c, [255, 255, 255, 1]);
    const badgeSd = sdRoundRect(x, y, BADGE.cx, BADGE.cy, BADGE.half, BADGE.half, BADGE.r);
    if (badgeSd <= 0) {
      c = over(c, [INK[0], INK[1], INK[2], 1]);

      // Yellow tick mark.
      const ax = BADGE.cx - 0.085;
      const ay = BADGE.cy + 0.0;
      const bx = BADGE.cx - 0.025;
      const by = BADGE.cy + 0.062;
      const cx2 = BADGE.cx + 0.095;
      const cy2 = BADGE.cy - 0.068;
      const stroke = 0.034;
      if (distToSegment(x, y, ax, ay, bx, by) <= stroke || distToSegment(x, y, bx, by, cx2, cy2) <= stroke) {
        c = over(c, [YELLOW[0], YELLOW[1], YELLOW[2], 1]);
      }
    }
  }

  return c;
}

// ---------- rasterizer ----------
function renderIcon(size) {
  const out = Buffer.alloc(size * size * 4);
  const sub = size <= 32 ? 8 : 4; // more samples for tiny icons
  const inv = 1 / size;
  const samples = sub * sub;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let sr = 0;
      let sg = 0;
      let sb = 0;
      let sa = 0;
      for (let sy = 0; sy < sub; sy++) {
        for (let sx = 0; sx < sub; sx++) {
          const ux = (x + (sx + 0.5) / sub) * inv - 0.5;
          const uy = (y + (sy + 0.5) / sub) * inv - 0.5;
          const c = colorAt(ux, uy);
          if (c && c[3] > 0) {
            const a = clamp(c[3], 0, 1);
            sr += c[0] * a;
            sg += c[1] * a;
            sb += c[2] * a;
            sa += a;
          }
        }
      }
      const i = (y * size + x) * 4;
      if (sa <= 0) continue;
      out[i] = Math.round(sr / sa);
      out[i + 1] = Math.round(sg / sa);
      out[i + 2] = Math.round(sb / sa);
      out[i + 3] = Math.round((sa / samples) * 255);
    }
  }
  return out;
}

const outDir = path.join(__dirname, '..', 'icons');
fs.mkdirSync(outDir, { recursive: true });

for (const size of [16, 32, 48, 128]) {
  const png = encodePng(size, size, renderIcon(size));
  const file = path.join(outDir, `icon${size}.png`);
  fs.writeFileSync(file, png);
  console.log(`wrote ${path.relative(process.cwd(), file)} (${png.length} bytes)`);
}
