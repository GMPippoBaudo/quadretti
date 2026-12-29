'use strict';
/* Disegno: tratti, carta, PDF, composizione delle pagine, riconoscimento forme, esportazione PDF.
   Le coordinate sono in unità di pagina: 820 unità = 210 mm. Le pagine senza page.w (versioni 1-5) sono larghe PW. */

const PW = 820, PH = 1160, HAND = '"Patrick Hand", "Bradley Hand", cursive';
const PAPERS = { quad: 'Quadretti', righe: 'Righe', punti: 'Punti', cornell: 'Cornell', bianca: 'Bianca' };

/* Penne. Nei tratti con s.n il terzo valore di p è già il moltiplicatore di spessore:
   pressione, angolo del pennino e punte sfumate sono calcolati quando si scrive. */
const NIBS = {
  biro: { t: 'Biro', d: 'Tratto regolare, per tutti i giorni', w: 2.4, press: 30, stab: 20, assist: 50, align: 50 },
  stilo: { t: 'Stilografica', d: 'Spessore che cambia con la direzione', w: 2.6, press: 70, stab: 20, assist: 50, align: 50 },
  fine: { t: 'Punta fine', d: 'Spessore costante, per schemi e formule', w: 1.8, press: 0, stab: 20, assist: 50, align: 50 },
  brush: { t: 'Pennello', d: 'Molto sensibile, per titoli e lettering', w: 7, press: 100, stab: 40, assist: 60, align: 0 },
  matita: { t: 'Matita', d: 'Grana della grafite, per disegnare', w: 3, press: 80, stab: 10, assist: 20, align: 0 }
};
/* Evidenziatori: w spessore, o copertura %, str linea dritta % */
const HIBS = {
  tondo: { t: 'Morbido', d: 'Punta tonda, come un pennarello', w: 20, o: 42, stab: 30, assist: 50, str: 60 },
  scal: { t: 'Scalpello', d: 'Estremità piatte e nette', w: 22, o: 42, stab: 30, assist: 50, str: 80 },
  sott: { t: 'Sottolinea', d: 'Linea sottile e decisa sotto le parole', w: 5, o: 75, stab: 40, assist: 60, str: 90 }
};
const TOUCH = { 1: ['Leggero', .5], 2: ['Normale', .75], 3: ['Deciso', 1.2] };
function nibFactor(st, pr, dx, dy) {
  const v = (2 * pr - 1) * (st.f ?? .5);
  if (st.n === 'stilo') { const a = dx || dy ? Math.atan2(dy, dx) : .8; return Math.max(.2, 1 + .65 * v) * (.55 + .7 * Math.abs(Math.sin(a + .7))); }
  if (st.n === 'brush') return Math.max(.12, 1 + .95 * v);
  return 1 + { biro: .5, fine: .35, matita: .32 }[st.n] * v;
}
const grains = new Map();
function grain(c, f) { // grafite: più si preme, più la grana si riempie
  const l = clamp(Math.floor((f - .68) / .64 * 4), 0, 3), key = c + l;
  if (!grains.has(key)) {
    const t = document.createElement('canvas'), x = t.getContext('2d'); t.width = t.height = 128;
    let sd = 97; const rnd = () => (sd = sd * 16807 % 2147483647) / 2147483647;
    x.fillStyle = c; for (let i = 0; i < 128; i++) for (let j = 0; j < 128; j++) if (rnd() < [.42, .56, .7, .86][l]) x.fillRect(i, j, 1, 1);
    const p = x.createPattern(t, 'repeat'); p.setTransform(new DOMMatrix().scale(.55)); grains.set(key, p);
  }
  return grains.get(key);
}

/* p = [x, y, pressione, …]. Ogni segmento va da un punto medio al successivo, così la linea è morbida. */
function seg(ctx, s, i) {
  const p = s.p, k = i * 3, x1 = p[k - 3], y1 = p[k - 2], x2 = p[k], y2 = p[k + 1];
  const f = (p[k - 1] + p[k + 2]) / 2;
  ctx.lineWidth = s.k === 'hi' ? s.w : s.n ? Math.max(.25, s.w * f) : s.w * (.45 + 1.1 * f);
  if (s.n === 'matita') ctx.strokeStyle = grain(s.c, f);
  ctx.beginPath();
  if (i === 1) ctx.moveTo(x1, y1); else ctx.moveTo((p[k - 6] + x1) / 2, (p[k - 5] + y1) / 2);
  ctx.quadraticCurveTo(x1, y1, (x1 + x2) / 2, (y1 + y2) / 2);
  ctx.stroke();
}
function penSetup(ctx, s) { ctx.strokeStyle = ctx.fillStyle = s.n === 'matita' ? grain(s.c, 1) : s.c; ctx.lineCap = ctx.lineJoin = 'round'; }
function dot(ctx, s) { ctx.beginPath(); ctx.arc(s.p[0], s.p[1], s.w * (s.k === 'hi' ? .5 : s.n ? .55 * Math.max(.6, s.p[2]) : .55), 0, 7); ctx.fill(); }
function hiPath(ctx, s) {
  const p = s.p, n = p.length / 3;
  ctx.strokeStyle = ctx.fillStyle = s.c; ctx.lineWidth = s.w; ctx.lineJoin = 'round'; ctx.lineCap = s.hn === 'scal' ? 'butt' : 'round';
  if (n < 2) { if (s.hn === 'scal') ctx.fillRect(p[0] - s.w / 4, p[1] - s.w / 2, s.w / 2, s.w); else dot(ctx, s); return; }
  ctx.beginPath(); ctx.moveTo(p[0], p[1]);
  for (let i = 1; i < n; i++) ctx.quadraticCurveTo(p[i * 3 - 3], p[i * 3 - 2], (p[i * 3 - 3] + p[i * 3]) / 2, (p[i * 3 - 2] + p[i * 3 + 1]) / 2);
  ctx.lineTo(p[n * 3 - 3], p[n * 3 - 2]); ctx.stroke();
}
/* Linea dritta: solo per tratti quasi dritti. Quelli quasi orizzontali vengono messi in piano. k va da 0 a 1. */
function straighten(st, k) {
  const p = st.p, n = p.length; if (k <= 0 || n < 9) return st;
  const x0 = p[0], y0 = p[1], dx = p[n - 3] - x0, dy = p[n - 2] - y0, L = Math.hypot(dx, dy); if (L < 30 || lenOf(p) > L * 1.3) return st;
  let dev = 0, my = 0; for (let i = 0; i < n; i += 3) { dev = Math.max(dev, Math.abs((p[i] - x0) * dy - (p[i + 1] - y0) * dx) / L); my += p[i + 1] * 3 / n; }
  if (dev > Math.max(9, st.w * .8, L * .07)) return st;
  const flat = Math.abs(dy) < Math.abs(dx) * .14, q = [...p];
  for (let i = 0; i < n; i += 3) { const t = ((p[i] - x0) * dx + (p[i + 1] - y0) * dy) / L / L, tx = flat ? p[i] : x0 + dx * t, ty = flat ? my : y0 + dy * t; q[i] = r2(p[i] + (tx - p[i]) * k); q[i + 1] = r2(p[i + 1] + (ty - p[i + 1]) * k); }
  return { ...st, p: q };
}
function drawStroke(ctx, s, alpha = 1, page) {
  if (page && s.k !== 'hi' && isDark(page)) s = { ...s, c: inkOn(s.c, page) };
  const n = s.p.length / 3, p = s.p;
  ctx.save(); penSetup(ctx, s);
  if (s.k === 'hi') {
    ctx.globalCompositeOperation = 'destination-over'; ctx.globalAlpha = (+s.o || .42) * alpha; hiPath(ctx, s);
  } else {
    ctx.globalAlpha = alpha;
    if (n < 2) dot(ctx, s);
    else {
      for (let i = 1; i < n; i++) seg(ctx, s, i);
      const e = n * 3 - 3;
      if (s.n) ctx.lineWidth = Math.max(.25, s.w * p[e + 2]);
      ctx.beginPath(); ctx.moveTo((p[e - 3] + p[e]) / 2, (p[e - 2] + p[e + 1]) / 2); ctx.lineTo(p[e], p[e + 1]); ctx.stroke();
    }
  }
  ctx.restore();
}
function renderInk(ctx, page, scale, { dim, skip } = {}) {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  const al = s => dim && s.t > dim.now && s.t <= dim.end ? .15 : 1;
  for (const s of page.strokes) if (s.k !== 'hi' && !skip?.has(s.id)) drawStroke(ctx, s, al(s), page);
  for (const s of page.strokes) if (s.k === 'hi' && !skip?.has(s.id)) drawStroke(ctx, s, al(s));
}

/* Formati in millimetri; 820 unità = 210 mm, quindi quadretti e penne hanno la stessa misura su ogni foglio */
const FORMATS = { A3: [297, 420], A4: [210, 297], A5: [148, 210], A6: [105, 148] };
const COLS = {
  bianco: ['#ffffff', 'Bianco'], avorio: ['#fdf6e6', 'Avorio'], giallo: ['#fff5b8', 'Giallo'], rosa: ['#fde7ec', 'Rosa'], azzurro: ['#e4f0fc', 'Azzurro'],
  verde: ['#e4f4e4', 'Verde'], grigio: ['#eaecef', 'Grigio'], kraft: ['#dfc8a2', 'Kraft'], ardesia: ['#2d333c', 'Ardesia'], nero: ['#131418', 'Nero']
};
const colOf = p => p.bg ? 'bianco' : COLS[p.col] ? p.col : 'bianco';
const paperHex = p => COLS[colOf(p)][0];
const isDark = p => ['ardesia', 'nero'].includes(colOf(p));
/* Sulla carta scura gli inchiostri scuri si schiariscono alla vista; il colore salvato non cambia */
const inkMap = new Map();
function inkOn(c, p) {
  if (!isDark(p)) return c;
  if (!inkMap.has(c)) {
    const [r, g, b] = [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16) / 255), mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
    const s = d ? d / (1 - Math.abs(2 * l - 1)) : 0, h = !d ? 0 : mx === r ? ((g - b) / d + 6) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
    const L = s < .3 ? Math.max(l, .94 - l * .5) : Math.max(l, .7), C = (1 - Math.abs(2 * L - 1)) * (s < .3 ? s * .4 : Math.min(s, .9));
    const f = n => { const k = (n + h * 2) % 12; return L - C / 2 * Math.max(-1, Math.min(k - 3, 9 - k, 1)); };
    inkMap.set(c, '#' + [f(0), f(8), f(4)].map(v => Math.round(clamp(v, 0, 1) * 255).toString(16).padStart(2, '0')).join(''));
  }
  return inkMap.get(c);
}
const wOf = p => p.w || PW;
function sheetSize(sh) {
  if (sh.fmt === 'schermo') { const a = Math.max(innerWidth, innerHeight), b = Math.min(innerWidth, innerHeight); return [Math.round(clamp(a - 32, 500, 1800)), Math.round(clamp(b - 152, 320, 1400))]; }
  const [a, b] = (FORMATS[sh.fmt] || FORMATS.A4).map(v => Math.round(v * 820 / 210));
  return sh.land ? [b, a] : [a, b];
}
function blank(sh) { const [w, h] = sheetSize(sh); return { paper: sh.paper, col: sh.col, fmt: sh.fmt, land: !!sh.land, w, h }; }
/* Margini della carta, più stretti sui fogli piccoli */
const rules = p => { const k = clamp(Math.min(wOf(p), p.h) / 820, .5, 1); return { k, top: Math.round(96 * k), left: Math.round(92 * k), cue: Math.round(232 * k), foot: Math.round(220 * k) }; };

function drawPaper(ctx, p) {
  const kind = p.bg ? 'bianca' : p.paper, w = wOf(p), h = p.h, dk = isDark(p), { k, top, left, cue, foot } = rules(p);
  ctx.fillStyle = paperHex(p); ctx.fillRect(0, 0, w, h);
  ctx.lineWidth = .8; ctx.strokeStyle = dk ? 'rgba(170,190,240,.24)' : 'rgba(50,95,205,.3)'; ctx.fillStyle = dk ? 'rgba(180,198,245,.45)' : 'rgba(50,85,170,.45)';
  const red = dk ? 'rgba(255,130,145,.6)' : 'rgba(225,60,80,.55)', line = (a, b, c, d) => { ctx.beginPath(); ctx.moveTo(a, b); ctx.lineTo(c, d); ctx.stroke(); };
  const g = 19.525, r = 31.24;
  if (kind === 'quad') { for (let x = g; x < w; x += g) line(x, 0, x, h); for (let y = g; y < h; y += g) line(0, y, w, y); }
  if (kind === 'punti') for (let x = g; x < w; x += g) for (let y = g; y < h; y += g) { ctx.beginPath(); ctx.arc(x, y, 1.1, 0, 7); ctx.fill(); }
  if (kind === 'righe') { for (let y = top; y < h - 20; y += r) line(0, y, w, y); ctx.strokeStyle = red; line(left, 0, left, h); }
  if (kind === 'cornell') {
    const b = h - foot;
    for (let y = top + r; y < b - 10; y += r) line(cue, y, w, y);
    ctx.strokeStyle = red; ctx.lineWidth = 1.4; line(0, top, w, top); line(cue, top, cue, b); line(0, b, w, b);
    ctx.fillStyle = dk ? '#a9b4d0' : '#6f7b99'; ctx.font = `${Math.round(17 * Math.max(.75, k))}px ${HAND}`;
    ctx.fillText('Argomento', 20 * k, 30 * k); ctx.fillText(k < .8 ? 'Domande' : 'Parole chiave e domande', 20 * k, top + 26 * k); ctx.fillText('Riassunto', 20 * k, b + 26 * k);
  }
}

/* PDF.js viene caricato solo quando serve */
let pdfLib;
function loadPdfLib() {
  return pdfLib ||= new Promise((res, rej) => {
    const s = document.createElement('script');
    s.src = 'vendor/pdf.min.js';
    s.onload = () => { const l = window.pdfjsLib; l.GlobalWorkerOptions.workerSrc = 'vendor/pdf.worker.min.js'; res(l); };
    s.onerror = () => { pdfLib = null; rej(new Error('pdfjs')); };
    document.head.append(s);
  });
}
const docs = new Map(), imgs = new Map();
function pdfDoc(asset) {
  if (!docs.has(asset)) docs.set(asset, (async () => {
    const [lib, a] = await Promise.all([loadPdfLib(), DB.get('assets', asset)]);
    return lib.getDocument({ data: await a.blob.arrayBuffer(), isEvalSupported: false }).promise;
  })().catch(e => { docs.delete(asset); throw e; }));
  return docs.get(asset);
}
function assetImg(asset) {
  if (!imgs.has(asset)) imgs.set(asset, (async () => {
    const a = await DB.get('assets', asset), im = new Image();
    im.src = URL.createObjectURL(a.blob);
    await im.decode();
    return im;
  })().catch(e => { imgs.delete(asset); throw e; }));
  return imgs.get(asset);
}
function freeAssets() {
  for (const d of docs.values()) d.then(x => x.destroy()).catch(() => { });
  for (const i of imgs.values()) i.then(x => URL.revokeObjectURL(x.src)).catch(() => { });
  docs.clear(); imgs.clear();
}

/* Sfondo di una pagina su un canvas nuovo: carta o PDF, poi le immagini */
async function makeBg(page, scale) {
  const c = document.createElement('canvas'), x = c.getContext('2d');
  c.width = Math.round(wOf(page) * scale); c.height = Math.round(page.h * scale);
  x.setTransform(scale, 0, 0, scale, 0, 0);
  drawPaper(x, page);
  if (page.bg) try {
    const pg = await (await pdfDoc(page.bg.a)).getPage(page.bg.n);
    const vw = pg.getViewport({ scale: 1 }).width;
    x.setTransform(1, 0, 0, 1, 0, 0);
    await pg.render({ canvasContext: x, viewport: pg.getViewport({ scale: c.width / vw }) }).promise;
  } catch { x.fillStyle = '#5b6276'; x.font = '18px sans-serif'; x.fillText('Pagina PDF non disponibile', 40, 60); }
  x.setTransform(scale, 0, 0, scale, 0, 0);
  for (const it of page.items) if (it.k === 'img') try { x.drawImage(await assetImg(it.a), it.x, it.y, it.w, it.h); } catch { }
  return c;
}

function wrapText(ctx, text, w) {
  const out = [];
  for (const para of text.split('\n')) {
    let line = '';
    for (const word of (para.match(/\S*\s*/g) || [])) {
      if (line && ctx.measureText((line + word).trimEnd()).width > w) { out.push(line); line = word; } else line += word;
    }
    out.push(line);
  }
  return out;
}
function drawTape(ctx, it) {
  ctx.save(); ctx.beginPath(); ctx.rect(it.x, it.y, it.w, it.h); ctx.clip();
  ctx.fillStyle = '#ffdf3d'; ctx.fillRect(it.x, it.y, it.w, it.h);
  ctx.strokeStyle = '#f5cd12'; ctx.lineWidth = 7; ctx.beginPath();
  for (let d = -it.h; d < it.w + it.h; d += 20) { ctx.moveTo(it.x + d, it.y + it.h); ctx.lineTo(it.x + d + it.h, it.y); }
  ctx.stroke(); ctx.restore();
}
/* Pagina completa. tapes: true = strisce chiuse, false = nessuna striscia, assente = come sono ora */
async function composite(page, scale, tapes) {
  await document.fonts?.load?.(`20px ${HAND}`).catch(() => { });
  const c = await makeBg(page, scale), x = c.getContext('2d');
  x.setTransform(scale, 0, 0, scale, 0, 0); x.textBaseline = 'alphabetic';
  for (const it of page.items) if (it.k === 'text') {
    x.font = `${it.s}px ${HAND}`; x.fillStyle = inkOn(it.c, page);
    wrapText(x, it.text, it.w).forEach((l, i) => x.fillText(l.trimEnd(), it.x, it.y + it.s * (.96 + i * 1.25)));
  }
  const ink = document.createElement('canvas'); ink.width = c.width; ink.height = c.height;
  renderInk(ink.getContext('2d'), page, scale);
  x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = isDark(page) ? 'source-over' : 'multiply'; x.drawImage(ink, 0, 0); x.globalCompositeOperation = 'source-over';
  ink.width = 0;
  x.setTransform(scale, 0, 0, scale, 0, 0);
  for (const it of page.items) if (it.k === 'tape' && (tapes ?? !it.open)) drawTape(x, it);
  return c;
}
async function crop(page, b, tapes, ask) {
  const scale = clamp(1500 / Math.max(b.w, b.h), 1, 2), full = await composite(page, scale, tapes);
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(b.w * scale)); c.height = Math.max(1, Math.round(b.h * scale));
  const x = c.getContext('2d');
  x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
  x.drawImage(full, -Math.round(b.x * scale), -Math.round(b.y * scale));
  full.width = 0;
  if (ask) { const h = clamp(ask.h * .8, 16, 44) * scale; x.fillStyle = '#161a28'; x.font = `700 ${h}px Gabarito, system-ui`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineWidth = h * .22; x.lineJoin = 'round'; x.strokeStyle = '#ffdf3d'; const q = [(ask.x + ask.w / 2 - b.x) * scale, (ask.y + ask.h / 2 - b.y) * scale]; x.strokeText('?', ...q); x.fillText('?', ...q); }
  return c.toDataURL('image/jpeg', .85);
}

/* Geometria */
function bounds(st) {
  let a = 1e9, b = 1e9, c = -1e9, d = -1e9;
  for (let i = 0; i < st.p.length; i += 3) { a = Math.min(a, st.p[i]); b = Math.min(b, st.p[i + 1]); c = Math.max(c, st.p[i]); d = Math.max(d, st.p[i + 1]); }
  return { x: a, y: b, x2: c, y2: d };
}
function segDist(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay, l = dx * dx + dy * dy, t = l ? clamp(((px - ax) * dx + (py - ay) * dy) / l, 0, 1) : 0;
  return Math.hypot(px - ax - t * dx, py - ay - t * dy);
}
function hitStroke(st, x, y, r) {
  const p = st.p; r += st.w / 2;
  if (p.length === 3) return Math.hypot(p[0] - x, p[1] - y) <= r;
  for (let i = 3; i < p.length; i += 3) if (segDist(x, y, p[i - 3], p[i - 2], p[i], p[i + 1]) <= r) return true;
  return false;
}
function inPoly(x, y, poly) {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if (yi > y !== yj > y && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c;
  }
  return c;
}
/* Gomma precisa: toglie solo la parte toccata e divide il tratto. Restituisce null se non cambia nulla. */
function splitStroke(st, x, y, r) {
  if (!hitStroke(st, x, y, r)) return null;
  const d = [], p = st.p;
  for (let i = 0; i < p.length; i += 3) { // infittisce i punti vicino alla gomma
    if (i) {
      const l = Math.hypot(p[i] - p[i - 3], p[i + 1] - p[i - 2]), n = Math.ceil(l / 3);
      if (n > 1 && segDist(x, y, p[i - 3], p[i - 2], p[i], p[i + 1]) <= r + st.w) for (let k = 1; k < n; k++) for (let q = 0; q < 3; q++) d.push(p[i - 3 + q] + (p[i + q] - p[i - 3 + q]) * k / n);
    }
    d.push(p[i], p[i + 1], p[i + 2]);
  }
  const out = []; let cur = [];
  const flush = () => { if (cur.length >= 6) out.push({ ...st, id: uid(), p: cur }); cur = []; };
  for (let i = 0; i < d.length; i += 3) if (Math.hypot(d[i] - x, d[i + 1] - y) <= r + st.w / 2) flush(); else cur.push(d[i], d[i + 1], d[i + 2]);
  flush();
  return out;
}

/* Stabilizzazione, da 0 a 1. Un passa-basso toglie il tremolio della mano; la correzione svanisce quando
   lo scarto è grande, perché allora il movimento è voluto. Così le lettere piccole non si appiattiscono.
   Dal vivo la linea resta entro pochi millimetri dalla punta; al rilascio il tratto si ricalcola senza ritardo. */
const lp = (fc, dt) => 1 - Math.exp(-6.2832 * fc * dt);
function makeStab(s, z) {
  const R = (.6 + 5 * s + 130 * Math.max(0, s - .65) ** 2) / clamp(z, .6, 3), raw = [], S = {};
  const step = (x, y, dt, fc) => { const k = lp(fc, dt); S.a += (x - S.a) * k; S.b += (y - S.b) * k; S.c += (S.a - S.c) * k; S.d += (S.b - S.d) * k; const dx = S.c - x, dy = S.d - y, d = Math.hypot(dx, dy), L = R * 1.5, q = d ? L * Math.tanh(d / L) / d : 0; return [x + dx * q, y + dy * q]; };
  return {
    raw,
    push(x, y, pr, t) {
      const o = raw.at(-1);
      if (!o) { raw.push([x, y, pr, t, 9, 0]); S.a = S.c = x; S.b = S.d = y; S.vx = S.vy = 0; return [x, y]; }
      const dt = clamp((t - o[3]) / 1000, .001, .04), k = lp(1.5, dt);
      S.vx += ((x - o[0]) / dt - S.vx) * k; S.vy += ((y - o[1]) / dt - S.vy) * k;
      const fc = 1.2 + 24 * (1 - s) ** 4 + Math.hypot(S.vx, S.vy) * z * .006 * (1 - s);
      raw.push([x, y, pr, t, fc, dt]);
      return s ? step(x, y, dt, fc) : [x, y];
    },
    chase() { const o = raw.at(-1); return step(o[0], o[1], .016, o[4]); }, // penna ferma: la linea la raggiunge
    path() {
      const n = raw.length;
      if (!s || n < 4) return raw.map(r => [r[0], r[1], r[2]]);
      const f = raw.map(r => [r[0], r[1]]), at = [0];
      for (let i = 1; i < n; i++) { const k = lp(raw[i][4], raw[i][5]); for (const c of [0, 1]) f[i][c] = f[i - 1][c] + (f[i][c] - f[i - 1][c]) * k; at[i] = at[i - 1] + Math.hypot(raw[i][0] - raw[i - 1][0], raw[i][1] - raw[i - 1][1]); }
      for (let i = n - 2; i >= 0; i--) { const k = lp(raw[i + 1][4], raw[i + 1][5]); for (const c of [0, 1]) f[i][c] = f[i + 1][c] + (f[i][c] - f[i + 1][c]) * k; }
      const o = raw.map((r, i) => { const dx = f[i][0] - r[0], dy = f[i][1] - r[1], q = 1 / (1 + (Math.hypot(dx, dy) / R) ** 3); return [r[0] + dx * q, r[1] + dy * q, r[2]]; });
      // inizio e fine tornano dove la penna ha toccato, spostando dolcemente la linea vicina
      const L = Math.min(2 * R + 4, at[n - 1] / 2) || 1, m = n - 1, A = [raw[0][0] - o[0][0], raw[0][1] - o[0][1]], B = [raw[m][0] - o[m][0], raw[m][1] - o[m][1]], ease = v => { v = clamp(1 - v / L, 0, 1); return v * v * (3 - 2 * v); };
      return o.map((q, i) => { const a = ease(at[i]), b = ease(at[m] - at[i]); return [q[0] + A[0] * a + B[0] * b, q[1] + A[1] * a + B[1] * b, q[2]]; });
    }
  };
}
/* Aggiunge un punto al tratto con lo spessore della penna. Restituisce false se è troppo vicino. */
function addPoint(st, x, y, pr, min) {
  const p = st.p, n = p.length, dx = x - p[n - 3], dy = y - p[n - 2], l = Math.hypot(dx, dy);
  if (l < min) return false;
  st.ln = (st.ln || 0) + l;
  let f = .5;
  if (st.n) {
    f = nibFactor(st, pr, dx, dy);
    if (st.n === 'brush') f *= Math.min(1, .25 + st.ln / (st.w * 1.6));
    if (n === 3) p[2] = f; else f = p[n - 1] * .6 + f * .4;
  }
  p.push(r2(x), r2(y), r2(f));
  return true;
}
function stabStroke(st, stab, min) {
  const pts = stab.path(), o = { ...st, ln: 0, p: [pts[0][0], pts[0][1], st.n ? 1 : .5] };
  for (const q of pts.slice(1)) addPoint(o, ...q, min);
  delete o.ln;
  return o;
}

/* Abbellimento del tratto: toglie il tremolio senza rimpicciolire le curve (filtro di Taubin)
   e lascia fermi gli angoli veri, così le lettere restano le tue. a va da 0 a 1. */
const r2 = v => Math.round(v * 50) / 50;
const lenOf = p => { let l = 0; for (let i = 3; i < p.length; i += 3) l += Math.hypot(p[i] - p[i - 3], p[i + 1] - p[i - 2]); return l; };
function smoothStroke(st, a) {
  const p = st.p, b = bounds(st), len = lenOf(p);
  if (a <= 0 || p.length < 15 || len < 6) return st;
  const d = clamp((.55 + .8 * a) * clamp(Math.max(b.y2 - b.y, (b.x2 - b.x) / 4) / 26, .7, 2.2), .45, 3), step = len / Math.max(5, Math.round(len / d));
  const X = [p[0]], Y = [p[1]], Q = [p[2]]; let acc = 0;
  for (let i = 3; i < p.length; i += 3) {
    const l = Math.hypot(p[i] - p[i - 3], p[i + 1] - p[i - 2]); let at = step - acc;
    for (; at <= l && l; at += step) { const t = at / l; X.push(p[i - 3] + (p[i] - p[i - 3]) * t); Y.push(p[i - 2] + (p[i + 1] - p[i - 2]) * t); Q.push(p[i - 1] + (p[i + 2] - p[i - 1]) * t); }
    acc = l - (at - step);
  }
  const e = p.length - 3;
  if (Math.hypot(X.at(-1) - p[e], Y.at(-1) - p[e + 1]) > step * .3) { X.push(p[e]); Y.push(p[e + 1]); Q.push(p[e + 2]); } else { X[X.length - 1] = p[e]; Y[Y.length - 1] = p[e + 1]; }
  const n = X.length, pin = new Uint8Array(n); pin[0] = pin[n - 1] = 1;
  const w = Math.max(2, Math.round(3.5 / step)), turn = new Float64Array(n);
  for (let i = w; i < n - w; i++) { const t = Math.atan2(Y[i + w] - Y[i], X[i + w] - X[i]) - Math.atan2(Y[i] - Y[i - w], X[i] - X[i - w]); turn[i] = Math.abs(Math.atan2(Math.sin(t), Math.cos(t))); }
  for (let i = w; i < n - w; i++) if (turn[i] > 1.5) { let mx = true; for (let j = i - w; j <= i + w; j++) if (turn[j] > turn[i]) mx = false; if (mx) pin[i] = 1; }
  const pass = (V, k) => { let prev = V[0]; for (let i = 1; i < n - 1; i++) { const c = V[i]; if (!pin[i]) V[i] = c + k * ((prev + V[i + 1]) / 2 - c); prev = c; } };
  for (let i = Math.round(4 + a * 36); i--;) { pass(X, .5); pass(Y, .5); pass(X, -.53); pass(Y, -.53); }
  pin.fill(0); for (let i = Math.round(2 + a * 10); i--;) pass(Q, .5);
  const out = [], every = Math.max(1, Math.floor(1.7 / step));
  for (let i = 0; i < n; i++) if (i % every === 0 || i === n - 1) out.push(r2(X[i]), r2(Y[i]), r2(Q[i]));
  return { ...st, p: out };
}
/* Chiusura del tratto: abbellimento, poi punta sfumata per pennello e stilografica */
function finishStroke(st, a) {
  const len = lenOf(st.p);
  if (len < 3) return { ...st, p: [st.p[0], st.p[1], 1] };
  const s = smoothStroke(st, a), L = Math.min(len * .4, st.n === 'brush' ? st.w * 2.6 : st.n === 'stilo' ? st.w * 1.1 : 0);
  if (!L) return s;
  const p = [...s.p]; let l = 0;
  for (let i = p.length - 3; i >= 0 && l < L; i -= 3) { p[i + 2] = r2(p[i + 2] * (.2 + .8 * l / L)); if (i) l += Math.hypot(p[i] - p[i - 3], p[i + 1] - p[i - 2]); }
  return { ...s, p };
}

/* Parole dritte: trova la linea di base di ogni parola, la raddrizza e la avvicina alla riga del foglio.
   Restituisce una Map id → tratto. Linee, frazioni e disegni vengono lasciati stare. */
function alignWriting(strokes, page, amt, ref = {}) {
  const out = new Map(); if (amt <= 0) return out;
  const all = strokes.filter(s => s.k === 'pen').map(s => { const b = bounds(s), len = lenOf(s.p), p = s.p, ch = Math.hypot(p[p.length - 3] - p[0], p[p.length - 2] - p[1]); return { s, b, w: b.x2 - b.x, h: b.y2 - b.y, len, line: s.sh || (ch > 34 && len / ch < 1.05) }; });
  const bars = all.filter(o => o.line || (o.w > 22 && o.h < o.w * .16)), body = all.filter(o => !bars.includes(o) && o.h <= 80 && o.w <= 460);
  const big = body.filter(o => o.h > 6).map(o => o.h).sort((a, b) => a - b);
  if (!big.length) return out;
  const H0 = big[big.length >> 1], words = [];
  for (const o of [...body].sort((a, b) => b.h - a.h)) {
    const near = g => { const gap = Math.max(g.x - o.b.x2, o.b.x - g.x2), ov = Math.min(g.y2, o.b.y2) - Math.max(g.y, o.b.y); return gap < H0 * .45 && (o.h < H0 * .45 ? ov > -H0 * .6 : ov > Math.min(o.h, g.y2 - g.y) * .35); };
    const hits = words.filter(near), g = hits[0] || { x: 1e9, y: 1e9, x2: -1e9, y2: -1e9, o: [] };
    if (!hits.length) words.push(g);
    const add = b => { g.x = Math.min(g.x, b.x); g.y = Math.min(g.y, b.y); g.x2 = Math.max(g.x2, b.x2); g.y2 = Math.max(g.y2, b.y2); };
    add(o.b); g.o.push(o);
    for (const m of hits.slice(1)) { add(m); g.o.push(...m.o); words.splice(words.indexOf(m), 1); }
  }
  const med = v => { v.sort((a, b) => a - b); return v[v.length >> 1]; };
  // punti d'appoggio: i minimi delle lettere, ignorando accenti e puntini
  const feet = g => {
    const H = g.y2 - g.y, pts = [];
    for (const { s: { p }, h } of g.o) {
      if (h < H * .25) continue;
      for (let i = 0; i < p.length; i += 3) {
        const y = p[i + 1]; if (y < g.y + H * .42) continue;
        let top = true, l1 = i === 0, l2 = i === p.length - 3;
        for (let j = i - 3; j >= 0 && top && !l1; j -= 3) { if (p[j + 1] >= y) top = false; else if (p[j + 1] < y - H * .12) l1 = true; }
        for (let j = i + 3; j < p.length && top && !l2; j += 3) { if (p[j + 1] > y) top = false; else if (p[j + 1] < y - H * .12) l2 = true; }
        if (top) pts.push([p[i], y]);
      }
    }
    return pts;
  };
  const slope = (pts, W) => { const q = []; for (let i = 0; i < pts.length; i++) for (let j = 0; j < i; j++) { const dx = pts[i][0] - pts[j][0]; if (Math.abs(dx) > W * .3) q.push((pts[i][1] - pts[j][1]) / dx); } const k = q.length ? med(q) : 0; return Math.abs(k) > .22 ? 0 : k; };
  // le parole vicine alla stessa altezza formano una riga e ricevono la stessa linea di base
  const rows = [];
  for (const g of words.sort((a, b) => a.x - b.x)) {
    g.H = g.y2 - g.y; g.pts = feet(g);
    if (g.H < 7 || g.H > 80) continue;
    // una barra con qualcosa sopra o sotto è una frazione, non una riga di testo
    if (bars.some(o => o.b.x < g.x2 && o.b.x2 > g.x && (Math.abs(o.b.y - g.y2) < g.H * .8 || Math.abs(o.b.y - g.y) < g.H * .8) && words.some(q => q !== g && q.x < o.b.x2 && q.x2 > o.b.x && (q.y > o.b.y) !== (g.y > o.b.y)))) continue;
    const r = rows.find(r => { const l = r.at(-1); return Math.min(l.y2, g.y2) - Math.max(l.y, g.y) > Math.min(l.H, g.H) * .4; });
    r ? r.push(g) : rows.push([g]);
  }
  for (const r of rows.sort((a, b) => a[0].y - b[0].y)) {
    const x0 = r[0].x, x1 = Math.max(...r.map(g => g.x2)), cx = (x0 + x1) / 2, H = med(r.map(g => g.H)), pts = r.flatMap(g => g.pts);
    if (!pts.length) continue;
    const k = x1 - x0 > H * 1.6 && pts.length > 3 ? slope(pts, x1 - x0) : 0, base = med(pts.map(q => q[1] - k * (q[0] - cx)));
    const G = 19.525, R = 31.24; let to = base;
    if (ref.y !== undefined && Math.abs(ref.y - (base + k * (x0 - cx))) < H * .55) to = ref.y; // continua la riga già sistemata
    else if (!page.bg && (page.paper === 'quad' || page.paper === 'punti')) to = Math.round(base / G) * G;
    else if (!page.bg && (page.paper === 'righe' || (page.paper === 'cornell' && cx > rules(page).cue))) { const t = rules(page).top; to = t + Math.round((base - t) / R) * R; }
    ref.y = to;
    for (const g of r) {
      const gx = (g.x + g.x2) / 2, line = base + k * (gx - cx), W = g.x2 - g.x;
      let gk = W > g.H * 1.6 && g.pts.length > 3 ? slope(g.pts, W) : k, gb = g.pts.length ? med(g.pts.map(q => q[1] - gk * (q[0] - gx))) : line;
      if (g.pts.length < 3 || Math.abs(gb - line) > H * .25) { gb = line; gk = k; } // poche lettere o gambe lunghe: segue la riga
      const dy = clamp(to - gb, -H * .8, H * .8) * amt, sk = gk * amt;
      if (Math.abs(dy) + Math.abs(sk) * W / 2 < .3) continue;
      for (const { s } of g.o) out.set(s.id, { ...s, p: s.p.map((v, i) => i % 3 === 1 ? r2(v + dy - sk * (s.p[i - 1] - gx)) : v) });
    }
  }
  return out;
}

/* Tieni ferma la penna a fine tratto: linea, rettangolo o ellisse regolari */
function snapShape(st) {
  const p = st.p, n = p.length / 3;
  if (n < 6) return null;
  const b = bounds(st), w = b.x2 - b.x, h = b.y2 - b.y, diag = Math.hypot(w, h);
  if (diag < 24) return null;
  const x0 = p[0], y0 = p[1], x1 = p[p.length - 3], y1 = p[p.length - 2], gap = Math.hypot(x1 - x0, y1 - y0);
  const pts = [], add = (ax, ay, bx, by) => { const m = Math.max(2, Math.ceil(Math.hypot(bx - ax, by - ay) / 8)); for (let i = 0; i <= m; i++) pts.push(ax + (bx - ax) * i / m, ay + (by - ay) * i / m, .5); };
  let dev = 0;
  for (let i = 0; i < p.length; i += 3) dev = Math.max(dev, segDist(p[i], p[i + 1], x0, y0, x1, y1));
  if (gap > diag * .7 && dev < gap * .12) {
    let ex = x1, ey = y1;
    if (Math.abs(y1 - y0) < gap * .06) ey = y0; else if (Math.abs(x1 - x0) < gap * .06) ex = x0;
    add(x0, y0, ex, ey);
  } else if (gap < diag * .3 && w > 12 && h > 12) {
    const cx = b.x + w / 2, cy = b.y + h / 2; let e = 0, r = 0;
    for (let i = 0; i < p.length; i += 3) {
      const u = (p[i] - cx) / (w / 2), v = (p[i + 1] - cy) / (h / 2);
      e += Math.abs(Math.hypot(u, v) - 1); r += Math.abs(Math.max(Math.abs(u), Math.abs(v)) - 1);
    }
    if (Math.min(e, r) / n > .17) return null;
    if (r < e) { add(b.x, b.y, b.x2, b.y); add(b.x2, b.y, b.x2, b.y2); add(b.x2, b.y2, b.x, b.y2); add(b.x, b.y2, b.x, b.y); }
    else for (let i = 0; i <= 72; i++) pts.push(cx + w / 2 * Math.cos(i * Math.PI / 36), cy + h / 2 * Math.sin(i * Math.PI / 36), .5);
  } else return null;
  return { ...st, p: pts };
}

/* PDF minimo: una immagine JPEG per pagina */
async function buildPdf(pages, onPage) {
  const enc = new TextEncoder(), parts = [], off = []; let len = 0;
  const put = d => { const u = typeof d === 'string' ? enc.encode(d) : d; parts.push(u); len += u.length; };
  const obj = (n, d) => { off[n] = len; put(`${n} 0 obj\n${d}\nendobj\n`); };
  put('%PDF-1.4\n');
  const kids = [];
  for (const [i, pg] of pages.entries()) {
    onPage?.(i + 1);
    const c = await composite(pg, clamp(Math.sqrt(9e6 / (wOf(pg) * pg.h)), 1, 2), false), blob = await new Promise(r => c.toBlob(r, 'image/jpeg', .88));
    const jpg = new Uint8Array(await blob.arrayBuffer()), w = +(595.28 * wOf(pg) / PW).toFixed(2), h = +(595.28 * pg.h / PW).toFixed(2), a = 3 + i * 3;
    kids.push(`${a} 0 R`);
    obj(a, `<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${w} ${h}]/Resources<</XObject<</I ${a + 2} 0 R>>>>/Contents ${a + 1} 0 R>>`);
    const s = `q ${w} 0 0 ${h} 0 0 cm /I Do Q`;
    obj(a + 1, `<</Length ${s.length}>>stream\n${s}\nendstream`);
    off[a + 2] = len;
    put(`${a + 2} 0 obj\n<</Type/XObject/Subtype/Image/Width ${c.width}/Height ${c.height}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ${jpg.length}>>stream\n`);
    put(jpg); put('\nendstream\nendobj\n');
    c.width = 0;
  }
  obj(1, '<</Type/Catalog/Pages 2 0 R>>');
  obj(2, `<</Type/Pages/Count ${kids.length}/Kids[${kids.join(' ')}]>>`);
  const x = len, n = off.length;
  put(`xref\n0 ${n}\n0000000000 65535 f \n` + off.slice(1).map(o => String(o).padStart(10, '0') + ' 00000 n \n').join('') + `trailer<</Size ${n}/Root 1 0 R>>\nstartxref\n${x}\n%%EOF`);
  return new Blob(parts, { type: 'application/pdf' });
}
