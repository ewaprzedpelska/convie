// TIFF przez UTIF (ładowany leniwie).
import { makeCanvas, ctx2d, applyOrientation } from '../canvas.js';

export async function decodeTiff(file) {
  const mod = await import('utif2');
  const UTIF = mod.default || mod;
  const buf = await file.arrayBuffer();
  const ifds = UTIF.decode(buf);
  if (!ifds.length) throw new Error('Pusty plik TIFF');
  const ifd = ifds.reduce((a, b) => ((b.width || b.t256?.[0] || 0) * (b.height || b.t257?.[0] || 0) > (a.width || a.t256?.[0] || 0) * (a.height || a.t257?.[0] || 0) ? b : a), ifds[0]);
  UTIF.decodeImage(buf, ifd);
  const rgba = UTIF.toRGBA8(ifd);
  const w = ifd.width, h = ifd.height;
  const c = makeCanvas(w, h);
  const x = ctx2d(c);
  x.putImageData(new ImageData(new Uint8ClampedArray(rgba.buffer, rgba.byteOffset, rgba.byteLength), w, h), 0, 0);
  const o = ifd.t274?.[0] || 1;
  const r = applyOrientation(c, w, h, o);
  const out = r || c;
  if (r) { c.width = c.height = 0; }
  return { img: out, width: out.width, height: out.height };
}
