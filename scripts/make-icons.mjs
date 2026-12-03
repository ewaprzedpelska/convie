// Rysuje ikonę "retro okienko" i zapisuje SVG + PNG (bez zewnętrznych narzędzi).
import fs from 'node:fs';
import zlib from 'node:zlib';

const N = 1024;
const C = { teal: [243, 235, 214], cream: [251, 246, 234], ink: [38, 40, 43], pink: [233, 174, 174], folder: [94, 158, 158], paper: [255, 250, 240] };
const LINE = [94, 158, 158];
const mix = (a, b, t) => a.map((v, i) => Math.round(v * (1 - t) + b[i] * t));
// tło ikony: papier milimetrowy (jak strona)
function bgAt(x, y) {
  let c = C.teal;
  if (x % 32 < 2 || y % 32 < 2) c = mix(c, LINE, 0.13);
  if (x % 128 < 4 || y % 128 < 4) c = mix(C.teal, LINE, 0.32);
  return c;
}
// kształty w układzie 1024
const shapes = [
  ['rect', 0, 0, 1024, 1024, 'teal'],
  ['rect', 190, 190, 700, 640, 'ink'],          // cień okna
  ['rect', 150, 150, 700, 640, 'ink'],          // ramka
  ['rect', 166, 166, 668, 608, 'cream'],        // okno
  ['rect', 166, 166, 668, 96, 'pink'],          // pasek tytułu
  ['rect', 166, 262, 668, 16, 'ink'],           // linia pod paskiem
  ['rect', 646, 196, 44, 44, 'ink'], ['rect', 652, 202, 32, 32, 'cream'],
  ['rect', 704, 196, 44, 44, 'ink'], ['rect', 710, 202, 32, 32, 'cream'],
  ['rect', 762, 196, 44, 44, 'ink'], ['rect', 768, 202, 32, 32, 'cream'],
  ['rect', 226, 326, 548, 380, 'ink'],          // ramka zdjęcia
  ['rect', 242, 342, 516, 348, 'paper'],        // zdjęcie
  ['circle', 640, 430, 46, 'folder'],           // słońce
  ['tri', 242, 690, 440, 690, 341, 500, 'folder'], // góra
  ['tri', 360, 690, 640, 690, 500, 470, 'folder'],
  ['tri', 560, 690, 758, 690, 659, 560, 'folder'],
];

function inTri(px, py, [x1, y1, x2, y2, x3, y3]) {
  const d = (ax, ay, bx, by) => (px - bx) * (ay - by) - (ax - bx) * (py - by);
  const d1 = d(x1, y1, x2, y2), d2 = d(x2, y2, x3, y3), d3 = d(x3, y3, x1, y1);
  return !((d1 < 0 || d2 < 0 || d3 < 0) && (d1 > 0 || d2 > 0 || d3 > 0));
}
function colorAt(x, y) {
  let c = null;
  for (const s of shapes) {
    if (s[0] === 'rect' && s[5] === 'teal') { c = bgAt(x, y); continue; }
    if (s[0] === 'rect') { const [, rx, ry, w, h, k] = s; if (x >= rx && x < rx + w && y >= ry && y < ry + h) c = C[k]; }
    else if (s[0] === 'circle') { const [, cx, cy, r, k] = s; if ((x - cx) ** 2 + (y - cy) ** 2 <= r * r) c = C[k]; }
    else { const k = s[7]; if (inTri(x, y, s.slice(1, 7))) c = C[k]; }
  }
  return c;
}
// bazowy obraz 1024 (ostre krawędzie – styl pixel)
const base = Buffer.alloc(N * N * 3);
for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const c = colorAt(x, y); base.set(c, (y * N + x) * 3); }

function resize(size) {
  const out = Buffer.alloc(size * size * 3), f = N / size;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    let r = 0, g = 0, b = 0, n = 0;
    for (let yy = Math.floor(y * f); yy < Math.floor((y + 1) * f); yy++) for (let xx = Math.floor(x * f); xx < Math.floor((x + 1) * f); xx++) { const i = (yy * N + xx) * 3; r += base[i]; g += base[i + 1]; b += base[i + 2]; n++; }
    out.set([r / n, g / n, b / n], (y * size + x) * 3);
  }
  return out;
}
const crcT = new Int32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c; });
const crc = (buf) => { let c = -1; for (const b of buf) c = crcT[(c ^ b) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; };
function chunk(type, data) { const t = Buffer.from(type), l = Buffer.alloc(4), c = Buffer.alloc(4); l.writeUInt32BE(data.length); c.writeUInt32BE(crc(Buffer.concat([t, data]))); return Buffer.concat([l, t, data, c]); }
function png(size) {
  const px = resize(size), raw = Buffer.alloc((size * 3 + 1) * size);
  for (let y = 0; y < size; y++) { raw[y * (size * 3 + 1)] = 0; px.copy(raw, y * (size * 3 + 1) + 1, y * size * 3, (y + 1) * size * 3); }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4); ihdr[8] = 8; ihdr[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}
fs.mkdirSync('public/icons', { recursive: true });
for (const [name, s] of [['icon-192.png', 192], ['icon-512.png', 512], ['apple-touch-icon.png', 180]]) fs.writeFileSync(`public/icons/${name}`, png(s));

const hex = (k) => '#' + C[k].map((v) => v.toString(16).padStart(2, '0')).join('');
const grid = [];
for (let i = 0; i < 1024; i += 32) { const big = i % 128 === 0; const col = '#' + mix(C.teal, LINE, big ? 0.32 : 0.13).map((v) => v.toString(16).padStart(2, '0')).join(''); grid.push(`<rect x="${i}" y="0" width="${big ? 4 : 2}" height="1024" fill="${col}"/><rect x="0" y="${i}" width="1024" height="${big ? 4 : 2}" fill="${col}"/>`); }
const svg = shapes.map((s) => s[0] === 'rect' ? `<rect x="${s[1]}" y="${s[2]}" width="${s[3]}" height="${s[4]}" fill="${hex(s[5])}"/>`
  : s[0] === 'circle' ? `<circle cx="${s[1]}" cy="${s[2]}" r="${s[3]}" fill="${hex(s[4])}"/>`
  : `<polygon points="${s[1]},${s[2]} ${s[3]},${s[4]} ${s[5]},${s[6]}" fill="${hex(s[7])}"/>`).join('');
fs.writeFileSync('public/icons/icon.svg', `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" shape-rendering="crispEdges">${svg.replace(/^(<rect[^>]*fill="#f3ebd6"\/>)/, `$1${grid.join('')}`)}</svg>`);
console.log('ikony gotowe');
