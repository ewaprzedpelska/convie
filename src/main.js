import './styles/main.css';
import { blockSlider } from './ui/blockSlider.js';
import { ACCEPT, decodeFile, isSupported, releaseSource } from './core/decode.js';
import { estimateItem } from './core/estimate.js';
import { exportAll, ZIP_THRESHOLD, saveBlob } from './core/export.js';
import { buildExif } from './core/exif.js';
import { PRESETS, loadSettings, saveSettings, settingsKey, clamp, loadUserPresets, saveUserPresets, PRESET_FIELDS, describe } from './core/presets.js';
import { formatBytes, runPool, outputName } from './core/util.js';
import { makeCanvas, ctx2d } from './core/canvas.js';

const $ = (id) => document.getElementById(id);
const PROXY_SIDE = 2048;            // kopia robocza do szybkiego szacowania
const PROXY_BUDGET = 500 * 1024 * 1024; // ile pamięci wolno zająć kopiom roboczym

const state = { items: [], settings: loadSettings(), busy: false, nextId: 1, ctrl: null, running: false, status: 'gotowe' };
const S = () => state.settings;

// iPhone/iPad: strona nie może sama zapisać do Zdjęć, ale arkusz udostępniania ma "Zapisz obraz".
const isIOS = localStorage.getItem('convie.forceShare') === '1' || /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const canShareFiles = () => { try { return isIOS && !!navigator.canShare && navigator.canShare({ files: [new File([new Blob(['x'])], 'a.jpg', { type: 'image/jpeg' })] }); } catch { return false; } };
const curKey = () => settingsKey(S());

/* ---------- ustawienia: UI ---------- */
const qSlider = blockSlider($('quality'), { min: 1, max: 100, value: S().quality, label: 'Jakość', onInput: (v) => { S().quality = v; manual(); } });
const sSlider = blockSlider($('maxSide'), { min: 200, max: 6000, step: 50, value: clamp(S().maxSide, 200, 6000), label: 'Dłuższy bok', onInput: (v) => { S().maxSide = v; manual(); } });

function manual() { S().preset = 'custom'; changed(); }

let userPresets = loadUserPresets();

function allPresets() {
  return [
    ...Object.entries(PRESETS).map(([k, p]) => ({ key: k, label: p.label, hint: p.hint, user: false })),
    ...userPresets.map((p) => ({ key: 'user:' + p.id, label: p.name, hint: describe(p), user: true, id: p.id })),
  ];
}

// Jedna lista presetów używana w dropdownie przy ustawieniach i w menu "Presety".
function fillPresetList(host, { listbox }) {
  host.innerHTML = '';
  for (const p of allPresets()) {
    const row = document.createElement('div');
    row.className = 'prow';
    const b = document.createElement('button');
    b.className = 'pitem';
    if (listbox) { b.setAttribute('role', 'option'); b.setAttribute('aria-selected', String(S().preset === p.key)); }
    b.innerHTML = '<span class="pn"></span><span class="hint"></span>';
    b.querySelector('.pn').textContent = (S().preset === p.key ? '■ ' : '') + p.label;
    b.querySelector('.hint').textContent = p.hint;
    b.onclick = () => { applyPreset(p.key); closeMenus(); };
    row.appendChild(b);
    if (p.user) {
      const d = document.createElement('button');
      d.className = 'pdel'; d.textContent = 'x'; d.title = `Usuń preset „${p.label}”`; d.setAttribute('aria-label', `Usuń preset ${p.label}`);
      d.onclick = (e) => { e.stopPropagation(); deleteUserPreset(p.id); };
      row.appendChild(d);
    }
    host.appendChild(row);
  }
  const hr = document.createElement('hr'); host.appendChild(hr);
  const save = document.createElement('button');
  save.className = 'pitem save'; save.textContent = '+ Zapisz jako własny preset…';
  save.onclick = () => { closeMenus(); openSavePreset(); };
  host.appendChild(save);
}

function buildPresetButtons() {
  fillPresetList($('preset-menu'), { listbox: true });
  fillPresetList($('menu-presets'), { listbox: false });
  const cur = allPresets().find((p) => p.key === S().preset);
  $('preset-name').textContent = cur ? cur.label : 'własny (ręczne ustawienia)';
}

function applyPreset(key) {
  if (key.startsWith('user:')) {
    const p = userPresets.find((u) => 'user:' + u.id === key);
    if (!p) return;
    for (const f of PRESET_FIELDS) S()[f] = p[f];
    S().preset = key;
  } else {
    const p = PRESETS[key];
    Object.assign(S(), { preset: key, format: p.format, quality: p.quality, resizeOn: p.resizeOn, maxSide: p.maxSide });
  }
  changed();
}

function deleteUserPreset(id) {
  userPresets = userPresets.filter((p) => p.id !== id);
  saveUserPresets(userPresets);
  if (S().preset === 'user:' + id) S().preset = 'custom';
  saveSettings(S());
  buildPresetButtons();
}

const saveDlg = $('dlg-save');
function openSavePreset() {
  const s = S();
  $('save-summary').textContent = describe(s) + (s.format === 'jpg' && s.keepExif ? ', z EXIF' : '');
  $('preset-name-input').value = '';
  saveDlg.showModal();
  $('preset-name-input').focus();
}
$('save-cancel').onclick = () => saveDlg.close();
$('save-form').onsubmit = (e) => {
  const name = $('preset-name-input').value.trim().slice(0, 40);
  if (!name) { e.preventDefault(); $('preset-name-input').focus(); return; }
  const s = S();
  const data = {}; for (const f of PRESET_FIELDS) data[f] = s[f];
  const existing = userPresets.find((p) => p.name.toLowerCase() === name.toLowerCase());
  const id = existing ? existing.id : Date.now().toString(36);
  userPresets = existing ? userPresets.map((p) => (p.id === id ? { id, name: existing.name, ...data } : p)) : [...userPresets, { id, name, ...data }];
  saveUserPresets(userPresets);
  s.preset = 'user:' + id;
  saveSettings(s);
  syncUI();
  setStatus(`zapisano preset „${name}”`, 4000);
};

// dropdown presetów przy ustawieniach
$('preset-btn').onclick = (e) => {
  e.stopPropagation();
  const m = $('preset-menu'); const open = m.hidden; closeMenus();
  if (open) { buildPresetButtons(); m.hidden = false; $('preset-btn').setAttribute('aria-expanded', 'true'); }
};

function syncUI() {
  const s = S();
  buildPresetButtons();
  document.querySelectorAll('#format button').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.v === s.format)));
  qSlider.set(s.quality);
  $('quality-val').textContent = s.format === 'png' ? '–' : s.quality;
  qSlider.setDisabled(s.format === 'png');
  $('quality-label').textContent = s.limitOn && s.format !== 'png' ? 'Jakość (maksymalna)' : 'Jakość';
  $('quality-note').textContent = s.format === 'png' ? 'PNG jest bezstratny – jakość nie ma tu znaczenia.' : '';
  $('resizeOn').checked = s.resizeOn;
  sSlider.set(clamp(s.maxSide, 200, 6000));
  sSlider.setDisabled(!s.resizeOn);
  const num = $('maxSideNum'); if (document.activeElement !== num) num.value = s.maxSide; num.disabled = !s.resizeOn;
  $('limitOn').checked = s.limitOn;
  const lk = $('limitKB'); if (document.activeElement !== lk) lk.value = s.limitKB; lk.disabled = !s.limitOn;
  $('limit-note').textContent = s.format === 'png'
    ? 'PNG nie ma jakości – przy limicie zmniejszam wymiary, aż plik się zmieści.'
    : 'Dobieram najwyższą jakość (do ustawionej wyżej), przy której plik się zmieści. Jeśli przy ok. 40 to za mało – zmniejszam wymiary.';
  const ex = $('keepExif');
  ex.checked = s.keepExif && s.format === 'jpg';
  ex.disabled = s.format !== 'jpg';
  $('exif-note').textContent = s.format === 'jpg'
    ? (s.keepExif ? 'Zostaną: aparat, data, ustawienia zdjęcia i GPS. Orientacja jest już poprawiona.' : 'Domyślnie metadane (w tym lokalizacja) są usuwane.')
    : 'Tylko dla JPG – WebP i PNG nie zapisują tu EXIF, więc metadane zawsze są usuwane.';
}

function changed() {
  saveSettings(S());
  syncUI();
  for (const it of state.items) it.final = null;
  clearShare();
  state.ctrl?.abort();            // przerwij nieaktualne szacowanie
  renderAll();
  schedule();
}

document.querySelectorAll('#format button').forEach((b) => (b.onclick = () => { S().format = b.dataset.v; manual(); }));
$('resizeOn').onchange = (e) => { S().resizeOn = e.target.checked; manual(); };
$('maxSideNum').oninput = (e) => { const v = +e.target.value; if (v >= 100) { S().maxSide = clamp(v, 100, 20000); S().preset = 'custom'; saveSettings(S()); syncUIKeepFocus(); changedSoft(); } };
const touchUser = () => { if (S().preset.startsWith('user:')) S().preset = 'custom'; };
$('limitOn').onchange = (e) => { touchUser(); S().limitOn = e.target.checked; changed(); };
$('limitKB').oninput = (e) => { const v = +e.target.value; if (v >= 10) { touchUser(); S().limitKB = clamp(v, 10, 100000); changedSoft(); } };
$('keepExif').onchange = (e) => { touchUser(); S().keepExif = e.target.checked; changed(); };
function syncUIKeepFocus() { syncUI(); }
function changedSoft() { saveSettings(S()); clearShare(); for (const it of state.items) it.final = null; state.ctrl?.abort(); renderAll(); schedule(); }

/* ---------- lista zdjęć ---------- */
function addFiles(fileList) {
  const files = [...fileList];
  const ok = files.filter(isSupported);
  const skipped = files.length - ok.length;
  for (const f of ok) {
    const it = { id: state.nextId++, file: f, name: f.name, size: f.size, status: 'new', proxy: null, thumb: '', origW: 0, origH: 0, est: null, estKey: '', final: null, exifBytes: null, error: '', note: '', exporting: false, locked: false };
    it.el = makeRow(it);
    $('list').appendChild(it.el);
    state.items.push(it);
  }
  if (skipped) setStatus(`pominięto ${skipped} ${skipped === 1 ? 'plik' : 'pliki'} (nieobsługiwany format)`, 5000);
  renderAll();
  schedule();
}

function makeRow(it) {
  const li = document.createElement('li');
  li.className = 'item';
  li.innerHTML = `<div class="thumb"></div><div class="meta"><div class="name"></div><div class="sizes"></div><div class="dims"></div><div class="extra"></div></div><div class="acts"><button class="redo" title="Pobierz jeszcze raz z aktualnymi ustawieniami (wróci do kolejki)" aria-label="Przywróć do pobrania z aktualnymi ustawieniami">↺</button><button class="dl" title="Pobierz to zdjęcie" aria-label="Pobierz to zdjęcie">↓</button><button class="rm" title="Usuń z listy" aria-label="Usuń z listy">x</button></div>`;
  li.querySelector('.rm').onclick = () => removeItem(it);
  li.querySelector('.redo').onclick = () => { it.downloaded = false; renderAll(); };
  li.querySelector('.dl').onclick = () => doExport({ only: [it] });
  li.querySelector('.name').textContent = it.name;
  li.querySelector('.name').title = it.name;
  return li;
}

function removeItem(it) {
  if (state.busy) return;
  releaseProxy(it);
  if (it.thumb) URL.revokeObjectURL(it.thumb);
  it.removed = true;
  it.el.remove();
  state.items = state.items.filter((x) => x !== it);
  renderAll();
}

function releaseProxy(it) { if (it.proxy) { releaseSource(it.proxy); it.proxy = null; } }

const isDownloaded = (it) => !!it.downloaded; // zostaje wygaszone także po zmianie ustawień; ↺ przywraca do kolejki

function afterText(it) {
  const k = curKey();
  if (it.final && it.final.key === k) return { text: formatBytes(it.final.bytes), exact: true, bytes: it.final.bytes, dims: `${it.final.width}×${it.final.height}` };
  if (it.est && it.estKey === k) return { text: (it.est.exact ? '' : '~') + formatBytes(it.est.bytes), exact: it.est.exact, bytes: it.est.bytes, dims: `${it.est.width}×${it.est.height}` };
  return null;
}

function renderItem(it) {
  const el = it.el;
  const done = isDownloaded(it);
  el.classList.toggle('done', done);
  el.querySelector('.dl').hidden = it.status !== 'ready' || state.busy;
  el.querySelector('.redo').hidden = !done || state.busy;
  const th = el.querySelector('.thumb');
  th.style.backgroundImage = it.thumb ? `url(${it.thumb})` : '';
  th.textContent = it.status === 'error' ? '!' : '';
  th.classList.toggle('busy', it.status === 'new' || it.status === 'decoding');
  const sizes = el.querySelector('.sizes'), dims = el.querySelector('.dims'), extra = el.querySelector('.extra');
  extra.innerHTML = '';
  if (it.status === 'error') {
    sizes.textContent = formatBytes(it.size);
    dims.textContent = '';
    const e = document.createElement('span'); e.className = 'err'; e.textContent = it.error || 'Błąd'; extra.appendChild(e);
    return;
  }
  const a = afterText(it);
  const head = `${formatBytes(it.size)} → `;
  if (it.exporting) { sizes.textContent = head + 'zapisuję…'; sizes.classList.add('busy'); }
  else {
    sizes.classList.remove('busy');
    if (a) {
      const pct = it.size ? Math.round((1 - a.bytes / it.size) * 100) : 0;
      sizes.textContent = head + a.text + (it.size ? `  (${pct > 0 ? '−' + pct : '+' + Math.abs(pct)}%)` : '');
    } else sizes.textContent = head + (it.status === 'ready' ? 'liczę…' : 'wczytuję…');
  }
  dims.textContent = it.origW ? `${it.origW}×${it.origH}${a ? ' → ' + a.dims : ''}` : '';
  if (done) { const b = document.createElement('span'); b.className = 'infobadge ok'; b.textContent = '✓ pobrano'; extra.appendChild(b); }
  if (it.note) { const b = document.createElement('span'); b.className = 'infobadge'; b.textContent = 'podgląd z pliku RAW'; b.title = it.note; extra.appendChild(b); }
}

function renderAll() {
  const items = state.items;
  items.forEach(renderItem);
  const good = items.filter((i) => i.status !== 'error');
  $('count').textContent = items.length ? `(${items.length})` : '';
  const dz = $('drop'); dz.classList.toggle('compact', items.length > 0);
  // sumy
  if (!good.length) $('totals').textContent = 'Razem: –';
  else {
    const before = good.reduce((n, i) => n + i.size, 0);
    let after = 0, approx = false, pending = 0;
    for (const it of good) { const a = afterText(it); if (!a) { pending++; after += it.size * 0; continue; } after += a.bytes; if (!a.exact) approx = true; }
    const pct = before ? Math.round((1 - after / before) * 100) : 0;
    $('totals').textContent = `Razem: ${formatBytes(before)} → ${approx || pending ? '~' : ''}${formatBytes(after)}${pending ? ` (liczę, brakuje ${pending})` : pct > 0 ? `  (−${pct}%)` : ''}`;
  }
  const readyItems = items.filter((i) => i.status === 'ready');
  const pending = readyItems.filter((i) => !isDownloaded(i)).length;
  const downloaded = readyItems.length - pending;
  $('btn-export').disabled = state.busy || !pending;
  $('btn-export').textContent = readyItems.length && !pending ? 'Wszystko pobrane' : pending >= ZIP_THRESHOLD && !canShareFiles() ? 'Konwertuj i pobierz ZIP' : downloaded ? `${canShareFiles() ? 'Konwertuj nowe' : 'Pobierz nowe'} (${pending})` : canShareFiles() ? 'Konwertuj' : 'Konwertuj i pobierz';
  $('listfoot').hidden = !downloaded;
  $('listfoot-text').textContent = `Pobrano: ${downloaded} z ${readyItems.length}`;
  $('btn-redo').disabled = state.busy;
  $('btn-clear').disabled = state.busy || !items.length;
  updateStatus();
}

/* ---------- pasek stanu ---------- */
let statusTimer = 0;
function setStatus(t, ms = 0) { state.status = t; updateStatus(); clearTimeout(statusTimer); if (ms) statusTimer = setTimeout(() => { state.status = ''; updateStatus(); }, ms); }
function updateStatus() {
  const n = state.items.length;
  $('status-l').textContent = `${n} ${n === 1 ? 'obiekt' : n >= 2 && n <= 4 ? 'obiekty' : 'obiektów'}`;
  const decoding = state.items.filter((i) => i.status === 'new' || i.status === 'decoding').length;
  const est = state.items.filter((i) => i.status === 'ready' && !afterText(i)).length;
  let r = state.status;
  if (!r) r = state.busy ? 'przetwarzam…' : decoding ? `wczytuję (zostało ${decoding})…` : est ? `liczę wagę (zostało ${est})…` : 'gotowe';
  $('status-r').textContent = r;
}

/* ---------- praca w tle: wczytywanie i szacowanie ---------- */
let timer = 0;
function schedule() { clearTimeout(timer); timer = setTimeout(work, 300); }

function needsWork(it) {
  if (it.removed || it.status === 'error') return false;
  if (it.status === 'new') return true;
  return it.estKey !== curKey();
}

function trackProxyBudget(current) {
  let total = 0;
  const withProxy = state.items.filter((i) => i.proxy);
  for (const i of withProxy) total += i.proxy.width * i.proxy.height * 4;
  for (const i of withProxy) {
    if (total <= PROXY_BUDGET) break;
    if (i === current || i.locked) continue;
    total -= i.proxy.width * i.proxy.height * 4;
    releaseProxy(i); // zostanie wczytana ponownie, gdy będzie potrzebna
  }
}

async function makeThumb(source) {
  const s = 112 / Math.max(source.width, source.height);
  const c = makeCanvas(Math.max(1, source.width * Math.min(1, s)), Math.max(1, source.height * Math.min(1, s)));
  ctx2d(c).drawImage(source.img, 0, 0, c.width, c.height);
  const blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.7));
  return blob ? URL.createObjectURL(blob) : '';
}

async function work() {
  if (state.running || state.busy) return;
  state.running = true;
  try {
    for (let round = 0; round < 50; round++) {
      const todo = state.items.filter(needsWork);
      if (!todo.length || state.busy) break;
      const ctrl = (state.ctrl = new AbortController());
      const key = curKey();
      const settings = { ...S() };
      await runPool(todo, 2, async (it) => {
        if (ctrl.signal.aborted || it.removed) return;
        it.locked = true;
        try {
          if (!it.proxy) {
            if (it.status === 'new') { it.status = 'decoding'; renderItem(it); }
            const d = await decodeFile(it.file, { maxSide: PROXY_SIDE });
            if (it.removed) { releaseSource(d.source); return; }
            it.proxy = d.source; it.origW = d.origWidth; it.origH = d.origHeight; it.note = d.note;
            if (!it.thumb) it.thumb = await makeThumb(d.source);
            it.status = 'ready';
            trackProxyBudget(it);
          }
          if (settings.format === 'jpg' && settings.keepExif && !it.exifBytes) it.exifBytes = await buildExif(it.file);
          const est = await estimateItem(it, settings, ctrl.signal);
          if (!ctrl.signal.aborted && settingsKey(settings) === curKey()) { it.est = est; it.estKey = key; }
        } catch (e) {
          if (e?.name !== 'AbortError') { it.status = 'error'; it.error = e?.message || 'Błąd'; }
        } finally { it.locked = false; renderItem(it); renderAll(); }
      });
      await new Promise((r) => setTimeout(r, 0));
    }
  } finally { state.running = false; renderAll(); }
}

/* ---------- zapis do Zdjęć (iPhone) ---------- */
function clearShare() { state.share = null; $('sharebar').hidden = true; }
function showShare(files) {
  state.share = files;
  $('share-text').textContent = `Gotowe do zapisu: ${files.length} ${files.length === 1 ? 'zdjęcie' : files.length % 10 >= 2 && files.length % 10 <= 4 && (files.length % 100 < 12 || files.length % 100 > 14) ? 'zdjęcia' : 'zdjęć'}`;
  $('sharebar').hidden = false;
  $('sharebar').scrollIntoView({ block: 'nearest', behavior: 'smooth' }); // jeśli ktoś przewinął listę, pokaż pasek zapisu
}
$('share-photos').onclick = async () => {
  const list = state.share; if (!list?.length) return;
  const files = list.map((f) => new File([f.blob], f.name, { type: f.blob.type }));
  try {
    await navigator.share({ files });
    list.forEach((f) => (f.item.downloaded = true));
    clearShare(); renderAll(); setStatus('zapisano – wybierz „Zapisz obraz”, aby trafiło do Zdjęć', 6000);
  } catch (e) {
    if (e?.name !== 'AbortError') setStatus('nie udało się otworzyć udostępniania – użyj „Pobierz jako pliki”', 8000);
  }
};
$('share-files').onclick = () => {
  const list = state.share; if (!list?.length) return;
  list.forEach((f, i) => setTimeout(() => saveBlob(f.blob, f.name), i * 350));
  list.forEach((f) => (f.item.downloaded = true));
  clearShare(); renderAll();
};

/* ---------- eksport ---------- */
async function doExport({ all = false, only = null } = {}) {
  const items = (only || state.items).filter((i) => i.status === 'ready' && (all || only || !isDownloaded(i)));
  if (!items.length || state.busy) return;
  state.busy = true; state.ctrl?.abort();
  while (state.running) await new Promise((r) => setTimeout(r, 50));
  const bar = $('progress'), fill = $('progress-bar'), txt = $('progress-text');
  bar.hidden = false; fill.style.width = '0%'; txt.textContent = `0 / ${items.length}`;
  renderAll();
  try {
    const res = await exportAll(items, { ...S() }, {
      collect: canShareFiles(),
      onItem: (it, st) => { it.exporting = st === 'working'; if (st === 'error') { it.status = 'error'; } renderItem(it); },
      onProgress: (n, t) => { fill.style.width = `${(n / t) * 100}%`; txt.textContent = `${n} / ${t}`; },
    });
    for (const it of res.items) it.downloaded = true;
    if (res.files?.length) { showShare(res.files); setStatus(`gotowe – kliknij „Zapisz w Zdjęciach”${res.failed ? `, błędy: ${res.failed}` : ''}`, 0); }
    else if (res.done) setStatus(`gotowe – ${res.zip ? 'pobrano ZIP' : 'pobrano ' + res.done}${res.failed ? `, błędy: ${res.failed}` : ''}`, 8000);
    else setStatus(res.failed ? 'nie udało się przetworzyć plików' : 'przerwano', 8000);
  } catch (e) {
    console.error(e); setStatus('błąd: ' + (e?.message || e), 8000);
  } finally {
    state.busy = false; items.forEach((i) => (i.exporting = false));
    setTimeout(() => { bar.hidden = true; }, 1200);
    renderAll(); schedule();
  }
}

function clearAll() {
  if (state.busy) return;
  clearShare();
  state.ctrl?.abort();
  for (const it of state.items) { releaseProxy(it); if (it.thumb) URL.revokeObjectURL(it.thumb); it.removed = true; }
  state.items = []; $('list').innerHTML = '';
  renderAll();
}

/* ---------- wrzucanie plików ---------- */
const fileInput = $('file');
fileInput.accept = ACCEPT;
$('drop').onclick = () => fileInput.click();
$('drop').onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fileInput.click(); } };
fileInput.onchange = () => { addFiles(fileInput.files); fileInput.value = ''; };
let dragDepth = 0;
const hasFiles = (e) => [...(e.dataTransfer?.types || [])].includes('Files');
window.addEventListener('dragenter', (e) => { if (!hasFiles(e)) return; e.preventDefault(); dragDepth++; $('veil').hidden = false; $('drop').classList.add('over'); });
window.addEventListener('dragover', (e) => { if (hasFiles(e)) e.preventDefault(); });
window.addEventListener('dragleave', (e) => { if (!hasFiles(e)) return; if (--dragDepth <= 0) { dragDepth = 0; $('veil').hidden = true; $('drop').classList.remove('over'); } });
window.addEventListener('drop', (e) => { if (!hasFiles(e)) return; e.preventDefault(); dragDepth = 0; $('veil').hidden = true; $('drop').classList.remove('over'); addFiles(e.dataTransfer.files); });

$('btn-export').onclick = () => doExport();
$('btn-redo').onclick = () => doExport({ all: true });
$('btn-clear').onclick = clearAll;

/* ---------- menu i okna ---------- */
function closeMenus() { document.querySelectorAll('.mpanel').forEach((p) => (p.hidden = true)); document.querySelectorAll('.mbtn, .pselect').forEach((b) => b.setAttribute('aria-expanded', 'false')); }
document.querySelectorAll('.mbtn').forEach((b) => {
  b.onclick = (e) => {
    e.stopPropagation();
    const p = document.querySelector(`[data-panel="${b.dataset.menu}"]`);
    const open = p.hidden; closeMenus();
    if (open) { p.hidden = false; b.setAttribute('aria-expanded', 'true'); }
  };
});
document.addEventListener('click', closeMenus);
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeMenus(); });

const dlg = $('dlg');
function showDialog(title, html) { $('dlg-title').textContent = title; $('dlg-body').innerHTML = html; dlg.showModal(); }
$('dlg-ok').onclick = $('dlg-x').onclick = () => dlg.close();
document.querySelectorAll('[data-act]').forEach((b) => b.addEventListener('click', () => {
  closeMenus();
  const a = b.dataset.act;
  if (a === 'add') fileInput.click();
  else if (a === 'export') doExport();
  else if (a === 'clear') clearAll();
  else if (a === 'clear-errors') { state.items.filter((i) => i.status === 'error').forEach(removeItem); }
  else if (a === 'about') showDialog('O programie', '<p><b>Convie</b> – konwerter i kompresor zdjęć.</p><p>Wszystko dzieje się lokalnie w tej przeglądarce. Zdjęcia nie są nigdzie wysyłane, a po pierwszym wczytaniu aplikacja działa offline.</p>');
  else if (a === 'formats') showDialog('Obsługiwane formaty', '<p><b>Wejście:</b></p><ul><li>JPG, PNG, WebP, GIF (pierwsza klatka), BMP</li><li>HEIC / HEIF z iPhone\'a</li><li>TIFF</li><li>RAW: DNG, CR3 i inne (dekoder ładuje się dopiero przy pierwszym pliku RAW)</li></ul><p><b>Wyjście:</b> JPG, WebP, PNG.</p>');
}));

/* ---------- start ---------- */
buildPresetButtons();
if (!PRESETS[S().preset] && S().preset !== 'custom' && !userPresets.some((u) => 'user:' + u.id === S().preset)) S().preset = 'custom';
syncUI();
renderAll();

// Service worker: działanie offline + nagłówki potrzebne dekoderowi RAW (wątki wasm)
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  navigator.serviceWorker.register('./sw.js').then(() => {
    if (!crossOriginIsolated && !navigator.serviceWorker.controller) {
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (!sessionStorage.getItem('convie-reloaded') && !state.items.length) { sessionStorage.setItem('convie-reloaded', '1'); location.reload(); }
      });
    }
  }).catch((e) => console.warn('Service worker niedostępny', e));
}

window.__convie = { state, addFiles, outputName };
