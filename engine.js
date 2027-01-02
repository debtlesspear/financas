// Motor de cálculo: funções puras, sem tela. Regras da skill previsao-de-caixa.

// Categorias enxutas, tiradas do uso real. O usuário pode renomear, criar e apagar em Mais › Categorias.
// "Outros" é fixa: é para onde vai o que não tem categoria.
export const OUTROS = 'Outros';
export const DEFAULT_CATS = [
  { n: 'Mercado', ic: '🛒', nat: 'Variavel' },
  { n: 'Comer fora', ic: '🍽️', nat: 'Variavel' },
  { n: 'Transporte', ic: '🚗', nat: 'Variavel' },
  { n: 'Contas', ic: '🏠', nat: 'Fixo' },
  { n: 'Saúde', ic: '💊', nat: 'Variavel' },
  { n: 'Lazer', ic: '🎉', nat: 'Variavel' },
  { n: 'Compras', ic: '🛍️', nat: 'Variavel' },
  { n: OUTROS, ic: '🏷️', nat: 'Variavel' },
];
// Categorias da versão anterior → enxutas.
export const OLD_CATS = {
  'Alimentação fora': 'Comer fora', Delivery: 'Comer fora', Mercado: 'Mercado', Transporte: 'Transporte', Combustível: 'Transporte',
  Saúde: 'Saúde', 'Cuidados pessoais': 'Compras', Compras: 'Compras', 'Compras parceladas': 'Compras', Pets: 'Compras', Presentes: 'Compras',
  Passeios: 'Lazer', Jogos: 'Lazer', Lazer: 'Lazer', Assinaturas: 'Contas', Telefone: 'Contas', Seguros: 'Contas', Moradia: 'Contas',
  Educação: 'Contas', 'Impostos e taxas': OUTROS, 'Sem categoria': OUTROS,
};
export let CATS = DEFAULT_CATS;
export let CAT_NAMES = CATS.map((c) => c.n);
export let CANCELAVEIS = CATS.filter((c) => c.nat === 'Fixo').map((c) => c.n);
let ALIAS = {};
export function setCats(list, alias) {
  CATS = list && list.length ? list : DEFAULT_CATS;
  if (!CATS.some((c) => c.n === OUTROS)) CATS = [...CATS, { n: OUTROS, ic: '🏷️', nat: 'Variavel' }];
  CAT_NAMES = CATS.map((c) => c.n);
  CANCELAVEIS = CATS.filter((c) => c.nat === 'Fixo').map((c) => c.n);
  ALIAS = alias || {};
}
// Nome que vale hoje: segue renomeações; o que não existe mais vira "Outros".
export function resolveCat(c) {
  if (c === 'Receita') return c;
  for (let i = 0; i < 8 && c && !CAT_NAMES.includes(c); i++) c = ALIAS[c] || OLD_CATS[c] || null;
  return c && CAT_NAMES.includes(c) ? c : OUTROS;
}
export const natOf = (cat) => (CATS.find((c) => c.n === cat) || { nat: 'Variavel' }).nat;
export const catIcon = (cat) => (cat === 'Receita' ? '💰' : (CATS.find((c) => c.n === cat) || { ic: '🏷️' }).ic);


// Regras genéricas, sem nada pessoal. As do usuário vêm antes destas.
export const DEFAULT_RULES = [
  [/^IOF\b|ANUIDADE|TARIFA|ENCARGO|JUROS|MULTA/, OUTROS],
  [/SPOTIFY|NETFLIX|YOUTUBE|DISNEY|HBO|MAX\b|PRIME VIDEO|AMAZON MUSIC|APPLE COM BILL|APPLE\.COM|GOOGLE ONE|ANTHROPIC|OPENAI|CHATGPT|DAZN|GLOBOPLAY|DEEZER|APOIASE|UBER ONE|ONE MEMBERSHIP|PARAMOUNT|CRUNCHYROLL/, 'Contas'],
  [/ACADEMIA|SMARTFIT|SMART FIT|SIMPLIFIT|BLUEFIT|GYM/, 'Contas'],
  [/\bTIM\b|\bTIM\*|VIVO|CLARO|\bOI\b|SEGURO|SEGUROS|PORTO SEGURO|TOKIO MARINE|ZURICH|MAPFRE|ALUGUEL|CONDOMINIO|ENERGIA|EQUATORIAL|AGUAS|INTERNET|ESCOLA|FACULDADE|CURSO/, 'Contas'],
  [/IFD|IFOOD|99FOOD|RAPPI|ZE DELIVERY|DELIVERY/, 'Comer fora'],
  [/UBER|^99|99APP|CABIFY|ESTACIONAMENTO|PARK|PEDAGIO|SEM PARAR|CONECTCAR|ONIBUS|METRO/, 'Transporte'],
  [/POSTO|SHELL|IPIRANGA|PETROBRAS|COMBUSTIVEL|GASOLINA/, 'Transporte'],
  [/DROGARIA|FARMACIA|DROGASIL|RAIA|PAGUE MENOS|PAGUEMENO|HOSPITAL|CLINICA|LABORATORIO|ODONTO|CONSULTORIO|MEDIC/, 'Saúde'],
  [/MATEUS|ATACAD|ASSAI|CARREFOUR|SUPERMERC|SUPER SHOP|MERCADO(?!LIVRE)|HORTIFRUTI|PADARIA|EMPORIO/, 'Mercado'],
  [/STEAM|XBOX|PLAYSTATION|NINTENDO|SUPERCELL|MICROSOFT|EPIC GAMES|RIOT|CINEMA|CINEPOLIS|CINEMARK|INGRESSO|TEATRO|SHOW|BAR\b|PUB\b/, 'Lazer'],
  [/RESTAURANTE|LANCHE|PIZZA|SUSHI|BURG|ACAI|CAFE|SORVET|GELATO|DOCES|SALGADOS|CHURRASC|BISTRO|SORVE|BACIODILATTE|COCO BAMBU|MEALS|ALIMENTA|SABOR BRASIL|BEBIDAS/, 'Comer fora'],
  [/AMAZON|SHOPEE|MERCADOLIVRE|MERCADO LIVRE|MAGALU|AMERICANAS|SHEIN|ALIEXPRESS|TEMU|RENNER|RIACHUELO|C A\b|CENTAURO|PAPELARIA|FLORICULTURA|TIKTOK|MODA|SHOPPING|PET\b|PETZ|COBASI|RACOES|VET|SALAO|BARBEARIA|COSMETICO|NATURA|BOTICARIO|GRANADO|ESTETICA|BAGAGGIO|TRACK E FIELD|DEMOCRATA|ROMA COMERCIO|TERNO|CHEMISES|CAMICADO|DOF COMERCIO|ZARA|HERING|AREZZO|CALCAD|ROUPA|LOJA|MAGAZINE|TECNOLOGIA|IPHOME|IPHONE|PERFUM/, 'Compras'],
];

export const norm = (s) => String(s || '')
  .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .toUpperCase().replace(/[^A-Z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();

// Chave do estabelecimento: as duas primeiras palavras, sem números longos.
export const mkey = (desc) => norm(desc).split(' ')
  .filter((t) => t && !/^\d{4,}$/.test(t) && t !== 'DL' && t !== 'MP' && t !== 'PG' && t !== 'EBN')
  .slice(0, 2).join(' ');

const BRL = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
export const brl = (v) => BRL.format(Math.abs(v) < 0.005 ? 0 : v);
export const brlS = (v) => (v > 0.004 ? '+' : '') + brl(v);
export const brlK = (v) => {
  const a = Math.abs(v);
  if (a >= 1000) return (v < 0 ? '-' : '') + (a / 1000).toLocaleString('pt-BR', { maximumFractionDigits: a >= 10000 ? 0 : 1 }) + ' mil';
  return Math.round(v).toLocaleString('pt-BR');
};
export const parseBRL = (s) => {
  s = String(s ?? '').replace(/[R$\s]/g, '').trim();
  if (!s) return NaN;
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  return parseFloat(s);
};
export const r2 = (v) => Math.round(v * 100) / 100;

export const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
export const MESES_L = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
export const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const parseISO = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d || 1); };
export const ym = (s) => s.slice(0, 7);
export const ymAdd = (k, n) => { const [y, m] = k.split('-').map(Number); const t = y * 12 + m - 1 + n; return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, '0')}`; };
export const ymLabel = (k, long) => { const [y, m] = k.split('-').map(Number); return long ? `${MESES_L[m - 1]} de ${y}` : `${MESES[m - 1]}/${String(y).slice(2)}`; };
export const dmLabel = (s) => { const [, m, d] = s.split('-'); return `${d}/${m}`; };
export const daysIn = (k) => { const [y, m] = k.split('-').map(Number); return new Date(y, m, 0).getDate(); };

// Mês de vencimento da fatura onde cai uma compra de cartão.
export function fatKeyFor(dateStr, fech, venc) {
  const d = +dateStr.slice(8, 10);
  const closeOff = d > fech ? 1 : 0;
  const vencOff = venc > fech ? 0 : 1;
  return ymAdd(ym(dateStr), closeOff + vencOff);
}

// Categoria pela loja (parcela também: o que conta é o que foi comprado).
export function categorize(desc, parc, regras) {
  const n = norm(desc);
  for (let i = regras.length - 1; i >= 0; i--) {
    const t = regras[i].termo;
    if (t && (n.startsWith(t) || n.includes(' ' + t))) return resolveCat(regras[i].cat);
  }
  for (const [re, cat] of DEFAULT_RULES) if (re.test(n)) return resolveCat(cat);
  return OUTROS;
}

export const counts = (t) => !t.off && (t.tipo === 'Compra' || t.tipo === 'Estorno');

// Quem fica com o centavo que sobra numa divisão: o dono do app.
let EU = '';
export const setEu = (n) => { EU = n || ''; };

// Divisão exata em centavos. t.div = valores definidos à mão; senão partes iguais.
export function splitOf(t) {
  const q = t.quem && t.quem.length ? t.quem : [];
  const o = {};
  if (!q.length) return o;
  if (t.div) { for (const p of q) o[p] = r2(t.div[p] || 0); return o; }
  const cents = Math.round(t.valor * 100);
  const base = Math.trunc(cents / q.length);
  for (const p of q) o[p] = base;
  o[q.includes(EU) ? EU : q[0]] += cents - base * q.length;
  for (const p of q) o[p] /= 100;
  return o;
}
export const shareOf = (t, who) => (who ? splitOf(t)[who] || 0 : t.valor);

export function median(arr) {
  if (!arr.length) return null;
  const s = [...arr].sort((a, b) => a - b);
  const h = s.length >> 1;
  return s.length % 2 ? s[h] : (s[h - 1] + s[h]) / 2;
}

// Gasto por mês (data da compra) e categoria, na parte de uma pessoa.
export function byMonthCat(tx, who) {
  const m = {};
  for (const t of tx) {
    if (!counts(t)) continue;
    const v = shareOf(t, who);
    if (!v) continue;
    const k = ym(t.data);
    (m[k] ||= {});
    m[k][t.cat] = (m[k][t.cat] || 0) + v;
  }
  return m;
}

// O seu normal: mediana dos até 6 meses fechados antes de `mes`, por categoria.
export function normal(tx, who, mes) {
  const bm = byMonthCat(tx, who);
  const months = Object.keys(bm).filter((k) => k < mes).sort().slice(-6);
  const cats = new Set(months.flatMap((k) => Object.keys(bm[k])));
  const out = {};
  for (const c of cats) out[c] = median(months.map((k) => bm[k][c] || 0));
  const totals = months.map((k) => Object.values(bm[k]).reduce((a, b) => a + b, 0));
  return { porCat: out, total: median(totals), meses: months.length };
}

// Séries de parcelas: fica a parcela mais recente de cada compra.
export function parcelSeries(tx) {
  const map = new Map();
  for (const t of tx) {
    if (!t.parc || t.off || !t.fat) continue;
    const [a, n] = t.parc.split('/').map(Number);
    if (!a || !n) continue;
    const key = `${mkey(t.desc)}|${t.cartao}|${n}|${Math.round(Math.abs(t.valor))}`;
    const cur = map.get(key);
    if (!cur || a > cur.a) map.set(key, { t, a, n, key });
  }
  return [...map.values()].map(({ t, a, n }) => ({
    tx: t, atual: a, total: n, valor: t.valor, resta: n - a,
    falta: r2(t.valor * (n - a)), ultima: ymAdd(t.fat, n - a),
  }));
}

// Quanto de parcela já está certo em cada fatura futura (chave = mês de vencimento).
export function parcelProjection(tx, who) {
  const out = {};
  for (const s of parcelSeries(tx)) {
    const v = who ? shareOf(s.tx, who) : s.valor;
    for (let k = 1; k <= s.resta; k++) {
      const f = ymAdd(s.tx.fat, k);
      out[f] = (out[f] || 0) + v;
    }
  }
  return out;
}

// Assinaturas e afins que se repetem em pelo menos 2 faturas ou meses.
export function recorrentes(tx, cats = CANCELAVEIS) {
  const g = new Map();
  for (const t of tx) {
    if (!counts(t) || t.parc || !cats.includes(t.cat) || t.valor <= 0) continue;
    const key = mkey(t.desc) + '|' + t.cartao;
    const per = t.fat || ym(t.data);
    const e = g.get(key) || { key, desc: t.desc, cat: t.cat, pers: new Set(), last: t };
    e.pers.add(per);
    if (t.data >= e.last.data) { e.last = t; e.desc = t.desc; e.cat = t.cat; }
    g.set(key, e);
  }
  return [...g.values()].filter((e) => e.pers.size >= 2)
    .map((e) => ({ key: e.key, desc: e.desc, cat: e.cat, valor: e.last.valor, tx: e.last, vezes: e.pers.size }))
    .sort((a, b) => b.valor - a.valor);
}

// Total de uma fatura: o do banco quando veio do PDF, senão a soma do que já entrou.
export function fatTotal(state, k) {
  const f = state.fat[k];
  const rows = state.tx.filter((t) => t.fat === k && counts(t));
  const soma = r2(rows.reduce((s, t) => s + t.valor, 0));
  return { soma, banco: f && f.total != null ? f.total : null, fechada: !!(f && f.fonte === 'pdf'), rows };
}

// Previsão do saldo dia a dia, de hoje até o fim do mês seguinte.
export function forecast(state, todayStr) {
  const cfg = state.cfg;
  const eu = cfg.eu;
  const today = parseISO(todayStr);
  const mes = ym(todayStr);
  const fim = parseISO(`${ymAdd(mes, 1)}-${String(daysIn(ymAdd(mes, 1))).padStart(2, '0')}`);
  const start = cfg.saldo != null ? cfg.saldo : 0;
  const temSaldo = cfg.saldo != null;
  const events = {};
  const add = (d, v, what) => { (events[d] ||= []).push({ v, what }); };

  // Ritmo dos últimos 30 dias: cartão (valor cheio) e fora do cartão (sua parte).
  const from = iso(new Date(today.getFullYear(), today.getMonth(), today.getDate() - 30));
  let cardDia = 0, caixaDia = 0;
  for (const t of state.tx) {
    if (!counts(t) || t.data <= from || t.data > todayStr || t.parc) continue;
    if (CANCELAVEIS.includes(t.cat) || natOf(t.cat) === 'Fixo') continue;
    if (t.cartao) cardDia += t.valor; else caixaDia += shareOf(t, eu);
  }
  cardDia /= 30; caixaDia /= 30;

  // Entradas e saídas fixas no dia delas.
  const rec = cfg.rec || [];
  for (let d = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1); d <= fim; d.setDate(d.getDate() + 1)) {
    const ds = iso(d);
    for (const r of rec) {
      const dia = Math.min(r.dia, daysIn(ym(ds)));
      if (d.getDate() === dia) add(ds, r.tipo === 'in' ? r.valor : -r.valor, r.desc);
    }
    if (caixaDia > 0) add(ds, -caixaDia, 'gastos fora do cartão (ritmo)');
  }

  // Faturas que vencem na janela: total menos a parte dos outros que ainda não pagaram.
  const fats = new Set([...Object.keys(state.fat), ...state.tx.map((t) => t.fat).filter(Boolean)]);
  const proj = parcelProjection(state.tx, null);
  for (let i = 0; i <= 2; i++) fats.add(ymAdd(mes, i));
  const detalheFat = [];
  for (const k of [...fats].sort()) {
    const vencD = `${k}-${String(Math.min(cfg.venc || 6, daysIn(k))).padStart(2, '0')}`;
    if (vencD <= todayStr || parseISO(vencD) > fim) continue;
    const ft = fatTotal(state, k);
    let total = ft.banco != null ? ft.banco : ft.soma;
    let estimado = false;
    if (!ft.fechada) {
      // Compras até o fechamento, no ritmo; parcelas já certas que ainda não entraram.
      const [vy, vm] = k.split('-').map(Number);
      const fechM = (cfg.venc || 6) > (cfg.fech || 28) ? k : ymAdd(k, -1);
      const fechD = parseISO(`${fechM}-${String(Math.min(cfg.fech || 28, daysIn(fechM))).padStart(2, '0')}`);
      const ini = parseISO(`${ymAdd(fechM, -1)}-${String(Math.min(cfg.fech || 28, daysIn(ymAdd(fechM, -1)))).padStart(2, '0')}`);
      const desde = today > ini ? today : ini;
      const dias = Math.max(0, Math.round((fechD - desde) / 864e5));
      const parcJa = ft.rows.filter((t) => t.parc).length;
      total += cardDia * dias + (parcJa ? 0 : (proj[k] || 0));
      // Fixos que se repetem e ainda não caíram nesta fatura.
      const doMes = new Set(ft.rows.map((t) => mkey(t.desc) + '|' + t.cartao));
      for (const r of recorrentes(state.tx, ['Assinaturas', 'Lazer', 'Seguros', 'Telefone'])) {
        if (!doMes.has(r.key) && (r.tx.fat || '') < k) total += r.valor;
      }
      estimado = true;
      void vy; void vm;
    }
    let outros = 0;
    const pagos = (cfg.pagos || {})[k] || {};
    const deles = {};
    for (const t of ft.rows) for (const [p, v] of Object.entries(splitOf(t))) if (p !== eu) deles[p] = (deles[p] || 0) + v;
    // Pago guarda o valor recebido; nos dados antigos, só "sim".
    for (const [p, v] of Object.entries(deles)) outros += pagos[p] === true ? 0 : v - (pagos[p] || 0);
    if (estimado && ft.soma > 0) outros *= total / ft.soma;
    add(vencD, -total, `fatura de ${ymLabel(k)}`);
    if (outros > 0.5) add(vencD, outros, `parte dos outros na fatura de ${ymLabel(k)}`);
    detalheFat.push({ k, venc: vencD, total: r2(total), outros: r2(outros), estimado });
  }

  // Série diária.
  const pts = [{ d: todayStr, v: start }];
  let bal = start;
  let saidasMes = 0;
  for (let d = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1); d <= fim; d.setDate(d.getDate() + 1)) {
    const ds = iso(d);
    for (const e of events[ds] || []) { bal += e.v; if (ym(ds) === mes && e.v < 0) saidasMes -= e.v; }
    pts.push({ d: ds, v: r2(bal), ev: events[ds] || [] });
  }
  let min = pts[0];
  for (const p of pts) if (p.v < min.v) min = p;
  const fimMes = pts.filter((p) => ym(p.d) === mes).pop() || pts[0];
  let estado = 'folgado';
  if (temSaldo && min.v < 0) estado = 'negativo';
  else if (temSaldo && saidasMes > 0 && min.v < saidasMes * 0.08) estado = 'pouca';
  else if (!temSaldo) estado = 'variacao';
  return { pts, min, fimMes, estado, temSaldo, cardDia: r2(cardDia), caixaDia: r2(caixaDia), detalheFat, saidasMes: r2(saidasMes) };
}

// Pareia lançamentos por data + valor + estabelecimento, contando repetidos.
// Junta o que você lançou com as linhas da fatura, do critério mais forte para o mais fraco.
// Cada lançamento casa com uma linha só: nada é contado duas vezes.
export function matchRows(existing, incoming) {
  const pool = existing.map((t, i) => ({ t, i, used: false }));
  const pairs = incoming.map((r) => ({ r, old: null, how: '' }));
  const dias = (a, b) => Math.abs(parseISO(a) - parseISO(b)) / 864e5;
  const igual = (a, b) => Math.abs(a - b) < 0.011;
  const perto = (a, b) => Math.abs(a - b) <= Math.max(1, Math.abs(b) * 0.02) + 0.001;
  const passes = [
    ['exato', (p, r) => p.t.cartao === r.cartao && igual(p.t.valor, r.valor) && p.t.data === r.data],
    ['exato', (p, r) => igual(p.t.valor, r.valor) && p.t.data === r.data],
    ['loja', (p, r) => igual(p.t.valor, r.valor) && mkey(p.t.desc) === mkey(r.desc) && dias(p.t.data, r.data) <= 3],
    ['data', (p, r) => p.t.cartao === r.cartao && igual(p.t.valor, r.valor) && dias(p.t.data, r.data) <= 3],
    ['valor', (p, r) => p.t.cartao === r.cartao && perto(p.t.valor, r.valor) && dias(p.t.data, r.data) <= 2],
  ];
  for (const [how, ok] of passes) {
    for (const pr of pairs) {
      if (pr.old) continue;
      const hit = pool.find((p) => !p.used && ok(p, pr.r));
      if (hit) { hit.used = true; pr.old = hit.t; pr.how = how; }
    }
  }
  return { pairs, sobra: pool.filter((p) => !p.used).map((p) => p.t) };
}

// Período de compras de um ciclo (o que vence no mês k).
export function cyclePeriod(k, fech, venc) {
  const pad = (n) => String(n).padStart(2, '0');
  const m0 = ymAdd(k, venc > fech ? 0 : -1), prev = ymAdd(m0, -1);
  const de = fech + 1 <= daysIn(prev) ? `${prev}-${pad(fech + 1)}` : `${m0}-01`;
  return { de, ate: `${m0}-${pad(Math.min(fech, daysIn(m0)))}` };
}

// Palavras do dia a dia, só para o que é digitado à mão (a fatura usa as regras de loja).
const FALADAS = [
  [/^(ALMOCO|JANTAR|JANTA|LANCHE|COMIDA|CAFE|SOBREMESA|PASTEL|COXINHA|SALGADO|MARMITA|CERVEJA)/, 'Comer fora'],
  [/^(FEIRA|COMPRA DO MES|ACOUGUE|PAO|VERDURA|FRUTA)/, 'Mercado'],
  [/^(CORRIDA|PASSAGEM|TAXI|ESTACIONAMENTO|LAVAGEM)/, 'Transporte'],
  [/^(LUZ|AGUA|GAS|CELULAR|WIFI)\b/, 'Contas'],
  [/^(REMEDIO|DENTISTA|EXAME|CONSULTA|TERAPIA)/, 'Saúde'],
  [/^(PRESENTE|ROUPA|SAPATO|TENIS|CORTE|CABELO)/, 'Compras'],
];
export function catDaFala(desc, regras) {
  const n = norm(desc), igual = CAT_NAMES.find((c) => norm(c) === n);
  if (igual) return igual;
  const c = categorize(desc, '', regras);
  if (c !== OUTROS) return c;
  const f = FALADAS.find(([re]) => re.test(n));
  return f ? resolveCat(f[1]) : OUTROS;
}

// Lê um gasto escrito ou ditado numa linha: "mercado 45", "uber 17,90 ontem", "tênis 300 em 3x", "pizza 80 com Bia".
// Devolve só o que achou; valor é o total da compra e fica null quando não há número.
export function lerLinha(txt, { cartoes = {}, pessoas = [], eu = '', hoje }) {
  let s = ' ' + String(txt || '').replace(/\s+/g, ' ').trim() + ' ';
  const o = { valor: null, n: 1, data: hoje, cartao: null, quem: null, receita: false, desc: '' };
  const tira = (re, f) => { const m = s.match(re); if (!m || f?.(m) === false) return false; s = s.replace(m[0], ' '); return true; };
  const semAc = (x) => norm(x).toLowerCase();
  const dia = (n) => { const d = parseISO(hoje); d.setDate(d.getDate() + n); return iso(d); };
  // quando
  if (tira(/ anteontem(?= )/i)) o.data = dia(-2);
  else if (tira(/ ontem(?= )/i)) o.data = dia(-1);
  else if (!tira(/ hoje(?= )/i)) {
    const valida = (k, d) => +d >= 1 && +d <= daysIn(k);
    const poe = (k, d) => { o.data = `${k}-${String(d).padStart(2, '0')}`; };
    if (!tira(/ (?:no |em )?dia (\d{1,2})(?= )/i, (m) => {
      let k = ym(hoje); if (+m[1] > +hoje.slice(8)) k = ymAdd(k, -1);
      if (!valida(k, m[1])) return false; poe(k, m[1]);
    })) tira(/ (?:em )?(\d{1,2})\/(\d{1,2})(?= )/, (m) => {
      if (+m[2] < 1 || +m[2] > 12) return false;
      let k = `${hoje.slice(0, 4)}-${m[2].padStart(2, '0')}`; if (k > ym(hoje) || (k === ym(hoje) && +m[1] > +hoje.slice(8))) k = ymAdd(k, -12);
      if (!valida(k, m[1])) return false; poe(k, m[1]);
    });
  }
  // parcelas
  let cada = false;
  tira(/ (?:em |de )?(\d{1,2}) ?(?:x|vezes)( de)?(?= )/i, (m) => { if (+m[1] < 1 || +m[1] > 24) return false; o.n = +m[1]; cada = !!m[2]; });
  // com que pagou
  if (tira(/ (?:no |via |de )?(?:pix|d[ée]bito|dinheiro)(?= )/i)) o.cartao = '';
  else tira(/ (?:(?:no )?cart[ãa]o |no |final )(?:final )?(\d{4})(?= )/i, (m) => { if (!cartoes[m[1]]) return false; o.cartao = m[1]; });
  if (o.cartao == null) {
    for (const [f, c] of Object.entries(cartoes).sort((a, b) => (b[1].nome || '').length - (a[1].nome || '').length)) {
      if (!c.nome) continue;
      const nome = c.nome.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      if (tira(new RegExp(` (?:no cart[ãa]o|cart[ãa]o|no|na) ${nome}(?= )`, 'i'))) { o.cartao = f; break; }
    }
  }
  // com quem dividiu
  tira(/ (?:dividid[oa] )?com ((?:[\p{L}]+)(?:(?:,? e |, ?| )[\p{L}]+)*)(?= )/iu, (m) => {
    const achou = []; let resto = ' ' + semAc(m[1]) + ' ';
    for (const p of [...pessoas].sort((a, b) => b.length - a.length)) { const q = ' ' + semAc(p) + ' '; if (p !== eu && resto.includes(q)) { achou.push(p); resto = resto.replace(q, ' '); } }
    if (!achou.length || resto.replace(/ e(?= )/g, '').trim()) return false;
    o.quem = [eu, ...achou].filter(Boolean);
  });
  // entrada de dinheiro
  if (tira(/ (?:recebi|ganhei)(?= )/i) || tira(/ \+ ?(?=(?:R\$ ?)?\d)/i) || / (?:sal[áa]rio)(?= )/i.test(s)) o.receita = true;
  // valor: primeiro o que tem cara de dinheiro, senão o último número
  const num = (x) => (/^\d{1,3}(\.\d{3})+$/.test(x) ? +x.replace(/\./g, '') : parseBRL(x));
  const N = '(\\d{1,3}(?:\\.\\d{3})+(?:,\\d{1,2})?|\\d+(?:[.,]\\d{1,2})?)';
  const pega = (re) => tira(re, (m) => { const v = num(m[1]) + (m[2] ? +m[2] / 100 : 0); if (!(v > 0)) return false; o.valor = v; });
  pega(new RegExp(` (?:de )?(?:R\\$ ?)?${N} rea(?:l|is)(?: e (\\d{1,2})(?: centavos)?)?(?= )`, 'i'))
    || pega(new RegExp(` (?:de )?R\\$ ?${N}(?= )`, 'i'))
    || pega(new RegExp(` ${N} e (\\d{2})(?= )`, 'i'))
    || pega(/ (\d[\d.]*,\d{1,2})(?= )/)
    || pega(new RegExp(` ${N}(?= )(?!.* \\d+(?:[.,]\\d+)* )`));
  if (o.valor != null) o.valor = r2(cada ? o.valor * o.n : o.valor);
  o.desc = s.replace(/\s+/g, ' ').trim().replace(/^(?:gastei|paguei|comprei)(?: |$)/i, '').replace(/^(?:n[oa]|de|em) /i, '').replace(/ (?:de|por|em|n[oa])$/i, '').trim();
  o.desc = o.desc.charAt(0).toUpperCase() + o.desc.slice(1);
  return o;
}
