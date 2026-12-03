// Wyszukuje w pliku (DNG, CR3, inne RAW) największy osadzony JPG – to podgląd zapisany przez aparat.
function jpegLength(b, start) {
  let i = start + 2;
  const n = b.length;
  while (i + 4 <= n) {
    if (b[i] !== 0xff) return 0;
    const m = b[i + 1];
    if (m === 0xd9) return i + 2 - start;
    if (m === 0xff) { i++; continue; }
    if (m === 0x01 || (m >= 0xd0 && m <= 0xd7)) { i += 2; continue; }
    const len = (b[i + 2] << 8) | b[i + 3];
    if (len < 2) return 0;
    i += 2 + len;
    if (m === 0xda) {
      // dane entropijskie: szukaj następnego markera innego niż RST / wypełnienie
      while (i + 1 < n) {
        if (b[i] === 0xff) {
          const nx = b[i + 1];
          if (nx === 0x00 || (nx >= 0xd0 && nx <= 0xd7)) { i += 2; continue; }
          if (nx === 0xff) { i++; continue; }
          break;
        }
        i++;
      }
    }
  }
  return 0;
}

export function findLargestJpeg(bytes) {
  let best = null;
  const n = bytes.length;
  for (let i = 0; i < n - 4; i++) {
    if (bytes[i] === 0xff && bytes[i + 1] === 0xd8 && bytes[i + 2] === 0xff) {
      const len = jpegLength(bytes, i);
      if (len > 2000 && (!best || len > best.len)) best = { start: i, len };
      if (len > 0) i += Math.min(len, 64) - 1; // nie wchodź w środek (miniatura wewnątrz EXIF jest osobna)
    }
  }
  return best ? bytes.subarray(best.start, best.start + best.len) : null;
}
