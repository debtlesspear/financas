// Leitura da fatura em PDF, toda no aparelho.
// Abre com pdf.js, remonta as linhas pela posição do texto e lê as compras.

let pdfjsP = null;
function pdfjs() {
  if (!pdfjsP) {
    pdfjsP = import('./vendor/pdf.min.mjs').then((m) => {
      m.GlobalWorkerOptions.workerSrc = new URL('./vendor/pdf.worker.min.mjs', import.meta.url).href;
      return m;
    });
  }
  return pdfjsP;
}

export class PdfPasswordError extends Error {
  constructor(wrong) { super(wrong ? 'senha errada' : 'precisa de senha'); this.wrong = wrong; }
}

// Devolve, por página, os pedaços de texto com posição.
export async function readPdf(buffer, password) {
  const lib = await pdfjs();
  const task = lib.getDocument({ data: new Uint8Array(buffer), password: password || undefined, isEvalSupported: false });
  let doc;
  try {
    doc = await task.promise;
  } catch (e) {
    if (e && e.name === 'PasswordException') throw new PdfPasswordError(e.code === 2);
    throw e;
  }
  const pages = [];
  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p);
    const vp = page.getViewport({ scale: 1 });
    const tc = await page.getTextContent();
    const items = tc.items
      .filter((it) => it.str && it.str.trim())
      .map((it) => ({ s: it.str, x: it.transform[4], y: it.transform[5], w: it.width || 0, h: Math.abs(it.transform[3]) || 8 }));
    pages.push({ w: vp.width, h: vp.height, items });
  }
  await doc.destroy();
  return pages;
}

// Agrupa pedaços na mesma altura numa linha. Com split, separa a página em duas colunas.
export function toLines(pages, split) {
  const out = [];
  for (const pg of pages) {
    const groups = split
      ? [pg.items.filter((i) => i.x < pg.w / 2), pg.items.filter((i) => i.x >= pg.w / 2)]
      : [pg.items];
    for (const items of groups) {
      const sorted = [...items].sort((a, b) => b.y - a.y || a.x - b.x);
      const lines = [];
      for (const it of sorted) {
        const tol = Math.max(2, it.h * 0.45);
        let ln = lines.find((l) => Math.abs(l.y - it.y) <= tol);
        if (!ln) { ln = { y: it.y, parts: [] }; lines.push(ln); }
        ln.parts.push(it);
      }
      lines.sort((a, b) => b.y - a.y);
      for (const l of lines) {
        l.parts.sort((a, b) => a.x - b.x);
        out.push(l.parts.map((p) => p.s.trim()).join(' ').replace(/\s+/g, ' ').trim());
      }
    }
  }
  return out;
}

const MONEY = '-?\\s?(?:\\d{1,3}(?:\\.\\d{3})+|\\d+),\\d{2}';
const TX_RE = new RegExp(
  '^(\\d{2})\\/(\\d{2})\\s+(.+?)\\s+(?:(\\d{1,2})\\s?\\/\\s?(\\d{1,2})\\s+)?(' + MONEY + ')(\\s*-)?(?:\\s+(' + MONEY + '))?\\s*$'
);
const CARD_RES = [
  /final\s*:?\s*(\d{4})\b/i,
  /(?:[X*•]{4}[\s.\-]*){2,3}(\d{4})\b/i,
  /\b\d{4}\s+[X*•]{2,}\s+[X*•]{2,}\s+(\d{4})\b/i,
];
const PAY_RE = /\b(PAGAMENTO|PAGTO|PGTO|DEB(ITO)?\s+AUTOM|CREDITO\s+DE\s+PAGAMENTO)\b/i;
const SKIP_RE = /\b(SALDO\s+ANTERIOR|TOTAL\s+(DE|DA|DO|A\s+PAGAR)|SUBTOTAL|LIMITE|ENCARGOS\s+DO\s+PROXIMO|VALOR\s+MINIMO)\b/i;

export const money = (s) => {
  const neg = /-/.test(s);
  const v = parseFloat(s.replace(/[-\s]/g, '').replace(/\./g, '').replace(',', '.'));
  return neg ? -v : v;
};

function ymAdd(y, m, k) { const t = y * 12 + (m - 1) + k; return [Math.floor(t / 12), (t % 12) + 1]; }

export function findVenc(text) {
  // A data do vencimento costuma se repetir (resumo, boleto, recibo); a data de multa ou de "melhor dia" aparece uma vez.
  const pats = [
    /vencimento[\s\S]{0,90}?(\d{2})\/(\d{2})\/(\d{4})/gi,
    /vence\s+em[^0-9]{0,20}(\d{2})\/(\d{2})\/(\d{4})/gi,
    /(\d{2})\/(\d{2})\/(\d{4})[^0-9]{0,20}vencimento/gi,
  ];
  const n = new Map();
  let ordem = 0;
  for (const re of pats) for (const m of text.matchAll(re)) {
    const k = `${m[3]}-${m[2]}-${m[1]}`;
    const c = n.get(k) || { c: 0, o: ordem++, y: +m[3], m: +m[2], d: +m[1] };
    c.c++; n.set(k, c);
  }
  const best = [...n.values()].sort((a, b) => b.c - a.c || a.o - b.o)[0];
  return best && best.m >= 1 && best.m <= 12 ? { y: best.y, m: best.m, d: best.d } : null;
}

export function findTotal(text) {
  const pats = [
    /saldo\s+desta\s+fatura[^0-9-]{0,40}(-?(?:\d{1,3}(?:\.\d{3})+|\d+),\d{2})/i,
    /total\s+desta\s+fatura[^0-9-]{0,40}(-?(?:\d{1,3}(?:\.\d{3})+|\d+),\d{2})/i,
    /pagamento\s+total[^0-9-]{0,40}(-?(?:\d{1,3}(?:\.\d{3})+|\d+),\d{2})/i,
    /total\s+a\s+pagar[^0-9-]{0,40}(-?(?:\d{1,3}(?:\.\d{3})+|\d+),\d{2})/i,
    /total\s+da\s+fatura[^0-9-]{0,40}(-?(?:\d{1,3}(?:\.\d{3})+|\d+),\d{2})/i,
    /valor\s+total[^0-9-]{0,40}(-?(?:\d{1,3}(?:\.\d{3})+|\d+),\d{2})/i,
  ];
  for (const re of pats) {
    const m = text.match(re);
    if (m) return money(m[1]);
  }
  return null;
}

// Ano da compra: a fatura só traz dia/mês.
function yearFor(dd, mm, venc, parcAtual) {
  if (parcAtual) {
    const [ty, tm] = ymAdd(venc.y, venc.m, -parcAtual);
    let best = venc.y, bestDist = 1e9;
    for (let y = venc.y - 3; y <= venc.y; y++) {
      const dist = Math.abs((y * 12 + mm) - (ty * 12 + tm));
      if (dist < bestDist) { best = y; bestDist = dist; }
    }
    return best;
  }
  return mm > venc.m ? venc.y - 1 : venc.y;
}

const IOF_RE = new RegExp('^(IOF\\b.*?)\\s+(' + MONEY + ')\\s*$', 'i');
const CARDTOT_RE = new RegExp('^VALOR\\s+TOTAL\\s+(' + MONEY + ')', 'i');

export function parseLines(lines, venc) {
  const rows = [];
  let card = '';
  const cards = new Set();
  const cardTot = {};
  for (const raw of lines) {
    // Santander põe um dígito de tipo de compra antes da data ("3 18/10 LOJA ...").
    const line = raw.replace(/\s+R\$\s*/g, ' ').trim().replace(/^[1-9]\s+(?=\d{2}\/\d{2}\s)/, '');
    const ct = line.match(CARDTOT_RE);
    if (ct && card) { cardTot[card] = money(ct[1]); continue; }
    const io = line.match(IOF_RE);
    if (io && rows.length && !TX_RE.test(line)) {
      const last = rows[rows.length - 1];
      const v = money(io[2]);
      if (v) rows.push({ data: last.data, desc: io[1].replace(/\s+/g, ' ').trim(), valor: v, parc: '', cartao: card, tipo: 'Compra' });
      continue;
    }
    for (const re of CARD_RES) {
      const m = line.match(re);
      if (m && !TX_RE.test(line)) { card = m[1]; cards.add(card); break; }
    }
    const m = line.match(TX_RE);
    if (!m) continue;
    const dd = +m[1], mm = +m[2];
    if (dd < 1 || dd > 31 || mm < 1 || mm > 12) continue;
    let desc = m[3].trim();
    if (SKIP_RE.test(desc)) continue;
    const pa = m[4] ? +m[4] : 0, pt = m[5] ? +m[5] : 0;
    const parc = pa && pt && pa <= pt && pt > 1 ? `${pa}/${pt}` : '';
    let valor = money(m[6]);
    if (m[7]) valor = -Math.abs(valor);
    if (!valor) continue;
    const y = venc ? yearFor(dd, mm, venc, pa && pt ? pa : 0) : new Date().getFullYear();
    const data = `${y}-${String(mm).padStart(2, '0')}-${String(dd).padStart(2, '0')}`;
    let tipo = 'Compra';
    if (PAY_RE.test(desc)) tipo = 'Pagamento';
    else if (valor < 0) tipo = 'Estorno';
    desc = desc.replace(/\s+/g, ' ');
    rows.push({ data, desc, valor: Math.round(valor * 100) / 100, parc, cartao: card, tipo });
  }
  return { rows, cards: [...cards], cardTot };
}

// Confere cada cartão com o total que o banco imprime nele (o banco soma só as despesas, sem estornos).
export function cardCheck(r) {
  return Object.entries(r.cardTot || {}).map(([c, banco]) => {
    const lido = Math.round(r.rows.filter((x) => x.cartao === c && x.tipo !== 'Pagamento' && x.valor > 0).reduce((s, x) => s + x.valor, 0) * 100) / 100;
    return { cartao: c, banco, lido, ok: Math.abs(lido - banco) < 0.02 };
  });
}

// Lê a fatura inteira: tenta linha cheia e duas colunas, fica com a leitura que achou mais compras.
export function parseFatura(pages) {
  const full = toLines(pages, false);
  const text = full.join('\n');
  const vencO = findVenc(text);
  const total = findTotal(text);
  const a = parseLines(full, vencO);
  const b = parseLines(toLines(pages, true), vencO);
  // Fica com a leitura em que mais cartões batem com o "VALOR TOTAL" do banco; empate, a que achou mais compras.
  const ok = (x) => cardCheck(x).filter((c) => c.ok).length;
  const best = ok(b) - ok(a) || b.rows.length - a.rows.length > 0 ? b : a;
  const venc = vencO ? `${vencO.y}-${String(vencO.m).padStart(2, '0')}-${String(vencO.d).padStart(2, '0')}` : null;
  const compras = best.rows.filter((r) => r.tipo !== 'Pagamento');
  const soma = Math.round(compras.reduce((s, r) => s + r.valor, 0) * 100) / 100;
  return { venc, total, soma, rows: best.rows, cards: best.cards, cardTot: best.cardTot, check: cardCheck(best), hasText: text.replace(/\s/g, '').length > 40 };
}

export async function sha256(buffer) {
  if (!crypto?.subtle) return String(buffer.byteLength);
  const h = await crypto.subtle.digest('SHA-256', buffer);
  return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, '0')).join('').slice(0, 24);
}
