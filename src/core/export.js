// Finalny zapis: pełne dekodowanie -> przetwarzanie -> pobranie (osobno albo ZIP od 10 plików).
import { decodeFile, releaseSource } from './decode.js';
import { processSource, targetSize } from './process.js';
import { buildExif } from './exif.js';
import { outputName, runPool, sleep, splitName, OUT_EXT } from './util.js';
import { settingsKey } from './presets.js';

export const ZIP_THRESHOLD = 10;

export function saveBlob(blob, name) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = name; a.rel = 'noopener';
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

/** Przetwarza jeden plik w pełnej rozdzielczości i zapisuje wynik w item.final. */
export async function processFull(item, s, signal) {
  const key = settingsKey(s);
  if (item.final && item.final.key === key) return item.final;
  const dec = await decodeFile(item.file); // pełna rozdzielczość
  try {
    const { w, h } = targetSize(dec.origWidth, dec.origHeight, s.resizeOn ? s.maxSide : 0);
    if (s.format === 'jpg' && s.keepExif && !item.exifBytes) item.exifBytes = await buildExif(item.file);
    const r = await processSource(dec.source, w, h, s, {
      exifBytes: s.format === 'jpg' && s.keepExif ? item.exifBytes : null,
      limitBytes: s.limitOn ? s.limitKB * 1024 : null,
      signal,
    });
    item.final = { key, blob: r.blob, bytes: r.blob.size, width: r.width, height: r.height, quality: r.quality };
    return item.final;
  } finally { releaseSource(dec.source); }
}

function uniqueName(name, used) {
  if (!used.has(name)) { used.add(name); return name; }
  const { base, ext } = splitName(name);
  for (let i = 2; ; i++) { const n = `${base}-${i}.${ext}`; if (!used.has(n)) { used.add(n); return n; } }
}

/**
 * @returns {Promise<{done:number, failed:number, zip:boolean, items:object[]}>}
 */
export async function exportAll(items, s, { onItem, onProgress, signal }) {
  const ok = [];
  let finished = 0, failed = 0;
  await runPool(items, 2, async (item) => {
    if (signal?.aborted) return;
    onItem?.(item, 'working');
    try {
      await processFull(item, s, signal);
      ok.push(item);
      onItem?.(item, 'done');
    } catch (e) {
      if (e?.name === 'AbortError') return;
      failed++;
      item.error = e?.message || 'Błąd przetwarzania';
      onItem?.(item, 'error');
    }
    finished++;
    onProgress?.(finished, items.length);
  });
  if (signal?.aborted || !ok.length) return { done: 0, failed, zip: false, items: [] };
  ok.sort((a, b) => items.indexOf(a) - items.indexOf(b));

  const used = new Set();
  if (ok.length >= ZIP_THRESHOLD) {
    const { default: JSZip } = await import('jszip'); // leniwie
    const zip = new JSZip();
    for (const it of ok) zip.file(uniqueName(outputName(it.name, s.format), used), it.final.blob, { binary: true });
    const blob = await zip.generateAsync({ type: 'blob', compression: 'STORE' });
    const d = new Date();
    const p = (n) => String(n).padStart(2, '0');
    saveBlob(blob, `convie-${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}.zip`);
    return { done: ok.length, failed, zip: true, items: ok };
  }
  for (const it of ok) {
    saveBlob(it.final.blob, uniqueName(outputName(it.name, s.format), used));
    await sleep(350); // przeglądarki wolą pobierania w odstępach
  }
  return { done: ok.length, failed, zip: false, items: ok };
}

export { OUT_EXT };
