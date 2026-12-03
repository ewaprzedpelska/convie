// RAW (DNG, CR3, CR2, NEF, ARW ...): LibRaw skompilowany do wasm, ładowany dopiero przy pierwszym pliku RAW.
// Gdy pełne dekodowanie się nie uda, używamy podglądu JPG osadzonego w pliku.
import { findLargestJpeg } from './jpegscan.js';
import { applyOrientation, makeCanvas, ctx2d } from '../canvas.js';

const TIMEOUT_MS = 90000;

async function fullDecode(file) {
  const { default: LibRaw } = await import('libraw-wasm'); // leniwy import
  const raw = new LibRaw();
  try {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const work = (async () => {
      await raw.open(bytes, { useCameraWb: true, outputColor: 1, outputBps: 8, userQual: 3 });
      return raw.imageData();
    })();
    const timeout = new Promise((_, rej) => setTimeout(() => rej(new Error('Przekroczono czas dekodowania RAW')), TIMEOUT_MS));
    const d = await Promise.race([work, timeout]);
    if (!d || !d.data || !d.width) throw new Error('Pusty wynik dekodowania RAW');
    const { width: w, height: h, data, colors } = d;
    const c = makeCanvas(w, h);
    const x = ctx2d(c);
    const img = x.createImageData(w, h);
    const out = img.data;
    const n = w * h;
    if (colors === 3) {
      for (let i = 0, j = 0, k = 0; i < n; i++, j += 3, k += 4) {
        out[k] = data[j]; out[k + 1] = data[j + 1]; out[k + 2] = data[j + 2]; out[k + 3] = 255;
      }
    } else if (colors === 1) {
      for (let i = 0, k = 0; i < n; i++, k += 4) { out[k] = out[k + 1] = out[k + 2] = data[i]; out[k + 3] = 255; }
    } else throw new Error('Nieobsługiwana liczba kanałów RAW');
    x.putImageData(img, 0, 0);
    return c;
  } finally {
    try { raw.dispose(); } catch { /* ignoruj */ }
  }
}

async function previewDecode(file) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const jpg = findLargestJpeg(bytes);
  if (!jpg) throw new Error('Nie znaleziono podglądu JPG w pliku RAW');
  const blob = new Blob([jpg], { type: 'image/jpeg' });
  let bmp;
  try { bmp = await createImageBitmap(blob, { imageOrientation: 'from-image' }); }
  catch { throw new Error('Podgląd w pliku RAW jest uszkodzony'); }
  // orientacja zapisana w kontenerze RAW (podgląd zwykle jej nie ma)
  let o = 1;
  try { const { default: exifr } = await import('exifr'); o = (await exifr.orientation(file)) || 1; } catch { /* brak */ }
  // jeśli sam podgląd ma już orientację, createImageBitmap zastosował ją – nie dubluj
  let own = 1;
  try { const { default: exifr } = await import('exifr'); own = (await exifr.orientation(blob)) || 1; } catch { /* brak */ }
  if (own === 1 && o > 1) {
    const rotated = applyOrientation(bmp, bmp.width, bmp.height, o);
    bmp.close?.();
    return rotated;
  }
  return bmp;
}

/** Zwraca { img, width, height, note } */
export async function decodeRaw(file) {
  let note = '';
  let img;
  if (crossOriginIsolated) {
    try { img = await fullDecode(file); }
    catch (e) { console.warn('RAW: pełne dekodowanie nieudane, używam podglądu', e); note = 'Użyto podglądu JPG zapisanego w pliku RAW (pełne dekodowanie się nie powiodło).'; }
  } else {
    note = 'Użyto podglądu JPG zapisanego w pliku RAW (pełny dekoder RAW jest w tej sesji niedostępny – odśwież stronę, jeśli chcesz go użyć).';
  }
  if (!img) img = await previewDecode(file);
  return { img, width: img.width, height: img.height, note };
}
