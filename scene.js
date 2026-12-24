// Cenas da tela inicial. Cores vêm do CSS (claro/escuro). Cada desenho recebe um prefixo
// para os ids não se repetirem quando várias cenas aparecem juntas (no seletor).
const W = 400, H = 410, BASE = 326;

function rnd(seed) { let s = seed; return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646; }

// Pinheiro em camadas, base em (x, y).
function pine(x, y, h, w) {
  const tiers = 4, r = [], l = [], f = (n) => Math.round(n);
  for (let i = 0; i < tiers; i++) {
    const yi = y - h + (h * 0.82) * (i + 1) / tiers, wi = (w / 2) * (i + 1) / tiers;
    r.push(`${f(x + wi)},${f(yi)}`, `${f(x + wi * 0.42)},${f(yi - 1)}`);
    l.unshift(`${f(x - wi * 0.42)},${f(yi - 1)}`, `${f(x - wi)},${f(yi)}`);
  }
  r.pop(); l.shift();
  const t = Math.max(1, w * 0.05);
  return `M${f(x)},${f(y - h)}L${r.join('L')}L${f(x + t)},${f(y - h * 0.18)}L${f(x + t)},${y}L${f(x - t)},${y}L${f(x - t)},${f(y - h * 0.18)}L${l.join('L')}Z`;
}
function row(seed, base, minH, maxH, gap, vale) {
  const r = rnd(seed); let d = '';
  for (let x = -10; x < W + 14; x += gap * (0.7 + r() * 0.6)) {
    const c = Math.abs(x - W * 0.55) / (W * 0.55);
    const k = vale ? 0.45 + 0.55 * Math.min(1, c * 1.25) : 1;
    const h = (minH + r() * (maxH - minH)) * k;
    d += pine(x, Math.round(base + r() * 4), h, h * (0.34 + r() * 0.08));
  }
  return d;
}
const BACK = row(7, BASE - 8, 18, 36, 9, false);
const MID = row(31, BASE - 2, 30, 72, 14, true);
const FRONT = row(101, BASE + 2, 56, 118, 25, true);

const steam = (x, y, cls = 'steam') => `<path class="${cls} s1" d="M${x} ${y}c-4 -7 4 -11 0 -18"/><path class="${cls} s2" d="M${x + 5} ${y}c4 -7 -4 -11 0 -18"/>`;

function defs(p, S) {
  return `<defs>
    <linearGradient id="${p}sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:var(--sc-sky1)"/><stop offset=".75" style="stop-color:var(--sc-sky2)"/></linearGradient>
    <linearGradient id="${p}lake" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:var(--sc-lake1)"/><stop offset="1" style="stop-color:var(--sc-lake2)"/></linearGradient>
    <radialGradient id="${p}glow"><stop offset="0" style="stop-color:var(--sc-orb);stop-opacity:.55"/><stop offset="1" style="stop-color:var(--sc-orb);stop-opacity:0"/></radialGradient>
    <radialGradient id="${p}warm"><stop offset="0" style="stop-color:#F6B66E;stop-opacity:.55"/><stop offset="1" style="stop-color:#F6B66E;stop-opacity:0"/></radialGradient>
    <filter id="${p}blur" x="-20%" y="-50%" width="140%" height="200%"><feGaussianBlur stdDeviation="7"/></filter>
    <clipPath id="${p}water"><rect x="0" y="${S}" width="${W}" height="${H - S}"/></clipPath>
  </defs>`;
}

const STARS = [[40, 40], [96, 120], [170, 30], [230, 96], [268, 22], [350, 70], [384, 140], [20, 150], [130, 70], [310, 180]];

// Paisagem: céu, sol/lua, morros, pinheiros, névoa, lago com reflexo. "S" é a linha da margem.
function landscape(p, S, extra = '', extraRefl = '', lake = true) {
  const dy = S - BASE;
  const stars = STARS.map(([x, y], i) => `<circle class="star" cx="${x}" cy="${y}" r="${i % 3 ? 0.9 : 1.3}" style="animation-delay:${(i * 0.7).toFixed(1)}s"/>`).join('');
  const shim = [[150, 18, 40], [236, 30, 28], [96, 40, 22], [292, 46, 36], [190, 58, 24]]
    .map(([x, y, w], i) => `<rect class="sh" x="${x}" y="${S + y}" width="${w}" height="1.6" rx=".8" style="animation-delay:${i * 0.9}s"/>`).join('');
  return `${defs(p, S)}
  <rect width="${W}" height="${H}" fill="url(#${p}sky)"/>
  ${stars}
  <circle class="orb-glow" cx="322" cy="${S - 64}" r="90" fill="url(#${p}glow)"/>
  <circle class="orb" cx="322" cy="${S - 64}" r="17"/>
  <path class="hill" d="M0 ${S - 30} C70 ${S - 64} 120 ${S - 46} 190 ${S - 60} S320 ${S - 80} ${W} ${S - 40} V${S} H0Z"/>
  <g id="${p}trees" transform="translate(0 ${dy})">
    <path class="p-back" d="${BACK}"/>
    <ellipse class="mist m1" cx="120" cy="${BASE - 26}" rx="150" ry="14" filter="url(#${p}blur)"/>
    <path class="p-mid" d="${MID}"/>
    <ellipse class="mist m3" cx="230" cy="${BASE - 14}" rx="190" ry="10" filter="url(#${p}blur)"/>
    <path class="p-front" d="${FRONT}"/>
  </g>
  ${lake ? '' : `<rect class="ground" y="${S}" width="${W}" height="${H - S}"/>`}
  ${extra}
  ${lake ? `<rect y="${S}" width="${W}" height="${H - S}" fill="url(#${p}lake)"/>
  <g clip-path="url(#${p}water)" class="refl"><g transform="translate(0 ${2 * S}) scale(1 -1)"><use href="#${p}trees"/>${extraRefl}</g></g>
  ${shim}` : ''}
  <ellipse class="mist m2" cx="280" cy="${S + 4}" rx="170" ry="12" filter="url(#${p}blur)"/>`;
}

function cabin(x, y, smoke) {
  return `<g class="cabin" transform="translate(${x} ${y})">
  ${smoke ? `<path class="sm s1" d="M22 -50c-4 -8 4 -12 0 -20"/><path class="sm s2" d="M22 -50c4 -8 -4 -12 0 -20"/>` : ''}
  <rect x="19" y="-48" width="6" height="14" style="fill:var(--sc-cabin2)"/>
  <rect x="-22" y="-26" width="44" height="26" style="fill:var(--sc-cabin)"/>
  <path d="M-28 -24 L0 -46 L28 -24 Z" style="fill:var(--sc-roof)"/>
  <rect class="win" x="-14" y="-18" width="10" height="9" rx="1"/>
  <rect class="win" x="5" y="-18" width="10" height="9" rx="1"/>
  <rect x="-3" y="-12" width="7" height="12" style="fill:var(--sc-cabin2)"/>
  <rect x="-30" y="-1" width="72" height="3" rx="1.5" style="fill:var(--sc-cabin2)"/>
</g>`;
}

const flies = (S) => [[60, -46], [140, -64], [212, -30], [276, -56], [330, -34], [366, -70], [110, -22]]
  .map(([x, y], i) => `<circle class="fly" cx="${x}" cy="${S + y}" r="1.6" style="animation-delay:${(i * 1.3).toFixed(1)}s"/>`).join('');

// Vista por uma janela: a paisagem num svg interno (recorta sozinho).
const view = (p, x, y, w, h, vb = '20 150 360 240') =>
  `<svg x="${x}" y="${y}" width="${w}" height="${h}" viewBox="${vb}" preserveAspectRatio="xMidYMid slice">${landscape(p, BASE, cabin(84, BASE, true), cabin(84, BASE, false))}${flies(BASE)}</svg>`;

const planks = (y0, y1) => { let s = ''; for (let x = 20; x < W; x += 40) s += `<line class="plank" x1="${x}" y1="${y0}" x2="${x}" y2="${y1}"/>`; return s; };

const svg = (body, cls = '') => `<svg class="scene-svg ${cls}" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMax slice" aria-hidden="true" focusable="false">${body}</svg>`;

// ---------- as cenas ----------
function lago(p) {
  return svg(`${landscape(p, BASE, cabin(84, BASE, true), cabin(84, BASE, false))}${flies(BASE)}`);
}

function varanda(p) {
  const S = 272;
  let bal = '';
  for (let x = 14; x < W; x += 18) bal += `<rect class="wood2" x="${x}" y="306" width="5" height="40" rx="1"/>`;
  return svg(`${landscape(p, S, cabin(60, S, true), cabin(60, S, false))}${flies(S)}
  <rect class="wood2" x="0" y="344" width="${W}" height="6"/>
  ${bal}
  <rect class="wood" x="-4" y="296" width="${W + 8}" height="11" rx="3"/>
  <rect class="wood" x="0" y="288" width="12" height="70"/><rect class="wood" x="194" y="288" width="12" height="70"/><rect class="wood" x="388" y="288" width="12" height="70"/>
  <rect class="floor" x="0" y="352" width="${W}" height="${H - 352}"/>
  <line class="plank" x1="0" y1="368" x2="${W}" y2="368"/><line class="plank" x1="0" y1="386" x2="${W}" y2="386"/>
  <path class="towel" d="M44 298 h64 v38 q-8 6 -16 0 q-8 -6 -16 0 q-8 6 -16 0 q-8 -6 -16 0 z"/>
  <path class="stripe" d="M44 316 h64 M44 322 h64"/>
  <circle class="lamp-glow" cx="150" cy="284" r="34" fill="url(#${p}warm)"/>
  <g transform="translate(150 296)"><rect class="wood2" x="-8" y="-22" width="16" height="22" rx="2"/><rect class="win lamp" x="-5" y="-18" width="10" height="14" rx="1"/><path class="wood2" d="M-9 -22 h18 l-9 -7z"/></g>
  <g transform="translate(292 296)">
    ${steam(4, -24)}
    <path class="mug" d="M-6 -22 h20 v13 a8 8 0 0 1 -8 8 h-4 a8 8 0 0 1 -8 -8 z"/>
    <path class="mug-h" d="M14 -18 a5 5 0 0 1 0 9"/>
  </g>`);
}

function dentro(p) {
  const flame = (x, s) => `<path class="flame" style="animation-delay:${s}s" d="M${x} 356 c-10 -6 -10 -20 0 -34 c10 14 10 28 0 34z"/>`;
  return svg(`${defs(p, BASE)}
  <rect class="wall" width="${W}" height="${H}"/>
  ${planks(0, 356)}
  ${view(p + 'w', 34, 200, 150, 132)}
  <rect class="frame" x="30" y="196" width="158" height="140" rx="3"/>
  <path class="bar" d="M109 196 V336 M30 266 H188"/>
  <rect class="wood" x="22" y="334" width="174" height="9" rx="2"/>
  <g transform="translate(160 334)"><path class="pot" d="M-8 -12 h16 l-2 12 h-12z"/><path class="leaf" d="M0 -12 c-10 -6 -10 -16 -4 -20 c2 6 4 12 4 20 c0 -8 2 -14 6 -18 c4 6 2 14 -6 18z"/></g>
  <rect class="stone" x="234" y="232" width="140" height="124" rx="6"/>
  <path class="stone2" d="M234 262 h140 M234 294 h140 M234 326 h140 M280 232 v30 M330 262 v32 M262 294 v32 M352 294 v32"/>
  <path class="hearth" d="M260 356 v-42 a44 40 0 0 1 88 0 v42z"/>
  <circle class="fire-glow" cx="304" cy="336" r="70" fill="url(#${p}warm)"/>
  <rect class="wood2" x="276" y="348" width="56" height="8" rx="4"/>
  <g class="fire">${flame(292, 0)}${flame(316, 0.4)}${flame(304, 0.2)}</g>
  <rect class="wood" x="224" y="222" width="160" height="12" rx="2"/>
  <g transform="translate(252 222)"><rect class="cup" x="-4" y="-18" width="8" height="18" rx="1"/><path class="flame small" d="M0 -18 c-3 -2 -3 -6 0 -10 c3 4 3 8 0 10z"/></g>
  <rect class="frame" x="330" y="194" width="30" height="24" rx="2"/><rect class="pic" x="334" y="198" width="22" height="16"/>
  <rect class="floor" x="0" y="356" width="${W}" height="${H - 356}"/>
  <rect class="wood2" x="0" y="352" width="${W}" height="5"/>
  <ellipse class="rug" cx="200" cy="392" rx="130" ry="13"/>`);
}

function cha(p) {
  return svg(`${defs(p, BASE)}
  <rect class="wall" width="${W}" height="${H}"/>
  ${planks(0, H)}
  ${view(p + 'w', 52, 194, 296, 144, '0 170 400 200')}
  <rect class="frame" x="48" y="190" width="304" height="152" rx="3"/>
  <path class="bar" d="M200 190 V342 M48 266 H352"/>
  <path class="curtain" d="M22 182 h44 c-6 40 6 80 -2 120 c-4 22 2 36 4 44 h-46z"/>
  <path class="curtain" d="M378 182 h-44 c6 40 -6 80 2 120 c4 22 -2 36 -4 44 h46z"/>
  <rect class="wood" x="18" y="178" width="364" height="8" rx="3"/>
  <rect class="wood" x="34" y="340" width="332" height="12" rx="3"/>
  <circle class="lamp-glow" cx="118" cy="320" r="46" fill="url(#${p}warm)"/>
  <g transform="translate(118 340)"><rect class="cup" x="-5" y="-26" width="10" height="26" rx="1"/><path class="flame small" d="M0 -26 c-4 -3 -4 -8 0 -13 c4 5 4 10 0 13z"/></g>
  <rect class="book1" x="150" y="330" width="44" height="10" rx="1.5"/><rect class="book2" x="154" y="321" width="38" height="9" rx="1.5"/>
  <g transform="translate(262 340)">
    <ellipse class="cup" cx="6" cy="-1" rx="20" ry="3.5"/>
    ${steam(2, -20)}
    <path class="cup" d="M-8 -18 h28 l-3 12 a9 6 0 0 1 -9 5 h-4 a9 6 0 0 1 -9 -5 z"/>
    <path class="cup-h" d="M19 -15 a5 5 0 0 1 -1 9"/>
  </g>`);
}

function lagoa(p) {
  const S = 262;
  const rip = [0, 1.3, 2.6].map((d) => `<ellipse class="rip" cx="246" cy="334" rx="16" ry="4" style="animation-delay:${d}s"/>`).join('');
  return svg(`${landscape(p, S, cabin(330, S, true), cabin(330, S, false))}${flies(S)}
  <g class="lily"><path d="M84 336 a16 5 0 1 0 14 -3 l-10 3z"/><path d="M318 368 a18 5.5 0 1 0 16 -3 l-12 3z"/><path d="M300 314 a11 3.5 0 1 0 10 -2 l-7 2z"/></g>
  <circle class="flower" cx="92" cy="333" r="3"/><circle class="flower" cx="326" cy="364" r="3.4"/>
  ${rip}
  <circle class="swim" cx="246" cy="330" r="6.5"/>
  <path class="swim-arm" d="M254 333 q8 -8 16 -2"/>
  <path class="wood" d="M-10 296 h150 v10 h-150z"/>
  <path class="plank" d="M20 296 v10 M50 296 v10 M80 296 v10 M110 296 v10"/>
  <rect class="wood2" x="20" y="306" width="6" height="34"/><rect class="wood2" x="72" y="306" width="6" height="30"/><rect class="wood2" x="124" y="306" width="6" height="26"/>
  <rect class="towel" x="34" y="289" width="42" height="8" rx="3"/><path class="stripe" d="M34 293 h42"/>
  <ellipse class="sandal" cx="96" cy="295" rx="5" ry="2.2"/><ellipse class="sandal" cx="106" cy="294" rx="5" ry="2.2"/>`);
}

// ---------- mais cenas ----------
const fern = (x, y, s = 1, f = false) => `<g class="fern" transform="translate(${x} ${y}) scale(${f ? -s : s} ${s})"><path d="M0 0 C-2 -14 2 -28 12 -38"/><path d="M2 -10 l-9 -4 M3 -16 l-9 -6 M5 -22 l-8 -7 M8 -28 l-6 -7 M3 -12 l8 -6 M5 -18 l8 -8 M8 -25 l7 -7"/></g>`;
const shroom = (x, y, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})"><path class="stem" d="M-3 0 v-10 q3 -2 6 0 v10z"/><path class="cap" d="M-11 -9 a11 9 0 0 1 22 0z"/><circle class="dot" cx="-4" cy="-13" r="1.6"/><circle class="dot" cx="4" cy="-14" r="1.3"/><circle class="dot" cx="0" cy="-10.5" r="1.1"/></g>`;
const lantern = (x, y, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})"><rect class="wood2" x="-1.5" y="-40" width="3" height="40"/><path class="wood2" d="M-1.5 -40 h10 v3 h-10z"/><rect class="wood2" x="4" y="-37" width="9" height="12" rx="1.5"/><rect class="win lamp" x="5.5" y="-35" width="6" height="8" rx="1"/></g>
  <circle class="lamp-glow" cx="${x + 8.5 * s}" cy="${y - 31 * s}" r="${26 * s}" fill="url(#${'{{p}}'}warm)"/>`;
const withP = (str, p) => str.split('{{p}}').join(p);

function fogueira(p) {
  const S = 300;
  const sparks = [[-8, 0], [6, 0.8], [0, 1.6], [10, 2.4], [-12, 3.1]].map(([dx, d]) => `<circle class="spark" cx="${200 + dx}" cy="344" r="1.3" style="animation-delay:${d}s"/>`).join('');
  return svg(`${landscape(p, S, '', '', false)}${flies(S)}
  ${fern(36, 390, 1.3)}${fern(372, 392, 1.2, true)}
  <circle class="fire-glow" cx="200" cy="350" r="120" fill="url(#${p}warm)"/>
  <ellipse class="ground2" cx="200" cy="372" rx="70" ry="10"/>
  <g transform="translate(110 368)"><rect class="bark" x="-22" y="-16" width="44" height="16" rx="3"/><ellipse class="ring" cx="0" cy="-16" rx="22" ry="5"/></g>
  <g transform="translate(300 372)"><rect class="bark" x="-20" y="-14" width="40" height="14" rx="3"/><ellipse class="ring" cx="0" cy="-14" rx="20" ry="4.5"/></g>
  <path class="bark" d="M168 372 l60 -14 l3 8 l-60 14z"/><path class="bark" d="M232 372 l-60 -14 l-3 8 l60 14z"/>
  <g class="fire">${['M188 366 c-12 -8 -12 -26 0 -44 c12 18 12 36 0 44z', 'M212 366 c-12 -8 -12 -26 0 -44 c12 18 12 36 0 44z', 'M200 366 c-14 -10 -14 -32 0 -54 c14 22 14 44 0 54z'].map((d, i) => `<path class="flame" style="animation-delay:${i * 0.3}s" d="${d}"/>`).join('')}</g>
  ${sparks}`, 'clearing');
}
function neve(p) {
  const flakes = Array.from({ length: 26 }, (_, i) => { const r = rnd(500 + i); return `<circle class="flake" cx="${Math.round(r() * W)}" cy="${Math.round(r() * 200)}" r="${(1 + r() * 1.6).toFixed(1)}" style="animation-delay:-${(r() * 9).toFixed(1)}s;animation-duration:${(7 + r() * 6).toFixed(1)}s"/>`; }).join('');
  return svg(`${landscape(p, BASE, cabin(84, BASE, true), cabin(84, BASE, false))}
  <path class="snow" d="M0 330 q60 -8 120 0 t140 -2 t140 2 V410 H0z" opacity=".0"/>
  <path class="snowcap" d="M62 ${BASE - 46} L84 ${BASE - 64} L106 ${BASE - 46} q-22 4 -44 0z"/>
  ${flakes}`, 'snowy');
}
function chuva(p) {
  const drops = Array.from({ length: 34 }, (_, i) => { const r = rnd(900 + i); return `<line class="rain" x1="${Math.round(40 + r() * 320)}" y1="${Math.round(170 + r() * 150)}" x2="${Math.round(36 + r() * 320)}" y2="${Math.round(186 + r() * 150)}" style="animation-delay:-${(r() * 1.2).toFixed(2)}s"/>`; }).join('');
  const beads = [[90, 230], [140, 290], [250, 250], [300, 300], [190, 214], [330, 226]].map(([x, y], i) => `<circle class="bead" cx="${x}" cy="${y}" r="2.4" style="animation-delay:${i * 1.1}s"/>`).join('');
  return svg(`${defs(p, BASE)}
  <clipPath id="${p}glass"><rect x="52" y="194" width="296" height="144"/></clipPath>
  <rect class="wall" width="${W}" height="${H}"/>
  ${planks(0, H)}
  ${view(p + 'w', 52, 194, 296, 144, '0 170 400 200')}
  <g clip-path="url(#${p}glass)"><rect class="rainfog" x="52" y="194" width="296" height="144"/>${drops}${beads}</g>
  <rect class="frame" x="48" y="190" width="304" height="152" rx="3"/>
  <path class="bar" d="M200 190 V342 M48 266 H352"/>
  <rect class="wood" x="34" y="340" width="332" height="12" rx="3"/>
  <path class="blanket" d="M64 352 h96 v26 q-12 8 -24 0 q-12 -8 -24 0 q-12 8 -24 0 q-12 -8 -24 0z"/>
  <g transform="translate(300 340)"><path class="pot" d="M-10 -14 h20 l-3 14 h-14z"/><path class="leaf" d="M0 -14 c-12 -8 -14 -20 -6 -26 c2 8 6 16 6 26 c0 -10 4 -18 9 -22 c5 8 2 18 -9 22z"/></g>
  <g transform="translate(232 340)"><path class="mug" d="M-6 -16 h16 v10 a6 6 0 0 1 -6 6 h-4 a6 6 0 0 1 -6 -6z"/><path class="mug-h" d="M10 -13 a4 4 0 0 1 0 7"/>${steam(0, -18)}</g>`);
}
function barco(p) {
  const S = 280;
  const rip = [0, 1.6].map((d) => `<ellipse class="rip" cx="214" cy="344" rx="40" ry="5" style="animation-delay:${d}s"/>`).join('');
  return svg(`${landscape(p, S, cabin(330, S, true), cabin(330, S, false))}${flies(S)}
  ${rip}
  <g class="bob">
    <path class="canoe" d="M160 336 q54 14 108 0 q-6 10 -18 12 h-72 q-12 -2 -18 -12z"/>
    <path class="canoe-in" d="M168 337 q46 9 92 0"/>
    <circle class="swim" cx="226" cy="320" r="6"/><path class="rower" d="M218 336 q2 -12 8 -12 q6 0 8 12z"/>
    <path class="paddle" d="M240 314 L268 356"/><ellipse class="paddle-b" cx="270" cy="359" rx="3" ry="6" transform="rotate(-34 270 359)"/>
  </g>`, 'dusk');
}
function rede(p) {
  const bulbs = [70, 110, 150, 200, 250, 290, 330].map((x, i) => { const y = 214 + Math.round(18 * Math.sin(Math.PI * (x - 40) / 320)); return `<circle class="win bulb" cx="${x}" cy="${y}" r="3" style="animation-delay:${i * 0.5}s"/>`; }).join('');
  return svg(`${landscape(p, 320, '', '', true)}${flies(320)}
  <path class="wire" d="M40 206 Q200 246 360 206"/>
  ${bulbs}
  <rect class="bark" x="20" y="150" width="22" height="260"/><rect class="bark" x="358" y="150" width="22" height="260"/>
  <path class="moss" d="M20 300 q11 -8 22 0 v12 h-22z M358 270 q11 -8 22 0 v12 h-22z"/>
  <g class="sway"><path class="rope" d="M42 280 L96 312 M358 280 L304 312"/>
  <path class="hammock" d="M90 308 Q200 372 310 308 Q200 352 90 308z"/>
  <path class="stripe2" d="M110 318 Q200 362 290 318"/>
  <rect class="book1" x="186" y="330" width="22" height="7" rx="1.5" transform="rotate(-6 197 333)"/></g>`);
}
function trilha(p) {
  const S = 300;
  return svg(`${landscape(p, S, '', '', false)}${flies(S)}
  <path class="trail" d="M170 410 C190 380 150 360 196 340 C230 326 206 312 214 302 L220 302 C226 314 250 330 214 346 C180 362 236 384 250 410z"/>
  ${withP(lantern(160, 382, 1.2) + lantern(244, 350, 0.9) + lantern(196, 318, 0.6), p)}
  ${shroom(110, 396, 1.1)}${shroom(126, 400, .7)}${shroom(300, 378, .9)}
  ${fern(60, 410, 1.4)}${fern(350, 410, 1.5, true)}${fern(280, 392, .9)}`, 'clearing');
}
function musgo(p) {
  return svg(`${landscape(p, 290, '', '', false)}${flies(290)}
  <g class="blurbg"></g>
  <path class="bark" d="M-10 330 h330 a26 26 0 0 1 0 52 h-330z"/>
  <ellipse class="ring" cx="320" cy="356" rx="18" ry="26"/><ellipse class="ring2" cx="320" cy="356" rx="10" ry="15"/>
  <path class="moss" d="M-10 334 c20 -14 40 -2 60 -10 c22 -8 34 4 56 -4 c24 -8 40 6 62 -2 c20 -8 40 2 60 -6 c18 -6 30 4 44 0 v14 h-282z"/>
  ${shroom(92, 330, 1.3)}${shroom(112, 330, .8)}${shroom(232, 328, 1)}
  ${fern(40, 410, 1.5)}${fern(368, 410, 1.6, true)}
  <path class="moss" d="M0 396 c40 -10 80 4 120 -2 c50 -8 90 6 140 0 c50 -6 90 4 140 -2 v18 h-400z"/>`, 'clearing');
}

export const SCENES = {
  lago: { nome: 'Lago', mood: 'auto', svg: lago },
  varanda: { nome: 'Varanda', mood: 'auto', svg: varanda },
  dentro: { nome: 'Lareira', mood: 'auto', svg: dentro },
  cha: { nome: 'Chá', mood: 'night', svg: cha },
  lagoa: { nome: 'Lagoa', mood: 'auto', svg: lagoa },
  fogueira: { nome: 'Fogueira', mood: 'night', svg: fogueira },
  neve: { nome: 'Inverno', mood: 'auto', svg: neve },
  chuva: { nome: 'Chuva', mood: 'auto', svg: chuva },
  barco: { nome: 'Canoa', mood: 'auto', svg: barco },
  rede: { nome: 'Rede', mood: 'auto', svg: rede },
  trilha: { nome: 'Trilha', mood: 'night', svg: trilha },
  musgo: { nome: 'Musgo', mood: 'auto', svg: musgo },
};
