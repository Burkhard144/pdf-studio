'use strict';
/* ================= Bibliotheken ================= */
const CDN = {
  pdfjs: ['https://cdn.jsdelivr.net/npm/pdfjs-dist@6.2.108/build/pdf.min.mjs', 'https://unpkg.com/pdfjs-dist@6.2.108/build/pdf.min.mjs'],
  pdfjsWorker: ['https://cdn.jsdelivr.net/npm/pdfjs-dist@6.2.108/build/pdf.worker.min.mjs', 'https://unpkg.com/pdfjs-dist@6.2.108/build/pdf.worker.min.mjs'],
  pdflib: ['https://cdn.jsdelivr.net/npm/pdf-lib@1.17.1/dist/pdf-lib.min.js', 'https://cdnjs.cloudflare.com/ajax/libs/pdf-lib/1.17.1/pdf-lib.min.js', 'https://unpkg.com/pdf-lib@1.17.1/dist/pdf-lib.min.js'],
  fontkit: ['https://cdn.jsdelivr.net/npm/@pdf-lib/fontkit@1.1.1/dist/fontkit.umd.min.js', 'https://unpkg.com/@pdf-lib/fontkit@1.1.1/dist/fontkit.umd.min.js'],
  jszip: ['https://cdn.jsdelivr.net/npm/jszip@3.10.1/dist/jszip.min.js', 'https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js'],
  mammoth: ['https://cdn.jsdelivr.net/npm/mammoth@1.8.0/mammoth.browser.min.js', 'https://cdnjs.cloudflare.com/ajax/libs/mammoth/1.6.0/mammoth.browser.min.js', 'https://unpkg.com/mammoth@1.8.0/mammoth.browser.min.js'],
  xlsx: ['https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js', 'https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js'],
  utif: ['https://cdn.jsdelivr.net/npm/utif@3.1.0/UTIF.js', 'https://unpkg.com/utif@3.1.0/UTIF.js', 'https://cdn.jsdelivr.net/npm/utif@2.0.1/UTIF.js'],
};
const IN_APP = !!window.AndroidBridge;
if (IN_APP) {
  const L = { pdfjs: 'lib/pdf.min.mjs', pdfjsWorker: 'lib/pdf.worker.min.mjs', pdflib: 'lib/pdf-lib.min.js', fontkit: 'lib/fontkit.umd.min.js', jszip: 'lib/jszip.min.js', mammoth: 'lib/mammoth.browser.min.js', xlsx: 'lib/xlsx.full.min.js', utif: 'lib/UTIF.js' };
  for (const k in L) CDN[k].unshift(new URL(L[k], location.href).href);
}
const libCache = {};
function loadScript(urls, globalName) {
  if (window[globalName]) return Promise.resolve(window[globalName]);
  if (libCache[globalName]) return libCache[globalName];
  libCache[globalName] = (async () => {
    for (const u of [].concat(urls)) {
      try {
        await new Promise((res, rej) => { const s = document.createElement('script'); s.src = u; s.onload = res; s.onerror = rej; document.head.appendChild(s); });
        if (window[globalName]) return window[globalName];
      } catch (e) { /* nächste Quelle */ }
    }
    delete libCache[globalName];
    throw new Error('Bibliothek „' + globalName + '“ konnte nicht geladen werden (Internetverbindung?)');
  })();
  return libCache[globalName];
}
let pdfjsLib = null;
async function getPdfjs() {
  if (pdfjsLib) return pdfjsLib;
  let lib = null, err;
  for (const u of CDN.pdfjs) { try { lib = await import(u); break; } catch (e) { err = e; } }
  if (!lib) throw new Error('PDF-Anzeige konnte nicht geladen werden (Internetverbindung?)');
  for (const u of CDN.pdfjsWorker) { try { globalThis.pdfjsWorker = await import(u); lib.GlobalWorkerOptions.workerSrc = u; break; } catch (e) { } }
  if (!lib.GlobalWorkerOptions.workerSrc) lib.GlobalWorkerOptions.workerSrc = CDN.pdfjsWorker[0];
  pdfjsLib = lib; return lib;
}
const getPdfLib = () => loadScript(CDN.pdflib, 'PDFLib');
async function getFontkit() { try { return await loadScript(CDN.fontkit, 'fontkit'); } catch (e) { return null; } }

/* ================= Helfer ================= */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const sleep = ms => new Promise(r => setTimeout(r, ms));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
let uidN = 1; const nid = () => 'o' + (uidN++) + Math.random().toString(36).slice(2, 6);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
function b64ToBytes(b64) { const bin = atob(b64); const u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u; }
function dataUrlToBytes(d) { return b64ToBytes(d.slice(d.indexOf(',') + 1)); }
function hexToRgb01(hex) { hex = (hex || '#000').replace('#', ''); if (hex.length === 3) hex = hex.split('').map(c => c + c).join(''); const n = parseInt(hex, 16); return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; }
function cssColorToHex(c) {
  const m = String(c).match(/rgba?\(([\d.]+)[, ]+([\d.]+)[, ]+([\d.]+)(?:[, /]+([\d.]+))?/);
  if (!m) return null; if (m[4] !== undefined && +m[4] === 0) return null;
  return '#' + [m[1], m[2], m[3]].map(v => (+v | 0).toString(16).padStart(2, '0')).join('');
}
const readAB = f => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsArrayBuffer(f); });
const readDataUrl = f => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(f); });
const extOf = n => (n.split('.').pop() || '').toLowerCase();
const baseName = n => n.replace(/\.[^.]+$/, '');

function toast(msg, ms = 2600) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove('show'), ms); }
function busy(on, txt) { $('#busy').classList.toggle('show', !!on); if (txt) $('#busyT').textContent = txt; }
function ask(title, html, buttons, onShown) {
  return new Promise(res => {
    $('#dlgT').textContent = title; $('#dlgB').innerHTML = html; const b = $('#dlgBtns'); b.innerHTML = '';
    const done = val => { $('#dlg').classList.remove('show'); res(val); };
    for (const [label, val, cls] of buttons) { const x = document.createElement('button'); x.className = 'btn ' + (cls || ''); x.textContent = label; x.onclick = () => done(val); b.appendChild(x); }
    const pr = buttons.find(x => x[2] === 'primary');
    $$('#dlgB input').forEach(i => i.onkeydown = e => { if (e.key === 'Enter' && pr) { e.preventDefault(); done(pr[1]); } });
    $('#dlg').classList.add('show'); if (onShown) setTimeout(onShown, 50);
  });
}
async function withBusy(txt, fn) { busy(true, txt); await sleep(30); try { return await fn(); } catch (e) { console.error(e); ask('Fehler', '<p>' + esc(e.message || e) + '</p>', [['OK', 1, 'primary']]); } finally { busy(false); } }

/* ================= Speichern / Download ================= */
let dlCapP = null;
function dlCap() {
  if (!dlCapP) dlCapP = (async () => {
    for (let i = 0; i < 20 && !(window.claude && window.claude.use); i++) await sleep(100);
    if (!(window.claude && window.claude.use)) return null;
    try { return await Promise.race([window.claude.use('downloads'), sleep(10000).then(() => null)]); } catch (e) { return null; }
  })();
  return dlCapP;
}
setTimeout(dlCap, 0);
async function androidSave(name, data, mime, mode) {
  const B = window.AndroidBridge; const buf = data instanceof Uint8Array ? data : new Uint8Array(await new Blob([data]).arrayBuffer());
  B.beginSave(name, mime || 'application/octet-stream');
  const CH = 3 * 128 * 1024;
  for (let i = 0; i < buf.length; i += CH) {
    const part = buf.subarray(i, i + CH); let s = '';
    for (let j = 0; j < part.length; j += 0x8000) s += String.fromCharCode.apply(null, part.subarray(j, j + 0x8000));
    B.saveChunk(btoa(s));
  }
  return new Promise(res => {
    window.__androidSaved = (ok, msg) => { window.__androidSaved = null; toast(ok ? (mode === 'share' ? '✓ Geteilt: ' : '✓ Gespeichert: ') + msg : (msg || 'Speichern abgebrochen')); res(ok); };
    B.finishSave(mode);
  });
}
async function saveFile(name, data, mime) {
  if (IN_APP) { if (data instanceof Blob) { mime = mime || data.type; data = new Uint8Array(await data.arrayBuffer()); } return androidSave(name, data, mime, 'save'); }
  if (data instanceof Blob) { mime = mime || data.type; data = new Uint8Array(await data.arrayBuffer()); }
  if (!data || !data.byteLength) { ask('Fehler', '<p>Die Datei ist leer und wurde nicht gespeichert.</p>', [['OK', 1, 'primary']]); return; }
  const blob = new Blob([data], { type: mime || 'application/octet-stream' });
  const cap = await dlCap();
  if (cap) {
    try { await cap.save({ filename: name, data: blob }); toast('✓ Gespeichert: ' + name); return; }
    catch (e) {
      if (e && e.code === 'declined') { toast('Speichern abgebrochen'); return; }
      if (e && e.code === 'rate_limited') { toast('Bitte kurz warten und erneut versuchen'); return; }
    }
  }
  try {
    const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 15 * 60000); toast('✓ Download gestartet: ' + name);
  } catch (e) { ask('Speichern nicht möglich', '<p>In dieser Ansicht sind Downloads nicht erlaubt. Öffne die App über ihren Link in einem Browser.</p>', [['OK', 1, 'primary']]); }
}

/* ================= Speichern unter ================= */
const cleanName = (n, ext) => { n = String(n || '').trim().replace(/[\\/:*?"<>|\u0000-\u001f]+/g, '_').replace(/\.+$/, ''); if (!n) n = 'dokument'; if (!n.toLowerCase().endsWith('.' + ext)) n += '.' + ext; return n; };
async function saveAsDialog(defaultBase, ext, data, mime) {
  if (data instanceof Blob) data = new Uint8Array(await data.arrayBuffer());
  const blob = new Blob([data], { type: mime });
  const canShare = IN_APP || (() => { try { return !!(navigator.canShare && navigator.canShare({ files: [new File([blob], 'x.' + ext, { type: mime })] })); } catch (e) { return false; } })();
  const hasPicker = IN_APP || (!!window.showSaveFilePicker && window.self === window.top);
  const size = blob.size > 1048576 ? (blob.size / 1048576).toFixed(2).replace('.', ',') + ' MB' : Math.max(1, Math.round(blob.size / 1024)) + ' KB';
  const btns = [['Abbrechen', null]];
  if (canShare) btns.push([IN_APP ? '📤 Teilen' : '📤 Teilen / In Dateien', 'share']);
  btns.push([hasPicker ? '💾 Speichern unter…' : '💾 Speichern', 'save', 'primary']);
  const act = await ask('Speichern unter', `<p>Dateiname (${ext.toUpperCase()}, ${size}):</p>
    <input type="text" id="saveName" value="${esc(defaultBase)}" style="width:100%;height:44px;font-size:16px" autocomplete="off">
    <p style="font-size:12px;margin-top:10px">${hasPicker ? 'Im nächsten Fenster kannst du auch den Ordner wählen.' : 'Die Datei landet im Download-Ordner.'}${canShare ? ' Mit „Teilen“ kannst du sie z. B. in Google Drive oder „Dateien“ ablegen.' : ''}</p>`, btns,
    () => { const i = $('#saveName'); i.focus(); i.setSelectionRange(0, i.value.length); });
  if (!act) return;
  const name = cleanName(S._lastSaveName = $('#saveName').value, ext);
  if (IN_APP) { await androidSave(name, data, mime, act === 'share' ? 'share' : 'save'); return; }
  if (act === 'share') {
    try { await navigator.share({ files: [new File([blob], name, { type: mime })], title: name }); toast('✓ Geteilt: ' + name); } catch (e) { if (e && e.name !== 'AbortError') toast('Teilen nicht möglich'); }
    return;
  }
  if (hasPicker) {
    try {
      const h = await window.showSaveFilePicker({ suggestedName: name, types: [{ description: ext.toUpperCase() + '-Datei', accept: { [mime]: ['.' + ext] } }] });
      const w = await h.createWritable(); await w.write(blob); await w.close(); toast('✓ Gespeichert: ' + h.name); return;
    } catch (e) { if (e && e.name === 'AbortError') return; }
  }
  await saveFile(name, blob, mime);
}

/* ================= Schriften ================= */
const FONTS = [
  { name: 'Helvetica', label: 'Helvetica / Arial', css: 'Helvetica, Arial, "Liberation Sans", sans-serif', std: ['Helvetica', 'HelveticaBold', 'HelveticaOblique', 'HelveticaBoldOblique'], docx: 'Arial', alias: ['arial', 'helvetica', 'liberation sans', 'sans-serif', 'system-ui', 'inter', 'roboto', 'segoe ui', 'verdana', 'tahoma'] },
  { name: 'Times', label: 'Times New Roman', css: '"Times New Roman", Times, "Liberation Serif", serif', std: ['TimesRoman', 'TimesRomanBold', 'TimesRomanItalic', 'TimesRomanBoldItalic'], docx: 'Times New Roman', alias: ['times new roman', 'times', 'liberation serif', 'serif', 'georgia', 'garamond', 'book antiqua', 'palatino'] },
  { name: 'Courier', label: 'Courier New', css: '"Courier New", Courier, "Liberation Mono", monospace', std: ['Courier', 'CourierBold', 'CourierOblique', 'CourierBoldOblique'], docx: 'Courier New', alias: ['courier new', 'courier', 'monospace', 'liberation mono', 'consolas'] },
  { name: 'Carlito', label: 'Carlito (wie Calibri)', embed: 'Carlito', fb: 'Helvetica', docx: 'Calibri', alias: ['calibri', 'carlito'] },
  { name: 'Caladea', label: 'Caladea (wie Cambria)', embed: 'Caladea', fb: 'Times', docx: 'Cambria', alias: ['cambria', 'caladea'] },
  { name: 'Poppins', label: 'Poppins', embed: 'Poppins', fb: 'Helvetica', docx: 'Poppins', alias: ['poppins'] },
  { name: 'Lora', label: 'Lora', embed: 'Lora', fb: 'Times', docx: 'Lora', alias: ['lora'] },
  { name: 'DejaVu Sans', label: 'DejaVu Sans', embed: 'DejaVu Sans', fb: 'Helvetica', docx: 'DejaVu Sans', alias: ['dejavu sans'] },
];
for (const f of FONTS) if (f.embed) f.css = `"PS ${f.name}", sans-serif`;
const fontByName = n => FONTS.find(f => f.name === n) || FONTS[0];
const fontCss = n => fontByName(n).css;
function fontFromCss(cssFam) {
  const parts = String(cssFam || '').split(',').map(s => s.trim().replace(/^["']|["']$/g, '').toLowerCase());
  for (const p of parts) {
    const q = p.replace(/^ps /, '');
    const f = FONTS.find(f => f.name.toLowerCase() === q || (f.alias || []).includes(q));
    if (f) return f.name;
  }
  return 'Helvetica';
}
async function registerEmbeddedFonts() {
  if (typeof EMBED_FONTS === 'undefined' || !window.FontFace) return;
  for (const [fam, st] of Object.entries(EMBED_FONTS)) for (const [k, b64] of Object.entries(st)) {
    try {
      const ff = new FontFace('PS ' + fam, b64ToBytes(b64).buffer, { weight: k.includes('b') ? '700' : '400', style: k.includes('i') ? 'italic' : 'normal' });
      await ff.load(); document.fonts.add(ff);
    } catch (e) { }
  }
}
async function addCustomFont(file) {
  const bytes = new Uint8Array(await readAB(file)); const name = baseName(file.name).slice(0, 40);
  try { const ff = new FontFace('PS ' + name, bytes.slice().buffer); await ff.load(); document.fonts.add(ff); } catch (e) { toast('Schrift konnte nicht gelesen werden'); return null; }
  let f = FONTS.find(x => x.name === name);
  if (!f) { f = { name, label: name + ' (eigene)', css: `"PS ${name}", sans-serif`, custom: bytes, fb: 'Helvetica', docx: name, alias: [name.toLowerCase()] }; FONTS.push(f); }
  fillFontSelects(); return name;
}
function fillFontSelects() {
  for (const id of ['pbFont', 'dFont']) {
    const s = $('#' + id); const cur = s.value; s.innerHTML = '';
    for (const f of FONTS) { const o = document.createElement('option'); o.value = f.name; o.textContent = f.label; o.style.fontFamily = f.css; s.appendChild(o); }
    const o = document.createElement('option'); o.value = '__custom'; o.textContent = '＋ Eigene Schrift laden (.ttf/.otf)…'; s.appendChild(o);
    if (cur && FONTS.some(f => f.name === cur)) s.value = cur;
  }
}
/* PDF-Schrift einbetten (mit Cache) */
async function getPdfFont(ctx, name, b, i) {
  const key = name + '|' + !!b + '|' + !!i; if (ctx.cache[key]) return ctx.cache[key];
  const f = fontByName(name); let res;
  if (f.std) {
    const font = await ctx.doc.embedFont(ctx.PDFLib.StandardFonts[f.std[(b ? 1 : 0) + (i ? 2 : 0)]]);
    res = { font, std: true, ok: new Map() };
  } else if (ctx.fk) {
    let bytes = f.custom ? f.custom : b64ToBytes(EMBED_FONTS[f.embed][(b && i) ? 'bi' : b ? 'b' : i ? 'i' : 'r']);
    try { const font = await ctx.doc.embedFont(bytes, { subset: true }); res = { font, std: false }; }
    catch (e) { res = await getPdfFont(ctx, f.fb || 'Helvetica', b, i); }
  } else { ctx.fallbackUsed = true; res = await getPdfFont(ctx, f.fb || 'Helvetica', b, i); }
  ctx.cache[key] = res; return res;
}
const CHAR_MAP = { '\t': '    ', ' ': ' ', ' ': ' ', ' ': '  ', ' ': ' ', '​': '', '­': '', '−': '-', '‐': '-', '‑': '-', '●': '•', '✓': 'v', '→': '->', '←': '<-', 'ﬁ': 'fi', 'ﬂ': 'fl' };
function safeText(F, s) {
  s = String(s).replace(/[\t    ​­−‐‑ﬁﬂ]/g, c => CHAR_MAP[c]);
  if (!F.std) return s;
  let out = '';
  for (const ch of s) {
    let ok = F.ok.get(ch);
    if (ok === undefined) { try { F.font.encodeText(ch); ok = true; } catch (e) { ok = false; } F.ok.set(ch, ok); }
    out += ok ? ch : (CHAR_MAP[ch] !== undefined ? CHAR_MAP[ch] : '?');
  }
  return out;
}

/* ================= Zustand ================= */
const S = {
  sources: [], pages: [], zoom: 1, tool: 'select', sel: null, fileName: 'dokument',
  undo: [], redo: [], sigs: [],
  def: { font: 'Helvetica', size: 12, color: '#111111', bold: false, italic: false },
};
const R = new Map(); // DOM-Referenzen je Seite: id -> {box, cv, ov, scale, zoom, task}

function snapshot() {
  return S.pages.map(p => ({ ...p, objs: p.objs.map(o => ({ ...o, cover: o.cover ? { ...o.cover } : null })), used: new Set(p.used) }));
}
function pushUndo() { S.undo.push(snapshot()); if (S.undo.length > 60) S.undo.shift(); S.redo = []; updUndo(); }
function doUndo() { if (!S.undo.length) return; S.redo.push(snapshot()); S.pages = S.undo.pop(); S.sel = null; renderAll(); updUndo(); refreshThumbs(); }
function doRedo() { if (!S.redo.length) return; S.undo.push(snapshot()); S.pages = S.redo.pop(); S.sel = null; renderAll(); updUndo(); refreshThumbs(); }
function updUndo() { $('#btnUndo').disabled = !S.undo.length; $('#pgUndo').disabled = !S.undo.length; $('#btnRedo').disabled = !S.redo.length; }
function setFileName(n) { S.fileName = n; $('#fname').textContent = n ? n + '.pdf' : ''; }

/* ================= PDF laden ================= */
async function addPdfSource(bytes) {
  const lib = await getPdfjs();
  let doc;
  try {
    doc = await lib.getDocument({ data: bytes.slice(), isEvalSupported: false, useSystemFonts: true, fontExtraProperties: true, useWorkerFetch: false, stopAtErrors: false }).promise;
  } catch (e) {
    if (e && e.name === 'PasswordException') throw new Error('Diese PDF ist mit einem Passwort geschützt und kann nicht bearbeitet werden.');
    throw new Error('Die Datei konnte nicht als PDF gelesen werden.');
  }
  const src = { id: S.sources.length, bytes, doc, vals: new Map(), dirty: new Set(), hasForm: false }; S.sources.push(src);
  const pages = [];
  for (let i = 0; i < doc.numPages; i++) {
    const pg = await doc.getPage(i + 1); const vp = pg.getViewport({ scale: 1 }); const [x0, y0, x1, y1] = pg.view;
    const widgets = await loadWidgets(pg, vp, src); if (widgets.length) src.hasForm = true;
    pages.push({ id: nid(), src: src.id, idx: i, w: vp.width, h: vp.height, rot: ((pg.rotate % 360) + 360) % 360, box: { x0, y0, W: x1 - x0, H: y1 - y0 }, objs: [], used: new Set(), lines: null, widgets });
  }
  return pages;
}
function blankPage(w = 595.28, h = 841.89) { return { id: nid(), src: -1, idx: 0, w, h, rot: 0, box: { x0: 0, y0: 0, W: w, H: h }, objs: [], used: new Set(), lines: [] }; }

async function openPdfBytes(bytes, name, mode = 'replace') {
  const pages = await addPdfSource(bytes);
  pushUndo();
  if (mode === 'replace') { S.pages = pages; setFileName(name); S._lastSaveName = null; S.undo = []; S.redo = []; updUndo(); }
  else S.pages.push(...pages);
  S.sel = null; fitZoom(); renderAll(); refreshThumbs();
  const nf = pages.reduce((s, p) => s + (p.widgets ? p.widgets.length : 0), 0);
  toast((mode === 'replace' ? `PDF geöffnet – ${pages.length} Seite(n)` : `${pages.length} Seite(n) angehängt`) + (nf ? ` · Formular mit ${nf} Feldern erkannt – „Ausfüllen“ antippen` : ''), nf ? 4500 : 2600);
}

/* ================= Rendern Editor ================= */
const io = new IntersectionObserver(ents => { for (const e of ents) if (e.isIntersecting) { const p = S.pages.find(x => x.id === e.target.dataset.id); if (p) renderCanvas(p); } }, { root: null, rootMargin: '600px 0px' });

function fitZoom() {
  const wrap = $('#editScroller'); const maxW = Math.max(...S.pages.map(p => p.w), 595);
  const avail = (wrap.clientWidth || window.innerWidth) - 30;
  S.zoom = clamp(Math.min(avail / maxW, 1.6), 0.25, 4); updZoomLbl();
}
function updZoomLbl() { $('#zoomFit').textContent = Math.round(S.zoom * 100) + '%'; }
function setZoom(z) {
  const sc = $('#editScroller'); const rel = sc.scrollTop / Math.max(1, sc.scrollHeight);
  S.zoom = clamp(z, 0.25, 4); updZoomLbl(); renderAll(); sc.scrollTop = rel * sc.scrollHeight;
}

function emptyHtml() {
  return `<div class="empty glass"><div class="logo" style="margin:0 auto;width:56px;height:56px;font-size:15px">PDF</div>
  <h2>PDF öffnen & bearbeiten</h2>
  <p>Text ändern, Passagen entfernen, Seiten löschen und sortieren, Bilder und Unterschriften einfügen – und alles wieder als PDF oder Word speichern.</p>
  <div class="row"><button class="btn primary" data-act="open">📂 Datei öffnen</button><button class="btn" data-act="newPdf">📄 Leeres PDF</button><button class="btn" data-act="importDoc">📥 Word/Excel/TXT → PDF</button></div>
  <div class="drop-hint">…oder Datei hierher ziehen (PDF, Word, Excel, OpenOffice, TXT, JPG, PNG, GIF, TIFF)</div></div>`;
}
function renderAll() {
  const wrap = $('#pagesWrap'); for (const r of R.values()) { io.unobserve(r.box); if (r.task) try { r.task.cancel(); } catch (e) { } }
  R.clear(); wrap.innerHTML = '';
  wrap.classList.toggle('isEmpty', !S.pages.length);
  if (!S.pages.length) { wrap.innerHTML = emptyHtml(); updPropbar(); return; }
  S.pages.forEach((p, i) => {
    const box = document.createElement('div'); box.className = 'pageBox'; box.dataset.id = p.id;
    box.style.width = p.w * S.zoom + 'px'; box.style.height = p.h * S.zoom + 'px';
    const no = document.createElement('div'); no.className = 'pageNo'; no.textContent = (i + 1) + '/' + S.pages.length;
    const cv = document.createElement('canvas'); const ov = document.createElement('div'); ov.className = 'ov';
    box.append(cv, ov, no); wrap.appendChild(box);
    R.set(p.id, { box, cv, ov, scale: 0, zoom: 0, task: null });
    ov.addEventListener('pointerdown', e => onOvDown(e, p));
    io.observe(box); renderOverlay(p);
  });
  updPropbar();
}
async function renderCanvas(p) {
  const r = R.get(p.id); if (!r || r.zoom === S.zoom || r.busy) return;
  r.busy = true;
  try {
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    let scale = S.zoom * dpr; const maxPx = 9e6; if (p.w * p.h * scale * scale > maxPx) scale = Math.sqrt(maxPx / (p.w * p.h));
    const cv = document.createElement('canvas'); cv.width = Math.round(p.w * scale); cv.height = Math.round(p.h * scale);
    const ctx = cv.getContext('2d', { willReadFrequently: true }); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, cv.width, cv.height);
    if (p.src >= 0) {
      const pg = await S.sources[p.src].doc.getPage(p.idx + 1);
      const vp = pg.getViewport({ scale });
      const am = p.widgets && p.widgets.length && pdfjsLib && pdfjsLib.AnnotationMode ? { annotationMode: pdfjsLib.AnnotationMode.ENABLE_FORMS } : {};
      r.task = pg.render({ canvasContext: ctx, canvas: cv, viewport: vp, ...am });
      await r.task.promise; r.task = null;
    }
    const cur = R.get(p.id); if (!cur) return;
    cur.box.replaceChild(cv, cur.cv); cur.cv = cv; cur.scale = scale; cur.zoom = S.zoom;
    if (S.tool === 'edittext' && !p.lines) { await ensureLines(p); renderOverlay(p); }
  } catch (e) { if (!(e && e.name === 'RenderingCancelledException')) console.warn(e); }
  finally { r.busy = false; const cur = R.get(p.id); if (cur && cur.zoom !== S.zoom && cur === r) setTimeout(() => renderCanvas(p), 50); }
}

/* Textzeilen aus der PDF ermitteln */
function fontInfoFromName(nm, fam) {
  const n = (nm || '') + ' ' + (fam || '');
  let font = 'Helvetica';
  if (/courier|mono|consol/i.test(n)) font = 'Courier';
  else if (/calibri|carlito/i.test(n)) font = 'Carlito';
  else if (/cambria|caladea/i.test(n)) font = 'Caladea';
  else if (/poppins/i.test(n)) font = 'Poppins';
  else if (/times|serif|georgia|garamond|roman|minion|palatino|book/i.test(n) && !/sans/i.test(n)) font = 'Times';
  return { font, bold: /bold|black|heavy|semibold|demi/i.test(n), italic: /italic|oblique/i.test(n) };
}
async function ensureLines(p) {
  if (p.lines) return p.lines;
  if (p.src < 0) { p.lines = []; return p.lines; }
  const lib = await getPdfjs();
  const pg = await S.sources[p.src].doc.getPage(p.idx + 1); const vp = pg.getViewport({ scale: 1 });
  const tc = await pg.getTextContent();
  const items = [];
  for (const it of tc.items) {
    if (!it.str || !it.str.length) continue;
    const tx = lib.Util.transform(vp.transform, it.transform);
    if (Math.abs(tx[1]) > 0.01 || Math.abs(tx[2]) > 0.01) continue; // gedrehten Text überspringen
    const size = Math.hypot(tx[2], tx[3]) || Math.abs(tx[3]); if (size < 1) continue;
    let nm = ''; try { if (pg.commonObjs.has(it.fontName)) nm = pg.commonObjs.get(it.fontName).name || ''; } catch (e) { }
    const st = tc.styles[it.fontName] || {};
    items.push({ x: tx[4], base: tx[5], w: it.width * vp.scale, size, str: it.str, fi: fontInfoFromName(nm, st.fontFamily) });
  }
  items.sort((a, b) => (Math.abs(a.base - b.base) < Math.min(a.size, b.size) * 0.3 ? a.x - b.x : a.base - b.base));
  const lines = [];
  for (const it of items) {
    const L = lines[lines.length - 1];
    if (L && Math.abs(L.base - it.base) < it.size * 0.3 && Math.abs(L.size - it.size) < Math.max(1, it.size * 0.2)) {
      const gap = it.x - (L.x + L.w);
      if (gap > -it.size * 0.5 && gap < it.size * 1.2) {
        const needSpace = gap > it.size * 0.12 && !/\s$/.test(L.text) && !/^\s/.test(it.str);
        L.text += (needSpace ? ' ' : '') + it.str; L.w = Math.max(L.w, it.x + it.w - L.x); continue;
      }
    }
    if (!it.str.trim()) continue;
    lines.push({ id: 'L' + lines.length, x: it.x, base: it.base, size: it.size, w: it.w, text: it.str, font: it.fi.font, bold: it.fi.bold, italic: it.fi.italic });
  }
  for (const L of lines) L.text = L.text.replace(/\s+$/, '');
  p.lines = lines.filter(l => l.text.trim());
  return p.lines;
}
const lineRect = L => ({ x: L.x - 1, y: L.base - L.size * 0.9, w: L.w + 2, h: L.size * 1.16 });

/* Farben aus dem gerenderten Bild abtasten */
function sampleColors(p, rc) {
  const r = R.get(p.id); const res = { bg: '#ffffff', fg: '#111111' };
  if (!r || !r.scale) return res;
  try {
    const s = r.scale, ctx = r.cv.getContext('2d', { willReadFrequently: true });
    const x0 = Math.max(0, Math.floor((rc.x - 1.5) * s)), y0 = Math.max(0, Math.floor((rc.y - 1.5) * s));
    const x1 = Math.min(r.cv.width - 1, Math.ceil((rc.x + rc.w + 1.5) * s)), y1 = Math.min(r.cv.height - 1, Math.ceil((rc.y + rc.h + 1.5) * s));
    const w = x1 - x0 + 1, h = y1 - y0 + 1; if (w < 2 || h < 2) return res;
    const d = ctx.getImageData(x0, y0, w, h).data;
    const cnt = new Map(); const q = (i) => ((d[i] >> 4) << 8) | ((d[i + 1] >> 4) << 4) | (d[i + 2] >> 4);
    const add = (x, y) => { const i = (y * w + x) * 4; const k = q(i); const e = cnt.get(k) || { n: 0, r: 0, g: 0, b: 0 }; e.n++; e.r += d[i]; e.g += d[i + 1]; e.b += d[i + 2]; cnt.set(k, e); };
    for (let x = 0; x < w; x++) { add(x, 0); add(x, h - 1); } for (let y = 0; y < h; y++) { add(0, y); add(w - 1, y); }
    let best = null; for (const e of cnt.values()) if (!best || e.n > best.n) best = e;
    const bg = [best.r / best.n, best.g / best.n, best.b / best.n];
    res.bg = '#' + bg.map(v => Math.round(v).toString(16).padStart(2, '0')).join('');
    let far = null, fd = 0; const fc = new Map();
    for (let i = 0; i < d.length; i += 4) {
      const dist = Math.abs(d[i] - bg[0]) + Math.abs(d[i + 1] - bg[1]) + Math.abs(d[i + 2] - bg[2]);
      if (dist > 200) { const k = q(i); const e = fc.get(k) || { n: 0, r: 0, g: 0, b: 0 }; e.n++; e.r += d[i]; e.g += d[i + 1]; e.b += d[i + 2]; fc.set(k, e); }
      if (dist > fd) { fd = dist; far = [d[i], d[i + 1], d[i + 2]]; }
    }
    let fb = null; for (const e of fc.values()) if (!fb || e.n > fb.n) fb = e;
    const fg = fb ? [fb.r / fb.n, fb.g / fb.n, fb.b / fb.n] : far;
    if (fg) res.fg = '#' + fg.map(v => Math.round(v).toString(16).padStart(2, '0')).join('');
  } catch (e) { }
  return res;
}

/* Overlay (Objekte & Hotspots) */
function renderOverlay(p) {
  const r = R.get(p.id); if (!r) return; const ov = r.ov, z = S.zoom; ov.innerHTML = '';
  for (const o of p.objs) {
    if (o.cover) { const c = document.createElement('div'); c.className = 'cover'; Object.assign(c.style, { left: o.cover.x * z + 'px', top: o.cover.y * z + 'px', width: o.cover.w * z + 'px', height: o.cover.h * z + 'px', background: o.cover.color }); ov.appendChild(c); }
  }
  renderWidgets(p, ov);
  if (S.tool === 'edittext' && p.lines) {
    for (const L of p.lines) {
      if (p.used.has(L.id)) continue; const rc = lineRect(L);
      const h = document.createElement('div'); h.className = 'hot'; h.title = 'Antippen zum Bearbeiten';
      Object.assign(h.style, { left: rc.x * z + 'px', top: rc.y * z + 'px', width: rc.w * z + 'px', height: rc.h * z + 'px' });
      h.addEventListener('pointerdown', e => { e.stopPropagation(); e.preventDefault(); editLine(p, L); });
      ov.appendChild(h);
    }
  }
  for (const o of p.objs) ov.appendChild(makeObjEl(p, o));
}
function makeObjEl(p, o) {
  const z = S.zoom; const el = document.createElement('div'); el.className = 'obj ' + o.type + (S.sel === o.id ? ' sel' : ''); el.dataset.id = o.id;
  el.style.left = o.x * z + 'px'; el.style.top = o.y * z + 'px';
  if (o.type === 'text') {
    Object.assign(el.style, { fontFamily: fontCss(o.font), fontSize: o.size * z + 'px', color: o.color, fontWeight: o.bold ? '700' : '400', fontStyle: o.italic ? 'italic' : 'normal', whiteSpace: o.auto ? 'pre' : 'pre-wrap' });
    if (!o.auto) { el.style.width = o.w * z + 'px'; el.style.wordBreak = 'break-word'; }
    const t = document.createElement('div'); t.className = 'txt'; t.textContent = o.text; t.spellcheck = false;
    if (S.sel === o.id) { t.setAttribute('contenteditable', 'plaintext-only'); if (t.contentEditable !== 'plaintext-only') t.contentEditable = 'true'; }
    t.addEventListener('focus', () => { if (!t._u) { pushUndo(); t._u = 1; } });
    t.addEventListener('input', () => { o.text = t.innerText.replace(/\n$/, ''); });
    t.addEventListener('paste', e => { e.preventDefault(); const s = (e.clipboardData || window.clipboardData).getData('text/plain'); document.execCommand('insertText', false, s); });
    el.appendChild(t);
  } else if (o.type === 'image') {
    el.style.width = o.w * z + 'px'; el.style.height = o.h * z + 'px'; const img = new Image(); img.src = o.src; img.draggable = false; el.appendChild(img);
  } else if (o.type === 'rect') {
    Object.assign(el.style, { width: o.w * z + 'px', height: o.h * z + 'px', background: o.color });
  } else if (o.type === 'field') {
    Object.assign(el.style, { width: o.w * z + 'px', height: o.h * z + 'px' }); makeFieldInput(p, o, el);
  }
  if (S.sel === o.id) {
    const rs = document.createElement('div'); rs.className = 'hdl rs'; rs.textContent = '⤡';
    rs.addEventListener('pointerdown', e => startDrag(e, p, o, 'resize'));
    const dl = document.createElement('div'); dl.className = 'hdl dl'; dl.textContent = '✕';
    dl.addEventListener('pointerdown', e => { e.stopPropagation(); e.preventDefault(); deleteObj(p, o); });
    el.append(rs, dl);
    if (o.type === 'image') {
      const rw = document.createElement('div'); rw.className = 'hdl rw'; rw.textContent = '↔'; rw.title = 'Breite'; rw.addEventListener('pointerdown', e => startDrag(e, p, o, 'rw'));
      const rh = document.createElement('div'); rh.className = 'hdl rh'; rh.textContent = '↕'; rh.title = 'Höhe'; rh.addEventListener('pointerdown', e => startDrag(e, p, o, 'rh'));
      el.append(rw, rh);
    }
    if (o.type === 'text' || o.type === 'field') { const mv = document.createElement('div'); mv.className = 'hdl mv'; mv.textContent = '✥'; mv.addEventListener('pointerdown', e => startDrag(e, p, o, 'move')); el.appendChild(mv); }
  }
  el.addEventListener('pointerdown', e => onObjDown(e, p, o, el));
  return el;
}
function findObj(id) { for (const p of S.pages) { const o = p.objs.find(o => o.id === id); if (o) return [p, o]; } return [null, null]; }
function select(id, focusText) {
  const prev = S.sel; S.sel = id;
  const pages = new Set(); if (prev) { const [pp, po] = findObj(prev); if (pp) { pages.add(pp); if (prev !== id && po.type === 'text' && !po.cover && !po.text.trim()) pp.objs.splice(pp.objs.indexOf(po), 1); } } if (id) { const [pp] = findObj(id); if (pp) pages.add(pp); }
  for (const p of pages) renderOverlay(p);
  updPropbar();
  if (focusText && id) {
    const fi = $(`.obj[data-id="${id}"] .fin`); if (fi) { fi.focus(); return; }
    const el = $(`.obj[data-id="${id}"] .txt`); if (el) { el.focus(); const rg = document.createRange(); rg.selectNodeContents(el); rg.collapse(false); const s = getSelection(); s.removeAllRanges(); s.addRange(rg); }
  }
}
function deleteObj(p, o) {
  pushUndo(); const i = p.objs.indexOf(o); if (i < 0) return;
  if (o.type === 'text' && o.cover) { p.objs.splice(i, 1, { id: nid(), type: 'rect', ...o.cover }); toast('Text entfernt (↶ macht es rückgängig)'); }
  else p.objs.splice(i, 1);
  S.sel = null; renderOverlay(p); updPropbar(); refreshThumbs();
}
function onObjDown(e, p, o, el) {
  if (o.type === 'field' && e.target.closest('.fw')) { e.stopPropagation(); return; }
  if (o.type === 'text' && S.sel === o.id && e.target.closest('.txt')) { e.stopPropagation(); return; }
  e.stopPropagation(); e.preventDefault();
  if (S.sel !== o.id) select(o.id);
  startDrag(e, p, o, 'move', true);
}
function startDrag(e, p, o, mode, tapToEdit) {
  e.stopPropagation(); e.preventDefault();
  const sx = e.clientX, sy = e.clientY, z = S.zoom;
  const el0 = $(`.obj[data-id="${o.id}"]`);
  const st = { x: o.x, y: o.y, w: o.w || (el0 ? el0.offsetWidth / z : 50), h: o.h || (el0 ? el0.offsetHeight / z : 20), size: o.size };
  let moved = false, pushed = false;
  const mv = ev => {
    if (S.pinching) return;
    const dx = (ev.clientX - sx) / z, dy = (ev.clientY - sy) / z;
    if (!moved && Math.hypot(dx * z, dy * z) < 5) return;
    if (!pushed) { pushUndo(); pushed = true; } moved = true;
    const el = $(`.obj[data-id="${o.id}"]`); if (!el) return;
    if (mode === 'move') { o.x = st.x + dx; o.y = st.y + dy; el.style.left = o.x * z + 'px'; el.style.top = o.y * z + 'px'; }
    else if (mode === 'rw') { o.w = Math.max(8, st.w + dx); el.style.width = o.w * z + 'px'; }
    else if (mode === 'rh') { o.h = Math.max(6, st.h + dy); el.style.height = o.h * z + 'px'; }
    else if (o.type === 'image' && o.sig) { o.w = Math.max(8, st.w + dx); o.h = Math.max(6, st.h + dy); el.style.width = o.w * z + 'px'; el.style.height = o.h * z + 'px'; }
    else if (o.type === 'image') { o.w = Math.max(8, st.w + dx); o.h = o.w * st.h / st.w; el.style.width = o.w * z + 'px'; el.style.height = o.h * z + 'px'; }
    else if (o.type === 'rect' || o.type === 'field') { o.w = Math.max(3, st.w + dx); o.h = Math.max(3, st.h + dy); el.style.width = o.w * z + 'px'; el.style.height = o.h * z + 'px'; }
    else if (o.type === 'text') { o.auto = false; o.w = Math.max(15, st.w + dx); el.style.width = o.w * z + 'px'; el.style.whiteSpace = 'pre-wrap'; el.style.wordBreak = 'break-word'; }
  };
  const up = () => {
    window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up);
    if (moved) refreshThumbs();
    if (!moved && tapToEdit && o.type === 'text') select(o.id, true);
  };
  window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
}
function ovPoint(e, p) { const r = R.get(p.id).ov.getBoundingClientRect(); return { x: (e.clientX - r.left) / S.zoom, y: (e.clientY - r.top) / S.zoom }; }
function onOvDown(e, p) {
  if (e.target !== R.get(p.id).ov) return;
  const pt = ovPoint(e, p);
  if (S.tool === 'addtext') {
    e.preventDefault(); pushUndo();
    const o = { id: nid(), type: 'text', x: pt.x, y: pt.y - S.def.size * 0.6, auto: true, w: 0, text: '', font: S.def.font, size: S.def.size, color: S.def.color, bold: S.def.bold, italic: S.def.italic };
    p.objs.push(o); setTool('select', true); renderOverlay(p); select(o.id, true); return;
  }
  if (S.tool === 'field') {
    e.preventDefault(); const sx = e.clientX, sy = e.clientY, ovl = R.get(p.id).ov, z = S.zoom; let d = null, rc = null;
    const mv = ev => {
      if (S.pinching || (!d && Math.hypot(ev.clientX - sx, ev.clientY - sy) < 8)) return;
      if (!d) { d = document.createElement('div'); d.className = 'draft field'; ovl.appendChild(d); }
      const q = ovPoint(ev, p); rc = { x: Math.min(pt.x, q.x), y: Math.min(pt.y, q.y), w: Math.abs(q.x - pt.x), h: Math.abs(q.y - pt.y) };
      Object.assign(d.style, { left: rc.x * z + 'px', top: rc.y * z + 'px', width: rc.w * z + 'px', height: rc.h * z + 'px' });
    };
    const end = ok => () => {
      window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', onUp); window.removeEventListener('pointercancel', onCancel); if (d) d.remove();
      if (!ok || S.pinching || S._pinchedAt > Date.now() - 600) return;
      const f = rc && rc.w > 5 && rc.h > 5 ? { ...rc, kind: 'text', how: 'drawn' } : detectField(p, pt);
      addOwnField(p, f);
    };
    const onUp = end(true), onCancel = end(false);
    window.addEventListener('pointermove', mv); window.addEventListener('pointerup', onUp); window.addEventListener('pointercancel', onCancel); return;
  }
  if (S.tool === 'erase') {
    e.preventDefault(); const ov = R.get(p.id).ov; const d = document.createElement('div'); d.className = 'draft'; ov.appendChild(d);
    const z = S.zoom; let rc = { x: pt.x, y: pt.y, w: 0, h: 0 };
    const mv = ev => { const q = ovPoint(ev, p); rc = { x: Math.min(pt.x, q.x), y: Math.min(pt.y, q.y), w: Math.abs(q.x - pt.x), h: Math.abs(q.y - pt.y) }; Object.assign(d.style, { left: rc.x * z + 'px', top: rc.y * z + 'px', width: rc.w * z + 'px', height: rc.h * z + 'px' }); };
    const up = () => {
      window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); d.remove();
      if (rc.w < 3 || rc.h < 3 || S.pinching || S._pinchedAt > Date.now() - 600) return;
      pushUndo(); const col = sampleColors(p, rc).bg;
      const o = { id: nid(), type: 'rect', ...rc, color: col }; p.objs.push(o); S.sel = o.id; renderOverlay(p); updPropbar(); refreshThumbs();
    };
    window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up); return;
  }
  if (S.sel) { const a = document.activeElement; if (a && a.blur) a.blur(); select(null); }
}
function editLine(p, L) {
  pushUndo();
  const rc = lineRect(L); const col = sampleColors(p, rc);
  const size = Math.round(L.size * 10) / 10;
  const o = { id: nid(), type: 'text', x: L.x, y: L.base - 0.94 * L.size, auto: true, w: L.w, text: L.text, font: L.font, size, color: col.fg, bold: L.bold, italic: L.italic, cover: { ...rc, color: col.bg } };
  p.used.add(L.id); p.objs.push(o); renderOverlay(p); select(o.id, true); refreshThumbs();
}
function currentPage() {
  const sc = $('#editScroller').getBoundingClientRect(); const mid = sc.top + sc.height / 2; let best = null, bd = 1e9;
  for (const p of S.pages) { const r = R.get(p.id); if (!r) continue; const b = r.box.getBoundingClientRect(); const d = Math.abs((b.top + b.bottom) / 2 - mid); if (d < bd) { bd = d; best = p; } }
  return best;
}
function scrollToPage(p) { const r = R.get(p.id); if (r) r.box.scrollIntoView({ block: 'center', behavior: 'smooth' }); }

/* Werkzeuge */
function setTool(t, silent) {
  if (t === 'image') { if (!S.pages.length) return toast('Bitte zuerst eine PDF öffnen'); $('#fImg').click(); return; }
  if (t === 'sign') { if (!S.pages.length) return toast('Bitte zuerst eine PDF öffnen'); openSig(); return; }
  S.tool = t; document.body.className = 'mode-' + t + (S.theme === 'light' ? ' light' : '') + ($('#fieldNav').classList.contains('show') ? ' navOn' : '');
  $$('#tools .tool').forEach(b => b.classList.toggle('on', b.dataset.tool === t));
  if (t === 'edittext') {
    (async () => { for (const p of S.pages) { const r = R.get(p.id); if (r && r.zoom && !p.lines) { await ensureLines(p); } } S.pages.forEach(renderOverlay); })();
    if (!silent) toast('Gestrichelte Zeile antippen, um den Text zu ändern');
  } else S.pages.forEach(p => { if (p.lines) renderOverlay(p); });
  if (t === 'addtext' && !silent) toast('Auf die Seite tippen, um Text einzufügen');
  if (t === 'erase' && !silent) toast('Rechteck über den Bereich ziehen, der entfernt werden soll');
  if (t === 'field' && !silent) toast('In ein Kästchen oder auf eine Linie tippen – die Feldgröße wird erkannt. Mit der Maus/Stift auch aufziehen.', 4200);
  updPropbar();
}

/* Eigenschaftsleiste */
function updPropbar() {
  const [, o] = S.sel ? findObj(S.sel) : [null, null];
  const show = (id, v) => { $('#' + id).style.display = v ? '' : 'none'; };
  const pb = $('#propbar');
  const isText = o && o.type === 'text', isRect = o && o.type === 'rect', isImg = o && o.type === 'image', isField = o && o.type === 'field';
  const textCtx = isText || (!o && S.tool === 'addtext');
  pb.classList.toggle('show', !!(o || S.tool === 'addtext'));
  ['pbFontL', 'pbSizeL', 'pbColorL', 'pbBold', 'pbItalic'].forEach(id => show(id, textCtx));
  show('pbMulti', isField && o.kind !== 'check'); if (isField) { show('pbSizeL', o.kind !== 'check'); $('#pbSize').value = o.size; $('#pbMulti').classList.toggle('on', !!o.multi); }
  show('pbCoverL', isText && o.cover); show('pbFillL', isRect); show('pbWhite', isRect); show('pbBlack', isRect); show('pbDel', !!o);
  const src = isText ? o : S.def;
  if (textCtx) { $('#pbFont').value = src.font; $('#pbSize').value = src.size; $('#pbColor').value = src.color; $('#pbBold').classList.toggle('on', !!src.bold); $('#pbItalic').classList.toggle('on', !!src.italic); }
  if (isText && o.cover) $('#pbCover').value = o.cover.color;
  if (isRect) $('#pbFill').value = o.color;
  $('#pbHint').textContent = isField ? 'Feld: tippen zum Ausfüllen · ✥ verschieben · ⤡ Größe' : isImg && o.sig ? 'Unterschrift: ziehen = verschieben · ⤡ frei · ↔ Breite · ↕ Höhe' : isImg ? 'Ziehen = verschieben · ⤡ proportional · ↔ Breite · ↕ Höhe' : isRect ? 'Abdeckung: Farbe wählen oder ziehen' : isText ? 'Tippen zum Schreiben, ✥ verschieben, ⤡ Breite' : '';
}
function applyProp(fn) {
  const [p, o] = S.sel ? findObj(S.sel) : [null, null];
  if (o) { pushUndo(); fn(o); renderOverlay(p); updPropbar(); refreshThumbs(); }
  else { fn(S.def); updPropbar(); }
}
/* ================= PDF erzeugen ================= */
function mapPt(p, u, v) {
  const b = p.box || { x0: 0, y0: 0, W: p.w, H: p.h };
  switch (p.rot || 0) {
    case 90: return [b.x0 + v, b.y0 + u];
    case 180: return [b.x0 + b.W - u, b.y0 + v];
    case 270: return [b.x0 + b.W - v, b.y0 + b.H - u];
    default: return [b.x0 + u, b.y0 + b.H - v];
  }
}
function wrapLines(F, text, size, maxW) {
  const out = []; const W = s => F.font.widthOfTextAtSize(s, size);
  for (const para of String(text).split('\n')) {
    const t = safeText(F, para);
    if (!maxW) { out.push(t); continue; }
    const toks = t.split(/(\s+)/).filter(x => x !== ''); let line = '';
    for (const tk of toks) {
      const test = line + tk;
      if (W(test) <= maxW) { line = test; continue; }
      if (/^\s+$/.test(tk)) { out.push(line); line = ''; continue; }
      if (line.trim()) { out.push(line.replace(/\s+$/, '')); line = ''; }
      if (W(tk) <= maxW) { line = tk; continue; }
      let cur = ''; for (const ch of tk) { if (cur && W(cur + ch) > maxW) { out.push(cur); cur = ch; } else cur += ch; } line = cur;
    }
    out.push(line.replace(/\s+$/, ''));
  }
  return out;
}
async function newPdfCtx() {
  const PDFLib = await getPdfLib(); const doc = await PDFLib.PDFDocument.create();
  const fk = await getFontkit(); if (fk) doc.registerFontkit(fk);
  return { PDFLib, doc, fk, cache: {}, img: new Map() };
}
async function embedImg(ctx, src) {
  if (ctx.img.has(src)) return ctx.img.get(src);
  const bytes = dataUrlToBytes(src); let im;
  if (/^data:image\/jpe?g/i.test(src)) im = await ctx.doc.embedJpg(bytes);
  else { try { im = await ctx.doc.embedPng(bytes); } catch (e) { const c = await srcToPng(src); im = await ctx.doc.embedPng(dataUrlToBytes(c)); } }
  ctx.img.set(src, im); return im;
}
async function srcToPng(src) { const img = await loadImg(src); const c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight; c.getContext('2d').drawImage(img, 0, 0); return c.toDataURL('image/png'); }
function loadImg(src) { return new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('Bild konnte nicht geladen werden')); i.src = src; }); }

async function drawObj(ctx, page, p, o) {
  const { rgb, degrees } = ctx.PDFLib; const rotate = degrees(p.rot || 0);
  const col = h => rgb(...hexToRgb01(h));
  const rect = rc => { const [x, y] = mapPt(p, rc.x, rc.y + rc.h); page.drawRectangle({ x, y, width: rc.w, height: rc.h, color: col(rc.color), rotate, borderWidth: 0 }); };
  if (o.type === 'field') return;
  if (o.cover) rect(o.cover);
  if (o.type === 'rect') rect(o);
  else if (o.type === 'image') { const im = await embedImg(ctx, o.src); const [x, y] = mapPt(p, o.x, o.y + o.h); page.drawImage(im, { x, y, width: o.w, height: o.h, rotate }); }
  else if (o.type === 'text') {
    const F = await getPdfFont(ctx, o.font, o.bold, o.italic);
    const lines = wrapLines(F, o.text, o.size, o.auto ? 0 : o.w);
    lines.forEach((ln, i) => {
      if (!ln) return; const [x, y] = mapPt(p, o.x, o.y + 0.94 * o.size + i * 1.2 * o.size);
      page.drawText(ln, { x, y, size: o.size, font: F.font, color: col(o.color), rotate });
    });
  }
}
async function savePdf() {
  if (!S.pages.length) return toast('Kein Dokument geöffnet');
  const a = document.activeElement; if (a && a.blur) a.blur();
  const bytes = await withBusy('PDF wird erstellt…', buildPdf);
  if (bytes) await saveAsDialog(S._lastSaveName ? S._lastSaveName.replace(/\.pdf$/i, '') : (S.fileName || 'dokument') + '_bearbeitet', 'pdf', bytes, 'application/pdf');
}

/* ================= Bilder ================= */
const IMG_EXT = ['jpg', 'jpeg', 'png', 'gif', 'tif', 'tiff', 'webp', 'bmp'];
function canvasToImg(cv, jpeg) { return { src: jpeg ? cv.toDataURL('image/jpeg', 0.92) : cv.toDataURL('image/png'), w: cv.width, h: cv.height }; }
async function fileToImage(file) {
  const ext = extOf(file.name);
  if (ext === 'tif' || ext === 'tiff' || file.type === 'image/tiff') {
    let cv = document.createElement('canvas');
    try { const bmp = await createImageBitmap(file); cv.width = bmp.width; cv.height = bmp.height; cv.getContext('2d').drawImage(bmp, 0, 0); }
    catch (e) {
      const UTIF = await loadScript(CDN.utif, 'UTIF'); const buf = await readAB(file);
      const ifds = UTIF.decode(buf); const ifd = ifds.find(f => f.width) || ifds[0]; UTIF.decodeImage(buf, ifd);
      const rgba = UTIF.toRGBA8(ifd); const w = ifd.width, h = ifd.height; cv.width = w; cv.height = h;
      cv.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(rgba.buffer, rgba.byteOffset, w * h * 4), w, h), 0, 0);
    }
    return downscale(cv, false);
  }
  const url = await readDataUrl(file); const img = await loadImg(url); const w = img.naturalWidth, h = img.naturalHeight;
  const isJpg = /^data:image\/jpe?g/i.test(url), isPng = /^data:image\/png/i.test(url);
  if ((isJpg || isPng) && w * h <= 20e6) return { src: url, w, h };
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h; cv.getContext('2d').drawImage(img, 0, 0);
  return downscale(cv, isJpg);
}
function downscale(cv, jpeg) {
  const max = 16e6; if (cv.width * cv.height <= max) return canvasToImg(cv, jpeg);
  const s = Math.sqrt(max / (cv.width * cv.height)); const c2 = document.createElement('canvas'); c2.width = Math.round(cv.width * s); c2.height = Math.round(cv.height * s);
  c2.getContext('2d').drawImage(cv, 0, 0, c2.width, c2.height); return canvasToImg(c2, jpeg);
}
async function insertImageOnPage(file) {
  const im = await fileToImage(file); const p = currentPage() || S.pages[0]; if (!p) return;
  let w = Math.min(p.w * 0.6, im.w * 0.75), h = w * im.h / im.w; if (h > p.h * 0.7) { h = p.h * 0.7; w = h * im.w / im.h; }
  pushUndo(); const o = { id: nid(), type: 'image', src: im.src, x: (p.w - w) / 2, y: (p.h - h) / 2, w, h };
  p.objs.push(o); setTool('select', true); renderOverlay(p); select(o.id); refreshThumbs();
  toast('Bild eingefügt – ziehen zum Verschieben, ⤡ zum Skalieren');
}
async function addImagePage(file, atIndex) {
  const im = await fileToImage(file); const land = im.w > im.h;
  const p = blankPage(land ? 841.89 : 595.28, land ? 595.28 : 841.89); const m = 28;
  let w = p.w - 2 * m, h = w * im.h / im.w; if (h > p.h - 2 * m) { h = p.h - 2 * m; w = h * im.w / im.h; }
  p.objs.push({ id: nid(), type: 'image', src: im.src, x: (p.w - w) / 2, y: (p.h - h) / 2, w, h });
  pushUndo(); if (!S.pages.length) setFileName(baseName(file.name));
  if (atIndex === undefined) S.pages.push(p); else S.pages.splice(atIndex, 0, p);
  fitZoom(); renderAll(); refreshThumbs(); toast('Bild als neue Seite hinzugefügt');
}

/* ================= Seitenansicht ================= */
const thumbBase = new Map();
let thumbsDirty = true, thumbTimer = null;
function refreshThumbs() { thumbsDirty = true; if ($('#view-pages').classList.contains('active')) { clearTimeout(thumbTimer); thumbTimer = setTimeout(renderThumbs, 120); } }
async function baseThumb(p) {
  const key = p.src >= 0 ? p.src + ':' + p.idx : 'blank:' + Math.round(p.w) + 'x' + Math.round(p.h);
  if (thumbBase.has(key)) return thumbBase.get(key);
  const sc = 260 / Math.max(p.w, p.h); const cv = document.createElement('canvas'); cv.width = Math.round(p.w * sc); cv.height = Math.round(p.h * sc);
  const ctx = cv.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, cv.width, cv.height);
  if (p.src >= 0) { const pg = await S.sources[p.src].doc.getPage(p.idx + 1); const am = p.widgets && p.widgets.length && pdfjsLib && pdfjsLib.AnnotationMode ? { annotationMode: pdfjsLib.AnnotationMode.ENABLE_FORMS } : {}; await pg.render({ canvasContext: ctx, canvas: cv, viewport: pg.getViewport({ scale: sc }), ...am }).promise; }
  thumbBase.set(key, cv); return cv;
}
const imgCache = new Map();
async function cachedImg(src) { if (!imgCache.has(src)) imgCache.set(src, loadImg(src)); return imgCache.get(src); }
async function thumbFor(p) {
  const base = await baseThumb(p); const cv = document.createElement('canvas'); cv.width = base.width; cv.height = base.height;
  const c = cv.getContext('2d'); c.drawImage(base, 0, 0); const s = cv.width / p.w;
  for (const o of p.objs) {
    if (o.cover) { c.fillStyle = o.cover.color; c.fillRect(o.cover.x * s, o.cover.y * s, o.cover.w * s, o.cover.h * s); }
    if (o.type === 'rect') { c.fillStyle = o.color; c.fillRect(o.x * s, o.y * s, o.w * s, o.h * s); }
    else if (o.type === 'image') { try { c.drawImage(await cachedImg(o.src), o.x * s, o.y * s, o.w * s, o.h * s); } catch (e) { } }
    else if (o.type === 'field') { c.strokeStyle = '#3d8be8'; c.lineWidth = 1; c.strokeRect(o.x * s, o.y * s, o.w * s, o.h * s); c.fillStyle = '#000'; if (o.kind === 'check') { if (o.value) { c.font = `${o.h * 0.9 * s}px sans-serif`; c.fillText('✓', o.x * s, (o.y + o.h * 0.85) * s); } } else if (o.value) { c.font = `${o.size * s}px Helvetica, Arial, sans-serif`; String(o.value).split('\n').forEach((l, i) => c.fillText(l, (o.x + 2) * s, (o.y + o.size * 1.05 + i * o.size * 1.15) * s)); } }
    else if (o.type === 'text') { c.fillStyle = o.color; c.font = `${o.italic ? 'italic ' : ''}${o.bold ? '700 ' : ''}${o.size * s}px ${fontCss(o.font)}`; String(o.text).split('\n').forEach((l, i) => c.fillText(l, o.x * s, (o.y + 0.94 * o.size + i * 1.2 * o.size) * s)); }
  }
  if (p.src >= 0 && p.widgets) {
    const src = S.sources[p.src];
    for (const w of p.widgets) {
      const v = src.vals.get(w.name) || ''; c.fillStyle = w.color;
      if (w.kind === 'check' || w.kind === 'radio') { if (isOn(w, v)) { c.font = `${w.h * 0.9 * s}px sans-serif`; c.fillText('✓', w.x * s, (w.y + w.h * 0.85) * s); } continue; }
      const t = w.kind === 'choice' ? ((w.options.find(o => o.v === v) || {}).t || v) : v; if (!t) continue;
      const fs = widgetFs(w); c.font = `${fs * s}px Helvetica, Arial, sans-serif`;
      String(t).split('\n').forEach((l, i) => c.fillText(l, (w.x + 2) * s, (w.y + (w.multi ? fs * 1.05 : (w.h + fs * 0.7) / 2) + i * fs * 1.15) * s));
    }
  }
  return cv.toDataURL('image/jpeg', 0.8);
}
let thumbGen = 0;
async function renderThumbs() {
  thumbsDirty = false; const gen = ++thumbGen; const g = $('#thumbGrid'); g.innerHTML = '';
  if (!S.pages.length) { g.innerHTML = '<div class="empty glass" style="grid-column:1/-1"><h2>Keine Seiten</h2><p>Öffne eine PDF oder füge eine leere Seite hinzu.</p></div>'; return; }
  const cards = S.pages.map((p, i) => {
    const c = document.createElement('div'); c.className = 'card glass'; c.dataset.id = p.id;
    c.innerHTML = `<div class="grip" title="Ziehen zum Verschieben">⠿</div><div class="th"><div class="spin"></div></div><div class="num">Seite ${i + 1}${p.objs.length ? ' · ✎' : ''}</div>
      <div class="ctr"><button class="btn" data-a="left" title="Nach vorne">◀</button><button class="btn" data-a="right" title="Nach hinten">▶</button><button class="btn" data-a="dup" title="Duplizieren">⧉</button><button class="btn danger" data-a="del" title="Seite löschen">✕</button></div>`;
    c.querySelector('.th').onclick = () => { showView('edit'); setTimeout(() => scrollToPage(p), 60); };
    c.querySelector('.ctr').onclick = e => { const a = e.target.closest('button')?.dataset.a; if (a) pageAction(p, a); };
    c.querySelector('.grip').addEventListener('pointerdown', e => startCardDrag(e, c));
    g.appendChild(c); return [p, c];
  });
  for (const [p, c] of cards) { if (gen !== thumbGen) return; try { const url = await thumbFor(p); const im = new Image(); im.src = url; const th = c.querySelector('.th'); th.innerHTML = ''; th.appendChild(im); } catch (e) { } }
}
function pageAction(p, a) {
  const i = S.pages.indexOf(p); if (i < 0) return;
  pushUndo();
  if (a === 'left' && i > 0) [S.pages[i - 1], S.pages[i]] = [S.pages[i], S.pages[i - 1]];
  else if (a === 'right' && i < S.pages.length - 1) [S.pages[i + 1], S.pages[i]] = [S.pages[i], S.pages[i + 1]];
  else if (a === 'dup') { const c = { ...p, id: nid(), objs: p.objs.map(o => ({ ...o, id: nid(), cover: o.cover ? { ...o.cover } : null })), used: new Set(p.used) }; S.pages.splice(i + 1, 0, c); }
  else if (a === 'del') { S.pages.splice(i, 1); toast('Seite gelöscht (↶ macht es rückgängig)'); }
  else { S.undo.pop(); updUndo(); return; }
  S.sel = null; renderAll(); renderThumbs();
}
function startCardDrag(e, card) {
  e.preventDefault(); const g = $('#thumbGrid'); const rc = card.getBoundingClientRect();
  const ghost = card.cloneNode(true); ghost.classList.add('ghost'); ghost.style.width = rc.width + 'px'; ghost.style.left = rc.left + 'px'; ghost.style.top = rc.top + 'px'; document.body.appendChild(ghost);
  const ox = e.clientX - rc.left, oy = e.clientY - rc.top; card.classList.add('dragging');
  const sc = g.parentElement; let raf = null, lastY = e.clientY;
  const auto = () => { const b = sc.getBoundingClientRect(); if (lastY < b.top + 60) sc.scrollTop -= 12; else if (lastY > b.bottom - 60) sc.scrollTop += 12; raf = requestAnimationFrame(auto); };
  raf = requestAnimationFrame(auto);
  const mv = ev => {
    lastY = ev.clientY; ghost.style.left = ev.clientX - ox + 'px'; ghost.style.top = ev.clientY - oy + 'px';
    const t = document.elementFromPoint(ev.clientX, ev.clientY)?.closest('.card');
    if (t && t !== card && t.parentElement === g) { const tr = t.getBoundingClientRect(); const after = ev.clientX > tr.left + tr.width / 2; g.insertBefore(card, after ? t.nextSibling : t); }
  };
  const up = () => {
    window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up);
    cancelAnimationFrame(raf); ghost.remove(); card.classList.remove('dragging');
    const order = $$('.card', g).map(c => c.dataset.id); const before = S.pages.map(p => p.id).join();
    if (order.join() !== before) { pushUndo(); const m = new Map(S.pages.map(p => [p.id, p])); S.pages = order.map(id => m.get(id)); renderAll(); toast('Reihenfolge geändert'); }
    renderThumbs();
  };
  window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
}

/* ================= Unterschrift ================= */
const SIG = { strokes: [], color: '#0b2a8a', w: 3, penOnly: false, cur: null, pid: null };
function loadSigs() { try { S.sigs = JSON.parse(localStorage.getItem('pdfstudio.sigs') || '[]'); } catch (e) { S.sigs = []; } }
function storeSigs() { try { localStorage.setItem('pdfstudio.sigs', JSON.stringify(S.sigs.slice(0, 6))); } catch (e) { } }
function openSig() {
  $('#sigModal').classList.add('show'); SIG.strokes = [];
  requestAnimationFrame(() => { const cv = $('#sigCanvas'); const dpr = window.devicePixelRatio || 1; cv.width = cv.clientWidth * dpr; cv.height = cv.clientHeight * dpr; drawSig(); });
  renderSigList();
}
function closeSig() { $('#sigModal').classList.remove('show'); }
function renderSigList() {
  const l = $('#sigList'); l.innerHTML = ''; $('#sigSavedWrap').style.display = S.sigs.length ? '' : 'none';
  S.sigs.forEach((s, i) => {
    const d = document.createElement('div'); d.className = 'sigItem'; d.innerHTML = `<img src="${s.src}"><div class="del">✕</div>`;
    d.onclick = e => { if (e.target.classList.contains('del')) { S.sigs.splice(i, 1); storeSigs(); renderSigList(); return; } closeSig(); placeSignature(s); };
    l.appendChild(d);
  });
}
function sigPt(e, prev) {
  const r = $('#sigCanvas').getBoundingClientRect(); const pt = { x: e.clientX - r.left, y: e.clientY - r.top, t: e.timeStamp };
  let lw;
  if (e.pointerType === 'pen' && e.pressure > 0) lw = SIG.w * (0.3 + e.pressure * 1.3);
  else if (prev) { const v = Math.hypot(pt.x - prev.x, pt.y - prev.y) / Math.max(1, pt.t - prev.t); lw = SIG.w * clamp(1.5 - v * 0.55, 0.45, 1.5); }
  else lw = SIG.w;
  pt.lw = prev ? prev.lw * 0.55 + lw * 0.45 : lw; return pt;
}
function drawStroke(c, s, sc, ox = 0, oy = 0) {
  const P = s.pts; c.strokeStyle = s.color; c.fillStyle = s.color; c.lineCap = 'round'; c.lineJoin = 'round';
  const X = p => (p.x - ox) * sc, Y = p => (p.y - oy) * sc;
  if (P.length === 1) { c.beginPath(); c.arc(X(P[0]), Y(P[0]), P[0].lw * sc / 2, 0, 7); c.fill(); return; }
  for (let i = 1; i < P.length; i++) {
    const a = P[i - 1], b = P[i]; const m0 = i === 1 ? a : { x: (P[i - 2].x + a.x) / 2, y: (P[i - 2].y + a.y) / 2 }; const m1 = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    c.beginPath(); c.moveTo(X(m0), Y(m0)); c.quadraticCurveTo(X(a), Y(a), X(m1), Y(m1)); c.lineWidth = a.lw * sc; c.stroke();
  }
  const a = P[P.length - 2], b = P[P.length - 1]; c.beginPath(); c.moveTo(((a.x + b.x) / 2 - ox) * sc, ((a.y + b.y) / 2 - oy) * sc); c.lineTo(X(b), Y(b)); c.lineWidth = b.lw * sc; c.stroke();
}
function drawSig() {
  const cv = $('#sigCanvas'); const c = cv.getContext('2d'); const dpr = cv.width / Math.max(1, cv.clientWidth);
  c.clearRect(0, 0, cv.width, cv.height); for (const s of SIG.strokes) drawStroke(c, s, dpr);
}
function sigToImage() {
  const pts = SIG.strokes.flatMap(s => s.pts); if (!pts.length) return null;
  const pad = SIG.w * 2 + 4; let x0 = Math.min(...pts.map(p => p.x)) - pad, y0 = Math.min(...pts.map(p => p.y)) - pad, x1 = Math.max(...pts.map(p => p.x)) + pad, y1 = Math.max(...pts.map(p => p.y)) + pad;
  const sc = 3; const cv = document.createElement('canvas'); cv.width = Math.ceil((x1 - x0) * sc); cv.height = Math.ceil((y1 - y0) * sc);
  const c = cv.getContext('2d'); for (const s of SIG.strokes) drawStroke(c, s, sc, x0, y0);
  return { src: cv.toDataURL('image/png'), w: x1 - x0, h: y1 - y0 };
}
function placeSignature(s) {
  const p = currentPage() || S.pages[0]; if (!p) return;
  let w = Math.min(170, p.w * 0.4), h = w * s.h / s.w; if (h > 90) { h = 90; w = h * s.w / s.h; }
  let cx = p.w / 2, cy = p.h * 0.75;
  try { const r = R.get(p.id).box.getBoundingClientRect(), sc = $('#editScroller').getBoundingClientRect();
    cx = ((Math.max(r.left, sc.left) + Math.min(r.right, sc.right)) / 2 - r.left) / S.zoom; cy = ((Math.max(r.top, sc.top) + Math.min(r.bottom, sc.bottom)) / 2 - r.top) / S.zoom; } catch (e) { }
  pushUndo(); const o = { id: nid(), type: 'image', src: s.src, x: clamp(cx - w / 2, 0, p.w - w), y: clamp(cy - h / 2, 0, p.h - h), w, h, sig: true };
  p.objs.push(o); setTool('select', true); renderOverlay(p); select(o.id); refreshThumbs(); scrollToPage(p);
  toast('Unterschrift eingefügt – ziehen zum Verschieben, ↔ ↕ ⤡ zum Anpassen', 3500);
}
function initSig() {
  const cv = $('#sigCanvas');
  cv.addEventListener('pointerdown', e => {
    if (e.pointerType === 'pen' && !SIG.penSeen) { SIG.penSeen = true; SIG.penOnly = true; $('#sigPenOnly').checked = true; $('#penBadge').style.display = 'block'; }
    if (SIG.penOnly && e.pointerType !== 'pen') return;
    if (SIG.cur) return; e.preventDefault(); cv.setPointerCapture(e.pointerId); SIG.pid = e.pointerId;
    SIG.cur = { color: SIG.color, pts: [sigPt(e)] }; SIG.strokes.push(SIG.cur); drawSig();
  });
  cv.addEventListener('pointermove', e => {
    if (!SIG.cur || e.pointerId !== SIG.pid) return; e.preventDefault();
    const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
    for (const ev of (evs.length ? evs : [e])) { const prev = SIG.cur.pts[SIG.cur.pts.length - 1]; if (Math.hypot(ev.clientX - (prev.x + cv.getBoundingClientRect().left), ev.clientY - (prev.y + cv.getBoundingClientRect().top)) < 0.8) continue; SIG.cur.pts.push(sigPt(ev, prev)); }
    drawSig();
  });
  const end = e => { if (SIG.cur && e.pointerId === SIG.pid) { SIG.cur = null; SIG.pid = null; } };
  cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end);
  $$('#sigModal .sw').forEach(s => s.onclick = () => { $$('#sigModal .sw').forEach(x => x.classList.remove('on')); s.classList.add('on'); SIG.color = s.dataset.c; });
  $('#sigW').oninput = e => SIG.w = +e.target.value;
  $('#sigPenOnly').onchange = e => SIG.penOnly = e.target.checked;
  $('#sigUndo').onclick = () => { SIG.strokes.pop(); drawSig(); };
  $('#sigClear').onclick = () => { SIG.strokes = []; drawSig(); };
  $('#sigCancel').onclick = closeSig;
  $('#sigOk').onclick = () => {
    const im = sigToImage(); if (!im) return toast('Bitte zuerst unterschreiben');
    if ($('#sigKeep').checked) { S.sigs.unshift(im); storeSigs(); }
    closeSig(); placeSignature(im);
  };
}
/* ================= Dokument-Modus: HTML → Blöcke ================= */
const BLOCK_RE = /^(P|DIV|H[1-6]|LI|BLOCKQUOTE|PRE|SECTION|ARTICLE|HEADER|FOOTER|FIGURE|FIGCAPTION|CENTER|ADDRESS|DL|DT|DD|CAPTION)$/;
function collectBlocks(root) {
  const out = [];
  const flush = st => { if (st.runs.some(r => r.br || /\S/.test(r.text))) { out.push({ type: 'para', runs: st.runs, el: st.el, prefix: st.prefix, indent: st.indent }); st.prefix = null; } st.runs = []; };
  const visit = (n, st) => {
    if (n.nodeType === 3) { if (n.nodeValue) st.runs.push({ text: n.nodeValue, el: n.parentElement }); return; }
    if (n.nodeType !== 1) return; const tag = n.tagName;
    if (/^(SCRIPT|STYLE|TEMPLATE|COLGROUP|COL)$/.test(tag)) return;
    if (tag === 'BR') { st.runs.push({ br: true, el: n.parentElement }); return; }
    if (tag === 'IMG') { flush(st); out.push({ type: 'image', el: n }); return; }
    if (tag === 'HR') { flush(st); out.push({ type: n.classList.contains('pagebreak') ? 'pagebreak' : 'hr' }); return; }
    if (tag === 'TABLE') { flush(st); out.push({ type: 'table', el: n }); return; }
    if (tag === 'UL' || tag === 'OL') {
      flush(st); let k = +(n.getAttribute('start') || 1) - 1;
      for (const li of n.children) { if (li.tagName !== 'LI') { visit(li, st); continue; } k++; const s2 = { runs: [], el: li, indent: st.indent + 20, prefix: tag === 'UL' ? '•' : k + '.' }; for (const c of li.childNodes) visit(c, s2); flush(s2); }
      return;
    }
    if (BLOCK_RE.test(tag)) { flush(st); const s2 = { runs: [], el: n, indent: st.indent + (tag === 'BLOCKQUOTE' ? 20 : 0), prefix: st.prefix }; st.prefix = null; for (const c of n.childNodes) visit(c, s2); flush(s2); return; }
    for (const c of n.childNodes) visit(c, st);
  };
  const st = { runs: [], el: root, indent: 0, prefix: null }; for (const c of root.childNodes) visit(c, st); flush(st);
  return out;
}
const styleCache = new WeakMap();
function runStyle(el, root) {
  if (styleCache.has(el)) return styleCache.get(el);
  const cs = getComputedStyle(el); let u = false;
  for (let a = el; a && a !== root && a !== document.body; a = a.parentElement) { const d = getComputedStyle(a).textDecorationLine || getComputedStyle(a).textDecoration || ''; if (/underline/.test(d) || a.tagName === 'U') { u = true; break; } }
  const fw = cs.fontWeight; const s = {
    font: fontFromCss(cs.fontFamily), b: fw === 'bold' || +fw >= 600, i: /italic|oblique/.test(cs.fontStyle), size: (parseFloat(cs.fontSize) || 14.67) * 0.75,
    color: cssColorToHex(cs.color) || '#000000', u, ws: cs.whiteSpace || 'normal'
  };
  styleCache.set(el, s); return s;
}

/* ================= Dokument → PDF ================= */
async function layoutRuns(ctx, b, width, root) {
  const bs = getComputedStyle(b.el); const avail = width - (b.indent || 0);
  const toks = [];
  for (const r of b.runs) {
    if (r.br) { toks.push({ br: true, st: runStyle(r.el, root) }); continue; }
    const st = runStyle(r.el, root); const F = await getPdfFont(ctx, st.font, st.b, st.i);
    let t = r.text; if (!st.ws.startsWith('pre')) t = t.replace(/[\s ]+/g, m => / /.test(m) && !/[\n\r]/.test(m) ? m.replace(/[^ ]/g, '').replace(/ /g, ' ') || ' ' : ' ');
    for (const part of t.split(/( +)/)) { if (part === '') continue; toks.push({ text: safeText(F, part), sp: /^ +$/.test(part), F, st }); }
  }
  const lines = []; let cur = { items: [], w: 0, size: 0 };
  const lineH = l => (l.size || 11) * 1.22;
  const push = () => { while (cur.items.length && cur.items[cur.items.length - 1].sp) { cur.w -= cur.items.pop().w; } if (!cur.size) cur.size = (toks[0] && toks[0].st.size) || 11; cur.h = lineH(cur); lines.push(cur); cur = { items: [], w: 0, size: 0 }; };
  for (const t of toks) {
    if (t.br) { cur.size = cur.size || t.st.size; push(); continue; }
    if (t.sp && (!cur.items.length || cur.items[cur.items.length - 1].sp)) { if (!cur.items.length && !lines.length) continue; if (!cur.items.length) continue; }
    const w = t.F.font.widthOfTextAtSize(t.text, t.st.size);
    if (!t.sp && cur.w + w > avail && cur.items.length) push();
    if (!t.sp && w > avail) {
      let s = ''; for (const ch of t.text) { const ww = t.F.font.widthOfTextAtSize(s + ch, t.st.size); if (s && cur.w + ww > avail) { cur.items.push({ ...t, text: s, w: t.F.font.widthOfTextAtSize(s, t.st.size) }); cur.w += cur.items[cur.items.length - 1].w; cur.size = Math.max(cur.size, t.st.size); push(); s = ch; } else s += ch; }
      const ww = t.F.font.widthOfTextAtSize(s, t.st.size); cur.items.push({ ...t, text: s, w: ww }); cur.w += ww; cur.size = Math.max(cur.size, t.st.size); continue;
    }
    if (t.sp && !cur.items.length) continue;
    cur.items.push({ ...t, w }); cur.w += w; cur.size = Math.max(cur.size, t.st.size);
  }
  if (cur.items.length || !lines.length) push();
  const al = bs.textAlign; const align = /center/.test(al) ? 'center' : /right|end/.test(al) ? 'right' : /justify/.test(al) ? 'justify' : 'left';
  return { lines, align, indent: b.indent || 0, prefix: b.prefix, mt: (parseFloat(bs.marginTop) || 0) * 0.75, mb: (parseFloat(bs.marginBottom) || 0) * 0.75, avail };
}
function drawLine(ctx, page, PH, line, x0, ytop, avail, align, isLast) {
  const { rgb } = ctx.PDFLib; let x = x0; let gap = 0;
  if (align === 'center') x += (avail - line.w) / 2; else if (align === 'right') x += avail - line.w;
  else if (align === 'justify' && !isLast) { const sp = line.items.filter(i => i.sp).length; if (sp) gap = (avail - line.w) / sp; }
  const base = ytop + line.size * 0.98;
  for (const it of line.items) {
    if (!it.sp && it.text) page.drawText(it.text, { x, y: PH - base, size: it.st.size, font: it.F.font, color: rgb(...hexToRgb01(it.st.color)) });
    const w = it.w + (it.sp ? gap : 0);
    if (it.st.u) page.drawLine({ start: { x, y: PH - base - it.st.size * 0.12 }, end: { x: x + w, y: PH - base - it.st.size * 0.12 }, thickness: Math.max(0.5, it.st.size * 0.06), color: rgb(...hexToRgb01(it.st.color)) });
    x += w;
  }
}
async function htmlToPdf(root) {
  const ctx = await newPdfCtx(); const { rgb } = ctx.PDFLib;
  const PW = 595.28, PH = 841.89, M = 56.7, CW = PW - 2 * M, BOTTOM = PH - M;
  let page, y; const np = () => { page = ctx.doc.addPage([PW, PH]); y = M; }; np();
  let prevMb = 0;
  for (const b of collectBlocks(root)) {
    if (b.type === 'pagebreak') { np(); prevMb = 0; continue; }
    if (b.type === 'hr') { if (y + 12 > BOTTOM) np(); page.drawLine({ start: { x: M, y: PH - y - 6 }, end: { x: PW - M, y: PH - y - 6 }, thickness: 0.7, color: rgb(.6, .6, .6) }); y += 12; continue; }
    if (b.type === 'image') {
      const src = b.el.src || ''; if (!src.startsWith('data:')) continue;
      let im; try { im = await embedImg(ctx, src); } catch (e) { continue; }
      let w = (parseFloat(b.el.getAttribute('width')) || b.el.naturalWidth || im.width) * 0.75; w = Math.min(w, CW); let h = w * im.height / im.width;
      if (h > BOTTOM - M) { h = BOTTOM - M; w = h * im.width / im.height; }
      if (y + h > BOTTOM) np();
      const al = getComputedStyle(b.el.parentElement || root).textAlign; const x = /center/.test(al) ? M + (CW - w) / 2 : /right|end/.test(al) ? M + CW - w : M;
      page.drawImage(im, { x, y: PH - y - h, width: w, height: h }); y += h + 6; prevMb = 0; continue;
    }
    if (b.type === 'para') {
      const L = await layoutRuns(ctx, b, CW, root);
      y += Math.max(0, L.mt - prevMb); if (y > M + 0.1 && y + L.lines[0].h > BOTTOM) np();
      L.lines.forEach((ln, i) => {
        if (y + ln.h > BOTTOM) np();
        if (i === 0 && L.prefix) { const it = ln.items[0] || { F: null, st: { size: 11, color: '#000' } }; if (it.F) page.drawText(safeText(it.F, L.prefix), { x: M + L.indent - 14, y: PH - (y + ln.size * 0.98), size: it.st.size, font: it.F.font, color: rgb(...hexToRgb01(it.st.color)) }); }
        drawLine(ctx, page, PH, ln, M + L.indent, y, L.avail, L.align, i === L.lines.length - 1); y += ln.h;
      });
      y += L.mb; prevMb = L.mb; continue;
    }
    if (b.type === 'table') {
      const rows = [...b.el.rows]; if (!rows.length) continue;
      const ncol = Math.max(...rows.map(r => [...r.cells].reduce((s, c) => s + (c.colSpan || 1), 0)), 1); const colW = CW / ncol; const pad = 4;
      for (const row of rows) {
        let ci = 0; const cells = [];
        for (const c of row.cells) {
          const span = c.colSpan || 1; const w = colW * span; const x = M + ci * colW; ci += span;
          const lays = []; for (const cb of collectBlocks(c)) if (cb.type === 'para') lays.push(await layoutRuns(ctx, cb, w - 2 * pad, root));
          const h = lays.reduce((s, l) => s + l.lines.reduce((a, ln) => a + ln.h, 0), 0) + 2 * pad;
          cells.push({ c, x, w, lays, h });
        }
        const rh = Math.max(14, ...cells.map(c => c.h));
        if (y + rh > BOTTOM && y > M + 1) np();
        for (const cell of cells) {
          const bg = cssColorToHex(getComputedStyle(cell.c).backgroundColor);
          page.drawRectangle({ x: cell.x, y: PH - y - rh, width: cell.w, height: rh, borderColor: rgb(.55, .55, .55), borderWidth: 0.5, ...(bg ? { color: rgb(...hexToRgb01(bg)) } : {}) });
          let yy = y + pad; for (const l of cell.lays) for (const [i, ln] of l.lines.entries()) { drawLine(ctx, page, PH, ln, cell.x + pad + l.indent, yy, l.avail, l.align, i === l.lines.length - 1); yy += ln.h; }
        }
        y += rh;
      }
      y += 8; prevMb = 8;
    }
  }
  if (ctx.fallbackUsed) toast('Hinweis: Zusatzschriften nicht verfügbar – Standardschrift verwendet', 4000);
  return await ctx.doc.save();
}

/* ================= Dokument → Word (.docx) ================= */
const xesc = s => String(s).replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
async function htmlToDocx(root) {
  const JSZip = await loadScript(CDN.jszip, 'JSZip'); const zip = new JSZip(); const media = []; let docPrId = 1;
  const runsXml = (b) => {
    const parts = []; for (const r of b.runs) {
      if (r.br) { parts.push({ br: true }); continue; }
      const s = runStyle(r.el, root); let t = r.text; if (!s.ws.startsWith('pre')) t = t.replace(/[\s]+/g, ' ');
      parts.push({ t, s });
    }
    while (parts.length && !parts[0].br && !/\S/.test(parts[0].t)) parts.shift();
    if (parts.length && !parts[0].br) parts[0].t = parts[0].t.replace(/^\s+/, '');
    if (parts.length) { const l = parts[parts.length - 1]; if (!l.br) l.t = l.t.replace(/\s+$/, ''); }
    let x = '';
    for (let i = 0; i < parts.length; i++) {
      const p = parts[i]; if (p.br) { x += '<w:r><w:br/></w:r>'; continue; }
      if (i > 0 && !parts[i - 1].br && / $/.test(parts[i - 1].t) && /^ /.test(p.t)) p.t = p.t.slice(1);
      if (!p.t) continue; const f = xesc(fontByName(p.s.font).docx); const sz = Math.round(p.s.size * 2);
      x += `<w:r><w:rPr><w:rFonts w:ascii="${f}" w:hAnsi="${f}" w:cs="${f}"/>${p.s.b ? '<w:b/>' : ''}${p.s.i ? '<w:i/>' : ''}${p.s.u ? '<w:u w:val="single"/>' : ''}<w:color w:val="${p.s.color.slice(1)}"/><w:sz w:val="${sz}"/><w:szCs w:val="${sz}"/></w:rPr><w:t xml:space="preserve">${xesc(p.t)}</w:t></w:r>`;
    }
    return x;
  };
  const paraXml = b => {
    const tag = b.el.tagName || ''; const cs = getComputedStyle(b.el);
    const pst = /^H([1-3])$/.test(tag) ? `<w:pStyle w:val="Heading${tag[1]}"/>` : '';
    const al = cs.textAlign; const jc = /center/.test(al) ? 'center' : /right|end/.test(al) ? 'right' : /justify/.test(al) ? 'both' : 'left';
    const mt = Math.round((parseFloat(cs.marginTop) || 0) * 0.75 * 20), mb = Math.round((parseFloat(cs.marginBottom) || 0) * 0.75 * 20);
    const ind = b.indent ? `<w:ind w:left="${Math.round(b.indent * 20)}"${b.prefix ? ' w:hanging="280"' : ''}/>` : '';
    let pre = '';
    if (b.prefix) { const s = runStyle(b.el, root); pre = `<w:r><w:rPr><w:sz w:val="${Math.round(s.size * 2)}"/></w:rPr><w:t xml:space="preserve">${xesc(b.prefix)} </w:t></w:r>`; }
    return `<w:p><w:pPr>${pst}<w:spacing w:before="${mt}" w:after="${mb}"/>${ind}<w:jc w:val="${jc}"/></w:pPr>${pre}${runsXml(b)}</w:p>`;
  };
  const imgXml = async (el, maxPt) => {
    let src = el.src || ''; if (!src.startsWith('data:')) return '';
    let ext = 'png'; if (/^data:image\/jpe?g/i.test(src)) ext = 'jpeg'; else if (!/^data:image\/png/i.test(src)) { try { src = await srcToPng(src); } catch (e) { return ''; } }
    let wPx = parseFloat(el.getAttribute('width')) || el.naturalWidth, hPx = 0;
    if (wPx && el.naturalWidth && el.naturalHeight) hPx = wPx * el.naturalHeight / el.naturalWidth;
    if (!wPx || !hPx) { try { const im = await loadImg(src); wPx = im.naturalWidth; hPx = im.naturalHeight; } catch (e) { return ''; } }
    if (!hPx) { try { const im = await loadImg(src); hPx = wPx * im.naturalHeight / im.naturalWidth; } catch (e) { return ''; } }
    let wPt = wPx * 0.75, hPt = hPx * 0.75; if (wPt > maxPt) { hPt = hPt * maxPt / wPt; wPt = maxPt; }
    const n = media.length + 1; const name = `image${n}.${ext}`; media.push({ name, bytes: dataUrlToBytes(src), rid: 'rIdImg' + n });
    const cx = Math.round(wPt * 12700), cy = Math.round(hPt * 12700); const id = docPrId++;
    return `<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="${id}" name="Bild ${id}"/><wp:cNvGraphicFramePr><a:graphicFrameLocks xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" noChangeAspect="1"/></wp:cNvGraphicFramePr><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="${id}" name="${name}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="rIdImg${n}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`;
  };
  let body = '';
  for (const b of collectBlocks(root)) {
    if (b.type === 'para') body += paraXml(b);
    else if (b.type === 'pagebreak') body += '<w:p><w:r><w:br w:type="page"/></w:r></w:p>';
    else if (b.type === 'hr') body += '<w:p><w:pPr><w:pBdr><w:bottom w:val="single" w:sz="6" w:space="1" w:color="999999"/></w:pBdr></w:pPr></w:p>';
    else if (b.type === 'image') { const al = getComputedStyle(b.el.parentElement || root).textAlign; body += `<w:p><w:pPr><w:jc w:val="${/center/.test(al) ? 'center' : /right/.test(al) ? 'right' : 'left'}"/></w:pPr>${await imgXml(b.el, 481)}</w:p>`; }
    else if (b.type === 'table') {
      const rows = [...b.el.rows]; if (!rows.length) continue;
      const ncol = Math.max(...rows.map(r => [...r.cells].reduce((s, c) => s + (c.colSpan || 1), 0)), 1); const cw = Math.floor(9638 / ncol);
      let t = `<w:tbl><w:tblPr><w:tblW w:w="9638" w:type="dxa"/><w:tblBorders>${['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map(s => `<w:${s} w:val="single" w:sz="4" w:space="0" w:color="999999"/>`).join('')}</w:tblBorders><w:tblCellMar><w:left w:w="80" w:type="dxa"/><w:right w:w="80" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>${'<w:gridCol w:w="' + cw + '"/>'.repeat(ncol)}</w:tblGrid>`;
      for (const r of rows) {
        t += '<w:tr>'; let used = 0;
        for (const c of r.cells) {
          const span = c.colSpan || 1; used += span; const bg = cssColorToHex(getComputedStyle(c).backgroundColor);
          let inner = ''; for (const cb of collectBlocks(c)) { if (cb.type === 'para') inner += paraXml(cb); else if (cb.type === 'image') inner += `<w:p>${await imgXml(cb.el, cw / 20 * span - 8)}</w:p>`; }
          t += `<w:tc><w:tcPr><w:tcW w:w="${cw * span}" w:type="dxa"/>${span > 1 ? `<w:gridSpan w:val="${span}"/>` : ''}${bg && bg !== '#ffffff' ? `<w:shd w:val="clear" w:color="auto" w:fill="${bg.slice(1)}"/>` : ''}</w:tcPr>${inner || '<w:p/>'}</w:tc>`;
        }
        for (; used < ncol; used++) t += `<w:tc><w:tcPr><w:tcW w:w="${cw}" w:type="dxa"/></w:tcPr><w:p/></w:tc>`;
        t += '</w:tr>';
      }
      body += t + '</w:tbl><w:p/>';
    }
  }
  const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"';
  zip.file('[Content_Types].xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Default Extension="jpeg" ContentType="image/jpeg"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>`);
  zip.file('_rels/.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>`);
  zip.file('docProps/core.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:creator>PDF Studio</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">${new Date().toISOString().slice(0, 19)}Z</dcterms:created></cp:coreProperties>`);
  zip.file('word/_rels/document.xml.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rIdStyles" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>${media.map(m => `<Relationship Id="${m.rid}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/${m.name}"/>`).join('')}</Relationships>`);
  zip.file('word/styles.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:styles ${W}><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Calibri" w:eastAsia="Calibri"/><w:sz w:val="22"/><w:szCs w:val="22"/><w:lang w:val="de-DE"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="120" w:line="264" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style>${[1, 2, 3].map(i => `<w:style w:type="paragraph" w:styleId="Heading${i}"><w:name w:val="heading ${i}"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:outlineLvl w:val="${i - 1}"/></w:pPr><w:rPr><w:b/><w:sz w:val="${[40, 30, 25][i - 1]}"/></w:rPr></w:style>`).join('')}</w:styles>`);
  zip.file('word/document.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document ${W}><w:body>${body}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134" w:header="709" w:footer="709" w:gutter="0"/></w:sectPr></w:body></w:document>`);
  for (const m of media) zip.file('word/media/' + m.name, m.bytes);
  const bytes = await zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
  if (!bytes || !bytes.length) throw new Error('Word-Datei konnte nicht erzeugt werden');
  return new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
}

/* ================= PDF → HTML (für Word) ================= */
async function pdfToHtml() {
  let html = '';
  for (let pi = 0; pi < S.pages.length; pi++) {
    const p = S.pages[pi]; await ensureLines(p);
    const covers = p.objs.filter(o => o.type === 'rect').concat(p.objs.filter(o => o.cover).map(o => o.cover));
    const isCov = L => { const cx = L.x + L.w / 2, cy = L.base - L.size * 0.35; return covers.some(c => cx >= c.x && cx <= c.x + c.w && cy >= c.y && cy <= c.y + c.h); };
    const items = [];
    for (const L of p.lines) { if (p.used.has(L.id) || isCov(L)) continue; items.push({ k: 't', y: L.base - L.size * 0.94, x: L.x, size: L.size, text: L.text, font: L.font, bold: L.bold, italic: L.italic, color: null }); }
    for (const o of p.objs) {
      if (o.type === 'text' && o.text.trim()) o.text.split('\n').forEach((t, i) => items.push({ k: 't', y: o.y + i * 1.2 * o.size, x: o.x, size: o.size, text: t, font: o.font, bold: o.bold, italic: o.italic, color: o.color }));
      if (o.type === 'image') items.push({ k: 'i', y: o.y, x: o.x, o });
      if (o.type === 'field' && o.kind !== 'check' && o.value) String(o.value).split('\n').forEach((t, i) => items.push({ k: 't', y: o.y + i * 1.2 * o.size, x: o.x, size: o.size, text: t, font: 'Helvetica', bold: false, italic: false, color: '#000000' }));
      if (o.type === 'field' && o.kind === 'check' && o.value) items.push({ k: 't', y: o.y, x: o.x, size: 11, text: '☒', font: 'DejaVu Sans', bold: false, italic: false, color: '#000000' });
    }
    if (p.src >= 0 && p.widgets) for (const w of p.widgets) {
      const v = S.sources[p.src].vals.get(w.name) || ''; const fs = widgetFs(w);
      if (w.kind === 'text' && v) String(v).split('\n').forEach((t, i) => items.push({ k: 't', y: w.y + i * 1.2 * fs, x: w.x, size: fs, text: t, font: 'Helvetica', bold: false, italic: false, color: w.color }));
      else if (w.kind === 'choice' && v) items.push({ k: 't', y: w.y, x: w.x, size: fs, text: (w.options.find(o => o.v === v) || {}).t || v, font: 'Helvetica', bold: false, italic: false, color: w.color });
      else if ((w.kind === 'check' || w.kind === 'radio') && isOn(w, v)) items.push({ k: 't', y: w.y, x: w.x, size: Math.min(11, w.h), text: '☒', font: 'DejaVu Sans', bold: false, italic: false, color: '#000000' });
    }
    items.sort((a, b) => a.y - b.y || a.x - b.x);
    const sizes = items.filter(i => i.k === 't').map(i => i.size).sort((a, b) => a - b); const med = sizes[Math.floor(sizes.length / 2)] || 11;
    const rows = []; for (const it of items) { const r = rows[rows.length - 1]; if (it.k === 't' && r && r.k === 't' && Math.abs(r.y - it.y) < it.size * 0.4) { r.text += ' ' + it.text; continue; } rows.push({ ...it }); }
    let para = null; const flush = () => { if (para) { html += paraHtml(para, med); para = null; } };
    for (const r of rows) {
      if (r.k === 'i') { flush(); html += `<p><img src="${r.o.src}" width="${Math.round(r.o.w * 1.333)}"></p>`; continue; }
      if (para && Math.abs(para.size - r.size) < 0.8 && para.font === r.font && para.bold === r.bold && r.y > para.lastY && r.y - para.lastY < r.size * 1.75) {
        para.text = /[a-zäöüß]-$/i.test(para.text) && /^[a-zäöüß]/.test(r.text) ? para.text.slice(0, -1) + r.text : para.text + ' ' + r.text; para.lastY = r.y;
      } else { flush(); para = { ...r, lastY: r.y }; }
    }
    flush(); if (pi < S.pages.length - 1) html += '<hr class="pagebreak">';
  }
  return html || '<p><br></p>';
}
function paraHtml(p, med) {
  const tag = p.size >= med * 1.6 ? 'h1' : p.size >= med * 1.25 ? 'h2' : 'p';
  const st = `font-family:${fontCss(p.font).replace(/"/g, "'")};font-size:${Math.round(p.size * 10) / 10}pt;font-weight:${p.bold ? 'bold' : 'normal'};${p.italic ? 'font-style:italic;' : ''}${p.color ? 'color:' + p.color + ';' : ''}`;
  return `<${tag} style="${st}">${esc(p.text).replace(/ /g, ' &emsp; ')}</${tag}>`;
}

/* ================= Dateien einlesen ================= */
const DOC_EXT = ['docx', 'xlsx', 'xls', 'ods', 'odt', 'txt', 'csv', 'html', 'htm'];
function sanitizeHtml(html) {
  const d = new DOMParser().parseFromString(html, 'text/html');
  d.querySelectorAll('script,style,iframe,object,embed,link,meta,base,form,input,button,select,textarea').forEach(e => e.remove());
  d.querySelectorAll('*').forEach(e => { for (const a of [...e.attributes]) { if (/^on/i.test(a.name) || a.name === 'id' || /^data-/.test(a.name) || (a.name === 'href' && /^\s*javascript:/i.test(a.value))) e.removeAttribute(a.name); } if (e.tagName === 'IMG' && !/^data:/.test(e.getAttribute('src') || '')) e.remove(); });
  return d.body.innerHTML;
}
function decodeText(ab) { try { return new TextDecoder('utf-8', { fatal: true }).decode(ab); } catch (e) { return new TextDecoder('windows-1252').decode(ab); } }
function txtToHtml(t) { return t.replace(/\r\n?/g, '\n').split('\n').map(l => l.trim() ? `<p style="margin:0">${esc(l).replace(/ {2}/g, ' &nbsp;')}</p>` : '<p style="margin:0"><br></p>').join(''); }
function csvToHtml(t) {
  const lines = t.replace(/\r\n?/g, '\n').split('\n').filter(l => l.length); const d = (lines[0] || '').split(';').length > (lines[0] || '').split(',').length ? ';' : ',';
  const parse = l => { const out = []; let cur = '', q = false; for (let i = 0; i < l.length; i++) { const c = l[i]; if (q) { if (c === '"' && l[i + 1] === '"') { cur += '"'; i++; } else if (c === '"') q = false; else cur += c; } else if (c === '"') q = true; else if (c === d) { out.push(cur); cur = ''; } else cur += c; } out.push(cur); return out; };
  return '<table>' + lines.slice(0, 3000).map(l => '<tr>' + parse(l).map(c => `<td>${esc(c)}</td>`).join('') + '</tr>').join('') + '</table>';
}
async function sheetToHtml(ab) {
  const XLSX = await loadScript(CDN.xlsx, 'XLSX'); const wb = XLSX.read(new Uint8Array(ab), { type: 'array', cellDates: true });
  let html = ''; let first = true;
  for (const n of wb.SheetNames) {
    const ws = wb.Sheets[n]; if (!ws || !ws['!ref']) continue;
    const r = XLSX.utils.decode_range(ws['!ref']); if (r.e.r - r.s.r > 2999) { r.e.r = r.s.r + 2999; ws['!ref'] = XLSX.utils.encode_range(r); }
    if (!first) html += '<hr class="pagebreak">'; first = false;
    html += `<h2>${esc(n)}</h2>` + XLSX.utils.sheet_to_html(ws, { header: '', footer: '' });
  }
  return html || '<p>(Leere Tabelle)</p>';
}
async function odtToHtml(ab) {
  const JSZip = await loadScript(CDN.jszip, 'JSZip'); const zip = await JSZip.loadAsync(ab);
  const cf = zip.file('content.xml'); if (!cf) throw new Error('Keine gültige OpenOffice-Datei'); const xml = await cf.async('string');
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  const styles = {};
  for (const st of doc.getElementsByTagName('style:style')) {
    const css = []; const nm = st.getAttribute('style:name');
    for (const ch of st.children) {
      const g = a => ch.getAttribute(a);
      if (ch.localName === 'text-properties') {
        if (g('fo:font-weight') === 'bold' || +g('fo:font-weight') >= 600) css.push('font-weight:bold');
        if (g('fo:font-style') === 'italic') css.push('font-style:italic');
        if (g('style:text-underline-style') && g('style:text-underline-style') !== 'none') css.push('text-decoration:underline');
        if (g('fo:font-size') && !/%/.test(g('fo:font-size'))) css.push('font-size:' + g('fo:font-size'));
        if (g('fo:color')) css.push('color:' + g('fo:color'));
        if (g('style:font-name')) css.push(`font-family:'${g('style:font-name').replace(/'/g, '')}'`);
      }
      if (ch.localName === 'paragraph-properties') { const a = g('fo:text-align'); if (a) css.push('text-align:' + ({ start: 'left', end: 'right' }[a] || a)); }
      if (ch.localName === 'table-cell-properties') { const b = g('fo:background-color'); if (b && b !== 'transparent') css.push('background-color:' + b); }
    }
    styles[nm] = css.join(';');
  }
  const imgs = {};
  for (const im of doc.getElementsByTagName('draw:image')) {
    const h = im.getAttribute('xlink:href'); const f = h && zip.file(h); if (!f || imgs[h]) continue;
    const e = extOf(h); const mime = e === 'png' ? 'image/png' : /jpe?g/.test(e) ? 'image/jpeg' : e === 'gif' ? 'image/gif' : e === 'svg' ? 'image/svg+xml' : null;
    if (mime) imgs[h] = `data:${mime};base64,` + await f.async('base64');
  }
  const toPx = v => { const m = String(v || '').match(/([\d.]+)(cm|mm|in|pt|px)/); if (!m) return 0; return +m[1] * { cm: 37.8, mm: 3.78, in: 96, pt: 1.333, px: 1 }[m[2]]; };
  const conv = n => {
    if (n.nodeType === 3) return esc(n.nodeValue); if (n.nodeType !== 1) return '';
    const kids = () => [...n.childNodes].map(conv).join(''); const sn = n.getAttribute('text:style-name') || n.getAttribute('table:style-name');
    const css = sn && styles[sn] ? ` style="${styles[sn]}"` : '';
    switch (n.localName) {
      case 'h': { const lv = clamp(+n.getAttribute('text:outline-level') || 1, 1, 3); return `<h${lv}${css}>${kids() || '<br>'}</h${lv}>`; }
      case 'p': return `<p${css}>${kids() || '<br>'}</p>`;
      case 'span': return `<span${css}>${kids()}</span>`;
      case 's': return '&nbsp;'.repeat(Math.min(+n.getAttribute('text:c') || 1, 50));
      case 'tab': return '&nbsp;&nbsp;&nbsp;&nbsp;';
      case 'line-break': return '<br>';
      case 'list': return `<ul>${kids()}</ul>`;
      case 'list-item': case 'list-header': return `<li>${kids()}</li>`;
      case 'table': return `<table>${kids()}</table>`;
      case 'table-row': return `<tr>${kids()}</tr>`;
      case 'table-cell': { const rep = Math.min(+n.getAttribute('table:number-columns-repeated') || 1, 30); const cs = +n.getAttribute('table:number-columns-spanned') || 1; return `<td${cs > 1 ? ` colspan="${cs}"` : ''}${css}>${kids()}</td>`.repeat(rep); }
      case 'frame': { const im = n.getElementsByTagName('draw:image')[0]; const d = im && imgs[im.getAttribute('xlink:href')]; if (d) { const w = toPx(n.getAttribute('svg:width')); return `<img src="${d}"${w ? ` width="${Math.round(w)}"` : ''}>`; } return kids(); }
      case 'image': case 'covered-table-cell': case 'table-column': case 'table-columns': case 'sequence-decls': case 'tracked-changes': case 'annotation': case 'soft-page-break': case 'forms': return '';
      default: return kids();
    }
  };
  const body = doc.getElementsByTagName('office:text')[0]; if (!body) throw new Error('Kein Textinhalt gefunden');
  return conv(body);
}

/* Bildgrößen aus der Word-Datei übernehmen (mammoth liefert keine) */
async function applyDocxImageSizes(ab, html) {
  const JSZip = await loadScript(CDN.jszip, 'JSZip'); const zip = await JSZip.loadAsync(ab);
  const f = zip.file('word/document.xml'); if (!f) return html; const xml = await f.async('string');
  const sizes = [];
  const re = /<w:drawing>[\s\S]*?<\/w:drawing>|<w:pict>[\s\S]*?<\/w:pict>/g; let m;
  while ((m = re.exec(xml))) {
    const d = m[0];
    if (d.startsWith('<w:drawing')) {
      if (!/<a:blip\b/.test(d)) continue;
      const e = d.match(/<wp:extent\s+cx="(\d+)"\s+cy="(\d+)"/); if (e) sizes.push(+e[1] / 9525);
    } else {
      if (!/<v:imagedata\b/.test(d)) continue;
      const s = d.match(/width:([\d.]+)(pt|in|cm|mm|px)/); const k = { pt: 1.3333, in: 96, cm: 37.8, mm: 3.78, px: 1 };
      sizes.push(s ? +s[1] * k[s[2]] : 0);
    }
  }
  if (!sizes.length) return html;
  const doc = new DOMParser().parseFromString(html, 'text/html'); const imgs = [...doc.querySelectorAll('img')];
  imgs.forEach((im, i) => { const w = sizes[i]; if (w > 0) { im.setAttribute('width', Math.round(w)); im.removeAttribute('height'); } });
  return doc.body.innerHTML;
}
async function importDocFile(f) {
  const ext = extOf(f.name); const ab = await readAB(f); let html;
  if (ext === 'docx') {
    const mammoth = await loadScript(CDN.mammoth, 'mammoth');
    const r = await mammoth.convertToHtml({ arrayBuffer: ab }, { styleMap: ['u => u', "p[style-name='Title'] => h1:fresh", "p[style-name='Titel'] => h1:fresh"] });
    html = r.value;
    try { html = await applyDocxImageSizes(ab, html); } catch (e) { console.warn(e); }
  } else if (ext === 'xlsx' || ext === 'xls' || ext === 'ods') html = await sheetToHtml(ab);
  else if (ext === 'csv') { try { html = await sheetToHtml(ab); } catch (e) { html = csvToHtml(decodeText(ab)); } }
  else if (ext === 'odt') html = await odtToHtml(ab);
  else if (ext === 'txt') html = txtToHtml(decodeText(ab));
  else if (ext === 'html' || ext === 'htm') html = decodeText(ab);
  else throw new Error('Dateityp nicht unterstützt: .' + ext);
  $('#docPage').innerHTML = sanitizeHtml(html) || '<p><br></p>'; S.docName = baseName(f.name);
  showView('doc'); toast('Eingelesen: ' + f.name + ' – mit „⇨ In PDF umwandeln“ wird daraus ein PDF', 4200);
}

/* ================= Dokument-Editor Werkzeuge ================= */
let savedRange = null;
document.addEventListener('selectionchange', () => { const s = getSelection(); if (s.rangeCount && $('#docPage').contains(s.anchorNode)) savedRange = s.getRangeAt(0).cloneRange(); });
function restoreSel() { const ed = $('#docPage'); ed.focus(); if (savedRange) { const s = getSelection(); s.removeAllRanges(); s.addRange(savedRange); } }
function docCmd(cmd, val) { restoreSel(); try { document.execCommand('styleWithCSS', false, true); } catch (e) { } document.execCommand(cmd, false, val); }
function setDocSize(pt) {
  restoreSel(); document.execCommand('styleWithCSS', false, false); document.execCommand('fontSize', false, '7');
  const ed = $('#docPage');
  ed.querySelectorAll('font[size="7"]').forEach(f => { const s = document.createElement('span'); s.style.fontSize = pt + 'pt'; while (f.firstChild) s.appendChild(f.firstChild); f.replaceWith(s); });
  ed.querySelectorAll('span').forEach(s => { if (/xxx-large|-webkit-xxx-large/.test(s.style.fontSize)) s.style.fontSize = pt + 'pt'; });
  document.execCommand('styleWithCSS', false, true);
}
async function convertDocToPdf() {
  const bytes = await withBusy('PDF wird erzeugt…', () => htmlToPdf($('#docPage'))); if (!bytes) return;
  let mode = 'replace';
  if (S.pages.length) { mode = await ask('In PDF umwandeln', '<p>Im PDF-Editor ist bereits ein Dokument geöffnet. Was soll mit dem neuen PDF passieren?</p>', [['Abbrechen', null], ['Anhängen', 'append'], ['Ersetzen', 'replace', 'primary']]); if (!mode) return; }
  await withBusy('PDF wird geöffnet…', () => openPdfBytes(bytes, S.docName || 'dokument', mode)); showView('edit');
  toast('Umgewandelt – jetzt bearbeiten, unterschreiben oder mit „PDF speichern“ sichern', 4200);
}
async function pdfToDocView() {
  if (!S.pages.length) return toast('Bitte zuerst eine PDF öffnen');
  const html = await withBusy('Text wird übernommen…', pdfToHtml); if (!html) return;
  $('#docPage').innerHTML = html; S.docName = S.fileName; showView('doc');
  toast('Text übernommen – jetzt wie in Word bearbeiten', 3500);
}
async function exportWordFromPdf() {
  if (!S.pages.length) return toast('Bitte zuerst eine PDF öffnen');
  const blob = await withBusy('Word-Datei wird erstellt…', async () => {
    const html = await pdfToHtml(); const tmp = document.createElement('div'); tmp.className = 'a4';
    tmp.style.cssText = 'position:absolute;left:-99999px;top:0;width:794px'; tmp.innerHTML = html; document.body.appendChild(tmp);
    try { return await htmlToDocx(tmp); } finally { tmp.remove(); }
  });
  if (blob) await saveAsDialog(S.fileName || 'dokument', 'docx', blob, 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
}


/* ================= Zwei-Finger-Zoom ================= */
function initPinch(sc, getTarget, getZoom, applyZoom) {
  let st = null; const badge = $('#zoomBadge');
  const dist = t => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
  const mid = t => ({ x: (t[0].clientX + t[1].clientX) / 2, y: (t[0].clientY + t[1].clientY) / 2 });
  sc.addEventListener('touchstart', e => {
    if (e.touches.length !== 2) return; const el = getTarget(); if (!el) return;
    S.pinching = true; const m = mid(e.touches); const r = el.getBoundingClientRect();
    st = { d0: dist(e.touches) || 1, z0: getZoom(), el, ox: m.x - r.left, oy: m.y - r.top, m, f: 1 };
    const zz = parseFloat(el.style.zoom) || 1; el.style.transformOrigin = st.ox / zz + 'px ' + st.oy / zz + 'px';
    const a = document.activeElement; if (a && a.blur && sc.contains(a)) a.blur();
  }, { passive: true, capture: true });
  sc.addEventListener('touchmove', e => {
    if (!st || e.touches.length < 2) return; e.preventDefault();
    const f = clamp(dist(e.touches) / st.d0, 0.25 / st.z0, 4 / st.z0); st.f = f; st.m = mid(e.touches);
    st.el.style.transform = `scale(${f})`;
    badge.textContent = Math.round(st.z0 * f * 100) + ' %'; badge.style.display = 'block';
  }, { passive: false, capture: true });
  const end = e => {
    if (!st || e.touches.length >= 2) return; const s = st; st = null;
    s.el.style.transform = ''; badge.style.display = 'none';
    S._pinchedAt = Date.now(); setTimeout(() => { S.pinching = false; }, 50);
    if (Math.abs(s.f - 1) < 0.03) return;
    const el2 = applyZoom(s.z0 * s.f) || s.el;
    requestAnimationFrame(() => {
      const r = el2.getBoundingClientRect();
      sc.scrollLeft += r.left + s.ox * s.f - s.m.x; sc.scrollTop += r.top + s.oy * s.f - s.m.y;
    });
  };
  sc.addEventListener('touchend', end, { capture: true }); sc.addEventListener('touchcancel', end, { capture: true });
}
S.docZoom = 1;
function setDocZoom(z) {
  const el = $('#docPage'); S.docZoom = clamp(z, 0.4, 4);
  if (Math.abs(S.docZoom - 1) < 0.04) { S.docZoom = 1; el.style.zoom = ''; el.style.width = ''; return el; }
  const sc = $('#docScroller'); const cs = getComputedStyle(sc);
  const base = Math.min(794, sc.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight));
  el.style.width = base + 'px'; el.style.zoom = S.docZoom; return el;
}
window.addEventListener('resize', () => { if (S.docZoom !== 1) setDocZoom(S.docZoom); });

/* ================= Formularfelder (vorhandene PDF-Felder + eigene Felder) ================= */
const FKEY = (src, name) => src + '|' + name;
const isTouch = () => { try { return matchMedia('(pointer:coarse)').matches; } catch (e) { return false; } };
S.fieldZoom = (() => { try { return localStorage.getItem('pdfstudio.fieldZoom') !== '0'; } catch (e) { return true; } })();

/* --- Vorhandene Felder aus der PDF lesen (pdf.js) --- */
async function loadWidgets(pg, vp, src) {
  let anns = []; try { anns = await pg.getAnnotations({ intent: 'display' }); } catch (e) { return []; }
  const out = [];
  for (const a of anns) {
    if (a.subtype !== 'Widget' || !a.fieldName || a.hidden) continue;
    const ft = a.fieldType; if (!['Tx', 'Btn', 'Ch'].includes(ft)) continue; if (ft === 'Btn' && a.pushButton) continue;
    const t = vp.transform, tp = (x, y) => [t[0] * x + t[2] * y + t[4], t[1] * x + t[3] * y + t[5]];
    const p1 = tp(a.rect[0], a.rect[1]), p2 = tp(a.rect[2], a.rect[3]), r = [p1[0], p1[1], p2[0], p2[1]];
    const x = Math.min(r[0], r[2]), y = Math.min(r[1], r[3]), w = Math.abs(r[2] - r[0]), h = Math.abs(r[3] - r[1]);
    if (w < 2 || h < 2) continue;
    const da = a.defaultAppearanceData || {}; const fc = da.fontColor;
    const color = fc && fc.length >= 3 ? '#' + [fc[0], fc[1], fc[2]].map(v => (v | 0).toString(16).padStart(2, '0')).join('') : '#000000';
    const kind = ft === 'Tx' ? 'text' : ft === 'Ch' ? 'choice' : a.radioButton ? 'radio' : 'check';
    const wd = {
      id: a.id, name: a.fieldName, kind, x, y, w, h, fs: da.fontSize || 0, color, multi: !!a.multiLine, ro: !!a.readOnly, maxLen: a.maxLen || 0,
      align: a.textAlignment || 0, exportValue: a.exportValue, buttonValue: a.buttonValue, combo: !!a.combo, password: !!a.password,
      options: (a.options || []).map(o => ({ v: String(o.exportValue ?? o.displayValue ?? ''), t: String(o.displayValue ?? o.exportValue ?? '') }))
    };
    if (!src.vals.has(wd.name)) {
      let v = a.fieldValue; if (Array.isArray(v)) v = v[0];
      if ((kind === 'check' || kind === 'radio') && (!v || v === 'Off')) v = 'Off';
      src.vals.set(wd.name, v == null ? '' : String(v));
    }
    out.push(wd);
  }
  return out;
}
const widgetFs = w => w.fs > 0 ? (w.multi ? Math.min(w.fs, 16) : Math.min(w.fs, Math.max(6, w.h * 0.8))) : (w.multi ? 10 : clamp(w.h * 0.62, 6, 13));
const isOn = (w, v) => w.kind === 'radio' ? v === w.buttonValue : (v !== 'Off' && v !== '' && (!w.exportValue || v === w.exportValue));

function renderWidgets(p, ov) {
  if (p.src < 0 || !p.widgets || !p.widgets.length) return;
  const src = S.sources[p.src], z = S.zoom;
  for (const w of p.widgets) {
    const v = src.vals.get(w.name) ?? ''; let el;
    if (w.kind === 'text') {
      el = document.createElement(w.multi ? 'textarea' : 'input'); if (!w.multi) el.type = 'text';
      el.value = v; if (w.maxLen) el.maxLength = w.maxLen;
      el.addEventListener('input', () => setFieldVal(p.src, w.name, el.value, el));
    } else if (w.kind === 'check' || w.kind === 'radio') {
      el = document.createElement('input'); el.type = 'checkbox'; el.checked = isOn(w, v);
      el.dataset.on = w.kind === 'radio' ? w.buttonValue : (w.exportValue || 'Yes');
      el.addEventListener('change', () => {
        if (w.kind === 'check') setFieldVal(p.src, w.name, el.checked ? (w.exportValue || 'Yes') : 'Off', el);
        else setFieldVal(p.src, w.name, el.checked ? w.buttonValue : 'Off', el);
      });
    } else {
      el = document.createElement('select');
      if (!w.combo) el.size = Math.max(2, Math.min(w.options.length || 2, Math.floor(w.h / 12) || 2));
      if (w.combo || !w.options.some(o => o.v === v)) { const e0 = document.createElement('option'); e0.value = ''; e0.textContent = ''; el.appendChild(e0); }
      for (const o of w.options) { const op = document.createElement('option'); op.value = o.v; op.textContent = o.t; el.appendChild(op); }
      el.value = v; el.addEventListener('change', () => setFieldVal(p.src, w.name, el.value, el));
    }
    el.className = 'fw fw-' + (w.kind === 'radio' ? 'radio' : w.kind); el.dataset.fkey = FKEY(p.src, w.name);
    el.dataset.tk = 'w:' + p.id + '/' + w.id; el.title = w.name; el.spellcheck = false; el.autocomplete = 'off';
    if (w.ro) el.disabled = true;
    const fs = widgetFs(w);
    Object.assign(el.style, { left: w.x * z + 'px', top: w.y * z + 'px', width: w.w * z + 'px', height: w.h * z + 'px', fontSize: fs * z + 'px', color: w.color, textAlign: ['left', 'center', 'right'][w.align] || 'left' });
    el.addEventListener('focus', () => onFieldFocus(el, fs));
    el.addEventListener('pointerdown', e => e.stopPropagation());
    ov.appendChild(el);
  }
}
function setFieldVal(srcId, name, v, from) {
  const src = S.sources[srcId]; src.vals.set(name, v); src.dirty.add(name);
  for (const el of $$('.fw[data-fkey]')) {
    if (el === from || el.dataset.fkey !== FKEY(srcId, name)) continue;
    if (el.type === 'checkbox') el.checked = v === el.dataset.on; else el.value = v;
  }
  clearTimeout(setFieldVal._t); setFieldVal._t = setTimeout(refreshThumbs, 600);
}

/* --- Eigene Felder (Objekt-Typ "field") --- */
function makeFieldInput(p, o, el) {
  const z = S.zoom; let inp;
  if (o.kind === 'check') {
    inp = document.createElement('input'); inp.type = 'checkbox'; inp.checked = !!o.value;
    inp.addEventListener('change', () => { pushUndo(); o.value = inp.checked; refreshThumbs(); });
  } else {
    inp = document.createElement(o.multi ? 'textarea' : 'input'); if (!o.multi) inp.type = 'text';
    inp.value = o.value || ''; inp.style.fontSize = (o.size || 11) * z + 'px';
    inp.addEventListener('input', () => { o.value = inp.value; });
    inp.addEventListener('change', refreshThumbs);
  }
  inp.className = 'fin fw fw-' + (o.kind === 'check' ? 'check' : 'text'); inp.dataset.tk = 'o:' + o.id; inp.spellcheck = false; inp.autocomplete = 'off';
  inp.addEventListener('pointerdown', e => e.stopPropagation());
  inp.addEventListener('focus', () => {
    if (S._undoFor !== o.id) { pushUndo(); S._undoFor = o.id; }
    onFieldFocus(inp, o.kind === 'check' ? 12 : (o.size || 11), () => { if (S.sel !== o.id) { S.sel = o.id; renderOverlay(p); updPropbar(); return true; } });
  });
  el.appendChild(inp);
}
function addOwnField(p, f) {
  pushUndo();
  const size = f.kind === 'check' ? 0 : clamp(Math.round(Math.min(f.h * 0.6, 12) * 2) / 2, 6, 12);
  const o = { id: nid(), type: 'field', kind: f.kind, x: f.x, y: f.y, w: f.w, h: f.h, value: f.kind === 'check' ? false : '', size, multi: f.kind !== 'check' && f.h > 34, name: '' };
  S._undoFor = o.id; p.objs.push(o); S.sel = o.id; renderOverlay(p); updPropbar(); refreshThumbs();
  const inp = $(`.obj[data-id="${o.id}"] .fin`);
  if (inp && o.kind !== 'check') inp.focus();
  toast(f.how === 'guess' ? 'Kein Rahmen erkannt – Feld frei gesetzt (mit ⤡ anpassen)' : f.how === 'drawn' ? 'Feld eingefügt' : f.kind === 'check' ? 'Ankreuzfeld erkannt' : 'Feld erkannt – jetzt schreiben', 2200);
}

/* --- Automatische Erkennung der Feldgröße aus dem Seitenbild --- */
function guessField(p, pt) {
  const w = clamp(Math.min(200, p.w - pt.x - 20), 60, 200), h = 18;
  return { x: clamp(pt.x - 4, 0, p.w - w), y: clamp(pt.y - h / 2, 0, p.h - h), w, h, kind: 'text', how: 'guess' };
}
function detectField(p, pt) {
  const r = R.get(p.id); const fb = guessField(p, pt);
  if (!r || !r.scale || !r.cv || !r.cv.width) return fb;
  const s = r.scale, cv = r.cv, W = cv.width, H = cv.height;
  const X = Math.round(pt.x * s), Y = Math.round(pt.y * s);
  const y0 = Math.max(0, Math.round(Y - 110 * s)), y1 = Math.min(H - 1, Math.round(Y + 60 * s)), hh = y1 - y0 + 1;
  let data; try { data = cv.getContext('2d', { willReadFrequently: true }).getImageData(0, y0, W, hh).data; } catch (e) { return fb; }
  const g = new Uint8Array(W * hh);
  for (let i = 0, j = 0; i < g.length; i++, j += 4) g[i] = (data[j] * 0.3 + data[j + 1] * 0.59 + data[j + 2] * 0.11) < 190 ? 1 : 0;
  const D = (x, y) => (x < 0 || x >= W || y < y0 || y > y1) ? 0 : g[(y - y0) * W + x];
  const P = v => Math.max(1, Math.round(v * s));
  const rowFill = (y, a, b) => { let c = 0; for (let x = a; x <= b; x++) c += D(x, y); return c / Math.max(1, b - a + 1); };
  const colFill = (x, a, b) => { let c = 0; for (let y = a; y <= b; y++) c += D(x, y); return c / Math.max(1, b - a + 1); };
  // 1) Ankreuzkästchen um den Tippunkt
  if (!D(X, Y)) {
    const lim = P(15); let l = -1, rr = -1, u = -1, d = -1;
    for (let k = 1; k <= lim; k++) { if (l < 0 && D(X - k, Y)) l = X - k; if (rr < 0 && D(X + k, Y)) rr = X + k; if (u < 0 && D(X, Y - k)) u = Y - k; if (d < 0 && D(X, Y + k)) d = Y + k; }
    if (l >= 0 && rr >= 0 && u >= 0 && d >= 0) {
      const w = rr - l, h = d - u;
      if (w >= P(5) && h >= P(5) && w <= P(26) && h <= P(26) && w / h < 1.5 && h / w < 1.5 &&
        colFill(l, u, d) > .75 && colFill(rr, u, d) > .75 && rowFill(u, l, rr) > .75 && rowFill(d, l, rr) > .75)
        return { x: (l + 1) / s, y: (u + 1) / s, w: (w - 1) / s, h: (h - 1) / s, kind: 'check', how: 'auto' };
    }
  }
  // 2) Linien (Unterstrich bzw. Kasten)
  const G = P(2.5), MINL = P(16), TH = P(3.5);
  const hRun = (y, x) => {
    let sx = -1; for (let k = 0; k <= G; k++) { if (D(x + k, y)) { sx = x + k; break; } if (D(x - k, y)) { sx = x - k; break; } }
    if (sx < 0) return null;
    let a = sx, gap = 0; for (let xx = sx - 1; xx >= 0; xx--) { if (D(xx, y)) { a = xx; gap = 0; } else if (++gap > G) break; }
    let b = sx; gap = 0; for (let xx = sx + 1; xx < W; xx++) { if (D(xx, y)) { b = xx; gap = 0; } else if (++gap > G) break; }
    if (b - a < MINL || rowFill(y, a, b) < 0.55) return null; return { a, b };
  };
  const lineAt = (y, x) => {
    const run = hRun(y, x); if (!run) return null;
    let t = 1; while (t <= TH && rowFill(y + t, run.a, run.b) >= 0.55) t++;
    if (t > TH) return null;
    if (rowFill(y + t + 1, run.a, run.b) > 0.4 || rowFill(y - 1, run.a, run.b) > 0.4) return null;
    return { y, t, a: run.a, b: run.b };
  };
  let ys = Y - P(2); while (ys > y0 && hRun(ys - 1, X)) ys--;
  let bottom = null;
  for (let y = ys; y <= Math.min(y1 - TH - 2, Y + P(40)); y++) { const L = lineAt(y, X); if (L) { bottom = L; break; } }
  if (!bottom) return fb;
  let top = null;
  for (let y = bottom.y - P(5); y >= Math.max(y0 + 1, bottom.y - P(100)); y--) {
    if (!hRun(y, X)) continue;
    let yt = y; while (yt - 1 > y0 && hRun(yt - 1, X) && y - yt < TH) yt--;
    const L = lineAt(yt, X);
    const ov = L ? Math.min(L.b, bottom.b) - Math.max(L.a, bottom.a) : 0;
    if (L && ov > 0.3 * Math.min(L.b - L.a, bottom.b - bottom.a)) { top = L; break; }
    y = yt;
  }
  if (top) {
    const ty = top.y + top.t, by = bottom.y, a = ty + 1, b = by - 1;
    let left = -1, right = -1;
    if (b - a > 2) {
      const lo = Math.max(0, Math.max(top.a, bottom.a) - P(3)), hi = Math.min(W - 1, Math.min(top.b, bottom.b) + P(3));
      for (let x = X; x >= lo; x--) if (colFill(x, a, b) >= 0.8) { left = x; break; }
      for (let x = X; x <= hi; x++) if (colFill(x, a, b) >= 0.8) { right = x; break; }
    }
    if ((left >= 0 || right >= 0) && by - ty <= P(140)) {
      let xl = left >= 0 ? left : Math.max(top.a, bottom.a); while (left >= 0 && xl < X && colFill(xl + 1, a, b) >= 0.8) xl++;
      const xr = right >= 0 ? right : Math.min(top.b, bottom.b);
      // Beschriftung im Kasten (z. B. „PLZ“ oben links) aussparen
      let fy = ty, fx = xl; const ia = xl + P(1.5), ib = xr - P(1.5);
      const rowsDark = []; for (let y = ty + P(1); y < by - P(1); y++) if (rowFill(y, ia, ib) > 0) rowsDark.push(y);
      if (rowsDark.length) {
        const last = rowsDark[rowsDark.length - 1];
        if (last < ty + (by - ty) * 0.55 && by - last > P(10)) fy = last + P(1);
        else {
          let lastCol = -1; for (let x = ia; x <= ib; x++) if (colFill(x, ty + P(1), by - P(1)) > 0) lastCol = x;
          if (lastCol >= 0 && lastCol < xl + (xr - xl) * 0.45 && xr - lastCol > P(30)) fx = lastCol + P(3);
        }
      }
      const f = { x: (fx + 1) / s + 0.5, y: fy / s + 0.5, w: (xr - fx - 1) / s - 1, h: (by - fy) / s - 1, kind: 'text', how: 'auto' };
      if (f.w > 8 && f.h > 6) return f;
    }
  }
  // Unterstrich: Feld direkt über der Linie, freien Bereich neben Beschriftungen suchen
  const hpx = Math.max(P(12), Math.min(top ? bottom.y - (top.y + top.t) - P(2) : P(20), P(22)));
  const r0 = bottom.y - hpx, r1 = bottom.y - P(1.5);
  const occ = x => { for (let y = r0; y <= r1; y++) if (D(x, y)) return true; return false; };
  let xl = X, xr = X;
  if (!occ(X)) {
    while (xl > bottom.a && !occ(xl - 1)) xl--;
    while (xr < bottom.b && !occ(xr + 1)) xr++;
  }
  if (xr - xl < P(30)) { xl = bottom.a; xr = bottom.b; }
  return { x: xl / s, y: r0 / s, w: (xr - xl) / s, h: hpx / s - 1, kind: 'text', how: 'auto' };
}

/* --- Ausfüllen: Zoom, Weiter/Zurück --- */
let refocusing = false;
function onFieldFocus(el, fsPt, before) {
  if (refocusing) return;
  const tk = el.dataset.tk; S.activeField = tk;
  let rerender = before ? before() : false;
  if (S.fieldZoom && isTouch() && S.zoom * fsPt < 13) {
    S.zoom = clamp(15 / fsPt, S.zoom, 3.5); updZoomLbl(); renderAll(); rerender = true;
  }
  if (rerender) { const n = targetEl(tk); if (n) { refocusing = true; try { n.focus({ preventScroll: true }); } catch (e) { } refocusing = false; el = n; } }
  showFieldNav(true);
  const target = el; setTimeout(() => { try { target.scrollIntoView({ block: 'center', inline: 'center', behavior: 'smooth' }); } catch (e) { } }, 350);
}
const targetEl = tk => tk ? document.querySelector(`[data-tk="${CSS.escape(tk)}"]`) : null;
function fieldTargets() {
  const out = [];
  for (const p of S.pages) {
    const list = [];
    if (p.src >= 0 && p.widgets) for (const w of p.widgets) if (!w.ro) list.push({ tk: 'w:' + p.id + '/' + w.id, y: w.y, x: w.x, fs: widgetFs(w), empty: !(S.sources[p.src].vals.get(w.name) || '').replace(/^Off$/, '') });
    for (const o of p.objs) if (o.type === 'field') list.push({ tk: 'o:' + o.id, y: o.y, x: o.x, fs: o.size || 12, empty: !o.value });
    list.sort((a, b) => (Math.abs(a.y - b.y) < 4 ? a.x - b.x : a.y - b.y)); out.push(...list);
  }
  return out;
}
function focusTarget(tk) {
  const el = targetEl(tk); if (!el) return;
  try { el.focus({ preventScroll: true }); } catch (e) { el.focus(); }
  try { el.scrollIntoView({ block: 'center', inline: 'center', behavior: 'smooth' }); } catch (e) { }
}
function stepField(dir) {
  const list = fieldTargets(); if (!list.length) return;
  let i = list.findIndex(t => t.tk === S.activeField); i = i < 0 ? 0 : (i + dir + list.length) % list.length;
  focusTarget(list[i].tk);
}
function startFill() {
  if (!S.pages.length) return toast('Bitte zuerst eine PDF öffnen');
  if (S.tool !== 'select' && S.tool !== 'field') setTool('select', true);
  const list = fieldTargets();
  if (!list.length) { toast('Keine ausfüllbaren Felder – mit „Feld +“ eigene Felder anlegen', 3500); return; }
  if (S.fieldZoom || isTouch()) {
    const fs = Math.min(14, list.map(t => t.fs).sort((a, b) => a - b)[Math.floor(list.length * 0.3)] || 11);
    const nz = clamp((isTouch() ? 15 : 13) / fs, 0.25, 3.5);
    if (nz > S.zoom * 1.05) { S.zoom = nz; updZoomLbl(); renderAll(); }
  }
  focusTarget((list.find(t => t.empty) || list[0]).tk);
}
function showFieldNav(on) { $('#fieldNav').classList.toggle('show', !!on); document.body.classList.toggle('navOn', !!on); $('#fnZoom').classList.toggle('on', S.fieldZoom); }
function initFieldNav() {
  const nav = $('#fieldNav');
  nav.addEventListener('pointerdown', e => e.preventDefault());
  $('#fnPrev').onclick = () => stepField(-1);
  $('#fnNext').onclick = () => stepField(1);
  $('#fnDone').onclick = () => { const a = document.activeElement; if (a && a.blur) a.blur(); showFieldNav(false); };
  $('#fnZoom').onclick = () => {
    S.fieldZoom = !S.fieldZoom; try { localStorage.setItem('pdfstudio.fieldZoom', S.fieldZoom ? '1' : '0'); } catch (e) { }
    $('#fnZoom').classList.toggle('on', S.fieldZoom);
    toast(S.fieldZoom ? 'Auto-Zoom an: beim Antippen wird das Feld vergrößert' : 'Auto-Zoom aus');
    const el = targetEl(S.activeField);
    if (S.fieldZoom && el) { const tk = S.activeField; S.zoom = clamp((isTouch() ? 15 : 13) / (parseFloat(el.style.fontSize) / S.zoom || 11), S.zoom, 3.5); updZoomLbl(); renderAll(); focusTarget(tk); }
  };
  document.addEventListener('focusout', () => setTimeout(() => { const a = document.activeElement; if (!(a && a.dataset && a.dataset.tk)) showFieldNav(false); }, 200));
  const vv = window.visualViewport;
  if (vv) { const pos = () => { nav.style.bottom = Math.max(10, window.innerHeight - vv.height - vv.offsetTop + 10) + 'px'; }; vv.addEventListener('resize', pos); vv.addEventListener('scroll', pos); }
  $('#btnFill').onclick = startFill;
}

/* --- Speichern: Felder erhalten, ausfüllen, neue Felder anlegen --- */
function hasAcro(L, doc) { try { return !!doc.catalog.lookupMaybe(L.PDFName.of('AcroForm'), L.PDFDict); } catch (e) { return false; } }
function setButtonRaw(L, f, v) {
  const { PDFName } = L; const on = v && v !== 'Off';
  f.acroField.dict.set(PDFName.of('V'), PDFName.of(on ? v : 'Off'));
  for (const w of f.acroField.getWidgets()) {
    let names = []; try { const ap = w.getAppearances(); const n = ap && ap.normal; if (n && n.keys) names = n.keys().map(k => k.decodeText()); } catch (e) { }
    w.setAppearanceState(PDFName.of(on && names.includes(v) ? v : 'Off'));
  }
}
function fillFormValues(L, d, src) {
  if (!src || !src.dirty || !src.dirty.size || !hasAcro(L, d)) return;
  const form = d.getForm(); try { form.deleteXFA(); } catch (e) { }
  for (const name of src.dirty) {
    const v = src.vals.get(name) ?? ''; let f; try { f = form.getField(name); } catch (e) { continue; }
    try {
      if (f instanceof L.PDFTextField) {
        const ml = f.getMaxLength();
        try { const da = f.acroField.getDefaultAppearance() || ''; const m = da.match(/([\d.]+)\s+Tf/); const h = (f.acroField.getWidgets()[0] || { getRectangle: () => ({ height: 20 }) }).getRectangle().height; if (m && f.isMultiline() && (+m[1] === 0 || +m[1] > 24)) f.setFontSize(10); else if (m && +m[1] > h * 1.1) f.setFontSize(0); } catch (e) { }
        f.setText(ml ? String(v).slice(0, ml) : String(v));
      }
      else if (f instanceof L.PDFCheckBox) { try { (v && v !== 'Off') ? f.check() : f.uncheck(); } catch (e) { setButtonRaw(L, f, v); } }
      else if (f instanceof L.PDFRadioGroup) { try { if (v && v !== 'Off') f.select(v); else f.clear(); } catch (e) { setButtonRaw(L, f, v); } }
      else if (f instanceof L.PDFDropdown || f instanceof L.PDFOptionList) { if (v) f.select(v); else f.clear(); }
    } catch (e) { console.warn('Feld', name, e); }
  }
}
function registerFields(L, doc, page) {
  const { PDFName, PDFArray, PDFDict, PDFRef, PDFHexString } = L;
  const annots = page.node.lookupMaybe(PDFName.of('Annots'), PDFArray); if (!annots) return;
  const form = doc.getForm(); const acro = form.acroForm;
  let fields = acro.dict.lookupMaybe(PDFName.of('Fields'), PDFArray); if (!fields) { fields = doc.context.obj([]); acro.dict.set(PDFName.of('Fields'), fields); }
  const have = new Set(fields.asArray().map(r => r.toString()));
  const names = new Set(); try { for (const f of form.getFields()) names.add(f.getName()); } catch (e) { }
  for (let i = 0; i < annots.size(); i++) {
    const ref = annots.get(i); const d = doc.context.lookup(ref); if (!(d instanceof PDFDict)) continue;
    const st = d.get(PDFName.of('Subtype')); if (!st || st.toString() !== '/Widget') continue;
    let topRef = ref, top = d;
    for (let k = 0; k < 20; k++) { const pr = top.get(PDFName.of('Parent')); if (!pr) break; const pd = doc.context.lookup(pr); if (!(pd instanceof PDFDict)) break; topRef = pr; top = pd; }
    if (!(topRef instanceof PDFRef) || have.has(topRef.toString())) continue;
    const T = top.lookup(PDFName.of('T')); let nm = T && T.decodeText ? T.decodeText() : '';
    if (nm && names.has(nm)) { let k = 2; while (names.has(nm + '_' + k)) k++; nm = nm + '_' + k; top.set(PDFName.of('T'), PDFHexString.fromText(nm)); }
    names.add(nm); fields.push(topRef); have.add(topRef.toString());
  }
}
function pruneOrphanFields(L, doc) {
  const { PDFName, PDFArray, PDFDict } = L;
  const acroD = doc.catalog.lookupMaybe(PDFName.of('AcroForm'), PDFDict); if (!acroD) return;
  const fields = acroD.lookupMaybe(PDFName.of('Fields'), PDFArray); if (!fields) return;
  const onPage = new Set();
  for (const pg of doc.getPages()) { const a = pg.node.lookupMaybe(PDFName.of('Annots'), PDFArray); if (a) for (let i = 0; i < a.size(); i++) onPage.add(a.get(i).toString()); }
  const widgets = (ref, depth) => {
    const d = doc.context.lookup(ref); if (!(d instanceof PDFDict) || depth > 15) return [];
    const kids = d.lookupMaybe(PDFName.of('Kids'), PDFArray); if (!kids) return [ref];
    let out = []; for (let i = 0; i < kids.size(); i++) out = out.concat(widgets(kids.get(i), depth + 1)); return out;
  };
  for (let i = fields.size() - 1; i >= 0; i--) { const w = widgets(fields.get(i), 0); if (w.length && !w.some(r => onPage.has(r.toString()))) fields.remove(i); }
}
function addOwnFields(L, doc, list) {
  const form = doc.getForm(); const names = new Set(); try { for (const f of form.getFields()) names.add(f.getName()); } catch (e) { }
  let n = 1;
  for (const [p, page, o] of list) {
    let name = (o.name || '').trim(); if (!name || names.has(name)) { while (names.has('Feld ' + n)) n++; name = 'Feld ' + n; } names.add(name);
    const [ax, ay] = mapPt(p, o.x, o.y), [bx, by] = mapPt(p, o.x + o.w, o.y + o.h);
    const rect = { x: Math.min(ax, bx), y: Math.min(ay, by), width: Math.abs(bx - ax), height: Math.abs(by - ay), borderWidth: 0, borderColor: undefined, backgroundColor: undefined, rotate: L.degrees(p.rot || 0) };
    try {
      if (o.kind === 'check') { const cb = form.createCheckBox(name); cb.addToPage(page, rect); if (o.value) cb.check(); }
      else { const tf = form.createTextField(name); if (o.multi) tf.enableMultiline(); tf.addToPage(page, { ...rect, textColor: L.rgb(0, 0, 0) }); try { tf.setFontSize(o.size || 11); } catch (e) { } if (o.value) tf.setText(String(o.value)); }
    } catch (e) { console.warn('Eigenes Feld', e); }
  }
}
async function finishFormAppearances(L, doc) {
  if (!hasAcro(L, doc)) return;
  const form = doc.getForm();
  try { form.updateFieldAppearances(); return; } catch (e) { }
  try { const font = await doc.embedFont(b64ToBytes(EMBED_FONTS['DejaVu Sans'].r), { subset: false }); form.updateFieldAppearances(font); return; } catch (e) { console.warn(e); }
  try { form.acroForm.dict.set(L.PDFName.of('NeedAppearances'), L.PDFBool.True); } catch (e) { }
}
function deleteRemovedPageContent(L, doc, removed, kept) {
  const { PDFName, PDFArray, PDFRef } = L; const keep = new Set();
  const refsOf = pg => { const c = pg.node.get(PDFName.of('Contents')); if (c instanceof PDFRef) return [c]; const a = pg.node.lookupMaybe(PDFName.of('Contents'), PDFArray); return a ? a.asArray().filter(x => x instanceof PDFRef) : []; };
  for (const pg of kept) for (const r of refsOf(pg)) keep.add(r.toString());
  for (const pg of removed) { for (const r of refsOf(pg)) if (!keep.has(r.toString())) doc.context.delete(r); try { doc.context.delete(pg.ref); } catch (e) { } }
}
async function buildPdf() {
  const L = await getPdfLib(); const { PDFDocument } = L;
  const used = [...new Set(S.pages.filter(p => p.src >= 0).map(p => p.src))];
  const baseSrc = used.find(i => S.sources[i].hasForm);
  let doc, baseOrig = [];
  if (baseSrc !== undefined) {
    doc = await PDFDocument.load(S.sources[baseSrc].bytes, { ignoreEncryption: true, updateMetadata: false });
    baseOrig = doc.getPages(); for (let i = baseOrig.length - 1; i >= 0; i--) doc.removePage(i);
  } else doc = await PDFDocument.create();
  const fk = await getFontkit(); if (fk) doc.registerFontkit(fk);
  const ctx = { PDFLib: L, doc, fk, cache: {}, img: new Map() };
  const copies = {}, usedBase = new Set(), own = [];
  const copyOf = async i => {
    if (!copies[i]) { const d = await PDFDocument.load(S.sources[i].bytes, { ignoreEncryption: true }); fillFormValues(L, d, S.sources[i]); if (hasAcro(L, d)) { try { d.getForm().updateFieldAppearances(); } catch (e) { } } copies[i] = d; }
    return copies[i];
  };
  for (const p of S.pages) {
    let page;
    if (p.src >= 0 && p.src === baseSrc && !usedBase.has(p.idx)) { usedBase.add(p.idx); page = doc.addPage(baseOrig[p.idx]); }
    else if (p.src >= 0) { const [cp] = await doc.copyPages(await copyOf(p.src), [p.idx]); page = doc.addPage(cp); if (S.sources[p.src].hasForm) registerFields(L, doc, page); }
    else page = doc.addPage([p.w, p.h]);
    for (const o of p.objs) { if (o.type === 'field') own.push([p, page, o]); else await drawObj(ctx, page, p, o); }
  }
  if (baseSrc !== undefined) {
    deleteRemovedPageContent(L, doc, baseOrig.filter((pg, i) => !usedBase.has(i)), baseOrig.filter((pg, i) => usedBase.has(i)));
    pruneOrphanFields(L, doc); fillFormValues(L, doc, S.sources[baseSrc]);
  }
  if (own.length) addOwnFields(L, doc, own);
  await finishFormAppearances(L, doc);
  doc.setProducer('PDF Studio'); doc.setModificationDate(new Date());
  if (ctx.fallbackUsed) toast('Hinweis: Zusatzschriften nicht verfügbar – Standardschrift verwendet', 4000);
  return await doc.save({ updateFieldAppearances: false });
}

/* ================= Ansicht & Ereignisse ================= */
function showView(v) {
  $$('.tab').forEach(t => t.classList.toggle('active', t.dataset.view === v));
  $$('.view').forEach(x => x.classList.toggle('active', x.id === 'view-' + v));
  $('#btnSave').style.display = v === 'doc' ? 'none' : '';
  if (v === 'pages' && thumbsDirty) renderThumbs(); else if (v === 'pages') renderThumbs();
  if (v === 'edit') { for (const p of S.pages) { const r = R.get(p.id); if (r && r.box.getBoundingClientRect().height) { } } if (!R.size && S.pages.length) renderAll(); }
}
async function handleFiles(files) {
  for (const f of [...files]) {
    const ext = extOf(f.name);
    try {
      if (ext === 'pdf' || f.type === 'application/pdf') {
        const bytes = new Uint8Array(await readAB(f)); let mode = 'replace';
        if (S.pages.length) { mode = await ask('PDF öffnen', `<p>„${esc(f.name)}“ – es ist bereits ein Dokument geöffnet.</p>`, [['Abbrechen', null], ['Anhängen', 'append'], ['Ersetzen', 'replace', 'primary']]); if (!mode) continue; }
        await withBusy('PDF wird geladen…', () => openPdfBytes(bytes, baseName(f.name), mode)); showView('edit');
      } else if (IMG_EXT.includes(ext) || (f.type || '').startsWith('image/')) { await withBusy('Bild wird geladen…', () => addImagePage(f)); showView('edit'); }
      else if (DOC_EXT.includes(ext)) await withBusy('Datei wird eingelesen…', () => importDocFile(f));
      else if (ext === 'doc') ask('Altes Word-Format (.doc)', '<p>Bitte die Datei in Word oder LibreOffice als <b>.docx</b> speichern und dann einlesen.</p>', [['OK', 1, 'primary']]);
      else toast('Dateityp nicht unterstützt: .' + ext);
    } catch (e) { ask('Fehler', '<p>' + esc(e.message || e) + '</p>', [['OK', 1, 'primary']]); }
  }
}
const HELP = `<p><b>Bearbeiten</b><br>✎ <b>Text ändern</b>: gestrichelte Zeile antippen und neu schreiben (leer lassen = Zeile löschen).<br>T+ <b>Text</b>: auf die Seite tippen und schreiben – Schrift, Größe, Farbe oben wählen.<br>⌫ <b>Entfernen</b>: Rechteck über eine Passage ziehen – sie wird abgedeckt (Weiß oder Schwarz).<br>▭ <b>Feld +</b>: in ein Kästchen oder auf eine Linie tippen – die Feldgröße wird automatisch erkannt (Ankreuzkästchen auch). Mit Maus/Stift kann man ein Feld auch aufziehen.<br>🔍 <b>Ausfüllen</b>: vergrößert die Seite und springt mit „Weiter ›“ von Feld zu Feld. Vorhandene PDF-Formularfelder werden automatisch erkannt; beim Speichern bleiben alle Felder samt Inhalt erhalten und können später weiter bearbeitet werden.<br>🖼 <b>Bild</b>: JPG, PNG, GIF, TIFF einfügen. ✍ <b>Unterschrift</b>: mit Stift, Finger oder Maus.</p>
<p><b>Seiten</b>: löschen ✕, duplizieren ⧉, mit ⠿ ziehen oder ◀ ▶ umsortieren, leere Seiten / weitere PDFs / Bilder hinzufügen.</p>
<p><b>Dokument</b>: Bearbeiten wie in Word. Word, Excel, OpenOffice und TXT einlesen, dann „In PDF umwandeln“ oder als Word speichern. „Aus PDF“ übernimmt den Text einer PDF.</p>
<p style="font-size:12px">Hinweis: Entfernter Text wird in der PDF optisch abgedeckt. Für vertrauliche Inhalte die Funktion „Wie Word bearbeiten“ und neu als PDF umwandeln nutzen – dann ist der alte Text wirklich weg.</p>`;
async function menuAct(a) {
  $('#menu').classList.remove('show');
  if (a === 'open') $('#fOpen').click();
  else if (a === 'savePdf') savePdf();
  else if (a === 'exportWord') exportWordFromPdf();
  else if (a === 'toDoc') pdfToDocView();
  else if (a === 'importDoc') $('#fImport').click();
  else if (a === 'appendPdf') $('#fPdf').click();
  else if (a === 'newPdf') {
    if (S.pages.length && !(await ask('Neues PDF', '<p>Das aktuelle Dokument wird geschlossen (nicht gespeicherte Änderungen gehen verloren).</p>', [['Abbrechen', 0], ['Neu anlegen', 1, 'primary']]))) return;
    S.pages = [blankPage()]; S.undo = []; S.redo = []; updUndo(); setFileName('neu'); fitZoom(); renderAll(); refreshThumbs(); showView('edit');
  } else if (a === 'help') ask('Hilfe', HELP, [['Alles klar', 1, 'primary']]);
}
function setTheme(t) {
  S.theme = t; document.body.classList.toggle('light', t === 'light');
  $('#btnTheme').textContent = t === 'light' ? '🌙' : '☀️'; $('#btnTheme').title = t === 'light' ? 'Dunkles Design' : 'Helles Design';
  const m = document.querySelector('meta[name=theme-color]'); if (m) m.content = t === 'light' ? '#d6eeff' : '#22488f';
  try { localStorage.setItem('pdfstudio.theme', t); } catch (e) { }
}
function init() {
  let th = 'light'; try { th = localStorage.getItem('pdfstudio.theme') || 'light'; } catch (e) { }
  setTheme(th); $('#btnTheme').onclick = () => setTheme(S.theme === 'light' ? 'dark' : 'light');
  fillFontSelects();
  const ds = $('#dSize'); for (const s of [8, 9, 10, 10.5, 11, 12, 14, 16, 18, 20, 24, 28, 32, 36, 48, 72]) { const o = document.createElement('option'); o.value = s; o.textContent = s + ' pt'; ds.appendChild(o); } ds.value = 11;
  $('#dFont').value = 'Carlito';
  registerEmbeddedFonts(); loadSigs(); initSig();
  $$('.tab').forEach(t => t.onclick = () => showView(t.dataset.view));
  $('#btnOpen').onclick = () => $('#fOpen').click();
  $('#btnSave').onclick = savePdf;
  $('#btnMenu').onclick = e => { e.stopPropagation(); $('#menu').classList.toggle('show'); };
  document.addEventListener('click', e => { const b = e.target.closest('[data-act]'); if (b) { e.stopPropagation(); menuAct(b.dataset.act); return; } if (!e.target.closest('#menu')) $('#menu').classList.remove('show'); });
  $('#fOpen').onchange = e => { handleFiles(e.target.files); e.target.value = ''; };
  $('#fPdf').onchange = async e => { for (const f of [...e.target.files]) { try { const b = new Uint8Array(await readAB(f)); await withBusy('PDF wird angehängt…', () => openPdfBytes(b, baseName(f.name), S.pages.length ? 'append' : 'replace')); } catch (er) { toast(er.message); } } e.target.value = ''; };
  $('#fImg').onchange = e => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; if (S._imgAsPage) { S._imgAsPage = false; withBusy('Bild wird geladen…', () => addImagePage(f, S.pages.length)); } else withBusy('Bild wird geladen…', () => insertImageOnPage(f)); };
  $('#fImport').onchange = e => { const f = e.target.files[0]; e.target.value = ''; if (f) handleFiles([f]); };
  $('#fFont').onchange = async e => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; const n = await addCustomFont(f); if (n) { if (S._fontTarget === 'doc') { $('#dFont').value = n; docCmd('fontName', fontCss(n)); } else { $('#pbFont').value = n; applyProp(o => o.font = n); } toast('Schrift „' + n + '“ hinzugefügt'); } };
  $('#fDocImg').onchange = async e => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; const im = await withBusy('Bild wird geladen…', () => fileToImage(f)); if (im) docCmd('insertHTML', `<img src="${im.src}" width="${Math.min(600, Math.round(im.w))}">`); };
  // Werkzeuge
  $$('#tools .tool').forEach(b => b.onclick = () => setTool(b.dataset.tool));
  $('#btnUndo').onclick = doUndo; $('#btnRedo').onclick = doRedo; $('#pgUndo').onclick = doUndo;
  $('#zoomIn').onclick = () => setZoom(S.zoom * 1.2); $('#zoomOut').onclick = () => setZoom(S.zoom / 1.2);
  $('#zoomFit').onclick = () => { if (!S.pages.length) return; fitZoom(); renderAll(); };
  // Eigenschaften
  $('#pbFont').onchange = e => { const v = e.target.value; if (v === '__custom') { S._fontTarget = 'pdf'; updPropbar(); $('#fFont').click(); return; } applyProp(o => o.font = v); };
  $('#pbSize').onchange = e => { const v = clamp(+e.target.value || 12, 4, 200); applyProp(o => o.size = v); };
  $('#pbColor').oninput = e => { const [p, o] = S.sel ? findObj(S.sel) : []; if (o) { o.color = e.target.value; const el = $(`.obj[data-id="${o.id}"]`); if (el) el.style.color = o.color; } else S.def.color = e.target.value; };
  $('#pbColor').onchange = () => { refreshThumbs(); };
  $('#pbBold').onclick = () => applyProp(o => o.bold = !o.bold);
  $('#pbItalic').onclick = () => applyProp(o => o.italic = !o.italic);
  $('#pbCover').oninput = e => { const [p, o] = S.sel ? findObj(S.sel) : []; if (o && o.cover) { o.cover.color = e.target.value; renderOverlay(p); } };
  $('#pbFill').oninput = e => { const [p, o] = S.sel ? findObj(S.sel) : []; if (o) { o.color = e.target.value; const el = $(`.obj[data-id="${o.id}"]`); if (el) el.style.background = o.color; } };
  $('#pbWhite').onclick = () => applyProp(o => o.color = '#ffffff');
  $('#pbBlack').onclick = () => applyProp(o => o.color = '#000000');
  $('#pbDel').onclick = () => { const [p, o] = S.sel ? findObj(S.sel) : []; if (o) deleteObj(p, o); };
  // Seiten
  $('#pgBlank').onclick = () => { pushUndo(); const last = S.pages[S.pages.length - 1]; S.pages.push(blankPage(last ? last.w : 595.28, last ? last.h : 841.89)); if (S.pages.length === 1) setFileName('neu'); fitZoom(); renderAll(); renderThumbs(); toast('Leere Seite hinzugefügt'); };
  $('#pgAppend').onclick = () => $('#fPdf').click();
  $('#pgImage').onclick = () => { S._imgAsPage = true; $('#fImg').click(); };
  // Dokument
  $$('#docTools [data-cmd]').forEach(b => { b.addEventListener('pointerdown', e => e.preventDefault()); b.onclick = () => docCmd(b.dataset.cmd); });
  $('#dBlock').onchange = e => docCmd('formatBlock', '<' + e.target.value + '>');
  $('#dFont').onchange = e => { const v = e.target.value; if (v === '__custom') { S._fontTarget = 'doc'; e.target.value = 'Carlito'; $('#fFont').click(); return; } docCmd('fontName', fontCss(v)); };
  $('#dSize').onchange = e => setDocSize(e.target.value);
  $('#dColor').onchange = e => docCmd('foreColor', e.target.value);
  $('#dTable').onclick = () => docCmd('insertHTML', '<table><tr><th>Spalte 1</th><th>Spalte 2</th><th>Spalte 3</th></tr><tr><td><br></td><td><br></td><td><br></td></tr><tr><td><br></td><td><br></td><td><br></td></tr></table><p><br></p>');
  $('#dImg').onclick = () => $('#fDocImg').click();
  $('#dBreak').onclick = () => docCmd('insertHTML', '<hr class="pagebreak"><p><br></p>');
  $('#dImport').onclick = () => $('#fImport').click();
  $('#dFromPdf').onclick = pdfToDocView;
  $('#dToPdf').onclick = convertDocToPdf;
  $('#dSaveDocx').onclick = async () => { const blob = await withBusy('Word-Datei wird erstellt…', () => htmlToDocx($('#docPage'))); if (blob) saveAsDialog(S.docName || 'dokument', 'docx', blob, 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'); };
  $('#docPage').addEventListener('paste', e => { const h = e.clipboardData && e.clipboardData.getData('text/html'); if (h) { e.preventDefault(); document.execCommand('insertHTML', false, sanitizeHtml(h)); } });
  // Tastatur
  document.addEventListener('keydown', e => {
    const ed = e.target.isContentEditable || /INPUT|SELECT|TEXTAREA/.test(e.target.tagName);
    if (ed || !$('#view-edit').classList.contains('active')) { if (e.key === 'Escape' && S.sel) { e.target.blur && e.target.blur(); select(null); } return; }
    if ((e.key === 'Delete' || e.key === 'Backspace') && S.sel) { e.preventDefault(); const [p, o] = findObj(S.sel); if (o) deleteObj(p, o); }
    else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); e.shiftKey ? doRedo() : doUndo(); }
    else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') { e.preventDefault(); doRedo(); }
    else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); savePdf(); }
  });
  // Drag & Drop
  let dc = 0;
  document.addEventListener('dragenter', e => { if (e.dataTransfer && [...e.dataTransfer.types].includes('Files')) { dc++; document.body.classList.add('dragover'); } });
  document.addEventListener('dragleave', () => { dc = Math.max(0, dc - 1); if (!dc) document.body.classList.remove('dragover'); });
  document.addEventListener('dragover', e => e.preventDefault());
  document.addEventListener('drop', e => { e.preventDefault(); dc = 0; document.body.classList.remove('dragover'); if (e.dataTransfer.files.length) handleFiles(e.dataTransfer.files); });
  initFieldNav();
  { const tb = $('#tools'); const upd = () => tb.classList.toggle('atEnd', tb.scrollLeft + tb.clientWidth >= tb.scrollWidth - 4); tb.addEventListener('scroll', upd, { passive: true }); window.addEventListener('resize', upd); setTimeout(upd, 300); }
  $('#pbMulti').onclick = () => applyProp(o => { if (o.type === 'field') o.multi = !o.multi; });
  initPinch($('#editScroller'), () => S.pages.length ? $('#pagesWrap') : null, () => S.zoom, z => { S.zoom = clamp(z, 0.25, 4); updZoomLbl(); renderAll(); return $('#pagesWrap'); });
  initPinch($('#docScroller'), () => $('#docPage'), () => S.docZoom, setDocZoom);
  renderAll(); updUndo(); setFileName('');
  setTimeout(() => { getPdfjs().catch(() => { }); getPdfLib().catch(() => { }); }, 400);
  window.applyDocxImageSizes = applyDocxImageSizes; window.__app = { S, buildPdf, htmlToPdf, htmlToDocx, pdfToHtml, handleFiles, openPdfBytes, setTool, editLine, ensureLines, renderAll, fileToImage, placeSignature, exportWordFromPdf, importDocFile };
}
init();
let lastW = window.innerWidth;
window.addEventListener('resize', () => { clearTimeout(window.__rz); window.__rz = setTimeout(() => { if (Math.abs(window.innerWidth - lastW) > 60 && S.pages.length) { lastW = window.innerWidth; fitZoom(); renderAll(); } }, 250); });

/* ================= Installierte App: Teilen / Dateien öffnen ================= */
(async () => {
  if (!IN_APP && 'serviceWorker' in navigator && /^https?:$/.test(location.protocol) && window.self === window.top) {
    try { await navigator.serviceWorker.register('sw.js', { scope: './' }); } catch (e) { }
  }
  if ('launchQueue' in window) {
    try { window.launchQueue.setConsumer(async p => { if (!p.files || !p.files.length) return; const fs = await Promise.all(p.files.map(h => h.getFile())); handleFiles(fs); }); } catch (e) { }
  }
  const q = new URLSearchParams(location.search);
  if (q.has('shared')) {
    try { history.replaceState(null, '', location.pathname); } catch (e) { }
    try {
      const c = await caches.open('pdfstudio-share'); const files = [];
      for (const req of await c.keys()) {
        const r = await c.match(req); const blob = await r.blob();
        files.push(new File([blob], decodeURIComponent(r.headers.get('X-File-Name') || 'datei'), { type: blob.type }));
        await c.delete(req);
      }
      if (files.length) handleFiles(files); else toast('Keine Datei empfangen');
    } catch (e) { toast('Geteilte Datei konnte nicht gelesen werden'); }
  }
})();

/* ================= Android-App: geöffnete/geteilte Dateien, Zurück-Taste ================= */
if (IN_APP) {
  window.__androidIncoming = async list => {
    const files = [];
    for (const it of list) {
      try { const r = await fetch(it.url); if (!r.ok) throw new Error(r.status); const b = await r.blob(); files.push(new File([b], it.name || 'datei', { type: it.type || b.type })); }
      catch (e) { toast('Datei konnte nicht gelesen werden: ' + (it.name || '')); }
    }
    if (files.length) handleFiles(files);
  };
  window.__androidBack = () => {
    const open = ['#dlg', '#sigModal'].map(s => $(s)).find(m => m && m.classList.contains('show'));
    if (open) { if (open.id === 'dlg') { const c = $('#dlgBtns button'); if (c) c.click(); } else closeSig(); return true; }
    if ($('#menu').classList.contains('show')) { $('#menu').classList.remove('show'); return true; }
    const ae = document.activeElement; if (ae && ae.dataset && ae.dataset.tk) { ae.blur(); showFieldNav(false); return true; }
    if (S.sel) { select(null); return true; }
    if (!$('#view-edit').classList.contains('active')) { showView('edit'); return true; }
    return false;
  };
  try { window.AndroidBridge.ready(); } catch (e) { }
}
