'use strict';
/* Quaderni: copertine disegnate, scelta di carta, colore, formato e orientamento delle pagine. */

const COVERS = { tinta: 'Tinta unita', marmo: 'Marmorizzata', quadri: 'Vichy', righe: 'Righe', punti: 'Pois', onde: 'Onde', geo: 'Geometrica', foglie: 'Foglie', monti: 'Montagne', stelle: 'Stelle' };
const mix = (a, b, t) => '#' + [1, 3, 5].map(i => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - t) + parseInt(b.slice(i, i + 2), 16) * t).toString(16).padStart(2, '0')).join('');

/* Ogni copertina è un piccolo SVG calcolato dal colore del quaderno (150 × 200) */
function coverArt(k, c) {
  let sd = 11; const rnd = () => (sd = sd * 16807 % 2147483647) / 2147483647;
  const d = mix(c, '#000000', .28), l = mix(c, '#ffffff', .28), ll = mix(c, '#ffffff', .68), n = (m, f) => [...Array(m)].map((_, i) => f(i)).join('');
  const bg = f => `<rect width="150" height="200" fill="${f}"/>`;
  const art = {
    tinta: () => bg(c) + `<rect x="9" y="9" width="132" height="182" rx="5" fill="none" stroke="${l}" stroke-width="1.5" stroke-dasharray="5 4"/>`,
    marmo: () => bg('#191a1f') + n(210, () => { const x = rnd() * 150, y = rnd() * 200, r = 2 + rnd() * 5; return `<ellipse cx="${x | 0}" cy="${y | 0}" rx="${r.toFixed(1)}" ry="${(r * (.3 + rnd() * .5)).toFixed(1)}" fill="#f4f4f0" transform="rotate(${rnd() * 180 | 0} ${x | 0} ${y | 0})"/>`; }) + `<rect width="24" height="200" fill="${c}"/>`,
    quadri: () => bg(ll) + n(5, i => `<rect x="${i * 30}" width="15" height="200" fill="${c}" opacity=".5"/>`) + n(7, i => `<rect y="${i * 30}" width="150" height="15" fill="${c}" opacity=".5"/>`),
    righe: () => bg(c) + n(12, i => `<path d="M${-60 + i * 30} 210L${50 + i * 30} -10" stroke="${i % 2 ? l : ll}" stroke-width="${i % 2 ? 12 : 4}"/>`),
    punti: () => bg(c) + n(9, y => n(6, x => `<circle cx="${x * 28 + (y % 2) * 14}" cy="${y * 25}" r="6.5" fill="${ll}"/>`)),
    onde: () => bg(ll) + n(7, i => { const y = 30 + i * 27, a = 9 + i; return `<path d="M0 ${y}C25 ${y - a * 2} 50 ${y - a * 2} 75 ${y}S125 ${y + a * 2} 150 ${y}V200H0Z" fill="${mix(ll, d, (i + 1) / 7)}"/>`; }),
    geo: () => { const p = [c, l, ll, d, '#ffdf3d', '#ffffff']; return bg(ll) + n(12, i => { const x = i % 3 * 50, y = (i / 3 | 0) * 50, a = p[rnd() * 6 | 0], b = p[rnd() * 6 | 0], t = rnd() * 4 | 0; return `<rect x="${x}" y="${y}" width="50" height="50" fill="${a}"/>` + [`<path d="M${x} ${y}h50a50 50 0 0 1-50 50z" fill="${b}"/>`, `<circle cx="${x + 25}" cy="${y + 25}" r="17" fill="${b}"/>`, `<path d="M${x} ${y + 50}L${x + 50} ${y}V${y + 50}z" fill="${b}"/>`, `<path d="M${x} ${y + 25}a25 25 0 0 1 50 0z" fill="${b}"/>`][t]; }); },
    foglie: () => bg(d) + n(5, j => { const x = 14 + j * 32, up = j % 2 ? 205 : 170; return `<path d="M${x} ${up}q${j % 2 ? 9 : -9}-70 0-150" stroke="${l}" stroke-width="2" fill="none"/>` + n(8, i => { const y = up - 14 - i * 17, s = i % 2 ? 1 : -1, r = 13 - i * .7; return `<path d="M${x} ${y}q${s * r * .5}${-r} ${s * r * 1.35}${-r * .9}q${-s * r * .2} ${r * .9} ${-s * r * 1.35} ${r * .9}z" fill="${(i + j) % 3 ? l : ll}"/>`; }); }),
    monti: () => bg(ll) + `<circle cx="108" cy="52" r="19" fill="#ffdf3d"/><path d="M0 140L38 82 62 114 98 66 150 134V200H0Z" fill="${l}"/><path d="M98 66L84 85l9 5 6-6 8 8 9-3Z" fill="#fff"/><path d="M0 164L30 126 66 160 104 118 150 166V200H0Z" fill="${c}"/><path d="M0 184Q40 158 80 178T150 172V200H0Z" fill="${d}"/>`,
    stelle: () => { const s = [[24, 128], [48, 146], [70, 134], [94, 152], [118, 140], [126, 166], [100, 176]]; return bg(mix(c, '#05060f', .66)) + n(60, () => `<circle cx="${rnd() * 150 | 0}" cy="${rnd() * 200 | 0}" r="${(.5 + rnd() * .9).toFixed(1)}" fill="#fff" opacity="${(.4 + rnd() * .6).toFixed(1)}"/>`) + `<path d="M${s.join('L')}L${s[3]}" fill="none" stroke="${ll}" stroke-width=".9"/>` + s.map(q => `<circle cx="${q[0]}" cy="${q[1]}" r="2.7" fill="#fff"/>`).join('') + `<path d="M112 22a17 17 0 1 0 14 27a14 14 0 0 1-14-27z" fill="#ffdf3d"/>`; }
  };
  return `<svg viewBox="0 0 150 200" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${(art[k] || art.tinta)()}</svg>`;
}
const coverHtml = (b, label = true) => `<div class="cov ${b.sheet?.land ? 'land' : ''}">${b.cover?.k === 'foto' && b.cover.img ? `<img src="${b.cover.img}" alt="">` : coverArt(b.cover?.k, b.color)}${label ? `<b>${esc(b.name || 'Senza nome')}</b>` : ''}</div>`;

/* Scelta della pagina: rigatura, colore, orientamento, formato */
function sheetPicker(el, sh, cb) {
  const chip = (g, v, t, on) => `<button type="button" class="chip" data-g="${g}" data-x="${v}" aria-pressed="${on}">${t}</button>`;
  const fm = sh.land ? [...Object.keys(FORMATS), 'schermo'] : Object.keys(FORMATS), mm = FORMATS[sh.fmt];
  el.innerHTML = `<div class="opt"><span>Rigatura</span><div>${Object.entries(PAPERS).map(([k, t]) => chip('paper', k, t, k === sh.paper)).join('')}</div></div>
    <div class="opt"><span>Colore della pagina<em>${COLS[sh.col][1]}</em></span><div class="pcs">${Object.entries(COLS).map(([k, v]) => `<button type="button" class="pc" data-g="col" data-x="${k}" style="--c:${v[0]}" aria-label="${v[1]}" aria-pressed="${k === sh.col}"></button>`).join('')}</div></div>
    <div class="opt"><span>Orientamento</span><div class="seg two"><button type="button" data-g="land" data-x="" aria-pressed="${!sh.land}">Verticale</button><button type="button" data-g="land" data-x="1" aria-pressed="${sh.land}">Orizzontale</button></div></div>
    <div class="opt"><span>Formato<em>${mm ? (sh.land ? mm[1] + ' × ' + mm[0] : mm.join(' × ')) + ' mm' : 'Riempie lo schermo di questo iPad'}</em></span><div>${fm.map(k => chip('fmt', k, k === 'schermo' ? 'Schermo' : k, k === sh.fmt)).join('')}</div></div>`;
  el.onclick = e => {
    const b = e.target.closest('[data-g]'); if (!b) return;
    const { g, x } = b.dataset;
    sh[g] = g === 'land' ? !!x : x;
    if (!sh.land && sh.fmt === 'schermo') sh.fmt = 'A4';
    sheetPicker(el, sh, cb); $(`[data-g="${g}"][data-x="${x}"]`, el)?.focus({ preventScroll: true }); cb?.();
  };
}
function sheetPreview(c, sh, bw = 170, bh = 210) {
  const p = blank(sh), k = Math.min(bw / p.w, bh / p.h), x = c.getContext('2d');
  c.width = p.w * k * 2; c.height = p.h * k * 2; c.style.width = p.w * k + 'px'; c.style.height = p.h * k + 'px';
  x.setTransform(k * 2, 0, 0, k * 2, 0, 0); drawPaper(x, p);
  // due righe di scrittura per capire le proporzioni e il contrasto
  const st = { k: 'pen', c: inkOn('#2340c4', p), w: 3 / Math.max(.35, k * 1.6), n: 'biro', f: .3, p: [] }, m = Math.min(p.w, p.h) * .28;
  for (let j = 0; j < 2; j++) { st.p = []; for (let i = 0; i <= 80; i++) st.p.push(m + (p.w - m * 1.6) * (j ? .6 : 1) * i / 80 - 9 * Math.sin(i * .75), p.h * (.34 + j * .13) - 11 * Math.cos(i * .75), 1); drawStroke(x, st); }
}
const DEF = { paper: 'quad', col: 'bianco', fmt: 'A4', land: false };
const okSheet = s => ({ paper: PAPERS[s?.paper] ? s.paper : 'quad', col: COLS[s?.col] ? s.col : 'bianco', land: !!s?.land, fmt: FORMATS[s?.fmt] || (s?.fmt === 'schermo' && s?.land) ? s.fmt : 'A4' });

async function askSheet(title, sh, ok, extra = '') {
  sh = okSheet(sh);
  const v = await dialog(title, `<div class="two-col"><div class="pv"><canvas id="shPv"></canvas></div><div><div id="shPick" class="opts"></div>${extra}</div></div>`, [{ t: ok, v: 'ok', pri: 1 }], d => {
    d.classList.add('wide'); const pv = () => sheetPreview($('#shPv'), sh); sheetPicker($('#shPick'), sh, pv); pv();
  });
  return v ? sh : null;
}

/* Foto come copertina: ritagliata e rimpicciolita, resta dentro il quaderno e quindi nel backup */
function pickCover() {
  return new Promise(res => {
    const f = $('#fCov');
    f.onchange = async () => {
      const file = f.files[0]; f.value = '';
      if (!file) return res(null);
      try {
        const im = new Image(), u = URL.createObjectURL(file); im.src = u; await im.decode();
        const c = document.createElement('canvas'); c.width = 480; c.height = 640;
        const k = Math.max(480 / im.width, 640 / im.height); c.getContext('2d').drawImage(im, (480 - im.width * k) / 2, (640 - im.height * k) / 2, im.width * k, im.height * k);
        URL.revokeObjectURL(u); res(c.toDataURL('image/jpeg', .8));
      } catch { toast('Immagine non leggibile.'); res(null); }
    };
    f.click();
  });
}

async function editNb(b) {
  const isNew = !b; b ||= { id: uid(), name: '', color: COLORS[S.nbs.length % COLORS.length], created: Date.now() };
  const t = { name: b.name, color: b.color, cover: b.cover || { k: isNew ? Object.keys(COVERS)[S.nbs.length % 10] : 'tinta' }, sheet: okSheet(b.sheet || pref.get('sheet', DEF)) };
  let photo = b.cover?.img || null;
  const v = await dialog(isNew ? 'Nuovo quaderno' : 'Modifica quaderno', `<div class="two-col"><div class="pv"><div id="nbPv"></div><canvas id="shPv" hidden></canvas></div>
    <div><div class="seg two" id="nbTab"><button type="button" data-tab="0" aria-pressed="true">Copertina</button><button type="button" data-tab="1" aria-pressed="false">Pagine</button></div>
    <div id="tab0" class="opts"><label class="fld">Nome<input id="nbName" value="${esc(b.name)}" placeholder="Es. Biologia" autocomplete="off" maxlength="60"></label><div class="opt"><span>Colore</span><div class="sws" id="nbCol"></div></div><div class="opt"><span>Copertina</span><div class="covs" id="nbCov"></div></div></div>
    <div id="tab1" class="opts" hidden><p>Le nuove note di questo quaderno useranno questa pagina. Quelle già scritte non cambiano.</p><div id="shPick" class="opts"></div></div></div></div>`,
    [...(isNew ? [] : [{ t: 'Elimina', v: 'del', bad: 1 }]), { t: 'Salva', v: 'ok', pri: 1 }], d => {
      d.classList.add('wide');
      const prev = () => { $('#nbPv').innerHTML = coverHtml(t); sheetPreview($('#shPv'), t.sheet); };
      const draw = () => {
        $('#nbCol').innerHTML = COLORS.map(k => `<button type="button" class="sw" data-c="${k}" style="--c:${k}" aria-label="Colore ${k}" aria-pressed="${k === t.color}"></button>`).join('');
        $('#nbCov').innerHTML = Object.entries(COVERS).map(([k, n]) => `<button type="button" data-cv="${k}" aria-label="${n}" aria-pressed="${k === t.cover.k}">${coverArt(k, t.color)}</button>`).join('') + `<button type="button" data-cv="foto" class="ph" aria-pressed="${t.cover.k === 'foto'}">${photo ? `<img src="${photo}" alt="">` : icon('plus')}<span>Foto</span></button>`;
        prev();
      };
      draw(); sheetPicker($('#shPick'), t.sheet, prev);
      $('#nbName').oninput = e => { t.name = e.target.value; prev(); };
      $('#nbTab').onclick = e => { const k = e.target.dataset.tab; if (!k) return; $$('#nbTab button').forEach(x => x.setAttribute('aria-pressed', x.dataset.tab === k)); $('#tab0').hidden = $('#nbPv').hidden = k === '1'; $('#tab1').hidden = $('#shPv').hidden = k === '0'; };
      $('#nbCol').onclick = e => { const k = e.target.dataset.c; if (k) { t.color = k; draw(); } };
      $('#nbCov').onclick = async e => {
        const k = e.target.closest('[data-cv]')?.dataset.cv; if (!k) return;
        if (k === 'foto') { const im = photo && t.cover.k !== 'foto' ? photo : await pickCover(); if (!im || !d.open) return; photo = im; t.cover = { k, img: im }; } else t.cover = { k };
        draw();
      };
      if (isNew) $('#nbName').focus();
    });
  if (v === 'ok') {
    Object.assign(b, { ...t, name: t.name.trim() || 'Senza nome' });
    if (isNew) S.nbs.push(b);
    await DB.put('notebooks', b); isNew ? go('q-' + b.id) : home();
  }
  if (v === 'del') await deleteNb(b);
}
