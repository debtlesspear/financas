// Fatura de qualquer banco: PDF, CSV ou OFX, tudo no aparelho.
// O Santander segue com o leitor próprio (parser.js); aqui fica a leitura genérica.
import { toLines, parseFatura, findVenc, findTotal } from './parser.js';

const r2 = (v) => Math.round(v * 100) / 100;
const p2 = (n) => String(n).padStart(2, '0');
const limpo = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
const MES = { jan: 1, fev: 2, mar: 3, abr: 4, mai: 5, jun: 6, jul: 7, ago: 8, set: 9, out: 10, nov: 11, dez: 12 };
const MES_RE = '(jan|fev|mar|abr|mai|jun|jul|ago|set|out|nov|dez)[a-zç]*\\.?';
const PAGO_RE = /^(pagamento|pagto|pgto|pag\.? (de )?fatura|(credito|inclusao) de pagamento|deb(ito)?\.? autom)/;
const PULA_RE = /\b(saldo (anterior|desta|em aberto|total)|total (de|da|do|a|desta|dos|das|para|geral|parcial)|subtotal|limite|valor (minimo|total)|pagamento minimo|proxim[ao]s? faturas?)\b/;

/* ---------- datas, valores e parcelas ---------- */
const dataOk = (d, m) => d >= 1 && d <= 31 && m >= 1 && m <= 12;
const ano4 = (a) => (a == null || a === '' ? 0 : +a < 100 ? 2000 + +a : +a);

// Data no começo do texto. Devolve dia, mês, ano (0 se não veio) e o que sobra.
export function lerData(s) {
  s = String(s ?? '').trim();
  let m = s.match(/^(\d{4})-(\d{2})-(\d{2})(?:[T ]\d{2}:\d{2}\S*)?(?!\d)/);
  let o = m && { a: +m[1], m: +m[2], d: +m[3] };
  if (!o && (m = s.match(/^(\d{1,2})[/.-](\d{1,2})(?:[/.-](\d{4}|\d{2}))?(?![\d,/])/))) o = { d: +m[1], m: +m[2], a: ano4(m[3]) };
  if (!o && (m = s.match(new RegExp(`^(\\d{1,2})[\\s/-]+(?:de\\s+)?${MES_RE}(?:[\\s/-]+(?:de\\s+)?(20\\d{2}|\\d{2}(?=\\s|$)))?(?=\\s|$)`, 'i')))) o = { d: +m[1], m: MES[m[2].toLowerCase()], a: ano4(m[3]) };
  if (!o && (m = s.match(/^(20\d{2})(\d{2})(\d{2})(?:\d{6})?(?!\d)/))) o = { a: +m[1], m: +m[2], d: +m[3] };
  return o && dataOk(o.d, o.m) ? { ...o, resto: s.slice(m[0].length).trim() } : null;
}

// "1.234,56", "1234.56", "-R$ 10,00", "(10,00)", "10,00-". dec diz qual é o separador decimal quando já se sabe.
export function lerValor(s, dec) {
  s = String(s ?? '').replace(/[\u2212\u2012-\u2014]/g, '-').replace(/R\$|BRL/gi, '').replace(/\s/g, '');
  if (!/^[(+-]*[\d.,]*\d[\d.,]*[)+-]*$/.test(s)) return NaN;
  const neg = /-|\(.*\)/.test(s);
  s = s.replace(/[()+-]/g, '');
  if (!dec) dec = s.lastIndexOf(',') > s.lastIndexOf('.') ? ',' : /\.\d{3}$/.test(s) && !/^0\./.test(s) ? ',' : '.';
  s = dec === ',' ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
  const v = parseFloat(s);
  return neg ? -v : v;
}

// Acha "3/10", "Parcela 3 de 10", "(Parcela 03/10)" e tira da descrição.
export function lerParcela(desc) {
  const res = [
    /\s*[-–(]*\s*\bparc(?:ela)?\.?\s*(\d{1,2})\s*(?:\/|de)\s*(\d{1,2})\)?/i,
    /\s+\(?(\d{1,2})\s?\/\s?(\d{1,2})\)?\s*$/,
    /\s+(\d{2})\/(\d{2})(?=\s+\p{L})/u,
  ];
  for (const re of res) {
    const m = desc.match(re);
    if (m && +m[1] >= 1 && +m[1] <= +m[2] && +m[2] > 1) return { parc: `${+m[1]}/${+m[2]}`, desc: desc.replace(m[0], ' ').replace(/\s+/g, ' ').trim() };
  }
  return { parc: '', desc };
}

// A fatura que só traz dia e mês: o ano sai do vencimento. Parcela pode vir com a data da compra original.
function poeAnos(rows, venc) {
  const alvoV = venc ? venc.y * 12 + venc.m : null;
  const base = (r) => (r.m > venc.m ? venc.y - 1 : venc.y);
  const original = (r) => {
    const alvo = alvoV - +r.parc.split('/')[0];
    const y = [venc.y - 3, venc.y - 2, venc.y - 1, venc.y].sort((a, b) => Math.abs(a * 12 + r.m - alvo) - Math.abs(b * 12 + r.m - alvo))[0];
    return { y, dist: Math.abs(y * 12 + r.m - alvo) };
  };
  const semAno = rows.filter((r) => !r.a);
  const longe = venc ? semAno.filter((r) => r.parc && original(r).dist > 1).length : 0;
  const parcelas = semAno.filter((r) => r.parc).length;
  for (const r of semAno) r.a = !venc ? new Date().getFullYear() : r.parc && longe * 2 < parcelas ? original(r).y : base(r);
}

// Uns arquivos põem a compra positiva, outros negativa. A maioria das linhas diz qual é qual.
function fecha(rows, venc) {
  if (!venc) for (const r of rows) r.semAno = !r.a; // o ano se acerta quando a pessoa disser o vencimento
  poeAnos(rows, venc);
  const pago = (r) => PAGO_RE.test(limpo(r.desc));
  const compras = rows.filter((r) => !pago(r)), pagos = rows.filter(pago);
  const neg = compras.filter((r) => r.valor < 0).length, pos = compras.length - neg;
  const inverte = neg > pos || (neg === pos && neg + pos > 0 && pagos.some((r) => r.valor > 0) && !pagos.some((r) => r.valor < 0));
  return rows.map((r) => {
    let valor = r2(inverte ? -r.valor : r.valor);
    const p = pago(r);
    if (p) valor = -Math.abs(valor);
    const { parc, desc } = r.parc ? r : lerParcela(r.desc);
    return { data: `${r.a}-${p2(r.m)}-${p2(r.d)}`, desc, valor, parc, cartao: r.cartao || '', tipo: p ? 'Pagamento' : valor < 0 ? 'Estorno' : 'Compra', ...(r.semAno ? { _semAno: true } : {}) };
  });
}
export const somaDe = (rows) => r2(rows.reduce((s, r) => s + (r.tipo === 'Pagamento' ? 0 : r.valor), 0));

/* ---------- PDF ---------- */
const NUM = '(?:\\d{1,3}(?:\\.\\d{3})+|\\d+),\\d{2}';
const FIM_RE = new RegExp(`\\s*(?:(US\\$|USD)\\s*)?([+-])?\\s*(?:R\\$)?\\s*([+-])?\\s*(${NUM})\\s*(-(?!\\S)|[CD](?!\\S))?\\s*$`, 'i');
const FUTURO_RE = /^(((compras|lancamentos|parcelas|transacoes|despesas)\b.*\b(proxim[ao]s? (faturas?|mes)|futur[ao]s))|proxim[ao]s? faturas?$)/;
const SECAO_RE = /^(lancamentos|transacoes|compras|despesas|historico|detalhes? da fatura|movimentacoes|pagamentos)\b/;
const CARTOES = [
  /\bfinal\s*:?\s*(\d{4})(?!\d)/i,
  /\d{4}\s?[*Xx•.]{4,8}\s?(\d{4})(?!\d)/,
  /(?:[Xx*•]{2,4}[\s.-]*)+(\d{4})(?!\d)/,
  /\bcart[aã]o\s*:?\s*\(?(\d{4})\)?(?!\d)/i,
];
const achaCartao = (l) => { for (const re of CARTOES) { const m = l.match(re); if (m) return m[1]; } return ''; };

export function linhasGenericas(lines, { futuro = false, reaisAntes = false } = {}) {
  const rows = [];
  let cartao = '', pulando = false;
  for (const raw of lines) {
    const l = raw.replace(/[\u2212\u2012-\u2014]/g, '-').replace(/\s+/g, ' ').trim();
    const dt = lerData(l);
    const fim = dt && dt.resto.match(FIM_RE);
    if (!fim) {
      const n = limpo(l);
      if (l.length < 80 && FUTURO_RE.test(n)) pulando = true;
      else if (l.length < 80 && SECAO_RE.test(n)) pulando = false;
      const c = !dt && l.length < 120 && achaCartao(l);
      if (c) cartao = c;
      continue;
    }
    if (pulando && !futuro) continue;
    let desc = dt.resto.slice(0, fim.index).trim();
    let valor = fim;
    // Duas colunas de valor (dólar e real): fica com a do real.
    const antes = desc.match(FIM_RE);
    if (antes && antes.index > 0) {
      desc = desc.slice(0, antes.index).trim();
      if (fim[1] || (!antes[1] && reaisAntes) || lerValor(fim[4], ',') === 0) valor = antes;
      const terceiro = desc.match(FIM_RE);
      if (terceiro && terceiro.index > 0) desc = desc.slice(0, terceiro.index).trim();
    }
    const d2 = desc && lerData(desc);
    if (d2 && d2.resto) desc = d2.resto; // data de lançamento ao lado da data da compra
    desc = desc.replace(/^\d{2}:\d{2}(:\d{2})?\s+/, '');
    let meu = '';
    const cm = desc.match(/^(?:[*•.Xx]{2,4}\s*)+(\d{4})\s+(?=\S)/);
    if (cm) { meu = cm[1]; desc = desc.slice(cm[0].length); }
    desc = desc.replace(/\s+BR$/, '').replace(/[\s-]+$/, '').replace(/^[\s-]+/, '');
    if (!/\p{L}/u.test(desc) || PULA_RE.test(limpo(desc))) continue;
    let v = lerValor(valor[4], ',');
    if (!v) continue;
    if (valor[2] === '-' || valor[3] === '-' || /^[-C]$/i.test(valor[5] || '')) v = -v;
    const pc = lerParcela(desc);
    rows.push({ d: dt.d, m: dt.m, a: dt.a, desc: pc.desc, parc: pc.parc, valor: v, cartao: meu || cartao });
  }
  return rows;
}

// Página em colunas de largura diferente: corta antes da segunda pilha de datas.
function linhasColunas(pages) {
  const out = [];
  for (const pg of pages) {
    const xs = pg.items.filter((i) => lerData(i.s)).map((i) => i.x).sort((a, b) => a - b);
    const corte = xs.find((x, i) => x > xs[0] + pg.w * 0.25 && xs[i + 1] - x < 3);
    const lados = corte ? [pg.items.filter((i) => i.x < corte - 3), pg.items.filter((i) => i.x >= corte - 3)] : [pg.items];
    for (const items of lados) out.push(...toLines([{ ...pg, items }], false));
  }
  return out;
}

export function acharVenc(text) {
  const v = findVenc(text);
  if (v) return v;
  const m = text.match(new RegExp(`venc(?:imento|e)[\\s\\S]{0,60}?(\\d{1,2}(?:[/.]\\d{2}[/.]\\d{2}(?:\\d{2})?|\\s+(?:de\\s+)?${MES_RE}\\s+(?:de\\s+)?20\\d{2}))(?!\\d)`, 'i'));
  const d = m && lerData(m[1]);
  return d && d.a ? { y: d.a, m: d.m, d: d.d } : null;
}
// Todos os valores que o banco chama de total da fatura.
export function acharTotais(text) {
  const out = [findTotal(text)];
  const re = new RegExp(`(?:total\\s+(?:d?esta|da|da\\s+sua)\\s+fatura|total\\s+a\\s+pagar|valor\\s+(?:total\\s+)?d(?:a|esta)\\s+(?:sua\\s+)?fatura|fatura\\s+de\\s+\\S+,?\\s+no\\s+valor\\s+de)[\\s\\S]{0,60}?(-?\\s?${NUM})`, 'gi');
  for (const m of text.matchAll(re)) out.push(lerValor(m[1], ','));
  return [...new Set(out.filter((v) => v != null && !Number.isNaN(v)))];
}

const isoV = (v) => (v ? `${v.y}-${p2(v.m)}-${p2(v.d)}` : null);
const cartoesDe = (rows) => [...new Set(rows.map((r) => r.cartao).filter(Boolean))];

export function lerPdf(pages) {
  const cheia = toLines(pages, false);
  const text = cheia.join('\n').replace(/[\u2212\u2012-\u2014]/g, '-');
  const hasText = text.replace(/\s/g, '').length > 40;
  // Os totais por cartão ("VALOR TOTAL") são a marca da fatura do Santander: nela, vale o leitor próprio.
  const s = parseFatura(pages), ehSan = /santander/i.test(text);
  if (s.rows.length && (s.check.some((c) => c.ok) || (ehSan && s.check.length))) return { ...s, fonte: 'santander' };
  const venc = acharVenc(text), totais = acharTotais(text);
  const reaisAntes = /R\$[^\n]{0,20}US\$/.test(text) && !/US\$[^\n]{0,30}R\$/.test(text);
  const leituras = [];
  for (const lines of [cheia, linhasColunas(pages), toLines(pages, true)]) for (const futuro of [false, true]) {
    const rows = fecha(linhasGenericas(lines, { futuro, reaisAntes }), venc);
    const soma = somaDe(rows), total = totais.find((t) => Math.abs(t - soma) < 0.02);
    leituras.push({ rows, soma, futuro, bate: rows.length > 0 && total != null, total: total ?? totais[0] ?? null });
  }
  // Primeiro a que bate com o total; depois a que deixa fora as parcelas das próximas faturas; por fim a que achou mais.
  const b = leituras.sort((x, y) => y.bate - x.bate || x.futuro - y.futuro || y.rows.length - x.rows.length)[0];
  if (ehSan && s.rows.length && !b.bate) return { ...s, fonte: 'santander' };
  const cards = cartoesDe(b.rows);
  if (cards.length === 1) for (const r of b.rows) r.cartao = cards[0]; // estorno e pagamento às vezes vêm sem o final
  return { venc: isoV(venc), total: b.total, soma: b.soma, rows: b.rows, cards, cardTot: {}, check: [], hasText, fonte: 'pdf' };
}

/* ---------- CSV ---------- */
export function decodifica(buf) {
  const b = new Uint8Array(buf);
  if (b[0] === 0xff && b[1] === 0xfe) return new TextDecoder('utf-16le').decode(b);
  try { return new TextDecoder('utf-8', { fatal: true }).decode(b).replace(/^\ufeff/, ''); } catch { return new TextDecoder('windows-1252').decode(b); }
}
function tabela(text) {
  const conta = (sep) => { // separador: o que aparece no maior número de linhas
    const ls = text.split(/\r?\n/).filter((l) => l.trim()).slice(0, 60);
    return ls.filter((l) => l.replace(/"[^"]*"/g, '').split(sep).length > 2).length;
  };
  const sep = [';', '\t', ',', '|'].map((s) => [s, conta(s)]).sort((a, b) => b[1] - a[1])[0][0];
  const out = [];
  let row = [], cel = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { cel += '"'; i++; } else q = false; } else cel += c; }
    else if (c === '"' && !cel.trim()) { q = true; cel = ''; }
    else if (c === sep) { row.push(cel.trim()); cel = ''; }
    else if (c === '\n' || c === '\r') { if (cel || row.length) { row.push(cel.trim()); out.push(row); } row = []; cel = ''; }
    else cel += c;
  }
  if (cel || row.length) { row.push(cel.trim()); out.push(row); }
  return out;
}
const COL = {
  data: [/^data( d[ae])? (compra|transacao)/, /^(data|date|dt)\b/],
  desc: [/descri|estabelec|title|merchant|^loja/, /lancamento|historico|memo|detalhe|movimenta/],
  valor: [/(valor|total).*(r\$|brl|reais)/, /^(valor|amount|quantia|total)(?!.*(us\$|usd|dolar))/, /valor(?!.*(us\$|usd|dolar))|amount/],
  parc: [/parcela|installment/],
  cartao: [/final d[oe] cartao|^final$/, /^(numero d[oe] )?cartao$|^card$/],
};
function colunas(cab) {
  const n = cab.map(limpo), c = {};
  for (const [k, res] of Object.entries(COL)) {
    for (const re of res) {
      const i = n.findIndex((x, j) => re.test(x) && !Object.values(c).includes(j));
      if (i >= 0) { c[k] = i; break; }
    }
  }
  return c.data != null && c.desc != null && c.valor != null ? c : null;
}
// Sem cabeçalho: descobre as colunas pelo que há nelas.
function adivinha(t) {
  const am = t.filter((r) => r.length > 2).slice(0, 40), n = Math.max(0, ...am.map((r) => r.length));
  const taxa = (i, f) => am.filter((r) => r[i] && f(r[i])).length / (am.length || 1);
  const ids = [...Array(n).keys()];
  const data = ids.find((i) => taxa(i, (x) => lerData(x)?.resto === '') > 0.6);
  const valor = ids.reverse().find((i) => i !== data && taxa(i, (x) => /[.,]\d{1,2}\D*$/.test(x) && !Number.isNaN(lerValor(x))) > 0.6);
  const desc = ids.filter((i) => i !== data && i !== valor && taxa(i, (x) => /\p{L}{2}/u.test(x)) > 0.6).pop();
  return data != null && valor != null && desc != null ? { data, valor, desc } : null;
}
export function lerCsv(text, nome = '') {
  const t = tabela(text);
  let ini = -1, c = null;
  for (let i = 0; i < Math.min(t.length, 40) && !c; i++) { c = colunas(t[i]); if (c) ini = i; }
  const conta = ini >= 0 && t[ini].map(limpo).some((x) => /^(identificador|saldo)/.test(x));
  c ||= adivinha(t);
  const venc = acharVencNome(nome);
  if (!c) return { ...vazia('csv'), venc: isoV(venc) };
  const corpo = t.slice(ini + 1);
  const vals = corpo.map((r) => r[c.valor] || '');
  const dec = vals.some((v) => /,\d{1,2}\D*$/.test(v)) ? ',' : vals.some((v) => /\.\d{1,2}\D*$/.test(v)) ? '.' : ',';
  const rows = [];
  for (const r of corpo) {
    const d = lerData(r[c.data]), valor = lerValor(r[c.valor], dec);
    let desc = (r[c.desc] || '').replace(/\s+/g, ' ').trim();
    if (!d || !valor || !desc || PULA_RE.test(limpo(desc))) continue;
    let parc = '';
    const pc = c.parc != null && (r[c.parc] || '').match(/(\d{1,2})\s*(?:\/|de)\s*(\d{1,2})/);
    if (pc && +pc[1] <= +pc[2] && +pc[2] > 1) parc = `${+pc[1]}/${+pc[2]}`;
    const cm = c.cartao != null && (r[c.cartao] || '').match(/(\d{4})\D*$/);
    rows.push({ d: d.d, m: d.m, a: d.a, desc, parc, valor, cartao: cm ? cm[1] : '' });
  }
  return monta(rows, venc, 'csv', conta);
}
// "Nubank_2026-12-15.csv": a data do nome é só sugestão, a pessoa confirma.
function acharVencNome(nome) {
  const m = nome.match(/(20\d{2})-(\d{2})-(\d{2})/);
  return m && dataOk(+m[3], +m[2]) ? { y: +m[1], m: +m[2], d: +m[3] } : null;
}
const vazia = (fonte) => ({ venc: null, total: null, soma: 0, rows: [], cards: [], cardTot: {}, check: [], hasText: true, fonte });
function monta(brutas, venc, fonte, conta) {
  const rows = fecha(brutas, venc);
  return { ...vazia(fonte), venc: isoV(venc), soma: somaDe(rows), rows, cards: cartoesDe(rows), conta: !!conta };
}

/* ---------- OFX ---------- */
export function lerOfx(text, nome = '') {
  const ent = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
  const tag = (b, t) => { const m = b.match(new RegExp(`<${t}>([^<\\r\\n]*)`, 'i')); return m ? m[1].replace(/&(#\d+|\w+);/g, (x, e) => (e[0] === '#' ? String.fromCodePoint(+e.slice(1)) : ent[e.toLowerCase()] ?? x)).trim() : ''; };
  const id = tag(text, 'ACCTID').replace(/[\s.-]/g, '');
  // Só usa o final quando o campo é mesmo um número de cartão; em alguns bancos é o número da conta.
  const cartao = /^\d{15,16}$|[*Xx]{4,}\d{4}$/.test(id) ? id.slice(-4) : '';
  const rows = [];
  for (const bruto of text.split(/<STMTTRN>/i).slice(1)) {
    const b = bruto.split(/<\/STMTTRN>|<\/BANKTRANLIST>/i)[0];
    const d = lerData(tag(b, 'DTPOSTED').slice(0, 8)), v = lerValor(tag(b, 'TRNAMT'));
    const desc = (tag(b, 'MEMO') || tag(b, 'NAME')).replace(/\s+/g, ' ');
    if (d && v && desc) rows.push({ d: d.d, m: d.m, a: d.a, desc, parc: '', valor: v, cartao });
  }
  return monta(rows, acharVencNome(nome), 'ofx', !/<CREDITCARDMSGSRSV1>|<CCSTMTRS>/i.test(text));
}

export function tipoDe(buf, nome = '') {
  const b = new Uint8Array(buf);
  if ((b[0] === 0x50 && b[1] === 0x4b) || (b[0] === 0xd0 && b[1] === 0xcf)) return 'planilha';
  const ini = decodifica(b.slice(0, 2048));
  if (ini.slice(0, 1024).includes('%PDF-')) return 'pdf';
  if (/OFXHEADER|<OFX>/i.test(ini) || /\.(ofx|qfx)$/i.test(nome)) return 'ofx';
  return 'texto';
}
