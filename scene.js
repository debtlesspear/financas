// Cena da tela inicial: bosque enevoado, lago e uma cabana. Cores vêm do CSS (claro/escuro).
const W = 400, H = 410, SHORE = 326;

function rnd(seed) { let s = seed; return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646; }

// Pinheiro em camadas, base em (x, y).
function pine(x, y, h, w) {
  const tiers = 4, r = [], l = [];
  for (let i = 0; i < tiers; i++) {
    const yi = y - h + (h * 0.82) * (i + 1) / tiers, wi = (w / 2) * (i + 1) / tiers;
    r.push(`${(x + wi).toFixed(0)},${yi.toFixed(0)}`, `${(x + wi * 0.42).toFixed(0)},${(yi - 1).toFixed(0)}`);
    l.unshift(`${(x - wi * 0.42).toFixed(0)},${(yi - 1).toFixed(0)}`, `${(x - wi).toFixed(0)},${yi.toFixed(0)}`);
  }
  r.pop(); l.shift();
  const t = Math.max(1.2, w * 0.05);
  return `M${x},${(y - h).toFixed(0)}L${r.join('L')}L${(x + t).toFixed(0)},${(y - h * 0.18).toFixed(0)}L${(x + t).toFixed(0)},${y}L${(x - t).toFixed(0)},${y}L${(x - t).toFixed(0)},${(y - h * 0.18).toFixed(0)}L${l.join('L')}Z`;
}

// Fileira de pinheiros; "vale" deixa o meio mais baixo para abrir o céu.
function row(seed, base, minH, maxH, gap, vale) {
  const r = rnd(seed); let d = '';
  for (let x = -10; x < W + 14; x += gap * (0.7 + r() * 0.6)) {
    const c = Math.abs(x - W * 0.55) / (W * 0.55);
    const k = vale ? 0.45 + 0.55 * Math.min(1, c * 1.25) : 1;
    const h = (minH + r() * (maxH - minH)) * k;
    d += pine(x, base + r() * 4, h, h * (0.34 + r() * 0.08));
  }
  return d;
}

const back = row(7, SHORE - 8, 18, 36, 9, false);
const mid = row(31, SHORE - 2, 30, 72, 14, true);
const front = row(101, SHORE + 2, 56, 118, 25, true);

const cabin = (smoke) => `
<g id="sc-cab${smoke ? '' : '-r'}" class="cabin" transform="translate(84 ${SHORE})">
${smoke ? '<path class="sm s1" d="M22 -50c-4 -8 4 -12 0 -20"/><path class="sm s2" d="M22 -50c4 -8 -4 -12 0 -20"/>' : ''}
  <rect x="19" y="-48" width="6" height="14" style="fill:var(--sc-cabin2)"/>
  <rect x="-22" y="-26" width="44" height="26" style="fill:var(--sc-cabin)"/>
  <path d="M-28 -24 L0 -46 L28 -24 Z" style="fill:var(--sc-roof)"/>
  <rect class="win" x="-14" y="-18" width="10" height="9" rx="1"/>
  <rect class="win" x="5" y="-18" width="10" height="9" rx="1"/>
  <rect x="-3" y="-12" width="7" height="12" style="fill:var(--sc-cabin2)"/>
  <rect x="-30" y="-1" width="72" height="3" rx="1.5" style="fill:var(--sc-cabin2)"/>
</g>`;

const flies = [[60, 280], [140, 262], [212, 296], [276, 270], [330, 292], [366, 256], [110, 304]]
  .map(([x, y], i) => `<circle class="fly" cx="${x}" cy="${y}" r="1.6" style="animation-delay:${(i * 1.3).toFixed(0)}s"/>`).join('');

const shimmer = [[150, 344, 40], [236, 356, 28], [96, 366, 22], [292, 372, 36], [190, 384, 24]]
  .map(([x, y, w], i) => `<rect class="sh" x="${x}" y="${y}" width="${w}" height="1.6" rx=".8" style="animation-delay:${i * 0.9}s"/>`).join('');

const stars = [[40, 40], [96, 120], [170, 30], [230, 96], [268, 22], [350, 70], [384, 140], [20, 150], [130, 70], [310, 180]]
  .map(([x, y], i) => `<circle class="star" cx="${x}" cy="${y}" r="${i % 3 ? 0.9 : 1.3}" style="animation-delay:${(i * 0.7).toFixed(1)}s"/>`).join('');

export const SCENE = `
<svg class="scene-svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMax slice" aria-hidden="true" focusable="false">
  <defs>
    <linearGradient id="sc-sky" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" style="stop-color:var(--sc-sky1)"/><stop offset=".72" style="stop-color:var(--sc-sky2)"/>
    </linearGradient>
    <linearGradient id="sc-lake" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" style="stop-color:var(--sc-lake1)"/><stop offset="1" style="stop-color:var(--sc-lake2)"/>
    </linearGradient>
    <radialGradient id="sc-glow"><stop offset="0" style="stop-color:var(--sc-orb);stop-opacity:.55"/><stop offset="1" style="stop-color:var(--sc-orb);stop-opacity:0"/></radialGradient>
    <filter id="sc-blur" x="-20%" y="-50%" width="140%" height="200%"><feGaussianBlur stdDeviation="7"/></filter>
    <clipPath id="sc-water"><rect x="0" y="${SHORE}" width="${W}" height="${H - SHORE}"/></clipPath>
  </defs>
  <rect width="${W}" height="${H}" fill="url(#sc-sky)"/>
  ${stars}
  <circle class="orb-glow" cx="322" cy="262" r="90" fill="url(#sc-glow)"/>
  <circle class="orb" cx="322" cy="262" r="17"/>
  <path class="hill" d="M0 ${SHORE - 30} C70 ${SHORE - 64} 120 ${SHORE - 46} 190 ${SHORE - 60} S320 ${SHORE - 80} ${W} ${SHORE - 40} V${SHORE} H0Z"/>
  <path id="sc-pb" class="p-back" d="${back}"/>
  <ellipse class="mist m1" cx="120" cy="${SHORE - 26}" rx="150" ry="14" filter="url(#sc-blur)"/>
  <path id="sc-pm" class="p-mid" d="${mid}"/>
  <ellipse class="mist m3" cx="230" cy="${SHORE - 14}" rx="190" ry="10" filter="url(#sc-blur)"/>
  <path id="sc-pf" class="p-front" d="${front}"/>
  ${cabin(true)}
  <rect y="${SHORE}" width="${W}" height="${H - SHORE}" fill="url(#sc-lake)"/>
  <g clip-path="url(#sc-water)" class="refl">
    <g transform="translate(0 ${SHORE * 2}) scale(1 -1)">
      <use href="#sc-pb"/><use href="#sc-pm"/><use href="#sc-pf"/>
      ${cabin(false)}
    </g>
  </g>
  ${shimmer}
  <ellipse class="mist m2" cx="280" cy="${SHORE + 4}" rx="170" ry="12" filter="url(#sc-blur)"/>
  ${flies}
</svg>`;
