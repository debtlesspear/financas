import { SCENES } from './scene.js';
import {
  cyclePeriod, CAT_NAMES, natOf, setCats, resolveCat, catIcon, DEFAULT_CATS, OUTROS, norm, mkey, brl, brlS, brlK, parseBRL, r2, iso, parseISO, ym, ymAdd, ymLabel,
  dmLabel, daysIn, fatKeyFor, categorize, counts, shareOf, splitOf, setEu, byMonthCat, normal, parcelSeries,
  parcelProjection, recorrentes, forecast, matchRows, catDaFala, lerLinha,
} from './engine.js';

const VERSION = '4.0.0';
const KEY = 'financas.v1';
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const todayStr = () => iso(new Date());
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const sum = (a, f) => a.reduce((s, x) => s + f(x), 0);
// "IFD*M H HAMBURGUERIA" -> "Ifd*M H Hamburgueria": só mexe no que veio todo em maiúsculas.
const nice = (d) => {
  const s = String(d || '').replace(/\s+/g, ' ').trim();
  if (s !== s.toUpperCase() || !/[A-Z]/.test(s)) return s;
  return s.toLowerCase().replace(/(^|[\s*.\-/])(\p{L})/gu, (m, a, b) => a + b.toUpperCase()).replace(/ (D[aeo]s?|E) (?=\S)/g, (m) => m.toLowerCase());
};

/* ---------- estado ---------- */
const blank = () => ({
  v: 3,
  cfg: { cats: DEFAULT_CATS.map((c) => ({ ...c })), catAlias: {}, eu: '', fech: 28, venc: 6, pix: '', fones: {}, favCartoes: [], pessoas: [], cartoes: {}, regras: [], orc: {}, rec: [], saldo: null, saldoEm: null, cortes: {}, pagos: {}, backupEm: null },
  fat: {},
  tx: [],
  inv: [],
});
let S = load();
try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { /* sem espaço: segue só na memória */ }
function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return blank();
    return migrate(JSON.parse(raw));
  } catch { return blank(); }
}
// Junta com os padrões e leva categorias antigas para as enxutas.
function migrate(s) {
  const b = blank();
  const old = !s.cfg?.cats;
  const o = { ...b, ...s, cfg: { ...b.cfg, ...(s.cfg || {}) } };
  setCats(o.cfg.cats, o.cfg.catAlias);
  if (old || o.v < 3) {
    for (const t of o.tx) if (t.tipo !== 'Receita') { t.cat = resolveCat(t.cat); t.nat = natOf(t.cat); }
    for (const r of o.cfg.regras) r.cat = resolveCat(r.cat);
    for (const c of Object.values(o.cfg.cartoes)) if (c.cat) c.cat = resolveCat(c.cat);
    const orc = {};
    for (const [c, v] of Object.entries(o.cfg.orc || {})) if (v) { const n = resolveCat(c); orc[n] = (orc[n] || 0) + v; }
    o.cfg.orc = orc;
    o.v = 3;
  }
  // Marca o que você lançou à mão e depois se juntou à fatura: continua no seu mês.
  // Nos dados antigos, o lançamento à mão gravou a categoria antes do cartão; a linha do PDF, depois.
  if (!o.cfg.lancOk) {
    for (const t of o.tx) if (t.origem === 'pdf' && !t.lanc) { const ks = Object.keys(t); if (ks.indexOf('cat') < ks.indexOf('cartao')) t.lanc = true; }
    o.cfg.lancOk = true;
  }
  return o;
}
function save() {
  localStorage.setItem(KEY, JSON.stringify(S));
  if (navigator.storage?.persist) navigator.storage.persist().catch(() => {});
}
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const eu = () => S.cfg.eu || 'Eu';
const pessoas = () => { const p = [...S.cfg.pessoas]; if (S.cfg.eu && !p.includes(S.cfg.eu)) p.unshift(S.cfg.eu); return p; };
const byPessoas = (list) => { const ps = pessoas(); return [...new Set(list)].sort((a, b) => (ps.indexOf(a) + 1 || 99) - (ps.indexOf(b) + 1 || 99)); };

/* ---------- cores e nomes curtos ---------- */
const PAL = ['sage', 'peach', 'butter', 'lav', 'sky', 'rose', 'mint', 'sand'];
const TONES = {
  sage: ['#E3EFE6', '#A9CFB4', '#2F5B41'], peach: ['#FBE6DA', '#F2B699', '#8A4A2C'], butter: ['#FAF0D2', '#EBD18A', '#6E5816'],
  lav: ['#ECE7F7', '#C3B6E6', '#55448A'], sky: ['#E1EDF6', '#A6C8E2', '#2D5878'], rose: ['#F8E3E8', '#EAB0BF', '#8A3B52'],
  mint: ['#DDF2EC', '#9DD7C6', '#25624F'], sand: ['#F1E9DC', '#D7C4A4', '#6B5532'],
};
const catTone = (c) => (c === 'Receita' ? 'mint' : PAL[Math.max(0, CAT_NAMES.indexOf(c)) % PAL.length]);
const perTone = (p) => {
  const tom = S.cfg.tom || (S.cfg.tom = {});
  if (!tom[p]) { const i = pessoas().indexOf(p); if (i < 0) return 'sand'; tom[p] = PAL[i % PAL.length]; }
  return tom[p];
};
// Bolinha da pessoa: foto (se tiver) ou, sem ela, as iniciais.
function avHtml(p, ab, tag = 'span', attrs = '') {
  const foto = (S.cfg.fotos || {})[p], fr = 'fr-circulo';
  const inner = foto ? `<img src="${esc(foto)}" alt="">` : esc((ab || abbrs())[p] || p.slice(0, 2));
  return `<${tag} class="av ${fr}${foto ? ' ph' : ''} t-${perTone(p)}" ${attrs}>${inner}</${tag}>`;
}
function abbrs() {
  const ps = pessoas(), out = {};
  for (const p of ps) {
    const n = norm(p);
    let len = 1;
    while (len < n.length && ps.some((o) => o !== p && norm(o).startsWith(n.slice(0, len)))) len++;
    out[p] = p.slice(0, Math.max(len, 2));
  }
  return out;
}

/* ---------- utilidades de tela ---------- */
let flashT, undoFn = null;
function flash(msg, kind = 'ok', undo = null) {
  const el = $('#flash');
  undoFn = undo;
  el.className = 'toast ' + kind;
  el.innerHTML = `<span>${esc(msg)}</span>${undo ? '<button type="button">Desfazer</button>' : ''}`;
  el.hidden = false;
  clearTimeout(flashT);
  flashT = setTimeout(() => { el.hidden = true; undoFn = null; }, undo ? 6500 : 4200);
}
$('#flash').addEventListener('click', (e) => {
  if (e.target.closest('button') && undoFn) { const f = undoFn; undoFn = null; f(); }
  $('#flash').hidden = true;
});
function opts(sel, list, val) {
  sel.innerHTML = list.map(([v, l]) => `<option value="${esc(v)}">${esc(l)}</option>`).join('');
  if (val != null && list.some(([v]) => v === val)) sel.value = val;
}
const cardRank = (c) => ((c.quem || []).includes(S.cfg.eu) || !(c.quem || []).length ? 0 : 1);
const cardsSorted = () => Object.entries(S.cfg.cartoes).sort(([fa, a], [fb, b]) => cardRank(a) - cardRank(b) || (a.nome || fa).localeCompare(b.nome || fb));
const cardLabel = (c) => { if (!c) return 'Pix/débito'; const n = (S.cfg.cartoes[c]?.nome || '').trim(); return !n ? `final ${c}` : n.includes(c) ? n : `${n} ${c}`; };
const vencOf = (k) => (S.fat[k]?.venc) || `${k}-${String(Math.min(S.cfg.venc || 6, daysIn(k))).padStart(2, '0')}`;
const defaultQuem = (card) => (card && S.cfg.cartoes[card]?.quem?.length ? [...S.cfg.cartoes[card].quem] : S.cfg.eu ? [S.cfg.eu] : []);
const isPend = (t) => !t.off && (!t.quem?.length || t.conf);
function chipsPessoas(sel, { full = true, lg = false, extra = [], so = null } = {}) {
  const ab = abbrs();
  return byPessoas([...(so || pessoas()), ...extra]).map((p) => `<button type="button" class="pc t-${perTone(p)}${lg ? ' lg' : ''}" data-p="${esc(p)}" aria-pressed="${sel.includes(p)}" title="${esc(p)}">${esc(full ? p : (ab[p] || p.slice(0, 3)))}</button>`).join('');
}

/* ---------- janelas: sobem, descem e acompanham o dedo ---------- */
function abre(id) { const d = $('#' + id); $('#flash').hidden = true; clearTimeout(d._sai); d.classList.remove('sai'); $('.sheet', d).style.cssText = ''; d.hidden = false; $('.sheet', d).scrollTop = 0; }
function fecha(id) {
  const d = $('#' + id); if (d.hidden || d.classList.contains('sai')) return;
  if (d.contains(document.activeElement)) document.activeElement.blur();
  const fim = () => { d.hidden = true; d.classList.remove('sai'); $('.sheet', d).style.cssText = ''; };
  if (reduced) { fim(); return; }
  d.classList.add('sai'); d._sai = setTimeout(fim, 240);
}
// Puxar para baixo, a partir do topo da janela, fecha.
$$('.dlg').forEach((d) => {
  const sh = $('.sheet', d); let g = null;
  sh.addEventListener('touchstart', (e) => {
    g = e.touches.length > 1 || sh.scrollTop > 0 || e.target.closest('.crop,input[type=range],select') ? null
      : { x: e.touches[0].clientX, y: e.touches[0].clientY, t: Date.now(), on: false, dy: 0 };
  }, { passive: true });
  sh.addEventListener('touchmove', (e) => {
    if (!g) return;
    const dx = e.touches[0].clientX - g.x, dy = e.touches[0].clientY - g.y;
    if (!g.on) {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      if (dy <= Math.abs(dx)) { g = null; return; }
      g.on = true; sh.classList.add('puxa');
    }
    e.preventDefault(); g.dy = Math.max(0, dy); sh.style.transform = `translateY(${g.dy}px)`;
  }, { passive: false });
  const solta = (e) => {
    const a = g; g = null; if (!a?.on) return;
    sh.classList.remove('puxa');
    if (e.type === 'touchend' && (a.dy > 120 || (a.dy > 40 && a.dy / (Date.now() - a.t) > 0.6))) fecha(d.id);
    else sh.style.transform = '';
  };
  sh.addEventListener('touchend', solta); sh.addEventListener('touchcancel', solta);
});

/* ---------- navegação ---------- */
let tab = 'hoje', mPane = '';
// Entrada suave de uma tela (só ao trocar de tela, não a cada atualização).
function entra(el, dir = 0) {
  if (!el) return;
  el.style.setProperty('--dx', dir * 34 + 'px');
  el.classList.remove('enter'); void el.offsetWidth; el.classList.add('enter');
  clearTimeout(el._en); el._en = setTimeout(() => el.classList.remove('enter'), 900);
}
// Número que desliza até o valor novo.
function contaAte(el, v) {
  const de = el._v ?? v; el._v = v;
  if (de === v || matchMedia('(prefers-reduced-motion: reduce)').matches) { el.textContent = brl(v); return; }
  const t0 = performance.now(), dur = 520;
  cancelAnimationFrame(el._raf);
  const step = (t) => {
    const p = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - p, 3);
    el.textContent = brl(Math.round((de + (v - de) * e) * 100) / 100);
    if (p < 1) el._raf = requestAnimationFrame(step);
  };
  el._raf = requestAnimationFrame(step);
}
// Tema: automático (segue o iPhone), claro ou escuro.
function aplicaTema() {
  const t = S.cfg.tema || 'auto', root = document.documentElement;
  if (t === 'auto') delete root.dataset.theme; else root.dataset.theme = t === 'claro' ? 'light' : 'dark';
  if (S.cfg.cor && S.cfg.cor !== 'salvia') root.dataset.accent = S.cfg.cor; else delete root.dataset.accent;
  root.classList.toggle('sem-fundo', S.cfg.fundo === false);
  root.classList.toggle('calmo', S.cfg.movimento === false);
  $$('meta[name=theme-color]').forEach((m) => { m.content = t === 'auto' ? (m.media.includes('dark') ? '#191D1A' : '#F8F5EF') : (t === 'claro' ? '#F8F5EF' : '#191D1A'); });
}
// Posição da tela na barra: define de que lado a próxima entra.
function posAba() { return abasOn().indexOf(tab); }
function go(t, sub = '') {
  const antes = posAba();
  tab = t;
  if (t === 'mais') mPane = MAIS[sub] ? sub : '';
  if (t === 'fatura') { fFil = null; fKeep = new Set(); }
  marcaAbas();
  $$('.tab').forEach((s) => { s.hidden = s.id !== 't-' + t; });
  entra($('#t-' + t), Math.sign(posAba() - antes));
  render();
  window.scrollTo({ top: 0, behavior: 'auto' });
  history.replaceState(null, '', '#' + t + (t === 'mais' && mPane ? '/' + mPane : ''));
}
const ICO = {
  hoje: '<rect x="2.5" y="12" width="16" height="7.5" rx="3.75"/><ellipse cx="18.5" cy="15.75" rx="2.6" ry="3.75"/><path d="M5 12c.8-1.8 2.6-2 3.6-.8 1-1.4 3-1.4 3.8 0 1-1.2 2.8-1 3.4.8"/><path d="M9.5 9.5c0-2 1.2-3.2 2.8-3.4M12.3 6.1c.2 1.4-.4 2.4-1.6 2.8"/>',
  mais: '<circle cx="12" cy="12" r="3"/><path d="M12 2.8l1.3 2.4 2.6-.8.8 2.6 2.4 1.3-1 2.5 1.9 1.8-1.9 1.8 1 2.5-2.4 1.3-.8 2.6-2.6-.8L12 21.2l-1.3-2.4-2.6.8-.8-2.6-2.4-1.3 1-2.5L4 12l1.9-1.8-1-2.5 2.4-1.3.8-2.6 2.6.8z"/>',
  fatura: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 10h18"/>',
  orc: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4"/><circle cx="12" cy="12" r=".8"/>',
  prev: '<path d="M3 17l5-5 4 3 7-8"/><path d="M15 7h4v4"/>',
  parc: '<path d="M3 8l9-4 9 4v8l-9 4-9-4z"/><path d="M3 8l9 4 9-4M12 12v8"/>',
  ass: '<rect x="3" y="5" width="18" height="12" rx="2"/><path d="M8 21h8M10 9l4 2-4 2z"/>',
  cart: '<rect x="3" y="5" width="18" height="14" rx="2"/><rect x="6" y="9" width="4" height="3" rx=".5"/><path d="M6 15h5"/>',
  cat: '<path d="M3 12V4h8l10 10-8 8z"/><circle cx="7.5" cy="7.5" r="1.3"/>',
  look: '<path d="M5 19c0-8 6-14 14-14 0 8-6 14-14 14z"/><path d="M5 19l7-7"/>',
  aj: '<path d="M4 6h9M17 6h3M4 12h3M11 12h9M4 18h11M19 18h1"/><circle cx="15" cy="6" r="2"/><circle cx="9" cy="12" r="2"/><circle cx="17" cy="18" r="2"/>',
  inv: '<path d="M12 21v-8"/><path d="M12 13c-4.2 0-6.5-2.6-6.5-6.5 4.2 0 6.5 2.6 6.5 6.5zM12 11c0-3.8 2.2-6.5 6.5-6.5 0 3.8-2.2 6.5-6.5 6.5z"/><path d="M7 21h10"/>',
};
// Duas áreas que não se misturam: o que você lança e a fatura do banco.
const ABAS = { hoje: 'Avulsos', fatura: 'Fatura', mais: 'Mais' };
const abasOn = () => Object.keys(ABAS);
const svgIco = (k) => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICO[k]}</svg>`;
function montaAbas() {
  $('#tabs').innerHTML = '<span class="lens" aria-hidden="true"><i></i></span>'
    + abasOn().map((k) => `<button type="button" data-tk="${k}">${svgIco(k)}${ABAS[k]}</button>`).join('');
  marcaAbas();
}
function marcaAbas() {
  const a = abasOn();
  const sel = tab === 'mais' ? (mPane && a.includes(mPane) ? mPane : 'mais') : tab;
  $$('#tabs [data-tk]').forEach((b) => b.setAttribute('aria-selected', b.dataset.tk === sel));
  moveLente();
}
// A lente acompanha a aba escolhida; no caminho ela estica, como vidro líquido.
function moveLente() {
  const lens = $('#tabs .lens'), b = $('#tabs [aria-selected=true]'); if (!lens) return;
  if (!b) { lens.style.opacity = 0; return; }
  const nb = $('#tabs').getBoundingClientRect(), r = b.getBoundingClientRect();
  const x = r.left - nb.left + 3, w = r.width - 6;
  const primeira = !lens.style.width;
  if (primeira) lens.style.transition = 'none';
  const dist = Math.abs(x - (lens._x ?? x));
  lens.style.opacity = 1; lens.style.width = w + 'px'; lens.style.transform = `translateX(${x}px)`; lens._x = x;
  if (primeira) { void lens.offsetWidth; lens.style.transition = ''; return; }
  if (dist > 4) { lens.classList.remove('flui'); void lens.offsetWidth; lens.classList.add('flui'); }
}
addEventListener('resize', () => { const l = $('#tabs .lens'); if (l) { l.style.width = ''; moveLente(); } });
function abreAba(k) { go(k); }
$('#tabs').addEventListener('click', (e) => {
  if (arrasto.ignora) { arrasto.ignora = false; e.preventDefault(); e.stopPropagation(); return; }
  const b = e.target.closest('[data-tk]'); if (!b) return;
  abreAba(b.dataset.tk);
}, true);
// Arrastar o dedo pela barra: a lente segue o dedo e, ao soltar, abre a aba que estiver embaixo.
const arrasto = { id: null, x0: 0, on: false, ignora: false, alvo: null };
function abaNoPonto(x) {
  let best = null, dist = 1e9;
  $$('#tabs [data-tk]').forEach((b) => { const r = b.getBoundingClientRect(), d = Math.abs(x - (r.left + r.width / 2)); if (d < dist) { dist = d; best = b; } });
  return best;
}
$('#tabs').addEventListener('pointerdown', (e) => {
  if (e.button) return;
  Object.assign(arrasto, { id: e.pointerId, x0: e.clientX, on: false, alvo: null });
});
$('#tabs').addEventListener('pointermove', (e) => {
  if (arrasto.id !== e.pointerId) return;
  const lens = $('#tabs .lens'); if (!lens) return;
  if (!arrasto.on) {
    if (Math.abs(e.clientX - arrasto.x0) < 8) return;
    arrasto.on = true; try { $("#tabs").setPointerCapture(e.pointerId); } catch {} lens.classList.add('drag');
  }
  const nb = $('#tabs').getBoundingClientRect(), w = parseFloat(lens.style.width) || 60;
  const x = Math.max(3, Math.min(nb.width - w - 3, e.clientX - nb.left - w / 2));
  lens.style.transform = `translateX(${x}px)`; lens._x = x;
  const b = abaNoPonto(e.clientX);
  if (b !== arrasto.alvo) { arrasto.alvo?.classList.remove('sob'); b?.classList.add('sob'); arrasto.alvo = b; }
});
function soltaArrasto(e, abre) {
  if (arrasto.id !== e.pointerId) return;
  const lens = $('#tabs .lens'), b = arrasto.alvo, on = arrasto.on;
  arrasto.id = null; arrasto.on = false; arrasto.alvo?.classList.remove('sob'); arrasto.alvo = null;
  if (!on) return;
  arrasto.ignora = true; setTimeout(() => { arrasto.ignora = false; }, 400);
  lens?.classList.remove('drag');
  const atual = $('#tabs [aria-selected=true]');
  if (abre && b && b !== atual) abreAba(b.dataset.tk); else moveLente();
}
$('#tabs').addEventListener('pointerup', (e) => soltaArrasto(e, true));
$('#tabs').addEventListener('pointercancel', (e) => soltaArrasto(e, false));
document.addEventListener('click', (e) => {
  const c = e.target.closest('[data-close]');
  if (c) { fecha(c.closest('.dlg').id); return; }
  const m = e.target.closest('[data-m]');
  if (m) { go('mais', m.dataset.m); return; }
  if (e.target.closest('[data-back]')) go('mais', '');
  const g = e.target.closest('[data-go]');
  if (g) go(g.dataset.go);
});
function render() {
  aplicaTema();
  setEu(S.cfg.eu); setCats(S.cfg.cats, S.cfg.catAlias);
  ({ hoje: rHoje, fatura: rFatura, mais: rMais })[tab]();
}

/* ================= HOJE ================= */
let hMes = ym(todayStr()), hCat = '';
// Deslizar o dedo na cena troca o mês.
{
  let x0 = null, y0 = 0;
  const sc = $('#h-scene');
  sc.addEventListener('touchstart', (e) => { x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; }, { passive: true });
  sc.addEventListener('touchend', (e) => {
    if (x0 === null) return;
    const dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0; x0 = null;
    if (Math.abs(dx) < 60 || Math.abs(dy) > Math.abs(dx)) return;
    sc._swipe = Date.now();
    const b = $(dx > 0 ? '#h-prev' : '#h-next'); if (!b.disabled) { b.click(); entra($('#h-list')); }
  });
}
// Tocar na cena abre ela em tela cheia; tocar de novo fecha.
$('#h-scene').addEventListener('click', (e) => {
  if (e.target.closest('button,input,a,select') || Date.now() - ($('#h-scene')._swipe || 0) < 500) return;
  abreVista();
});
function abreVista() {
  const id = SCENES[S.cfg.cena] ? S.cfg.cena : 'lago', v = $('#vista'), arte = arteHtml();
  v.classList.toggle('sc-night', !arte && SCENES[id].mood === 'night');
  v.innerHTML = `<div class="vista-bg">${arte || SCENES[id].svg('vb')}</div><div class="vista-art${arte ? ' propria' : ''}">${arte || SCENES[id].svg('v')}</div>`;
  if (!arte) {
    v.querySelector('.vista-bg svg').setAttribute('preserveAspectRatio', 'xMidYMid slice');
    v.querySelector('.vista-art svg').setAttribute('preserveAspectRatio', 'xMidYMid meet');
  }
  v.hidden = false; requestAnimationFrame(() => v.classList.add('on'));
}
function fechaVista() { const v = $('#vista'); v.classList.remove('on'); setTimeout(() => { v.hidden = true; v.innerHTML = ''; }, 320); }
$('#vista').addEventListener('click', fechaVista);
addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('#vista').hidden) fechaVista(); });
$('#h-prev').addEventListener('click', () => { hMes = ymAdd(hMes, -1); hCat = ''; rHoje(); });
$('#h-next').addEventListener('click', () => { hMes = ymAdd(hMes, 1); hCat = ''; rHoje(); });
$('#h-q').addEventListener('input', () => rHoje());
$('#h-catb').addEventListener('click', () => {
  if (hCat) { hCat = ''; rHoje(); return; }
  const l = $('#h-leg'); l.hidden = !l.hidden; $('#h-catb').setAttribute('aria-expanded', !l.hidden);
});
$('#h-qb').addEventListener('click', () => {
  const q = $('#h-q'); q.hidden = !q.hidden; $('#h-qb').setAttribute('aria-expanded', !q.hidden);
  if (!q.hidden) q.focus(); else if (q.value) { q.value = ''; rHoje(); }
});
$('#h-leg').addEventListener('click', (e) => { const b = e.target.closest('[data-c]'); if (b) { hCat = hCat === b.dataset.c ? '' : b.dataset.c; $('#h-leg').hidden = true; $('#h-catb').setAttribute('aria-expanded', 'false'); rHoje(); } });

function dayLabel(d) {
  const t = todayStr();
  const ontem = iso(new Date(Date.now() - 864e5));
  if (d === t) return 'Hoje';
  if (d === ontem) return 'Ontem';
  return parseISO(d).toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: '2-digit' });
}
// Lembra do backup a cada 30 dias (ou quando já há bastante coisa e nunca houve backup). "Depois" adia 7 dias.
function lembreteBackup() {
  if (!S.tx.length) return '';
  const hoje = todayStr();
  if (S.cfg.backupAdiado && S.cfg.backupAdiado > hoje) return '';
  const dias = (d) => Math.round((parseISO(hoje) - parseISO(d)) / 864e5);
  if (S.cfg.backupEm) { const n = dias(S.cfg.backupEm); return n >= 30 ? `Seu último backup foi há ${n} dias.` : ''; }
  const primeiro = Math.min(...S.tx.map((t) => t.criado || 0));
  return S.tx.length >= 20 || Date.now() - primeiro >= 7 * 864e5 ? 'Hora de um backup.' : '';
}
$('#h-alert').addEventListener('click', (e) => {
  const b = e.target.closest('[data-bk]'); if (!b) return;
  if (b.dataset.bk === 'agora') { fazerBackup(); return; }
  S.cfg.backupAdiado = iso(new Date(Date.now() + 7 * 864e5)); save(); rHoje(); flash('Combinado: lembro de novo em 7 dias.');
});
const arteHtml = () => (/^data:image\//.test(S.cfg.arte || '') ? `<img class="arte-img" src="${esc(S.cfg.arte)}" alt="">` : '');
function pintaCena() {
  const arte = arteHtml(), id = SCENES[S.cfg.cena] ? S.cfg.cena : 'lago', noite = !arte && SCENES[id].mood === 'night';
  $('#h-scene').classList.toggle('sc-night', noite); $('#bg').classList.toggle('sc-night', noite);
  $('#h-art').classList.toggle('propria', !!arte); $('#bg').classList.toggle('propria', !!arte);
  const chave = arte || id;
  if (pintaCena.id !== chave) { $('#h-art').innerHTML = arte || SCENES[id].svg('h'); $('#bg').innerHTML = arte || SCENES[id].svg('b'); pintaCena.id = chave; }
}
function rHoje() {
  pintaCena(); previaLinha();
  const cur = ym(todayStr());
  $('#h-mes').textContent = cap(ymLabel(hMes, true)).replace(` de ${cur.slice(0, 4)}`, '');
  $('#h-next').disabled = hMes >= cur;
  // Só o que você lançou. O que veio apenas da fatura mora na aba Fatura.
  const livre = (t) => t.origem === 'manual' || t.lanc;
  const mine = (t) => t.tipo === 'Receita' || !t.quem?.length || t.quem.includes(eu());
  const rows = S.tx.filter((t) => ym(t.data) === hMes && t.tipo !== 'Pagamento' && livre(t));
  const gastos = rows.filter((t) => counts(t) && mine(t));
  const parte = (t) => (t.quem?.length ? shareOf(t, eu()) : t.valor);
  const tot = sum(gastos, parte);
  contaAte($('#h-tot'), tot);
  // Comparação com o mesmo dia do mês passado, sempre pelos seus lançamentos.
  const ant = ymAdd(cur, -1), ate = `${ant}-${todayStr().slice(8)}`;
  const meus = S.tx.filter((t) => livre(t) && counts(t) && mine(t));
  const compara = hMes === cur && meus.some((t) => t.data <= `${ant}-03`);
  $('#h-ritmo').hidden = !compara;
  if (compara) {
    const dif = r2(sum(meus.filter((t) => ym(t.data) === cur && t.data <= todayStr()), parte) - sum(meus.filter((t) => ym(t.data) === ant && t.data <= ate), parte));
    $('#h-ritmo').textContent = Math.abs(dif) < 1 ? 'Igual ao mês passado até aqui' : `${brl(Math.abs(dif))} ${dif < 0 ? 'abaixo' : 'acima'} do mês passado até aqui`;
  }
  const hoje = gastos.filter((t) => t.data === todayStr());
  $('#h-s').textContent = (hMes === cur ? `${brl(sum(hoje, parte))} hoje · ` : '') + `${gastos.length} ${gastos.length === 1 ? 'gasto' : 'gastos'}`;
  const bc = {};
  for (const t of gastos) bc[t.cat] = (bc[t.cat] || 0) + parte(t);
  const ents = Object.entries(bc).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);
  const mx = ents.length ? ents[0][1] : 1;
  $('#h-leg').innerHTML = ents.map(([c, v]) => `<button type="button" class="cr" data-c="${esc(c)}" aria-pressed="${hCat === c}"><span>${esc(c)}</span><b>${brl(v)}</b><i style="width:${(v / mx * 100).toFixed(1)}%"></i></button>`).join('') || '<p class="mut">Nada ainda.</p>';
  $('#h-catb').textContent = hCat ? `${hCat} ×` : 'Por categoria';
  $('#h-catb').classList.toggle('on', !!hCat);

  const al = $('#h-alert');
  const lembra = lembreteBackup();
  if (!S.cfg.eu) { al.className = 'alert soft'; al.innerHTML = nomeForm(); al.hidden = false; }
  else if (lembra) { al.className = 'alert soft'; al.innerHTML = `<span>${lembra}</span><span class="bk"><button type="button" class="btn sm pri" data-bk="agora">Fazer backup</button><button type="button" class="btn sm" data-bk="depois">Depois</button></span>`; al.hidden = false; }
  else al.hidden = true;

  const q = norm($('#h-q').value);
  const list = rows.filter((t) => (!hCat || t.cat === hCat) && (!q || norm([t.av || '', t.desc, t.obs || ''].join(' ')).includes(q)))
    .sort((a, b) => b.data.localeCompare(a.data) || (b.criado || 0) - (a.criado || 0));
  const days = new Map();
  for (const t of list) { if (!days.has(t.data)) days.set(t.data, []); days.get(t.data).push(t); }
  $('#h-list').innerHTML = [...days].map(([d, ts]) => {
    const dt = sum(ts.filter(counts), parte);
    return `<div class="day"><span>${esc(dayLabel(d))}</span>${dt ? `<b>${brl(dt)}</b>` : ''}</div><ul class="entries">${ts.map(entry).join('')}</ul>`;
  }).join('') || `<p class="empty">${q || hCat ? 'Nada encontrado.' : `Nenhum gasto em ${ymLabel(hMes, true)}.`}</p>`;
  rDeve();
}
function entry(t) {
  const rec = t.tipo === 'Receita';
  const outros = (t.quem || []).filter((p) => p !== eu()), alheio = !rec && outros.length && !t.quem.includes(eu());
  const v = rec || alheio || !t.quem?.length ? t.valor : shareOf(t, eu());
  const meta = rec ? 'Entrada' : [t.cat, t.cartao ? cardName(t.cartao) : 'Pix', t.parc, alheio ? `de ${outros.join(', ')}, não soma` : outros.length ? `dividido com ${outros.join(', ')}` : ''].filter(Boolean).join(' · ');
  return `<li tabindex="0" data-id="${t.id}" class="${t.off ? 'off' : ''}${t.origem === 'pdf' ? ' fixa' : ''}">`
    + `<span class="d">${esc(nice(t.av || t.desc))}</span><span class="m">${esc(meta)}</span>`
    + `<span class="x ${rec || v < 0 ? 'pos' : ''}${alheio ? ' mut' : ''}">${rec ? '+' : ''}${brl(v)}</span></li>`;
}
// Seu nome: pedido na própria tela, só na primeira vez.
const nomeForm = () => '<form class="nome-f" data-nome><label>Como você se chama?<input autocomplete="off" autocapitalize="words" enterkeyhint="done" maxlength="30" placeholder="Seu nome"></label><button type="submit" class="btn pri">Pronto</button></form>';
document.addEventListener('submit', (e) => {
  const f = e.target.closest('[data-nome]'); if (!f) return;
  e.preventDefault();
  const n = $('input', f).value.trim(); if (!n) return;
  S.cfg.eu = n; save(); render();
});
// Avulso no Pix que você pagou por alguém. Fica aqui até você marcar que recebeu; não vai para a fatura.
function deveItens(p) {
  const itens = [];
  for (const t of S.tx) {
    if (t.cartao || t.origem !== 'manual' || !counts(t) || !t.quem?.length) continue;
    const k = fatKeyFor(t.data, S.cfg.fech || 28, S.cfg.venc || 6);
    for (const [q, v] of Object.entries(splitOf(t))) if (q !== eu() && (!p || p === q) && !t.rec?.[q] && !S.cfg.pagos[k]?.[q]) itens.push({ t, v, p: q });
  }
  return itens.sort((x, y) => x.t.data.localeCompare(y.t.data));
}
function rDeve() {
  const per = {};
  for (const i of deveItens()) per[i.p] = r2((per[i.p] || 0) + i.v);
  const ps = byPessoas(Object.keys(per)), ab = abbrs();
  $('#h-deve').hidden = !ps.length;
  $('#h-deve').innerHTML = ps.length ? '<h2 class="h">Para receber, no Pix</h2><div class="partes">' + ps.map((p) => `<button type="button" class="parte" data-pes="${esc(p)}">${avHtml(p, ab)}<b>${esc(p)}</b><span class="amt">${brl(per[p])}</span><span class="chev">›</span></button>`).join('') + '</div>' : '';
}
$('#h-deve').addEventListener('click', (e) => { const b = e.target.closest('[data-pes]'); if (b) openPes(b.dataset.pes, null); });
function openEntry(id) {
  const t = S.tx.find((x) => x.id === id);
  if (!t) return;
  if (t.origem === 'pdf') openRow(t); else openAdd(t);
}
// Arrastar um gasto: para a esquerda apaga (com desfazer), para a direita edita. Linha da fatura só edita.
{
  const L = $('#h-list'), LIM = 88; let g = null;
  L.addEventListener('touchstart', (e) => {
    const li = e.target.closest('li[data-id]');
    g = li && e.touches.length === 1 ? { li, x: e.touches[0].clientX, y: e.touches[0].clientY, on: false, dx: 0 } : null;
  }, { passive: true });
  L.addEventListener('touchmove', (e) => {
    if (!g) return;
    const dx = e.touches[0].clientX - g.x, dy = e.touches[0].clientY - g.y;
    if (!g.on) {
      if (Math.abs(dx) < 10 && Math.abs(dy) < 10) return;
      if (Math.abs(dx) < Math.abs(dy) * 1.3) { g = null; return; }
      g.on = true; g.li.classList.add('arrasta');
    }
    e.preventDefault();
    g.dx = dx < 0 && g.li.classList.contains('fixa') ? Math.max(-24, dx / 4) : dx;
    g.li.style.transform = `translateX(${g.dx}px)`;
    g.li.classList.toggle('pronto', Math.abs(g.dx) >= LIM);
  }, { passive: false });
  const solta = (e) => {
    const a = g; g = null; if (!a?.on) return;
    L._arr = Date.now(); a.li.classList.remove('arrasta');
    const ok = e.type === 'touchend' && Math.abs(a.dx) >= LIM, id = a.li.dataset.id;
    if (ok && a.dx < 0) {
      a.li.style.transform = 'translateX(-110%)';
      setTimeout(() => { const t = S.tx.find((x) => x.id === id); if (t) apagaTx(t); }, reduced ? 0 : 180);
      return;
    }
    a.li.style.transform = ''; a.li.classList.remove('pronto');
    if (ok) openEntry(id);
  };
  L.addEventListener('touchend', solta); L.addEventListener('touchcancel', solta);
}
$('#h-list').addEventListener('click', (e) => { const li = e.target.closest('li[data-id]'); if (li && Date.now() - ($('#h-list')._arr || 0) > 400) openEntry(li.dataset.id); });
$('#h-list').addEventListener('keydown', (e) => { const li = e.target.closest('li[data-id]'); if (li && e.key === 'Enter') openEntry(li.dataset.id); });

/* ================= LANÇAR RÁPIDO ================= */
const A = { edit: null, cat: '', catTouched: false, onde: '', quem: [], quemTouched: false, data: '' };
const cardName = (f) => S.cfg.cartoes[f]?.nome || `final ${f}`;
const addTipo = () => $('input[name=add-tipo]:checked').value;
function openAdd(t) {
  Object.assign(A, { edit: t || null, catTouched: !!t, quemTouched: !!t });
  const n = t?.parc ? +t.parc.split('/')[1] || 1 : 1;
  $$('input[name=add-tipo]').forEach((r) => { r.checked = r.value === (t?.tipo === 'Receita' ? 'Receita' : 'Compra'); });
  $('#add-val').value = t ? String(r2(Math.abs(t.valor) * n)).replace('.', ',') : '';
  $('#add-desc').value = t ? t.desc : '';
  A.cat = t?.cat && t.cat !== 'Receita' ? t.cat : '';
  A.onde = t ? (t.cartao || '') : (localStorage.getItem('fin.lastCard') ?? (S.cfg.favCartoes || [])[0] ?? '');
  if (A.onde && !S.cfg.cartoes[A.onde] && !t) A.onde = '';
  A.quem = t?.quem?.length ? [...t.quem] : defaultQuem(A.onde);
  A.data = t?.data || todayStr();
  opts($('#add-parc'), Array.from({ length: 24 }, (_, i) => [String(i + 1), i ? `${i + 1}x` : 'À vista']), String(n));
  $('#add-sug').innerHTML = [...new Set(S.tx.filter((x) => x.origem === 'manual').slice(-300).map((x) => x.desc))].slice(-80).map((d) => `<option value="${esc(d)}">`).join('');
  $('#add-del').hidden = !t;
  $('#add-more').open = !!t && (n > 1 || A.data !== todayStr() || A.quem.join() !== defaultQuem(A.onde).join());
  $('#add-msg').textContent = '';
  renderAdd();
  abre('d-add');
  // Foco no mesmo toque: o iPhone só abre o teclado assim.
  if (!t) $('#add-val').focus({ preventScroll: true });
}
// Gastos que se repetem (2 vezes ou mais em 90 dias): um toque escreve na barra, e o resto vem do último.
function frequentes() {
  const de = iso(new Date(Date.now() - 90 * 864e5)), m = new Map();
  for (const x of S.tx) {
    if (x.tipo !== 'Compra' || x.off || x.parc || x.div || x.data < de || x.origem !== 'manual') continue;
    const k = norm(x.desc); if (!k || k === 'GASTO') continue;
    const o = m.get(k) || { n: 0, x };
    o.n++; if (x.data > o.x.data || (x.data === o.x.data && (x.criado || 0) >= (o.x.criado || 0))) o.x = x;
    m.set(k, o);
  }
  return [...m.values()].filter((o) => o.n > 1).sort((a, b) => b.n - a.n || b.x.data.localeCompare(a.x.data)).map((o) => o.x)
    // Só os que, escritos na barra, voltam iguais.
    .filter((x) => { const o = lerLinha(textoDe(x), ctxLinha()); return o.valor === x.valor && norm(o.desc) === norm(x.desc) && !o.receita && !o.quem && o.cartao == null && o.n === 1 && o.data === todayStr(); })
    .slice(0, 6);
}
function chipsOnde(sel, pix) {
  const favs = (S.cfg.favCartoes || []).filter((f) => S.cfg.cartoes[f]);
  const vis = favs.length ? favs : cardsSorted().map(([f]) => f);
  if (sel && !vis.includes(sel) && S.cfg.cartoes[sel]) vis.push(sel);
  return [...vis.map((f) => [f, cardName(f)]), ['', pix]]
    .map(([v, l]) => `<button type="button" class="oc" data-onde="${esc(v)}" aria-pressed="${sel === v}">${esc(l)}</button>`).join('');
}
function renderAdd() {
  const rec = addTipo() === 'Receita';
  $('#add-cats').hidden = rec; $('#add-onde').hidden = rec;
  $('#add-quem').closest('.who').hidden = rec; $('#add-parc').closest('label').hidden = rec;
  $('#add-cats').innerHTML = CAT_NAMES.map((c) => `<button type="button" class="cat" data-cat="${esc(c)}" aria-pressed="${A.cat === c}"><span class="e">${catIcon(c)}</span><span class="n">${esc(c)}</span></button>`).join('');
  // Só os cartões que você usa no dia a dia (marcados em Mais › Cartões). Os outros aparecem só na fatura.
  $('#add-onde').innerHTML = chipsOnde(A.onde, 'Pix ou débito');
  const ontem = iso(new Date(Date.now() - 864e5));
  $('#add-dia').innerHTML = `<button type="button" class="oc" data-dia="${todayStr()}" aria-pressed="${A.data === todayStr()}">Hoje</button>`
    + `<button type="button" class="oc" data-dia="${ontem}" aria-pressed="${A.data === ontem}">Ontem</button>`
    + `<input type="date" id="add-data" value="${A.data}" aria-label="Outra data" style="width:auto;flex:1 1 140px;min-height:40px">`;
  $('#add-quem').innerHTML = chipsPessoas(A.quem, { extra: A.quem });
  updAdd();
}
function updAdd() {
  const rec = addTipo() === 'Receita';
  const v = parseBRL($('#add-val').value);
  const n = +$('#add-parc').value || 1;
  const q = A.quem;
  $('#add-val').style.width = Math.max(4, ($('#add-val').value || '0,00').length + 0.6) + 'ch';
  $('#add-ok').textContent = `${A.edit ? 'Salvar' : rec ? 'Lançar entrada' : 'Lançar'}${v > 0 ? ' ' + brl(v) : ''}`;
  if (rec) { $('#add-each').textContent = ''; $('#add-more-s').textContent = dayLabel(A.data); return; }
  const per = v > 0 ? splitOf({ valor: r2(v / n), quem: q }) : {};
  $('#add-each').textContent = q.length > 1 && v > 0 ? q.map((p) => `${p} ${brl(per[p])}`).join(' · ') + (n > 1 ? ' por parcela' : '') : '';
  const quemTxt = !q.length ? 'ninguém marcado' : q.length === 1 && q[0] === eu() ? 'só você' : q.length === 1 ? `de ${q[0]}` : `${q.length} pessoas`;
  $('#add-more-s').textContent = `${dayLabel(A.data).replace(/,.*/, '')} · ${n > 1 ? n + 'x' : 'à vista'} · ${quemTxt}`;
}
$('#add-f').addEventListener('click', (e) => {
  const c = e.target.closest('[data-cat]');
  if (c) {
    A.cat = A.cat === c.dataset.cat ? '' : c.dataset.cat; A.catTouched = true;
    renderAdd(); return;
  }
  const o = e.target.closest('[data-onde]');
  if (o) { A.onde = o.dataset.onde; if (!A.quemTouched) A.quem = defaultQuem(A.onde); if (!A.catTouched && S.cfg.cartoes[A.onde]?.cat) A.cat = S.cfg.cartoes[A.onde].cat; renderAdd(); return; }
  const d = e.target.closest('[data-dia]');
  if (d) { A.data = d.dataset.dia; renderAdd(); return; }
  const p = e.target.closest('#add-quem [data-p]');
  if (p) { const s = new Set(A.quem); s.has(p.dataset.p) ? s.delete(p.dataset.p) : s.add(p.dataset.p); A.quem = byPessoas([...s]); A.quemTouched = true; renderAdd(); }
});
$('#add-f').addEventListener('change', (e) => {
  if (e.target.id === 'add-data' && e.target.value) { A.data = e.target.value; renderAdd(); }
  if (e.target.name === 'add-tipo' || e.target.id === 'add-parc') renderAdd();
});
$('#add-val').addEventListener('input', updAdd);
$('#add-desc').addEventListener('change', () => {
  const d = $('#add-desc').value.trim();
  if (!d || A.catTouched) return;
  const prev = [...S.tx].reverse().find((x) => mkey(x.desc) === mkey(d) && x.origem === 'manual' && x.tipo !== 'Receita');
  const c = prev?.cat || categorize(d, '', S.cfg.regras);
  A.cat = c === OUTROS ? '' : c;
  if (prev && !A.quemTouched) { A.onde = prev.cartao || ''; A.quem = [...(prev.quem || [])]; }
  renderAdd();
});
$('#add-del').addEventListener('click', () => {
  if (!A.edit) return;
  fecha('d-add'); apagaTx(A.edit);
});
function apagaTx(t) {
  const i = S.tx.indexOf(t); if (i < 0) return;
  S.tx.splice(i, 1); save(); render();
  flash(`${nice(t.desc)} apagado.`, 'ok', () => { S.tx.splice(i, 0, t); save(); render(); });
}
$('#add-f').addEventListener('submit', (e) => {
  e.preventDefault();
  const tipo = addTipo();
  const valor = parseBRL($('#add-val').value);
  if (!(valor > 0)) { $('#add-msg').textContent = 'Digite o valor, como 25,90.'; $('#add-val').focus(); return; }
  if (tipo !== 'Receita' && !A.quem.length) { $('#add-msg').textContent = 'Marque quem participou em "Dividir com".'; $('#add-more').open = true; return; }
  let desc = $('#add-desc').value.trim();
  const auto = categorize(desc, '', S.cfg.regras);
  const cat = tipo === 'Receita' ? 'Receita' : A.cat || (desc ? auto : OUTROS);
  if (!desc) desc = tipo === 'Receita' ? 'Entrada' : cat === OUTROS ? 'Gasto' : cat;
  const n = tipo === 'Receita' ? 1 : +$('#add-parc').value || 1;
  const fields = campos({ tipo, valor, n, desc, cat, cartao: A.onde, quem: A.quem, data: A.data, obs: A.edit?.obs });
  if (tipo !== 'Receita' && A.catTouched && A.cat && desc && A.cat !== auto && A.cat !== OUTROS) learn(desc, A.cat);
  if (A.edit) {
    Object.assign(A.edit, fields, { conf: false });
    delete A.edit.div;
    save(); fecha('d-add'); flash('Lançamento atualizado.'); render(); return;
  }
  fecha('d-add');
  gravaNovo(fields, n);
});
function campos({ tipo, valor, n, desc, cat, cartao, quem, data, obs }) {
  const rec = tipo === 'Receita', c = rec ? '' : cartao;
  return {
    data, desc, valor: r2(valor / n), parc: n > 1 ? `1/${n}` : '', cat, nat: natOf(cat), quem: rec ? [] : [...quem], cartao: c,
    fat: c ? fatKeyFor(data, S.cfg.fech || 28, S.cfg.venc || 6) : null, tipo, obs: obs || '',
  };
}
function gravaNovo(fields, n) {
  const { tipo, desc } = fields;
  const t = { id: newId(), origem: 'manual', criado: Date.now(), ...fields };
  S.tx.push(t);
  if (tipo !== 'Receita') localStorage.setItem('fin.lastCard', fields.cartao);
  save();
  if (tab !== 'hoje' && tab !== 'fatura') go('hoje'); else render();
  flash(`${tipo === 'Receita' ? 'Entrada' : nice(desc)}: ${brl(fields.valor)}${n > 1 ? ` em ${n}x` : ''}`, 'ok', () => { S.tx = S.tx.filter((x) => x !== t); save(); render(); });
}

/* ---------- lançar numa linha: "mercado 45" ---------- */
const ctxLinha = () => ({ cartoes: S.cfg.cartoes, pessoas: pessoas(), eu: S.cfg.eu, hoje: todayStr() });
const textoDe = (x) => `${nice(x.desc)} ${String(x.valor).replace('.', ',')}`;
const ultCartao = () => { const u = localStorage.getItem('fin.lastCard') ?? (S.cfg.favCartoes || [])[0] ?? ''; return u && S.cfg.cartoes[u] ? u : ''; };
let lzOnde = null; // cartão tocado na barra: vale mais que o escrito, o do último igual e o de sempre
// Completa o que faltou com o último lançamento igual e, sem ele, com o cartão de sempre.
function daLinha() {
  const txt = $('#lz').value;
  if (!txt.trim()) return null;
  const o = lerLinha(txt, ctxLinha());
  if (o.receita) return { ...o, tipo: 'Receita', cat: 'Receita', n: 1, desc: o.desc || 'Entrada', cartao: '', quem: [] };
  const prev = o.desc && [...S.tx].reverse().find((x) => norm(x.desc) === norm(o.desc) && x.origem === 'manual' && x.tipo !== 'Receita');
  const cartao = lzOnde ?? o.cartao ?? (prev ? prev.cartao || '' : ultCartao());
  let cat = prev ? resolveCat(prev.cat) : o.desc ? catDaFala(o.desc, S.cfg.regras) : OUTROS;
  if (!prev && cat === OUTROS && S.cfg.cartoes[cartao]?.cat) cat = resolveCat(S.cfg.cartoes[cartao].cat);
  const quem = o.quem || (prev && prev.quem?.length && (prev.cartao || '') === cartao ? [...prev.quem] : defaultQuem(cartao));
  return { ...o, tipo: 'Compra', cat, cartao, quem, desc: o.desc || 'Gasto' };
}
function previaLinha() {
  const o = daLinha(), el = $('#lz-pre');
  const poe = (id, h) => { const x = $(id); if (x._h !== h) { x.innerHTML = h; x._h = h; } };
  poe('#lz-onde', chipsOnde(o ? (o.tipo === 'Receita' ? null : o.cartao) : lzOnde ?? ultCartao(), 'Pix'));
  const fr = $('#lz-freq');
  if (o || !fr._on) fr.hidden = true;
  else { A.freq = frequentes(); poe('#lz-freq', A.freq.map((x, i) => `<button type="button" class="oc" data-freq="${i}">${catIcon(x.cat)} ${esc(nice(x.desc))} <b>${brl(x.valor)}</b></button>`).join('')); fr.hidden = !A.freq.length; }
  el.hidden = !o; if (!o) return;
  const quem = o.quem.filter((p) => p !== eu());
  el.textContent = [`${catIcon(o.cat)} ${o.cat === 'Receita' ? 'Entrada' : o.cat}`, o.valor ? brl(o.valor) + (o.n > 1 ? ` em ${o.n}x` : '') : 'falta o valor',
    o.data === todayStr() ? '' : dayLabel(o.data).replace(/,.*/, '') === 'Ontem' ? 'Ontem' : dmLabel(o.data),
    quem.length ? `${o.quem.includes(eu()) ? 'com' : 'de'} ${quem.join(', ')}` : ''].filter(Boolean).join(' · ');
}
$('#lz').addEventListener('input', previaLinha);
$('#lz').addEventListener('focus', () => { $('#lz-freq')._on = true; previaLinha(); });
// Tocar nos atalhos não fecha o teclado.
$('#lanca').addEventListener('mousedown', (e) => { if (e.target.closest('.oc')) e.preventDefault(); });
$('#lz-onde').addEventListener('click', (e) => { const b = e.target.closest('[data-onde]'); if (b) { lzOnde = b.dataset.onde; previaLinha(); } });
$('#lz-freq').addEventListener('click', (e) => { const b = e.target.closest('[data-freq]'); if (b) { lzOnde = null; $('#lz').value = textoDe(A.freq[+b.dataset.freq]); previaLinha(); } });
function limpaLinha() { $('#lz').value = ''; lzOnde = null; $('#lz-freq')._on = false; previaLinha(); }
// Tocar na prévia abre o lançamento completo, já preenchido, para ajustar.
$('#lz-pre').addEventListener('click', () => {
  const o = daLinha(); if (!o) return;
  openAdd(null);
  $$('input[name=add-tipo]').forEach((r) => { r.checked = r.value === o.tipo; });
  $('#add-val').value = o.valor ? String(o.valor).replace('.', ',') : '';
  $('#add-desc').value = o.desc === 'Gasto' ? '' : o.desc;
  $('#add-parc').value = String(o.n);
  Object.assign(A, { cat: o.tipo === 'Receita' || o.cat === OUTROS ? '' : o.cat, onde: o.cartao, quem: o.quem, quemTouched: true, data: o.data });
  if (o.n > 1 || o.data !== todayStr() || o.quem.length > 1) $('#add-more').open = true;
  limpaLinha(); renderAdd();
});
$('#lz-f').addEventListener('submit', (e) => {
  e.preventDefault();
  const o = daLinha();
  if (!o) { $('#lz').focus(); return; }
  if (!o.valor || (o.tipo !== 'Receita' && !o.quem.length && S.cfg.eu)) { $('#lz').focus(); return; }
  $('#lz').blur(); hMes = ym(o.data); hCat = '';
  gravaNovo(campos(o), o.n); limpaLinha();
});
function learn(desc, cat) {
  const termo = mkey(desc);
  if (!termo) return;
  S.cfg.regras = S.cfg.regras.filter((r) => r.termo !== termo);
  S.cfg.regras.push({ termo, cat });
  for (const t of S.tx) if (t.tipo !== 'Receita' && mkey(t.desc) === termo) { t.cat = cat; t.nat = natOf(cat); }
}

// Pessoa nova, de qualquer lugar do app. Devolve o nome como ficou na lista.
function poePessoa(nome) {
  const n = (nome || '').trim().replace(/\s+/g, ' '); if (!n) return '';
  const ja = pessoas().find((p) => norm(p) === norm(n)); if (ja) return ja;
  S.cfg.pessoas = [...pessoas(), n]; save(); return n;
}
function addPesNova() {
  const i = $('#add-pes'), n = poePessoa(i.value); i.value = ''; if (!n) return;
  if (!A.quem.includes(n)) A.quem = byPessoas([...A.quem, n]);
  A.quemTouched = true; renderAdd();
}
$('#add-pes').addEventListener('change', addPesNova);
$('#add-pes').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); addPesNova(); } });

/* ================= FATURA ================= */
let fk = null, fFil = null, fKeep = new Set();
const nowK = () => fatKeyFor(todayStr(), S.cfg.fech || 28, S.cfg.venc || 6);
function fatList() {
  const pixK = S.tx.filter((t) => !t.cartao && t.origem === 'manual' && (t.quem || []).some((p) => p !== eu())).map((t) => fatKeyFor(t.data, S.cfg.fech || 28, S.cfg.venc || 6));
  return [...new Set([...Object.keys(S.fat), ...S.tx.map((t) => t.fat).filter(Boolean), ...pixK, nowK()])].sort().reverse();
}
// Só faturas que você juntou. O que foi lançado à mão espera na aba Avulsos e entra quando o PDF chega.
const fatRows = (k) => S.tx.filter((t) => t.fat === k && t.origem === 'pdf' && t.tipo !== 'Pagamento');
const fatJuntas = () => [...new Set([...Object.keys(S.fat).filter((k) => S.fat[k].fonte === 'pdf'), ...S.tx.filter((t) => t.origem === 'pdf' && t.fat).map((t) => t.fat)])].sort().reverse();
// Quem divide cada fatura. Cada uma tem a sua lista; gente nova não aparece nas antigas.
function pesDa(k) {
  const marc = new Set(fatRows(k).flatMap((t) => t.quem || [])); marc.delete(S.cfg.eu);
  const l = S.cfg.dentro?.[k] || (marc.size ? [...marc] : pessoas());
  return byPessoas([S.cfg.eu, ...l].filter(Boolean));
}
function poeDentro(k, l) { (S.cfg.dentro ||= {})[k] = l.filter((p) => p !== S.cfg.eu); }
// Enquanto você não disser quem participou, ninguém aparece marcado.
const marcados = (t) => (isPend(t) ? [] : [...(t.quem || [])]);
const nomeFat = (k) => `fatura de ${ymLabel(k, true)}`;
const nCompras = (n) => `${n} ${n === 1 ? 'compra' : 'compras'}`;
$('#f-sel').addEventListener('change', (e) => { fk = e.target.value; fFil = null; fKeep = new Set(); rFatura(); });
$('#f-fil').addEventListener('click', (e) => { const b = e.target.closest('[data-f]'); if (b) { fFil = b.dataset.f; fKeep = new Set(); rFatura(); } });

// A conta fecha sempre assim: partes + falta dividir + não contadas + diferença do banco = total da fatura.
function contaFat(k) {
  const d = ratData(k), banco = S.fat[k]?.total ?? null;
  const falta = r2(sum(d.sem, (t) => t.valor)), fora = r2(sum(d.fora, (t) => t.valor));
  const partes = r2(sum(Object.values(d.per), (o) => o.v)), total = banco ?? r2(d.total + fora);
  return { ...d, falta, naoConta: fora, partes, total, dif: r2(total - partes - falta - fora) };
}
function rFatura() {
  const ks = fatJuntas(), vazia = !ks.length;
  if (!ks.includes(fk)) fk = ks[0] || null;
  $('#f-vazia').hidden = !vazia; $('#f-top').hidden = vazia; $('#f-topo').hidden = vazia; $('#f-compras').hidden = vazia;
  opts($('#f-sel'), ks.map((k) => [k, cap(ymLabel(k, true)).replace(' de ', ' ')]), fk);
  const k = fk, c = vazia ? { per: {}, sem: [], fora: [], rows: [], falta: 0, naoConta: 0, dif: 0, total: 0 } : contaFat(k);
  const rows = vazia ? [] : fatRows(k), n = c.rows.length, pend = c.sem.length;
  $('#f-tot').textContent = brl(c.total);
  if (!vazia) $('#f-tot-s').textContent = `vence ${dmLabel(vencOf(k))} · ${nCompras(n)}`;
  $('#f-prog-bar').style.width = (n ? (n - pend) / n * 100 : 0).toFixed(1) + '%';
  rPartes(k, c);

  // Compras
  if (!fFil) fFil = pend ? 'pend' : 'all';
  $('#f-fil').innerHTML = [['pend', 'Falta dividir', pend], ['all', 'Todas', rows.length]]
    .map(([f, l, q]) => `<button type="button" class="fc" data-f="${f}" aria-pressed="${fFil === f}">${l} <span class="n">${q}</span></button>`).join('');
  if (fFil === 'pend') for (const t of c.sem) fKeep.add(t.id);
  const vis = (fFil === 'pend' ? rows.filter((t) => fKeep.has(t.id)) : rows)
    .sort((x, y) => (x.cartao || '').localeCompare(y.cartao || '') || x.data.localeCompare(y.data));
  const lote = $('#f-lote');
  lote.hidden = n < 2; lote.textContent = pend > 1 ? `Dividir as ${pend} de uma vez` : 'Mudar todas de uma vez';
  lote.classList.toggle('soft', pend > 1);
  if (pend === 1) lote.hidden = true;
  $('#f-hint').hidden = !vis.length;
  const cards = [...new Set(rows.map((t) => t.cartao))];
  $('#f-tbl').innerHTML = cards.map((x) => {
    const ts = vis.filter((t) => t.cartao === x); if (!ts.length) return '';
    const p = ts.filter(isPend).length;
    return (cards.length > 1 ? `<div class="day f-card"><span>${esc(cardLabel(x))}</span>${p > 1 ? `<button type="button" class="ql" data-lote="${esc(x)}">Dividir as ${p} juntas</button>` : ''}</div>` : '') + `<div class="tbl">${ts.map(fRow).join('')}</div>`;
  }).join('') || (pend || !n ? '' : '<p class="empty">Nada falta dividir.</p>');
  const pags = S.tx.filter((t) => t.fat === k && t.origem === 'pdf' && t.tipo === 'Pagamento');
  $('#f-pag').textContent = pags.length ? `O pagamento de ${brl(Math.abs(sum(pags, (t) => t.valor)))} da fatura anterior não entra na conta.` : '';
}
function rPartes(k, c) {
  const ab = abbrs(), ps = k ? byPessoas([...pesDa(k), ...Object.keys(c.per)]) : pessoas();
  const lin = (p) => {
    const o = c.per[p], v = o?.v || 0, sou = p === eu(), rest = k ? restaDe(k, p, v) : 0;
    const st = !k ? '' : sou ? '' : o && Math.abs(rest) < 0.01 ? '<small class="ok">pagou ✓</small>' : o && rest !== v ? `<small>pagou ${brl(r2(v - rest))}, ${rest > 0 ? `falta ${brl(rest)}` : `${brl(-rest)} a mais`}</small>` : '';
    const dentro = `${avHtml(p, ab)}<span class="nm"><b>${esc(p)}${sou ? ' (você)' : ''}</b>${st}</span>`;
    return k ? `<button type="button" class="parte${o ? '' : ' zero'}" data-pes="${esc(p)}">${dentro}<span class="amt">${brl(v)}</span><span class="chev">›</span></button>` : `<div class="parte">${dentro}</div>`;
  };
  $('#f-partes').innerHTML = (S.cfg.eu ? '' : nomeForm()) + ps.map(lin).join('');
  $('#f-pes-f').hidden = !S.cfg.eu;
  const fora = k ? pessoas().filter((p) => !ps.includes(p)) : [];
  $('#f-fora').innerHTML = fora.map((p) => `<button type="button" class="oc" data-volta="${esc(p)}">＋ ${esc(p)}</button>`).join('');
  $('#f-fora').hidden = !fora.length;
  if (!k) { $('#f-fecha').innerHTML = ''; return; }
  const l = (t, v, cl = '') => `<div class="fl ${cl}"><span>${t}</span><b>${brl(v)}</b></div>`;
  $('#f-fecha').innerHTML = (c.sem.length ? `<button type="button" class="fl falta" data-vai><span>Falta dividir · ${nCompras(c.sem.length)}</span><b>${brl(c.falta)}</b></button>` : '')
    + (c.fora.length ? l(`Não contadas · ${nCompras(c.fora.length)}`, c.naoConta) : '')
    + (Math.abs(c.dif) >= 0.01 ? l(c.dif > 0 ? 'Saldo anterior ou encargo do banco' : 'Crédito ou desconto do banco', c.dif) : '')
    + (c.sem.length ? '' : `<div class="fl certo"><span>Tudo dividido ✓</span><span>${Object.keys(c.per).length > 1 || c.fora.length || Math.abs(c.dif) >= 0.01 ? 'soma o total da fatura' : ''}</span></div>`);
}
$('#f-partes').addEventListener('click', (e) => { const b = e.target.closest('[data-pes]'); if (b) openPes(b.dataset.pes, fk); });
$('#f-fecha').addEventListener('click', (e) => { if (!e.target.closest('[data-vai]')) return; fFil = 'pend'; fKeep = new Set(); rFatura(); $('#f-compras').scrollIntoView({ behavior: reduced ? 'auto' : 'smooth' }); });
$('#f-pes-f').addEventListener('submit', (e) => {
  e.preventDefault();
  const i = $('#f-pes'), txt = i.value.trim(); if (!txt) { i.focus(); return; }
  const ja = pessoas().find((p) => norm(p) === norm(txt)), dentro = ja && (!fk || pesDa(fk).includes(ja));
  i.value = '';
  if (dentro) { flash(`${ja} já está aqui.`, 'bad'); return; }
  const n = ja || poePessoa(txt); voltaPes(n);
  if (fk) flash(`${n} entrou. Agora toque nesse nome nas compras.`);
});
$('#f-fora').addEventListener('click', (e) => { const b = e.target.closest('[data-volta]'); if (b) voltaPes(b.dataset.volta); });
function voltaPes(n) {
  if (fk) poeDentro(fk, [...pesDa(fk), n]);
  save(); rFatura();
}
function fRow(t) {
  const tags = [t.tipo === 'Estorno' ? '<span class="tag acc">estorno</span>' : '',
    t.div && !isPend(t) ? '<span class="tag acc">valores diferentes</span>' : '', t.off ? '<span class="tag">não conta</span>' : ''].join('');
  const q = marcados(t);
  return `<div class="tr${isPend(t) ? ' pend' : ''}" data-id="${t.id}">`
    + `<button type="button" class="c-desc">${esc(nice(t.desc))}</button>`
    + `<span class="c-meta"><span>${dmLabel(t.data)}</span>${t.parc ? `<span>· parcela ${esc(t.parc)}</span>` : ''}${tags}</span>`
    + `<span class="c-val${t.valor < 0 ? ' neg' : ''}">${brl(t.valor)}${q.length > 1 && !t.div ? `<small>${brl(Math.abs(splitOf({ valor: t.valor, quem: q })[q.find((p) => p !== eu())]))} cada</small>` : ''}</span>`
    + (t.off ? '' : `<div class="c-who" role="group" aria-label="Quem participou">${chipsPessoas(q, { so: pesDa(t.fat), extra: q })}</div>`) + '</div>';
}
$('#f-tbl').addEventListener('click', (e) => {
  const lt = e.target.closest('[data-lote]'); if (lt) { openLote(lt.dataset.lote); return; }
  const tr = e.target.closest('[data-id]');
  if (!tr) return;
  const t = S.tx.find((x) => x.id === tr.dataset.id);
  const chip = e.target.closest('[data-p]');
  if (chip) { togglePessoa(t, chip.dataset.p); return; }
  if (!e.target.closest('.c-who')) openRow(t);
});
// Vale só para a compra tocada: nenhuma outra muda junto.
function togglePessoa(t, p) {
  const s = new Set(marcados(t));
  s.has(p) ? s.delete(p) : s.add(p);
  divide(t, [...s]);
  save(); rFatura();
}
function divide(t, quem) { t.quem = byPessoas(quem); delete t.div; Object.assign(t, { conf: false, quemEd: true, auto: false }); }
// Guarda como estava, para o "Desfazer".
function fotoTx(ts) {
  const cp = ts.map((t) => [t, JSON.parse(JSON.stringify({ quem: t.quem || [], div: t.div || null, conf: !!t.conf, quemEd: !!t.quemEd, auto: !!t.auto }))]);
  return () => { for (const [t, o] of cp) { Object.assign(t, o); if (!o.div) delete t.div; } };
}

/* ---------- várias compras de uma vez ---------- */
const LT = { ts: [], quem: [] };
$('#f-lote').addEventListener('click', () => openLote(null));
function openLote(card) {
  const rows = fatRows(fk).filter((t) => counts(t) && (card === null || t.cartao === card)), pend = rows.filter(isPend);
  LT.ts = pend.length ? pend : rows; LT.quem = [];
  $('#lt-t').textContent = pend.length ? `Dividir ${nCompras(LT.ts.length)}` : 'Mudar todas as compras';
  $('#lt-s').textContent = [card ? cardLabel(card) : '', brl(sum(LT.ts, (t) => t.valor)), pend.length ? 'as já divididas não mudam' : 'troca a divisão que já estava feita'].filter(Boolean).join(' · ');
  rLote(); abre('d-lote');
}
function rLote() {
  $('#lt-quem').innerHTML = chipsPessoas(LT.quem, { lg: true, so: pesDa(fk) });
  const per = {}; for (const t of LT.ts) for (const [p, v] of Object.entries(splitOf({ valor: t.valor, quem: LT.quem }))) per[p] = r2((per[p] || 0) + v);
  $('#lt-each').textContent = LT.quem.length ? LT.quem.map((p) => `${p} ${brl(per[p])}`).join(' · ') : 'Toque em quem divide estas compras.';
  $('#lt-ok').disabled = !LT.quem.length;
}
$('#lt-quem').addEventListener('click', (e) => {
  const b = e.target.closest('[data-p]'); if (!b) return;
  const s = new Set(LT.quem); s.has(b.dataset.p) ? s.delete(b.dataset.p) : s.add(b.dataset.p);
  LT.quem = byPessoas([...s]); rLote();
});
$('#lt-ok').addEventListener('click', () => {
  if (!LT.quem.length) return;
  const volta = fotoTx(LT.ts), n = LT.ts.length;
  for (const t of LT.ts) divide(t, LT.quem);
  if (!fatRows(fk).some(isPend)) fFil = 'all';
  fecha('d-lote'); save(); rFatura();
  flash(`${nCompras(n)} ${n === 1 ? 'dividida' : 'divididas'}.`, 'ok', () => { volta(); fFil = null; fKeep = new Set(); save(); rFatura(); });
});

/* ---------- uma compra: pessoas, valores diferentes ---------- */
const R = { t: null, quem: [], modo: 'igual', vals: {} };
function openRow(t) {
  Object.assign(R, { t, quem: marcados(t), modo: t.div && !t.conf ? 'valores' : 'igual', vals: t.div && !t.conf ? { ...t.div } : {} });
  $('#rw-t').textContent = nice(t.desc);
  $('#rw-info').textContent = [dmLabel(t.data), cardLabel(t.cartao), t.parc ? `parcela ${t.parc}` : '', brl(t.valor)].filter(Boolean).join(' · ');
  $$('input[name=rw-modo]').forEach((r) => { r.checked = r.value === R.modo; });
  opts($('#rw-cat'), CAT_NAMES.map((c) => [c, `${catIcon(c)} ${c}`]), resolveCat(t.cat));
  $('#rw-obs').value = t.obs || '';
  $('#rw-off').checked = !!t.off;
  $('#rw-edit').hidden = t.origem !== 'manual';
  $('#rw-msg').textContent = '';
  renderRow();
  abre('d-row');
}
function eqVals() { const o = splitOf({ valor: R.t.valor, quem: R.quem }); R.vals = {}; for (const p of R.quem) R.vals[p] = o[p]; }
function renderRow() {
  $('#rw-quem').innerHTML = chipsPessoas(R.quem, { lg: true, extra: R.quem, so: R.t.origem === 'pdf' ? pesDa(R.t.fat) : null });
  $('#rw-modo').hidden = R.quem.length < 2;
  const modo = R.quem.length < 2 ? 'igual' : R.modo;
  if (modo === 'valores') {
    if (R.quem.some((p) => R.vals[p] == null) || Object.keys(R.vals).some((p) => !R.quem.includes(p))) eqVals();
    $('#rw-div').innerHTML = R.quem.map((p) => `<div class="divrow"><b>${esc(p)}</b><input inputmode="decimal" autocomplete="off" data-v="${esc(p)}" value="${String(R.vals[p]).replace('.', ',')}" aria-label="Valor de ${esc(p)}"></div>`).join('');
    $('#rw-div').hidden = false;
  } else { $('#rw-div').hidden = true; $('#rw-div').innerHTML = ''; }
  updRow();
}
function updRow() {
  const modo = R.quem.length < 2 ? 'igual' : R.modo;
  const el = $('#rw-each');
  if (!R.quem.length) { el.textContent = 'Marque quem participou desta compra.'; el.className = 'each'; return; }
  if (modo === 'igual') {
    const o = splitOf({ valor: R.t.valor, quem: R.quem });
    el.textContent = R.quem.length === 1 ? `Tudo para ${R.quem[0]}.` : R.quem.map((p) => `${p} ${brl(o[p])}`).join(' · ');
    el.className = 'each'; return;
  }
  const s = r2(sum(R.quem, (p) => R.vals[p] || 0));
  const falta = r2(R.t.valor - s);
  el.textContent = Math.abs(falta) < 0.005 ? `Soma ${brl(s)}: bate com a compra.` : `Soma ${brl(s)} de ${brl(R.t.valor)}: ${falta > 0 ? 'faltam' : 'passou'} ${brl(Math.abs(falta))}.`;
  el.className = 'each ' + (Math.abs(falta) < 0.005 ? 'pos' : 'neg');
}
$('#rw-quem').addEventListener('click', (e) => {
  const b = e.target.closest('[data-p]');
  if (!b) return;
  const s = new Set(R.quem);
  s.has(b.dataset.p) ? s.delete(b.dataset.p) : s.add(b.dataset.p);
  R.quem = byPessoas([...s]);
  if (R.modo === 'valores') eqVals();
  renderRow();
});
$('#rw-f').addEventListener('change', (e) => { if (e.target.name === 'rw-modo') { R.modo = e.target.value; eqVals(); renderRow(); } });
$('#rw-div').addEventListener('input', (e) => { const i = e.target.closest('[data-v]'); if (i) { const v = parseBRL(i.value); R.vals[i.dataset.v] = Number.isNaN(v) ? 0 : r2(v); updRow(); } });
$('#rw-edit').addEventListener('click', () => { fecha('d-row'); openAdd(R.t); });
$('#rw-f').addEventListener('submit', (e) => {
  e.preventDefault();
  const t = R.t, off = $('#rw-off').checked;
  if (!R.quem.length && !off) { $('#rw-msg').textContent = 'Marque pelo menos uma pessoa.'; return; }
  const modo = R.quem.length < 2 ? 'igual' : R.modo;
  if (modo === 'valores') {
    const s = r2(sum(R.quem, (p) => R.vals[p] || 0));
    if (Math.abs(s - t.valor) >= 0.005) { $('#rw-msg').textContent = `Os valores precisam somar ${brl(t.valor)}.`; return; }
    t.div = {}; for (const p of R.quem) t.div[p] = R.vals[p];
  } else delete t.div;
  const cat = $('#rw-cat').value;
  if (cat !== t.cat) learn(t.desc, cat);
  Object.assign(t, { quem: [...R.quem], cat, nat: natOf(cat), obs: $('#rw-obs').value.trim(), off, conf: false, quemEd: true, auto: false });
  save(); fecha('d-row'); render();
});

/* ---------- subir PDF ---------- */
let imp = null;
function openImport() {
  imp = null;
  $('#imp-step1').hidden = false; $('#imp-step2').hidden = true; $('#imp-pw-f').hidden = true; $('#imp-esc').hidden = false; $('#d-imp-t').textContent = 'Juntar fatura';
  $('#imp-ok').hidden = true; $('#imp-msg').textContent = ''; $('#imp-pw').value = '';
  abre('d-imp');
}
// O botão da tela já abre a escolha do arquivo; a janela só aparece para a senha e a conferência.
async function pegaPdf(e) {
  const f = e.target.files[0]; if (!f) return;
  if (e.target.id === 'f-file') openImport();
  $('#imp-pw-f').hidden = true; 
  imp = { name: f.name, buf: await f.arrayBuffer() };
  e.target.value = '';
  readImport('');
}
$('#f-file').addEventListener('change', pegaPdf);
$('#imp-file').addEventListener('change', pegaPdf);
$('#imp-pw-f').addEventListener('submit', (e) => { e.preventDefault(); readImport($('#imp-pw').value); });
async function readImport(pw) {
  const { readPdf, parseFatura, sha256, PdfPasswordError } = await import('./parser.js');
  $('#imp-msg').textContent = 'Lendo o PDF…'; $('#imp-esc').hidden = true;
  const falha = (m) => { $('#imp-msg').textContent = m; $('#imp-esc').hidden = false; $('#imp-pw-f').hidden = true; };
  try {
    imp.hash = imp.hash || await sha256(imp.buf.slice(0));
    const pages = await readPdf(imp.buf.slice(0), pw);
    $('#imp-pw').value = '';
    const r = parseFatura(pages);
    if (!r.hasText) { falha('Este PDF não tem texto que dê para ler (parece imagem escaneada). Use o PDF que o banco manda por e-mail.'); return; }
    if (!r.rows.length) { falha('Abri o PDF, mas não achei compras nele. Confira se é a fatura do cartão.'); return; }
    if (!r.venc) { falha('Achei as compras, mas não a data de vencimento. Confira se é a fatura do cartão.'); return; }
    imp.r = r;
    showImport();
  } catch (err) {
    if (err instanceof PdfPasswordError) {
      $('#imp-pw-f').hidden = false;
      $('#imp-msg').textContent = err.wrong ? 'Senha errada. Tente de novo.' : '';
      $('#imp-pw').focus();
    } else { falha('Não consegui abrir este arquivo como PDF. Confira se é o PDF da fatura.'); console.error(err); }
  }
}
function showImport() {
  const r = imp.r;
  imp.k = ym(r.venc);
  $('#imp-step1').hidden = true; $('#imp-step2').hidden = false;
  const nc = r.rows.filter((x) => x.tipo !== 'Pagamento').length;
  $('#d-imp-t').textContent = `Fatura de ${ymLabel(imp.k, true)}`;
  $('#imp-tot').textContent = brl(r.total ?? r.soma);
  $('#imp-res').textContent = `vence ${dmLabel(r.venc)} · ${nc} ${nc === 1 ? 'compra' : 'compras'}`;
  const ck = $('#imp-check');
  const dif = r.total != null ? r2(r.total - r.soma) : null;
  if (dif == null) { ck.className = 'note'; ck.textContent = `As compras somam ${brl(r.soma)}. Não achei o total no PDF para conferir.`; }
  else if (Math.abs(dif) < 0.02) { ck.className = 'note ok'; ck.textContent = 'Conferido: a soma das compras bate com o total do banco.'; }
  else { ck.className = 'note'; ck.textContent = `As compras somam ${brl(r.soma)} e a fatura cobra ${brl(r.total)} (diferença de ${brlS(dif)}). Pode ser saldo anterior ou encargo.`; }
  const ruins = (r.check || []).filter((c) => !c.ok);
  if (r.check?.length && !ruins.length) {
    ck.className = 'note ok';
    ck.textContent = 'Conferido: as compras batem com o banco.' + (dif != null && Math.abs(dif) >= 0.02 ? ` ${brl(Math.abs(dif))} ${dif > 0 ? 'a mais é saldo anterior ou encargo' : 'a menos é crédito ou desconto'}.` : '');
  } else if (r.check?.length) {
    const t = ` Atenção: no cartão ${ruins.map((c) => `${c.cartao} li ${brl(c.lido)} e o banco diz ${brl(c.banco)}`).join('; ')}. Pode faltar compra; confira antes de dividir.`;
    ck.textContent += t;
    ck.className = 'note';
  }
  imp.plan = planImport(r, imp.k);
  renderPlan();
  const old = S.fat[imp.k];
  $('#imp-msg').textContent = old?.fonte === 'pdf' ? `A fatura de ${ymLabel(imp.k, true)} já tinha sido importada. Esta substitui, mantendo quem você já marcou.` : '';
  $('#imp-list').innerHTML = r.rows.map((x) => `<li><span class="d">${x.parc ? `<span class="tag">${x.parc}</span> ` : ''}${esc(nice(x.desc))}</span><span class="m">${dmLabel(x.data)} · final ${esc(x.cartao || '?')}${x.tipo !== 'Compra' ? ' · ' + x.tipo.toLowerCase() : ''}</span><span class="x">${brl(x.valor)}</span></li>`).join('');
  $('#imp-ok').hidden = false;
}
// Conciliação: antes de mudar qualquer coisa, mostra o que junta, o que entra e o que passa.
function planImport(r, k) {
  const antigos = S.tx.filter((t) => t.cartao && (t.fat === k || (t.origem === 'manual' && t.fat === ymAdd(k, 1))));
  const { pairs, sobra } = matchRows(antigos, r.rows);
  const dias = (a, b) => Math.abs(parseISO(a) - parseISO(b)) / 864e5;
  const pix = S.tx.filter((t) => !t.cartao && t.origem === 'manual' && t.tipo === 'Compra');
  const sus = [];
  for (const pr of pairs) {
    if (pr.old || pr.r.tipo !== 'Compra') continue;
    const t = pix.find((x) => !sus.some((z) => z.t === x) && Math.abs(x.valor - pr.r.valor) < 0.011 && dias(x.data, pr.r.data) <= 2);
    if (t) sus.push({ pr, t, on: true });
  }
  return { pairs, sobra, sus };
}
function renderPlan() {
  const { pairs, sobra, sus } = imp.plan, k = imp.k;
  const seus = pairs.filter((p) => p.old?.origem === 'manual');
  const re = pairs.filter((p) => p.old?.origem === 'pdf');
  const novas = pairs.filter((p) => !p.old && p.r.tipo !== 'Pagamento').length - sus.filter((z) => z.on).length;
  const passam = sobra.filter((t) => t.origem !== 'pdf' && t.fat === k);
  const li = (ic, txt, det) => `<li><span class="ci">${ic}</span><span>${txt}${det ? `<details><summary>ver</summary><ul>${det}</ul></details>` : ''}</span></li>`;
  const par = (p) => `<li>${esc(nice(p.old.desc))} ${brl(p.old.valor)} → ${esc(nice(p.r.desc))} ${brl(p.r.valor)}${p.old.cartao !== p.r.cartao ? ' (outro cartão)' : ''}${p.how === 'valor' ? ' (valor ajustado)' : ''}</li>`;
  // Só chama a atenção quando há dúvida; o resto fica recolhido.
  $('#imp-plan').innerHTML = `<details class="more"${sus.length ? ' open' : ''}><summary>${sus.length ? 'Confira antes de juntar' : 'O que muda'}</summary><ul class="conc">`
    + (re.length ? li('↺', `Esta fatura já tinha entrado: as <b>${re.length}</b> linhas são as mesmas e ficam como estão. Nada duplica.`) : '')
    + (seus.length ? li('✓', `<b>${seus.length}</b> você já tinha ${seus.length === 1 ? 'lançado: virou uma só' : 'lançado: viram uma só cada'}, sem duplicar.`, seus.map(par).join('')) : '')
    + (novas > 0 ? li('＋', `<b>${novas}</b> ${novas === 1 ? 'entra' : 'entram'} agora (você não tinha lançado).`) : '')
    + (passam.length ? li('→', `<b>${passam.length}</b> que você lançou ${passam.length === 1 ? 'não veio nesta fatura: passa' : 'não vieram nesta fatura: passam'} para a próxima.`, passam.map((t) => `<li>${esc(nice(t.desc))} ${brl(t.valor)} · ${dmLabel(t.data)}</li>`).join('')) : '')
    + sus.map((z, i) => li('⚠', `Você lançou <b>${esc(nice(z.t.desc))}</b> (${brl(z.t.valor)}, ${dmLabel(z.t.data)}) como Pix, mas a fatura tem <b>${esc(nice(z.pr.r.desc))}</b> no mesmo valor.<label class="chk"><input type="checkbox" data-sus="${i}" ${z.on ? 'checked' : ''}> É a mesma compra: juntar</label>`)).join('')
    + '</ul></details>';
}
$('#imp-plan').addEventListener('change', (e) => { const i = e.target.dataset.sus; if (i != null) { imp.plan.sus[+i].on = e.target.checked; renderPlan(); } });
$('#imp-ok').addEventListener('click', () => {
  const r = imp.r, k = imp.k;
  for (const c of r.cards) if (!S.cfg.cartoes[c]) S.cfg.cartoes[c] = { nome: '', quem: S.cfg.eu ? [S.cfg.eu] : [], misto: true };
  // Fatura nova começa com as pessoas da última.
  if (!S.cfg.dentro?.[k] && !fatRows(k).length) { const u = fatJuntas()[0]; poeDentro(k, u ? pesDa(u) : pessoas()); }
  const { pairs, sobra, sus } = imp.plan;
  for (const z of sus) if (z.on) z.pr.old = z.t;
  // Ninguém é marcado pelo costume da loja. Só a parcela seguinte de uma compra que você já dividiu segue igual, porque é a mesma compra.
  const parcelaDe = (row) => {
    const [n, de] = (row.parc || '').split('/').map(Number); if (!(n > 1)) return null;
    const a = S.tx.filter((t) => t.quemEd && t.quem?.length && counts(t) && t.cartao === row.cartao && Math.abs(t.valor - row.valor) < 0.03 && mkey(t.desc) === mkey(row.desc)
      && +t.parc?.split('/')[0] === n - 1 && +t.parc.split('/')[1] === de);
    return a.length === 1 ? a[0] : null;
  };
  const usados = new Set(pairs.map((p) => p.old).filter(Boolean));
  const keep = S.tx.filter((t) => !(t.fat === k && t.cartao) && !usados.has(t));
  const out = [];
  for (const { r: row, old } of pairs) {
    const c = S.cfg.cartoes[row.cartao] || { quem: [S.cfg.eu].filter(Boolean), misto: true };
    let t;
    if (old) {
      t = { ...old, data: row.data, desc: row.desc, valor: row.valor, parc: row.parc, cartao: row.cartao, tipo: row.tipo, origem: 'pdf', fat: k };
      if (old.origem === 'manual') { t.quemEd = true; t.lanc = true; t.av = old.desc; }
    } else {
      let cat = row.tipo === 'Pagamento' ? OUTROS : c.cat ? resolveCat(c.cat) : categorize(row.desc, row.parc, S.cfg.regras);
      const ant = row.tipo === 'Compra' ? parcelaDe(row) : null;
      let quem = ant ? [...ant.quem] : [...(c.quem || [])];
      let conf = !!c.misto && !ant;
      const n = norm(row.desc);
      if (/JUROS|MULTA|ANUIDADE|ENCARGO|TARIFA/.test(n) && S.cfg.eu) { quem = [S.cfg.eu]; conf = false; }
      if (/^IOF/.test(n)) {
        const orig = [...out].reverse().find((o) => o.cartao === row.cartao && o.tipo === 'Compra' && !/^IOF/.test(norm(o.desc)));
        if (orig) { quem = [...orig.quem]; conf = orig.conf; cat = orig.cat; }
      }
      t = { id: newId(), origem: 'pdf', criado: Date.now(), ...row, fat: k, cat, nat: natOf(cat), quem, obs: '', conf };
      if (ant) { t.quemEd = true; if (ant.div) { if (ant.valor === row.valor) t.div = { ...ant.div }; else t.conf = true; } }
      if (row.tipo === 'Pagamento') { t.off = true; t.conf = false; }
    }
    out.push(t);
  }
  for (const t of sobra) {
    if (t.origem === 'pdf' || t.fat !== k) continue;
    t.conf = true; t.fat = ymAdd(k, 1);
    t.obs = (t.obs ? t.obs + ' · ' : '') + `não estava na fatura de ${ymLabel(k)}`;
    out.push(t);
  }
  S.tx = [...keep, ...out];
  S.fat[k] = { venc: r.venc, total: r.total, fonte: 'pdf', hash: imp.hash, em: new Date().toISOString(), arquivo: imp.name };
  save();
  fecha('d-imp');
  imp = null;
  fk = k;
  const pend = fatRows(k).filter(isPend).length;
  go('fatura');
  flash(pend ? `Pronto. ${pend === 1 ? 'Falta' : 'Faltam'} ${nCompras(pend)} para dividir.` : 'Pronto. Tudo já está dividido.');
});

/* ================= A CONTA DE CADA UM ================= */
const itemTxt = (t) => nice((!t.cartao && t.av) || t.desc);
function ratData(k) {
  const todas = fatRows(k), rows = todas.filter((t) => counts(t)), per = {};
  const sem = rows.filter(isPend);
  for (const t of rows) {
    if (isPend(t)) continue;
    for (const [p, v] of Object.entries(splitOf(t))) { (per[p] ||= { v: 0, itens: [] }); per[p].v += v; per[p].itens.push({ t, v }); }
  }
  for (const p in per) { per[p].v = r2(per[p].v); per[p].itens.sort((a, b) => a.t.data.localeCompare(b.t.data)); }
  return { rows, per, sem, fora: todas.filter((t) => !counts(t)), total: r2(sum(rows, (t) => t.valor)) };
}
// Quanto a pessoa ainda deve nesta fatura. "Pagou" guarda o valor: se a parte mudar depois, aparece a diferença.
function restaDe(k, p, v) { const x = S.cfg.pagos[k]?.[p]; return x === true ? 0 : r2(v - (x || 0)); }

/* ---------- a conta de uma pessoa: na fatura (k) ou nos avulsos (sem k) ---------- */
const PS = { p: '', k: null };
function dadosPes() {
  if (PS.k) return ratData(PS.k).per[PS.p] || { v: 0, itens: [] };
  const itens = deveItens(PS.p); return { v: r2(sum(itens, (i) => i.v)), itens };
}
const titPes = () => (PS.k ? `da ${nomeFat(PS.k)}` : 'dos gastos no Pix');
function openPes(p, k) { Object.assign(PS, { p, k }); rPes(); abre('d-pes'); }
function rPes() {
  const { p, k } = PS, o = dadosPes(), sou = p === eu(), n = o.itens.length, resta = k ? restaDe(k, p, o.v) : o.v, pago = !!k && n > 0 && Math.abs(resta) < 0.01;
  $('#ps-t').textContent = p + (sou ? ' (você)' : '');
  $('#ps-v').textContent = brl(o.v);
  $('#ps-s').textContent = n ? `${nCompras(n)} ${k ? 'na ' + nomeFat(k) : 'no Pix'}${!pago && k && resta !== o.v ? (resta > 0 ? ` · falta ${brl(resta)}` : ` · pagou ${brl(-resta)} a mais`) : ''}` : `Nenhuma compra ainda. Toque em ${p} nas compras de que participou.`;
  $('#ps-acts').hidden = sou || !n; $('#ps-pago').hidden = sou || !n; $('#ps-fone-l').hidden = sou;
  $('#ps-pago').textContent = pago ? 'Pagou ✓' : 'Marcar como pago'; $('#ps-pago').setAttribute('aria-pressed', pago);
  $('#ps-fone').value = S.cfg.fones[p] || '';
  $('#ps-tira').hidden = sou || !k;
  $('#ps-itens').innerHTML = o.itens.map(({ t, v }) => `<tr><td>${dmLabel(t.data)}</td><td>${esc(itemTxt(t))}${t.parc ? ` <small>${esc(t.parc)}</small>` : ''}${t.quem.length > 1 ? ` <small>· ${t.div ? 'valor combinado' : `${brl(t.valor)} ÷ ${t.quem.length}`}</small>` : ''}</td><td>${brl(v)}</td></tr>`).join('');
}
$('#ps-fone').addEventListener('change', (e) => { const v = e.target.value.trim(); if (v) S.cfg.fones[PS.p] = v; else delete S.cfg.fones[PS.p]; save(); });
$('#ps-tira').addEventListener('click', () => {
  const { p, k } = PS, ts = fatRows(k).filter((t) => t.quem?.includes(p)), volta = fotoTx(ts), antes = pesDa(k);
  for (const t of ts) if (isPend(t)) t.quem = t.quem.filter((x) => x !== p); else divide(t, t.quem.filter((x) => x !== p));
  poeDentro(k, antes.filter((x) => x !== p));
  save(); fecha('d-pes'); rFatura();
  flash(`${p} saiu desta fatura.`, 'ok', () => { volta(); poeDentro(k, antes); save(); rFatura(); });
});
$('#d-pes').addEventListener('click', async (e) => {
  const b = e.target.closest('[data-act]'); if (!b) return;
  const { p, k } = PS, o = dadosPes();
  if (b.dataset.act === 'pago') {
    if (k) {
      const pg = (S.cfg.pagos[k] ||= {});
      if (Math.abs(restaDe(k, p, o.v)) < 0.01) delete pg[p]; else pg[p] = o.v || true;
      save(); rPes(); rFatura();
    } else {
      for (const i of o.itens) (i.t.rec ||= {})[p] = true;
      save(); fecha('d-pes'); rHoje();
      flash(`${p} pagou ${brl(o.v)}.`, 'ok', () => { for (const i of o.itens) delete i.t.rec[p]; save(); rHoje(); });
    }
    return;
  }
  const txt = resumoTxt(p, o, titPes());
  if (b.dataset.act === 'wa') {
    let f = ($('#ps-fone').value || '').replace(/\D/g, '');
    if (f.length === 10 || f.length === 11) f = '55' + f;
    window.open(`https://wa.me/${f}?text=${encodeURIComponent(txt)}`, '_blank', 'noopener');
  } else if (b.dataset.act === 'copy') {
    try { await navigator.clipboard.writeText(txt); flash(`Conta de ${p} copiada.`); } catch { flash('Não consegui copiar.', 'bad'); }
  } else if (b.dataset.act === 'img') {
    b.disabled = true;
    try {
      const blob = await resumoImg(p, o, titPes());
      const file = new File([blob], `${norm(p).toLowerCase()}-${k ? 'fatura-' + k : 'pix'}.png`, { type: 'image/png' });
      if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file] });
      else {
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob); a.download = file.name; document.body.append(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 4000);
        flash('Imagem salva. Mande pelo app que preferir.');
      }
    } catch (err) { if (err?.name !== 'AbortError') flash('Não consegui gerar a imagem.', 'bad'); }
    b.disabled = false;
  }
});
function resumoTxt(p, o, tit) {
  const linhas = o.itens.map(({ t, v }) => `${dmLabel(t.data)} ${itemTxt(t)}${t.parc ? ` (${t.parc})` : ''}: ${brl(v)}${t.quem.length > 1 ? ` (de ${brl(t.valor)})` : ''}`);
  return [`Oi, ${p}! Sua parte ${tit}:`, '', ...linhas, '', `*Total: ${brl(o.v)}*`, S.cfg.pix ? `Pix: ${S.cfg.pix}` : ''].filter((x, i, a) => x !== '' || (i > 0 && a[i - 1] !== '')).join('\n').trim();
}
async function resumoImg(p, o, tit) {
  const [tb, tc, ti] = TONES[perTone(p)];
  const F = (w, s) => `${w} ${s}px Fraunces, Georgia, serif`;
  try { await document.fonts.load('800 32px Fraunces'); } catch { /* usa a reserva */ }
  const W = 1080, rowH = 76, n = o.itens.length;
  const H = 120 + 230 + 40 + n * rowH + 40 + 200 + (S.cfg.pix ? 70 : 0) + 60;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  const rr = (x, y, w, h, r) => { g.beginPath(); if (g.roundRect) g.roundRect(x, y, w, h, r); else g.rect(x, y, w, h); };
  const fit = (s, max) => { if (g.measureText(s).width <= max) return s; while (s.length > 1 && g.measureText(s + '…').width > max) s = s.slice(0, -1); return s + '…'; };
  g.fillStyle = '#F8F5EF'; g.fillRect(0, 0, W, H);
  g.fillStyle = '#FFFFFF'; rr(48, 48, W - 96, H - 96, 44); g.fill();
  g.fillStyle = tb; rr(48, 48, W - 96, 260, [44, 44, 0, 0]); g.fill();
  g.fillStyle = tc; g.fillRect(48, 300, W - 96, 8);
  g.fillStyle = ti; g.font = F(700, 34); g.fillText(fit(`Sua parte ${tit}`, W - 200), 100, 130);
  g.font = F(800, 72); g.fillText(p, 100, 220);
  g.font = F(600, 30); g.fillText(`${n} ${n === 1 ? 'compra' : 'compras'}`, 100, 272);
  let y = 380;
  for (const { t, v } of o.itens) {
    g.fillStyle = '#98A29B'; g.font = F(600, 28); g.fillText(dmLabel(t.data), 100, y + 44);
    g.fillStyle = '#2D3631'; g.font = F(600, 32);
    const extra = (t.parc ? ` ${t.parc}` : '') + (t.quem.length > 1 ? (t.div ? ' · combinado' : ` · ÷${t.quem.length}`) : '');
    g.fillText(fit(itemTxt(t) + extra, 560), 210, y + 44);
    g.font = F(800, 32); g.textAlign = 'right'; g.fillText(brl(v), W - 100, y + 44); g.textAlign = 'left';
    g.fillStyle = '#EFEAE1'; g.fillRect(100, y + rowH - 2, W - 200, 2);
    y += rowH;
  }
  y += 40;
  g.fillStyle = tb; rr(100, y, W - 200, 150, 28); g.fill();
  g.fillStyle = ti; g.font = F(700, 32); g.fillText('Total', 140, y + 88);
  g.font = F(800, 64); g.textAlign = 'right'; g.fillText(brl(o.v), W - 140, y + 98); g.textAlign = 'left';
  y += 190;
  if (S.cfg.pix) { g.fillStyle = '#6B766F'; g.font = F(600, 30); g.fillText(fit(`Pix: ${S.cfg.pix}`, W - 200), 100, y + 20); }
  return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('canvas'))), 'image/png'));
}

/* ================= MAIS ================= */
const MAIS = {
  orc: ['🎯', 'Orçamento', 'butter'], prev: ['📈', 'Previsão', 'sky'], parc: ['📦', 'Parcelas', 'lav'], ass: ['📺', 'Assinaturas', 'rose'],
  inv: ['🌱', 'Investimentos', 'mint'], cart: ['💳', 'Cartões', 'sky'], cat: ['🏷️', 'Categorias', 'peach'], aj: ['🎛️', 'Ajustes', 'sand'],
};
// Ferramenta que você usa aparece; a que está vazia fica em "Outras ferramentas". Nada é apagado.
const EM_USO = {
  orc: () => Object.values(S.cfg.orc || {}).some((v) => v > 0),
  prev: () => S.cfg.saldo != null || !!(S.cfg.rec || []).length,
  parc: () => parcelSeries(S.tx).some((x) => x.resta > 0),
  ass: () => false,
  inv: () => !!(S.inv || []).length,
};
function rMenu() {
  const o = (S.cfg.maisOrdem || []).filter((k) => MAIS[k]), ordem = [...o, ...Object.keys(MAIS).filter((k) => !o.includes(k))];
  const oc = S.cfg.maisOcultas || [], ic = S.cfg.maisIcones || {};
  const aqui = (k) => !EM_USO[k] || (!oc.includes(k) && EM_USO[k]());
  const item = (k) => { const [e, n, t] = MAIS[k]; return `<button type="button" data-mk="${k}"><span class="mi t-${t}">${esc(ic[k] || e)}</span><span><b>${n}</b></span><span class="chev">›</span></button>`; };
  const fora = ordem.filter((k) => !aqui(k));
  $('#m-list').innerHTML = ordem.filter(aqui).map(item).join('');
  $('#m-list2').innerHTML = fora.map(item).join('');
  $('#m-outras').hidden = !fora.length;
}
$('#m-menu').addEventListener('click', (e) => { const b = e.target.closest('[data-mk]'); if (b) go('mais', b.dataset.mk); });
function rMais() {
  $('#m-menu').hidden = !!mPane;
  if (!mPane) rMenu();
  for (const p of ['orc', 'prev', 'parc', 'ass', 'inv', 'cart', 'cat', 'aj']) $('#p-' + p).hidden = mPane !== p;
  $('#a-ver').textContent = `Finanças ${VERSION} · dados só neste aparelho`;
  if (mPane) ({ orc: rOrc, prev: rPrev, parc: rParc, ass: rAss, cart: rAjustes, cat: rCats, inv: rInv, aj: rAjustes })[mPane]?.();
}
function barRows(el, rows) {
  const m = Math.max(1, ...rows.map((r) => Math.abs(r.v)));
  el.innerHTML = rows.map((r) => `<div class="bar"><span class="n">${esc(r.n)}</span><span class="t"><i style="width:${Math.abs(r.v) / m * 100}%"></i></span><span class="x">${r.x ?? brl(r.v)}</span></div>`).join('') || '<p class="mut">Nada por aqui ainda.</p>';
}
function niceStep(max) {
  const raw = max / 3;
  const p = Math.pow(10, Math.floor(Math.log10(raw || 1)));
  for (const m of [1, 2, 2.5, 5, 10]) if (raw <= m * p) return m * p;
  return 10 * p;
}
function cols(el, data) {
  if (!data.length) { el.innerHTML = '<p class="mut">Ainda sem dados para o gráfico.</p>'; el.style.display = 'block'; return; }
  el.style.display = '';
  const max = Math.max(1, ...data.map((d) => d.v));
  const step = niceStep(max);
  const top = Math.ceil(max / step) * step;
  const ticks = [];
  for (let v = 0; v <= top + 0.1; v += step) ticks.push(v);
  el.innerHTML = `<div class="yax">${ticks.map((t) => `<span style="bottom:${t / top * 100}%">${brlK(t)}</span>`).join('')}</div>`
    + `<div class="plot">${ticks.slice(1).map((t) => `<div class="gl" style="bottom:${t / top * 100}%"></div>`).join('')}`
    + data.map((d, i) => `<div class="c"><b>${i && Math.abs(d.v - data[i - 1].v) < 0.5 ? '' : brlK(d.v)}</b><i style="height:${d.v / top * 100}%"></i></div>`).join('')
    + `</div><div class="xl">${data.map((d) => `<span>${esc(d.label)}</span>`).join('')}</div>`;
}

function rOrc() {
  const mes = ym(todayStr());
  const bm = byMonthCat(S.tx, eu())[mes] || {};
  const nm = normal(S.tx, eu(), mes);
  const dia = new Date().getDate(), dm = daysIn(mes);
  const cats = [...new Set([...Object.keys(S.cfg.orc).filter((c) => S.cfg.orc[c]), ...Object.keys(bm)])];
  const prev = (c) => { const r = bm[c] || 0; return natOf(c) === 'Variavel' ? r / dia * dm : r; };
  const rows = cats.map((c) => ({ c, r: bm[c] || 0, lim: S.cfg.orc[c] || 0, p: prev(c) })).sort((a, b) => (b.lim ? b.r / b.lim : 0) - (a.lim ? a.r / a.lim : 0) || b.r - a.r);
  const limT = sum(rows, (x) => x.lim), rT = sum(rows, (x) => x.r);
  $('#o-lead').textContent = limT ? `${brl(rT)} de ${brl(limT)} planejados em ${ymLabel(mes, true)}. ${dm - dia === 1 ? 'Falta 1 dia' : `Faltam ${dm - dia} dias`}.` : 'Sem limites ainda.';
  $('#o-list').innerHTML = rows.map((x) => {
    const max = Math.max(x.lim, x.p, x.r, 1);
    const st = x.lim ? (x.r > x.lim ? 'bad' : (x.p > x.lim || x.r > x.lim * 0.8) ? 'amb' : 'ok') : 'ok';
    const msg = !x.lim ? `sem limite · ${natOf(x.c) === 'Variavel' ? `no ritmo, fecha em ${brl(x.p)}` : 'valor fixo'}`
      : x.r > x.lim ? `passou ${brl(x.r - x.lim)} do limite`
        : x.p > x.lim ? `no ritmo, passa do limite: fecha em ${brl(x.p)}` : `sobram ${brl(x.lim - x.r)}`;
    return `<div class="orc"><div class="top"><b>${catIcon(x.c)} ${esc(x.c)}</b><span>${brl(x.r)}${x.lim ? ' / ' + brl(x.lim) : ''}</span></div>`
      + `<span class="t"><i class="${st}" style="width:${x.r / max * 100}%"></i>${x.lim ? `<u style="left:${x.lim / max * 100}%"></u>` : ''}</span><div class="s">${msg}</div></div>`;
  }).join('') || '<p class="mut">Sem gastos neste mês ainda.</p>';
  const f = $('#o-form');
  if (f.dataset.built !== String(nm.meses)) {
    f.innerHTML = CAT_NAMES.map((c) => `<label>${esc(c)}<input inputmode="decimal" autocomplete="off" name="${esc(c)}" value="${S.cfg.orc[c] ? String(S.cfg.orc[c]).replace('.', ',') : ''}" placeholder="${nm.porCat[c] ? 'seu normal: ' + brl(nm.porCat[c]) : 'sem limite'}"></label>`).join('')
      + '<div class="btns"><button class="btn pri" type="submit">Salvar limites</button><button class="btn" type="button" id="o-sug">Usar o meu normal</button></div>';
    f.dataset.built = String(nm.meses);
    $('#o-sug').onclick = () => { $$('input', f).forEach((i) => { const v = nm.porCat[i.name]; if (v && !i.value) i.value = String(Math.ceil(v)).replace('.', ','); }); };
  }
}
$('#o-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const o = {};
  $$('#o-form input').forEach((i) => { const v = parseBRL(i.value); if (v > 0) o[i.name] = r2(v); });
  S.cfg.orc = o; save(); flash('Limites salvos.'); rOrc();
});

function rPrev() {
  const fc = forecast(S, todayStr());
  const al = $('#pv-alert');
  const faixa = (p) => { const d = parseISO(p.d); const a = new Date(d); a.setDate(d.getDate() - 1); const b = new Date(d); b.setDate(d.getDate() + 1); return `entre ${dmLabel(iso(a))} e ${dmLabel(iso(b))}`; };
  al.hidden = false;
  if (fc.estado === 'negativo') { al.className = 'note bad'; al.textContent = `A conta deve ficar negativa ${faixa(fc.min)}, com ${brl(fc.min.v)}. O peso maior é a fatura no vencimento.`; }
  else if (fc.estado === 'pouca') { al.className = 'note'; al.textContent = `Fecha, mas com pouca folga: o dia mais apertado fica ${faixa(fc.min)}, com ${brl(fc.min.v)}.`; }
  else if (fc.estado === 'variacao') { al.className = 'note'; al.textContent = 'Sem o saldo de hoje, mostro só quanto o dinheiro deve subir ou descer. Informe o saldo lá embaixo.'; }
  else { al.className = 'note ok'; al.textContent = `Folgado: o dia mais apertado fica ${faixa(fc.min)}, ainda com ${brl(fc.min.v)}.`; }
  $('#pv-fim').textContent = fc.temSaldo ? brl(fc.fimMes.v) : brlS(fc.fimMes.v);
  $('#pv-fim').className = 'v big ' + (fc.fimMes.v < 0 ? 'neg' : '');
  $('#pv-fim-s').textContent = `em ${dmLabel(fc.fimMes.d)}${fc.temSaldo ? `, saindo de ${brl(S.cfg.saldo)} hoje` : ', a partir de hoje'}`;
  $('#pv-min').textContent = fc.temSaldo ? brl(fc.min.v) : brlS(fc.min.v);
  $('#pv-min').className = 'v ' + (fc.min.v < 0 ? 'neg' : '');
  $('#pv-min-s').textContent = faixa(fc.min);
  lineChart($('#pv-chart'), fc.pts, fc.temSaldo);
  $('#pv-how').innerHTML = [
    fc.temSaldo ? `Parte do saldo que você informou: ${brl(S.cfg.saldo)}${S.cfg.saldoEm ? ` em ${dmLabel(S.cfg.saldoEm)}` : ''}.` : 'Sem saldo informado: a linha começa em zero.',
    'Entradas e contas fixas no dia de cada uma.',
    ...fc.detalheFat.map((f) => `Fatura de ${ymLabel(f.k)} sai em ${dmLabel(f.venc)}: ${brl(f.total)}${f.estimado ? ' (estimada)' : ''}${f.outros > 0.5 ? `; voltam ${brl(f.outros)} da parte dos outros` : ''}.`),
    `Gasto fora do cartão no seu ritmo dos últimos 30 dias: ${brl(fc.caixaDia)} por dia.`,
    'Pagamento de fatura não conta como despesa: as compras já foram contadas.',
  ].map((s) => `<li>${esc(s)}</li>`).join('');
  $('#pv-rec').innerHTML = (S.cfg.rec || []).sort((a, b) => a.dia - b.dia).map((r, i) => `<li><span class="d">${esc(r.desc)}</span><span class="m">todo dia ${r.dia} · ${r.tipo === 'in' ? 'entrada' : 'saída'} <button class="btn sm" type="button" data-rm="${i}">Remover</button></span><span class="x ${r.tipo === 'in' ? 'pos' : ''}">${r.tipo === 'in' ? '+' : '-'}${brl(r.valor)}</span></li>`).join('') || '<li class="mut">Nada ainda. Comece pelo salário e pelas contas que não passam no cartão.</li>';
  $$('#pv-rec [data-rm]').forEach((b) => b.addEventListener('click', () => { S.cfg.rec.splice(+b.dataset.rm, 1); save(); rPrev(); }));
  $('#pv-saldo').value = S.cfg.saldo != null ? String(S.cfg.saldo).replace('.', ',') : '';
}
function lineChart(el, pts, temSaldo) {
  const narrow = el.clientWidth < 520;
  const W = Math.max(300, el.clientWidth || 600), H = narrow ? 240 : 220;
  const pl = narrow ? 46 : 56, pr = narrow ? 64 : 80, pt = 16, pb = 26;
  const vs = pts.map((p) => p.v);
  let lo = Math.min(0, ...vs), hi = Math.max(0, ...vs);
  if (hi - lo < 1) hi = lo + 100;
  const pad = (hi - lo) * 0.08; lo -= pad; hi += pad;
  const X = (i) => pl + (W - pl - pr) * (i / Math.max(1, pts.length - 1));
  const Y = (v) => pt + (H - pt - pb) * (1 - (v - lo) / (hi - lo));
  const step = niceStep(hi - lo);
  const ticks = [];
  for (let v = Math.ceil(lo / step) * step; v <= hi; v += step) ticks.push(v);
  const path = pts.map((p, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)} ${Y(p.v).toFixed(1)}`).join('');
  const area = `${path}L${X(pts.length - 1)} ${Y(Math.max(lo, 0))}L${X(0)} ${Y(Math.max(lo, 0))}Z`;
  const mes = pts[0].d.slice(0, 7);
  const viradaI = pts.findIndex((p) => p.d.slice(0, 7) !== mes);
  const last = pts[pts.length - 1];
  const xl = [0, viradaI > 0 ? viradaI : null, pts.length - 1].filter((x) => x != null);
  el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Saldo previsto de ${dmLabel(pts[0].d)} a ${dmLabel(last.d)}">`
    + '<defs><linearGradient id="pvg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:var(--accent)" stop-opacity=".16"/><stop offset="1" style="stop-color:var(--accent)" stop-opacity="0"/></linearGradient></defs>'
    + ticks.map((t) => `<line class="grid" x1="${pl}" x2="${W - pr}" y1="${Y(t)}" y2="${Y(t)}"/><text class="ax" x="${pl - 6}" y="${Y(t) + 4}" text-anchor="end">${brlK(t)}</text>`).join('')
    + (lo < 0 ? `<line class="zero" x1="${pl}" x2="${W - pr}" y1="${Y(0)}" y2="${Y(0)}"/><rect x="${pl}" y="${Y(0)}" width="${W - pl - pr}" height="${H - pb - Y(0)}" style="fill:var(--neg)" opacity=".08"/>` : '')
    + (viradaI > 0 ? `<line class="now" x1="${X(viradaI)}" x2="${X(viradaI)}" y1="${pt}" y2="${H - pb}"/>` : '')
    + `<path class="ar" d="${area}"/><path class="ln f" d="${path}"/>`
    + `<circle cx="${X(0)}" cy="${Y(pts[0].v)}" r="4.5" style="fill:var(--accent)"/>`
    + `<circle cx="${X(pts.length - 1)}" cy="${Y(last.v)}" r="4" style="fill:var(--card);stroke:var(--accent)" stroke-width="2"/>`
    + `<text class="lbl" x="${X(pts.length - 1) + 8}" y="${Y(last.v) + 4}" style="fill:var(${last.v < 0 ? '--neg' : '--fg'})">${temSaldo ? brlK(last.v) : (last.v > 0 ? '+' : '') + brlK(last.v)}</text>`
    + xl.map((i) => `<text class="ax" x="${X(i)}" y="${H - 6}" text-anchor="${i === 0 ? 'start' : i === pts.length - 1 ? 'end' : 'middle'}">${i === 0 ? 'hoje' : dmLabel(pts[i].d)}</text>`).join('')
    + pts.map((p, i) => `<rect class="hit" data-i="${i}" x="${X(i) - (W - pl - pr) / pts.length / 2}" y="${pt}" width="${(W - pl - pr) / pts.length}" height="${H - pt - pb}"/>`).join('')
    + '<circle id="pv-dot" r="5" stroke-width="2" style="display:none;fill:var(--accent);stroke:var(--card)"/></svg>';
  const tip = $('#pv-tip');
  tip.hidden = true;
  $$('.hit', el).forEach((r) => {
    const show = () => {
      const p = pts[+r.dataset.i];
      const dot = $('#pv-dot', el);
      dot.setAttribute('cx', X(+r.dataset.i)); dot.setAttribute('cy', Y(p.v)); dot.style.display = '';
      const evs = (p.ev || []).filter((e) => Math.abs(e.v) >= 1);
      tip.innerHTML = `<b>${dmLabel(p.d)}</b>: ${temSaldo ? brl(p.v) : brlS(p.v)}${evs.length ? '<br>' + evs.map((e) => `<span class="${e.v < 0 ? 'neg' : 'pos'}">${brlS(e.v)}</span> ${esc(e.what)}`).join('<br>') : ''}`;
      tip.hidden = false;
    };
    r.addEventListener('pointerenter', show);
    r.addEventListener('click', show);
  });
}
$('#pv-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const v = parseBRL($('#rc-val').value), dia = parseInt($('#rc-dia').value, 10);
  if (!(v > 0) || !(dia >= 1 && dia <= 31)) { flash('Confira o valor e o dia (1 a 31).', 'bad'); return; }
  S.cfg.rec.push({ desc: $('#rc-desc').value.trim(), valor: r2(v), dia, tipo: $('#rc-tipo').value });
  save(); e.target.reset(); flash('Adicionado à previsão.'); rPrev();
});
$('#pv-saldo-f').addEventListener('submit', (e) => {
  e.preventDefault();
  const raw = $('#pv-saldo').value.trim();
  if (!raw) { S.cfg.saldo = null; S.cfg.saldoEm = null; }
  else { const v = parseBRL(raw); if (Number.isNaN(v)) { flash('Não entendi o saldo. Use algo como 1.234,56.', 'bad'); return; } S.cfg.saldo = r2(v); S.cfg.saldoEm = todayStr(); }
  save(); flash('Saldo salvo.'); rPrev();
});

function rParc() {
  const series = parcelSeries(S.tx).filter((s) => s.resta > 0).sort((a, b) => b.falta - a.falta);
  const proj = parcelProjection(S.tx, null);
  const base = fatList()[0] || ym(todayStr());
  const ks = Object.keys(proj).filter((k) => k > base).sort().slice(0, 8);
  const tot = sum(series, (x) => x.falta);
  const minha = sum(series, (x) => x.falta * (shareOf(x.tx, eu()) / (x.valor || 1)));
  $('#pc-lead').textContent = series.length ? `Faltam ${brl(tot)}${minha > 0.5 && Math.abs(minha - tot) > 0.5 ? ` · sua parte ${brl(minha)}` : ''}` : 'Nenhuma parcela em aberto.';
  cols($('#pc-chart'), ks.map((k, i) => ({ k, label: ymLabel(k).split('/')[0], v: proj[k] })));
  $('#pc-list').innerHTML = series.map((s) => `<li><span class="d">${esc(nice(s.tx.desc))}</span><span class="m">${s.atual}/${s.total} · ${brl(s.valor)} por mês · até ${ymLabel(s.ultima)}${s.tx.quem?.length ? ' · ' + esc(s.tx.quem.join(', ')) : ''}</span><span class="x">${brl(s.falta)}<small>faltam ${s.resta}</small></span></li>`).join('') || '<li class="mut">Nada aqui.</li>';
}

function rAss() {
  const list = recorrentes(S.tx);
  const cortes = S.cfg.cortes;
  $('#as-list').innerHTML = list.map((r) => {
    const minha = shareOf(r.tx, eu());
    return `<label class="cut"><input type="checkbox" data-k="${esc(r.key)}" ${cortes[r.key] ? 'checked' : ''}><span><b>${esc(nice(r.desc))}</b></span><span class="x">${brl(r.valor)}</span>`
      + `<span class="w">${esc(r.cat)} · em ${r.vezes} faturas${r.tx.quem?.length > 1 ? ` · sua parte ${brl(minha)}` : ''}</span></label>`;
  }).join('') || '<p class="mut">Ainda não há assinatura que se repita em duas faturas.</p>';
  $$('#as-list input').forEach((c) => c.addEventListener('change', () => { if (c.checked) cortes[c.dataset.k] = true; else delete cortes[c.dataset.k]; save(); rAss(); }));
  const m = sum(list.filter((r) => cortes[r.key]), (r) => shareOf(r.tx, eu()));
  $('#as-m').textContent = brl(m);
  $('#as-y').textContent = brl(m * 12);
  const mes = ym(todayStr());
  const bm = byMonthCat(S.tx, eu())[mes] || {};
  const nm = normal(S.tx, eu(), mes);
  const dia = new Date().getDate(), dm = daysIn(mes);
  const exc = Object.entries(bm).filter(([c]) => natOf(c) === 'Variavel' && nm.porCat[c]).map(([c, v]) => ({ n: c, v: v / dia * dm - nm.porCat[c] })).filter((x) => x.v > 1).sort((a, b) => b.v - a.v);
  $('#as-exc-card').hidden = !exc.length;
  if (exc.length) {
    $('#as-exc-lead').textContent = `No ritmo deste mês, você gasta ${brl(sum(exc, (x) => x.v))} acima do seu normal nestas categorias.`;
    barRows($('#as-exc'), exc.map((x) => ({ ...x, x: '+' + brl(x.v) })));
  }
}

/* ---------- ajustes ---------- */
$('#a-tema').addEventListener('change', (e) => { S.cfg.tema = e.target.value; save(); aplicaTema(); });
const CORES = { salvia: '#7FB592', musgo: '#8FAE5E', lavanda: '#A99BDB', pessego: '#EBA987', ceu: '#86B3D6', rosa: '#E09AAE' };
$('#l-cor').addEventListener('click', (e) => { const b = e.target.closest('[data-cor]'); if (!b) return; S.cfg.cor = b.dataset.cor; save(); aplicaTema(); rLook(); });
$('#l-fundo').addEventListener('change', (e) => { S.cfg.fundo = e.target.checked; save(); aplicaTema(); });
$('#l-mov').addEventListener('change', (e) => { S.cfg.movimento = e.target.checked; save(); aplicaTema(); });
/* ================= INVESTIMENTOS ================= */
const TIPOS = { 'Renda fixa': 'sage', Tesouro: 'sky', FIIs: 'butter', 'Ações': 'lav', Cripto: 'peach', Outros: 'sand' };
let invId = null;
function rInv() {
  const L = S.inv || (S.inv = []);
  const tot = sum(L, (i) => i.atual), apl = sum(L, (i) => i.aplicado), dif = r2(tot - apl);
  contaAte($('#i-tot'), tot);
  $('#i-s').textContent = L.length ? `${brl(apl)} aplicado · ${dif >= 0 ? '+' : ''}${brl(dif)}${apl ? ` (${(dif / apl * 100).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%)` : ''}` : '';
  $('#i-empty').hidden = !!L.length; $('#i-list').hidden = !L.length; $('#i-bar').hidden = !L.length; $('#i-leg').hidden = !L.length;
  const por = {}; for (const i of L) por[i.tipo] = (por[i.tipo] || 0) + i.atual;
  const tipos = Object.keys(TIPOS).filter((t) => por[t] > 0);
  $('#i-bar').innerHTML = tipos.map((t) => `<i class="t-${TIPOS[t]}" style="flex:${por[t]}"></i>`).join('');
  $('#i-leg').innerHTML = tipos.map((t) => `<span class="t-${TIPOS[t]}"><i></i>${t} <b>${Math.round(por[t] / tot * 100)}%</b></span>`).join('');
  $('#i-list').innerHTML = [...L].sort((a, b) => b.atual - a.atual).map((i) => {
    const d = r2(i.atual - i.aplicado), p = i.aplicado ? d / i.aplicado * 100 : 0;
    return `<li data-inv="${i.id}" tabindex="0"><span class="d">${esc(i.nome)}</span><span class="m">${esc(i.tipo)}</span><span class="x">${brl(i.atual)}<small class="${d >= 0 ? 'pos' : 'neg'}">${d >= 0 ? '+' : ''}${p.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%</small></span></li>`;
  }).join('');
}
function abreInv(id) {
  invId = id; const i = (S.inv || []).find((x) => x.id === id);
  $('#inv-t').textContent = i ? i.nome : 'Novo investimento';
  $('#inv-tipo').innerHTML = Object.keys(TIPOS).map((t) => `<option>${t}</option>`).join('');
  $('#inv-nome').value = i?.nome || ''; $('#inv-tipo').value = i?.tipo || 'Renda fixa';
  const nf = (v) => v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  $('#inv-apl').value = i ? nf(i.aplicado) : ''; $('#inv-atu').value = i ? nf(i.atual) : '';
  $('#inv-del').hidden = !i; abre('d-inv');
}
$('#i-add').addEventListener('click', () => abreInv(null));
$('#p-inv').addEventListener('click', (e) => { if (e.target.closest('[data-iadd]')) { abreInv(null); return; } const li = e.target.closest('[data-inv]'); if (li) abreInv(li.dataset.inv); });
$('#inv-f').addEventListener('submit', (e) => {
  e.preventDefault();
  const nome = $('#inv-nome').value.trim(), apl = parseBRL($('#inv-apl').value || '0'), atuRaw = $('#inv-atu').value.trim();
  const atu = atuRaw ? parseBRL(atuRaw) : apl;
  if (!nome) { flash('Dê um nome.', 'bad'); return; }
  if (Number.isNaN(apl) || Number.isNaN(atu)) { flash('Valor inválido.', 'bad'); return; }
  const L = S.inv || (S.inv = []); let i = L.find((x) => x.id === invId);
  if (!i) { i = { id: newId(), em: todayStr() }; L.push(i); }
  Object.assign(i, { nome, tipo: $('#inv-tipo').value, aplicado: r2(apl), atual: r2(atu), atualizado: todayStr() });
  save(); fecha('d-inv'); rInv();
});
$('#inv-del').addEventListener('click', () => {
  const L = S.inv, k = L.findIndex((x) => x.id === invId); if (k < 0) return;
  const [x] = L.splice(k, 1); save(); fecha('d-inv'); rInv();
  flash(`${x.nome} apagado.`, 'ok', () => { L.splice(k, 0, x); save(); rInv(); });
});
function rLook() {
  const cor = S.cfg.cor || 'salvia';
  $('#l-cor').innerHTML = Object.entries(CORES).map(([k, v]) => `<button type="button" class="swatch" data-cor="${k}" aria-pressed="${k === cor}" aria-label="${k}" style="--c:${v}"></button>`).join('');
  $('#l-fundo').checked = S.cfg.fundo !== false;
  $('#l-mov').checked = S.cfg.movimento !== false;
  const tm = $(`#a-tema input[value="${S.cfg.tema || 'auto'}"]`); if (tm) tm.checked = true;
  const cena = SCENES[S.cfg.cena] ? S.cfg.cena : 'lago';
  if (rLook.cena !== cena || !$('#l-cenas').children.length) {
    $('#l-cenas').innerHTML = Object.entries(SCENES).map(([k, c]) => `<button type="button" class="cena" data-cena="${k}" aria-pressed="${k === cena}"><div class="scene${c.mood === 'night' ? ' sc-night' : ''}"><div class="scene-art">${c.svg('m' + k)}</div></div><b>${c.nome}</b></button>`).join('');
    rLook.cena = cena;
  }
  $('#l-semarte').hidden = !S.cfg.arte; $('#l-msg').textContent = ''; $('#l-cod').hidden = true; $('#l-cod').value = '';
  $('#l-txt').value = S.cfg.arteTxt || '';
}
$('#l-cenas').addEventListener('click', (e) => {
  const b = e.target.closest('[data-cena]'); if (!b) return;
  S.cfg.cena = b.dataset.cena; delete S.cfg.arte; save(); pintaCena(); $('#l-semarte').hidden = true;
  $$('#l-cenas [data-cena]').forEach((x) => x.setAttribute('aria-pressed', x === b));
  rLook.cena = S.cfg.cena;
});
$('#h-look').addEventListener('click', () => { rLook(); $('#l-prontas').open = false; abre('d-look'); });
// Guarda a arte; se não couber no aparelho, fica a anterior.
function poeArte(src) {
  const antes = S.cfg.arte; S.cfg.arte = src;
  try { save(); } catch { if (antes) S.cfg.arte = antes; else delete S.cfg.arte; $('#l-msg').textContent = 'Não coube no aparelho. Tente uma imagem menor.'; return; }
  pintaCena(); rLook();
}
// A arte nasce no Claude do próprio usuário: só a descrição sai do app.
const pedidoArte = (txt) => `Desenhe esta cena como ilustração em SVG, para o fundo do meu app no celular: ${txt}

Regras: responda só com um bloco de código contendo um único <svg>, sem explicação. Use viewBox="0 0 400 410" e preencha a área toda. Estilo etéreo, formas suaves, cores pastel, com profundidade. Deixe os 45% de cima calmos e ${document.documentElement.dataset.theme === 'dark' || (!document.documentElement.dataset.theme && matchMedia('(prefers-color-scheme: dark)').matches) ? 'escuros, porque há texto claro' : 'claros, porque há texto escuro'} por cima.${S.cfg.movimento === false ? ' Sem animação.' : ' Anime de leve um ou dois detalhes com <style> dentro do SVG.'} Sem texto, sem script, sem imagem ou fonte externa, com no máximo 40 KB.`;
$('#l-txt').addEventListener('change', () => { S.cfg.arteTxt = $('#l-txt').value.trim(); save(); });
$('#l-criar').addEventListener('click', () => {
  const txt = $('#l-txt').value.trim();
  if (!txt) { $('#l-msg').textContent = 'Descreva a arte primeiro.'; $('#l-txt').focus(); return; }
  S.cfg.arteTxt = txt; save();
  const p = pedidoArte(txt);
  navigator.clipboard?.writeText(p).catch(() => {});
  $('#l-msg').textContent = 'Se o pedido não aparecer no Claude, é só colar: ele já está copiado.';
  window.open('https://claude.ai/new?q=' + encodeURIComponent(p), '_blank', 'noopener');
});
// Aceita só um <svg> válido e mostra como imagem: assim nada dentro dele roda no app.
function lerArte(txt) {
  const m = String(txt || '').match(/<svg[\s\S]*<\/svg>/i);
  if (!m) return { erro: 'Não achei a arte no que você copiou. No Claude, copie o bloco de código inteiro.' };
  if (m[0].length > 400000) return { erro: 'A arte ficou grande demais. Peça ao Claude uma versão mais simples.' };
  let t = m[0];
  if (!/^<svg[^>]*\sxmlns=/i.test(t)) t = t.replace(/^<svg/i, '<svg xmlns="http://www.w3.org/2000/svg"');
  const d = new DOMParser().parseFromString(t, 'image/svg+xml'), sv = d.documentElement;
  if (d.querySelector('parsererror') || sv.nodeName.toLowerCase() !== 'svg') return { erro: 'O código da arte veio incompleto. Copie de novo o bloco inteiro.' };
  const vb = (sv.getAttribute('viewBox') || '').trim().split(/[\s,]+/).map(Number);
  if (vb.length === 4 && vb[2] > 0 && vb[3] > 0) { sv.setAttribute('width', vb[2]); sv.setAttribute('height', vb[3]); }
  sv.querySelectorAll('script,foreignObject').forEach((x) => x.remove());
  return { src: 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(sv)) };
}
async function colaArte(txt) {
  const r = lerArte(txt); if (r.erro) { $('#l-msg').textContent = r.erro; return false; }
  const im = new Image(); im.src = r.src;
  try { await im.decode(); } catch { $('#l-msg').textContent = 'Não consegui abrir esta arte. Peça ao Claude para refazer.'; return false; }
  poeArte(r.src); return true;
}
$('#l-colar').addEventListener('click', async () => {
  let t = '';
  try { t = await navigator.clipboard.readText(); } catch { /* sem permissão: cola à mão */ }
  if (await colaArte(t)) return;
  if (!t) $('#l-msg').textContent = 'Cole o código no campo abaixo.';
  $('#l-cod').hidden = false;
});
$('#l-cod').addEventListener('input', () => { if (/<\/svg>/i.test($('#l-cod').value)) colaArte($('#l-cod').value); });
$('#l-semarte').addEventListener('click', () => { delete S.cfg.arte; save(); pintaCena(); rLook(); });
$('#l-img').addEventListener('change', async (e) => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  const url = URL.createObjectURL(f), im = new Image();
  try {
    im.src = url; await im.decode();
    const r = Math.min(1, 1200 / Math.max(im.naturalWidth, im.naturalHeight)), c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(im.naturalWidth * r)); c.height = Math.max(1, Math.round(im.naturalHeight * r));
    const g = c.getContext('2d'); g.fillStyle = '#F8F5EF'; g.fillRect(0, 0, c.width, c.height); g.drawImage(im, 0, 0, c.width, c.height);
    poeArte(c.toDataURL('image/jpeg', 0.8));
  } catch { $('#l-msg').textContent = 'Não consegui abrir esta imagem.'; }
  URL.revokeObjectURL(url);
});
function rAjustes() {
  $('#a-eu').value = S.cfg.eu;
  $('#a-fech').value = S.cfg.fech || '';
  $('#a-venc').value = S.cfg.venc || '';
  $('#a-pix').value = S.cfg.pix || '';
  const ab = abbrs();
  const fotos = S.cfg.fotos || {};
  $('#a-pessoas').innerHTML = pessoas().map((p, i) => '<li>' + avHtml(p, ab, 'label', `aria-label="Foto de ${esc(p)}"`).replace(/<\/label>$/, `<input type="file" accept="image/*" data-foto="${esc(p)}" hidden></label>`)
    + `<span class="nmcol"><b>${esc(p)}${p === S.cfg.eu ? ' (você)' : ''}</b>`
    + (p === S.cfg.eu ? '' : `<input inputmode="tel" autocomplete="off" placeholder="WhatsApp" data-fone="${esc(p)}" value="${esc(S.cfg.fones[p] || '')}" aria-label="WhatsApp de ${esc(p)}">`)
    + (fotos[p] ? `<span class="fotobtns"><button type="button" class="ql sm" data-ajfoto="${esc(p)}">Ajustar</button><button type="button" class="ql sm" data-semfoto="${esc(p)}">Tirar</button></span>` : '') + '</span>'
    + `<button type="button" class="ico sm" data-pup="${i}" aria-label="Subir ${esc(p)}" ${i ? '' : 'disabled'}>↑</button>`
    + (p === S.cfg.eu ? '<span></span>' : `<button class="x" type="button" data-rm="${esc(p)}" aria-label="Remover ${esc(p)}">×</button>`)
    + '</li>').join('') || '<li class="mut">Ninguém ainda.</li>';
  const fv = S.cfg.favCartoes || [];
  const cs = cardsSorted().sort(([a], [b]) => (fv.indexOf(a) + 1 || 99) - (fv.indexOf(b) + 1 || 99));
  $('#a-cartoes').innerHTML = cs.map(([f, c]) => {
    const fav = fv.includes(f);
    const quem = [(c.quem || []).join(', '), c.misto ? 'você confere' : '', c.cat ? resolveCat(c.cat) : ''].filter(Boolean).join(' · ') || 'você marca';
    return `<li><button type="button" class="star" data-fav="${esc(f)}" aria-pressed="${fav}" aria-label="${fav ? 'Tirar do' : 'Pôr no'} lançamento rápido">${fav ? '★' : '☆'}</button>`
      + `<span class="d">${esc(c.nome || 'Sem nome')} <small class="fin">${esc(f)}</small></span><span class="m">${esc(quem)}</span>`
      + `<span class="x"><button class="btn sm" type="button" data-card="${esc(f)}">Editar</button></span></li>`;
  }).join('')
    + '<li><span class="d"></span><span class="x"><button class="btn sm" type="button" data-card="">+ Cartão</button></span></li>';
  $('#a-regras').innerHTML = S.cfg.regras.map((r, i) => `<li><span class="d">${esc(r.termo)} → ${esc(r.cat)}</span><span class="x"><button class="btn sm" type="button" data-ri="${i}">Remover</button></span></li>`).reverse().join('') || '<li class="mut">Nenhuma ainda.</li>';
  $('#a-bk-src').textContent = S.cfg.backupEm ? `Último backup: ${dmLabel(S.cfg.backupEm)}. ${S.tx.length} lançamentos guardados aqui.` : `Nenhum backup ainda. ${S.tx.length} lançamentos guardados aqui.`;
}
$('#a-pessoas').addEventListener('click', (e) => {
  const up = e.target.closest('[data-pup]');
  if (up) { const l = pessoas(), i = +up.dataset.pup; if (i > 0) { [l[i - 1], l[i]] = [l[i], l[i - 1]]; S.cfg.pessoas = l; save(); rAjustes(); } return; }
  const aj = e.target.closest('[data-ajfoto]');
  if (aj) { const p = aj.dataset.ajfoto; abreCrop(p, (S.cfg.fotosOrig || {})[p] || S.cfg.fotos[p]); return; }
  const sf = e.target.closest('[data-semfoto]');
  if (sf) { const p = sf.dataset.semfoto, f = S.cfg.fotos[p]; delete S.cfg.fotos[p]; save(); rAjustes(); flash(`Foto de ${p} tirada.`, 'ok', () => { S.cfg.fotos[p] = f; save(); rAjustes(); }); return; }
  const b = e.target.closest('[data-rm]');
  if (!b) return;
  const p = b.dataset.rm;
  S.cfg.pessoas = S.cfg.pessoas.filter((x) => x !== p); save(); rAjustes();
  flash(`${p} saiu da lista. As compras dela continuam.`, 'ok', () => { S.cfg.pessoas.push(p); save(); rAjustes(); });
});
// Foto original reduzida (para poder reajustar depois). Fica só no aparelho.
function reduzFoto(file) {
  return new Promise((ok, no) => {
    const u = URL.createObjectURL(file), im = new Image();
    im.onload = () => {
      const k = Math.min(1, 900 / Math.max(im.naturalWidth, im.naturalHeight)), c = document.createElement('canvas');
      c.width = Math.round(im.naturalWidth * k); c.height = Math.round(im.naturalHeight * k);
      c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(u); ok(c.toDataURL('image/jpeg', 0.85));
    };
    im.onerror = () => { URL.revokeObjectURL(u); no(new Error('foto')); };
    im.src = u;
  });
}
// Ajustar foto: arrastar para posicionar, pinça ou barra para o zoom.
const CR = { p: '', z: 1, x: 0, y: 0, s0: 1, w: 0, h: 0, pts: new Map(), d0: 0 };
const cropV = () => $('#crop-v').clientWidth || 260;
function cropClamp() {
  const V = cropV(), s = CR.s0 * CR.z;
  CR.x = Math.min(0, Math.max(V - CR.w * s, CR.x)); CR.y = Math.min(0, Math.max(V - CR.h * s, CR.y));
  $('#crop-img').style.transform = `translate(${CR.x}px,${CR.y}px) scale(${s})`;
}
function cropZoom(z) {
  const V = cropV(), s = CR.s0 * CR.z, z2 = Math.min(4, Math.max(1, z)), s2 = CR.s0 * z2, c = V / 2;
  CR.x = c - (c - CR.x) * s2 / s; CR.y = c - (c - CR.y) * s2 / s; CR.z = z2; $('#crop-z').value = z2; cropClamp();
}
function abreCrop(p, src) {
  CR.p = p; const im = $('#crop-img');
  im.onload = () => {
    abre('d-crop');
    requestAnimationFrame(() => {
      const V = cropV(); CR.w = im.naturalWidth; CR.h = im.naturalHeight; CR.s0 = V / Math.min(CR.w, CR.h); CR.z = 1;
      CR.x = (V - CR.w * CR.s0) / 2; CR.y = (V - CR.h * CR.s0) / 2; $('#crop-z').value = 1; cropClamp();
    });
  };
  im.src = src;
}
$('#crop-z').addEventListener('input', (e) => cropZoom(+e.target.value));
$('#crop-v').addEventListener('pointerdown', (e) => { $('#crop-v').setPointerCapture(e.pointerId); CR.pts.set(e.pointerId, [e.clientX, e.clientY]); CR.d0 = 0; });
$('#crop-v').addEventListener('pointermove', (e) => {
  if (!CR.pts.has(e.pointerId)) return;
  const [px, py] = CR.pts.get(e.pointerId); CR.pts.set(e.pointerId, [e.clientX, e.clientY]);
  if (CR.pts.size === 1) { CR.x += e.clientX - px; CR.y += e.clientY - py; cropClamp(); return; }
  const [a, b] = [...CR.pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]);
  if (CR.d0) cropZoom(CR.z * d / CR.d0); CR.d0 = d;
});
const cropUp = (e) => { CR.pts.delete(e.pointerId); CR.d0 = 0; };
$('#crop-v').addEventListener('pointerup', cropUp); $('#crop-v').addEventListener('pointercancel', cropUp);
$('#crop-v').addEventListener('wheel', (e) => { e.preventDefault(); cropZoom(CR.z * (e.deltaY < 0 ? 1.08 : 0.93)); }, { passive: false });
$('#crop-ok').addEventListener('click', () => {
  const V = cropV(), s = CR.s0 * CR.z, n = 256, c = document.createElement('canvas');
  c.width = c.height = n;
  c.getContext('2d').drawImage($('#crop-img'), -CR.x / s, -CR.y / s, V / s, V / s, 0, 0, n, n);
  (S.cfg.fotos || (S.cfg.fotos = {}))[CR.p] = c.toDataURL('image/jpeg', 0.85);
  save(); fecha('d-crop'); rAjustes(); flash(`Foto de ${CR.p} salva.`);
});
// Foto: recorta no centro, 192 px, JPEG leve. Fica só no aparelho.
function lerFoto(file) {
  return new Promise((ok, no) => {
    const u = URL.createObjectURL(file), im = new Image();
    im.onload = () => {
      const n = 192, w = im.naturalWidth, h = im.naturalHeight, q = Math.min(w, h), c = document.createElement('canvas');
      c.width = c.height = n; c.getContext('2d').drawImage(im, (w - q) / 2, (h - q) / 2, q, q, 0, 0, n, n);
      URL.revokeObjectURL(u); ok(c.toDataURL('image/jpeg', 0.82));
    };
    im.onerror = () => { URL.revokeObjectURL(u); no(new Error('foto')); };
    im.src = u;
  });
}
$('#a-pessoas').addEventListener('change', async (e) => {
  const fi = e.target.closest('[data-foto]');
  if (fi) {
    const f = fi.files?.[0]; if (!f) return;
    try { const orig = await reduzFoto(f); (S.cfg.fotosOrig || (S.cfg.fotosOrig = {}))[fi.dataset.foto] = orig; abreCrop(fi.dataset.foto, orig); }
    catch { flash('Não consegui abrir essa imagem.', 'bad'); }
    fi.value = '';
    return;
  }
  const i = e.target.closest('[data-fone]');
  if (!i) return;
  const d = i.value.replace(/\D/g, '');
  if (d) S.cfg.fones[i.dataset.fone] = d; else delete S.cfg.fones[i.dataset.fone];
  i.value = d; save(); flash(`WhatsApp de ${i.dataset.fone} salvo.`);
});
$('#a-cartoes').addEventListener('click', (e) => {
  const st = e.target.closest('[data-fav]');
  if (st) {
    const f = st.dataset.fav; const fv = S.cfg.favCartoes || [];
    S.cfg.favCartoes = fv.includes(f) ? fv.filter((x) => x !== f) : [...fv, f];
    save(); rAjustes(); return;
  }
  const b = e.target.closest('[data-card]'); if (b) openCard(b.dataset.card);
});

/* ---------- categorias ---------- */
function rCats() {
  setCats(S.cfg.cats, S.cfg.catAlias);
  const uso = {};
  for (const t of S.tx) uso[t.cat] = (uso[t.cat] || 0) + 1;
  $('#a-cats').innerHTML = S.cfg.cats.map((c, i) => {
    const fixa = c.n === OUTROS;
    return `<li data-i="${i}"><button type="button" class="emo" aria-label="Trocar ícone de ${esc(c.n)}" data-ic>${esc(c.ic)}</button>`
      + (fixa ? `<span class="nm">${esc(c.n)}<small>fica sempre: recebe o que não tem categoria</small></span>`
        : `<input class="nm" value="${esc(c.n)}" maxlength="22" aria-label="Nome da categoria" data-nm>`)
      + `<small class="uso">${uso[c.n] || 0}</small>`
      + (fixa ? '<span></span><span></span>' : `<button type="button" class="ico sm" data-up aria-label="Subir ${esc(c.n)}" ${i ? '' : 'disabled'}>↑</button><button type="button" class="ico sm" data-del aria-label="Apagar ${esc(c.n)}">×</button>`)
      + '</li>';
  }).join('');
  rAjustes();
}
function renameCat(de, para) {
  for (const t of S.tx) if (t.cat === de) t.cat = para;
  for (const r of S.cfg.regras) if (r.cat === de) r.cat = para;
  for (const c of Object.values(S.cfg.cartoes)) if (c.cat === de) c.cat = para;
  if (S.cfg.orc[de] != null) { S.cfg.orc[para] = (S.cfg.orc[para] || 0) + S.cfg.orc[de]; delete S.cfg.orc[de]; }
  const al = S.cfg.catAlias || (S.cfg.catAlias = {});
  for (const k of Object.keys(al)) if (al[k] === de) al[k] = para;
  al[de] = para; delete al[para];
}
$('#a-cats').addEventListener('change', (e) => {
  const li = e.target.closest('li[data-i]'); if (!li) return;
  const c = S.cfg.cats[+li.dataset.i];
  if (e.target.matches('[data-ic]')) { c.ic = e.target.value.trim() || '•'; save(); return; }
  if (e.target.matches('[data-nm]')) {
    const novo = e.target.value.trim().replace(/\s+/g, ' ');
    if (!novo || novo === c.n) { e.target.value = c.n; return; }
    if (S.cfg.cats.some((x) => x.n.toLowerCase() === novo.toLowerCase()) || novo === 'Receita') { flash(`Já existe "${novo}".`, 'bad'); e.target.value = c.n; return; }
    const de = c.n; c.n = novo; renameCat(de, novo);
    save(); setCats(S.cfg.cats, S.cfg.catAlias); flash(`"${de}" agora é "${novo}".`, 'ok'); rCats();
  }
});
const EMOS = '🪵 🍄 🌲 🌿 🕯️ 🫖 🏡 🛒 🍽️ ☕ 🍕 🍔 🥖 🍺 🍷 🧁 🚗 ⛽ 🚕 🚌 ✈️ 🏠 💡 💧 📶 🔥 🧺 💊 🩺 🦷 🏋️ 🧘 🎉 🎬 🎮 🎵 📚 🎁 🛍️ 👕 👟 💄 ✂️ 🐶 🐱 👶 🎓 💼 💻 📱 🔧 🌱 🌳 🏕️ 🏖️ 🛶 💰 🏦 🧾 📦 🏷️ ❤️ ⭐'.split(' ');
let emoCb = null;
function escolheEmo(titulo, atual, cb) {
  emoCb = cb;
  $('#emo-t').textContent = titulo;
  $('#emo-g').innerHTML = EMOS.map((e) => `<button type="button" data-e="${e}" aria-pressed="${e === atual}">${e}</button>`).join('');
  $('#emo-in').value = '';
  abre('d-emo');
}
function poeEmo(e) { if (!e || !emoCb) return; fecha('d-emo'); emoCb(e); emoCb = null; }
function abreEmo(i) {
  const c = S.cfg.cats[i];
  escolheEmo(c.n, c.ic, (e) => { c.ic = e; save(); setCats(S.cfg.cats, S.cfg.catAlias); rCats(); });
}
$('#emo-g').addEventListener('click', (e) => { const b = e.target.closest('[data-e]'); if (b) poeEmo(b.dataset.e); });
$('#emo-in').addEventListener('change', (e) => { const v = [...new Intl.Segmenter().segment(e.target.value.trim())][0]?.segment; if (v) poeEmo(v); });
$('#a-cats').addEventListener('click', (e) => {
  const li = e.target.closest('li[data-i]'); if (!li) return;
  const i = +li.dataset.i; const cats = S.cfg.cats;
  if (e.target.closest('[data-ic]')) { abreEmo(i); return; }
  if (e.target.closest('[data-up]') && i > 0) { [cats[i - 1], cats[i]] = [cats[i], cats[i - 1]]; save(); rCats(); return; }
  if (e.target.closest('[data-del]')) {
    const antes = JSON.stringify(S); const c = cats[i];
    const n = S.tx.filter((t) => t.cat === c.n).length;
    cats.splice(i, 1);
    S.cfg.regras = S.cfg.regras.filter((r) => r.cat !== c.n);
    renameCat(c.n, OUTROS); delete S.cfg.catAlias[c.n];
    save(); setCats(S.cfg.cats, S.cfg.catAlias); rCats();
    flash(`"${c.n}" apagada${n ? `; ${n} lançamentos foram para Outros` : ''}.`, 'ok', () => { S = JSON.parse(antes); save(); rCats(); });
  }
});
$('#a-cat-f').addEventListener('submit', (e) => {
  e.preventDefault();
  const n = $('#a-cat-n').value.trim().replace(/\s+/g, ' ');
  if (!n) return;
  if (S.cfg.cats.some((x) => x.n.toLowerCase() === n.toLowerCase()) || n === 'Receita') { flash(`Já existe "${n}".`, 'bad'); return; }
  const k = S.cfg.cats.findIndex((x) => x.n === OUTROS);
  S.cfg.cats.splice(k < 0 ? S.cfg.cats.length : k, 0, { n, ic: '•', nat: 'Variavel' });
  if (S.cfg.catAlias?.[n]) delete S.cfg.catAlias[n];
  $('#a-cat-n').value = ''; save(); rCats(); flash(`Categoria "${n}" criada. Toque no • para escolher um emoji.`, 'ok');
});
$('#a-regras').addEventListener('click', (e) => { const b = e.target.closest('[data-ri]'); if (b) { S.cfg.regras.splice(+b.dataset.ri, 1); save(); rAjustes(); } });
$('#a-eu-f').addEventListener('submit', (e) => {
  e.preventDefault();
  const nome = $('#a-eu').value.trim();
  const fech = parseInt($('#a-fech').value, 10), venc = parseInt($('#a-venc').value, 10);
  if (S.cfg.eu && nome !== S.cfg.eu) {
    const ren = (p) => (p === S.cfg.eu ? nome : p);
    for (const t of S.tx) { if (t.quem) t.quem = t.quem.map(ren); if (t.div && t.div[S.cfg.eu] != null) { t.div[nome] = t.div[S.cfg.eu]; delete t.div[S.cfg.eu]; } }
    for (const c of Object.values(S.cfg.cartoes)) c.quem = (c.quem || []).map(ren);
  }
  S.cfg.eu = nome;
  if (fech >= 1 && fech <= 31) S.cfg.fech = fech;
  if (venc >= 1 && venc <= 31) S.cfg.venc = venc;
  S.cfg.pix = $('#a-pix').value.trim();
  save(); flash('Ajustes salvos.'); render();
});
$('#a-pes-f').addEventListener('submit', (e) => {
  e.preventDefault();
  const n = $('#a-pes').value.trim();
  if (!n) return;
  if (pessoas().some((p) => norm(p) === norm(n))) { flash(`${n} já está na lista.`, 'bad'); return; }
  poePessoa(n); e.target.reset(); rAjustes();
});
async function fazerBackup() {
  const feito = () => { S.cfg.backupEm = todayStr(); delete S.cfg.backupAdiado; save(); };
  const blob = new Blob([JSON.stringify(S, null, 1)], { type: 'application/json' });
  const name = `financas-backup-${todayStr()}.json`;
  const file = new File([blob], name, { type: 'application/json' });
  try {
    if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file], title: name }); feito(); flash('Backup pronto. Guarde num lugar seguro.'); render(); return; }
  } catch (err) { if (err?.name === 'AbortError') return; }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  feito(); flash('Backup baixado. Guarde num lugar seguro.'); render();
}
$('#a-exp').addEventListener('click', fazerBackup);
$('#a-imp').addEventListener('change', async (e) => {
  const f = e.target.files[0]; e.target.value = '';
  if (!f) return;
  try {
    const d = JSON.parse(await f.text());
    if (!d || !Array.isArray(d.tx) || typeof d.cfg !== 'object') throw new Error('formato');
    if (S.tx.length && !confirm(`Trocar os ${S.tx.length} lançamentos deste aparelho pelos ${d.tx.length} do backup?`)) return;
    S = migrate(d);
    save(); montaAbas(); pintaCena.id = null; pintaCena(); flash(`Backup importado: ${S.tx.length} lançamentos, ${Object.keys(S.cfg.cartoes).length} cartões e ${pessoas().length} pessoas.`); render();
  } catch { flash('Esse arquivo não é um backup do Finanças.', 'bad'); }
});
$('#a-wipe').addEventListener('click', () => {
  if (!confirm('Apagar todos os dados deste aparelho? Não dá para desfazer sem backup.')) return;
  S = blank(); save(); montaAbas(); pintaCena.id = null; pintaCena(); flash('Tudo apagado.'); go('hoje');
});

/* ---------- cartão ---------- */
let cardEdit = null, cardQuem = [];
function openCard(fin) {
  cardEdit = fin;
  const c = S.cfg.cartoes[fin] || { nome: '', quem: S.cfg.eu ? [S.cfg.eu] : [], misto: false };
  $('#cd-fin').value = fin || '';
  $('#cd-nome').value = c.nome || '';
  $('#cd-misto').checked = !!c.misto;
  $('#cd-fav').checked = !fin || (S.cfg.favCartoes || []).includes(fin);
  opts($('#cd-cat'), [['', 'Nenhuma: o app decide pela loja'], ...CAT_NAMES.map((x) => [x, x])], c.cat || '');
  cardQuem = [...(c.quem || [])];
  $('#cd-quem').innerHTML = chipsPessoas(cardQuem, { extra: cardQuem });
  $('#cd-del').hidden = !fin;
  abre('d-card');
}
$('#cd-quem').addEventListener('click', (e) => {
  const b = e.target.closest('[data-p]');
  if (!b) return;
  const s = new Set(cardQuem); s.has(b.dataset.p) ? s.delete(b.dataset.p) : s.add(b.dataset.p);
  cardQuem = byPessoas([...s]);
  $('#cd-quem').innerHTML = chipsPessoas(cardQuem, { extra: cardQuem });
});
$('#cd-f').addEventListener('submit', (e) => {
  e.preventDefault();
  const fin = $('#cd-fin').value.replace(/\D/g, '');
  if (fin.length !== 4) { flash('O final do cartão tem 4 números.', 'bad'); return; }
  if (cardEdit && cardEdit !== fin) { S.cfg.cartoes[fin] = S.cfg.cartoes[cardEdit]; delete S.cfg.cartoes[cardEdit]; for (const t of S.tx) if (t.cartao === cardEdit) t.cartao = fin; }
  S.cfg.cartoes[fin] = { nome: $('#cd-nome').value.trim(), quem: cardQuem, misto: $('#cd-misto').checked };
  if ($('#cd-cat').value) S.cfg.cartoes[fin].cat = $('#cd-cat').value;
  let fv = (S.cfg.favCartoes || []).map((x) => (x === cardEdit ? fin : x));
  if ($('#cd-fav').checked) { if (!fv.includes(fin)) fv.push(fin); } else fv = fv.filter((x) => x !== fin);
  S.cfg.favCartoes = fv;
  save(); fecha('d-card'); rAjustes();
});
$('#cd-del').addEventListener('click', () => {
  if (!confirm('Remover este cartão dos ajustes? As compras dele continuam.')) return;
  delete S.cfg.cartoes[cardEdit]; S.cfg.favCartoes = (S.cfg.favCartoes || []).filter((x) => x !== cardEdit); save(); fecha('d-card'); rAjustes();
});

/* ---------- partida ---------- */
let rz;
addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => { if (tab === 'mais' && mPane === 'prev') rPrev(); }, 200); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') $$('.dlg:not([hidden])').forEach((d) => fecha(d.id)); });
$$('.dlg').forEach((d) => d.addEventListener('click', (e) => { if (e.target === d) fecha(d.id); }));
montaAbas();
pintaCena();
{
  const [t, sub] = location.hash.slice(1).split('/');
  go(ABAS[t] ? t : t === 'rateio' ? 'fatura' : 'hoje', t === 'mais' ? sub || '' : '');
}
if (new URLSearchParams(location.search).has('novo')) { history.replaceState(null, '', location.pathname + location.hash); go('hoje'); $('#lz').focus(); }
// Atualização automática: ao abrir ou voltar ao app, procura versão nova e recarrega sozinho.
if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  const tinha = !!navigator.serviceWorker.controller;
  let recarregou = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (tinha && !recarregou) { recarregou = true; recarrega(); } });
  // Não recarrega no meio de um lançamento: espera a janela fechar.
  const recarrega = () => { if ($$('.dlg').some((d) => !d.hidden)) setTimeout(recarrega, 1000); else location.reload(); };
  navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then((reg) => {
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') reg.update().catch(() => {}); });
  }).catch(() => {});
}
