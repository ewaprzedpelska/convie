// Drobne narzędzia: formatowanie wagi (po polsku), nazwy plików.
export function formatBytes(n) {
  if (n == null || isNaN(n)) return '–';
  const f = (v, d) => v.toFixed(d).replace('.', ',');
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${f(n / 1024, n < 10 * 1024 ? 1 : 0)} KB`;
  if (n < 1024 * 1024 * 1024) return `${f(n / 1024 / 1024, n < 10 * 1024 * 1024 ? 1 : 0)} MB`;
  return `${f(n / 1024 / 1024 / 1024, 2)} GB`;
}

export function splitName(name) {
  const i = name.lastIndexOf('.');
  return i > 0 ? { base: name.slice(0, i), ext: name.slice(i + 1).toLowerCase() } : { base: name, ext: '' };
}

export const OUT_EXT = { jpg: 'jpg', webp: 'webp', png: 'png' };
export const OUT_MIME = { jpg: 'image/jpeg', webp: 'image/webp', png: 'image/png' };

/** IMG_2041.HEIC -> IMG_2041-s.jpg */
export function outputName(name, format) {
  return `${splitName(name).base}-s.${OUT_EXT[format]}`;
}

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const tick = () => new Promise((r) => setTimeout(r, 0)); // oddaj sterowanie przeglądarce

/** Pula: wykonuje zadania z ograniczoną równoległością. */
export async function runPool(items, limit, worker) {
  let i = 0;
  const lanes = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (i < items.length) {
      const idx = i++;
      await worker(items[idx], idx);
    }
  });
  await Promise.all(lanes);
}
