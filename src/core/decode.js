// Rozpoznanie formatu i dekodowanie do jednego, wspólnego "źródła" (obraz + wymiary) z poprawną orientacją.
import { splitName } from './util.js';
import { renderScaled } from './canvas.js';

const RAW_EXT = new Set(['dng', 'cr3', 'cr2', 'crw', 'nef', 'nrw', 'arw', 'srf', 'sr2', 'raf', 'orf', 'rw2', 'pef', 'raw', '3fr', 'erf', 'kdc', 'mrw', 'srw', 'x3f']);
const HEIC_EXT = new Set(['heic', 'heif', 'hif']);
const TIFF_EXT = new Set(['tif', 'tiff']);
const NATIVE_EXT = new Set(['jpg', 'jpeg', 'png', 'webp', 'gif', 'bmp', 'avif']);

export const ACCEPT = 'image/*,.heic,.heif,.hif,.dng,.cr3,.cr2,.nef,.arw,.raf,.orf,.rw2,.tif,.tiff,.bmp,.gif';

export function detectKind(file) {
  const { ext } = splitName(file.name);
  if (RAW_EXT.has(ext)) return 'raw';
  if (HEIC_EXT.has(ext) || /heic|heif/i.test(file.type)) return 'heic';
  if (TIFF_EXT.has(ext) || file.type === 'image/tiff') return 'tiff';
  if (NATIVE_EXT.has(ext) || file.type.startsWith('image/')) return 'native';
  return null;
}

export function isSupported(file) { return detectKind(file) !== null; }

async function decodeNative(file) {
  try {
    // 'from-image' = uwzględnia orientację z EXIF; kolory zostaną przeliczone do sRGB przy rysowaniu na canvasie
    const bmp = await createImageBitmap(file, { imageOrientation: 'from-image', colorSpaceConversion: 'default' });
    return { img: bmp, width: bmp.width, height: bmp.height };
  } catch {
    // awaryjnie: element <img>
    const url = URL.createObjectURL(file);
    try {
      const im = new Image();
      im.src = url;
      await im.decode();
      return { img: im, width: im.naturalWidth, height: im.naturalHeight };
    } finally { setTimeout(() => URL.revokeObjectURL(url), 5000); }
  }
}

/**
 * Dekoduje plik. Z maxSide zwraca zmniejszoną kopię roboczą (oszczędza pamięć).
 * Wynik: { source: {img,width,height}, origWidth, origHeight, note }
 */
export async function decodeFile(file, { maxSide = 0 } = {}) {
  const kind = detectKind(file);
  if (!kind) throw new Error('Nieobsługiwany format pliku');
  let r;
  try {
    if (kind === 'raw') r = await (await import('./decoders/raw.js')).decodeRaw(file);
    else if (kind === 'heic') r = await (await import('./decoders/heic.js')).decodeHeic(file);
    else if (kind === 'tiff') r = await (await import('./decoders/tiff.js')).decodeTiff(file);
    else r = await decodeNative(file);
  } catch (e) {
    throw new Error(e?.message ? `Nie udało się odczytać pliku: ${e.message}` : 'Nie udało się odczytać pliku');
  }
  const origWidth = r.width, origHeight = r.height;
  let source = { img: r.img, width: r.width, height: r.height };
  if (maxSide && Math.max(r.width, r.height) > maxSide) {
    const s = maxSide / Math.max(r.width, r.height);
    const c = renderScaled(r.img, r.width, r.height, r.width * s, r.height * s);
    r.img.close?.();
    source = { img: c, width: c.width, height: c.height };
  }
  return { source, origWidth, origHeight, note: r.note || '' };
}

export function releaseSource(source) {
  if (!source) return;
  try { source.img.close?.(); } catch { /* */ }
  if (source.img instanceof HTMLCanvasElement) { source.img.width = source.img.height = 0; }
}
