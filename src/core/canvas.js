// Rysowanie i kodowanie: wszystko w sRGB, bez powiększania.
import { OUT_MIME } from './util.js';

export function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c;
}

export function ctx2d(canvas, opts = {}) {
  // colorSpace 'srgb': przeglądarka sama przelicza Adobe RGB / Display P3 do sRGB
  return canvas.getContext('2d', { colorSpace: 'srgb', willReadFrequently: false, ...opts });
}

/** Skaluje źródło do tw×th. Przy dużym zmniejszaniu robi to stopniowo (lepsza jakość). */
export function renderScaled(img, sw, sh, tw, th, { opaque = false } = {}) {
  tw = Math.max(1, Math.round(tw));
  th = Math.max(1, Math.round(th));
  let cur = img, cw = sw, ch = sh;
  const temps = [];
  while (cw / 2 >= tw && ch / 2 >= th) {
    const nw = Math.max(tw, Math.floor(cw / 2)), nh = Math.max(th, Math.floor(ch / 2));
    const c = makeCanvas(nw, nh);
    const x = ctx2d(c);
    x.imageSmoothingQuality = 'high';
    x.drawImage(cur, 0, 0, cw, ch, 0, 0, nw, nh);
    temps.push(c);
    cur = c; cw = nw; ch = nh;
  }
  const out = makeCanvas(tw, th);
  const x = ctx2d(out);
  if (opaque) { x.fillStyle = '#ffffff'; x.fillRect(0, 0, tw, th); } // JPG nie ma przezroczystości
  x.imageSmoothingQuality = 'high';
  x.drawImage(cur, 0, 0, cw, ch, 0, 0, tw, th);
  for (const t of temps) { t.width = t.height = 0; } // zwolnij pamięć
  return out;
}

let webpNative = null;
export function nativeWebpSupported() {
  if (webpNative === null) {
    const c = makeCanvas(1, 1);
    webpNative = c.toDataURL('image/webp').startsWith('data:image/webp');
  }
  return webpNative;
}

function toBlobNative(canvas, mime, q) {
  return new Promise((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error('Kodowanie nie powiodło się'))), mime, q));
}

/** canvas -> Blob. WebP w Safari (brak natywnego kodera) idzie przez moduł wasm ładowany leniwie. */
export async function encodeCanvas(canvas, format, quality) {
  const mime = OUT_MIME[format];
  const q = Math.min(1, Math.max(0.01, quality / 100));
  if (format === 'webp' && !nativeWebpSupported()) {
    const { encode } = await import('@jsquash/webp');
    const data = ctx2d(canvas).getImageData(0, 0, canvas.width, canvas.height);
    const buf = await encode(data, { quality });
    return new Blob([buf], { type: mime });
  }
  const b = await toBlobNative(canvas, mime, format === 'png' ? undefined : q);
  if (b.type !== mime) throw new Error(`Ta przeglądarka nie potrafi zapisać ${format.toUpperCase()}`);
  return b;
}

/** Obrót/odbicie wg numeru orientacji EXIF (1–8). Zwraca canvas. */
export function applyOrientation(img, w, h, o) {
  if (!o || o === 1) return null;
  const swap = o >= 5;
  const c = makeCanvas(swap ? h : w, swap ? w : h);
  const x = ctx2d(c);
  switch (o) {
    case 2: x.transform(-1, 0, 0, 1, w, 0); break;
    case 3: x.transform(-1, 0, 0, -1, w, h); break;
    case 4: x.transform(1, 0, 0, -1, 0, h); break;
    case 5: x.transform(0, 1, 1, 0, 0, 0); break;
    case 6: x.transform(0, 1, -1, 0, h, 0); break;
    case 7: x.transform(0, -1, -1, 0, h, w); break;
    case 8: x.transform(0, -1, 1, 0, 0, w); break;
  }
  x.drawImage(img, 0, 0);
  return c;
}
