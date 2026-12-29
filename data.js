'use strict';
/* Dati: IndexedDB sul dispositivo, utilità comuni, ripetizione dilazionata. Nessun server. */

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const mmss = s => { s = Math.max(0, Math.round(s)); return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0'); };
const plural = (n, one, many) => n + ' ' + (n === 1 ? one : many);
const dateIt = t => new Date(t).toLocaleDateString('it-IT', { day: 'numeric', month: 'short' });

/* Preferenze piccole */
const pref = {
  get(k, d) { try { const v = localStorage.getItem('qd-' + k); return v === null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem('qd-' + k, JSON.stringify(v)); } catch { } }
};

const I = {
  x: 'M6 6l12 12M18 6L6 18', plus: 'M12 5v14M5 12h14', minus: 'M5 12h14', list: 'M9 6h11M9 12h11M9 18h11M4.500 6h.01M4.500 12h.01M4.500 18h.01', menu: 'M4 7h16M4 12h16M4 17h16',
  back: 'M15 5l-7 7 7 7', undo: 'M8 5L4 9l4 4M4 9h10a5.5 5.5 0 010 11h-3', redo: 'M16 5l4 4-4 4M20 9H10a5.5 5.5 0 000 11h3',
  search: 'M11 4a7 7 0 100 14 7 7 0 000-14zM16 16l4.5 4.5', mic: 'M12 3a3 3 0 00-3 3v5a3 3 0 006 0V6a3 3 0 00-3-3zM6 11a6 6 0 0012 0M12 17v4',
  more: 'M5 11a1 1 0 100 2 1 1 0 000-2zM12 11a1 1 0 100 2 1 1 0 000-2zM19 11a1 1 0 100 2 1 1 0 000-2z', pdf: 'M7 3h7l5 5v13H7zM14 3v5h5M10 13h6M10 17h6', save: 'M12 4v11M7.5 11l4.5 4.5 4.5-4.5M4 20h16',
  notes: 'M6 3h12v18H6zM9.5 8h5M9.5 12h5', cards: 'M4 8h12v12H4zM8 8V4h12v12h-4', trash: 'M4 7h16M9 7V4h6v3M6.5 7l1 13h9l1-13M10 11v5M14 11v5',
  pen: 'M4 20l1.2-4.6L16 4.6l3.4 3.4L8.6 18.8zM13.5 7.1l3.4 3.4', hi: 'M9 14l-3 3v2h5l2-2M9 14l8-10 4 3.5-8 9.5zM3 21h9',
  era: 'M8 19l-4.5-4.5 10-10L20 11l-8 8zM8.5 9.5l6.5 6.5M8 19h12', lasso: 'M12 4c5 0 8.5 2.2 8.5 5.5S17 15 12 15 3.5 12.8 3.5 9.5 7 4 12 4zM7 14.2c-1.6 1.6-.8 3.6 1 3.3 2-.3 2.3 1.500.8 3.500',
  text: 'M5 7V4.500h14V7M12 4.500v15M9 19.500h6', tape: 'M3 8h18v8H3zM8 8l-3 8M13 8l-3 8M18 8l-3 8', play: 'M7 4.500l12 7.500-12 7.500z', pause: 'M8 5v14M16 5v14',
  tune: 'M4 7h9M19 7h1M4 17h1M11 17h9M16 4.500a2.500 2.500 0 100 5 2.500 2.500 0 000-5zM8 14.500a2.500 2.500 0 100 5 2.500 2.500 0 000-5z', magic: 'M4 20L14 10M16 3l1.200 2.800L20 7l-2.800 1.200L16 11l-1.200-2.800L12 7l2.800-1.200zM19.500 13l.7 1.800 1.800.7-1.800.7-.7 1.800-.7-1.800-1.800-.7 1.800-.7z',
  copy: 'M8 8h12v12H8zM16 8V4H4v12h4', edit: 'M4 20l1-4L16 5l3 3L8 19z', restore: 'M4 12a8 8 0 108-8 8 8 0 00-6 3M4 4v4h4'
};
const icon = n => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${I[n]}"/></svg>`;
const paintIcons = r => $$('[data-i]', r).forEach(e => { if (!e.firstElementChild) e.insertAdjacentHTML('afterbegin', icon(e.dataset.i)); });

/* IndexedDB */
const STORES = ['notebooks', 'notes', 'pages', 'cards', 'recs', 'assets'];
const DB = {
  h: null, mem: null,
  open() {
    return new Promise(res => {
      const fallback = () => { this.mem = Object.fromEntries(STORES.map(s => [s, new Map()])); res(false); };
      try {
        const r = indexedDB.open('quadretti', 1);
        r.onupgradeneeded = () => STORES.forEach(s => {
          const o = r.result.createObjectStore(s, { keyPath: 'id' });
          if (s === 'pages' || s === 'recs') o.createIndex('note', 'note');
        });
        r.onsuccess = () => { this.h = r.result; this.h.onversionchange = () => this.h.close(); res(true); };
        r.onerror = fallback;
      } catch { fallback(); }
    });
  },
  req(store, mode, fn) {
    return new Promise((res, rej) => {
      const tx = this.h.transaction(store, mode), r = fn(tx.objectStore(store));
      tx.oncomplete = () => res(r && r.result);
      tx.onerror = tx.onabort = () => rej(tx.error || r?.error);
    });
  },
  all(s) { return this.mem ? Promise.resolve([...this.mem[s].values()]) : this.req(s, 'readonly', o => o.getAll()); },
  get(s, id) { return this.mem ? Promise.resolve(this.mem[s].get(id)) : this.req(s, 'readonly', o => o.get(id)); },
  of(s, note) { return this.mem ? Promise.resolve([...this.mem[s].values()].filter(v => v.note === note)) : this.req(s, 'readonly', o => o.index('note').getAll(note)); },
  put(s, v) {
    if (this.mem) { this.mem[s].set(v.id, v); return Promise.resolve(); }
    return this.req(s, 'readwrite', o => o.put(v)).catch(e => {
      toast(e?.name === 'QuotaExceededError' ? 'Spazio esaurito: fai un backup ed elimina qualche nota.' : 'Salvataggio non riuscito. Fai un backup.');
      throw e;
    });
  },
  del(s, id) { if (this.mem) { this.mem[s].delete(id); return Promise.resolve(); } return this.req(s, 'readwrite', o => o.delete(id)); }
};

const S = { nbs: [], notes: [], cards: [], view: { k: 'all' }, q: '' };
const COLORS = ['#2340c4', '#d7263d', '#0b8457', '#f08a00', '#7b2cbf', '#0a7e9e', '#c2185b', '#3d4457'];
const nbOf = id => S.nbs.find(n => n.id === id);

function toast(msg, act, ms) {
  const t = $('#toast');
  t.textContent = msg;
  if (act) { const b = document.createElement('button'); b.textContent = act[0]; b.onclick = () => { t.className = ''; act[1](); }; t.append(b); }
  t.className = 'on';
  clearTimeout(toast.t);
  toast.t = setTimeout(() => t.className = '', ms || (act ? 6500 : 3500));
}

/* Finestra di dialogo: risolve con il valore del bottone premuto (null se chiusa) */
function dialog(title, body, buttons, onOpen) {
  return new Promise(res => {
    const d = $('#dlg');
    if (d.open) d.close();
    d.className = '';
    d.innerHTML = `<form method="dialog"><header><h2>${esc(title)}</h2><button type="button" class="ic" data-v="" aria-label="Chiudi">${icon('x')}</button></header><div class="body">${body}</div>` +
      (buttons?.length ? `<footer>${buttons.map(b => `<button type="${b.pri ? 'submit' : 'button'}" class="btn ${b.pri ? 'pri' : ''} ${b.bad ? 'bad' : ''}" data-v="${b.v}">${esc(b.t)}</button>`).join('')}</footer>` : '') + '</form>';
    let val = null;
    const done = v => { val = v || null; d.close(); };
    d.onclick = e => { const b = e.target.closest('[data-v]'); if (b) { e.preventDefault(); done(b.dataset.v); } else if (e.target === d) done(null); };
    $('form', d).onsubmit = e => { e.preventDefault(); done(buttons?.find(b => b.pri)?.v); };
    d.onclose = () => { d.onclose = null; res(val); };
    d.showModal();
    onOpen?.(d, done);
  });
}
const confirmBad = (title, text, label) => dialog(title, `<p>${esc(text)}</p>`, [{ t: 'Annulla', v: '' }, { t: label, v: 'ok', bad: 1 }]).then(v => v === 'ok');

/* Salvataggio file: foglio di condivisione su iPad, download altrove */
async function deliver(blob, name) {
  const v = await dialog('File pronto', `<p>${esc(name)}, ${(blob.size / 1048576).toLocaleString('it-IT', { maximumFractionDigits: 1 })} MB.</p>`, [{ t: 'Salva o condividi', v: 'ok', pri: 1 }]);
  return v ? shareFile(blob, name) : false;
}
async function shareFile(blob, name) {
  try {
    if (window.claude?.use) {
      const dl = await window.claude.use('downloads');
      if (!dl) { toast('Qui il salvataggio non è disponibile.'); return false; }
      await dl.save({ filename: name, data: blob });
      return true;
    }
    const f = new File([blob], name, { type: blob.type });
    const touch = navigator.maxTouchPoints > 1 && /Mac|iPad|iPhone/.test(navigator.userAgent);
    if (touch && navigator.canShare?.({ files: [f] })) { await navigator.share({ files: [f] }); return true; }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
    return true;
  } catch (e) { if (e?.name !== 'AbortError') toast('File non salvato.'); return false; }
}

/* Ripetizione dilazionata (variante di SM-2). g: 0 di nuovo, 1 difficile, 2 bene, 3 facile */
const dayStart = (add = 0) => { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() + add); return d.getTime(); };
/* Giorni che mancano all'esame del quaderno (null se non c'è una data) */
function examLeft(id, date = nbOf(id)?.exam) {
  const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(date || '');
  return m ? Math.round((new Date(+m[1], m[2] - 1, +m[3]) - dayStart()) / 864e5) : null;
}
/* Con un esame vicino gli intervalli si accorciano, così ogni carta torna prima della data */
function nextIvl(c, g) { const v = baseIvl(c, g), left = examLeft(c.nb); return v && left > 0 ? Math.min(v, Math.max(1, Math.ceil(left / 2))) : v; }
function baseIvl(c, g) {
  if (g === 0) return 0;
  const ease = c.ease || 2.5;
  if (!c.reps) return [0, 1, 1, 4][g];
  if (g === 1) return Math.max(1, Math.round(c.ivl * 1.2));
  const base = c.reps === 1 ? 3 : Math.max(c.ivl + 1, Math.round(c.ivl * ease));
  return g === 2 ? base : Math.round(base * 1.3) + 1;
}
function grade(c, g) {
  const ivl = nextIvl(c, g);
  const ease = clamp((c.ease || 2.5) + [-.2, -.15, 0, .15][g], 1.3, 3);
  return { ...c, ivl, ease, reps: g ? (c.reps || 0) + 1 : 0, lapses: (c.lapses || 0) + (g ? 0 : 1), due: g ? dayStart(ivl) : Date.now(), seen: Date.now() };
}
const isDue = c => (c.due || 0) <= Date.now();
const liveCards = () => S.cards.filter(c => { const n = c.note && S.notes.find(n => n.id === c.note); return !n || !n.trash; });

/* Backup completo in un solo file */
const b64 = blob => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(blob); });
function unb64(u) {
  const [h, d] = u.split(','), bin = atob(d), a = new Uint8Array(bin.length);
  for (let i = 0; i < a.length; i++) a[i] = bin.charCodeAt(i);
  return new Blob([a], { type: h.slice(5).replace(/;base64$/, '') });
}
async function makeBackup() {
  const parts = ['{"app":"quadretti","v":1,"data":{'];
  for (const [i, s] of STORES.entries()) {
    parts.push((i ? ',' : '') + `"${s}":[`);
    let first = true;
    for (const v of await DB.all(s)) {
      parts.push((first ? '' : ',') + JSON.stringify(v.blob ? { ...v, blob: await b64(v.blob) } : v));
      first = false;
    }
    parts.push(']');
  }
  parts.push('}}');
  return new Blob(parts, { type: 'application/json' });
}
async function readBackup(file) {
  const j = JSON.parse(await file.text());
  if (j.app !== 'quadretti' || !j.data) throw new Error('formato');
  const okId = v => typeof v === 'string' && /^[a-z0-9]+$/i.test(v), hex = c => /^#[0-9a-f]{6}$/i.test(c);
  const D = Object.fromEntries(STORES.map(s => [s, (Array.isArray(j.data[s]) ? j.data[s] : []).filter(v => v && okId(v.id))]));
  const skip = new Set(), img = u => typeof u === 'string' && /^data:image\/(png|jpeg);base64,[a-z0-9+/=]+$/i.test(u) ? u : null; let n = 0;
  for (const b of D.notebooks) if (!nbOf(b.id)) await DB.put('notebooks', { ...b, color: hex(b.color) ? b.color : COLORS[0], cover: b.cover?.k === 'foto' ? { k: 'foto', img: img(b.cover.img) } : { k: COVERS[b.cover?.k] ? b.cover.k : 'tinta' }, ...(b.sheet ? { sheet: okSheet(b.sheet) } : {}) });
  for (const a of D.assets) if (a.blob) await DB.put('assets', { ...a, blob: unb64(a.blob) });
  for (const v of D.notes) { const mine = S.notes.find(m => m.id === v.id); if (mine && mine.updated > v.updated) skip.add(v.id); }
  for (const p of D.pages) if (okId(p.note) && !skip.has(p.note)) {
    p.strokes = (p.strokes || []).filter(s => Array.isArray(s.p) && hex(s.c));
    p.items = (p.items || []).filter(i => okId(i.id) && ['text', 'img', 'tape'].includes(i.k)).map(i => ({ ...i, x: +i.x, y: +i.y, w: +i.w, h: +i.h || 0, s: +i.s || 24, c: hex(i.c) ? i.c : '#1b1f2e' }));
    p.h = +p.h || 1160; p.w = +p.w || 820;
    await DB.put('pages', p);
  }
  for (const r of D.recs) if (r.blob && !skip.has(r.note)) await DB.put('recs', { ...r, blob: unb64(r.blob) });
  for (const c of D.cards) { const mine = S.cards.find(m => m.id === c.id); if (!mine || (mine.seen || 0) < (c.seen || 0)) await DB.put('cards', { ...c, q: String(c.q || ''), a: String(c.a || ''), qi: img(c.qi), ai: img(c.ai), ...Object.fromEntries(['keys', 'opts'].filter(k => c[k]).map(k => [k, [].concat(c[k]).map(String)])) }); }
  // Le note per ultime: se l'importazione si interrompe non restano note senza pagine
  for (const v of D.notes) if (!skip.has(v.id)) { await DB.put('notes', { ...v, thumb: img(v.thumb) }); n++; }
  return n;
}
