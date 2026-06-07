// One-off generator: writes PWA icons as PNGs. Run with `node scripts/generate-icons.js`.
// Uses only Node stdlib (zlib + crc32) — no native deps, no install needed.
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

// --- CRC32 (PNG spec) ---
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcInput = Buffer.concat([typeBuf, data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(crcInput), 0);
  return Buffer.concat([len, typeBuf, data, crc]);
}

function encodePng(width, height, rgba) {
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;  // bit depth
  ihdr[9] = 6;  // color type RGBA
  ihdr[10] = 0; // compression
  ihdr[11] = 0; // filter
  ihdr[12] = 0; // interlace

  const stride = width * 4;
  const filtered = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    filtered[y * (stride + 1)] = 0; // filter: none
    rgba.copy(filtered, y * (stride + 1) + 1, y * stride, y * stride + stride);
  }
  const compressed = zlib.deflateSync(filtered, { level: 9 });

  return Buffer.concat([
    sig,
    chunk('IHDR', ihdr),
    chunk('IDAT', compressed),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

// --- Drawing helpers (operate on RGBA buffer) ---
function rgba(w, h) { return Buffer.alloc(w * h * 4, 0); }

function setPx(buf, w, x, y, r, g, b, a) {
  if (x < 0 || y < 0 || x >= w) return;
  const i = (y * w + x) * 4;
  if (i < 0 || i + 3 >= buf.length) return;
  if (a === 255) { buf[i] = r; buf[i+1] = g; buf[i+2] = b; buf[i+3] = 255; return; }
  // alpha blend over existing
  const da = buf[i+3] / 255;
  const sa = a / 255;
  const oa = sa + da * (1 - sa);
  if (oa === 0) return;
  buf[i] = Math.round((r * sa + buf[i] * da * (1 - sa)) / oa);
  buf[i+1] = Math.round((g * sa + buf[i+1] * da * (1 - sa)) / oa);
  buf[i+2] = Math.round((b * sa + buf[i+2] * da * (1 - sa)) / oa);
  buf[i+3] = Math.round(oa * 255);
}

function fillRoundedRect(buf, w, h, x0, y0, x1, y1, r, color) {
  const [cr, cg, cb] = color;
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      const inside =
        (x >= x0 + r && x < x1 - r) ||
        (y >= y0 + r && y < y1 - r);
      if (inside) {
        setPx(buf, w, x, y, cr, cg, cb, 255);
        continue;
      }
      // corner — check distance to nearest corner center
      let cx, cy;
      if (x < x0 + r && y < y0 + r) { cx = x0 + r; cy = y0 + r; }
      else if (x >= x1 - r && y < y0 + r) { cx = x1 - r - 1; cy = y0 + r; }
      else if (x < x0 + r && y >= y1 - r) { cx = x0 + r; cy = y1 - r - 1; }
      else { cx = x1 - r - 1; cy = y1 - r - 1; }
      const dx = x - cx, dy = y - cy;
      const d = Math.sqrt(dx*dx + dy*dy);
      if (d <= r - 0.5) setPx(buf, w, x, y, cr, cg, cb, 255);
      else if (d < r + 0.5) {
        const a = Math.round((r + 0.5 - d) * 255);
        setPx(buf, w, x, y, cr, cg, cb, a);
      }
    }
  }
}

function fillCircle(buf, w, h, cx, cy, r, color) {
  const [cr, cg, cb] = color;
  const x0 = Math.max(0, Math.floor(cx - r - 1));
  const x1 = Math.min(w, Math.ceil(cx + r + 1));
  const y0 = Math.max(0, Math.floor(cy - r - 1));
  const y1 = Math.min(h, Math.ceil(cy + r + 1));
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      const dx = x + 0.5 - cx;
      const dy = y + 0.5 - cy;
      const d = Math.sqrt(dx*dx + dy*dy);
      if (d <= r - 0.5) setPx(buf, w, x, y, cr, cg, cb, 255);
      else if (d < r + 0.5) {
        const a = Math.round((r + 0.5 - d) * 255);
        setPx(buf, w, x, y, cr, cg, cb, a);
      }
    }
  }
}

function fillEllipse(buf, w, h, cx, cy, rx, ry, color) {
  const [cr, cg, cb] = color;
  const x0 = Math.max(0, Math.floor(cx - rx - 1));
  const x1 = Math.min(w, Math.ceil(cx + rx + 1));
  const y0 = Math.max(0, Math.floor(cy - ry - 1));
  const y1 = Math.min(h, Math.ceil(cy + ry + 1));
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      const dx = (x + 0.5 - cx) / rx;
      const dy = (y + 0.5 - cy) / ry;
      const d = Math.sqrt(dx*dx + dy*dy);
      if (d <= 1 - 0.01) setPx(buf, w, x, y, cr, cg, cb, 255);
      else if (d < 1 + 0.01) {
        const a = Math.round((1 + 0.01 - d) * 50 * 255);
        setPx(buf, w, x, y, cr, cg, cb, Math.min(a, 255));
      }
    }
  }
}

// --- Paw print design ---
// Size-agnostic: takes a target size and renders a centered paw on a rounded-square background.
// `maskable` = true means fill the full square (no rounded corners) so OS can apply its own mask,
// and use a smaller paw inside the 80% safe zone.
function drawPawIcon(size, maskable) {
  const buf = rgba(size, size);
  const bg = [37, 99, 235]; // brand blue #2563eb
  const fg = [255, 255, 255];

  if (maskable) {
    // full-bleed background
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++) setPx(buf, size, x, y, bg[0], bg[1], bg[2], 255);
  } else {
    const corner = Math.round(size * 0.18);
    fillRoundedRect(buf, size, size, 0, 0, size, size, corner, bg);
  }

  // Paw geometry — scale relative to icon size
  // For maskable, shrink to 80% to stay inside safe zone
  const scale = maskable ? 0.8 : 1.0;
  const s = size * scale;
  const offX = (size - s) / 2;
  const offY = (size - s) / 2;

  // Main pad: a wide ellipse near bottom-center
  const padCx = offX + s * 0.5;
  const padCy = offY + s * 0.66;
  const padRx = s * 0.22;
  const padRy = s * 0.20;
  fillEllipse(buf, size, size, padCx, padCy, padRx, padRy, fg);

  // Four toe pads as ellipses arranged in arc
  const toes = [
    { cx: 0.28, cy: 0.42, rx: 0.085, ry: 0.115 }, // outer left
    { cx: 0.42, cy: 0.26, rx: 0.085, ry: 0.115 }, // inner left
    { cx: 0.58, cy: 0.26, rx: 0.085, ry: 0.115 }, // inner right
    { cx: 0.72, cy: 0.42, rx: 0.085, ry: 0.115 }, // outer right
  ];
  for (const t of toes) {
    fillEllipse(
      buf, size, size,
      offX + s * t.cx,
      offY + s * t.cy,
      s * t.rx,
      s * t.ry,
      fg
    );
  }

  return encodePng(size, size, buf);
}

const OUT = path.join(__dirname, '..', 'public', 'icons');
if (!fs.existsSync(OUT)) fs.mkdirSync(OUT, { recursive: true });

const targets = [
  { name: 'icon-192.png', size: 192, mask: false },
  { name: 'icon-512.png', size: 512, mask: false },
  { name: 'icon-maskable-512.png', size: 512, mask: true },
  { name: 'apple-touch-icon.png', size: 180, mask: false },
  { name: 'favicon-32.png', size: 32, mask: false },
];

for (const t of targets) {
  const png = drawPawIcon(t.size, t.mask);
  fs.writeFileSync(path.join(OUT, t.name), png);
  console.log(`wrote ${t.name} (${png.length} bytes)`);
}
