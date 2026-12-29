'use strict';
/* Schermata principale, ripasso, timer, avvio. */

const VERSION = 5;
/* Navigazione su hash semplice: #n-<id>, #ripasso, #cestino, #q-<id> */
const go = h => { if (location.hash.slice(1) === h) route(); else location.hash = h; };
async function route() {
  const h = decodeURIComponent(location.hash.slice(1));
  $('#dlg').open && $('#dlg').close();
  if (h.startsWith('n-')) { if (E.note?.id === h.slice(2) || await openNote(h.slice(2), route.pid)) { route.pid = null; return; } }
  await closeNote();
  S.view = h === 'ripasso' ? { k: 'review' } : h === 'cestino' ? { k: 'trash' } : h.startsWith('q-') && nbOf(h.slice(2)) ? { k: 'nb', id: h.slice(2) } : { k: 'all' };
  $('#home').classList.remove('open');
  home();
}
addEventListener('hashchange', route);
$('#back').onclick = () => go(E.note?.nb && S.from === E.note.nb ? 'q-' + E.note.nb : 'note');

async function createNote(o = {}, pages) {
  const id = uid(), ps = (pages || [{ paper: pref.get('paper', 'quad') }]).map(p => ({ id: uid(), note: id, h: PH, bg: null, strokes: [], items: [], ...p }));
  for (const p of ps) await DB.put('pages', p);
  const n = { id, nb: S.view.k === 'nb' ? S.view.id : null, title: 'Nota del ' + dateIt(Date.now()), created: Date.now(), updated: Date.now(), paper: pref.get('paper', 'quad'), pages: ps.map(p => p.id), idx: Object.fromEntries(ps.map(p => [p.id, [...p.items.filter(i => i.k === 'text').map(i => i.text), p.txt || ''].join(' ').replace(/\s+/g, ' ')])), ...o };
  await DB.put('notes', n); S.notes.push(n);
  return n;
}

/* Home */
function side() {
  const due = liveCards().filter(isDue).length, v = S.view, act = n => S.notes.filter(n).length;
  const item = (h, ic, t, n, on) => `<a href="#${h}" ${on ? 'aria-current="page"' : ''}>${ic}<span>${esc(t)}</span>${n ? `<em>${n}</em>` : ''}</a>`;
  $('#nav').innerHTML = item('note', icon('notes'), 'Tutte le note', act(n => !n.trash), v.k === 'all') + item('ripasso', icon('cards'), 'Ripasso', due, v.k === 'review') + item('cestino', icon('trash'), 'Cestino', act(n => n.trash), v.k === 'trash');
  $('#nbs').innerHTML = S.nbs.map(b => `<div class="swipe" data-nb="${b.id}"><button class="del" tabindex="-1" aria-hidden="true">Elimina</button>` + item('q-' + b.id, `<i style="--c:${b.color}"></i>`, b.name, act(n => !n.trash && n.nb === b.id), v.k === 'nb' && v.id === b.id).replace('<a ', '<a draggable="false" ') + '</div>').join('') || '<p>Crea un quaderno per ogni materia.</p>';
  const bk = pref.get('backup', 0);
  $('#bkInfo').textContent = bk ? 'Ultimo: ' + dateIt(bk) : 'Mai fatto';
}
function home() {
  side();
  const v = S.view;
  if (v.k === 'review') return review();
  const nb = v.k === 'nb' && nbOf(v.id), q = S.q.trim().toLowerCase();
  S.from = nb ? nb.id : null;
  let list = S.notes.filter(n => v.k === 'trash' ? n.trash : !n.trash && (!nb || q || n.nb === nb.id));
  const hit = {};
  if (q) list = list.filter(n => {
    for (const [pid, t] of Object.entries(n.idx || {})) { const i = t.toLowerCase().indexOf(q); if (i >= 0) { hit[n.id] = { pid, a: (i > 36 ? '… ' : '') + t.slice(Math.max(0, i - 36), i).replace(i > 36 ? /^\S*\s/ : '', ''), m: t.slice(i, i + q.length), b: t.slice(i + q.length, i + q.length + 60), n: n.pages.indexOf(pid) + 1 }; return true; } }
    return n.title.toLowerCase().includes(q);
  });
  list.sort((a, b) => b.updated - a.updated);
  const due = liveCards().filter(c => isDue(c) && (!nb || c.nb === nb.id)).length;
  $('#view').innerHTML = `<div class="head"><h1>${q ? 'Risultati' : v.k === 'trash' ? 'Cestino' : nb ? esc(nb.name) : 'Le tue note'}</h1>${nb && !q ? `<button class="ic" id="nbEdit" aria-label="Modifica quaderno">${icon('edit')}</button>` : ''}
    ${v.k === 'trash' && list.length ? '<button class="btn bad" id="emptyT">Svuota cestino</button>' : ''}</div>
    ${due && !q && v.k !== 'trash' ? `<button id="dueBar"><b>${due}</b><span>${due === 1 ? 'carta' : 'carte'} da ripassare oggi</span><strong>Inizia</strong></button>` : ''}
    <div class="grid">${list.map(n => { const b = nbOf(n.nb), h = hit[n.id]; return `<article style="--c:${b ? b.color : '#8a93a8'}"><a href="#n-${n.id}" data-pid="${h?.pid || ''}"><div class="th">${n.thumb ? `<img src="${n.thumb}" alt="" loading="lazy">` : ''}</div>
      <h3>${esc(n.title || 'Senza titolo')}</h3>${h ? `<p class="hit">Pagina ${h.n}: ${esc(h.a)}<mark>${esc(h.m)}</mark>${esc(h.b)}</p>` : `<p>${b ? esc(b.name) + ', ' : ''}${dateIt(n.updated)}, ${plural(n.pages.length, 'pagina', 'pagine')}</p>`}</a>
      <button class="ic" data-m="${n.id}" aria-label="Azioni per ${esc(n.title)}">${icon('more')}</button></article>`; }).join('')}</div>
    ${list.length ? '' : `<div class="empty"><p>${q ? 'Nessuna nota contiene queste parole. La ricerca legge titoli, testo digitato e PDF, non la scrittura a mano.' : v.k === 'trash' ? 'Il cestino è vuoto.' : 'Ancora nessuna nota qui. Inizia da una pagina a quadretti o importa le slide in PDF.'}</p></div>`}`;
  thumbs(list);
}
async function thumbs(list) {
  for (const n of list) if (!n.thumb) {
    const p = await DB.get('pages', n.pages[0]); if (!p || E.note) return;
    await makeThumb(n, p);
    const a = $(`#view a[href="#n-${n.id}"] .th`); if (a && n.thumb) a.innerHTML = `<img src="${n.thumb}" alt="">`;
  }
  if (!E.note) freeAssets();
}
$('#q').oninput = e => { S.q = e.target.value; if (S.view.k === 'review' && S.q) S.view = { k: 'all' }; clearTimeout(home.t); home.t = setTimeout(home, 120); };
$('#newNote').onclick = async () => {
  const cur = pref.get('paper', 'quad');
  const v = await dialog('Che carta usi?', `<div class="papers">${Object.entries(PAPERS).map(([k, n]) => `<button data-v="${k}" aria-pressed="${k === cur}"><canvas data-p="${k}" width="180" height="230"></canvas>${n}</button>`).join('')}</div>`, null, d =>
    $$('canvas', d).forEach(c => { const x = c.getContext('2d'), k = c.dataset.p === 'cornell' ? .2195 : .5; x.scale(k, k); drawPaper(x, c.dataset.p, c.dataset.p === 'cornell' ? 1045 : PH); }));
  if (!v) return;
  pref.set('paper', v);
  const n = await createNote({ paper: v }, [{ paper: v }]); go('n-' + n.id);
};
$('#impPdf').onclick = () => { pdfTarget = null; $('#fPdf').click(); };
$('#openSide').onclick = () => $('#home').classList.add('open');
$('#closeSide').onclick = () => $('#home').classList.remove('open');
$('#main').addEventListener('pointerdown', e => { if ($('#home').classList.contains('open') && !e.target.closest('#openSide')) $('#home').classList.remove('open'); });

async function editNb(b) {
  const isNew = !b; b ||= { id: uid(), name: '', color: COLORS[S.nbs.length % COLORS.length], created: Date.now() };
  let c = b.color;
  const v = await dialog(isNew ? 'Nuovo quaderno' : 'Modifica quaderno', `<label class="fld">Nome<input id="nbName" value="${esc(b.name)}" placeholder="Es. Biologia" autocomplete="off"></label><div class="sws">${COLORS.map(k => `<button type="button" class="sw" data-c="${k}" style="--c:${k}" aria-label="Colore ${k}" aria-pressed="${k === c}"></button>`).join('')}</div>`,
    [...(isNew ? [] : [{ t: 'Elimina', v: 'del', bad: 1 }]), { t: 'Salva', v: 'ok', pri: 1 }], d => {
      $('#nbName').focus();
      $('.sws', d).onclick = e => { const k = e.target.dataset.c; if (k) { c = k; $$('.sw', d).forEach(s => s.setAttribute('aria-pressed', s.dataset.c === k)); } };
    });
  if (v === 'ok') { b.name = $('#nbName').value.trim() || 'Senza nome'; b.color = c; if (isNew) S.nbs.push(b); await DB.put('notebooks', b); isNew ? go('q-' + b.id) : home(); }
  if (v === 'del') await deleteNb(b);
}
/* Elimina un quaderno. Se contiene note chiede cosa farne; si può sempre annullare subito dopo. */
async function deleteNb(b) {
  if (!b) return;
  const inside = S.notes.filter(n => n.nb === b.id), on = inside.filter(n => !n.trash), cards = S.cards.filter(c => c.nb === b.id), one = on.length === 1;
  let bin = false;
  if (on.length) {
    const v = await dialog(`Eliminare "${b.name}"?`, `<p>Il quaderno contiene ${plural(on.length, 'nota', 'note')}.</p><div class="menu"><button data-v="keep">${icon('notes')}Elimina solo il quaderno e tieni ${one ? 'la nota' : 'le note'}</button><button data-v="bin" class="bad">${icon('trash')}Elimina il quaderno e sposta ${one ? 'la nota' : 'le note'} nel cestino</button></div>`, [{ t: 'Annulla', v: '' }]);
    if (!v) { closeSwipe(); return; }
    bin = v === 'bin';
  }
  for (const n of inside) { n.nb = null; if (bin && on.includes(n)) n.trash = Date.now(); await DB.put('notes', n); }
  for (const c of cards) { const k = S.cards.find(x => x.id === c.id); k.nb = null; await DB.put('cards', k); }
  S.nbs = S.nbs.filter(x => x.id !== b.id); await DB.del('notebooks', b.id);
  S.view.k === 'nb' && S.view.id === b.id ? go('note') : home();
  toast(`Quaderno "${b.name}" eliminato.`, ['Annulla', async () => {
    S.nbs = [...S.nbs, b].sort((x, y) => x.created - y.created); await DB.put('notebooks', b);
    for (const n of inside) if (S.notes.includes(n)) { n.nb = b.id; if (bin && on.includes(n)) n.trash = 0; await DB.put('notes', n); }
    for (const c of cards) { const k = S.cards.find(x => x.id === c.id); if (k) { k.nb = b.id; await DB.put('cards', k); } }
    if (!E.note) home();
  }]);
}
/* Scorri a sinistra su un quaderno: compare Elimina. Si elimina solo toccando il pulsante, mai con il gesto. */
const DELW = 92;
let sw = null, swiped = 0;
const slide = (r, x) => { r.classList.toggle('show', x < 0); $('a', r).style.transform = x ? `translateX(${x}px)` : ''; $('.del', r).style.width = Math.max(DELW, -x) + 'px'; };
function closeSwipe(but) { $$('#nbs .swipe.open').forEach(r => { if (r !== but) { r.classList.remove('open'); slide(r, 0); } }); }
$('#nbs').addEventListener('pointerdown', e => {
  const r = e.target.closest('.swipe'); if (!r || e.target.closest('.del') || e.button) return;
  closeSwipe(r); sw = { r, id: e.pointerId, x: e.clientX, y: e.clientY, from: r.classList.contains('open') ? -DELW : 0, on: false };
});
$('#nbs').addEventListener('pointermove', e => {
  if (!sw || e.pointerId !== sw.id) return;
  const dx = e.clientX - sw.x, dy = Math.abs(e.clientY - sw.y);
  if (!sw.on) {
    if (dy > 10 && dy > Math.abs(dx)) { sw = null; return; }
    if (Math.abs(dx) < 8) return;
    sw.on = true; sw.r.classList.add('drag'); try { sw.r.setPointerCapture(e.pointerId); } catch { }
  }
  const x = Math.min(0, sw.from + dx);
  sw.at = x < -DELW ? -DELW - Math.min(16, (-DELW - x) * .15) : x; slide(sw.r, sw.at); // oltre il pulsante fa resistenza
});
/* Dopo uno scorrimento veloce il browser può non inviare il click: il pulsante ascolta anche il rilascio del dito */
let delP = null, delT = 0;
$('#nbs').addEventListener('pointerdown', e => { const b = e.target.closest('.del'); delP = b && !e.button ? { id: e.pointerId, x: e.clientX, y: e.clientY, nb: b.parentNode.dataset.nb } : null; });
$('#nbs').addEventListener('pointerup', e => {
  const d = delP; delP = null;
  if (!d || d.id !== e.pointerId || Math.hypot(e.clientX - d.x, e.clientY - d.y) > 12) return;
  clearTimeout(delT); delT = setTimeout(() => { delT = 0; deleteNb(nbOf(d.nb)); }, 90);
});
const endSwipe = e => {
  const g = sw; if (!g || e.pointerId !== g.id) return;
  sw = null; g.r.classList.remove('drag');
  if (!g.on) return;
  swiped = Date.now();
  const open = e.type === 'pointerup' && g.at < -DELW / 2;
  g.r.classList.toggle('open', open); slide(g.r, open ? -DELW : 0);
};
for (const t of ['pointerup', 'pointercancel']) $('#nbs').addEventListener(t, endSwipe);
$('#nbs').addEventListener('click', e => {
  const r = e.target.closest('.swipe'); if (!r) return;
  if (e.target.closest('.del')) { if (delT) { clearTimeout(delT); delT = 0; deleteNb(nbOf(r.dataset.nb)); } return; }
  if (Date.now() - swiped < 350) { e.preventDefault(); return; }
  if (r.classList.contains('open')) { e.preventDefault(); closeSwipe(); }
}, true);
document.addEventListener('pointerdown', e => { if (!e.target.closest('#nbs')) closeSwipe(); });
$('#addNb').onclick = () => editNb();

async function wipe(n) {
  const ps = await DB.of('pages', n.id), used = new Set();
  for (const p of await DB.all('pages')) if (p.note !== n.id) { if (p.bg) used.add(p.bg.a); p.items.forEach(i => i.a && used.add(i.a)); }
  for (const p of ps) { for (const a of [p.bg?.a, ...p.items.map(i => i.a)]) if (a && !used.has(a)) await DB.del('assets', a); await DB.del('pages', p.id); }
  for (const r of await DB.of('recs', n.id)) await DB.del('recs', r.id);
  for (const c of S.cards.filter(c => c.note === n.id)) await DB.del('cards', c.id);
  S.cards = S.cards.filter(c => c.note !== n.id); S.notes = S.notes.filter(x => x !== n); await DB.del('notes', n.id);
}
$('#view').onclick = async e => {
  const t = e.target, m = t.closest('[data-m]'), a = t.closest('a[data-pid]');
  if (a) { route.pid = a.dataset.pid || null; return; }
  if (t.closest('#dueBar')) return study(S.view.k === 'nb' ? S.view.id : null);
  if (t.closest('#nbEdit')) return editNb(nbOf(S.view.id));
  if (t.closest('#emptyT')) { if (await confirmBad('Svuotare il cestino?', 'Note, audio e carte collegate vengono eliminati per sempre.', 'Svuota')) { for (const n of S.notes.filter(n => n.trash)) await wipe(n); home(); } return; }
  if (m) {
    const n = S.notes.find(x => x.id === m.dataset.m);
    const v = await dialog(n.title || 'Nota', `<div class="menu">${n.trash ? `<button data-v="res">${icon('restore')}Ripristina</button><button data-v="kill" class="bad">${icon('trash')}Elimina per sempre</button>` :
      `<button data-v="ren">${icon('edit')}Rinomina</button><button data-v="dup">${icon('copy')}Duplica</button><button data-v="bin" class="bad">${icon('trash')}Sposta nel cestino</button>`}</div>
      ${n.trash ? '' : `<label class="fld">Quaderno<select id="mvNb"><option value="">Nessuno</option>${S.nbs.map(b => `<option value="${b.id}" ${b.id === n.nb ? 'selected' : ''}>${esc(b.name)}</option>`).join('')}</select></label>`}`, null, d => {
      const s = $('#mvNb', d); if (s) s.onchange = async () => { n.nb = s.value || null; await DB.put('notes', n); for (const c of S.cards) if (c.note === n.id) { c.nb = n.nb; await DB.put('cards', c); } d.close(); home(); };
    });
    if (v === 'bin') { n.trash = Date.now(); await DB.put('notes', n); home(); toast('Nota nel cestino.', ['Annulla', async () => { n.trash = 0; await DB.put('notes', n); home(); }]); }
    if (v === 'res') { n.trash = 0; await DB.put('notes', n); home(); }
    if (v === 'kill' && await confirmBad('Eliminare per sempre?', 'Anche audio e carte collegate.', 'Elimina')) { await wipe(n); home(); }
    if (v === 'ren' && await dialog('Rinomina', `<label class="fld">Titolo<input id="rn" value="${esc(n.title)}" autocomplete="off"></label>`, [{ t: 'Salva', v: 'ok', pri: 1 }], () => $('#rn').select())) { n.title = $('#rn').value.trim(); await DB.put('notes', n); home(); }
    if (v === 'dup') { const ps = (await Promise.all(n.pages.map(p => DB.get('pages', p)))).map(({ id, note, ...p }) => p); await createNote({ title: n.title + ' (copia)', nb: n.nb, paper: n.paper, thumb: n.thumb }, ps); home(); }
  }
  const c = t.closest('[data-card]'); if (c) { await editCard(S.cards.find(k => k.id === c.dataset.card)); home(); }
  const dk = t.closest('[data-deck]'); if (dk) study(dk.dataset.deck || null, dk.dataset.all === '1');
  if (t.closest('#addCard')) { await editCard({ id: uid(), nb: S.nbs[0]?.id || null, note: null, q: '', a: '', reps: 0, ivl: 0, ease: 2.5, due: Date.now() }, true); home(); }
};

/* Ripasso */
function review() {
  const all = liveCards(), groups = [...S.nbs, { id: null, name: 'Senza quaderno', color: '#8a93a8' }].map(b => ({ b, c: all.filter(c => (nbOf(c.nb) ? c.nb : null) === b.id) })).filter(g => g.c.length);
  const days = [...Array(7)].map((_, i) => { const a = dayStart(i), z = dayStart(i + 1); return { d: i ? new Date(a).toLocaleDateString('it-IT', { weekday: 'short' }) : 'Oggi', n: all.filter(c => i ? c.due >= a && c.due < z : (c.due || 0) < z).length }; }), mx = Math.max(1, ...days.map(d => d.n));
  const due = all.filter(isDue).length;
  $('#view').innerHTML = `<div class="head"><h1>Ripasso</h1><button class="btn" id="addCard">${icon('plus')}Nuova carta</button></div>
    ${due ? `<button id="dueBar"><b>${due}</b><span>${due === 1 ? 'carta' : 'carte'} da ripassare oggi</span><strong>Inizia</strong></button>` : ''}
    ${all.length ? `<section class="week" aria-label="Carte nei prossimi sette giorni">${days.map(d => `<div><b>${d.n || ''}</b><i style="height:${d.n ? 8 + d.n / mx * 72 : 3}px"></i><span>${d.d}</span></div>`).join('')}</section>` +
      groups.map(g => { const k = g.c.filter(isDue).length; return `<section class="deck" style="--c:${g.b.color}"><header><h2>${esc(g.b.name)}</h2><button class="btn" data-deck="${g.b.id || ''}" data-all="${k ? 0 : 1}">${k ? 'Ripassa ' + k : 'Ripassa tutto'}</button></header>
      <div>${g.c.sort((a, b) => (a.due || 0) - (b.due || 0)).map(c => `<button class="crd" data-card="${c.id}">${c.q ? `<span>${esc(c.q)}</span>` : ''}${!c.q && (c.qi || c.ai) ? `<img src="${c.qi || c.ai}" alt="Carta con ritaglio" loading="lazy">` : ''}<small>${isDue(c) ? 'Da ripassare' : 'Il ' + dateIt(c.due)}</small></button>`).join('')}</div></section>`; }).join('') :
      '<div class="empty"><p>Nessuna carta. In una nota usa il lazo per cerchiare una formula, uno schema o una frase e scegli "Crea carta".</p></div>'}`;
}
async function editCard(c, isNew) {
  const src = c.note && S.notes.find(n => n.id === c.note);
  const pic = (u, t) => u ? `<img src="${u}" alt="${t}">` : '';
  const v = await dialog(isNew ? 'Nuova carta' : 'Modifica carta', `<label class="fld">Domanda<textarea id="cq" rows="2" placeholder="${c.qi ? 'Facoltativa: la domanda è lo schema coperto' : 'Cosa vuoi chiederti?'}">${esc(c.q)}</textarea></label>${pic(c.qi, 'Domanda')}
    <label class="fld">Risposta<textarea id="ca" rows="2" placeholder="${c.ai ? 'Facoltativa: la risposta è il ritaglio' : 'Scrivi la risposta'}">${esc(c.a)}</textarea></label>${pic(c.ai, 'Risposta')}
    <label class="fld">Quaderno<select id="cn"><option value="">Nessuno</option>${S.nbs.map(b => `<option value="${b.id}" ${b.id === c.nb ? 'selected' : ''}>${esc(b.name)}</option>`).join('')}</select></label>
    ${src && !isNew ? `<button type="button" class="btn" data-v="src">Apri la nota di origine</button>` : ''}`, [...(isNew ? [] : [{ t: 'Elimina', v: 'del', bad: 1 }]), { t: 'Salva', v: 'ok', pri: 1 }], () => $('#cq').focus());
  if (v === 'src') { route.pid = c.page; go('n-' + c.note); }
  if (v === 'del') { S.cards = S.cards.filter(x => x.id !== c.id); await DB.del('cards', c.id); toast('Carta eliminata.', ['Annulla', async () => { S.cards.push(c); await DB.put('cards', c); if (!E.note) home(); }]); }
  if (v === 'ok') {
    const q = $('#cq').value.trim(), a = $('#ca').value.trim();
    if (!q && !c.qi || !a && !c.ai) { toast('Servono una domanda e una risposta.'); return editCard({ ...c, q, a }, isNew); }
    const k = { ...c, q, a, nb: $('#cn').value || null }; S.cards = [...S.cards.filter(x => x.id !== c.id), k]; await DB.put('cards', k);
    if (isNew) toast('Carta aggiunta al ripasso.');
  }
}
const ST = { q: [], open: false, n: 0 };
function study(nb, all) {
  const cs = liveCards().filter(c => (nb === null || nb === undefined || c.nb === nb) && (all || isDue(c)));
  if (!cs.length) return;
  ST.q = cs.map(c => [Math.random(), c]).sort((a, b) => a[0] - b[0]).map(x => x[1]); ST.n = 0; ST.tot = cs.length; ST.open = false; ST.cram = all;
  $('#study').hidden = false; $('#home').inert = true; studyUi();
}
function endStudy() { $('#study').hidden = true; $('#home').inert = false; home(); }
function studyUi() {
  const c = ST.q[0], el = $('#study');
  if (!c) { el.innerHTML = `<div class="done"><h1>Ripasso finito</h1><p>${plural(ST.n, 'risposta', 'risposte')} su ${plural(ST.tot, 'carta', 'carte')}. Le prossime ti aspettano quando stai per dimenticarle.</p><button class="btn pri" data-s="x">Torna alle note</button></div>`; $('.btn', el).focus(); return; }
  const side = (t, i) => (t ? `<p>${esc(t)}</p>` : '') + (i ? `<img src="${i}" alt="Ritaglio dagli appunti">` : ''), fmt = g => { const d = nextIvl(c, g); return d ? plural(d, 'giorno', 'giorni') : 'tra poco'; };
  el.innerHTML = `<header><button class="ic" data-s="x" aria-label="Esci dal ripasso">${icon('x')}</button><div class="bar"><i style="width:${(1 - ST.q.length / Math.max(ST.tot, ST.q.length)) * 100}%"></i></div><span>${ST.q.length}</span></header>
    <div class="flash"><div>${ST.open && c.qi && c.ai ? (c.q ? `<p>${esc(c.q)}</p>` : '') : side(c.q, c.qi)}</div>${ST.open ? `<div class="ans">${side(c.a, c.ai)}</div>` : ''}</div>
    <footer>${ST.open ? ['Di nuovo', 'Difficile', 'Bene', 'Facile'].map((t, g) => `<button data-g="${g}">${t}<small>${fmt(g)}</small></button>`).join('') : '<button class="btn pri" data-s="show">Mostra risposta</button>'}</footer>`;
}
async function answer(g) {
  const c = ST.q.shift(), k = grade(c, g); ST.n++; ST.open = false;
  S.cards = S.cards.map(x => x.id === c.id ? k : x); if (!g) ST.q.splice(Math.min(3, ST.q.length), 0, k);
  studyUi(); await DB.put('cards', k).catch(() => { });
}
$('#study').onclick = e => {
  const b = e.target.closest('button');
  if (!b) { if (!ST.open && e.target.closest('.flash')) { ST.open = true; studyUi(); } return; }
  if (b.dataset.g) return answer(+b.dataset.g);
  if (b.dataset.s === 'x') endStudy(); else { ST.open = true; studyUi(); }
};
addEventListener('keydown', e => {
  if ($('#study').hidden || $('#dlg').open) return;
  if (e.key === 'Escape') endStudy();
  else if (!ST.open && ST.q.length && (e.key === ' ' || e.key === 'Enter')) { e.preventDefault(); ST.open = true; studyUi(); }
  else if (ST.open && '1234'.includes(e.key)) answer(+e.key - 1);
});

/* Timer 25/5 */
const T = pref.get('timer', { mode: 'c', left: 1500, end: 0 }), LEN = { c: 1500, p: 300 };
const dayKey = () => new Date().toLocaleDateString('sv');
function tick() {
  if (T.end) {
    const l = (T.end - Date.now()) / 1000;
    if (l <= 0) {
      const wasC = T.mode === 'c';
      if (wasC) { const d = pref.get('min', {}); pref.set('min', { [dayKey()]: (d[dayKey()] || 0) + 25 }); }
      T.mode = wasC ? 'p' : 'c'; T.left = LEN[T.mode]; T.end = 0; pref.set('timer', T); beep();
      toast(wasC ? '25 minuti fatti. Pausa di 5 minuti?' : 'Pausa finita.', ['Avvia', () => timerGo()]);
    } else T.left = l;
  }
  $('#tLeft').textContent = $('#eTimer').textContent = mmss(T.left); $('#eTimer').hidden = !T.end;
  $('#tMode').textContent = T.mode === 'c' ? 'Concentrazione' : 'Pausa'; $('#tGo').textContent = T.end ? 'Pausa' : 'Avvia';
  const m = pref.get('min', {})[dayKey()] || 0; $('#tDay').textContent = m ? `Oggi ${m} minuti di studio` : 'Sessioni da 25 minuti';
}
let ac;
function timerGo() { try { ac ||= new (window.AudioContext || window.webkitAudioContext)(); ac.resume(); } catch { } if (T.end) { T.left = (T.end - Date.now()) / 1000; T.end = 0; } else T.end = Date.now() + T.left * 1000; pref.set('timer', T); tick(); }
function beep() { if (ac) try { [0, .25, .5].forEach(d => { const o = ac.createOscillator(), g = ac.createGain(); o.frequency.value = 880; g.gain.setValueAtTime(.15, ac.currentTime + d); g.gain.exponentialRampToValueAtTime(.001, ac.currentTime + d + .2); o.connect(g).connect(ac.destination); o.start(ac.currentTime + d); o.stop(ac.currentTime + d + .2); }); } catch { } }
$('#tGo').onclick = timerGo;
$('#tReset').onclick = () => { T.mode = 'c'; T.left = LEN.c; T.end = 0; pref.set('timer', T); tick(); };
setInterval(tick, 500);

/* Backup */
$('#backup').onclick = async () => {
  const v = await dialog('Backup', `<p>Le note stanno solo su questo dispositivo. Salva ogni tanto un file di backup in File o iCloud Drive: contiene tutto, anche audio e PDF.</p><div class="menu"><button data-v="out">${icon('save')}Crea backup</button><button data-v="in">${icon('restore')}Ripristina da un backup</button></div><small>Quadretti versione ${VERSION}</small>`);
  if (v === 'in') $('#fBk').click();
  if (v === 'out') { toast('Preparo il backup…'); try { if (await deliver(await makeBackup(), `quadretti-${dayKey()}.json`)) { pref.set('backup', Date.now()); side(); toast('Backup salvato.'); } } catch { toast('Backup non riuscito.'); } }
};
$('#fBk').onchange = async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  try { toast('Ripristino…'); const n = await readBackup(f); await loadAll(); home(); toast(`${plural(n, 'nota ripristinata', 'note ripristinate')}.`); }
  catch { await loadAll(); home(); toast('Questo file non è un backup completo di Quadretti.'); }
};

/* Primo avvio: una nota di esempio, eliminabile */
async function seed() {
  let sd = 7; const rnd = () => (sd = sd * 16807 % 2147483647) / 2147483647 - .5;
  const st = (k, c, w, pts) => ({ id: uid(), k, c, w, t: 0, p: pts.flatMap(([x, y], i) => [r1(x), r1(y), k === 'hi' ? .5 : r1(.45 + .15 * Math.sin(i / 7))]) });
  const ell = (cx, cy, rx, ry, c, w, a0 = 0, a1 = 6.4) => { const n = Math.ceil((rx + ry) / 4) + 8, p = rnd() * 6; return st('pen', c, w, [...Array(n + 1)].map((_, i) => { const a = a0 + (a1 - a0) * i / n, q = 1 + .018 * Math.sin(3 * a + p); return [cx + rx * q * Math.cos(a), cy + ry * q * Math.sin(a)]; })); };
  const ln = (x, y, x2, y2, c, w, k = 'pen') => { const n = Math.max(4, Math.hypot(x2 - x, y2 - y) / 12 | 0); return st(k, c, w, [...Array(n + 1)].map((_, i) => [x + (x2 - x) * i / n + rnd() * 1.2, y + (y2 - y) * i / n + rnd() * 1.2])); };
  const B = '#1b1f2e', U = '#2340c4', R = '#d7263d', G = '#0b8457', V = '#7b2cbf';
  const cx = 330, cy = 440, s = [ell(cx, cy, 236, 176, U, 4), ell(cx, cy, 226, 166, U, 1.6), ell(cx - 30, cy - 14, 78, 66, V, 3.4), ell(cx - 18, cy - 4, 24, 21, V, 3)];
  for (let i = 0; i < 7; i++) s.push(ell(cx - 18 + rnd() * 26, cy - 4 + rnd() * 22, 3, 3, V, 2.6));
  for (const [x, y, w] of [[cx + 128, cy - 66, 1], [cx - 150, cy + 74, .9], [cx + 70, cy + 112, .85]]) {
    s.push(ell(x, y, 44 * w, 22 * w, R, 3));
    s.push(st('pen', R, 2.2, [...Array(40)].map((_, i) => [x - 34 * w + i * 1.75 * w, y + 12 * w * Math.sin(i / 2.1)])));
  }
  for (let j = 0; j < 4; j++) s.push(st('pen', G, 2.6, [...Array(26)].map((_, i) => [cx + 62 + j * 13 + 9 * Math.sin(i / 3 + j), cy - 20 + i * 3.4])));
  for (let i = 0; i < 26; i++) { const a = i * 1.7, q = .55 + .35 * Math.abs(rnd() * 2); s.push(ell(cx + 200 * q * Math.cos(a), cy + 146 * q * Math.sin(a), 1.6, 1.6, B, 2.2)); }
  s.push(ln(cx + 172, cy - 72, 610, 316, B, 1.6), ln(cx - 14, cy - 78, 262, 238, B, 1.6), ln(cx + 116, cy + 24, 610, 440, B, 1.6), ln(cx + 212, cy + 82, 610, 562, B, 1.6), ln(60, 134, 402, 132, U, 3));
  s.push(ln(62, 790, 330, 790, '#ffd800', 22, 'hi'), ln(282, 756, 520, 756, '#ff8ac2', 22, 'hi'));
  const tx = (x, y, w, sz, c, text) => ({ id: uid(), k: 'text', x, y, w, s: sz, c, text }), tp = (x, y, w, h) => ({ id: uid(), k: 'tape', x, y, w, h, open: false });
  const items = [tx(60, 84, 700, 42, U, 'La cellula animale'), tx(60, 150, 700, 24, B, 'Nota di esempio: tocca le strisce gialle per scoprire i nomi.'),
    tx(616, 298, 180, 27, R, 'mitocondrio'), tx(210, 204, 180, 27, V, 'nucleo'), tx(616, 422, 200, 27, G, 'reticolo\nendoplasmatico'), tx(616, 546, 190, 27, U, 'membrana'),
    tp(612, 296, 150, 38), tp(204, 202, 88, 38), tp(612, 422, 176, 72), tp(612, 546, 122, 38),
    tx(60, 696, 700, 34, B, 'Da ricordare'),
    tx(60, 740, 700, 26, B, 'Il mitocondrio produce energia sotto forma di ATP\ncon la respirazione cellulare. Il nucleo custodisce il DNA.\nI ribosomi (i puntini) costruiscono le proteine.'),
    tx(60, 880, 700, 26, G, 'Prova tu: cerchia il disegno con il lazo e scegli "Crea carta".')];
  const nb = { id: uid(), name: 'Biologia', color: COLORS[2], created: Date.now() };
  await DB.put('notebooks', nb);
  const pid = uid(), n = await createNote({ title: 'La cellula (esempio)', nb: nb.id, paper: 'quad' }, [{ id: pid, paper: 'quad', strokes: s, items }]);
  for (const [q, a] of [['Che cosa produce il mitocondrio?', 'ATP, con la respirazione cellulare.'], ['Dove si trova il DNA in una cellula animale?', 'Nel nucleo, e in piccola parte nei mitocondri.'], ['Che cosa fanno i ribosomi?', 'Costruiscono le proteine.']])
    await DB.put('cards', { id: uid(), nb: nb.id, note: n.id, page: pid, q, a, reps: 0, ivl: 0, ease: 2.5, due: Date.now() });
}

async function loadAll() {
  const [nbs, notes, cards] = await Promise.all(['notebooks', 'notes', 'cards'].map(s => DB.all(s)));
  S.nbs = nbs.sort((a, b) => a.created - b.created); S.notes = notes; S.cards = cards;
}
(async () => {
  paintIcons(document);
  const ok = await DB.open();
  await loadAll();
  if (!S.notes.length && !S.nbs.length && (!ok || !pref.get('seeded', false))) { await seed(); pref.set('seeded', true); await loadAll(); }
  tick(); await route();
  if (!ok) toast('Archivio del browser non disponibile: in questa finestra le note non vengono salvate.');
  navigator.storage?.persist?.().catch(() => { });
  if ('serviceWorker' in navigator && !window.claude && location.protocol.startsWith('http')) {
    const had = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (had) toast('Nuova versione pronta.', ['Aggiorna', async () => { await flush(); location.reload(); }]); });
    navigator.serviceWorker.register('sw.js').then(r => document.addEventListener('visibilitychange', () => { if (!document.hidden) r.update().catch(() => { }); })).catch(() => { });
  }
})();
