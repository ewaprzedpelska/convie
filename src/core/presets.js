export const PRESETS = {
  instagram: { label: 'Instagram', hint: '1080 px, JPG, jakość 85', resizeOn: true, maxSide: 1080, format: 'jpg', quality: 85 },
  mail: { label: 'Mail do klienta', hint: '2048 px, JPG, jakość 80', resizeOn: true, maxSide: 2048, format: 'jpg', quality: 80 },
  www: { label: 'Strona www', hint: '1600 px, WebP, jakość 75', resizeOn: true, maxSide: 1600, format: 'webp', quality: 75 },
  full: { label: 'Pełny rozmiar', hint: 'bez zmniejszania, JPG, jakość 90', resizeOn: false, maxSide: 2048, format: 'jpg', quality: 90 },
};

export const DEFAULTS = { preset: 'mail', format: 'jpg', quality: 80, resizeOn: true, maxSide: 2048, limitOn: false, limitKB: 500, keepExif: false };

const KEY = 'convie.settings.v1';

export function loadSettings() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (!s) return { ...DEFAULTS };
    const m = { ...DEFAULTS, ...s };
    m.format = ['jpg', 'webp', 'png'].includes(m.format) ? m.format : 'jpg';
    m.quality = clamp(+m.quality || DEFAULTS.quality, 1, 100);
    m.maxSide = clamp(+m.maxSide || DEFAULTS.maxSide, 100, 20000);
    m.limitKB = clamp(+m.limitKB || DEFAULTS.limitKB, 10, 100000);
    return m;
  } catch { return { ...DEFAULTS }; }
}
export function saveSettings(s) { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* tryb prywatny */ } }
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

/** Klucz ustawień wpływających na wynik (do unieważniania wyników). */
export function settingsKey(s) {
  return JSON.stringify([s.format, s.format === 'png' ? 0 : s.quality, s.resizeOn ? s.maxSide : 0, s.limitOn ? s.limitKB : 0, s.format === 'jpg' && s.keepExif]);
}

/* ---------- własne presety użytkownika ---------- */
const UKEY = 'convie.userPresets.v1';
export function loadUserPresets() {
  try { const a = JSON.parse(localStorage.getItem(UKEY) || '[]'); return Array.isArray(a) ? a.filter((p) => p && p.id && p.name) : []; } catch { return []; }
}
export function saveUserPresets(list) { try { localStorage.setItem(UKEY, JSON.stringify(list)); } catch { /* tryb prywatny */ } }
export const PRESET_FIELDS = ['format', 'quality', 'resizeOn', 'maxSide', 'limitOn', 'limitKB', 'keepExif'];
export function describe(p) {
  const size = p.resizeOn ? `${p.maxSide} px` : 'pełny rozmiar';
  const q = p.format === 'png' ? '' : `, jakość ${p.quality}`;
  const lim = p.limitOn ? `, max ${p.limitKB} KB` : '';
  return `${size}, ${p.format.toUpperCase()}${q}${lim}`;
}
