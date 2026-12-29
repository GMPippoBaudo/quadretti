'use strict';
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
