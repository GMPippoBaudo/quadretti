'use strict';
/* Editor: pagine, Apple Pencil, strumenti, lazo, testo, strisce, audio sincronizzato. */

const INKS = ['#1b1f2e', '#2340c4', '#d7263d', '#0b8457', '#7b2cbf', '#f08a00'];
const HIS = ['#ffd800', '#7be05a', '#ff8ac2', '#6fc9ff', '#ffab4a'];
const TOOLS = [['pen', 'Penna', 'P'], ['hi', 'Evidenzia', 'H'], ['era', 'Gomma', 'E'], ['lasso', 'Lazo', 'L'], ['text', 'Testo', 'T'], ['tape', 'Copri', 'C']];
const loadPens = () => { const s = pref.get('pens', {}); return Object.fromEntries(Object.entries(NIBS).map(([k, n]) => [k, { w: n.w, press: n.press, stab: n.stab, assist: n.assist, align: n.align, touch: 2, ...s[k] }])); };
const pen = () => E.pens[E.nib];
const loadHis = () => { const s = pref.get('his', { tondo: { w: pref.get('hiW', 20) } }); return Object.fromEntries(Object.entries(HIBS).map(([k, { t, d, ...v }]) => [k, { ...v, ...s[k] }])); };
const hib = () => E.his[E.hib];
const E = {
  note: null, pages: new Map(), sh: new Map(), z: 1, tool: 'pen',
  penC: pref.get('penC', INKS[1]), cust: pref.get('cust', null), nib: pref.get('nib', 'biro'), pens: loadPens(), hiC: pref.get('hiC', HIS[0]), hiCust: pref.get('hiCust', null), hib: pref.get('hib', 'tondo'), his: loadHis(),
  eraW: pref.get('eraW', 10), eraMode: pref.get('eraMode', 'parte'), txtS: pref.get('txtS', 26),
  finger: pref.get('finger', true), undo: [], redo: [], sel: null, act: null, edit: null, dirty: new Set(), dim: null
};
const scroller = $('#scroller'), pagesEl = $('#pages');
const live = document.createElement('canvas'); live.className = 'live';
const u = v => `calc(var(--z)*${v}px)`;
const r1 = v => Math.round(v * 10) / 10;

/* Apertura e chiusura */
async function openNote(id, pid) {
  const note = S.notes.find(n => n.id === id);
  if (!note) return false;
  if (E.note) await closeNote();
  const ps = await DB.of('pages', id);
  E.pages = new Map(ps.map(p => [p.id, p]));
  note.pages = note.pages.filter(p => E.pages.has(p));
  E.note = note; E.undo = []; E.redo = []; E.sel = null; E.dim = null;
  if (!note.pages.length) note.pages = [newPage().id];
  $('#home').hidden = true; $('#editor').hidden = false; $('#study').hidden = true;
  $('#title').value = note.title;
  E.z = fitZ(E.pages.get(pid) || E.pages.get(note.pages[0])); E.fit = true; E.dk = undefined;
  layout(); drawTools(); applyFinger();
  scroller.scrollTop = 0; scroller.scrollLeft = 0;
  if (pid) E.sh.get(pid)?.el.scrollIntoView({ block: 'start' });
  await loadRecs();
  pageLabel();
  return true;
}
async function closeNote() {
  const n = E.note;
  if (!n) return;
  commitText(); E.drag?.cancel(); clearSel(); closeClip();
  if (REC.mr) await stopRec();
  stopPlay(); $('#audio').hidden = true; $('#penPanel').hidden = $('#toc').hidden = true; clearTimeout(E.alT); E.al = null;
  await flush();
  for (const id of E.pages.keys()) if (!n.pages.includes(id)) await DB.del('pages', id);
  if (E.touched || !n.thumb) await makeThumb(n, E.pages.get(n.pages[0]));
  if (E.touched) setTimeout(() => offerCards(n), 700);
  E.touched = false; E.note = null;
  io.disconnect(); E.sh.forEach(s => unmount(s)); E.sh.clear(); pagesEl.replaceChildren(); live.width = live.height = 0; freeAssets();
  $('#editor').hidden = true; $('#home').hidden = false;
}
async function makeThumb(n, page) {
  try {
    const c = await composite(page, 360 / Math.max(wOf(page), page.h * .72), true);
    n.thumb = c.toDataURL('image/jpeg', .8);
    await DB.put('notes', n);
  } catch { }
}
function newPage(o = {}) {
  const p = { id: uid(), note: E.note?.id, ...blank(okSheet(E.note?.sheet)), bg: null, strokes: [], items: [], ...o };
  E.pages.set(p.id, p); E.dirty.add(p.id); saveSoon();
  return p;
}

/* Salvataggio */
function changed(pid) { if (pid) E.dirty.add(pid); E.touched = true; saveSoon(); }
function saveSoon() { clearTimeout(saveSoon.t); saveSoon.t = setTimeout(flush, 500); }
async function flush() {
  clearTimeout(saveSoon.t);
  const n = E.note;
  if (!n) return;
  const ids = [...E.dirty]; E.dirty.clear();
  n.idx ||= {};
  const jobs = ids.map(id => {
    const p = E.pages.get(id);
    if (!p) return;
    p.note = n.id;
    n.idx[id] = [...p.items.filter(i => i.k === 'text').map(i => i.text), p.txt || ''].join(' ').replace(/\s+/g, ' ').trim();
    return DB.put('pages', p).catch(() => E.dirty.add(id));
  });
  for (const k of Object.keys(n.idx)) if (!n.pages.includes(k)) delete n.idx[k];
  if (ids.length || E.touched) n.updated = Date.now();
  jobs.push(DB.put('notes', n).catch(() => { }));
  await Promise.all(jobs);
}
addEventListener('pagehide', () => { commitText(); flush(); });
document.addEventListener('visibilitychange', () => { if (document.hidden) { commitText(); flush(); } });

/* Pagine: i canvas esistono solo vicino allo schermo, così anche un PDF lungo sta in memoria */
const io = new IntersectionObserver(es => es.forEach(e => { const s = E.sh.get(e.target.dataset.p); if (s) e.isIntersecting ? mount(s) : E.drag?.s !== s && unmount(s); }), { root: scroller, rootMargin: '500px 0px' });
function layout() {
  io.disconnect();
  E.sh.forEach(s => { if (!E.note.pages.includes(s.p.id)) { unmount(s); E.sh.delete(s.p.id); } });
  pagesEl.style.setProperty('--z', E.z);
  const els = E.note.pages.map(id => {
    let s = E.sh.get(id);
    if (!s) {
      const el = document.createElement('div');
      el.className = 'sheet'; el.dataset.p = id;
      el.innerHTML = '<div class="bg"></div><div class="txt"></div><canvas class="ink"></canvas><div class="tapes"></div><div class="over"></div>';
      s = { el, p: E.pages.get(id), ink: $('.ink', el), on: false }; E.sh.set(id, s);
    }
    s.el.style.width = u(wOf(s.p)); s.el.style.height = u(s.p.h); s.el.style.setProperty('--paper', paperHex(s.p)); s.el.classList.toggle('dark', isDark(s.p)); $('.txt', s.el).style.width = wOf(s.p) + 'px';
    return s.el;
  });
  const add = document.createElement('button');
  add.className = 'btn addpage'; add.innerHTML = icon('plus') + 'Aggiungi pagina';
  add.onclick = () => insertPage(E.note.pages.length);
  pagesEl.replaceChildren(...els, add);
  els.forEach(e => io.observe(e));
}
const pxScale = p => Math.min(E.z * Math.min(devicePixelRatio || 1, 2), Math.sqrt(7e6 / (wOf(p) * p.h)));
function mount(s) { if (s.on) return; s.on = true; bg(s); ink(s); items(s); }
function unmount(s) { if (!s.on) return; s.on = false; s.ink.width = s.ink.height = 0; const c = $('.bg canvas', s.el); if (c) { c.width = 0; c.remove(); } s.tok = null; }
async function bg(s) {
  if (!s.on) return;
  const tok = s.tok = {}, c = await makeBg(s.p, pxScale(s.p));
  if (s.tok !== tok) { c.width = 0; return; }
  const o = $('.bg canvas', s.el); if (o) o.width = 0;
  $('.bg', s.el).replaceChildren(c);
}
function ink(s, skip) {
  if (!s.on) return;
  const k = pxScale(s.p), w = Math.round(wOf(s.p) * k), h = Math.round(s.p.h * k);
  if (s.ink.width !== w || s.ink.height !== h) { s.ink.width = w; s.ink.height = h; }
  s.k = k; renderInk(s.ink.getContext('2d'), s.p, k, { dim: E.dim, skip });
}
function items(s) {
  $('.txt', s.el).innerHTML = s.p.items.filter(i => i.k === 'text').map(i => `<div data-id="${i.id}" style="left:${i.x}px;top:${i.y}px;width:${i.w}px;font-size:${i.s}px;color:${inkOn(i.c, s.p)}">${esc(i.text)}</div>`).join('');
  $('.tapes', s.el).innerHTML = s.p.items.filter(i => i.k === 'tape').map(i => `<i data-id="${i.id}" class="${i.open ? 'open' : ''}" style="left:${u(i.x)};top:${u(i.y)};width:${u(i.w)};height:${u(i.h)}"></i>`).join('');
}
const redrawAll = () => E.sh.forEach(s => { bg(s); ink(s); items(s); });

function curIdx() {
  const m = scroller.getBoundingClientRect().top + scroller.clientHeight * .4;
  let best = 0;
  E.note?.pages.forEach((id, i) => { const s = E.sh.get(id); if (s && s.el.getBoundingClientRect().top <= m) best = i; });
  return best;
}
function pageLabel() {
  if (!E.note) return;
  $('#pageNo').textContent = `${curIdx() + 1} di ${E.note.pages.length}`;
  $('#zFit').textContent = Math.round(E.z * 100) + '%';
  const dk = isDark(E.pages.get(E.note.pages[curIdx()])); if (dk !== E.dk) { E.dk = dk; drawTools(); }
}
scroller.addEventListener('scroll', () => { cancelAnimationFrame(pageLabel.f); pageLabel.f = requestAnimationFrame(pageLabel); }, { passive: true });

function insertPage(at, src) {
  snap();
  const base = E.pages.get(E.note.pages[Math.max(0, at - 1)]);
  const like = src || base, geo = like && { w: wOf(like), h: like.h, paper: like.bg ? 'quad' : like.paper, col: like.col, fmt: like.fmt, land: like.land };
  const p = newPage(src ? { ...geo, paper: src.paper, bg: src.bg, txt: src.txt, strokes: src.strokes.map(s => ({ ...s, id: uid() })), items: src.items.map(i => ({ ...i, id: uid() })) } : geo);
  E.note.pages = E.note.pages.toSpliced ? E.note.pages.toSpliced(at, 0, p.id) : [...E.note.pages.slice(0, at), p.id, ...E.note.pages.slice(at)];
  changed(p.id); layout(); E.sh.get(p.id).el.scrollIntoView({ block: 'start', behavior: 'smooth' }); pageLabel();
}
async function pageMenu() {
  commitText(); clearSel();
  const i = curIdx(), n = E.note.pages.length, id = E.note.pages[i];
  const v = await dialog(`Pagina ${i + 1} di ${n}`, `<label class="fld">Vai alla pagina<input id="goto" type="number" inputmode="numeric" min="1" max="${n}" value="${i + 1}"></label>
    <div class="menu"><button data-v="ins">${icon('plus')}Inserisci pagina dopo</button><button data-v="dup">${icon('copy')}Duplica pagina</button><button data-v="sheet">${icon('notes')}Carta, colore e formato</button>
    ${i ? `<button data-v="up">${icon('undo')}Sposta prima</button>` : ''}${i < n - 1 ? `<button data-v="dn">${icon('redo')}Sposta dopo</button>` : ''}
    ${n > 1 ? `<button data-v="del" class="bad">${icon('trash')}Elimina pagina</button>` : ''}</div>`, [{ t: 'Vai', v: 'go', pri: 1 }]);
  if (v === 'go') E.sh.get(E.note.pages[clamp(+$('#goto').value || 1, 1, n) - 1])?.el.scrollIntoView();
  if (v === 'sheet') sheetMenu();
  if (v === 'ins') insertPage(i + 1);
  if (v === 'dup') insertPage(i + 1, E.pages.get(id));
  if (v === 'up' || v === 'dn') { snap(); const a = [...E.note.pages], j = i + (v === 'up' ? -1 : 1);[a[i], a[j]] = [a[j], a[i]]; E.note.pages = a; changed(); layout(); E.sh.get(id).el.scrollIntoView(); }
  if (v === 'del') { snap(); E.note.pages = E.note.pages.filter(p => p !== id); changed(); layout(); pageLabel(); toast('Pagina eliminata.', ['Annulla', doUndo]); }
}

/* Annulla e ripristina: tratti ed elementi sono immutabili, quindi basta conservare gli array */
const GEO = ['w', 'h', 'paper', 'col', 'fmt', 'land'];
const state = (pid, all) => { const p = pid && E.pages.get(pid); return { pages: E.note.pages, pid, s: p && p.strokes, i: p && p.items, g: p && GEO.map(k => p[k]), all: all?.map(id => state(id)) }; };
function snap(pid, all) { E.undo.push(state(pid, all)); if (E.undo.length > 200) E.undo.shift(); E.redo = []; undoUi(); }
function undoUi() { $('#undo').disabled = !E.undo.length; $('#redo').disabled = !E.redo.length; }
function step(from, to) {
  commitText(); clearSel();
  const a = from.pop();
  if (!a) return;
  to.push(state(a.pid, a.all?.map(q => q.pid)));
  let lay = a.pages !== E.note.pages; E.note.pages = a.pages;
  const list = a.all || (a.pid ? [a] : []);
  for (const q of list) { const p = E.pages.get(q.pid); p.strokes = q.s; p.items = q.i; GEO.forEach((k, n) => { if (p[k] !== q.g[n]) { p[k] = q.g[n]; lay = true; } }); changed(q.pid); }
  if (lay) layout();
  for (const q of list) { const s = E.sh.get(q.pid); if (s) { ink(s); items(s); bg(s); } }
  if (lay && E.fit) setZoom(fitZ());
  changed(); undoUi(); pageLabel();
}
const doUndo = () => step(E.undo, E.redo), doRedo = () => step(E.redo, E.undo);

/* Zoom: durante il gesto si allunga il CSS, alla fine si ridisegna nitido */
function setZoom(z, cx, cy) {
  z = clamp(z, .25, 4);
  const R = scroller.getBoundingClientRect(); cx ??= R.left + R.width / 2; cy ??= R.top + R.height / 2;
  let s, best = 1e9;
  E.sh.forEach(t => { const r = t.el.getBoundingClientRect(), d = cy < r.top ? r.top - cy : cy > r.bottom ? cy - r.bottom : 0; if (d < best) { best = d; s = t; } });
  if (!s) return;
  const a = s.el.getBoundingClientRect(), fx = (cx - a.left) / E.z, fy = (cy - a.top) / E.z;
  E.z = z; pagesEl.style.setProperty('--z', z);
  const b = s.el.getBoundingClientRect();
  scroller.scrollLeft += b.left + fx * z - cx; scroller.scrollTop += b.top + fy * z - cy;
  pageLabel(); clearTimeout(setZoom.t);
  setZoom.t = setTimeout(() => E.sh.forEach(t => { bg(t); ink(t); }), 180);
}
const fitZ = (p = E.pages.get(E.note.pages[curIdx()])) => clamp((scroller.clientWidth - 32) / wOf(p), .25, 2);
$('#zIn').onclick = () => { E.fit = false; setZoom(E.z * 1.25); };
$('#zOut').onclick = () => { E.fit = false; setZoom(E.z / 1.25); };
$('#zFit').onclick = () => { E.fit = true; setZoom(fitZ()); };
$('#pageNo').onclick = pageMenu;
const roE = new ResizeObserver(() => { if (E.note && E.fit && !E.edit && Math.abs(fitZ() - E.z) > .01) setZoom(fitZ()); });
roE.observe(scroller);
scroller.addEventListener('wheel', e => { if (e.ctrlKey || e.metaKey) { e.preventDefault(); E.fit = false; setZoom(E.z * Math.exp(-e.deltaY / 200), e.clientX, e.clientY); } }, { passive: false });
for (const g of ['gesturestart', 'gesturechange']) document.addEventListener(g, e => { if (E.note) e.preventDefault(); }, { passive: false });

/* Dito o penna: appena arriva la Apple Pencil, il dito serve solo a scorrere */
function applyFinger() { scroller.classList.toggle('finger', E.finger); }
let lastType = 'mouse', pinch = null, G = null, penUp = 0;
scroller.addEventListener('pointerdown', e => { lastType = e.pointerType; }, true);
const drawing = () => E.act && E.act.tool !== 'tap';
scroller.addEventListener('touchstart', e => {
  if (e.touches.length === 1 && e.target.closest('.editing,.addpage,.selbar')) return;
  if (E.act?.ptr === 'pen' || E.drag?.ptr === 'pen') { if (e.cancelable) e.preventDefault(); return; } // mano appoggiata mentre si scrive
  const now = Date.now(), n = e.touches.length;
  if (n === 1 || !G) G = { t: now, n, at: {}, moved: false };
  G.n = Math.max(G.n, n);
  for (const t of e.changedTouches) G.at[t.identifier] = [t.clientX, t.clientY];
  if (n > 1) E.drag?.cancel(); // più dita: non è uno spostamento
  if (n > 2) { cancelAct(); pinch = null; if (e.cancelable) e.preventDefault(); }
  else if (n === 2) {
    cancelAct(); if (e.cancelable) e.preventDefault();
    const [a, b] = e.touches;
    pinch = { d: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY), z: E.z, x: (a.clientX + b.clientX) / 2, y: (a.clientY + b.clientY) / 2 };
  } else if (e.cancelable && (drawing() || E.finger || lastType === 'pen' || now - penUp < 250 || e.changedTouches[0].touchType === 'stylus')) e.preventDefault();
}, { passive: false });
scroller.addEventListener('touchmove', e => {
  if (G) for (const t of e.touches) { const o = G.at[t.identifier]; if (o && Math.hypot(t.clientX - o[0], t.clientY - o[1]) > 12) G.moved = true; }
  if (G?.n === 3 && e.touches.length === 3) { // tre dita verso il basso: taglia, copia, incolla
    if (e.cancelable) e.preventDefault();
    const at = [...e.touches].map(t => [t, G.at[t.identifier]]);
    if (!G.clip && at.every(([t, o]) => o && t.clientY - o[1] > 36 && t.clientY - o[1] > Math.abs(t.clientX - o[0]) * 1.3)) { G.clip = G.moved = true; openClip(at.reduce((v, q) => v + q[1][0], 0) / 3, at.reduce((v, q) => v + q[1][1], 0) / 3); }
  } else if (pinch && e.touches.length === 2) {
    if (e.cancelable) e.preventDefault();
    if (!pinch.on) { // sotto i 12 px può ancora essere un tocco con due dita
      if (!G?.moved) return;
      const [a, b] = e.touches;
      pinch = { on: true, d: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) || 1, z: E.z, x: (a.clientX + b.clientX) / 2, y: (a.clientY + b.clientY) / 2 };
    }
    const [a, b] = e.touches, x = (a.clientX + b.clientX) / 2, y = (a.clientY + b.clientY) / 2, d = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
    scroller.scrollLeft -= x - pinch.x; scroller.scrollTop -= y - pinch.y; pinch.x = x; pinch.y = y;
    const z = pinch.z * d / pinch.d;
    if (Math.abs(z / E.z - 1) > .01) { E.fit = false; setZoom(z, x, y); }
  } else if (drawing() && e.cancelable) e.preventDefault();
}, { passive: false });
for (const t of ['touchend', 'touchcancel']) scroller.addEventListener(t, e => {
  if (e.touches.length < 2) pinch = null;
  // campo di testo appena aperto: si tiene attivo, così compare la tastiera
  if (t === 'touchend' && E.edit && performance.now() - E.edit.t < 400 && !e.target.closest('.editing')) { if (e.cancelable) e.preventDefault(); E.edit.d.focus(); }
  if (t === 'touchcancel') { G = null; return; }
  if (e.touches.length || !G) return;
  const g = G, now = Date.now(); G = null;
  // due dita: annulla; tre dita: ripristina
  if (g.moved || g.n < 2 || now - g.t > 400 || now - penUp < 200) return;
  if (g.n === 2) { toast(E.undo.length ? 'Annullato' : 'Niente da annullare', null, 900); doUndo(); }
  if (g.n === 3) { toast(E.redo.length ? 'Ripristinato' : 'Niente da ripristinare', null, 900); doRedo(); }
});

/* Puntatori */
const pos = (e, r) => [r1((e.clientX - r.left) / E.z), r1((e.clientY - r.top) / E.z)];
pagesEl.addEventListener('pointerdown', e => {
  if (e.pointerType === 'pen' && E.finger && !pref.get('fingerSet', false)) { E.finger = false; pref.set('finger', false); applyFinger(); toast('Apple Pencil rilevata: ora il dito scorre la pagina.'); }
  if (e.pointerType === 'pen' && (E.act?.ptr === 'touch' || pinch)) { cancelAct(); pinch = null; G = null; } // la penna vince sulla mano
  if (e.button > 0 && e.pointerType === 'mouse' || E.act || pinch || E.drag) return;
  const el = e.target.closest('.sheet');
  if (!el || e.target.closest('.editing,.sel,.selbar')) return;
  const s = E.sh.get(el.dataset.p), r = el.getBoundingClientRect(), [x, y] = pos(e, r);
  const closed = !!(E.edit || E.sel) || performance.now() - (closeClip.t ?? -1e4) < 60, prev = E.sel;
  const can = e.pointerType !== 'touch' || E.finger;
  commitText(); if (can) clearSel(); // il dito che scorre la pagina non toglie la selezione
  let tool = can ? E.tool : 'tap';
  if (e.pointerType === 'pen' && e.buttons & 32) tool = 'era';
  const a = E.act = { id: e.pointerId, ptr: e.pointerType, s, r, x, y, cx: e.clientX, cy: e.clientY, t: Date.now(), tool, closed, prev, moved: false };
  if (can) { try { el.setPointerCapture(e.pointerId); } catch { } }
  if (tool === 'pen' || tool === 'hi') {
    const o = pen(); clearTimeout(E.alT);
    a.c = tool === 'hi' ? E.hiC : E.penC;
    a.st = tool === 'hi' ? { id: uid(), k: 'hi', hn: E.hib, o: hib().o / 100, c: E.hiC, w: hib().w, p: [x, y, .5], t: Date.now() } : { id: uid(), k: 'pen', n: E.nib, f: o.press / 100, c: inkOn(E.penC, s.p), w: o.w, p: [x, y, 1], t: Date.now() };
    a.as = (tool === 'hi' ? hib() : o).assist / 100; a.g2 = TOUCH[o.touch][1];
    const sb = (tool === 'hi' ? hib() : o).stab / 100;
    a.stab = makeStab(sb, E.z); a.press = v => v.pointerType === 'pen' ? clamp(Math.pow(v.pressure || .1, a.g2), 0, 1) : .5;
    a.stab.push(x, y, a.press(e), e.timeStamp); a.last = performance.now();
    if (sb) { const follow = () => { if (E.act !== a || a.shape) return; if (performance.now() - a.last > 30) livePoint(a, ...a.stab.chase(), a.stab.raw.at(-1)[2]); requestAnimationFrame(follow); }; requestAnimationFrame(follow); }
    liveOn(s, tool === 'hi' && a.st.o); penSetup(a.g, a.st);
  } else if (tool === 'era') { a.before = state(s.p.id); erase(x, y); }
  else if (tool === 'lasso') { a.poly = [[x, y]]; liveOn(s); a.g.strokeStyle = '#2340c4'; a.g.lineWidth = 1.6 / E.z; a.g.setLineDash([7 / E.z, 6 / E.z]); }
});
function liveOn(s, hi) {
  const w = s.ink.width, h = s.ink.height;
  if (live.parentNode !== s.el) s.el.insertBefore(live, $('.over', s.el));
  live.width = w; live.height = h;
  live.style.cssText = hi ? 'opacity:' + hi + (isDark(s.p) ? '' : ';mix-blend-mode:multiply') : '';
  const g = live.getContext('2d'); g.setTransform(s.k, 0, 0, s.k, 0, 0);
  if (E.act) E.act.g = g;
  return g;
}
const liveOff = () => { live.width = live.width; live.style.cssText = ''; };
pagesEl.addEventListener('pointermove', e => {
  const a = E.act;
  if (!a || e.pointerId !== a.id) return;
  if (!a.moved && Math.hypot(e.clientX - a.cx, e.clientY - a.cy) > 5) a.moved = true;
  const evs = e.getCoalescedEvents?.() || [];
  for (const v of evs.length ? evs : [e]) moveAct(a, v);
});
const livePoint = (a, x, y, pr) => {
  if (!addPoint(a.st, x, y, pr, .7 / E.z)) return;
  if (a.st.k !== 'hi') return seg(a.g, a.st, a.st.p.length / 3 - 1);
  // l'evidenziatore si ridisegna intero: è un'unica striscia, senza giunture
  a.raf ||= requestAnimationFrame(() => { a.raf = 0; if (E.act !== a || a.shape) return; const b = bounds(a.st), m = a.st.w + 2; a.g.clearRect(b.x - m, b.y - m, b.x2 - b.x + m * 2, b.y2 - b.y + m * 2); hiPath(a.g, a.st); });
};
function moveAct(a, e) {
  const [x, y] = pos(e, a.r);
  if (a.st && !a.shape) {
    const pr = a.press(e); a.last = performance.now();
    livePoint(a, ...a.stab.push(x, y, pr, e.timeStamp), pr);
    if (!a.hold || Math.hypot(x - a.hx, y - a.hy) > 3 / E.z) { a.hx = x; a.hy = y; clearTimeout(a.hold); a.hold = setTimeout(() => holdShape(a), 550); }
  } else if (a.tool === 'era') erase(x, y);
  else if (a.poly) {
    const [px, py] = a.poly.at(-1);
    if (Math.hypot(x - px, y - py) < 2) return;
    a.poly.push([x, y]); a.g.beginPath(); a.g.moveTo(px, py); a.g.lineTo(x, y); a.g.lineDashOffset = -(a.len || 0); a.g.stroke(); a.len = (a.len || 0) + Math.hypot(x - px, y - py);
  } else if (a.tool === 'tape' && a.moved) {
    a.box = rect(a.x, a.y, clamp(x, 0, wOf(a.s.p)), clamp(y, 0, a.s.p.h));
    if (!a.el) { a.el = document.createElement('i'); $('.tapes', a.s.el).append(a.el); }
    Object.assign(a.el.style, { left: u(a.box.x), top: u(a.box.y), width: u(a.box.w), height: u(a.box.h) });
  }
}
const rect = (a, b, c, d) => ({ x: Math.min(a, c), y: Math.min(b, d), w: Math.abs(c - a), h: Math.abs(d - b) });
function holdShape(a) {
  if (E.act !== a) return;
  const st = snapShape(stabStroke(a.st, a.stab, .5 / E.z));
  if (!st) return;
  if (st.n) for (let i = 0; i < st.p.length; i += 3) { const j = i ? i : 3; st.p[i + 2] = nibFactor(st, .5, st.p[j] - st.p[j - 3], st.p[j + 1] - st.p[j - 2]); }
  st.sh = 1; a.st = st; a.shape = true; const g = liveOn(a.s, st.k === 'hi' && (st.o || .42)); penSetup(g, st);
  if (st.k === 'hi') return hiPath(g, st);
  for (let i = 1; i < st.p.length / 3; i++) seg(g, st, i);
}
function endAct(e) {
  const a = E.act;
  if (!a || e.pointerId !== a.id) return;
  E.act = null; clearTimeout(a.hold); if (a.ptr === 'pen') penUp = Date.now();
  const p = a.s.p, dt = Date.now() - a.t, short = E.tool === 'text' ? dt < 1200 && Math.hypot(e.clientX - a.cx, e.clientY - a.cy) < 16 : !a.moved && dt < 450;
  if (a.tool === 'tap' && !a.moved) clearSel();
  if (a.tool !== 'era' && short && tap(a)) { liveOff(); return; }
  if (a.st) {
    if (!a.shape) {
      const [x, y] = pos(e, a.r), o = a.stab.raw.at(-1);
      if (Math.hypot(x - o[0], y - o[1]) > .3) a.stab.push(x, y, o[2], e.timeStamp);
      a.st = stabStroke(a.st, a.stab, .5 / E.z);
      a.st = a.st.n ? finishStroke(a.st, a.as) : straighten(smoothStroke(a.st, a.as), hib().str / 100);
    }
    a.st = { ...a.st, c: a.c };
    snap(p.id); p.strokes = [...p.strokes, a.st];
    if (a.st.n && !a.shape && pen().align) queueAlign(a.s, a.st.id);
    drawStroke(a.s.ink.getContext('2d'), a.st, 1, p); liveOff(); changed(p.id);
  } else if (a.tool === 'era') { if (a.did) { E.undo.push(a.before); E.redo = []; undoUi(); changed(p.id); } }
  else if (a.poly) { liveOff(); if (a.poly.length > 3) lassoEnd(a); }
  else if (a.box && a.box.w > 8 && a.box.h > 8) { snap(p.id); p.items = [...p.items, { id: uid(), k: 'tape', ...a.box, open: false }]; items(a.s); changed(p.id); }
  else if (a.el) items(a.s);
}
/* Parole dritte: si applica dopo una breve pausa, mai mentre la penna scrive */
function queueAlign(s, id) {
  if (E.al?.s !== s) E.al = { s, ids: new Set(), ref: {} };
  E.al.ids.add(id); clearTimeout(E.alT); E.alT = setTimeout(runAlign, 700);
}
function runAlign() {
  const q = E.al;
  if (!q || !E.note || E.act || E.sel) return;
  const p = q.s.p, m = alignWriting(p.strokes.filter(t => q.ids.has(t.id)), p, pen().align / 100, q.ref);
  q.ids = new Set();
  if (!m.size) return;
  const swap = l => l.map(t => m.get(t.id) || t);
  p.strokes = swap(p.strokes);
  // anche la cronologia usa i tratti sistemati: "annulla" toglie l'ultimo tratto, non l'allineamento
  for (let i = E.undo.length - 1; i >= 0; i--) { const h = E.undo[i]; if (h.pid !== p.id) continue; if (!h.s.some(t => m.has(t.id))) break; h.s = swap(h.s); }
  ink(q.s); changed(p.id);
}
function beautifySel() {
  const q = E.sel, p = q.s.p, a = Math.max(.6, pen().assist / 100), b = Math.max(.6, pen().align / 100);
  snap(p.id);
  const sm = new Map(p.strokes.filter(t => q.st.has(t.id) && t.k === 'pen' && !t.sh).map(t => [t.id, smoothStroke(t, a)])), al = alignWriting([...sm.values()], p, b);
  p.strokes = p.strokes.map(t => al.get(t.id) || sm.get(t.id) || t);
  ink(q.s); changed(p.id); select(q.s, [...q.st], [...q.it]);
}
function cancelAct() {
  const a = E.act; if (!a) return;
  E.act = null; clearTimeout(a.hold); liveOff();
  if (a.did) { a.s.p.strokes = a.before.s; ink(a.s); }
  if (a.el) items(a.s);
  if (a.prev && !E.sel) select(a.prev.s, [...a.prev.st], [...a.prev.it], a.prev.area); // era un gesto a più dita
}
pagesEl.addEventListener('pointerup', endAct);
pagesEl.addEventListener('pointercancel', e => { if (E.act?.id === e.pointerId) cancelAct(); });

const inBox = (i, x, y) => x >= i.x && x <= i.x + i.w && y >= i.y && y <= i.y + i.h;
function textBox(s, i) { const d = $(`.txt [data-id="${i.id}"]`, s.el); if (!d) return { ...i, h: i.s * 1.25 };
  const g = document.createRange(); g.selectNodeContents(d); // largo quanto le parole, non quanto lo spazio per andare a capo
  return { ...i, w: Math.min(i.w, Math.max(20, Math.ceil(g.getBoundingClientRect().width / E.z) + 1)), h: d.offsetHeight };
}
const textW = (s, l) => new Map(l.filter(i => i.k === 'text').map(i => [i.id, textBox(s, i).w]));
/* Dopo uno spostamento il testo va a capo entro il bordo della pagina, senza cambiare le righe già scritte */
const rewrap = (tw, k, W) => i => i.k === 'text' ? { ...i, w: Math.max(tw.get(i.id) * k + 1, Math.min(i.w, W - 8 - i.x)) } : i;
function tap(a) {
  const { s, x, y } = a, p = s.p, last = f => [...p.items].reverse().find(f);
  if (a.tool === 'lasso') {
    const it = last(i => inBox(i.k === 'text' ? textBox(s, i) : i, x, y)), st = !it && [...p.strokes].reverse().find(t => hitStroke(t, x, y, 8));
    if (it || st) select(s, st ? [st.id] : [], it ? [it.id] : []);
    return true;
  }
  const tp = last(i => i.k === 'tape' && inBox(i, x, y));
  if (tp) { p.items = p.items.map(i => i === tp ? { ...i, open: !i.open } : i); items(s); changed(p.id); return true; }
  if (REC.cur) { const st = p.strokes.find(t => inRec(REC.cur, t.t) && hitStroke(t, x, y, 9)); if (st) { seekTo(st.t); return true; } }
  if (a.tool === 'text' || (a.tool === 'tap' && E.tool === 'text')) { // il testo si inserisce anche col dito quando si scrive con la penna
    const t = last(i => i.k === 'text' && inBox(textBox(s, i), x, y));
    if (t) editText(s, t.id); else if (!a.closed) newText(s, x, y);
    return true;
  }
  return a.closed; // il tocco che chiude una selezione non lascia punti
}
function erase(x, y) {
  const a = E.act, p = a.s.p, r = E.eraW; let ch = false; const out = [];
  for (const st of p.strokes) {
    if (E.eraMode === 'tratto') { if (hitStroke(st, x, y, r)) ch = true; else out.push(st); }
    else { const q = splitStroke(st, x, y, r); if (q) { ch = true; out.push(...q); } else out.push(st); }
  }
  if (ch) { p.strokes = out; a.did = true; cancelAnimationFrame(erase.f); erase.f = requestAnimationFrame(() => ink(a.s)); }
}

/* Testo */
function newText(s, x, y) {
  const W = wOf(s.p); snap(s.p.id);
  const it = { id: uid(), k: 'text', x: r1(clamp(x, 8, W - 120)), y: r1(Math.max(0, y - E.txtS * .6)), w: r1(Math.min(460, W - 16 - clamp(x, 8, W - 120))), s: E.txtS, c: E.penC, text: '' };
  s.p.items = [...s.p.items, it]; items(s); editText(s, it.id, true);
}
function editText(s, id, fresh) {
  const d = $(`.txt [data-id="${id}"]`, s.el);
  if (!d) return;
  E.edit = { s, id, d, was: d.textContent, fresh, t: performance.now() };
  s.el.classList.add('hasedit'); d.classList.add('editing');
  try { d.contentEditable = 'plaintext-only'; } catch { d.contentEditable = 'true'; }
  if (d.contentEditable !== 'plaintext-only') d.contentEditable = 'true';
  d.setAttribute('role', 'textbox'); d.setAttribute('aria-label', 'Testo sulla pagina');
  d.focus();
  const g = getSelection(); g.selectAllChildren(d); g.collapseToEnd();
  drawTools();
}
function commitText() {
  const t = E.edit;
  if (!t) return;
  E.edit = null;
  const p = t.s.p, text = t.d.innerText.replace(/\u00a0/g, ' ').replace(/\n+$/, '');
  t.s.el.classList.remove('hasedit'); t.d.blur();
  if (!text.trim()) { if (!t.fresh) snap(p.id); else { E.undo.pop(); undoUi(); } p.items = p.items.filter(i => i.id !== t.id); }
  else pref.set('textTip', true);
  if (text.trim() && text !== t.was) { if (!t.fresh) snap(p.id); p.items = p.items.map(i => i.id === t.id ? { ...i, text } : i); }
  items(t.s); changed(p.id); drawTools();
}
function styleText(o) {
  const t = E.edit; if (!t) return;
  t.s.p.items = t.s.p.items.map(i => i.id === t.id ? { ...i, ...o } : i);
  if (o.s) t.d.style.fontSize = o.s + 'px'; if (o.c) t.d.style.color = inkOn(o.c, t.s.p);
  changed(t.s.p.id); t.d.focus();
}

/* Lazo e selezione */
function lassoEnd(a) {
  const st = a.s.p.strokes.filter(t => { let n = 0; for (let i = 0; i < t.p.length; i += 3) if (inPoly(t.p[i], t.p[i + 1], a.poly)) n++; return n * 3 >= t.p.length * .5; });
  const it = a.s.p.items.filter(i => { const b = i.k === 'text' ? textBox(a.s, i) : i; return inPoly(b.x + b.w / 2, b.y + b.h / 2, a.poly) || (i.k === 'text' && inPoly(b.x + 20, b.y + b.h / 2, a.poly)); });
  const xs = a.poly.map(q => q[0]), ys = a.poly.map(q => q[1]);
  const W = wOf(a.s.p), area = rect(clamp(Math.min(...xs), 0, W), clamp(Math.min(...ys), 0, a.s.p.h), clamp(Math.max(...xs), 0, W), clamp(Math.max(...ys), 0, a.s.p.h));
  if (st.length || it.length) select(a.s, st.map(t => t.id), it.map(i => i.id), area);
  else if (area.w > 30 && area.h > 20) select(a.s, [], [], area); // area di un PDF: utile per le carte
}
function select(s, st, it, area) {
  let x = 1e9, y = 1e9, x2 = -1e9, y2 = -1e9;
  const grow = b => { x = Math.min(x, b.x); y = Math.min(y, b.y); x2 = Math.max(x2, b.x2 ?? b.x + b.w); y2 = Math.max(y2, b.y2 ?? b.y + b.h); };
  s.p.strokes.forEach(t => { if (st.includes(t.id)) { const b = bounds(t), h = t.w / 2 + 2; grow({ x: b.x - h, y: b.y - h, x2: b.x2 + h, y2: b.y2 + h }); } });
  s.p.items.forEach(i => { if (it.includes(i.id)) grow(i.k === 'text' ? textBox(s, i) : i); });
  const empty = !st.length && !it.length;
  const box = empty ? area : { x: x - 4, y: y - 4, w: x2 - x + 8, h: y2 - y + 8 };
  clearSel();
  E.sel = { s, st: new Set(st), it: new Set(it), box, area: area || box };
  const o = $('.over', s.el), top = box.y * E.z > 64;
  o.innerHTML = `<div class="sel" style="left:${u(box.x)};top:${u(box.y)};width:${u(box.w)};height:${u(box.h)}">${empty ? '' : '<b class="grip" aria-hidden="true"></b>'}</div>
    <div class="selbar" style="left:${u(clamp(box.x + box.w / 2, 190 / E.z, Math.max(190 / E.z, wOf(s.p) - 190 / E.z)))};top:${u(top ? box.y : box.y + box.h)};transform:translate(-50%,${top ? 'calc(-100% - 10px)' : '18px'})">
    <button data-a="card">${icon('cards')}Crea carta</button>${st.length ? `<button data-a="fix">${icon('magic')}Abbellisci</button>` : ''}${empty ? '' : `<button data-a="dup" aria-label="Duplica">${icon('copy')}</button><button data-a="del" aria-label="Elimina">${icon('trash')}</button>`}</div>`;
}
function clearSel() { if (!E.sel) return; $('.over', E.sel.s.el).innerHTML = ''; E.sel = null; liveOff(); }
pagesEl.addEventListener('click', async e => {
  const b = e.target.closest('.selbar button'), q = E.sel;
  if (!b || !q) return;
  const p = q.s.p;
  if (b.dataset.a === 'fix') return beautifySel();
  if (b.dataset.a === 'del') delSel();
  if (b.dataset.a === 'dup') {
    snap(p.id);
    const m = xf({ dx: 24, dy: 24, k: 1 }, q.box), ns = p.strokes.filter(t => q.st.has(t.id)).map(t => ({ ...m.st(t), id: uid() })), ni = p.items.filter(i => q.it.has(i.id)).map(i => ({ ...m.it(i), id: uid() }));
    p.strokes = [...p.strokes, ...ns]; p.items = [...p.items, ...ni]; ink(q.s); items(q.s); if (ni.some(i => i.k === 'img')) bg(q.s); changed(p.id);
    select(q.s, ns.map(t => t.id), ni.map(i => i.id));
  }
  if (b.dataset.a === 'card') {
    const pad = 8, a = q.st.size + q.it.size ? { x: Math.min(q.box.x, q.area.x), y: Math.min(q.box.y, q.area.y), x2: Math.max(q.box.x + q.box.w, q.area.x + q.area.w), y2: Math.max(q.box.y + q.box.h, q.area.y + q.area.h) } : { ...q.area, x2: q.area.x + q.area.w, y2: q.area.y + q.area.h };
    const W = wOf(p), x = clamp(a.x - pad, 0, W), y = clamp(a.y - pad, 0, p.h), box = { x, y, w: clamp(a.x2 + pad, 0, W) - x, h: clamp(a.y2 + pad, 0, p.h) - y };
    const hasTape = p.items.some(i => i.k === 'tape' && i.x < box.x + box.w && i.x + i.w > box.x && i.y < box.y + box.h && i.y + i.h > box.y);
    clearSel();
    const ai = await crop(p, box, false), qi = hasTape ? await crop(p, box, true) : null;
    await editCard({ id: uid(), nb: E.note.nb, note: E.note.id, page: p.id, q: '', a: '', qi, ai, reps: 0, ivl: 0, ease: 2.5, due: Date.now() }, true);
  }
});
function delSel() {
  const q = E.sel, p = q.s.p; if (!q.st.size && !q.it.size) return clearSel();
  snap(p.id);
  const im = p.items.some(i => q.it.has(i.id) && i.k === 'img');
  p.strokes = p.strokes.filter(t => !q.st.has(t.id)); p.items = p.items.filter(i => !q.it.has(i.id));
  clearSel(); ink(q.s); items(q.s); if (im) bg(q.s); changed(p.id);
}
function xf({ dx, dy, k }, o) {
  const X = x => r1(o.x + (x - o.x) * k + dx), Y = y => r1(o.y + (y - o.y) * k + dy);
  return {
    st: t => ({ ...t, w: t.w * k, p: t.p.map((v, i) => i % 3 === 0 ? X(v) : i % 3 === 1 ? Y(v) : v) }),
    it: i => ({ ...i, x: X(i.x), y: Y(i.y), w: i.w * k, ...(i.h ? { h: i.h * k } : {}), ...(i.s ? { s: i.s * k } : {}) })
  };
}
/* La pagina più vicina a un'altezza dello schermo */
function sheetAt(y) {
  let best = null, m = 1e9;
  E.sh.forEach(s => { const r = s.el.getBoundingClientRect(), d = y < r.top ? r.top - y : y > r.bottom ? y - r.bottom : 0; if (d < m) { m = d; best = s; } });
  return best;
}
const keepIn = (x, w, W) => w > W + 8 ? x : clamp(x, -4, W - w + 4); // niente resta fuori dal foglio
const fitIn = (b, p) => Math.min(1, (wOf(p) - 8) / b.w, (p.h - 8) / b.h);
const reobserve = s => { io.unobserve(s.el); io.observe(s.el); };

/* Porta la selezione in un punto di una pagina, la stessa o un'altra */
function moveSel(q, to, x, y, k) {
  const p = q.s.p, t = to.p, same = to === q.s, m = xf({ dx: x - q.box.x, dy: y - q.box.y, k }, q.box);
  const mine = p.items.filter(v => q.it.has(v.id)), st = p.strokes.filter(v => q.st.has(v.id)).map(m.st), it = mine.map(m.it).map(rewrap(textW(q.s, mine), k, wOf(t))), im = it.some(v => v.k === 'img');
  if (same) {
    snap(p.id); const M = new Map([...st, ...it].map(v => [v.id, v])), put = l => l.map(v => M.get(v.id) || v);
    p.strokes = put(p.strokes); p.items = put(p.items);
  } else {
    snap(null, [p.id, t.id]);
    p.strokes = p.strokes.filter(v => !q.st.has(v.id)); p.items = p.items.filter(v => !q.it.has(v.id));
    t.strokes = [...t.strokes, ...st]; t.items = [...t.items, ...it];
  }
  for (const s of same ? [to] : [q.s, to]) { ink(s); items(s); if (im) bg(s); changed(s.p.id); }
  select(to, st.map(v => v.id), it.map(v => v.id));
}

pagesEl.addEventListener('pointerdown', e => {
  const d = e.target.closest('.sel'), q = E.sel;
  if (!d || !q || (!q.st.size && !q.it.size)) return;
  e.preventDefault(); e.stopPropagation();
  if (E.act || pinch || E.drag) return;
  const grip = e.target.closest('.grip'), src = q.s, p = src.p, x0 = e.clientX, y0 = e.clientY, T = { dx: 0, dy: 0, k: 1 }, l0 = scroller.scrollLeft, t0 = scroller.scrollTop;
  d.setPointerCapture(e.pointerId); $('.selbar', src.el).hidden = true;
  let on = false, cx = x0, cy = y0, to = src, hi = y0, lo = y0; // hi e lo: quanto in alto e in basso è arrivato il dito
  const start = () => {
    on = true; ink(src, q.st); src.el.classList.add('lift'); pagesEl.classList.add('moving');
    const g = liveOn(src), draw = () => p.strokes.forEach(t => { if (q.st.has(t.id)) drawStroke(g, t, 1, p); });
    draw();
    const im = p.items.filter(i => i.k === 'img' && q.it.has(i.id));
    if (im.length) Promise.all(im.map(i => assetImg(i.a))).then(a => { if (E.drag !== D) return; g.clearRect(0, 0, wOf(p), p.h); a.forEach((v, n) => g.drawImage(v, im[n].x, im[n].y, im[n].w, im[n].h)); draw(); }).catch(() => { });
    requestAnimationFrame(tick);
  };
  const paint = () => {
    if (grip) T.k = clamp(Math.max((q.box.w * E.z + cx - x0) / (q.box.w * E.z), .1), .15, 8);
    else { T.dx = (cx - x0 + scroller.scrollLeft - l0) / E.z; T.dy = (cy - y0 + scroller.scrollTop - t0) / E.z; }
    live.style.transformOrigin = `${q.box.x * E.z}px ${q.box.y * E.z}px`; live.style.transform = `translate(${T.dx * E.z}px,${T.dy * E.z}px) scale(${T.k})`;
    d.style.transformOrigin = '0 0'; d.style.transform = `translate(${T.dx * E.z}px,${T.dy * E.z}px) scale(${T.k})`;
    p.items.forEach(i => {
      if (!q.it.has(i.id) || i.k === 'img') return;
      const el = $(`[data-id="${i.id}"]`, src.el), z = i.k === 'text' ? 1 : E.z; if (!el) return;
      el.style.transformOrigin = `${(q.box.x - i.x) * z}px ${(q.box.y - i.y) * z}px`; el.style.transform = `translate(${T.dx * z}px,${T.dy * z}px) scale(${T.k})`;
    });
    if (grip) return;
    const n = sheetAt(src.el.getBoundingClientRect().top + (q.box.y + q.box.h / 2 + T.dy) * E.z);
    if (n !== to) { to.el.classList.remove('drop'); to = n; if (to !== src) to.el.classList.add('drop'); }
  };
  // vicino al bordo alto o basso la nota scorre da sola
  let last = 0, rest = 0;
  const tick = now => {
    if (E.drag !== D) return;
    const dt = Math.min(now - (last || now), 50) / 1000; last = now;
    const R = scroller.getBoundingClientRect(), m = 70, v = cy < R.top + m && cy < lo - 10 ? cy - R.top - m : cy > R.bottom - m && cy > hi + 10 ? cy - R.bottom + m : 0;
    if (v && !grip) { rest += (350 + Math.min(Math.abs(v), 90) * 14) * dt; const px = Math.floor(rest); rest -= px; scroller.scrollTop += Math.sign(v) * px; paint(); }
    requestAnimationFrame(tick);
  };
  const mv = v => {
    if (v.pointerId !== e.pointerId) return;
    cx = v.clientX; cy = v.clientY; hi = Math.min(hi, cy); lo = Math.max(lo, cy);
    if (!on) { if (Math.hypot(cx - x0, cy - y0) < 4) return; start(); }
    paint();
  };
  const up = v => {
    if (v.pointerId !== undefined && v.pointerId !== e.pointerId) return;
    d.removeEventListener('pointermove', mv); d.removeEventListener('pointerup', up); d.removeEventListener('pointercancel', up);
    E.drag = null; if (D.ptr === 'pen') penUp = Date.now();
    src.el.classList.remove('lift'); to.el.classList.remove('drop'); pagesEl.classList.remove('moving');
    if (!on) { const b = $('.selbar', src.el); if (b) b.hidden = false; return; }
    const a = src.el.getBoundingClientRect(), b = to.el.getBoundingClientRect();
    liveOff();
    if (E.sel === q && v.type === 'pointerup') {
      if (grip) moveSel(q, src, q.box.x, q.box.y, T.k);
      else {
        const k = to === src ? 1 : fitIn(q.box, to.p), w = q.box.w * k, h = q.box.h * k;
        moveSel(q, to, keepIn(q.box.x + T.dx + (a.left - b.left) / E.z + (q.box.w - w) / 2, w, wOf(to.p)), keepIn(q.box.y + T.dy + (a.top - b.top) / E.z + (q.box.h - h) / 2, h, to.p.h), k);
      }
    } else { ink(src); items(src); if (E.sel === q) select(src, [...q.st], [...q.it]); }
    if (E.sh.has(p.id)) reobserve(src);
  };
  const D = E.drag = { s: src, ptr: e.pointerType, cancel: () => up({ type: 'pointercancel' }) };
  d.addEventListener('pointermove', mv); d.addEventListener('pointerup', up); d.addEventListener('pointercancel', up);
}, true);

/* Taglia, copia e incolla: tre dita verso il basso. Gli appunti valgono anche in un'altra nota */
let CLIP = null, clipAt = null;
const clipEl = $('#clip'), hasSel = () => !!E.sel && E.sel.st.size + E.sel.it.size > 0;
function openClip(x, y) {
  if (!hasSel() && !CLIP) { toast('Prima seleziona qualcosa con il lazo.'); return; }
  clipAt = { x, y };
  for (const k of ['cut', 'copy']) $(`[data-k=${k}]`, clipEl).disabled = !hasSel();
  $('[data-k=paste]', clipEl).disabled = !CLIP;
  clipEl.hidden = false;
  const R = scroller.getBoundingClientRect(), w = clipEl.offsetWidth, h = clipEl.offsetHeight;
  clipEl.style.left = clamp(x - w / 2, 10, innerWidth - w - 10) + 'px'; clipEl.style.top = clamp(y - h - 24, R.top + 10, R.bottom - h - 10) + 'px';
}
function closeClip() { if (!clipEl.hidden) { clipEl.hidden = true; closeClip.t = performance.now(); } }
function copySel() {
  if (!hasSel()) return false;
  const q = E.sel, it = q.s.p.items.filter(i => q.it.has(i.id));
  CLIP = { st: q.s.p.strokes.filter(t => q.st.has(t.id)), it, tw: textW(q.s, it), box: { ...q.box } };
  return true;
}
function pasteSel(at) {
  if (!CLIP) return;
  const R = scroller.getBoundingClientRect(), { x, y } = at || { x: R.left + R.width / 2, y: R.top + R.height / 2 };
  commitText(); clearSel();
  const s = sheetAt(y), p = s.p, r = s.el.getBoundingClientRect(), b = CLIP.box, k = fitIn(b, p), w = b.w * k, h = b.h * k;
  const m = xf({ dx: keepIn((x - r.left) / E.z - w / 2, w, wOf(p)) - b.x, dy: keepIn((y - r.top) / E.z - h / 2, h, p.h) - b.y, k }, b), fresh = f => v => ({ ...f(v), id: uid() });
  const st = CLIP.st.map(fresh(m.st)), it = CLIP.it.map(fresh(i => rewrap(CLIP.tw, k, wOf(p))(m.it(i))));
  snap(p.id); p.strokes = [...p.strokes, ...st]; p.items = [...p.items, ...it];
  ink(s); items(s); if (it.some(i => i.k === 'img')) bg(s); changed(p.id);
  select(s, st.map(t => t.id), it.map(i => i.id));
}
function clipDo(k, at) {
  if (k === 'paste') return pasteSel(at);
  if (!copySel()) return;
  if (k === 'cut') delSel();
  toast(k === 'cut' ? 'Tagliato. Per incollare scorri in basso con 3 dita.' : 'Copiato. Per incollare scorri in basso con 3 dita.', null, 2600);
}
clipEl.onclick = e => { const k = e.target.closest('button')?.dataset.k; if (!k) return; closeClip(); clipDo(k, clipAt); };
document.addEventListener('pointerdown', e => { if (!e.target.closest('#clip')) closeClip(); }, true);

/* Barra strumenti */
function savePens() { pref.set('pens', E.pens); pref.set('nib', E.nib); pref.set('his', E.his); pref.set('hib', E.hib); }
function nibSample(c, k) { // piccola firma di prova, disegnata con la penna vera
  const x = c.getContext('2d'), z = 2; c.width = c.clientWidth * z || 200; c.height = 80;
  const w = c.width / z, hi = E.tool === 'hi'; x.setTransform(z, 0, 0, z, 0, 0);
  if (hi) {
    const o = E.his[k], y = k === 'sott' ? 31 : 20, t = { k: 'pen', c: '#1b1f2e', w: 2, n: 'biro', f: .3, p: [] };
    for (let i = 0; i <= 60; i++) t.p.push(14 + (w - 28) * i / 60 - 5 * Math.sin(i * .8), 20 - 6 * Math.cos(i * .8), 1);
    drawStroke(x, t); drawStroke(x, { k: 'hi', hn: k, o: o.o / 100, c: E.hiC, w: Math.min(o.w, 30), p: [12, y, .5, w / 2, y, .5, w - 12, y, .5] }); return;
  }
  const o = E.pens[k], st = { k: 'pen', n: k, f: o.press / 100, c: E.penC, w: Math.min(o.w, 8), p: [] }, n = 90; let px, py;
  for (let i = 0; i <= n; i++) {
    const t = i / n, X = 10 + (w - 20) * t - 7 * Math.sin(t * 18.8), Y = 20 - 9 * Math.cos(t * 18.8) * (1 - t * .5), pr = .5 + .4 * Math.sin(t * 18.8 + 2.4);
    let f = nibFactor(st, pr, X - (px ?? X - 1), Y - (py ?? Y)); if (k === 'brush') f *= Math.min(1, .2 + t * 8);
    st.p.push(X, Y, f); px = X; py = Y;
  }
  drawStroke(x, finishStroke(st, .3));
}
const kit = () => E.tool === 'hi' ? { all: HIBS, k: E.hib, o: hib() } : { all: NIBS, k: E.nib, o: pen() };
const kitVal = (k, v) => k === 'w' ? String(v).replace('.', ',') : v + '%';
function penUi() {
  const el = $('#penPanel'), hi = E.tool === 'hi', { all, k: cur, o } = kit();
  const sl = (k, t, h, min = 0, max = 100, step = 5) => `<label class="sl"><span>${t}<output>${kitVal(k, o[k])}</output></span><input type="range" id="pp-${k}" data-k="${k}" min="${min}" max="${max}" step="${step}" value="${o[k]}">${h ? `<small>${h}</small>` : ''}</label>`;
  el.setAttribute('aria-label', hi ? 'Impostazioni dell\'evidenziatore' : 'Impostazioni della penna');
  el.innerHTML = `<header><h2>${hi ? 'Evidenziatore' : 'Penna'}</h2><button class="ic" data-x aria-label="Chiudi">${icon('x')}</button></header>
    <div class="nibs">${Object.entries(all).map(([k, v]) => `<button data-n="${k}" aria-pressed="${k === cur}"><canvas></canvas><span>${v.t}</span></button>`).join('')}</div>
    <p>${all[cur].d}. Lascia aperto e prova sulla pagina.</p>` + (hi ? `
    ${sl('w', 'Spessore', '', 2, 44, 1)}
    ${sl('o', 'Copertura', 'Bassa lascia vedere bene il testo, alta dà un colore pieno', 15, 90)}
    ${sl('str', 'Linea dritta', 'A fine tratto raddrizza e mette in piano. A 0% la linea resta come l\'hai fatta')}
    ${sl('stab', 'Stabilizzazione', 'Tiene ferma la linea mentre evidenzi')}
    ${sl('assist', 'Abbellimento del tratto', 'Ammorbidisce le curve')}` : `
    ${sl('w', 'Spessore', '', .8, E.nib === 'brush' ? 20 : 8, .2)}
    ${sl('stab', 'Stabilizzazione', 'Tiene ferma la linea mentre scrivi. Fino al 60% per le lettere, di più per linee lunghe e disegni')}
    ${sl('assist', 'Abbellimento del tratto', 'A fine tratto pulisce la linea e ammorbidisce le curve')}
    ${sl('align', 'Parole dritte', 'Dopo una pausa raddrizza le parole e le avvicina alla riga', 0, 100)}
    ${sl('press', 'Effetto della pressione', 'Quanto cambia lo spessore quando premi', 0, 100)}
    <div class="sl"><span>Tocco</span><div class="seg">${Object.entries(TOUCH).map(([k, v]) => `<button data-h="${k}" aria-pressed="${+k === o.touch}">${v[0]}</button>`).join('')}</div><small>Leggero: basta premere poco. Deciso: serve più forza</small></div>`) + `
    <button class="btn" data-r>Valori iniziali</button>`;
  $$('.nibs button', el).forEach(b => nibSample($('canvas', b), b.dataset.n));
}
$('#penPanel').oninput = e => {
  const k = e.target.dataset.k; if (!k) return;
  const t = kit(); t.o[k] = +e.target.value; $('output', e.target.closest('label')).textContent = kitVal(k, t.o[k]);
  if ('wo'.includes(k) || k === 'press') nibSample($(`[data-n=${t.k}] canvas`), t.k);
  savePens();
};
$('#penPanel').onclick = e => {
  const b = e.target.closest('button'); if (!b) return;
  if ('x' in b.dataset) return togglePen(false);
  if (b.dataset.n) E.tool === 'hi' ? E.hib = b.dataset.n : E.nib = b.dataset.n;
  if (b.dataset.h) pen().touch = +b.dataset.h;
  if ('r' in b.dataset) { const { all, k } = kit(), { t, d, ...v } = all[k]; if (E.tool === 'hi') E.his[k] = v; else E.pens[k] = { ...v, touch: 2 }; }
  const y = $('#penPanel').scrollTop; savePens(); penUi(); drawTools(); $('#penPanel').scrollTop = y;
};
function togglePen(on = $('#penPanel').hidden) { $('#penPanel').hidden = !on; if (on) $('#toc').hidden = true; if (on) penUi(); drawTools(); }
function setTool(t) { if ((t === 'pen' || t === 'hi') && E.tool === t) return togglePen(); $('#penPanel').hidden = true; commitText(); clearSel(); E.tool = t; drawTools(); if (t === 'text' && !pref.get('textTip', false)) toast('Tocca la pagina nel punto in cui vuoi scrivere.', null, 4000); }
function drawTools() {
  $('#toolset').innerHTML = TOOLS.map(([k, n, key]) => `<button data-t="${k}" aria-pressed="${E.tool === k}" title="${n} (${key})">${icon(k)}<span>${n}</span></button>`).join('');
  const ds = E.dk ? { col: 'nero' } : {}, sw = (list, cur) => list.map(c => `<button class="sw" data-c="${c}" style="--c:${list === INKS ? inkOn(c, ds) : c}" aria-label="Colore ${c}" aria-pressed="${c === cur}"></button>`).join('');
  const ws = (list, cur, k) => list.map(([w, n]) => `<button class="wd" data-w="${w}" aria-label="${n}" aria-pressed="${w === cur}"><i style="${k === 'era' ? `width:${w + 4}px;height:${w + 4}px` : `width:22px;height:${Math.max(1.5, k === 'hi' ? w / 2 : w)}px`}"></i></button>`).join('');
  const t = E.tool, custom = (c = E.cust, on = E.penC === E.cust, d = '#0a7e9e') => `<label class="sw cust" style="--c:${c || '#fff'}" aria-label="Altro colore" aria-pressed="${on}"><input type="color" id="cust" value="${c || d}">${c ? '' : icon('plus')}</label>`;
  const chip = n => `<button class="chip nib" data-pp aria-expanded="${!$('#penPanel').hidden}">${n}${icon('tune')}</button>`;
  $('#opts').innerHTML =
    t === 'pen' ? chip(NIBS[E.nib].t) + sw(INKS, E.penC) + custom() :
    t === 'hi' ? chip(HIBS[E.hib].t) + sw(HIS, E.hiC) + custom(E.hiCust, E.hiC === E.hiCust, '#c9a0ff') :
    t === 'era' ? `<button class="chip" data-m="parte" aria-pressed="${E.eraMode === 'parte'}">Precisa</button><button class="chip" data-m="tratto" aria-pressed="${E.eraMode === 'tratto'}">Tratto intero</button><hr>` + ws([[5, 'Piccola'], [10, 'Media'], [20, 'Grande']], E.eraW, 'era') :
    t === 'text' ? sw(INKS, E.penC) + custom() + '<hr>' + [[20, 'Piccolo'], [26, 'Medio'], [38, 'Titolo']].map(([s, n]) => `<button class="chip" data-s="${s}" aria-pressed="${s === E.txtS}">${n}</button>`).join('') + `<small>${E.edit ? 'Tocca fuori per finire' : 'Tocca la pagina per scrivere'}</small>` :
    t === 'tape' ? '<button class="chip" data-tp="0">Copri tutto</button><button class="chip" data-tp="1">Scopri tutto</button><small>Trascina per coprire, tocca per scoprire</small>' :
    '<small>Cerchia per spostare o creare una carta. 3 dita in basso: copia e incolla</small>';
}
$('#toolset').onclick = e => { const b = e.target.closest('[data-t]'); if (b) setTool(b.dataset.t); };
$('#opts').addEventListener('pointerdown', e => { if (E.edit) e.preventDefault(); });
$('#opts').onclick = e => {
  const b = e.target.closest('button'); if (!b) return;
  const d = b.dataset, save = (k, v) => { E[k] = v; pref.set(k, v); };
  if (d.c) { save(E.tool === 'hi' ? 'hiC' : 'penC', d.c); if (E.edit) styleText({ c: d.c }); }
  if ('pp' in d) return togglePen();
  if (d.w) save('eraW', +d.w);
  if ((d.c || d.w) && !$('#penPanel').hidden) penUi();
  if (d.m) save('eraMode', d.m);
  if (d.s) { save('txtS', +d.s); if (E.edit) styleText({ s: +d.s }); }
  if (d.tp) E.note.pages.forEach(id => { const p = E.pages.get(id); if (p.items.some(i => i.k === 'tape')) { p.items = p.items.map(i => i.k === 'tape' ? { ...i, open: d.tp === '1' } : i); items(E.sh.get(id)); changed(id); } });
  drawTools();
};
$('#opts').addEventListener('input', e => { if (e.target.id !== 'cust') return; if (E.tool === 'hi') { E.hiCust = E.hiC = e.target.value; pref.set('hiCust', E.hiCust); pref.set('hiC', E.hiC); return; } E.cust = E.penC = e.target.value; pref.set('cust', E.cust); pref.set('penC', E.penC); if (E.edit) styleText({ c: E.penC }); });
$('#opts').addEventListener('change', e => { if (e.target.id === 'cust') { drawTools(); if (!$('#penPanel').hidden) penUi(); } });
$('#undo').onclick = doUndo; $('#redo').onclick = doRedo;
$('#title').oninput = e => { E.note.title = e.target.value; changed(); };
$('#title').onkeydown = e => { if (e.key === 'Enter') e.target.blur(); };
addEventListener('keydown', e => {
  if (!E.note || $('#dlg').open || !$('#study').hidden) return;
  if (e.key === 'Escape') { $('#penPanel').hidden || togglePen(false); $('#toc').hidden || toggleToc(false); commitText(); clearSel(); return; }
  if (e.target.closest('input,textarea,[contenteditable],select')) return;
  const k = e.key.toLowerCase();
  if ((e.metaKey || e.ctrlKey) && k === 'z') { e.preventDefault(); e.shiftKey ? doRedo() : doUndo(); return; }
  const ck = { x: 'cut', c: 'copy', v: 'paste' }[k];
  if ((e.metaKey || e.ctrlKey) && ck && (ck === 'paste' ? CLIP : hasSel())) { e.preventDefault(); clipDo(ck); return; }
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  if ((k === 'backspace' || k === 'delete') && E.sel) { e.preventDefault(); delSel(); return; }
  const t = TOOLS.find(t => t[2].toLowerCase() === k); if (t) setTool(t[0]);
});

/* Cambia carta, colore e formato di una pagina o di tutta la nota. Se il foglio nuovo è più piccolo il contenuto si riduce per starci. */
async function sheetMenu() {
  const cur = E.pages.get(E.note.pages[curIdx()]), many = E.note.pages.filter(id => !E.pages.get(id).bg);
  if (!many.length) { toast('Le pagine importate da un PDF mantengono il loro formato.'); return; }
  let all = many.length > 1;
  const from = cur.bg ? E.pages.get(many[0]) : cur;
  const p = askSheet('Carta, colore e formato', from, 'Applica', many.length > 1 ? `<div class="opt"><span>Applica a</span><div class="seg two" id="shAll"><button type="button" data-all="1" aria-pressed="true">Tutta la nota</button>${cur.bg ? '' : '<button type="button" data-all="" aria-pressed="false">Solo questa pagina</button>'}</div></div>` : '');
  const seg = $('#shAll'); if (seg) seg.onclick = e => { const k = e.target.dataset.all; if (k === undefined) return; all = !!k; $$('button', seg).forEach(b => b.setAttribute('aria-pressed', b === e.target)); };
  const sh = await p; if (!sh) return;
  const ids = all ? many : [from.id], here = E.note.pages[curIdx()];
  E.undo.push(state(null, ids)); E.redo = []; undoUi();
  if (all) E.note.sheet = sh;
  for (const id of ids) {
    const q = E.pages.get(id), n = blank(sh); let x = 0, y = 0;
    if (sh.fmt === q.fmt && sh.land === !!q.land && sh.fmt === 'schermo') { n.w = q.w; n.h = q.h; }
    q.strokes.forEach(t => { const b = bounds(t); x = Math.max(x, b.x2 + t.w); y = Math.max(y, b.y2 + t.w); });
    q.items.forEach(i => { x = Math.max(x, i.x + (i.k === 'text' ? Math.min(i.w, i.text.length * i.s * .45) : i.w)); y = Math.max(y, i.y + (i.h || i.s * 1.25 * i.text.split('\n').length)); });
    const k = Math.min(1, x > n.w ? (n.w - 10) / x : 1, y > n.h ? (n.h - 10) / y : 1);
    if (k < 1) { const m = xf({ dx: 0, dy: 0, k }, { x: 0, y: 0 }); q.strokes = q.strokes.map(m.st); q.items = q.items.map(m.it); }
    Object.assign(q, n); changed(id);
  }
  layout(); E.fit = true; setZoom(fitZ(E.pages.get(here))); redrawAll(); E.sh.get(here)?.el.scrollIntoView({ block: 'start' }); pageLabel(); drawTools();
}

/* Menu della nota */
$('#more').onclick = async () => {
  commitText(); clearSel();
  const n = E.note, v = await dialog('Nota', `<div class="menu">
    <button data-v="img">${icon('plus')}Aggiungi immagine o foto</button><button data-v="pdf">${icon('pdf')}Aggiungi pagine da un PDF</button>
    <button data-v="sheet">${icon('notes')}Carta, colore e formato</button><button data-v="gen">${icon('magic')}Crea carte da ripasso</button><button data-v="out">${icon('save')}Esporta in PDF</button></div>
    <label class="fld">Quaderno<select id="mNb"><option value="">Nessuno</option>${S.nbs.map(b => `<option value="${b.id}" ${b.id === n.nb ? 'selected' : ''}>${esc(b.name)}</option>`).join('')}</select></label>
    <label class="chk"><input type="checkbox" id="mFing" ${E.finger ? 'checked' : ''}>Disegna anche con il dito</label>`, [{ t: 'Fatto', v: 'ok', pri: 1 }], d => {
    $('#mNb').onchange = e => { n.nb = e.target.value || null; S.cards.filter(c => c.note === n.id).forEach(c => { c.nb = n.nb; DB.put('cards', c); }); changed(); };
    $('#mFing').onchange = e => { E.finger = e.target.checked; pref.set('finger', E.finger); pref.set('fingerSet', true); applyFinger(); };
  });
  if (v === 'img') $('#fImg').click();
  if (v === 'pdf') { pdfTarget = n.id; $('#fPdf').click(); }
  if (v === 'sheet') sheetMenu();
  if (v === 'gen') genCards([n]);
  if (v === 'out') exportPdf();
};
async function exportPdf() {
  await flush();
  const n = E.note, ps = n.pages.map(id => E.pages.get(id));
  toast('Preparo il PDF…');
  try { const b = await buildPdf(ps, i => ps.length > 3 && toast(`Preparo il PDF: pagina ${i} di ${ps.length}`)); await deliver(b, (n.title || 'Nota').replace(/[\\/:*?"<>|]+/g, ' ').trim() + '.pdf'); }
  catch { toast('Esportazione non riuscita.'); }
}
$('#fImg').onchange = async e => {
  const f = e.target.files[0]; e.target.value = '';
  if (!f || !E.note) return;
  try {
    const im = new Image(), url = URL.createObjectURL(f); im.src = url; await im.decode();
    const k = Math.min(1, 1800 / Math.max(im.width, im.height)), c = document.createElement('canvas');
    c.width = im.width * k; c.height = im.height * k; c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
    const png = f.type === 'image/png' && f.size < 1.5e6, blob = await new Promise(r => c.toBlob(r, png ? 'image/png' : 'image/jpeg', .85));
    const id = uid(); await DB.put('assets', { id, blob });
    const s = E.sh.get(E.note.pages[curIdx()]), p = s.p, sc = Math.min(wOf(p) * .63 / c.width, p.h * .55 / c.height, 1), w = c.width * sc, h = c.height * sc;
    const y = clamp((scroller.getBoundingClientRect().top + 90 - s.el.getBoundingClientRect().top) / E.z, 40, Math.max(40, p.h - h - 20)), it = { id: uid(), k: 'img', a: id, x: r1((wOf(p) - w) / 2), y: r1(y), w, h };
    snap(p.id); p.items = [...p.items, it]; await bg(s); changed(p.id); setTool('lasso'); select(s, [], [it.id]);
  } catch { toast('Immagine non leggibile.'); }
};

/* Importa PDF: nuova nota oppure in coda a quella aperta */
let pdfTarget = null;
$('#fPdf').onchange = async e => {
  const f = e.target.files[0], target = pdfTarget; e.target.value = ''; pdfTarget = null;
  if (!f) return;
  try {
    toast('Apro il PDF…');
    const lib = await loadPdfLib(), data = await f.arrayBuffer(), blob = new Blob([data], { type: 'application/pdf' });
    const doc = await lib.getDocument({ data, isEvalSupported: false }).promise, a = uid(), pages = [];
    for (let i = 1; i <= doc.numPages; i++) {
      if (i % 10 === 1) toast(`Importo pagina ${i} di ${doc.numPages}`);
      const pg = await doc.getPage(i), vp = pg.getViewport({ scale: 1 });
      const tc = await pg.getTextContent().catch(() => ({ items: [] }));
      pages.push({ w: PW, h: Math.round(PW * vp.height / vp.width), bg: { a, n: i }, txt: tc.items.map(t => t.str + (t.hasEOL ? ' ' : '')).join('').replace(/\s+/g, ' ') });
    }
    doc.destroy();
    await DB.put('assets', { id: a, blob });
    if (target && E.note?.id === target) {
      snap(); const ps = pages.map(p => newPage({ paper: 'bianca', col: 'bianco', ...p })); E.note.pages = [...E.note.pages, ...ps.map(p => p.id)]; changed(); layout(); E.sh.get(ps[0].id).el.scrollIntoView();
    } else {
      const n = await createNote({ title: f.name.replace(/\.pdf$/i, '') }, pages.map(p => ({ paper: 'bianca', ...p })));
      go('n-' + n.id);
    }
    toast(`${plural(pages.length, 'pagina importata', 'pagine importate')}. Il testo del PDF è ricercabile.`);
  } catch (x) { toast(x?.name === 'PasswordException' ? 'Il PDF è protetto da password.' : 'PDF non leggibile.'); }
};

/* Audio sincronizzato: ogni tratto ha l'ora in cui è stato scritto */
const REC = { list: [], cur: null, mr: null }, player = $('#player');
const inRec = (r, t) => t >= r.start && t <= r.start + r.dur * 1000;
async function loadRecs() { REC.list = (await DB.of('recs', E.note.id)).sort((a, b) => a.start - b.start); REC.cur = null; $('#mic').classList.toggle('has', REC.list.length > 0); }
$('#mic').onclick = () => {
  if (!$('#audio').hidden && !REC.mr) { stopPlay(); REC.cur = null; $('#audio').hidden = true; return; }
  $('#audio').hidden = false; if (REC.list.length && !REC.mr) pick(REC.list.at(-1)); else audioUi();
};
function pick(r) {
  stopPlay(); REC.cur = r; REC.url = URL.createObjectURL(r.blob); REC.at = 0;
  player.src = REC.url; player.playbackRate = pref.get('rate', 1); audioUi();
}
function audioUi() {
  const a = $('#audio'), r = REC.cur;
  if (REC.mr) a.innerHTML = `<button class="btn bad" data-a="stop">Ferma</button><strong class="live-t" id="recT">00:00</strong><span>Registro. Scrivi pure: ogni tratto resta legato all'audio.</span>`;
  else a.innerHTML = `<button class="btn" data-a="rec">${icon('mic')}Registra</button>` + (r ? `<button class="ic pri" data-a="play" aria-label="Riproduci o metti in pausa">${icon('play')}</button>
    <input type="range" id="seek" min="0" max="${r.dur}" step="0.1" value="0" aria-label="Posizione"><span id="recPos">00:00 / ${mmss(r.dur)}</span>
    <button class="chip" data-a="rate">${String(pref.get('rate', 1)).replace('.', ',')}×</button>
    <select id="recSel" aria-label="Registrazione">${REC.list.map((x, i) => `<option value="${x.id}" ${x === r ? 'selected' : ''}>${i + 1}. ${dateIt(x.start)}</option>`).join('')}</select>
    <button class="ic" data-a="del" aria-label="Elimina registrazione">${icon('trash')}</button>` : '<span>Registra la lezione mentre scrivi, poi tocca una parola per risentire quel momento.</span>');
}
$('#audio').onclick = async e => {
  const b = e.target.closest('[data-a]'); if (!b) return;
  const k = b.dataset.a;
  if (k === 'rec') startRec();
  if (k === 'stop') stopRec();
  if (k === 'play') player.paused ? playAt() : player.pause();
  if (k === 'rate') { const l = [1, 1.25, 1.5, 2, .75], v = l[(l.indexOf(pref.get('rate', 1)) + 1) % 5]; pref.set('rate', v); player.playbackRate = v; b.textContent = String(v).replace('.', ',') + '×'; }
  if (k === 'del' && await confirmBad('Eliminare la registrazione?', 'Le note scritte restano. L\'audio non si può recuperare.', 'Elimina')) { const r = REC.cur; stopPlay(); await DB.del('recs', r.id); await loadRecs(); REC.list.length ? pick(REC.list.at(-1)) : audioUi(); }
};
$('#audio').addEventListener('input', e => { if (e.target.id === 'seek') { REC.at = +e.target.value; try { player.currentTime = REC.at; } catch { } sync(); } });
$('#audio').addEventListener('change', e => { if (e.target.id === 'recSel') pick(REC.list.find(r => r.id === e.target.value)); });
async function startRec() {
  let st;
  stopPlay();
  try { st = await navigator.mediaDevices.getUserMedia({ audio: true }); }
  catch { toast('Microfono non disponibile: controlla il permesso nelle impostazioni del browser.'); return; }
  if (!E.note) { st.getTracks().forEach(t => t.stop()); return; }
  const type = ['audio/mp4', 'audio/webm;codecs=opus', 'audio/webm'].find(t => window.MediaRecorder?.isTypeSupported(t));
  const mr = new MediaRecorder(st, type ? { mimeType: type, audioBitsPerSecond: 48000 } : {}), ch = [], start = Date.now(), note = E.note.id;
  REC.mr = mr; REC.cur = null;
  mr.ondataavailable = e => { if (e.data.size) ch.push(e.data); };
  mr.onstop = async () => {
    clearInterval(REC.iv); st.getTracks().forEach(t => t.stop()); REC.lock?.release().catch(() => { }); REC.mr = null;
    $('#mic').classList.remove('on');
    const r = { id: uid(), note, start, dur: (Date.now() - start) / 1000, blob: new Blob(ch, { type: mr.mimeType || type }) };
    try { await DB.put('recs', r); if (E.note?.id === note) { await loadRecs(); pick(REC.list.find(x => x.id === r.id)); } } catch { }
    REC.done?.();
  };
  st.getTracks()[0].onended = () => { if (mr.state !== 'inactive') mr.stop(); };
  mr.start(1000); $('#mic').classList.add('on'); audioUi();
  REC.iv = setInterval(() => { const t = $('#recT'); if (t) t.textContent = mmss((Date.now() - start) / 1000); }, 500);
  REC.lock = await navigator.wakeLock?.request('screen').catch(() => null);
}
function stopRec() { return new Promise(r => { if (!REC.mr || REC.mr.state === 'inactive') return r(); REC.done = r; REC.mr.stop(); }); }
function stopPlay() { player.pause(); player.removeAttribute('src'); if (REC.url) URL.revokeObjectURL(REC.url); REC.url = null; if (E.dim) { E.dim = null; E.sh.forEach(s => ink(s)); } }
function playAt() { if (REC.at >= REC.cur.dur - .2) REC.at = 0; try { player.currentTime = REC.at; } catch { } player.playbackRate = pref.get('rate', 1); player.play().catch(() => toast('Audio non riproducibile su questo dispositivo.')); }
function seekTo(t) { REC.at = Math.max(0, (t - REC.cur.start) / 1000 - 1.5); playAt(); sync(); }
function sync() {
  const r = REC.cur; if (!r || !E.note) return;
  const sk = $('#seek'); if (sk && document.activeElement !== sk) sk.value = REC.at; else if (sk) sk.value = REC.at;
  const l = $('#recPos'); if (l) l.textContent = `${mmss(REC.at)} / ${mmss(r.dur)}`;
  const now = r.start + REC.at * 1000, end = r.start + r.dur * 1000, on = REC.at > 0 && REC.at < r.dur - .3, old = E.dim;
  E.dim = on ? { now, end } : null;
  const cnt = (p, d) => d ? p.strokes.reduce((n, s) => n + (s.t > d.now && s.t <= d.end), 0) : 0;
  E.sh.forEach(s => { if (s.on && cnt(s.p, old) !== cnt(s.p, E.dim)) ink(s); });
}
player.ontimeupdate = () => { if (REC.cur) { REC.at = player.currentTime; sync(); } };
player.onplay = player.onpause = player.onended = () => { const b = $('[data-a=play]'); if (b) b.innerHTML = icon(player.paused ? 'play' : 'pause'); if (player.ended && REC.cur) { REC.at = 0; sync(); } };
