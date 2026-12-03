// EXIF: domyślnie usuwany (canvas go nie zapisuje). Opcja "zachowaj EXIF" działa tylko dla JPG.
// Dla źródeł JPG kopiujemy oryginalny EXIF; dla HEIC/TIFF/RAW przenosimy najważniejsze pola.
import { splitName } from './util.js';

let piexifP = null;
const getPiexif = () => (piexifP ||= import('piexifjs').then((m) => m.default || m));

function binStr(u8) {
  let s = '';
  for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
  return s;
}
const strToU8 = (s) => { const u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; };

function rational(x, maxDen = 1000000) {
  if (!isFinite(x) || x <= 0) return [0, 1];
  if (x >= 1) { const d = x > 1000 ? 1 : 100; return [Math.round(x * d), d]; }
  const inv = Math.round(1 / x);
  if (Math.abs(1 / inv - x) / x < 0.02) return [1, inv];
  return [Math.round(x * maxDen), maxDen];
}
function dms(v) {
  v = Math.abs(v);
  const d = Math.floor(v), m = Math.floor((v - d) * 60), s = (v - d - m / 60) * 3600;
  return [[d, 1], [m, 1], [Math.round(s * 10000), 10000]];
}
const pad = (n) => String(n).padStart(2, '0');
function exifDate(v) {
  if (v instanceof Date) return `${v.getFullYear()}:${pad(v.getMonth() + 1)}:${pad(v.getDate())} ${pad(v.getHours())}:${pad(v.getMinutes())}:${pad(v.getSeconds())}`;
  return typeof v === 'string' ? v : null;
}

async function fromJpeg(file, P) {
  const head = new Uint8Array(await file.slice(0, 512 * 1024).arrayBuffer());
  const exif = P.load(binStr(head));
  const z = exif['0th'] || (exif['0th'] = {});
  z[P.ImageIFD.Orientation] = 1; // piksele są już obrócone
  exif['1st'] = {};
  delete exif.thumbnail;
  const e = exif.Exif || (exif.Exif = {});
  delete e[P.ExifIFD.PixelXDimension];
  delete e[P.ExifIFD.PixelYDimension];
  delete e[P.ExifIFD.MakerNote]; // często duży lub nietypowy – piexif bywa przy nim zawodny
  return exif;
}

async function fromOther(file, P) {
  const { default: exifr } = await import('exifr');
  const t = await exifr.parse(file, { tiff: true, exif: true, gps: false, mergeOutput: true, reviveValues: false });
  if (!t) return null;
  const exif = { '0th': {}, Exif: {}, GPS: {} };
  const z = exif['0th'], e = exif.Exif;
  if (t.Make) z[P.ImageIFD.Make] = String(t.Make);
  if (t.Model) z[P.ImageIFD.Model] = String(t.Model);
  z[P.ImageIFD.Orientation] = 1;
  const dt = exifDate(t.DateTimeOriginal);
  if (dt) e[P.ExifIFD.DateTimeOriginal] = dt;
  if (t.ExposureTime) e[P.ExifIFD.ExposureTime] = rational(+t.ExposureTime);
  if (t.FNumber) e[P.ExifIFD.FNumber] = rational(+t.FNumber);
  if (t.ISO || t.ISOSpeedRatings) e[P.ExifIFD.ISOSpeedRatings] = Math.round(+(t.ISO || t.ISOSpeedRatings));
  if (t.FocalLength) e[P.ExifIFD.FocalLength] = rational(+t.FocalLength);
  if (t.LensModel) e[P.ExifIFD.LensModel] = String(t.LensModel);
  try {
    const g = await exifr.gps(file);
    if (g && isFinite(g.latitude) && isFinite(g.longitude)) {
      exif.GPS[P.GPSIFD.GPSLatitudeRef] = g.latitude >= 0 ? 'N' : 'S';
      exif.GPS[P.GPSIFD.GPSLatitude] = dms(g.latitude);
      exif.GPS[P.GPSIFD.GPSLongitudeRef] = g.longitude >= 0 ? 'E' : 'W';
      exif.GPS[P.GPSIFD.GPSLongitude] = dms(g.longitude);
    }
  } catch { /* brak GPS */ }
  return exif;
}

/** Zwraca bajty EXIF (Uint8Array, gotowe do wstawienia) albo null. */
export async function buildExif(file) {
  try {
    const P = await getPiexif();
    const { ext } = splitName(file.name);
    const isJpg = ext === 'jpg' || ext === 'jpeg' || file.type === 'image/jpeg';
    const exif = isJpg ? await fromJpeg(file, P) : await fromOther(file, P);
    if (!exif) return null;
    return strToU8(P.dump(exif));
  } catch (e) {
    console.warn('EXIF: nie udało się przygotować metadanych', e);
    return null;
  }
}

/** Wstawia EXIF do JPG (Blob -> Blob). */
export async function insertExif(blob, exifBytes) {
  if (!exifBytes) return blob;
  const P = await getPiexif();
  const jpg = binStr(new Uint8Array(await blob.arrayBuffer()));
  const out = P.insert(binStr(exifBytes), jpg);
  return new Blob([strToU8(out)], { type: 'image/jpeg' });
}
