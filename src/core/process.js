// Silnik: źródło -> zmniejszenie (nigdy w górę) -> kodowanie, z opcjonalnym limitem wagi pliku.
import { renderScaled, encodeCanvas } from './canvas.js';
import { insertExif } from './exif.js';

export const MIN_Q_FOR_LIMIT = 40; // poniżej tej jakości zamiast dalej psuć obraz zmniejszamy wymiary

/** Docelowe wymiary dla ustawienia "dłuższy bok"; nigdy nie powiększa. */
export function targetSize(w, h, maxSide) {
  const m = Math.max(w, h);
  if (!maxSide || m <= maxSide) return { w, h };
  const s = maxSide / m;
  return { w: Math.max(1, Math.round(w * s)), h: Math.max(1, Math.round(h * s)) };
}

/**
 * @param source {img,width,height}
 * @param tw,th  docelowe wymiary
 * @param s      ustawienia {format, quality, limitOn, limitBytes, keepExif}
 * @param exifBytes opcjonalnie
 * @param limitBytes efektywny limit (może być skalowany przy szacowaniu)
 */
export async function processSource(source, tw, th, s, { exifBytes = null, limitBytes = null, signal } = {}) {
  const opaque = s.format === 'jpg';
  const useExif = s.format === 'jpg' && s.keepExif && exifBytes;
  const exifLen = useExif ? exifBytes.length + 10 : 0;
  const render = (sc) => renderScaled(source.img, source.width, source.height, tw * sc, th * sc, { opaque });
  const check = () => { if (signal?.aborted) throw new DOMException('aborted', 'AbortError'); };

  let canvas, blob, quality = s.quality;
  const finish = async (b, c, q) => {
    const out = { blob: useExif ? await insertExif(b, exifBytes) : b, width: c.width, height: c.height, quality: q };
    c.width = c.height = 0;
    return out;
  };

  if (!s.limitOn || !limitBytes) {
    canvas = render(1);
    check();
    blob = await encodeCanvas(canvas, s.format, s.quality);
    return finish(blob, canvas, s.quality);
  }

  const limit = limitBytes - exifLen;
  let scale = 1;
  for (let guard = 0; guard < 40; guard++) {
    check();
    canvas = render(scale);
    if (s.format === 'png') {
      blob = await encodeCanvas(canvas, 'png');
      if (blob.size <= limit || canvas.width <= 16) return finish(blob, canvas, null);
      scale *= Math.max(0.5, Math.min(0.9, Math.sqrt(limit / blob.size) * 0.97));
      canvas.width = canvas.height = 0;
      continue;
    }
    const maxQ = Math.max(1, s.quality);
    const loQ = Math.min(MIN_Q_FOR_LIMIT, maxQ);
    // najpierw najwyższa dozwolona jakość – często od razu się mieści
    let top = await encodeCanvas(canvas, s.format, maxQ);
    if (top.size <= limit) return finish(top, canvas, maxQ);
    let low = await encodeCanvas(canvas, s.format, loQ);
    if (low.size > limit && canvas.width > 16) {
      // za duże nawet przy jakości ~40: zmniejsz wymiary stopniowo
      scale *= Math.max(0.5, Math.min(0.9, Math.sqrt(limit / low.size) * 0.97));
      canvas.width = canvas.height = 0;
      continue;
    }
    // wyszukiwanie binarne najwyższej jakości, przy której plik się mieści
    let lo = loQ, hi = maxQ, best = low;
    while (hi - lo > 1) {
      check();
      const mid = (lo + hi) >> 1;
      const b = await encodeCanvas(canvas, s.format, mid);
      if (b.size <= limit) { lo = mid; best = b; } else hi = mid;
    }
    return finish(best, canvas, lo);
  }
  return finish(blob, canvas, quality);
}
