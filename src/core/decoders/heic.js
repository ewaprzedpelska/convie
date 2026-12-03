// HEIC/HEIF z iPhone'a. Najpierw natywnie (Safari), w razie braku – libheif (wasm) ładowany leniwie.
import { makeCanvas, ctx2d } from '../canvas.js';

async function iccIsP3(file) {
  try {
    const { default: exifr } = await import('exifr');
    const icc = await exifr.parse(file, { icc: true, tiff: false, exif: false, gps: false, xmp: false, mergeOutput: true, pick: ['ProfileDescription', 'ProfileClass', 'ColorSpaceData'] });
    const d = String(icc?.ProfileDescription || '');
    return /p3/i.test(d);
  } catch { return false; }
}

// Piksele z libheif to surowe liczby; jeśli profil to Display P3, przelicz je poprawnie do sRGB.
async function p3ToSrgb(bitmap, file) {
  if (!(await iccIsP3(file))) return bitmap;
  try {
    const w = bitmap.width, h = bitmap.height;
    const a = makeCanvas(w, h);
    const ax = ctx2d(a);
    ax.drawImage(bitmap, 0, 0);
    const px = ax.getImageData(0, 0, w, h).data;
    const p3 = new ImageData(new Uint8ClampedArray(px.buffer), w, h, { colorSpace: 'display-p3' });
    const b = document.createElement('canvas'); b.width = w; b.height = h;
    const bx = b.getContext('2d', { colorSpace: 'display-p3' });
    bx.putImageData(p3, 0, 0);
    const out = makeCanvas(w, h);
    ctx2d(out).drawImage(b, 0, 0); // przeglądarka konwertuje P3 -> sRGB
    a.width = a.height = 0; b.width = b.height = 0;
    bitmap.close?.();
    return out;
  } catch { return bitmap; }
}

export async function decodeHeic(file) {
  try {
    const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
    return { img: bmp, width: bmp.width, height: bmp.height };
  } catch { /* brak natywnego dekodera – libheif */ }
  const { heicTo } = await import('heic-to');
  let bmp = await heicTo({ blob: file, type: 'bitmap' });
  bmp = await p3ToSrgb(bmp, file);
  return { img: bmp, width: bmp.width, height: bmp.height };
}
