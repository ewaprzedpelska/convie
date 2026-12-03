// Szybkie szacowanie wagi "po" ze zmniejszonej kopii roboczej.
// Gdy docelowe wymiary mieszczą się w kopii roboczej, wynik jest wiarygodny (bez "~").
// Gdy są większe (np. "Pełny rozmiar"), wynik jest przybliżony ("~") do czasu finalnego zapisu.
import { targetSize, processSource } from './process.js';

export async function estimateItem(item, s, signal) {
  const src = item.proxy;
  const { w: tw, h: th } = targetSize(item.origW, item.origH, s.resizeOn ? s.maxSide : 0);
  const fits = tw <= src.width && th <= src.height;
  const ew = fits ? tw : src.width, eh = fits ? th : src.height;
  const factor = fits ? 1 : (tw * th) / (ew * eh);
  const limitBytes = s.limitOn ? (s.limitKB * 1024) / factor : null;
  const exifBytes = s.format === 'jpg' && s.keepExif ? item.exifBytes : null;
  const r = await processSource(src, ew, eh, s, { exifBytes, limitBytes, signal });
  // rzeczywiste wymiary wyniku (przy limicie wagi mogły się zmniejszyć)
  const k = tw / ew;
  return { bytes: Math.round(r.blob.size * factor), exact: fits, width: Math.round(r.width * k), height: Math.round(r.height * k) };
}
