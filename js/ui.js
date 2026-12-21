// Trade Life screens. All rules live in engine.js; this file only draws and calls it.
import { RULES, BOARD, TOKENS, BUSINESS_OPTIONS, CHALLENGE_MONEY, PORT, RECOVERY, MAINTENANCE_PAYOUT, TWIST_CARDS, EVENT_DRAW } from './content.js?v=20261221c';
import { REFERENCE_CASES, CARD_STATUS } from './cards.js?v=20261221c';
import * as E from './engine.js?v=20261221c';
import * as N from './net.js?v=20261221c';
import { layout, VIEW } from './route.js?v=20261221c';

{
const $ = (id) => document.getElementById(id);
const esc = (v) => String(v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const rm = (n) => 'RM' + Number(n).toLocaleString('en-MY');
const tokenOf = (id) => TOKENS.find((t) => t.id === id);
const SAVE = 'tradelife-save-v1';

// ---------- app state (plain JSON) ----------
let app = { screen: 'home', setup: null, game: null, clock: null, focus: null, mode: 'local', room: null, me: null, remoteLobby: [] };
let host = null, client = null; // live connections, never saved
const isClient = () => app.mode === 'client';
const isHost = () => app.mode === 'host';
const mine = (pid) => !isClient() || (app.me && app.me.pid === pid);

const freshSetup = () => ({ players: [{ name: '', token: 'container' }, { name: '', token: 'tanker' }], time: 45 });

// ---------- drawing: ship token ----------
// Each token is a different type of ship, painted in the player's colour.
// Drawn facing right, waterline at y = 8, about 60 wide.
function shipArt(tokId) {
  const c = tokenOf(tokId).colour, n = '#0b2545', w = '#ffffff';
  const hull = (x0 = -29, x1 = 30, top = 0) => `<path d="M${x0} ${top} H${x1} L${x1 - 7} 12 H${x0 + 4} Z" fill="${c}" stroke="${n}" stroke-width="1.8" stroke-linejoin="round"/><path d="M${x0 + 2} 7 H${x1 - 4}" stroke="${n}" stroke-width="1.2" opacity=".55"/>`;
  const bridge = (x, h = 16) => `<rect x="${x}" y="${-h}" width="9" height="${h}" fill="${w}" stroke="${n}" stroke-width="1.4"/><rect x="${x + 1.5}" y="${-h + 3}" width="6" height="2.6" fill="${n}"/>`;
  switch (tokId) {
    case 'container': return hull() + bridge(-25, 17)
      + [[-14, '#0b2545'], [-5, '#ffffff'], [4, '#8aa4c0'], [13, '#0b2545']].map(([x, f]) => `<rect x="${x}" y="-7" width="8.5" height="7" fill="${f}" stroke="${n}" stroke-width="1"/>`).join('')
      + [[-10, '#8aa4c0'], [-1, '#0b2545'], [8, '#ffffff']].map(([x, f]) => `<rect x="${x}" y="-14" width="8.5" height="7" fill="${f}" stroke="${n}" stroke-width="1"/>`).join('')
      + `<rect x="-22" y="-21" width="3.5" height="5" fill="${c}" stroke="${n}" stroke-width="1"/>`;
    case 'tanker': return hull(-30, 31, 2) + bridge(-26, 15)
      + `<path d="M-15 0 H25" stroke="${n}" stroke-width="2"/><path d="M-12 0 a5 4 0 0 1 10 0 M2 0 a5 4 0 0 1 10 0 M15 0 a4 3 0 0 1 8 0" fill="${w}" stroke="${n}" stroke-width="1.3"/>`
      + `<rect x="-23.5" y="-19" width="3.5" height="5" fill="${c}" stroke="${n}" stroke-width="1"/>`;
    case 'bulk': return hull() + bridge(-25, 16)
      + [-13, -2, 9].map((x) => `<rect x="${x}" y="-4" width="9" height="4" fill="${n}"/><path d="M${x + 10} 0 V-14 L${x + 4} -6" stroke="${n}" stroke-width="1.6" fill="none"/>`).join('');
    case 'reefer': return hull() + `<rect x="-17" y="-12" width="34" height="12" rx="1.5" fill="${w}" stroke="${n}" stroke-width="1.4"/><rect x="-17" y="-5" width="34" height="3" fill="${c}"/>`
      + `<path d="M-6 -8 l3 3 m0 -3 l-3 3 M4 -8 l3 3 m0 -3 l-3 3" stroke="#2f7fe0" stroke-width="1.2"/>` + bridge(-27, 18);
    case 'ferry': return hull(-29, 30, 0) + `<rect x="-22" y="-8" width="44" height="8" fill="${w}" stroke="${n}" stroke-width="1.3"/><rect x="-18" y="-15" width="34" height="7" fill="${w}" stroke="${n}" stroke-width="1.3"/><rect x="-12" y="-21" width="20" height="6" fill="${w}" stroke="${n}" stroke-width="1.3"/>`
      + `<path d="M-19 -4.5 H19 M-15 -11.5 H13" stroke="${n}" stroke-width="2" stroke-dasharray="2.5 2"/><rect x="-22" y="-2" width="44" height="2.2" fill="${c}"/><rect x="0" y="-27" width="4" height="6" fill="${c}" stroke="${n}" stroke-width="1"/>`;
    case 'tug': return `<path d="M-20 0 H22 L17 12 H-17 Z" fill="${c}" stroke="${n}" stroke-width="1.8" stroke-linejoin="round"/><path d="M22 1 q4 5 -2 10" stroke="${n}" stroke-width="3" fill="none"/>`
      + `<rect x="-6" y="-13" width="14" height="13" fill="${w}" stroke="${n}" stroke-width="1.4"/><rect x="-4" y="-10" width="10" height="3" fill="${n}"/><rect x="-14" y="-17" width="5" height="17" fill="${c}" stroke="${n}" stroke-width="1.3"/><rect x="-14" y="-13" width="5" height="2.5" fill="${n}"/>`;
  }
  return hull();
}
function shipIcon(tokId, size = 40) {
  const t = tokenOf(tokId);
  return `<svg viewBox="-34 -34 68 68" width="${size}" height="${size}" aria-hidden="true">
    <circle r="31" fill="#eaf4fd" stroke="${t.colour}" stroke-width="5"/>
    <path d="M-26 14 q6 -3 12 0 t12 0 t12 0 t12 0" stroke="#7cc4f0" stroke-width="2.5" fill="none"/>
    <g transform="translate(0 2) scale(.82)">${shipArt(tokId)}</g>
  </svg>`;
}

// ---------- drawing: board ----------
// A winding route (js/route.js) from START at the top to FINISH at the bottom.
// Every space is a square tile; open sea tiles are plain, activity tiles are coloured.
const ROUTE = layout(BOARD.length);
const T = 66; // tile size
const spaceXY = (n) => ROUTE.spots[n - 1];

const DECK = { Recall: '#2f7fe0', Application: '#ff8a1f', Analysis: '#8f5bd6' };
const STYLE = {
  start:     { fill: '#f2b632', stroke: '#fff', ink: '#0b2545' },
  finish:    { fill: '#f2b632', stroke: '#fff', ink: '#0b2545' },
  challenge: { fill: '#ffffff', stroke: '#9cc8ee', ink: '#0b2545' },
  legal:     { fill: '#ffffff', stroke: '#8f5bd6', ink: '#0b2545' },
  business:  { fill: '#fff1c7', stroke: '#f2b632', ink: '#0b2545' },
  port:      { fill: '#0b2545', stroke: '#ffffff', ink: '#ffffff' },
  twist:     { fill: '#140f2b', stroke: '#f2b632', ink: '#ffd36b' },
  event:     { fill: '#d63b33', stroke: '#ffd2cf', ink: '#ffffff' },
  prep:      { fill: '#d9ecfa', stroke: '#8fc3ea', ink: '#13579a' },
  sea:       { fill: '#f4ead2', stroke: '#d9c597', ink: '#8a6d2f' },
};
const TAG = { event: 'EVENT' }; // twist tiles are already dark navy and gold
const ABBR = { Recall: 'R', Application: 'A', Analysis: 'AN' };

function wrap(text, max) {
  const out = [];
  for (const w of text.split(' ')) {
    const last = out[out.length - 1];
    if (last && (last + ' ' + w).length <= max) out[out.length - 1] = last + ' ' + w; else out.push(w);
  }
  return out;
}

function tileText(s, st, h) {
  const big = s.type === 'start' || s.type === 'finish';
  const lines = big ? [s.label] : wrap(s.label, 11);
  const fs = big ? 17 : 10.5, lh = 11.5;
  const y0 = big ? 12 : 10 - ((lines.length - 1) * lh) / 2 + 3;
  let tag = '';
  if (TAG[s.type]) tag = `<text x="${s.difficulty ? 0 : h - 5}" y="${s.difficulty ? h - 5 : -h + 14}" text-anchor="${s.difficulty ? 'middle' : 'end'}" font-size="8" font-weight="800" fill="${st.ink}" opacity=".9">${TAG[s.type]}</text>`;
  if (s.difficulty) {
    const col = DECK[s.difficulty];
    tag += `<g transform="translate(${h - 14} ${-h + 10})"><rect x="-11" y="-7.5" width="22" height="15" rx="7.5" fill="${col}"/><text y="4" text-anchor="middle" font-size="9.5" font-weight="800" fill="#fff">${ABBR[s.difficulty]}</text></g>`;
  }
  return tag + lines.map((l, i) => `<text x="0" y="${y0 + i * lh}" text-anchor="middle" font-size="${fs}" font-weight="800" fill="${st.ink}">${esc(l)}</text>`).join('');
}

// Small pictures beside the activity spaces.
const ART = {
  ship: `<path d="M-26 2 H26 L20 13 H-21Z" fill="#0b2545"/><rect x="-19" y="-7" width="9" height="9" fill="#e8453c"/><rect x="-9" y="-7" width="9" height="9" fill="#f2b632"/><rect x="1" y="-7" width="9" height="9" fill="#2fb57a"/><rect x="13" y="-14" width="7" height="16" fill="#fff"/><path d="M-30 16 q8 -4 16 0 t16 0 t16 0 t16 0" stroke="#cfe8fa" stroke-width="2.5" fill="none"/>`,
  island: `<ellipse cx="0" cy="12" rx="28" ry="9" fill="#f2d48a"/><ellipse cx="0" cy="14" rx="30" ry="6" fill="none" stroke="#cfe8fa" stroke-width="2" opacity=".7"/><path d="M2 10 Q0 -6 6 -18" stroke="#8a5a2b" stroke-width="4" fill="none"/><path d="M6 -18 q-14 -6 -22 4 M6 -18 q12 -8 22 0 M6 -18 q-4 -12 -14 -14 M6 -18 q8 -10 16 -10" stroke="#2fb57a" stroke-width="5" fill="none" stroke-linecap="round"/>`,
  storm: `<ellipse cx="-8" cy="-8" rx="15" ry="10" fill="#dfe7f1"/><ellipse cx="8" cy="-10" rx="14" ry="11" fill="#eef3f8"/><ellipse cx="0" cy="-3" rx="20" ry="8" fill="#c9d5e4"/><path d="M2 2 L-8 18 H0 L-5 30 L10 10 H2 L8 2Z" fill="#ffd23f" stroke="#c99a3a" stroke-width="1.5" stroke-linejoin="round"/>`,
  scales: `<rect x="-2" y="-18" width="4" height="34" fill="#f2b632"/><rect x="-14" y="14" width="28" height="5" rx="2" fill="#f2b632"/><rect x="-22" y="-16" width="44" height="3.5" rx="1.5" fill="#f2b632"/><path d="M-20 -13 L-27 2 H-13Z M20 -13 L13 2 H27Z" fill="none" stroke="#ffe7a3" stroke-width="1.5"/><path d="M-28 2 a8 4 0 0 0 16 0Z M12 2 a8 4 0 0 0 16 0Z" fill="#f2b632"/>`,
  gavel: `<rect x="-20" y="12" width="34" height="7" rx="2" fill="#8a5a2b"/><g transform="rotate(-35)"><rect x="-3" y="-6" width="6" height="30" rx="2" fill="#b07a45"/><rect x="-13" y="-16" width="26" height="12" rx="3" fill="#8a5a2b"/></g>`,
  crates: `<rect x="-24" y="-2" width="16" height="14" fill="#e8453c"/><rect x="-7" y="-2" width="16" height="14" fill="#1f78c8"/><rect x="10" y="-2" width="16" height="14" fill="#2fb57a"/><rect x="-15" y="-17" width="16" height="14" fill="#f2b632"/><path d="M-26 13 H28" stroke="#0b2545" stroke-width="3"/>`,
  anchor: `<circle cy="-16" r="5" fill="none" stroke="#e6eef7" stroke-width="3.5"/><path d="M0 -11 V18 M-10 -4 H10 M-18 6 Q-16 18 0 18 Q16 18 18 6" stroke="#e6eef7" stroke-width="4" fill="none" stroke-linecap="round"/>`,
  buoy: `<path d="M-10 10 L-6 -14 H6 L10 10Z" fill="#e8453c"/><rect x="-8" y="-4" width="16" height="5" fill="#fff"/><rect x="-2" y="-22" width="4" height="8" fill="#0b2545"/><circle cy="-24" r="3" fill="#ffd23f"/><path d="M-20 14 q7 -4 14 0 t14 0 t14 0" stroke="#cfe8fa" stroke-width="2.5" fill="none"/>`,
  lighthouse: `<ellipse cy="26" rx="26" ry="7" fill="#f2d48a"/><path d="M-9 24 L-5 -18 H5 L9 24Z" fill="#fff"/><path d="M-7 10 H7 L6.4 2 H-6.4Z M-5.6 -6 H5.6 L5.2 -12 H-5.2Z" fill="#e8453c"/><rect x="-7" y="-26" width="14" height="9" rx="2" fill="#0b2545"/><circle cy="-22" r="3" fill="#f2b632"/><path d="M0 -22 L36 -34 L36 -10Z" fill="#ffe08a" opacity=".35"/>`,
  lifering: `<circle r="15" fill="none" stroke="#fff" stroke-width="8"/><circle r="15" fill="none" stroke="#e8453c" stroke-width="8" stroke-dasharray="11.8 11.8"/>`,
};
const CYCLE = ['island', 'ship', 'anchor', 'lifering', 'island', 'buoy'];
// Spaces left without a picture, so the board isn't cluttered (Faris, 19 Dec 2026):
// listed by stop (activity space order), so it still holds when the board length changes.
const NO_DECOR = [11, 13, 15, 16, 28];
function decorFor(s, i) {
  if (NO_DECOR.includes(s.stop)) return null;
  return { port: 'ship', event: 'storm', twist: 'scales', legal: 'gavel', business: 'crates', prep: 'buoy', start: 'lighthouse' }[s.type]
    || (s.type === 'challenge' ? CYCLE[i % CYCLE.length] : null);
}
// Islands in the two loops and pictures in the open water (x, y, size, picture).
const ISLANDS = [{ x: 400, y: 425, r: 95 }, { x: 850, y: 1085, r: 95 }];
const SCENERY = [
  { x: 300, y: 815, k: 1.6, art: 'ship' }, { x: 660, y: 820, k: 1.5, art: 'island' },
  { x: 720, y: 1335, k: 1.7, art: 'ship' }, { x: 1010, y: 1330, k: 1.4, art: 'island' }, { x: 470, y: 1345, k: 1.2, art: 'lifering' }, { x: 575, y: 1080, k: 1.1, art: 'scales' },
];
// Put each picture beside its tile, clear of the route, the islands and other pictures.
const DECOR = (() => {
  const out = [], pts = ROUTE.spots;
  const clear = (x, y, r) => x > 34 && x < VIEW.w - 34 && y > 34 && y < VIEW.h - 34
    && pts.every((p) => Math.hypot(p.x - x, p.y - y) > r) && out.every((d) => Math.hypot(d.x - x, d.y - y) > 66)
    && ISLANDS.every((d) => Math.hypot(d.x - x, d.y - y) > d.r + 30) && SCENERY.every((d) => Math.hypot(d.x - x, d.y - y) > 40 * d.k + 30);
  BOARD.forEach((s, i) => {
    const art = decorFor(s, i); if (!art) return;
    const p = pts[i];
    for (const k of [78, -78, 92, -92, 108, -108]) {
      const x = p.x + p.nx * k, y = p.y + p.ny * k;
      if (clear(x, y, 62)) { out.push({ x, y, art }); return; }
    }
  });
  return out;
})();

const MOVER_OFF = [4, 22];
function shipToken(p, x, y, left, current, id) {
  const col = tokenOf(p.token).colour;
  const ring = current ? `<ellipse cy="3" rx="27" ry="17" fill="#f2b632" opacity=".45"/>` : '';
  const tag = `<g class="ptag" transform="translate(${left ? -21 : 21} -18)"><circle r="8.5" fill="${col}" stroke="#0b2545" stroke-width="1.8"/><text y="3.6" text-anchor="middle" font-size="10" font-weight="800" fill="${p.token === 'tug' || p.token === 'tanker' ? '#0b2545' : '#fff'}">${esc(p.name.trim()[0].toUpperCase())}</text></g>`;
  const wake = `<path d="M-26 11 q6 -3 12 0 t12 0 t12 0 t12 0" stroke="#ffffff" stroke-width="2.4" fill="none" opacity=".8"/>`;
  return `<g${id ? ` id="${id}"` : ''} transform="translate(${x.toFixed(1)} ${y.toFixed(1)})">${ring}<g class="bob"><g class="hull" transform="scale(${left ? -0.62 : 0.62} 0.62)">${shipArt(p.token)}${wake}</g></g>${tag}</g>`;
}

function boardSVG(game, opts = {}) {
  const players = game ? game.players : [];
  const tiles = BOARD.map((s) => {
    const { x, y } = spaceXY(s.n);
    const st = STYLE[s.type];
    const big = s.type === 'start' || s.type === 'finish';
    const h = big ? 42 : T / 2;
    const a = `class="sp" data-n="${s.n}" transform="translate(${x.toFixed(1)} ${y.toFixed(1)})" tabindex="${opts.static ? -1 : 0}" role="button" aria-label="Space ${s.n}: ${esc(s.label)}" style="cursor:pointer"`;
    const shadow = `<rect x="${-h}" y="${-h}" width="${2 * h}" height="${2 * h}" rx="11" fill="#06162b" opacity=".3" transform="translate(3 4)"/>`;
    if (s.type === 'sea') return `<g ${a}>${shadow}<rect x="${-h}" y="${-h}" width="${2 * h}" height="${2 * h}" rx="11" fill="${st.fill}" stroke="${st.stroke}" stroke-width="2.5"/><text y="7" text-anchor="middle" font-size="19" font-weight="800" fill="${st.ink}">${s.n}</text></g>`;
    const dash = s.type === 'prep' ? ' stroke-dasharray="6 5"' : '';
    return `<g ${a}>${shadow}
      <rect x="${-h}" y="${-h}" width="${2 * h}" height="${2 * h}" rx="11" fill="${st.fill}" stroke="${s.difficulty ? DECK[s.difficulty] : st.stroke}" stroke-width="3.5"${dash}/>
      <text x="${-h + 6}" y="${-h + 15}" font-size="${big ? 14 : 12.5}" font-weight="800" fill="${st.ink}">${s.n}</text>
      ${tileText(s, st, h)}
    </g>`;
  }).join('');

  // tokens: group by space, fan out around the tile
  const bySpace = {};
  const shown = (p) => (game ? shownPos(p) : p.pos);
  // the ship that is gliding right now is drawn on its own (id "mover") so it can move smoothly
  const gliding = game && animating() && anim.kind === 'move' && anim.phase === 'hop' ? anim.r.player : null;
  players.filter((p) => !p.bankrupt && p.id !== gliding).forEach((p) => (bySpace[shown(p)] = bySpace[shown(p)] || []).push(p));
  const offs = [[-19, -22], [19, -22], [-19, 22], [19, 22], [-19, 0], [19, 0]];
  const cur = game && game.phase === 'play' ? E.currentPlayer(game) : null;
  const toks = Object.entries(bySpace).map(([n, ps]) => {
    const { x, y } = spaceXY(+n);
    return ps.map((p, i) => {
      const big = BOARD[+n - 1].type === 'start' || BOARD[+n - 1].type === 'finish' ? 1.3 : 1;
      const [ox, oy] = ps.length === 1 ? [4 * big, 22 * big] : offs[i].map((v) => v * big);
      // face the way the route goes from this space
      const nxt = spaceXY(Math.min(BOARD.length, +n + 1)), prv = spaceXY(Math.max(1, +n - 1));
      const left = (+n < BOARD.length ? nxt.x - x : x - prv.x) < -1;
      return shipToken(p, x + ox, y + oy, left, cur && cur.id === p.id);
    }).join('');
  }).join('') + (gliding ? (() => {
    const p = players.find((q) => q.id === gliding), { x, y } = spaceXY(anim.r.from);
    return shipToken(p, x + 4, y + 22, false, true, 'mover');
  })() : '');

  const waves = Array.from({ length: 26 }, (_, i) => {
    const y = 30 + i * 62, x = (i * 389) % 1080;
    return `<path d="M${x} ${y} q12 -8 24 0 t24 0 t24 0" fill="none" stroke="#9fd3f5" stroke-width="3" opacity=".3"/>`;
  }).join('');
  const scenery = SCENERY.map((d) => `<g transform="translate(${d.x} ${d.y}) scale(${d.k})">${ART[d.art]}</g>`).join('');
  const decor = DECOR.map((d) => `<g transform="translate(${d.x.toFixed(1)} ${d.y.toFixed(1)})">${ART[d.art]}</g>`).join('');
  const { w: W, h: H } = VIEW;
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Trade Life board: a winding sea route of ${BOARD.length} spaces from START at the top to FINISH at the bottom">
  <rect width="${W}" height="${H}" fill="#1a6dbb"/>
  ${waves}
  <!-- islands inside the two loops -->
  <g transform="translate(400 425)"><ellipse rx="78" ry="58" fill="#f2d48a"/><ellipse rx="62" ry="44" fill="#5cbf6f"/><g transform="translate(-14 -4) scale(1.3)">${ART.island}</g></g>
  <g transform="translate(850 1085)"><ellipse rx="76" ry="56" fill="#f2d48a"/><ellipse rx="60" ry="42" fill="#5cbf6f"/><g transform="translate(-6 -10) scale(1.4)">${ART.lighthouse}</g></g>
  <!-- harbour by FINISH -->
  <g transform="translate(${W - 240} ${H - 34})"><rect width="240" height="34" fill="#5b6b80"/><rect width="240" height="5" fill="#f2b632"/></g>
  ${scenery}
  ${decor}
  <!-- the shipping route -->
  <path d="${ROUTE.d}" fill="none" stroke="#0b2545" stroke-width="30" stroke-linecap="round" stroke-linejoin="round" opacity=".45"/>
  <path d="${ROUTE.d}" fill="none" stroke="#f6dfa4" stroke-width="18" stroke-linecap="round" stroke-linejoin="round"/>
  ${tiles}
  ${toks}
  </svg>`;
}

// ---------- drawing: spinning wheel ----------
const WHEEL_COLS = ['#e8453c', '#f2b632', '#2fb57a', '#2f7fe0', '#8f5bd6', '#ff8a1f', '#13a3a3', '#d64f8f', '#1f9d63', '#0b2545'];
function wheelSVG(rotId = 'wheelRot') {
  const n = RULES.spinMax, R = 96, seg = 360 / n;
  const pt = (deg, r) => { const a = (deg - 90) * Math.PI / 180; return [(r * Math.cos(a)).toFixed(2), (r * Math.sin(a)).toFixed(2)]; };
  let slices = '';
  for (let i = 0; i < n; i++) {
    const [x1, y1] = pt(i * seg, R), [x2, y2] = pt((i + 1) * seg, R), [tx, ty] = pt((i + .5) * seg, R * .68);
    const ink = WHEEL_COLS[i % WHEEL_COLS.length] === '#f2b632' ? '#0b2545' : '#fff';
    slices += `<path d="M0 0 L${x1} ${y1} A${R} ${R} 0 0 1 ${x2} ${y2}Z" fill="${WHEEL_COLS[i % WHEEL_COLS.length]}" stroke="#fff" stroke-width="2"/>
      <text x="${tx}" y="${ty}" transform="rotate(${(i + .5) * seg} ${tx} ${ty})" text-anchor="middle" dominant-baseline="central" font-size="24" font-weight="800" fill="${ink}">${i + 1}</text>`;
  }
  return `<svg viewBox="-110 -118 220 228" width="210" height="218" aria-hidden="true">
    <circle r="104" fill="#0b2545" stroke="#f2b632" stroke-width="5"/>
    <g id="${rotId}" class="wheelrot">${slices}</g>
    <circle r="16" fill="#f2b632" stroke="#0b2545" stroke-width="4"/>
    <path d="M-13 -116 L13 -116 L0 -88Z" fill="#fff" stroke="#0b2545" stroke-width="3" stroke-linejoin="round"/>
  </svg>`;
}
const SPIN_MS = 3200, POP_MS = 1500, HOP_MS = 340, ZOOM_IN = 650, ZOOM_OUT = 750, ZOOM = 2.4;
const reduceMotion = () => !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);

// ---------- sound effects (made in the browser, no sound files) ----------
let actx = null;
function audio() {
  if (app.sound === false) return null;
  try { actx = actx || new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return null; }
  if (actx.state === 'suspended') actx.resume();
  return actx;
}
function tone(freq, dur, { type = 'sine', vol = 0.15, at = 0, to = null } = {}) {
  const c = audio(); if (!c) return;
  const t = c.currentTime + at, o = c.createOscillator(), g = c.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(c.destination); o.start(t); o.stop(t + dur + 0.02);
}
const SFX = {
  tick: () => tone(1500, 0.03, { type: 'square', vol: 0.04 }),
  pop: () => { tone(523, 0.14, { type: 'triangle', vol: 0.2 }); tone(659, 0.14, { type: 'triangle', vol: 0.2, at: 0.1 }); tone(784, 0.28, { type: 'triangle', vol: 0.2, at: 0.2 }); },
  card: () => { tone(880, 0.12, { type: 'triangle', vol: 0.15 }); tone(1320, 0.3, { type: 'triangle', vol: 0.13, at: 0.09 }); },
  event: () => { tone(220, 0.18, { type: 'sawtooth', vol: 0.09 }); tone(330, 0.18, { type: 'sawtooth', vol: 0.09, at: 0.2 }); tone(220, 0.25, { type: 'sawtooth', vol: 0.09, at: 0.4 }); },
  twist: () => { tone(392, 0.2, { type: 'triangle', vol: 0.18 }); tone(311, 0.2, { type: 'triangle', vol: 0.18, at: 0.18 }); tone(262, 0.4, { type: 'triangle', vol: 0.18, at: 0.36 }); },
  lose: () => { tone(330, 0.16, { type: 'triangle', vol: 0.18 }); tone(220, 0.32, { type: 'triangle', vol: 0.18, at: 0.14, to: 160 }); },
  coin: () => { tone(988, 0.08, { type: 'square', vol: 0.06 }); tone(1319, 0.25, { type: 'square', vol: 0.06, at: 0.08 }); },
};
const play = (name) => { try { SFX[name] && SFX[name](); } catch (e) { /* sound is optional */ } };
// Browsers only allow sound after the person has clicked or tapped once.
document.addEventListener('pointerdown', () => audio(), { once: true });

// ---------- spin, pop-up and hop animation ----------
// anim is screen-only state (never saved or sent): the wheel turns, a pop-up names the number,
// then the token hops one space at a time. Cards wait until it ends.
let anim = null, animTimer = null, goTimer = null;
const animating = () => !!(anim && Date.now() < anim.end);
const spinning = animating;
function setWheel(animate, rotId = 'wheelRot', rot = app.wheelRot) {
  const g = $(rotId); if (!g) return;
  g.style.transition = animate ? `transform ${SPIN_MS}ms cubic-bezier(.12,.7,.15,1)` : 'none';
  g.style.transform = `rotate(${rot || 0}deg)`;
}
function startAnim(kind, r) {
  const reduce = reduceMotion();
  const seg = 360 / RULES.spinMax;
  const key = kind === 'order' ? 'orderRot' : 'wheelRot';
  const cur = app[key] || 0;
  const turns = reduce ? 0 : 360 * 5;
  app[key] = Math.ceil(cur / 360) * 360 + turns + (360 - (r.value - 0.5) * seg) % 360;
  const spin = reduce ? 200 : SPIN_MS, pop = reduce ? 900 : POP_MS, hop = reduce ? 0 : HOP_MS;
  const hops = kind === 'move' && !reduce ? Math.max(0, r.to - r.from) : 0;
  const zin = hops ? ZOOM_IN : 0, zout = hops ? ZOOM_OUT : 0;
  const who = app.game.players.find((x) => x.id === r.player);
  anim = { kind, r, who, t0: Date.now(), spin, pop, hop, hops, step: reduce && kind === 'move' ? r.to - r.from : -1, seg: 0, turns, phase: 'spin' };
  anim.hopStart = spin + pop + zin;
  anim.outAt = anim.hopStart + hops * hop + (hops ? 120 : 0);
  anim.end = anim.t0 + anim.outAt + zout;
  setWheel(!reduce, kind === 'order' ? 'wheelRot2' : 'wheelRot', app[key]);
  clearInterval(animTimer);
  animTimer = setInterval(animTick, 40);
}
function animTick() {
  const a = anim; if (!a) return clearInterval(animTimer);
  const t = Date.now() - a.t0;
  if (t < a.spin) {
    // tick once per number passing the pointer (the wheel slows down like the CSS curve)
    const p = 1 - Math.pow(1 - t / a.spin, 3);
    const passed = Math.floor((a.turns + 180) * p / (360 / RULES.spinMax));
    if (passed !== a.seg) { a.seg = passed; play('tick'); }
    return;
  }
  if (a.phase === 'spin') { a.phase = 'pop'; showPop(a); play('pop'); }
  if (t < a.spin + a.pop) return;
  if (a.phase === 'pop') { a.phase = 'zoom'; hidePop(); if (a.hops) zoomTo(a.r.from); }
  if (a.hops && t >= a.hopStart && a.phase === 'zoom') {
    a.phase = 'hop'; a.step = 0;
    if (app.screen === 'play') renderPlay();
    requestAnimationFrame(glide);
  }
  if (t >= a.outAt && a.phase !== 'out') { a.phase = 'out'; a.step = a.hops; if (app.screen === 'play') renderPlay(); zoomTo(null); }
  if (Date.now() >= a.end) { clearInterval(animTimer); hidePop(); render(); save(); }
}
function showPop(a) {
  const el = $('pop'); if (!el) return;
  el.innerHTML = `<div class="popin">${shipIcon(a.who.token, 64)}<p><b>${esc(a.who.name)}</b> spun a</p><div class="popnum">${a.r.value}!</div></div>`;
  el.classList.remove('hidden');
}
// Camera: zoom the board in on a space and keep it in the middle of what the player can see;
// zoomTo(null) zooms back out.
// The gliding ship: one smooth, silent movement along the route; the camera follows it.
function glide() {
  const a = anim; if (!a || a.phase !== 'hop' || app.screen !== 'play') return;
  const total = a.outAt - 120 - a.hopStart;
  const u = Math.min(1, Math.max(0, (Date.now() - a.t0 - a.hopStart) / total));
  const e = u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2; // ease in and out
  const f = a.r.from + e * a.hops, i = Math.min(Math.floor(f), BOARD.length - 1), fr = f - i;
  const p0 = spaceXY(i), p1 = spaceXY(Math.min(BOARD.length, i + 1));
  const x = p0.x + (p1.x - p0.x) * fr, y = p0.y + (p1.y - p0.y) * fr;
  a.step = Math.round(f - a.r.from);
  const m = $('mover');
  if (m) {
    m.setAttribute('transform', `translate(${(x + MOVER_OFF[0]).toFixed(1)} ${(y + MOVER_OFF[1]).toFixed(1)})`);
    const left = p1.x - p0.x < -1;
    m.querySelector('.hull')?.setAttribute('transform', `scale(${left ? -0.62 : 0.62} 0.62)`);
    m.querySelector('.ptag')?.setAttribute('transform', `translate(${left ? -21 : 21} -18)`);
  }
  zoomXY(x, y, 0);
  if (u < 1) requestAnimationFrame(glide);
}
function zoomTo(n) {
  if (n == null) return zoomXY(null);
  const { x, y } = spaceXY(n);
  zoomXY(x, y, ZOOM_IN);
}
function zoomXY(x, y, ms) {
  const z = $('board'), wrap = $('boardWrap'); if (!z || !wrap) return;
  if (x == null || app.screen !== 'play') { z.style.transition = `transform ${ZOOM_OUT}ms ease-in-out`; z.style.transform = ''; wrap.classList.remove('zooming'); return; }
  const svg = z.querySelector('svg'); if (!svg) return;
  const k = Math.max(z.offsetWidth, 620) / VIEW.w; // layout width, unaffected by the zoom itself
  const box = wrap.getBoundingClientRect();
  const top = Math.max(0, -box.top), bottom = Math.min(box.height, window.innerHeight - box.top);
  const cx = wrap.scrollLeft + wrap.clientWidth / 2, cy = bottom > top ? (top + bottom) / 2 : box.height / 2;
  z.style.transition = ms ? `transform ${ms}ms ease-in-out` : 'none';
  z.style.transformOrigin = '0 0';
  // keep the zoomed board covering the whole frame (no empty edges)
  const clamp = (v, lo) => Math.min(0, Math.max(lo, v));
  const tx = clamp(cx - x * k * ZOOM, wrap.scrollLeft + wrap.clientWidth - VIEW.w * k * ZOOM);
  const ty = clamp(cy - y * k * ZOOM, box.height - VIEW.h * k * ZOOM);
  z.style.transform = `translate(${tx}px, ${ty}px) scale(${ZOOM})`;
  wrap.classList.add('zooming');
}
function hidePop() { $('pop')?.classList.add('hidden'); }
// Where to draw a player's token while their move is being shown.
function shownPos(p) {
  if (!animating() || anim.kind !== 'move' || anim.r.player !== p.id) return p.pos;
  return anim.r.from + Math.max(0, anim.step);
}
// Change screen once the current animation has finished (e.g. the last spin decides the order).
function goAfterAnim(name) {
  render(); save();
  if (!animating()) { show(name); return; }
  clearTimeout(goTimer);
  goTimer = setTimeout(() => { if (app.screen !== name) show(name); }, anim.end - Date.now() + 700);
}

// ---------- How to play (simplified rules, built from the game's own values) ----------
function rulesHTML() {
  const m = CHALLENGE_MONEY, ins = BUSINESS_OPTIONS.find((o) => o.id === 'insurance'), mt = BUSINESS_OPTIONS.find((o) => o.id === 'maintenance');
  const chip = (t, c, ink = '#fff') => `<span class="rchip" style="background:${c};color:${ink}">${t}</span>`;
  return `<button class="ghost rclose" id="rulesClose" aria-label="Close the rules">Close</button>
  <h2 id="rulesTitle">How to play Trade Life</h2>
  <p class="rlead">You run a shipping company. Sail from START to FINISH, answer shipping-law questions and finish with the most money.</p>
  <div class="rgrid">
    <section><h3>1. Your goal</h3><ul>
      <li>Everyone starts with <b>${rm(RULES.startCapital)}</b>.</li>
      <li>Reach <b>FINISH (space ${RULES.boardSize})</b> for a bonus of <b>${rm(RULES.finishReward)}</b>.</li>
      <li>Companies that finish beat companies that don't. Then the most money wins.</li></ul></section>
    <section><h3>2. Your turn</h3><ul>
      <li>Tap <b>Spin</b>. The wheel gives a number from 1 to ${RULES.spinMax}.</li>
      <li>Your ship sails that many spaces. Do what the space says.</li>
      <li>Answer questions out loud within 60 seconds. The <b>Game Master</b> decides if you are right.</li></ul></section>
    <section class="wide"><h3>3. The spaces</h3><ul class="rspaces">
      <li>${chip('Open sea', '#f4ead2', '#8a6d2f')} Nothing happens.</li>
      <li>${chip('R', DECK.Recall)} Recall question: right <b>+${rm(m.Recall.correct)}</b>, wrong <b>\u2212${rm(m.Recall.wrong)}</b>.</li>
      <li>${chip('A', DECK.Application)} Application question: right <b>+${rm(m.Application.correct)}</b>, wrong <b>\u2212${rm(m.Application.wrong)}</b>.</li>
      <li>${chip('AN', DECK.Analysis)} Analysis question: right <b>+${rm(m.Analysis.correct)}</b>, wrong <b>\u2212${rm(m.Analysis.wrong)}</b>.</li>
      <li>${chip('Port', '#0b2545')} Pay ${rm(PORT.fee)}, then answer a Recall question. Right earns ${rm(PORT.reward)}.</li>
      <li>${chip('Business', '#fff1c7', '#0b2545')} Pick one: Vessel Maintenance (pay ${rm(mt.cost)}, then answer a Ship Inspection question: right earns ${rm(MAINTENANCE_PAYOUT)}), Cargo Insurance (pay ${rm(ins.cost)}, cancels one Cargo Damage penalty) or Save Capital.</li>
      <li>${chip('Event', '#d63b33')} Draw a red card: good luck, bad luck, miss a turn, move back or answer a question.</li>
      <li>${chip('Twist', '#140f2b', '#ffd36b')} Answer an Analysis question, then a twist card: everyone answers, or you challenge an opponent.</li>
    </ul></section>
    <section><h3>4. Running out of money</h3><ul>
      <li>Money drops below ${rm(RECOVERY.threshold)}? You get <b>one rescue</b> per game: answer an Analysis question, right gives ${rm(RECOVERY.reward)}.</li>
      <li>Still can't pay? You are <b>bankrupt</b> and out.</li>
      <li>If only one company is left, it wins.</li></ul></section>
    <section><h3>5. The end</h3><ul>
      <li>The game ends when everyone has finished, or when time runs out (the round is completed first).</li>
      <li>A tie is settled with one more Analysis question.</li></ul></section>
  </div>
  <p class="rnote">Playing online? The Game Master hosts the room and reads out the code. Everyone else taps <b>Join a game</b> on their phone.</p>
  <button class="gold" id="rulesOk">Got it, let's sail</button>`;
}
function openRules() { $('rulesBox').innerHTML = rulesHTML(); $('rules').classList.remove('hidden'); $('rulesOk').focus(); }
function closeRules() { $('rules').classList.add('hidden'); }

// ---------- money pop-ups ----------
// Every change of money in the ledger gets a short pop-up: "Ocean Star lost RM1,000!"
function moneyPops() {
  const g = app.game; if (!g || !g.ledger) return;
  const top = g.ledger.length ? g.ledger[g.ledger.length - 1].seq : 0;
  if (app.moneySeen == null || app.moneySeen > top) { app.moneySeen = top; return; }
  const fresh = g.ledger.filter((l) => l.seq > app.moneySeen && l.amount !== 0);
  app.moneySeen = top;
  fresh.slice(-4).forEach((l, i) => setTimeout(() => toast(l), i * 450));
}
function toast(l) {
  const who = app.game.players.find((x) => x.id === l.player); if (!who) return;
  const up = l.amount > 0;
  const el = document.createElement('div');
  el.className = 'toast ' + (up ? 'up' : 'down');
  el.innerHTML = `${shipIcon(who.token, 34)}<div><b>${esc(who.name)} ${up ? 'received' : 'lost'} ${rm(Math.abs(l.amount))}!</b><span>${esc(l.reason)}</span></div>`;
  $('toasts').appendChild(el);
  play(up ? 'coin' : 'lose');
  setTimeout(() => el.classList.add('out'), 2600);
  setTimeout(() => el.remove(), 3100);
}

// ---------- screens ----------
function show(name) {
  app.screen = name;
  document.querySelectorAll('.screen').forEach((s) => s.classList.toggle('on', s.id === name));
  render();
  save();
  window.scrollTo(0, 0);
}

function render() {
  if (app.screen === 'home') renderHome();
  if (app.screen === 'setup') renderSetup();
  if (app.screen === 'order') renderOrder();
  if (app.screen === 'play') renderPlay();
  if (app.screen === 'over') renderOver();
  if (app.screen === 'lobby') renderLobby();
  if (app.screen === 'join') renderJoin();
  renderNetBits();
}

function renderHome() {
  $('heroArt').innerHTML = boardSVG(null, { static: true });
  $('resumeBtn').classList.toggle('hidden', !(app.mode === 'local' && app.game && app.game.phase !== 'over'));
}

// setup
function renderSetup() {
  const s = app.setup;
  const taken = (i) => s.players.filter((_, j) => j !== i).map((p) => p.token);
  $('prows').innerHTML = s.players.map((p, i) => `
    <div class="prow">
      <div class="num">${i + 1}</div>
      <div class="top"><input id="pname${i}" data-i="${i}" maxlength="24" placeholder="Company or player name" aria-label="Player ${i + 1} name" value="${esc(p.name)}">
        ${s.players.length > RULES.minPlayers ? `<button class="rm" data-rm="${i}" aria-label="Remove player ${i + 1}">Remove</button>` : ''}</div>
      <div class="toks" role="group" aria-label="Player ${i + 1} token">
        ${TOKENS.map((t) => `<button class="tok" data-i="${i}" data-tok="${t.id}" aria-pressed="${p.token === t.id}" ${taken(i).includes(t.id) ? 'disabled' : ''}>${shipIcon(t.id, 32)}${esc(t.name)}</button>`).join('')}
      </div>
    </div>`).join('');
  $('addP').disabled = s.players.length >= RULES.maxPlayers;
  $('timeSel').innerHTML = RULES.timeLimits.map((m) => `<option value="${m}" ${m === s.time ? 'selected' : ''}>${m} minutes</option>`).join('');
}

// order
const SHUFFLE_MIX_MS = 1800; // cards shuffling
const SHUFFLE_MS = 2600; // order reveal before the board opens
function renderOrder() {
  const g = app.game, sh = g.orderShuffle;
  const ord = (k) => ['1st', '2nd', '3rd', '4th', '5th', '6th'][k];
  if (g.phase === 'order' || !sh) {
    // One-tap random order (Faris, 21 Dec 2026)
    const can = !isClient();
    $('orderLead').textContent = can ? 'Tap the button to put every player in a random order. 1st goes first.' : 'Waiting for the Game Master to decide the order.';
    $('ocards').innerHTML = g.players.map((p) => `<div class="ocard">${shipIcon(p.token, 56)}<b>${esc(p.name)}${isClient() && app.me.pid === p.id ? ' <span class="mine">(you)</span>' : ''}</b><div class="face">?</div></div>`).join('')
      + (can ? `<div class="oshufwrap"><button class="gold big" id="shuffleBtn">Decide the order</button></div>` : '');
    return;
  }
  if (sh.id !== app.orderShuffled) {
    // Shuffle first (cards fly around face down), then deal them out in the new order.
    app.orderShuffled = sh.id;
    const r = reduceMotion(), mix = r ? 0 : SHUFFLE_MIX_MS;
    app.shuffleUntil = Date.now() + mix;
    anim = { kind: 'shuffle', t0: Date.now(), end: Date.now() + mix + (r ? 900 : SHUFFLE_MS) };
    if (mix) { for (let k = 0; k < mix / 110; k++) setTimeout(() => play('tick'), k * 110); setTimeout(() => { if (app.screen === 'order') renderOrder(); }, mix); }
    sh.order.forEach((_, i) => setTimeout(() => play('pop'), mix + 250 + i * (r ? 0 : 280)));
  }
  if (Date.now() < (app.shuffleUntil || 0)) {
    $('orderLead').textContent = 'Shuffling\u2026';
    $('ocards').innerHTML = g.players.map((p, i) => {
      const a = ((i * 137) % 5 - 2) * 50, b = ((i * 89) % 3 - 1) * 70;
      return `<div class="ocard shuf" style="--a:${a}px;--b:${b}px;--i:${i}">${shipIcon(p.token, 56)}<b>${esc(p.name)}</b><div class="face">?</div></div>`; }).join('');
    return;
  }
  $('orderLead').textContent = 'The order is set. 1st sails first!';
  $('ocards').innerHTML = sh.order.map((id, i) => { const p = g.players.find((x) => x.id === id);
    return `<div class="ocard reveal${i === 0 ? ' first' : ''}" style="--i:${i}">${shipIcon(p.token, 56)}<b>${esc(p.name)}${isClient() && app.me.pid === p.id ? ' <span class="mine">(you)</span>' : ''}</b><div class="face">${ord(i)}</div></div>`; }).join('');
}

// play

function timeLeft() {
  if (!app.clock) return null;
  return Math.max(0, app.clock.limitMs - (Date.now() - app.clock.startedAt));
}

function renderChips() {
  const g = app.game;
  const left = timeLeft();
  const mm = left == null ? '' : `${Math.floor(left / 60000)}:${String(Math.floor(left / 1000) % 60).padStart(2, '0')}`;
  $('chips').innerHTML = `<span class="chip">Round ${g.round}</span>` +
    (g.timeUp ? `<span class="chip warn">Time up: final round</span>` : left != null ? `<span class="chip">${mm} left</span>` : '');
}

function renderPlay() {
  const g = app.game;
  const last = g.lastRoll;
  // A new spin (here or from the Game Master's screen): turn the wheel, and hold the token
  // and any card until the wheel stops.
  if (!$('wheelBox')) {
    $('turnCard').innerHTML = `<div id="turnHead"></div><div class="wheelbox" id="wheelBox">${wheelSVG()}</div>
      <button class="gold spinbtn" id="rollBtn">Spin</button><p class="msg" id="turnMsg" aria-live="polite"></p>`;
    setWheel(false);
  }
  if (last && last.id !== app.spun) { app.spun = last.id; startAnim('move', last); }
  const spin = animating() && anim.kind === 'move' && last;
  $('board').innerHTML = boardSVG(g);
  renderChips();
  const p = spin ? g.players.find((x) => x.id === last.player) : E.currentPlayer(g) || (last && g.players.find((x) => x.id === last.player)) || g.players[0];
  const whose = isClient() ? (mine(p.id) ? 'Your turn' : `${esc(p.name)}\u2019s turn`) : 'Your turn';
  $('turnHead').innerHTML = `<div class="who">${shipIcon(p.token, 52)}<div><b>${esc(p.name)}</b><span>${whose} · space ${shownPos(p)} of ${RULES.boardSize}</span></div></div>`;
  const btn = $('rollBtn');
  btn.disabled = !!(spin || g.pending || !mine(p.id) || g.phase !== 'play');
  btn.textContent = 'Spin';
  btn.setAttribute('aria-label', isHost() || !isClient() ? `Spin for ${p.name}` : 'Spin');
  $('turnMsg').textContent = spin ? (anim.phase === 'hop' ? `${p.name} sails ${last.value} spaces\u2026` : `${p.name} is spinning\u2026`) : !mine(p.id) ? `Waiting for ${p.name} to spin.` : last ? lastMoveText(g) : 'Spin the wheel to set sail from START.';
  $('plist').innerHTML = g.order.map((id) => {
    const q = g.players.find((x) => x.id === id);
    const st = q.bankrupt ? 'Bankrupt' : q.finished && !(spin && q.id === last.player) ? 'Finished' : `Space ${shownPos(q)}`;
    const extra = [q.insurance ? `Insurance ×${q.insurance}` : '', q.missTurns ? 'Misses next turn' : ''].filter(Boolean).join(' · ');
    return `<li class="${q.id === p.id ? 'now' : ''}">${shipIcon(q.token, 36)}<div><div class="nm">${esc(q.name)}${isClient() && app.me.pid === q.id ? ' <span class="mine">(you)</span>' : ''}</div><div class="st">${st}${extra ? ' · ' + extra : ''}</div></div><div class="cap">${rm(q.capital)}</div></li>`;
  }).join('');
  $('log').innerHTML = g.log.slice().reverse().map((l) => `<li>${esc(l.text)}</li>`).join('');
  $('ledger').innerHTML = g.ledger.slice().reverse().map((l) => {
    const who = g.players.find((x) => x.id === l.player);
    const up = l.amount >= 0;
    return `<li><span>${esc(who.name)} · ${esc(l.reason)}</span><span class="amt ${up ? 'up' : 'down'}">${up ? '+' : '−'}${rm(Math.abs(l.amount))}</span><span class="bal">${rm(l.balance)}</span></li>`;
  }).join('');
  renderModal();
  if (!animating()) moneyPops();
  if (app.focus) showSpace(app.focus);
}

function lastMoveText(g) {
  const r = g.lastRoll, who = g.players.find((x) => x.id === r.player);
  return `${who.name} spun ${r.value}: space ${r.from} to ${r.to} (${BOARD[r.to - 1].label}).`;
}

function spaceHelp(s) {
  switch (s.type) {
    case 'start': return 'Every company starts here with RM10,000.';
    case 'finish': return 'Reaching FINISH pays RM3,000 once. No exact roll is needed. Finished players take no more normal turns.';
    case 'challenge': case 'legal': {
      const m = CHALLENGE_MONEY[s.difficulty];
      const topic = s.topic === 'Any' ? 'any topic' : s.topic;
      let t = `Draw a ${s.difficulty} card on ${topic}. Correct +${rm(m.correct)}, wrong \u2212${rm(m.wrong)}.`;
      return t;
    }
    case 'business': return 'Choose one: Vessel Maintenance (pay RM1,000), Cargo Insurance (pay RM1,500) or Save Capital.';
    case 'port': return `Pay a ${rm(PORT.fee)} port fee, then answer one Recall question: correct earns ${rm(PORT.reward)}, wrong earns nothing.`;
    case 'event': return EVENT_DRAW === 'named' && s.event ? `Event space: draw Event Card ${s.event}.` : 'Event space: draw a random Event Card from the red deck of 10 and do what it says.';
    case 'twist': {
      const m = CHALLENGE_MONEY[s.difficulty];
      const topic = s.topic === 'Any' ? 'any topic' : s.topic;
      const tc = TWIST_CARDS[s.twist];
      return `Landing here only: answer a ${s.difficulty} card on ${topic} (correct +${rm(m.correct)}, wrong \u2212${rm(m.wrong)}), then the ${tc.title} Twist Card activates: ${tc.rules.join(' ')}`;
    }
    case 'prep': return 'Final Delivery Preparation: no question and no money.';
    case 'sea': return 'Open sea: nothing happens here.';
  }
  return '';
}
function showSpace(n) {
  const s = BOARD[n - 1];
  app.focus = n;
  $('spaceInfo').innerHTML = `<b>Space ${n}: ${esc(s.label)}.</b> ${esc(spaceHelp(s))}`;
}

function cardBlock(cardId, revealed) {
  const c = E.cardById(cardId);
  const auth = c.authority;
  const cases = auth.cases.map((k) => `<li>${esc(REFERENCE_CASES[k])}</li>`).join('');
  return `<div class="qcard" style="--deck:${DECK[c.difficulty]}">
    <div class="qhead"><span>${esc(c.difficulty)} card ${esc(c.id)}</span><span>${esc(c.topic)}</span></div>
    <p class="q">${esc(c.question)}</p>
    ${revealed ? `<div class="ans"><h4>Answer key</h4><p>${esc(c.answer)}</p>
      <h4>Explanation</h4><p>${esc(c.explanation)}</p>
      <h4>Legal principle</h4><p>${esc(auth.principle)}</p>${cases ? `<h4>Case authority</h4><ul>${cases}</ul>` : ''}</div>` : ''}
  </div>`;
}

function stakes(q) {
  if (q.context === 'port') return [`+${rm(PORT.reward)}`, 'No money'];
  if (q.context === 'maintenance') return [`+${rm(MAINTENANCE_PAYOUT)}`, 'No money'];
  if (q.context === 'recovery' && q.offer) return [`+${rm(RECOVERY.reward)} emergency capital`, 'No money'];
  if (q.context === 'recovery') return [`+${rm(RECOVERY.reward)}, then pay ${rm(q.owed)}`, `No money; ${rm(q.owed)} still owed`];
  if (q.context === 'event') return ['No penalty', `\u2212${rm(q.wrong)}${q.cargoDamage ? ' (Cargo Insurance cancels it)' : ''}`];
  const m = CHALLENGE_MONEY[q.difficulty];
  return [`+${rm(m.correct)}`, `\u2212${rm(m.wrong)}`];
}

function renderModal() {
  const g = app.game;
  const q = g && app.screen === 'play' && !spinning() ? g.pending : null;
  $('modal').classList.toggle('hidden', !q);
  if (!q) { app.cardSound = null; return; }
  const sk = `${q.kind}:${q.card || ''}:${q.step || ''}:${q.player}`;
  if (app.cardSound !== sk) { app.cardSound = sk; play(q.kind === 'event' ? 'event' : q.kind === 'twist' ? 'twist' : q.kind === 'business' ? 'coin' : 'card'); }
  const p = g.players.find((x) => x.id === q.player);
  const box = $('mBox');
  if (q.kind === 'event') {
    const c = E.eventById(q.card);
    box.innerHTML = `<h3 id="mTitle">Event Card</h3>
      <p class="who">${esc(p.name)} landed on space ${q.space} (${esc(BOARD[q.space - 1].label)}) and drew a red card.</p>
      <div class="evcard"><div class="qhead"><span>Event card ${esc(c.id)}</span></div><p class="et">${esc(c.title)}</p><p>${esc(c.text)}</p><p class="ee">${esc(c.effect)}</p></div>
      ${mine(p.id) ? '' : `<p class="who">Waiting for ${esc(p.name)}.</p>`}
      <div class="opts">${c.choices.map((o) => `<button class="opt" data-evc="${o.id}" ${mine(p.id) ? '' : 'disabled'}><b>${esc(o.label)}</b></button>`).join('')}</div>
      <p class="err" id="mErr" role="alert"></p>`;
  } else if (q.kind === 'twist') {
    box.innerHTML = twistHTML(g, q, p);
    if (q.step === 'answer') tickCard();
  } else if (q.kind === 'business') {
    box.innerHTML = `<h3 id="mTitle">Business Opportunity</h3>
      <p class="who">${esc(p.name)} landed on space ${q.space} with ${rm(p.capital)}. Choose one option.</p>
      ${mine(p.id) ? '' : `<p class="who">Waiting for ${esc(p.name)} to choose.</p>`}
      <div class="opts">${BUSINESS_OPTIONS.map((o) => `<button class="opt" data-biz="${o.id}" ${o.cost > p.capital || !mine(p.id) ? 'disabled' : ''}>
        <b>${esc(o.label)}</b><span>${esc(o.text)}</span>${o.cost > p.capital ? '<em>Not enough capital</em>' : ''}</button>`).join('')}</div>
      <p class="err" id="mErr" role="alert"></p>`;
  } else {
    const sp = q.space ? BOARD[q.space - 1] : null;
    const title = q.context === 'port' ? 'Port Checkpoint' : q.context === 'maintenance' ? 'Vessel Maintenance: Ship Inspection' : q.context === 'recovery' ? 'Business Recovery Opportunity'
      : q.context === 'event' ? `${q.event} ${E.eventById(q.event).title}` : sp.type === 'twist' ? `${sp.label}: normal challenge` : sp.label;
    const sub = q.context === 'recovery' && q.offer ? `${p.name}'s capital has dropped below ${rm(RECOVERY.threshold)}. Answer this Analysis card correctly to receive ${rm(RECOVERY.reward)} emergency capital. This opportunity is used once per game.`
      : q.context === 'recovery' ? `${p.name} is in financial distress and owes ${rm(q.owed)}. Answer this Analysis card to receive ${rm(RECOVERY.reward)}.`
      : `${p.name}, read the question aloud and answer within 60 seconds.`;
    const key = q.card + ':' + g.seq;
    if (!app.cardClock || app.cardClock.key !== key) app.cardClock = { key, start: Date.now() };
    const [yes, no] = stakes(q);
    box.innerHTML = `<h3 id="mTitle">${esc(title)}</h3>
      <p class="who">${esc(sub)} <span class="timer" id="cTimer"></span></p>
      ${cardBlock(q.card, q.revealed)}
      <div class="gm">${isClient() ? `<p class="gml">${q.revealed ? 'The Game Master is judging the answer.' : 'Answer aloud. The Game Master will reveal the answer and judge it.'}</p>` : q.revealed
        ? `<p class="gml">Game Master: judge the answer.</p><div class="gmb"><button class="good" data-judge="1">Correct <small>${esc(yes)}</small></button><button class="badb" data-judge="0">Wrong <small>${esc(no)}</small></button></div>`
        : `<button class="gold" id="revealBtn">Game Master: reveal the answer</button>`}</div>
      <p class="err" id="mErr" role="alert"></p>`;
    tickCard();
  }
  const first = box.querySelector('button:not(:disabled)');
  if (first && !$('modal').contains(document.activeElement)) first.focus();
}

function twistHTML(g, q, p) {
  const t = TWIST_CARDS[q.twist];
  const nm = (id) => esc(g.players.find((x) => x.id === id).name);
  const head = `<h3 id="mTitle">Twist Card</h3>
    <div class="twcard"><div class="qhead"><span>Special Twist ${esc(t.id.slice(1))}</span></div><p class="et">${esc(t.title)}</p><p>${esc(t.text)}</p>
    <ul>${t.rules.map((r) => `<li>${esc(r)}</li>`).join('')}</ul><p class="ll">Legal learning: ${esc(t.learning)}</p></div>`;
  if (q.step === 'pick') {
    const opps = g.players.filter((x) => x.id !== p.id && !x.bankrupt);
    return head + `<p class="who">${mine(p.id) ? `${esc(p.name)}, choose one opponent.` : `Waiting for ${esc(p.name)} to choose an opponent.`}</p>
      <div class="opts">${opps.map((o) => `<button class="opt" data-opp="${o.id}" ${mine(p.id) ? '' : 'disabled'}><b>${esc(o.name)}</b><span>${rm(o.capital)}</span></button>`).join('')}</div>
      <p class="err" id="mErr" role="alert"></p>`;
  }
  const key = (q.card || q.twist) + ':' + q.i + ':' + g.seq;
  if (!app.cardClock || app.cardClock.key.split(':').slice(0, 2).join(':') !== key.split(':').slice(0, 2).join(':')) app.cardClock = { key, start: Date.now() };
  let who, buttons;
  if (t.mode === 'compare') {
    who = `${nm(q.queue[0])} and ${nm(q.queue[1])} both answer this question.`;
    buttons = `<p class="gml">Game Master: who gave the stronger legally supported answer?</p><div class="gmb">${q.queue.map((id) => `<button class="good" data-tj="${id}">${nm(id)} <small>+${rm(t.prize)}</small></button>`).join('')}<button class="badb" data-tj="none">Equally correct, or neither <small>No money</small></button></div>`;
  } else {
    const cur = q.queue[q.i];
    who = t.mode === 'everyone' ? `${nm(cur)} answers now (${q.i + 1} of ${q.queue.length}).` : `${nm(cur)} explains now (${q.i + 1} of 2).`;
    buttons = `<p class="gml">Game Master: judge ${nm(cur)}\u2019s answer.</p><div class="gmb"><button class="good" data-tj="1">Correct <small>+${rm(t.correct)}</small></button><button class="badb" data-tj="0">Wrong <small>\u2212${rm(t.wrong)}</small></button></div>`;
  }
  const body = q.card ? cardBlock(q.card, q.revealed)
    : `<div class="qcard" style="--deck:#140f2b"><div class="qhead"><span>${esc(t.title)}</span></div><p class="q">${esc(t.prompt)}</p>
      ${t.guide && !isClient() ? `<div class="ans"><h4>Game Master marking guide (no written answer key)</h4><ul>${t.guide.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div>` : ''}</div>`;
  const gm = isClient() ? `<p class="gml">${q.card && !q.revealed ? 'Answer aloud. The Game Master will reveal the answer and judge it.' : 'The Game Master is judging.'}</p>`
    : q.card && !q.revealed ? `<button class="gold" id="revealBtn">Game Master: reveal the answer</button>` : buttons;
  return head + `<p class="who">${who} <span class="timer" id="cTimer"></span></p>${body}<div class="gm">${gm}</div><p class="err" id="mErr" role="alert"></p>`;
}

function tickCard() {
  const el = $('cTimer');
  if (!el || !app.cardClock) return;
  const left = Math.max(0, 60 - Math.floor((Date.now() - app.cardClock.start) / 1000));
  el.textContent = left ? `${left}s left` : 'Time is up';
  el.classList.toggle('out', !left);
}

// over
function renderOver() {
  const g = app.game, r = g.results;
  $('overReason').textContent = g.endReason;
  $('overTitle').textContent = r.winner ? `${g.players.find((p) => p.id === r.winner).name} wins the voyage` : 'Voyage complete';
  const tie = $('tieNote');
  tie.classList.toggle('hidden', !r.tieBreak);
  if (r.tieBreak) {
    const names = r.tieBreak.map((id) => g.players.find((p) => p.id === id));
    tie.innerHTML = `<p><b>Tie between ${names.map((p) => esc(p.name)).join(' and ')}.</b> Each tied player answers the same Analysis card. The Game Master picks the stronger legally supported answer.</p>
      ${isClient() ? (g.tieCard ? cardBlock(g.tieCard, g.tieRevealed) : '<p>Waiting for the Game Master to draw the tie-breaker card.</p>') : g.tieCard ? cardBlock(g.tieCard, g.tieRevealed) + (g.tieRevealed
        ? `<div class="gmb">${names.map((p) => `<button class="good" data-tiewin="${p.id}">${esc(p.name)} wins</button>`).join('')}<button class="ghost" id="tieAgain">Still equal: draw another card</button></div>`
        : `<button class="gold" id="tieReveal">Game Master: reveal the answer</button>`)
      : `<button class="gold" id="tieStart">Draw the tie-breaker card</button>`}`;
  }
  // Podium (Faris, 21 Dec 2026): when everyone reached FINISH, every finished player stands on
  // a podium built for the number of players, 1st in the middle and highest, then 2nd, 3rd...
  // alternating outwards. Money is revealed one player at a time, last place first.
  const pod = g.endKind === 'finished' && !r.tieBreak ? (r.podium || []) : [];
  const stage = $('stage');
  stage.classList.toggle('hidden', !pod.length);
  if (pod.length) {
    const n = pod.length;
    const layoutOrder = []; // places left to right, e.g. 6 players: 6 4 2 1 3 5
    for (let k = n; k >= 1; k--) if (k % 2 === 0) layoutOrder.push(k);
    for (let k = 1; k <= n; k++) if (k % 2 === 1) layoutOrder.push(k);
    const ord = (k) => ['1st', '2nd', '3rd', '4th', '5th', '6th'][k - 1];
    const key = `${g.seq}:${pod.join(',')}`;
    const fresh = app.podiumSeen !== key; app.podiumSeen = key;
    stage.style.setProperty('--cols', n);
    stage.innerHTML = layoutOrder.map((k) => {
      const x = r.rows.find((y) => y.id === pod[k - 1]);
      const h = Math.round(200 - (k - 1) * (140 / Math.max(1, n - 1)));
      const delay = fresh ? (n - k) * 1.1 + 0.4 : 0; // last place first, 1st place last
      return `<div class="step p${k}" style="--h:${h}px;--d:${delay}s"><div class="who">${shipIcon(x.token, k === 1 ? 84 : 60)}<b>${esc(x.name)}</b>
        <span class="money">${rm(x.capital)}</span></div><div class="block"><span>${ord(k)}</span></div></div>`;
    }).join('');
    if (fresh) pod.forEach((_, i) => setTimeout(() => play(i === n - 1 ? 'coin' : 'pop'), ((i) * 1.1 + 0.4) * 1000 + 600));
  }
  // Time limit reached: a GAME OVER pop-up first, once per game.
  const go = $('gameOver');
  const key = g.endKind === 'time' ? `${g.seq}:${g.endReason}` : null;
  if (key && app.gameOverSeen !== key) {
    go.innerHTML = `<div class="gobox"><h2>GAME OVER!</h2><p>Time is up.</p><button class="gold" id="goOk">See the results</button></div>`;
    go.classList.remove('hidden');
    play('lose');
  } else go.classList.add('hidden');
  $('podium').innerHTML = r.rows.map((x, i) => `<li class="${x.id === r.winner ? 'win' : ''}"><span class="rk">${i + 1}</span>${shipIcon(x.token, 44)}
    <div><b>${esc(x.name)}</b><span class="st">${x.bankrupt ? 'Bankrupt' : x.finished ? 'Reached FINISH' : `Did not finish · space ${x.pos}`}</span></div><span class="cap">${rm(x.capital)}</span></li>`).join('');
}

// ---------- actions ----------
function act(fn, errEl) {
  try { app.game = fn(app.game); if (errEl) errEl.textContent = ''; }
  catch (e) { if (e instanceof E.RuleError && errEl) { errEl.textContent = e.message; return false; } throw e; }
  if (app.game.phase === 'play' && app.screen === 'order') { app.clock = { startedAt: Date.now(), limitMs: app.game.timeLimit * 60000 }; goAfterAnim('play'); }
  else if (app.game.phase === 'over') { if (app.screen === 'over') { render(); save(); } else goAfterAnim('over'); }
  else { render(); save(); }
  if (isHost()) broadcastState();
  return true;
}

document.addEventListener('click', (ev) => {
  const t = ev.target.closest('button, .sp');
  if (!t) return;
  if (isClient() && (t.dataset.oroll || t.id === 'rollBtn' || t.dataset.biz || t.dataset.evc || t.dataset.opp)) {
    if (t.dataset.biz) client?.send({ t: 'biz', option: t.dataset.biz });
    else if (t.dataset.evc) client?.send({ t: 'event', choice: t.dataset.evc });
    else if (t.dataset.opp) client?.send({ t: 'pick', opponent: t.dataset.opp });
    else client?.send({ t: 'roll' });
    return;
  }
  if (t.id === 'newBtn') { endOnline(); app.mode = 'local'; app.game = null; app.setup = app.setup || freshSetup(); show('setup'); }
  else if (t.id === 'hostBtn') {
    if (!onlineOK()) { $('homeErr').textContent = ONLINE_ELSEWHERE; return; }
    endOnline(); app.mode = 'host'; app.game = null; app.clock = null;
    app.room = { code: N.makeCode(), lobby: [], seats: {}, time: 45 };
    startHost(); show('lobby');
  }
  else if (t.id === 'joinBtn') {
    if (!onlineOK()) { $('homeErr').textContent = ONLINE_ELSEWHERE; return; }
    endOnline(); goJoin('');
  }
  else if (t.id === 'joinGo') joinRoom();
  else if (t.dataset.jtok) { app.me.token = t.dataset.jtok; renderJoin(); save(); if (client) sayHello(); }
  else if (t.id === 'leaveBtn') { client?.send({ t: 'leave', cid: app.me.cid }); endOnline(); app.mode = 'local'; app.game = null; show('home'); }
  else if (t.id === 'startOnline') startOnlineGame();
  else if (t.id === 'closeRoom') { endOnline(); app.mode = 'local'; app.room = null; app.game = null; show('home'); }
  else if (t.classList.contains('rulesBtn')) openRules();
  else if (t.id === 'rulesClose' || t.id === 'rulesOk') closeRules();
  else if (t.id === 'goOk') { app.gameOverSeen = `${app.game.seq}:${app.game.endReason}`; $('gameOver').classList.add('hidden'); save(); }
  else if (t.id === 'soundBtn') { app.sound = app.sound === false; renderSoundBtn(); save(); if (app.sound) play('pop'); }
  else if (t.id === 'resumeBtn') show(app.game.phase === 'order' ? 'order' : 'play');
  else if (t.id === 'backHome' || t.id === 'homeBtn') show('home');
  else if (t.id === 'addP') {
    const used = app.setup.players.map((p) => p.token);
    app.setup.players.push({ name: '', token: TOKENS.find((k) => !used.includes(k.id)).id });
    renderSetup(); save();
    $('pname' + (app.setup.players.length - 1)).focus();
  }
  else if (t.dataset.rm) { app.setup.players.splice(+t.dataset.rm, 1); renderSetup(); save(); }
  else if (t.dataset.tok) { app.setup.players[+t.dataset.i].token = t.dataset.tok; renderSetup(); save(); }
  else if (t.id === 'toOrder') {
    try {
      app.game = E.newGame(app.setup.players, { timeLimit: app.setup.time });
      app.clock = null; app.focus = null; app.spun = null; app.orderSpun = null; app.orderShuffled = null; app.moneySeen = null; anim = null;
      $('setupErr').textContent = '';
      show('order');
    } catch (e) { if (e instanceof E.RuleError) $('setupErr').textContent = e.message; else throw e; }
  }
  else if (t.dataset.oroll && !animating()) act((g) => E.rollForOrder(g, t.dataset.oroll, E.spinWheel()));
  else if (t.id === 'shuffleBtn' && app.game?.phase === 'order') act((g) => E.shuffleOrder(g));
  else if (t.id === 'rollBtn') {
    if (animating()) return;
    act((g) => E.takeTurn(g, E.spinWheel()));
  }
  else if (t.dataset.biz) { act((g) => E.chooseBusiness(g, t.dataset.biz), $('mErr')); $('rollBtn')?.focus(); }
  else if (t.id === 'revealBtn') act((g) => E.revealAnswer(g), $('mErr'));
  else if (t.dataset.judge) { act((g) => E.judge(g, t.dataset.judge === '1'), $('mErr')); $('rollBtn')?.focus(); }
  else if (t.dataset.evc) { act((g) => E.resolveEvent(g, t.dataset.evc), $('mErr')); $('rollBtn')?.focus(); }
  else if (t.dataset.opp) act((g) => E.pickOpponent(g, t.dataset.opp), $('mErr'));
  else if (t.dataset.tj) { act((g) => E.judgeTwist(g, t.dataset.tj === '1' ? true : t.dataset.tj === '0' ? false : t.dataset.tj), $('mErr')); $('rollBtn')?.focus(); }
  else if (t.id === 'tieStart' || t.id === 'tieAgain') act((g) => E.startTieBreak(g));
  else if (t.id === 'tieReveal') act((g) => E.revealTie(g));
  else if (t.dataset.tiewin) act((g) => E.settleTie(g, t.dataset.tiewin));
  else if (t.classList.contains('sp') && app.screen === 'play') showSpace(+t.dataset.n);
  else if (t.id === 'quitBtn' || t.id === 'againBtn') {
    if (isClient()) { client?.send({ t: 'leave', cid: app.me.cid }); endOnline(); app.mode = 'local'; app.game = null; show('home'); }
    else if (isHost()) { app.game = null; app.clock = null; app.room.seats = {}; show('lobby'); broadcastLobby(); host?.broadcast({ t: 'restart' }); }
    else { app.game = null; app.clock = null; show('setup'); }
  }
});

document.addEventListener('keydown', (ev) => {
  if (ev.key === 'Escape' && !$('rules').classList.contains('hidden')) { closeRules(); return; }
  const sp = ev.target.closest && ev.target.closest('.sp');
  if (sp && (ev.key === 'Enter' || ev.key === ' ')) { ev.preventDefault(); showSpace(+sp.dataset.n); }
});

document.addEventListener('input', (ev) => {
  if (ev.target.id && ev.target.id.startsWith('pname')) { app.setup.players[+ev.target.dataset.i].name = ev.target.value; save(); }
  if (ev.target.id === 'jName') { app.me.name = ev.target.value; save(); }
  if (ev.target.id === 'jCode') { const v = N.cleanCode(ev.target.value); if (v !== ev.target.value) ev.target.value = v; app.me.code = v; save(); }
});
document.addEventListener('change', (ev) => {
  if (ev.target.id === 'timeSel') { app.setup.time = +ev.target.value; save(); }
  if (ev.target.id === 'timeSel2') { app.room.time = +ev.target.value; save(); }
});

// game clock
setInterval(() => {
  if (app.screen !== 'play' || !app.game || app.game.phase !== 'play') return;
  renderChips();
  tickCard();
  if (!isClient() && !app.game.timeUp && timeLeft() === 0) act((g) => E.timeExpired(g));
}, 1000);

// ---------- online rooms ----------
const STAT = {
  open: ['Room open. Players can join now.', 'ok'], reconnecting: ['Reconnecting to the room service\u2026', ''],
  'waiting-id': ['Reopening your room\u2026', ''], offline: ['No connection to the room service. Retrying\u2026', 'bad'],
  connecting: ['Connecting to the room\u2026', ''], connected: ['Connected to the Game Master.', 'ok'],
  lost: ['Connection lost. Reconnecting\u2026', 'bad'], 'no-room': ['No room with that code yet. Check the code; retrying\u2026', 'bad'],
};
let netStatus = '';
function setStat(kind) {
  netStatus = kind;
  renderNetBits();
}
function renderSoundBtn() {
  const b = $('soundBtn'); if (!b) return;
  b.textContent = app.sound === false ? '\u{1F507} Sound off' : '\u{1F50A} Sound on';
  b.setAttribute('aria-pressed', String(app.sound !== false));
}
function renderNetBits() {
  renderSoundBtn();
  const [text, cls] = STAT[netStatus] || (netStatus.startsWith('error:') ? ['Room error: ' + netStatus.slice(6), 'bad'] : ['', '']);
  for (const id of ['hostStat', 'joinStat', 'playStat']) {
    const el = $(id); if (!el) continue;
    let t = text;
    if (id === 'playStat' && isHost()) t = `Room ${app.room.code} \u00b7 ${app.room.lobby.filter((e) => e.online).length} of ${app.room.lobby.length} player devices connected. ${text}`;
    if (id === 'playStat' && !isHost() && !isClient()) t = '';
    el.textContent = t; el.className = 'netstat ' + (cls || '');
  }
  const q = $('quitBtn'); if (q) q.textContent = isClient() ? 'Leave the game' : isHost() ? 'End and return to the room' : 'End and start over';
  const a = $('againBtn'); if (a) a.textContent = isClient() ? 'Leave' : isHost() ? 'Play again in this room' : 'Play again with the same companies';
}

function endOnline() {
  if (host) { host.broadcast({ t: 'closed' }); host.close(); host = null; }
  if (client) { client.close(); client = null; }
  netStatus = '';
}

const PAGES_URL = 'https://jeziellestheralee-cell.github.io/trade-life/';
const ONLINE_ELSEWHERE = `Online rooms don't work inside Claude. Open ${PAGES_URL} to host or join.`;
// Inside a Claude artifact the browser blocks the room service, so online play lives on GitHub Pages.
const onlineOK = () => N.netAvailable() && !window.claude;

// Host (Game Master's screen)
function startHost() {
  if (host) host.close();
  app.room.lobby.forEach((e) => (e.online = false));
  host = new N.Host(app.room.code, { onMessage: hostMessage, onStatus: (k, c) => {
    if (k === 'closed') { const e = app.room.lobby.find((x) => x.cid === c.cid); if (e) { e.online = false; broadcastLobby(); render(); } return; }
    if (k !== 'player') setStat(k);
  } });
}
function lobbyView() { return app.room.lobby.map(({ cid, name, token, online }) => ({ cid, name, token, online })); }
function broadcastLobby() { if (host) host.broadcast({ t: 'lobby', lobby: lobbyView(), started: !!app.game }); }
function broadcastState() {
  if (!host) return;
  host.broadcast({ t: 'state', game: app.game, clock: app.clock, seats: app.room.seats, lobby: lobbyView() });
}
function hostMessage(c, d) {
  if (!d || typeof d !== 'object') return;
  const room = app.room;
  if (d.t === 'hello') {
    const cid = String(d.cid || '').slice(0, 40); if (!cid) return;
    c.cid = cid;
    const name = String(d.name || '').trim().slice(0, 24), token = String(d.token || '');
    let e = room.lobby.find((x) => x.cid === cid);
    if (app.game) {
      if (!room.seats[cid]) { host.send(c, { t: 'reject', reason: 'This game has already started. Ask the Game Master to start a new one.' }); return; }
      if (e) e.online = true;
      host.send(c, { t: 'state', game: app.game, clock: app.clock, seats: room.seats, lobby: lobbyView() });
      render(); return;
    }
    if (!name) { host.send(c, { t: 'reject', reason: 'Enter your company name.' }); return; }
    if (!TOKENS.find((k) => k.id === token)) { host.send(c, { t: 'reject', reason: 'Pick a ship.' }); return; }
    if (room.lobby.some((x) => x.cid !== cid && x.token === token)) { host.send(c, { t: 'reject', reason: 'That ship is taken. Pick another one.' }); broadcastLobby(); return; }
    if (!e && room.lobby.length >= RULES.maxPlayers) { host.send(c, { t: 'reject', reason: 'The room is full (6 companies).' }); return; }
    if (!e) { e = { cid }; room.lobby.push(e); }
    Object.assign(e, { name, token, online: true });
    broadcastLobby(); render(); save(); return;
  }
  if (d.t === 'leave') {
    if (!app.game) { room.lobby = room.lobby.filter((x) => x.cid !== c.cid); broadcastLobby(); render(); save(); }
    return;
  }
  const pid = room.seats[c.cid];
  const g = app.game;
  if (!pid || !g) return;
  try {
    if (d.t === 'roll' && g.phase === 'order') act((x) => E.rollForOrder(x, pid, E.spinWheel()));
    else if (d.t === 'roll' && g.phase === 'play' && !g.pending && E.currentPlayer(g).id === pid) act((x) => E.takeTurn(x, E.spinWheel()));
    else if (d.t === 'biz' && g.pending && g.pending.kind === 'business' && g.pending.player === pid) act((x) => E.chooseBusiness(x, String(d.option)));
    else if (d.t === 'event' && g.pending && g.pending.kind === 'event' && g.pending.player === pid) act((x) => E.resolveEvent(x, String(d.choice)));
    else if (d.t === 'pick' && g.pending && g.pending.kind === 'twist' && g.pending.step === 'pick' && g.pending.player === pid) act((x) => E.pickOpponent(x, String(d.opponent)));
  } catch (e) { if (!(e instanceof E.RuleError)) throw e; }
}
function renderLobby() {
  const room = app.room; if (!room) return;
  $('roomCode').textContent = room.code;
  $('joinUrl').textContent = `Join at ${location.origin}${location.pathname}#join-${room.code}`;
  $('lobbyList').innerHTML = room.lobby.length ? room.lobby.map((e) => `<li>${shipIcon(e.token, 36)}<div class="nm">${esc(e.name)}</div>${e.online ? '<span class="st">Connected</span>' : '<span class="off">Offline</span>'}</li>`).join('')
    : '<li><div></div><div class="st">No one has joined yet.</div></li>';
  $('timeSel2').innerHTML = RULES.timeLimits.map((m) => `<option value="${m}" ${m === room.time ? 'selected' : ''}>${m} minutes</option>`).join('');
  $('startOnline').disabled = room.lobby.length < RULES.minPlayers;
}
function startOnlineGame() {
  const room = app.room;
  try {
    app.game = E.newGame(room.lobby.map((e) => ({ name: e.name, token: e.token })), { timeLimit: room.time });
  } catch (e) { if (e instanceof E.RuleError) { $('lobbyErr').textContent = e.message; return; } throw e; }
  room.seats = Object.fromEntries(room.lobby.map((e, i) => [e.cid, 'p' + (i + 1)]));
  app.clock = null; app.focus = null; app.spun = null; app.orderSpun = null; app.orderShuffled = null; app.moneySeen = null; anim = null; $('lobbyErr').textContent = '';
  show('order');
  broadcastState();
}

// Client (a player's own device)
function goJoin(code, keepScreen) {
  app.mode = 'client';
  app.me = app.me || { cid: 'c' + Math.random().toString(36).slice(2, 12), name: '', token: null, code: '' };
  if (code) app.me.code = code;
  app.me.pid = null; app.remoteLobby = []; app.game = null;
  $('waitBox').classList.add('hidden');
  if (keepScreen) { app.screen = 'join'; document.querySelectorAll('.screen').forEach((s) => s.classList.toggle('on', s.id === 'join')); render(); save(); }
  else show('join');
  $('jCode').value = app.me.code || ''; $('jName').value = app.me.name || '';
}
function renderJoin() {
  if (!app.me) return;
  const taken = (app.remoteLobby || []).filter((e) => e.cid !== app.me.cid).map((e) => e.token);
  $('jToks').innerHTML = TOKENS.map((t) => `<button class="tok" data-jtok="${t.id}" aria-pressed="${app.me.token === t.id}" ${taken.includes(t.id) ? 'disabled' : ''}>${shipIcon(t.id, 32)}${esc(t.name)}</button>`).join('');
  const joined = (app.remoteLobby || []).some((e) => e.cid === app.me.cid);
  $('waitBox').classList.toggle('hidden', !joined);
  $('joinGo').textContent = joined ? 'Update my details' : 'Join';
  $('waitList').innerHTML = (app.remoteLobby || []).map((e) => `<li>${shipIcon(e.token, 36)}<div class="nm">${esc(e.name)}${e.cid === app.me.cid ? ' <span class="mine">(you)</span>' : ''}</div><span class="st">${e.online ? 'Ready' : 'Offline'}</span></li>`).join('');
}
function joinRoom() {
  const me = app.me;
  me.code = N.cleanCode($('jCode').value); me.name = $('jName').value.trim();
  $('joinErr').textContent = '';
  if (me.code.length !== 5) { $('joinErr').textContent = 'The room code has 5 letters and numbers.'; return; }
  if (!me.name) { $('joinErr').textContent = 'Enter your company name.'; return; }
  if (!me.token) { $('joinErr').textContent = 'Pick a ship.'; return; }
  save();
  if (client && client.code === me.code) sayHello(); else startClient();
}
function sayHello() { client?.send({ t: 'hello', cid: app.me.cid, name: app.me.name, token: app.me.token }); }
function startClient() {
  if (client) client.close();
  client = new N.Client(app.me.code, { onOpen: sayHello, onStatus: setStat, onMessage: clientMessage });
}
function clientMessage(d) {
  if (!d || typeof d !== 'object') return;
  if (d.t === 'lobby') {
    app.remoteLobby = Array.isArray(d.lobby) ? d.lobby : [];
    if (!app.game && app.screen !== 'join') show('join'); else render();
    return;
  }
  if (d.t === 'reject') { $('joinErr').textContent = String(d.reason || 'The Game Master could not add you.'); if (app.screen !== 'join') show('join'); return; }
  if (d.t === 'closed') { endOnline(); app.mode = 'local'; app.game = null; show('home'); $('homeErr').textContent = 'The Game Master closed the room.'; return; }
  if (d.t === 'restart') { app.game = null; app.me.pid = null; show('join'); sayHello(); return; }
  if (d.t === 'state' && d.game) {
    app.game = d.game; app.clock = d.clock || null; app.remoteLobby = d.lobby || app.remoteLobby;
    app.me.pid = (d.seats || {})[app.me.cid] || null;
    const want = d.game.phase === 'order' ? 'order' : d.game.phase === 'over' ? 'over' : 'play';
    if (app.screen === want) { render(); save(); }
    else if ((app.screen === 'order' && want === 'play') || (app.screen === 'play' && want === 'over')) goAfterAnim(want);
    else show(want);
  }
}

// ---------- saving ----------
function save() {
  try { localStorage.setItem(SAVE, JSON.stringify(app)); } catch (e) { /* storage may be blocked */ }
}
function start(data) {
  let saved = data && data.screen ? data : null;
  if (!saved) { try { saved = JSON.parse(localStorage.getItem(SAVE) || 'null'); } catch (e) { saved = null; } }
  if (saved && saved.screen) app = { ...app, ...saved };
  if (app.screen === 'setup' && !app.setup) app.setup = freshSetup();
  if ((app.screen === 'play' || app.screen === 'order' || app.screen === 'over') && !app.game) app.screen = 'home';
  const hashJoin = /^#join-?([A-Za-z0-9]*)/.exec(location.hash);
  if (hashJoin && onlineOK() && !(isClient() && app.game)) { app.mode = 'client'; goJoin(N.cleanCode(hashJoin[1]), true); return; }
  if (isHost() && app.room && onlineOK()) startHost();
  else if (isHost()) { app.mode = 'local'; app.room = null; }
  if (isClient() && app.me && app.me.code && onlineOK()) startClient();
  else if (isClient() && app.screen !== 'join') { app.mode = 'local'; app.game = null; app.screen = 'home'; }
  document.querySelectorAll('.screen').forEach((s) => s.classList.toggle('on', s.id === app.screen));
  render();
}
window.claude?.hot?.snapshot(() => app);
window.claude?.hot?.ready ? window.claude.hot.ready(start) : start(window.claude?.hot?.data ?? {});
}
