'use strict';
/* Studio: indice della nota, carte create dagli appunti, correzione delle risposte scritte, piano di ripasso.
   Tutto avviene sul dispositivo: nessun testo viene inviato in rete. */

/* ---------- Testo ---------- */
const plain = s => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const STOP = new Set(('a ad al allo alla ai agli alle all da dal dallo dalla dai dagli dalle dall di del dello della dei degli delle dell in nel nello nella nei negli nelle nell su sul sullo sulla sui sugli sulle sull con col per tra fra il lo la i gli le l un uno una e ed o od ma se che chi cui non come dove quando quale quali quanto piu meno molto poco anche ancora gia solo sempre mai si ci vi ne mi ti sono e era erano essere stato stata stati state ha hanno ho avere questo questa questi queste quello quella quelli quelle suo sua suoi sue loro cio cosi poi quindi infatti perche mentre dopo prima ogni tutto tutta tutti tutte altro altra altri altre viene vengono puo possono fa fanno sotto sopra verso circa cioe ecc attraverso tramite mediante esempio es forma modo parte tipo').split(' '));
const stem = w => /\d/.test(w) || w.length < 5 ? w : w.replace(/mente$/, '').replace(/(zione|zioni)$/, 'z').replace(/h?[aeiou]{1,2}$/, '');
const words = s => plain(s).split(' ').filter(w => w && !STOP.has(w) && (w.length > 1 || /\d/.test(w)));
function lev1(a, b) { // al massimo un errore di battitura
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0; while (i < a.length && a[i] === b[i]) i++;
  if (a.slice(i + 1) === b.slice(i + 1) || a.slice(i) === b.slice(i + 1) || a.slice(i + 1) === b.slice(i)) return true;
  return a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2);
}
function same(a, b) {
  if (a === b) return true;
  if (/\d/.test(a + b)) return false;
  const x = stem(a), y = stem(b), n = Math.min(x.length, y.length), m = Math.max(x.length, y.length);
  if (x === y) return true;
  let k = 0; while (k < n && x[k] === y[k]) k++;
  return n >= 5 && (k >= Math.max(5, m * .72) || (n >= 6 && lev1(x, y)));
}
const sigOf = s => { let h = 5381; for (const c of plain(s)) h = (h * 33 ^ c.charCodeAt(0)) >>> 0; return h.toString(36); };
const ilDi = t => { const d = dateIt(t); return (/^(8|11) /.test(d) ? 'l\'' : 'il ') + d; };
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);

/* ---------- Domande dal testo ---------- */
const VERBS = 'produce producono contiene contengono custodisce custodiscono costruisce costruiscono trasporta trasportano permette permettono causa causano provoca provocano regola regolano trasforma trasformano libera liberano assorbe assorbono protegge proteggono controlla controllano collega collegano studia studiano descrive descrivono misura misurano comprende comprendono genera generano sintetizza sintetizzano stabilisce stabiliscono afferma affermano sostiene sostengono prevede prevedono garantisce garantiscono favorisce favoriscono impedisce impediscono determina determinano include includono richiede richiedono trasmette trasmettono riceve ricevono conserva conservano elimina eliminano filtra filtrano immagazzina immagazzinano indica indicano rappresenta rappresentano significa significano converte convertono catalizza catalizzano scoprì inventò scrisse fondò dimostrò introdusse'.split(' ').join('|');
const RX = new RegExp(`^(.{2,90}?)\\s+(è|sono|consiste in|consistono in|${VERBS})\\s+(.{3,})$`, 'i');
const BAD = new Set('questo questa questi queste quello quella cio non che quando se dove come perche in nel nella nei nelle con per da dal dalla a al alla ma e o inoltre infatti quindi poi si ci lo stesso esempio nota prova attenzione ecco tra fra su sul sulla anche ogni qui oggi'.split(' '));
const TAIL = new Set('a al alla di del della dei delle un uno una il lo la i gli le con per sotto in nel nella da che non si ne ci e o'.split(' '));
const lowArt = s => { const m = s.match(/^(il|lo|la|i|gli|le|un|uno|una)\s|^(l|un)['’]/i); return m ? m[0].toLowerCase() + s.slice(m[0].length) : s; };

function askFrom(raw) {
  const s = raw.replace(/\s*\([^)]*\)/g, '').replace(/\s+/g, ' ').replace(/[.;:!]+$/, '').trim();
  const lab = raw.match(/^([^:.]{3,48}):\s+(.{12,})$/);
  if (lab) { const l = lab[1].trim(); if (l.split(' ').length <= 5 && !BAD.has(plain(l).split(' ')[0])) return { q: `Definisci "${l}".`, a: cap(lab[2].replace(/[.;]+$/, '')), t: 'def' }; }
  const w0 = plain(s).split(' ')[0], why = s.match(/^(.{12,110}?),?\s+perché\s+(.{8,})$/i);
  if (why && !BAD.has(w0)) return { q: `Perché ${lowArt(why[1])}?`, a: 'Perché ' + why[2], t: 'why' };
  const m = s.match(RX);
  if (!m || BAD.has(w0) || /[,;:]/.test(m[1]) || m[1].split(' ').length > 6 || TAIL.has(plain(m[1]).split(' ').at(-1))) return null;
  const subj = lowArt(m[1]), v = m[2].toLowerCase(), a = m[3];
  if (v === 'è' || v === 'sono') {
    if (!/^(un|uno|una|il|lo|la|i|gli|le|quel|quella|quello|quelli|quelle|ciò|tutti|tutte|organuli|sostanze|cellule|strutture|molecole|processi|composti|insiemi)\s|^(un|l|quell)['’]|^(?!(vero|chiaro|noto|possibile|necessario|probabile|importante)\s)\S+(\s\S+)?\s+che\s/i.test(a) || a.split(' ').length < 3) return null;
    return { q: v === 'è' ? `Che cos'è ${subj}?` : `Che cosa sono ${subj}?`, a: cap(a), t: 'def' };
  }
  if (v.startsWith('consist')) return { q: `In che cosa ${v.split(' ')[0]} ${subj}?`, a: cap('in ' + a), t: 'def' };
  return { q: `Che cosa ${v} ${subj}?`, a: cap(a), t: 'fact' };
}

/* Frasi di una pagina, senza titoli e senza righe spezzate a metà */
function sentences(p) {
  const out = [], push = (t, pdf) => {
    for (let s of t.replace(/([.!?;])\s+(?=[A-ZÀ-Ý0-9"“«])/g, (m, c, i, all) => /(^|\s)([a-z]{1,3}|[a-z]\.[a-z])$/i.test(all.slice(Math.max(0, i - 5), i)) && !/\s(io|re|tre|due|sei|via|blu|gas|dna|rna|atp)$/i.test(all.slice(Math.max(0, i - 5), i)) ? m : c + '\u0001').split('\u0001')) {
      s = s.replace(/^([\s•▪◦●*–—-]|\d{1,2}[.)]\s)+/, '').replace(/\s+/g, ' ').trim();
      if (s.length >= 14 && s.length <= 260 && s.split(' ').length >= 3 && !/\?$/.test(s) && !/^(nota|prova|esempio|attenzione)\b/i.test(s) && (!pdf || /[a-zà-ù]/.test(s))) out.push(s);
    }
  };
  for (const i of p.items.filter(i => i.k === 'text' && i.s < 34).sort((a, b) => a.y - b.y)) for (const l of i.text.replace(/-\n(?=[a-zà-ù])/g, '').replace(/\n(?=[a-zà-ù(])/g, ' ').split('\n')) push(l);
  if (p.txt) for (const l of p.txt.replace(/-\s(?=[a-zà-ù])/g, '').split(/[•▪◦●]/)) push(l, true);
  return out;
}

/* Quando la frase non ha una forma riconoscibile si copre la parola più importante */
function cloze(s, freq) {
  const y = s.match(/(?:^|\s)(1\d{3}|20\d{2})(?=[\s,.;)]|$)/);
  if (y) return { q: 'In che anno? ' + s.replace(y[1], '_____'), a: y[1], t: 'year' };
  if (s.split(' ').length < 6) return null;
  let best = null, bs = 0;
  s.split(' ').forEach((w, i) => {
    const c = w.replace(/^[^\p{L}\d]+|[^\p{L}\d]+$/gu, ''), k = plain(c); if (!k || k.includes(' ') || STOP.has(k) || c.length < 3) return;
    const acr = /^[A-Z]{2,}\d*$/.test(c), sc = (acr ? 5 : i && /^[A-ZÀ-Ý]/.test(c) ? 4 : 0) + Math.min(3, (freq.get(stem(k)) || 1) - 1) * 1.6 + (k.length > 8 ? 1 : 0);
    if ((acr || c.length > 4) && sc > bs) { bs = sc; best = c; }
  });
  return bs >= 2.5 ? { q: 'Completa: ' + s.replace(best, '_____'), a: best, t: 'word' } : null;
}

/* ---------- Domande da evidenziazioni e strisce: valgono anche per la scrittura a mano ---------- */
const textRect = i => ({ x: i.x, y: i.y, w: Math.min(i.w, Math.max(...i.text.split('\n').map(l => l.length)) * i.s * .46), h: i.s * 1.25 * Math.max(i.text.split('\n').length, Math.ceil(i.text.length * i.s * .42 / i.w)) });
function around(p, b, gy) {
  const y = Math.max(0, b.y - gy), y2 = Math.min(p.h, b.y + b.h + gy); let x = b.x - 60, x2 = b.x + b.w + 60;
  const grow = r => { if (r.y < y2 && r.y + r.h > y) { x = Math.min(x, r.x - 14); x2 = Math.max(x2, r.x + r.w + 14); } };
  if (p.bg) { x = 0; x2 = wOf(p); }
  p.strokes.forEach(s => { const q = bounds(s); grow({ x: q.x, y: q.y, w: q.x2 - q.x, h: q.y2 - q.y }); }); p.items.forEach(i => grow(i.k === 'text' ? textRect(i) : i));
  x = clamp(x, 0, wOf(p)); x2 = clamp(x2, 0, wOf(p));
  return { x, y, w: x2 - x, h: y2 - y };
}
function covered(p, hides, box) { // domanda: parte coperta. risposta: la stessa parte scoperta
  const others = p.items.filter(i => i.k !== 'tape' || !hides.some(h => h.id === i.id)), tape = hides.map(h => ({ id: 'q', k: 'tape', open: false, x: h.x, y: h.y, w: h.w, h: h.h }));
  return async () => ({ qi: await crop({ ...p, items: [...others.filter(i => i.k !== 'tape'), ...others.filter(i => i.k === 'tape').map(i => ({ ...i, open: false })), ...tape] }, box, true, hides[0]), ai: await crop({ ...p, items: others.filter(i => i.k !== 'tape') }, box, false) });
}
/* Com'è fatta la pagina: righe, disegni, titoli. Non serve leggere le parole, bastano posizione, altezza e stile. */
const mid = l => [...l].sort((a, b) => a - b)[(l.length - 1) >> 1] || 0;
const cross = (a, b, a2, b2) => Math.min(a2, b2) - Math.max(a, b);
const near = (l, r, d) => l.some(q => cross(q.x - d, r.x, q.x2 + d, r.x2) > 0 && cross(q.y - d, r.y, q.y2 + d, r.y2) > 0);
const pdfRows = new Map();
async function pdfBoxes(p) { // posizione delle parole nei PDF che contengono testo
  if (!pdfRows.has(p.id)) pdfRows.set(p.id, (async () => {
    const pg = await (await pdfDoc(p.bg.a)).getPage(p.bg.n), v = pg.getViewport({ scale: 1 }), k = wOf(p) / v.width;
    return (await pg.getTextContent()).items.filter(i => i.str.trim()).map(i => { const [x, y] = v.convertToViewportPoint(i.transform[4], i.transform[5]), h = Math.hypot(i.transform[2], i.transform[3]) * k; return { x: x * k, y: y * k - h * .8, x2: (x + i.width) * k, y2: y * k + h * .2, h, c: i.fontName, t: i.str }; });
  })().catch(() => []));
  return pdfRows.get(p.id);
}
function toRows(l, H, gap, src) {
  const rows = [], out = [];
  for (const b of l.map(b => ({ ...b, cy: (b.y + b.y2) / 2 })).sort((a, b) => a.cy - b.cy)) { const r = rows.at(-1); if (r && b.cy - r.m < H) { r.l.push(b); r.m += (b.cy - r.m) / r.l.length; } else rows.push({ m: b.cy, l: [b] }); }
  for (const r of rows) {
    let c = null;
    for (const b of r.l.sort((a, b) => a.x - b.x)) { if (c && b.x - c.x2 < gap) { c.l.push(b); c.x2 = Math.max(c.x2, b.x2); } else out.push(c = { x: b.x, x2: b.x2, l: [b], src }); }
  }
  return out.map(c => { const w = {}; c.l.forEach(b => w[b.c] = (w[b.c] || 0) + b.x2 - b.x + 1); return { ...c, y: Math.min(...c.l.map(b => b.y)), y2: Math.max(...c.l.map(b => b.y2)), h: mid(c.l.map(b => b.h ?? b.y2 - b.y)), c: Object.entries(w).sort((a, b) => b[1] - a[1])[0][0], t: c.l[0].t === undefined ? '' : c.l.map(b => b.t).join(' ').replace(/\s+/g, ' ').trim() }; }).filter(c => c.x2 - c.x > 24);
}
let mctx;
async function pageMap(p, hides) {
  const pens = p.strokes.filter(s => s.k !== 'hi').map(s => ({ ...bounds(s), c: s.c })), H = b => b.y2 - b.y, W = b => b.x2 - b.x;
  const draw = [...pens.filter(b => H(b) >= 90 && W(b) >= 50), ...p.items.filter(i => i.k === 'img').map(i => ({ x: i.x, y: i.y, x2: i.x + i.w, y2: i.y + i.h }))];
  const flat = pens.filter(b => H(b) < 18 && W(b) >= 80), inside = b => draw.some(d => (b.x + b.x2) / 2 > d.x && (b.x + b.x2) / 2 < d.x2 && (b.y + b.y2) / 2 > d.y && (b.y + b.y2) / 2 < d.y2);
  const hand = pens.filter(b => H(b) < 90 && !flat.includes(b) && !inside(b)), hh = mid(hand.filter(b => H(b) > 6).map(H)) || 16;
  mctx ||= document.createElement('canvas').getContext('2d');
  const typed = p.items.filter(i => i.k === 'text' && i.text.trim()).flatMap(i => { mctx.font = `${i.s}px ${HAND}`; return wrapText(mctx, i.text, i.w).map((t, k) => ({ x: i.x, y: i.y + k * i.s * 1.25, x2: i.x + mctx.measureText(t.trimEnd()).width, y2: i.y + k * i.s * 1.25 + i.s * 1.1, h: i.s, c: i.c, t: t.trim() })).filter(b => b.t); });
  const pdf = p.bg ? await pdfBoxes(p) : [], ph = mid(pdf.map(b => b.h));
  const rows = [...toRows(hand, Math.max(15, hh * .95), Math.max(70, hh * 3), 'hand'), ...toRows(typed, 9, 60, 'text'), ...toRows(pdf, ph * .6, ph * 2.2, 'pdf')].sort((a, b) => a.y - b.y);
  const cy = r => (r.y + r.y2) / 2, left = Math.min(...rows.map(r => r.x)), right = Math.max(...rows.map(r => r.x2)), wide = right - left;
  for (const r of rows) { // quanto della riga è evidenziato o coperto
    const iv = hides.filter(q => cross(q.y, r.y, q.y + q.h, r.y2) > Math.min(q.h, r.y2 - r.y) * .45).map(q => [Math.max(q.x, r.x), Math.min(q.x + q.w, r.x2)]).filter(v => v[1] > v[0]).sort((a, b) => a[0] - b[0]); let at = r.x, n = 0;
    for (const [a, b] of iv) if (b > at) { n += b - Math.max(a, at); at = b; }
    r.cov = n / (r.x2 - r.x);
  }
  const steps = rows.slice(1).map((r, i) => cy(r) - cy(rows[i])).filter(d => d > 8);
  const titles = rows.filter((r, i) => {
    const kin = rows.filter(q => q.src === r.src), h = mid(kin.map(q => q.h)), pitch = Math.max(mid(steps) || 0, r.h * 1.2), col = {}; kin.forEach(q => col[q.c] = (col[q.c] || 0) + q.x2 - q.x);
    const up = rows.filter(q => cy(q) < cy(r) - r.h * .5 && cross(q.x, r.x, q.x2, r.x2) > -40).at(-1), down = rows.some(q => cy(q) > cy(r) + r.h * .5 && cy(q) - cy(r) < pitch * 4 && cross(q.x, r.x - 40, q.x2, r.x2 + 40) > 0) || draw.some(d => d.y2 > r.y2 + 60 && d.y - r.y2 < 160);
    const big = r.h >= h * 1.28, under = flat.some(f => f.y > r.y2 - Math.max(14, r.h * .6) && f.y < r.y2 + 26 && cross(f.x, r.x, f.x2, r.x2) > (r.x2 - r.x) * .6 && f.x2 - f.x < (r.x2 - r.x) * 1.7), first = !i;
    if (!down || (near(draw, r, 110) && !big && !under && !first)) return false;
    return 2 * big + 2 * under + first + (r.x2 - r.x < wide * .62) + (r.cov > .75) + (!first && !!up && cy(r) - cy(up) > pitch * 1.45) + (r.c !== Object.entries(col).sort((a, b) => b[1] - a[1])[0][0]) - (/[.,;]$/.test(r.t) ? 2 : 0) - 2 * (r.t.split(' ').length > 10) >= 3;
  });
  const all = [...pens, ...rows, ...draw];
  return { rows, draw, titles, end: Math.min(p.h, Math.max(0, ...all.map(b => b.y2))), all };
}
const DULL = /^(da ricordare|ricorda|nota|note|appunti|esempi?o?|introduzione|indice|importante|attenzione|definizion[ei]|compiti|sommario|riassunto|bibliografia|pagina \d+|lezione( \d+)?|capitolo \d+)$/;

/* Che domanda fare per ogni parte evidenziata o coperta:
   una parola dentro una riga si nasconde; un titolo diventa "spiega l'argomento"; una riga intera va con il suo titolo; il resto si salta. */
async function marks(p) {
  const out = [], drop = [], gs = [], pens = p.strokes.filter(s => s.k !== 'hi').map(bounds), txt = p.items.filter(i => i.k === 'text').map(textRect);
  for (const s of p.strokes.filter(s => s.k === 'hi')) {
    const b = bounds(s), h = s.w / 2, r = s.hn === 'sott' ? { x: b.x - 2, y: b.y - 30, w: b.x2 - b.x + 4, h: b.y2 - b.y + 31 } : { x: b.x - h, y: b.y - h - 3, w: b.x2 - b.x + h * 2, h: b.y2 - b.y + h * 2 + 6 };
    if (r.w < 24 || r.h > 120) continue;
    const over = q => { const x = q.x, y = q.y, x2 = q.x2 ?? q.x + q.w, y2 = q.y2 ?? q.y + q.h; return x < r.x + r.w && x2 > r.x && y < r.y + r.h && y2 > r.y; };
    if (!p.bg && !pens.some(over) && !txt.some(over)) continue;
    for (const q of pens) if (q.y2 - q.y < 90 && over(q) && (q.y + q.y2) / 2 > r.y && (q.y + q.y2) / 2 < r.y + r.h && (q.x + q.x2) / 2 > r.x && (q.x + q.x2) / 2 < r.x + r.w) { const x2 = Math.max(r.x + r.w, q.x2 + 3), y2 = Math.max(r.y + r.h, q.y2 + 3); r.x = Math.min(r.x, q.x - 3); r.y = Math.min(r.y, q.y - 3); r.w = x2 - r.x; r.h = y2 - r.y; } // copre le lettere intere
    const g = gs.find(g => g.some(o => Math.abs(o.y - r.y) < 60 && o.x < r.x + r.w + 12 && r.x < o.x + o.w + 12)); g ? g.push(r) : gs.push([r]);
  }
  const hiGroup = g => {
    const x = Math.min(...g.map(r => r.x)), y = Math.min(...g.map(r => r.y)), u = { x, y, w: Math.max(...g.map(r => r.x + r.w)) - x, h: Math.max(...g.map(r => r.y + r.h)) - y };
    return { l: g, u, sig: sigOf(`${p.id} h ${Math.round(u.x / 12)} ${Math.round(u.y / 12)}`) };
  };
  const G = [...p.items.filter(i => i.k === 'tape').map(t => ({ tape: 1, l: [t], u: t, sig: sigOf(p.id + ' t ' + t.id) })), ...gs.map(hiGroup)];
  const L = await pageMap(p, G.flatMap(g => g.l)), topics = new Map(), ask = (t, sig) => { if (!topics.has(t)) topics.set(t, []); if (sig) topics.get(t).push(sig); };
  const ends = t => Math.min(L.end + 14, ...L.titles.filter(q => q.y > t.y2 - 4).map(q => q.y - 6)), above = y => L.titles.filter(t => t.y2 < y + 14 && ends(t) > y).at(-1);
  for (const g of G) {
    const b = { x: g.u.x, y: g.u.y, x2: g.u.x + g.u.w, y2: g.u.y + g.u.h }, on = L.rows.filter(r => g.l.some(q => cross(q.y, r.y, q.y + q.h, r.y2) > Math.min(q.h, r.y2 - r.y) * .45 && cross(q.x, r.x, q.x + q.w, r.x2) > Math.min(24, (r.x2 - r.x) * .3)));
    const t = on.find(r => L.titles.includes(r)), label = near(L.draw, b, g.tape ? 140 : 60), whole = on.length && on.every(r => r.cov > .8 || (r.x2 - r.x) * (1 - r.cov) < 40);
    if (t) { // il titolo a parte, le parole evidenziate nelle righe sotto restano domande loro
      ask(t, g.sig); const rest = g.l.filter(q => !on.some(r => L.titles.includes(r) && cross(q.y, r.y, q.y + q.h, r.y2) > Math.min(q.h, r.y2 - r.y) * .45)); if (rest.length) G.push(hiGroup(rest)); continue;
    }
    if (whole && !label) { const up = above(g.u.y); if (up) { ask(up, g.sig); continue; } if (!g.tape) { drop.push(g.sig); continue; } }
    out.push({ sig: g.sig, q: g.tape ? 'Che cosa c\'è sotto la striscia con il punto di domanda?' : 'Quale parola o frase manca?', a: '', t: 'img', page: p.id, y: g.u.y, img: covered(p, g.l, around(p, g.u, g.tape ? 130 : 46)) });
  }
  for (const t of L.titles) if (t.src === 'hand' && !out.some(c => c.y > t.y && c.y < ends(t))) ask(t);
  for (const [t, was] of topics) {
    const e = ends(t), body = L.all.filter(b => b.y2 > t.y2 + 6 && b.y < e && (b.y + b.y2) / 2 > t.y2), name = t.t.replace(/[\s:.–-]+$/, '');
    if (!body.length || DULL.test(plain(name)) || (e - t.y2 < 24)) { drop.push(...was); continue; }
    const x = Math.max(0, Math.min(t.x, ...body.map(b => b.x)) - 22), x2 = Math.min(wOf(p), Math.max(t.x2, ...body.map(b => b.x2)) + 22), y = Math.max(0, t.y - 14);
    const clean = { ...p, items: p.items.filter(i => i.k !== 'tape') }, head = { x: Math.max(0, t.x - 20), y, w: Math.min(wOf(p), t.x2 + 20) - Math.max(0, t.x - 20), h: t.y2 + 16 - y };
    out.push({ sig: sigOf(`${p.id} s ${Math.round(t.x / 12)} ${Math.round(t.y / 12)}`), was, q: name ? `Spiega con parole tue: ${name}` : 'Spiega questo argomento con parole tue.', a: '', t: 'topic', page: p.id, y: t.y, img: async () => ({ qi: name ? null : await crop(clean, head, false), ai: await crop(clean, { x, y, w: x2 - x, h: e - y }, false) }) });
  }
  out.sort((a, b) => a.y - b.y); out.drop = drop; return out;
}
/* Rivede una volta le carte create con le vecchie regole: i titoli coperti diventano argomenti, quelle senza risposta possibile si tolgono */
async function fixCards() {
  if (pref.get('fix10', false)) return;
  const old = S.cards.filter(c => c.auto && c.t === 'img' && c.sig && c.note), undo = [], added = []; let conv = 0, gone = 0;
  for (const n of S.notes.filter(n => old.some(c => c.note === n.id))) for (const p of await pagesOf(n)) {
    const mine = old.filter(c => c.page === p.id); if (!mine.length) continue;
    const ms = await marks(p);
    for (const m of ms.filter(m => m.was?.some(s => mine.some(c => c.sig === s)))) {
      const cs = mine.filter(c => m.was.includes(c.sig)), k = { id: uid(), nb: n.nb, note: n.id, page: p.id, q: m.q, a: '', t: 'topic', sig: m.sig, auto: 1, reps: 0, ivl: 0, ease: 2.5, due: Date.now(), ...await m.img() };
      undo.push(...cs); added.push(k); conv++;
    }
    const bad = mine.filter(c => ms.drop.includes(c.sig)); undo.push(...bad); gone += bad.length;
  }
  const swap = async (rm, add) => { const ids = new Set(rm.map(c => c.id)); S.cards = [...S.cards.filter(c => !ids.has(c.id)), ...add]; for (const c of add) await DB.put('cards', c); for (const c of rm) await DB.del('cards', c.id); if (!E.note) home(); };
  if (undo.length) { await swap(undo, added); toast(`Ripasso sistemato: ${[conv && plural(conv, 'titolo ora chiede l\'argomento', 'titoli ora chiedono l\'argomento'), gone && plural(gone, 'carta inutile tolta', 'carte inutili tolte')].filter(Boolean).join(', ')}.`, ['Annulla', () => swap(added, undo)], 12000); }
  pref.set('fix10', true);
}
/* Toglie una carta e, se l'aveva creata l'app, non la ripropone più */
async function dropCard(c, back) {
  const n = c.sig && S.notes.find(n => n.id === c.note), { again, ...z } = c; S.cards = S.cards.filter(x => x.id !== c.id); await DB.del('cards', c.id);
  if (n && !(n.noq || []).includes(c.sig)) { n.noq = [...(n.noq || []), c.sig]; await DB.put('notes', n); }
  toast('Carta eliminata.', ['Annulla', async () => { S.cards.push(z); await DB.put('cards', z); if (n) { n.noq = n.noq.filter(s => s !== c.sig); await DB.put('notes', n); } if (back) back(z); else if (!E.note) home(); }]);
}

async function pagesOf(n) {
  if (E.note?.id === n.id) { commitText(); return n.pages.map(id => E.pages.get(id)).filter(Boolean); }
  const m = new Map((await DB.of('pages', n.id)).map(p => [p.id, p])); return n.pages.map(id => m.get(id)).filter(Boolean);
}
/* Tutte le domande nuove che si possono ricavare da una nota */
async function analyse(n) {
  const ps = await pagesOf(n), freq = new Map(), sen = ps.map(sentences), seen = new Set(n.noq || []), out = [];
  for (const c of S.cards) if (c.note === n.id || c.nb === n.nb) { if (c.sig) seen.add(c.sig); if (c.q) seen.add(sigOf(c.q)); }
  sen.flat().forEach(s => new Set(words(s).map(stem)).forEach(w => freq.set(w, (freq.get(w) || 0) + 1)));
  let hand = 0;
  for (const [i, p] of ps.entries()) {
    const add = c => { if (seen.has(c.sig)) return false; seen.add(c.sig); out.push({ note: n, page: p.id, ...c }); return true; };
    let k = 0;
    for (const s of sen[i]) { if (k >= 12) break; const c = askFrom(s) || cloze(s, freq); if (c && c.a && add({ ...c, sig: sigOf(c.q) })) k++; }
    (await marks(p)).slice(0, 16).forEach(add);
    if (p.strokes.filter(s => s.k !== 'hi').length > 12) hand++;
  }
  return { out: out.slice(0, 80), hand, pages: ps };
}
async function offerCards(n) { // dopo aver chiuso una nota modificata
  try { const { out } = await analyse(n); if (E.note || n.trash || out.length < 3 || n.qn === out.length) return; n.qn = out.length; await DB.put('notes', n); toast(`Ho trovato ${out.length} domande in questa nota.`, ['Vedi', () => genCards([n])]); } catch { }
}

/* ---------- Creazione ---------- */
async function saveCards(list) {
  const nbs = new Set();
  for (const c of list) { const k = { id: uid(), reps: 0, ivl: 0, ease: 2.5, due: Date.now(), auto: 1, ...c }; S.cards.push(k); await DB.put('cards', k); nbs.add(k.nb); }
  for (const id of nbs) await replan(id);
}
async function genCards(notes) {
  toast('Leggo gli appunti…', null, 1500);
  const R = []; for (const n of notes) R.push(await analyse(n));
  const list = R.flatMap(r => r.out).slice(0, 80), hand = R.reduce((a, r) => a + r.hand, 0), one = notes.length === 1 && notes[0];
  let im = 0; for (const c of list) if (c.img && im < 40) { im++; try { Object.assign(c, await c.img()); } catch { } }
  const ok = list.filter(c => c.a || c.ai);
  const help = one ? `<div class="hint"><p>${hand ? `${hand === 1 ? 'Una pagina è scritta' : hand + ' pagine sono scritte'} a mano. L'app non legge la calligrafia: riconosce titoli e parole evidenziate. Per domande vere sul contenuto, fatti aiutare da un assistente.` : 'Vuoi domande più ragionate?'}</p><button type="button" class="btn" data-v="ai">${icon('magic')}Usa un assistente</button></div>` : '';
  if (!ok.length) {
    const v = await dialog('Nessuna domanda nuova', `<p>Per avere domande automatiche: evidenzia le parole importanti, coprile con "Copri", oppure scrivi definizioni con "Testo" (per esempio "L'osmosi è il passaggio di acqua…").</p>${help}`, [{ t: 'Ho capito', v: '', pri: 1 }]);
    if (v === 'ai') askHelper(one); return;
  }
  const v = await dialog(ok.length === 1 ? '1 domanda trovata' : ok.length + ' domande trovate', `<p>Togli la spunta a quelle che non ti servono: non verranno riproposte.</p><div class="gens">${ok.map((c, i) => `<label class="gen"><input type="checkbox" data-i="${i}" checked><span><b>${esc(c.q)}</b>${c.a ? `<small>${esc(c.a)}</small>` : ''}${c.qi ? `<img src="${c.qi}" alt="Ritaglio degli appunti">` : ''}</span></label>`).join('')}</div>${help}`,
    [{ t: 'Aggiungi al ripasso', v: 'ok', pri: 1 }], d => d.classList.add('wide'));
  if (v === 'ai') return askHelper(one);
  if (v !== 'ok') return;
  const on = new Set($$('.gen input', $('#dlg')).filter(x => x.checked).map(x => +x.dataset.i));
  for (const n of notes) { const no = ok.filter((c, i) => c.note === n && !on.has(i)).map(c => c.sig); if (no.length) { n.noq = [...new Set([...(n.noq || []), ...no])]; await DB.put('notes', n); } }
  await saveCards(ok.filter((_, i) => on.has(i)).map(c => ({ nb: c.note.nb, note: c.note.id, page: c.page, q: c.q, a: c.a, t: c.t, sig: c.sig, qi: c.qi || null, ai: c.ai || null })));
  toast(on.size ? `${plural(on.size, 'carta aggiunta', 'carte aggiunte')} al ripasso.` : 'Nessuna carta aggiunta.');
  if (!E.note) home();
}
async function pickNotes() {
  const ns = S.notes.filter(n => !n.trash).sort((a, b) => b.updated - a.updated);
  if (!ns.length) { toast('Prima scrivi una nota.'); return; }
  toast('Cerco le domande…', null, 1200);
  const k = new Map(); for (const n of ns.slice(0, 40)) k.set(n.id, await analyse(n).catch(() => ({ out: [], hand: 0 })));
  const tot = [...k.values()].reduce((a, r) => a + r.out.length, 0);
  const v = await dialog('Crea carte dalle note', `<div class="menu">${tot ? `<button data-v="*">${icon('magic')}<span>Da tutte le note<small>${plural(tot, 'domanda nuova', 'domande nuove')}</small></span></button>` : ''}${ns.slice(0, 40).map(n => { const r = k.get(n.id); return `<button data-v="${n.id}">${icon('notes')}<span>${esc(n.title || 'Senza titolo')}<small>${r.out.length ? plural(r.out.length, 'domanda nuova', 'domande nuove') : r.hand ? 'Scritta a mano: evidenzia o usa un assistente' : 'Nessuna domanda nuova'}</small></span></button>`; }).join('')}</div>`);
  if (v) genCards(v === '*' ? ns.filter(n => k.get(n.id)?.out.length) : [S.notes.find(n => n.id === v)]);
}

/* ---------- Assistente esterno: legge anche la calligrafia. L'app prepara il materiale, le pagine le condividi tu ---------- */
const PROMPT = `Sei un tutor. Nel PDF allegato ci sono i miei appunti, anche scritti a mano. Leggili tutti e crea da 8 a 25 domande per ripassare i concetti importanti, nella lingua degli appunti. Usa solo ciò che c'è negli appunti. Fai domande di comprensione, non solo definizioni.

Scrivi ogni domanda in questo formato, una riga per ogni lettera e una riga vuota tra una domanda e l'altra. Non aggiungere altro testo.

D: la domanda
R: la risposta corretta, in una o due frasi
C: i concetti che una risposta giusta deve contenere, separati da | e con eventuali sinonimi separati da /
X: tre risposte sbagliate ma credibili, separate da |
P: il numero della pagina del PDF

Esempio:
D: Perché il mitocondrio è importante per la cellula?
R: Perché produce ATP, cioè l'energia che la cellula usa.
C: ATP / adenosina trifosfato | energia
X: Perché contiene il DNA principale | Perché costruisce le proteine | Perché protegge la cellula dall'esterno
P: 1`;
function parseCards(txt) {
  const out = []; let c = null, f = null;
  for (let l of String(txt).replace(/\*\*|__|`/g, '').split(/\r?\n/)) {
    l = l.trim(); if (!l) { f = null; continue; }
    const m = l.match(/^[>•*\-\s]*(?:\d{1,3}[.)]\s*)?([DRCXP])\s*[:：]\s*(.*)$/i);
    if (m) { f = m[1].toUpperCase(); if (f === 'D') out.push(c = {}); if (c) c[f] = m[2]; } else if (c && f) c[f] += ' ' + l;
  }
  const split = s => (s || '').split('|').map(x => x.trim()).filter(Boolean);
  return out.filter(c => c.D && c.R).slice(0, 100).map(c => ({ q: c.D.slice(0, 600), a: c.R.slice(0, 1200), keys: split(c.C).slice(0, 10), opts: split(c.X).filter(x => plain(x) !== plain(c.R)).slice(0, 4), p: parseInt(c.P, 10) || 1 }));
}
async function askHelper(n) {
  let pdf = null; const ps = await pagesOf(n);
  const v = await dialog('Usa un assistente', `<p>Un assistente come Claude, ChatGPT o Gemini sa leggere la tua calligrafia. Bastano le versioni gratuite. Le pagine vengono inviate <b>solo</b> all'app che scegli tu.</p>
    <ol class="steps"><li><button type="button" class="btn" id="hCopy">${icon('copy')}Copia le istruzioni</button></li><li><button type="button" class="btn" id="hPdf" disabled>${icon('save')}<span>Preparo le pagine…</span></button><small>Apri l'assistente, allega il PDF, incolla le istruzioni e invia.</small></li><li><label class="fld">Copia la risposta e incollala qui<textarea id="hTxt" rows="4" placeholder="D: …"></textarea></label></li></ol><p id="hMsg" role="status"></p>`, [{ t: 'Crea le carte', v: 'ok', pri: 1 }], d => {
    $('#hCopy').onclick = () => { const bad = () => { $('#hTxt').value = PROMPT; $('#hTxt').select(); $('#hMsg').textContent = 'Copia non riuscita: ho messo le istruzioni nel riquadro, copiale da lì.'; }; try { navigator.clipboard.writeText(PROMPT).then(() => $('#hMsg').textContent = 'Istruzioni copiate.', bad); } catch { bad(); } };
    buildPdf(ps).then(b => { pdf = b; if (d.open && $('#hPdf')) { $('#hPdf').disabled = false; $('#hPdf span').textContent = 'Condividi le pagine (PDF)'; } }).catch(() => { if ($('#hPdf span')) $('#hPdf span').textContent = 'PDF non riuscito'; });
    $('#hPdf').onclick = () => shareFile(pdf, (n.title || 'Appunti').replace(/[\\/:*?"<>|]+/g, ' ').trim().slice(0, 60) + '.pdf');
    $('#hTxt').oninput = e => { const k = parseCards(e.target.value).length; $('#hMsg').textContent = !e.target.value.trim() ? '' : k ? plural(k, 'domanda riconosciuta', 'domande riconosciute') + '.' : 'Non trovo domande in questo testo: servono righe che iniziano con D: e R:.'; };
  });
  if (v !== 'ok') return;
  const have = new Set(S.cards.filter(c => c.note === n.id).map(c => sigOf(c.q))), cs = parseCards($('#hTxt').value).filter(c => !have.has(sigOf(c.q)));
  if (!cs.length) { toast('Nessuna domanda nuova da aggiungere.'); return; }
  await saveCards(cs.map(({ p, ...c }) => ({ ...c, nb: n.nb, note: n.id, page: ps[clamp(p, 1, ps.length) - 1]?.id, sig: sigOf(c.q), t: 'ai' })));
  toast(`${plural(cs.length, 'carta aggiunta', 'carte aggiunte')} al ripasso.`); if (!E.note) home();
}

/* ---------- Piano di ripasso ---------- */
async function replan(id) {
  const b = nbOf(id), left = examLeft(id), cs = liveCards().filter(c => (nbOf(c.nb) ? c.nb : null) === (b ? id : null)), fresh = cs.filter(c => !c.reps && !c.seen).sort((x, y) => x.id < y.id ? -1 : 1);
  const per = perDay(b, fresh.length, left), put = [];
  fresh.forEach((c, i) => { const d = Math.floor(i / per); put.push({ ...c, due: d ? dayStart(d) : Math.min(Date.now(), dayStart(0) + 1) }); });
  if (left > 1) cs.filter(c => (c.reps || c.seen) && c.due >= dayStart(left)).forEach((c, i) => put.push({ ...c, due: dayStart(left - 1 - i % Math.min(3, left - 1)) }));
  const m = new Map(put.map(c => [c.id, c])); S.cards = S.cards.map(c => m.get(c.id) || c);
  for (const c of put) await DB.put('cards', c);
}
/* Le carte nuove finiscono nel primo 60% dei giorni, poi resta solo ripasso */
const perDay = (b, n, left) => b?.per || (left > 0 ? Math.max(3, Math.ceil(n / Math.max(1, Math.ceil(left * .6)))) : 15);
async function planUi(id) {
  const b = nbOf(id); if (!b) return;
  const fresh = liveCards().filter(c => c.nb === id && !c.reps && !c.seen).length, iso = add => new Date(dayStart(add) + 432e5).toLocaleDateString('sv');
  const info = () => { const e = $('#plE').value, per = +$('#plP').value, left = examLeft(null, e), k = perDay({ per }, fresh, left), end = Math.max(0, Math.ceil(fresh / k) - 1); $('#plI').textContent = !fresh ? 'Non ci sono carte nuove: il piano organizza solo i ripassi.' : `${plural(fresh, 'carta nuova', 'carte nuove')}: ${k} al giorno, ${end ? 'fino ' + (/^(8|11) /.test(dateIt(dayStart(end))) ? 'all\'' : 'al ') + dateIt(dayStart(end)) : 'tutte oggi'}.` + (left > 0 ? (end >= left ? ' Non bastano i giorni: aumenta le carte al giorno.' : ' Poi solo ripasso fino all\'esame.') : ''); };
  const v = await dialog(`Piano: ${b.name}`, `<label class="fld">Data dell'esame o della verifica<input type="date" id="plE" min="${iso(1)}" value="${esc(b.exam || '')}"></label>
    <label class="fld">Carte nuove al giorno<select id="plP">${[[0, 'Decide l\'app'], [5, '5'], [10, '10'], [20, '20'], [40, '40']].map(([k, t]) => `<option value="${k}" ${k === (b.per || 0) ? 'selected' : ''}>${t}</option>`).join('')}</select></label><p id="plI"></p>`,
    [...(b.exam ? [{ t: 'Togli la data', v: 'no' }] : []), { t: 'Salva il piano', v: 'ok', pri: 1 }], () => { $('#plE').oninput = $('#plP').onchange = info; info(); });
  if (!v) return;
  b.exam = v === 'no' ? '' : $('#plE').value; b.per = +$('#plP').value || 0;
  await DB.put('notebooks', b); await replan(id); home(); toast('Piano aggiornato.');
}

/* ---------- Pagina Ripasso ---------- */
const MODES = { mix: ['Misto', 'Prima a scelta, poi da scrivere'], mc: ['A scelta', 'Scegli tra più risposte'], write: ['Scritte', 'Scrivi la risposta e l\'app la controlla'], flip: ['Carte', 'Giri la carta e ti valuti da solo'] };
const inDeck = (c, id) => id === null || id === undefined || (id === '-' ? !nbOf(c.nb) : c.nb === id);
function review() {
  const all = liveCards(), groups = [...S.nbs, { id: null, name: 'Senza quaderno', color: '#8a93a8' }].map(b => ({ b, c: all.filter(c => (nbOf(c.nb) ? c.nb : null) === b.id) })).filter(g => g.c.length);
  const days = [...Array(7)].map((_, i) => { const a = dayStart(i), z = dayStart(i + 1); return { d: i ? new Date(a).toLocaleDateString('it-IT', { weekday: 'short' }) : 'Oggi', n: all.filter(c => i ? c.due >= a && c.due < z : (c.due || 0) < z).length }; }), mx = Math.max(1, ...days.map(d => d.n));
  const due = all.filter(isDue).length, mode = pref.get('mode', 'mix');
  const plan = g => { const l = examLeft(g.b.id), k = g.c.filter(c => c.reps >= 2).length; return `<p class="plan"><span>${l === null || l < 0 ? '' : l ? `<b>Esame ${ilDi(dayStart(l))}</b>, ${l === 1 ? 'domani' : 'tra ' + l + ' giorni'}. ` : '<b>Esame oggi.</b> '}Carte imparate: ${k} su ${g.c.length}</span><span class="prog"><i style="width:${k / g.c.length * 100}%"></i></span></p>`; };
  $('#view').innerHTML = `<div class="head"><h1>Ripasso</h1><button class="btn" id="addCard">${icon('plus')}Nuova carta</button><button class="btn pri" id="genC">${icon('magic')}Crea dalle note</button></div>
    ${due ? `<button id="dueBar"><b>${due}</b><span>${due === 1 ? 'carta' : 'carte'} da ripassare oggi</span><strong>Inizia</strong></button>` : ''}
    ${all.length ? `<section class="how"><h2>Come vuoi rispondere</h2><div class="seg four">${Object.entries(MODES).map(([k, m]) => `<button data-mode="${k}" aria-pressed="${k === mode}">${m[0]}</button>`).join('')}</div><p>${(MODES[mode] || MODES.mix)[1]}</p></section>
      <section class="week" aria-label="Carte nei prossimi sette giorni">${days.map(d => `<div><b>${d.n || ''}</b><i style="height:${d.n ? 8 + d.n / mx * 72 : 3}px"></i><span>${d.d}</span></div>`).join('')}</section>` +
      groups.map(g => { const k = g.c.filter(isDue).length; return `<section class="deck" style="--c:${g.b.color}"><header><h2>${esc(g.b.name)}</h2>${g.b.id ? `<button class="btn" data-plan="${g.b.id}">Piano</button>` : ''}<button class="btn" data-deck="${g.b.id || '-'}" data-all="${k ? 0 : 1}">${k ? 'Ripassa ' + k : 'Ripassa tutto'}</button></header>${plan(g)}
      <div>${g.c.sort((a, b) => (a.due || 0) - (b.due || 0)).map(c => `<button class="crd" data-card="${c.id}">${c.q ? `<span>${esc(c.q)}</span>` : ''}${c.qi || (!c.q && c.ai) ? `<img src="${c.qi || c.ai}" alt="Carta con ritaglio" loading="lazy">` : ''}<small>${isDue(c) ? 'Da ripassare' : cap(ilDi(c.due))}</small></button>`).join('')}</div></section>`; }).join('') :
      '<div class="empty"><p>Nessuna carta. Tocca "Crea dalle note": l\'app cerca le domande nei tuoi appunti. Oppure in una nota cerchia qualcosa con il lazo e scegli "Crea carta".</p></div>'}`;
}
$('#view').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.id === 'genC') pickNotes();
  if (b.dataset.plan) planUi(b.dataset.plan);
  if (b.dataset.mode) { pref.set('mode', b.dataset.mode); const y = $('#main')?.scrollTop; review(); if (y) $('#main').scrollTop = y; }
});

/* ---------- Correzione di una risposta scritta: confronta i concetti, accetta plurali, ordine diverso ed errori di battitura ---------- */
function judge(c, txt) {
  const mine = words(txt), has = w => mine.some(m => same(m, w)), ql = words(c.q);
  let ks;
  if (c.keys?.length) ks = c.keys.map(k => { const alt = k.split('/').map(x => x.trim()).filter(Boolean); return { t: alt[0], w: 1, hit: alt.some(a => { const l = words(a); return l.length ? l.filter(has).length >= Math.ceil(l.length * .66) : plain(txt).includes(plain(a)); }) }; });
  else {
    const show = new Map(); String(c.a).split(/[\s'’]+/).forEach(w => { const k = plain(w); if (!show.has(k)) show.set(k, w.replace(/^[^\p{L}\d]+|[^\p{L}\d]+$/gu, '')); });
    let l = words(c.a); l = l.filter((w, i) => l.findIndex(v => same(v, w)) === i); const own = l.filter(w => !ql.some(q => same(q, w))); if (own.length) l = own;
    ks = l.map(w => ({ t: show.get(w) || w, w: /\d/.test(w) || /^[A-ZÀ-Ý]{2,}/.test(show.get(w) || '') ? 1.6 : 1, hit: has(w) }));
  }
  const tot = ks.reduce((a, k) => a + k.w, 0), got = ks.reduce((a, k) => a + (k.hit ? k.w : 0), 0), short = ks.length <= 2;
  let score = tot ? Math.min(1, got / (tot * (short || c.keys?.length ? 1 : .8))) : +(plain(txt) === plain(c.a));
  const no = s => / non | mai | nessun/.test(` ${plain(s)} `), flip = !!plain(txt) && no(txt) !== no(c.a);
  let g = !plain(txt) ? 0 : score >= .75 ? 2 : score >= .4 ? 1 : 0; if (flip && g === 2) g = 1;
  return { score, g, flip, hit: ks.filter(k => k.hit).map(k => k.t), miss: ks.filter(k => !k.hit).map(k => k.t) };
}
/* Risposte sbagliate credibili: quelle fornite, oppure le risposte simili di altre carte */
function choices(c) {
  const a = String(c.a), kind = x => /^\d{3,4}$/.test(x) ? 'y' : x.split(' ').length <= 3 ? 's' : 'l', pool = [];
  const add = x => { const k = plain(x); if (k && k !== plain(a) && !pool.some(p => plain(p) === k) && !(kind(a) !== 'y' && [a, ...pool].some(o => judge({ q: '', a: o }, x).score > .7 || judge({ q: '', a: x }, o).score > .7))) pool.push(x); };
  (Array.isArray(c.opts) ? c.opts : []).forEach(add);
  if (pool.length < 3 && kind(a) === 'y') for (const d of [-12, 8, 25, -31, 3].sort(() => Math.random() - .5)) if (pool.length < 3) add(String(+a + d));
  if (pool.length < 3) liveCards().filter(o => o.id !== c.id && o.a && (o.nb || null) === (c.nb || null) && (kind(o.a) === 'y') === (kind(a) === 'y') && o.a.length < 200).map(o => [(kind(o.a) === kind(a) ? 0 : 3) + (o.t === c.t ? 0 : 1) + (o.note === c.note ? 0 : .5) + Math.random(), o.a]).sort((x, y) => x[0] - y[0]).forEach(o => pool.length < 3 && add(o[1]));
  return pool.length < 2 ? null : [a, ...pool.slice(0, 3)].map(x => [Math.random(), x]).sort((x, y) => x[0] - y[0]).map(x => x[1]);
}

/* ---------- Sessione ---------- */
const ST = { q: [], open: false, n: 0 };
function study(nb, all) {
  const cs = liveCards().filter(c => inDeck(c, nb) && (all || isDue(c)));
  if (!cs.length) return;
  ST.q = cs.map(c => [Math.random(), c]).sort((a, b) => a[0] - b[0]).map(x => x[1]); ST.n = 0; ST.tot = cs.length; ST.cram = all; ST.good = 0;
  $('#toast').className = ''; $('#study').hidden = false; $('#home').inert = true; ready();
}
function endStudy() { $('#study').hidden = true; $('#home').inert = false; home(); }
function ready() { // sceglie come fare la domanda: prima riconoscere, poi ricordare
  const c = ST.q[0]; Object.assign(ST, { open: false, kind: 'flip', opts: null, pick: null, res: null, txt: '' });
  if (c && c.a) {
    const m = pref.get('mode', 'mix'), mc = m === 'mc' || (m === 'mix' && !c.reps);
    if (mc) ST.opts = choices(c);
    if (ST.opts) ST.kind = 'mc'; else if ((m === 'write' || m === 'mix') && c.a.length <= 260) ST.kind = 'write';
  }
  studyUi();
}
function studyUi() {
  const c = ST.q[0], el = $('#study');
  if (!c) { el.innerHTML = `<div class="done"><h1>Ripasso finito</h1><p>${ST.n ? `${plural(ST.n, 'risposta', 'risposte')} su ${plural(ST.tot, 'carta', 'carte')}, ${ST.good} al primo colpo. Le prossime ti aspettano quando stai per dimenticarle.` : 'Non ci sono altre carte da ripassare adesso.'}</p><button class="btn pri" data-s="x">Torna al ripasso</button></div>`; $('.btn', el).focus(); return; }
  const side = (t, i) => (t ? `<p>${esc(t)}</p>` : '') + (i ? `<img src="${i}" alt="Ritaglio dagli appunti">` : ''), fmt = g => { const d = nextIvl(c, g); return d ? plural(d, 'giorno', 'giorni') : 'tra poco'; };
  const r = ST.res, sug = ST.kind === 'flip' ? -1 : r ? r.g : ST.pick === c.a ? 2 : 0;
  let body;
  if (ST.kind === 'mc') body = `<div>${side(c.q, c.qi)}</div><div class="opts4">${ST.opts.map((o, i) => `<button data-o="${i}" ${ST.open ? 'disabled' : ''} class="${!ST.open ? '' : o === c.a ? 'yes' : o === ST.pick ? 'no' : ''}">${esc(o)}</button>`).join('')}</div>${ST.open && c.ai ? `<div>${side('', c.ai)}</div>` : ''}`;
  else if (ST.kind === 'write') body = `<div>${side(c.q, c.qi)}</div>` + (!ST.open ? `<div class="wr"><textarea id="wrT" rows="3" aria-label="La tua risposta" placeholder="Scrivi la risposta con parole tue"></textarea><small>Con la Apple Pencil puoi scrivere a mano direttamente nel riquadro.</small></div>` :
    `<div class="ver v${r.g}"><h2>${ST.txt.trim() ? ['Non ancora', 'Ci sei quasi', 'Giusto'][r.g] : 'Ecco la risposta'}</h2>${ST.txt.trim() ? `<p class="mine">${esc(ST.txt)}</p>` : ''}${r.hit.length && ST.txt.trim() ? `<div class="ks"><span>Hai detto</span>${r.hit.map(k => `<i>${esc(k)}</i>`).join('')}</div>` : ''}${r.miss.length && ST.txt.trim() ? `<div class="ks miss"><span>${r.g === 2 ? 'Potevi aggiungere' : 'Manca'}</span>${r.miss.map(k => `<i>${esc(k)}</i>`).join('')}</div>` : ''}${r.flip ? '<small>Controlla la negazione: la tua frase sembra dire il contrario.</small>' : ''}</div><div class="ans">${side(c.a, c.ai)}</div>`);
  else body = `<div>${ST.open && c.qi && c.ai ? (c.q ? `<p>${esc(c.q)}</p>` : '') : side(c.q, c.qi)}</div>${ST.open ? `<div class="ans">${side(c.a, c.ai)}</div>` : ''}`;
  el.innerHTML = `<header><button class="ic" data-s="x" aria-label="Esci dal ripasso">${icon('x')}</button><div class="bar"><i style="width:${(1 - ST.q.length / Math.max(ST.tot, ST.q.length)) * 100}%"></i></div><span>${ST.q.length}</span><button class="drop" data-s="drop">Togli carta</button></header>
    <div class="flash k-${ST.kind}">${body}</div>
    <footer>${ST.open ? ['Di nuovo', 'Difficile', 'Bene', 'Facile'].map((t, g) => `<button data-g="${g}" class="${g === sug ? 'pri' : ''}">${t}<small>${fmt(g)}</small></button>`).join('') : ST.kind === 'flip' ? '<button class="btn pri" data-s="show">Mostra risposta</button>' : ST.kind === 'mc' ? '<button data-s="show">Non lo so</button>' : '<button data-s="show">Non lo so</button><button class="pri" data-s="chk">Controlla</button>'}</footer>`;
}
function reveal(txt = '') { const c = ST.q[0]; ST.txt = txt; if (ST.kind === 'write') ST.res = judge(c, txt); ST.open = true; document.activeElement?.blur(); studyUi(); }
async function answer(g) {
  const c = ST.q.shift(), k = grade(c, g); ST.n++; if (g > 1 && !c.again) ST.good++;
  S.cards = S.cards.map(x => x.id === c.id ? k : x); if (!g) ST.q.splice(Math.min(3, ST.q.length), 0, { ...k, again: 1 });
  ready(); const { again, ...z } = k; await DB.put('cards', z).catch(() => { });
}
$('#study').onclick = e => {
  const b = e.target.closest('button');
  if (!b) { if (!ST.open && ST.kind === 'flip' && e.target.closest('.flash')) reveal(); return; }
  if (b.dataset.g) return answer(+b.dataset.g);
  if (b.dataset.o) { ST.pick = ST.opts[+b.dataset.o]; return reveal(); }
  if (b.dataset.s === 'drop') { const c = ST.q.shift(); ST.q = ST.q.filter(x => x.id !== c.id); ST.tot--; ready(); return dropCard(c, z => { if ($('#study').hidden) return home(); ST.q.push(z); ST.tot++; if (ST.q.length === 1) ready(); else $('#study header span').textContent = ST.q.length; }); }
  if (b.dataset.s === 'x') endStudy(); else if (b.dataset.s === 'chk') { const t = $('#wrT').value; t.trim() ? reveal(t) : $('#wrT').focus(); } else reveal();
};
addEventListener('keydown', e => {
  if ($('#study').hidden || $('#dlg').open) return;
  if (e.key === 'Escape') return endStudy();
  if (e.target.id === 'wrT') { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); if (e.target.value.trim()) reveal(e.target.value); } return; }
  if (!ST.q.length) return;
  if (!ST.open && ST.kind === 'mc' && '1234'.includes(e.key) && ST.opts[e.key - 1]) { ST.pick = ST.opts[e.key - 1]; reveal(); }
  else if (!ST.open && ST.kind === 'flip' && (e.key === ' ' || e.key === 'Enter')) { e.preventDefault(); reveal(); }
  else if (ST.open && '1234'.includes(e.key)) answer(+e.key - 1);
});

/* ---------- Indice: la prima frase in alto di ogni pagina ---------- */
function pageHead(p) {
  const txt = p.items.filter(i => i.k === 'text' && i.text.trim()).sort((a, b) => a.y - b.y)[0], top = p.strokes.filter(s => s.k !== 'hi').map(s => ({ s, b: bounds(s) })).filter(o => o.b.y2 - o.b.y < 90);
  if (p.bg && p.txt?.trim()) { const t = p.txt.trim().replace(/\s+/g, ' '), m = t.match(/^.{8,70}?[.!?:](?=\s|$)/); return { y: 0, text: m ? m[0] : t.length > 64 ? t.slice(0, 64).replace(/\s\S*$/, '') + '…' : t }; }
  // righe di scrittura: i tratti con altezza simile stanno insieme
  const hs = top.map(o => o.b.y2 - o.b.y).filter(h => h > 6).sort((a, b) => a - b), H = Math.max(15, (hs[hs.length >> 1] || 16) * .95), rows = [];
  for (const o of top.map(o => ({ ...o, cy: (o.b.y + o.b.y2) / 2 })).sort((a, b) => a.cy - b.cy)) { const r = rows.at(-1); if (r && o.cy - r.m < H) { r.l.push(o); r.m += (o.cy - r.m) / r.l.length; } else rows.push({ m: o.cy, l: [o] }); }
  const row = rows.find(r => r.l.length > 2 || Math.max(...r.l.map(o => o.b.x2)) - Math.min(...r.l.map(o => o.b.x)) > 36);
  const box = row && (l => ({ x: Math.min(...l.map(o => o.b.x)), y: Math.min(...l.map(o => o.b.y)), x2: Math.max(...l.map(o => o.b.x2)), y2: Math.max(...l.map(o => o.b.y2)) }))(row.l);
  if (txt && (!box || txt.y <= box.y + 12)) { const t = txt.text.trim().split('\n')[0], m = t.match(/^.{8,}?[.!?](?=\s|$)/), f = m ? m[0] : t; return { y: txt.y, text: f.length > 72 ? f.slice(0, 72).replace(/\s\S*$/, '') + '…' : f }; }
  if (box) return { y: box.y, box, st: row.l.map(o => o.s) };
  return { y: 0, none: p.strokes.length || p.items.length ? 'Disegno' : p.bg ? 'Pagina importata' : 'Pagina vuota' };
}
function tocUi() {
  const el = $('#toc'), cur = curIdx();
  el.innerHTML = `<header><h2>Indice</h2><button class="ic" data-x aria-label="Chiudi">${icon('x')}</button></header><nav>${E.note.pages.map((id, i) => { const p = E.pages.get(id), h = pageHead(p); return `<button data-pg="${id}" data-y="${h.y}" ${i === cur ? 'aria-current="page"' : ''}>${h.st ? `<canvas role="img" aria-label="Prima riga scritta a mano" style="background:${paperHex(p)}"></canvas>` : `<span class="${h.none ? 'none' : ''}">${esc(h.text || h.none)}</span>`}<em>${i + 1}</em></button>`; }).join('')}</nav>`;
  E.note.pages.forEach((id, i) => {
    const c = $$('canvas,.none,span', $$('nav button', el)[i])[0]; if (c?.tagName !== 'CANVAS') return;
    const p = E.pages.get(id), { box: b, st } = pageHead(p), k = Math.min(1.1, 34 / (b.y2 - b.y + 6), Math.max(.42, 232 / (b.x2 - b.x + 8))), w = Math.min(240, (b.x2 - b.x + 8) * k + 12), h = (b.y2 - b.y + 6) * k + 8, x = c.getContext('2d');
    c.width = w * 2; c.height = h * 2; c.style.width = w + 'px'; c.style.height = h + 'px'; x.setTransform(k * 2, 0, 0, k * 2, (6 - (b.x - 4) * k) * 2, (4 - (b.y - 3) * k) * 2); st.forEach(s => drawStroke(x, s, 1, p));
  });
}
function toggleToc(on = $('#toc').hidden) {
  if (on) { commitText(); clearSel(); $('#penPanel').hidden = true; tocUi(); }
  $('#toc').hidden = !on; $('#tocBtn').setAttribute('aria-expanded', on); drawTools();
  if (on) $('#toc [aria-current]')?.scrollIntoView({ block: 'nearest' });
}
$('#tocBtn').onclick = () => toggleToc();
$('#toc').onclick = e => {
  const b = e.target.closest('button'); if (!b) return;
  toggleToc(false); if ('x' in b.dataset) return;
  const s = E.sh.get(b.dataset.pg); if (!s) return;
  const y = +b.dataset.y * E.z; scroller.scrollTop += s.el.getBoundingClientRect().top - scroller.getBoundingClientRect().top + Math.max(-16, y - 60);
  const m = document.createElement('div'); m.className = 'ping'; m.style.top = Math.max(0, y - 8) + 'px'; s.el.append(m); setTimeout(() => m.remove(), 1300); pageLabel();
};
