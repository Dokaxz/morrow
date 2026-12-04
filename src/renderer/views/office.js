// The Office: a pixel-art floor with one room per client area and one character per Claude Code or Codex
// session (Codex ones wear a cap).
// Working sessions sit at a desk and type, sessions waiting for you stand up with a "!" and the ones that
// stopped recently rest in the lounge (and doze). The rooms live a little on their own: the window follows
// the time of day, the wall clock the real time, the whiteboard has a sticky note per session, mugs steam
// beside whoever works, and the office cat wanders about. Clicking a character opens the session panel. The art is
// drawn in code (canvas), colors come from the --px-* tokens and the area colors; text is drawn at screen
// resolution so it stays sharp at any zoom.
import { t, tn } from '../../core/i18n/index.js';
import { activityText, isWaiting, pickSessions, sessionPanel, sessionsDialog, sessionsFor } from '../connections/sessions.js';
import { $ } from '../lib/dom.js';
import { svg } from '../lib/icons.js';
import { S } from '../lib/state.js';
import { dressDialog } from './office-dress.js';

const TS = 16; // tile, in world pixels
const RH = 8; // room floor height, in tiles
const WALL = 3 * TS; // wall face above the floor: the sign and window up top, a band of decor below
const SIDE = 4, BOTTOM = 4; // thin side and bottom walls
const ROOM_H = WALL + RH * TS + BOTTOM;
const GAP = TS / 2; // corridor between rooms
const SOFA = { x: 8, y: 7, w: 3 };
const DOOR = { x: 5, y: 7 };
// furniture standing on the floor (no one walks through it)
const COOLER = { x: 0, y: 0 }, LAMP = { x: 7, y: 7 };
// The room grows sideways a tile at a time to fill a wide screen instead of leaving bars on the sides, with
// another column of desks every 4 tiles. Everything on the right wall follows its edge. Desks and lounge spots
// are kept by position, so a person keeps the same desk object when the room is rebuilt.
const MAX_EXTRA = 16; // tiles: up to 7 desk columns
let RW = 14, ROOM_W = 0, DESKS = [], LOUNGE = [], PRINTER = null;
const spotCache = new Map();
const keep = o => { const k = `${o.x},${o.y}`; if (!spotCache.has(k)) spotCache.set(k, o); return spotCache.get(k); };
function setWidth(extra) {
  RW = 14 + extra;
  ROOM_W = RW * TS + 2 * SIDE;
  const cols = 3 + Math.floor(extra / 4);
  DESKS = [0, 1].flatMap(row => Array.from({ length: cols }, (_, i) => keep({ x: 1 + i * 4, y: row ? 5 : 2, desk: true }))); // 3 tiles wide
  LOUNGE = [keep({ x: 8, y: 7, sit: true }), keep({ x: 9, y: 7, sit: true }), keep({ x: 10, y: 7, sit: true }),
    keep({ x: RW - 2, y: 7, face: 'right' }), keep({ x: RW - 2, y: 5, face: 'right' })];
  PRINTER = { x: RW - 1, y: 3 };
}
setWidth(0);
const SPEED = 46; // world pixels per second
const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---------------------------------------------------------------- palette (tokens)
let PX = null;
function pal() {
  if (PX) return PX;
  const cs = getComputedStyle(document.documentElement);
  const v = n => cs.getPropertyValue(`--px-${n}`).trim();
  PX = {
    night: v('night'), outline: v('outline'), corridor: v('corridor'), corridor2: v('corridor-2'),
    floorA: v('floor-a'), floorB: v('floor-b'), wall: v('wall'), wallTop: v('wall-top'), trim: v('wall-trim'), sky: v('sky'), star: v('star'),
    desk: v('desk'), deskTop: v('desk-top'), deskDark: v('desk-dark'), metal: v('metal'), screenOff: v('screen-off'), screenOn: v('screen-on'),
    sofa: v('sofa'), plant: v('plant'), plantLight: v('plant-light'), pot: v('pot'), machine: v('machine'), mug: v('mug'), led: v('led'),
    alert: v('alert'), alertInk: v('alert-ink'), bubble: v('bubble'), bubbleInk: v('bubble-ink'), working: v('working'),
    skin: [1, 2, 3, 4].map(i => v(`skin-${i}`)), hair: [1, 2, 3, 4, 5].map(i => v(`hair-${i}`)), shirt: [1, 2, 3, 4, 5, 6].map(i => v(`shirt-${i}`)),
    pants: v('pants'), shoe: v('shoe'), cap: v('cap'),
    skyDay: v('sky-day'), skyDusk: v('sky-dusk'), sun: v('sun'), moon: v('moon'), cloud: v('cloud'), board: v('board'),
    water: v('water'), lamp: v('lamp'), cat: v('cat'), catDark: v('cat-dark'),
    font: cs.getPropertyValue('--font-ui').trim() || 'sans-serif',
  };
  return PX;
}
function shade(hex, k) {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex).trim());
  if (!m) return hex;
  const n = parseInt(m[1], 16);
  const c = [n >> 16, (n >> 8) & 255, n & 255].map(x => Math.max(0, Math.min(255, Math.round(x * k))));
  return `rgb(${c[0]},${c[1]},${c[2]})`;
}
const hash = s => { let h = 2166136261; for (const ch of String(s)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };

// ---------------------------------------------------------------- sprites (16 px wide)
const HEAD = {
  down: ['....oooooooo....', '...ohhhhhhhho...', '..ohhhhhhhhhho..', '..ohhhhhhhhhho..', '..ohhsssssshho..', '..ohssssssssho..', '..ohsesssseSho..', '..ohsesssseSho..', '..oSssssssssSo..', '...oSsssssSSo...', '....oooooooo....'],
  up: ['....oooooooo....', '...ohhhhhhhho...', '..ohhhhhhhhhho..', '..ohhhhhhhhhho..', '..ohhhhhhhhhho..', '..ohhhhhhhhhho..', '..ohHhhhhhhHho..', '..ohHhhhhhhHho..', '..oHhhhhhhhhHo..', '...oHHhhhhHHo...', '....oooooooo....'],
  side: ['.....ooooooo....', '....ohhhhhhho...', '...ohhhhhhhhho..', '...ohhhhhhhhhho.', '...ohhhhhsssso..', '...ohhhhssssso..', '...ohhhHsssseso.', '...ohhhHsssseso.', '...oHhhSsssssSo.', '....oHHSsssSSo..', '.....ooooooo....'],
};
const BODY = {
  down: ['...occcSSccco...', '.occcccccccccco.', '.occCccccccCcco.', '.occCccccccCcco.', '.osoCccccccCoso.', '...oCCCCCCCCo...', '...oppppppppo...'],
  up: ['...occcccccco...', '.occcccccccccco.', '.occCccccccCcco.', '.occCccccccCcco.', '.osoCccccccCoso.', '...oCCCCCCCCo...', '...oppppppppo...'],
  side: ['....occcccco....', '...occcccccco...', '...occcCCccco...', '...occcCCccco...', '...occcsSccco...', '...oCCCCCCCCo...', '...oppppppppo...'],
  type: ['...occcSSccco...', '.occcccccccccco.', '.occCccccccCcco.', '.osoCccccccCoso.', '..oooCccccCooo..', '...oCCCCCCCCo...', '...oppppppppo...'],
};
const LEGS = {
  front: { stand: ['...opppoopppo...', '...opppoopppo...', '...obbboobbbo...', '....ooo..ooo....'], step: ['...opppoopppo...', '...obbbooppPo...', '....ooo.obbbo...', '.........ooo....'] },
  side: { stand: ['....oppppppo....', '....oppppppo....', '....obbbbbbo....', '....oooooooo....'], step: ['...opppo.oppo...', '..oppo...oppo...', '..obbo...obbbo..', '..ooo.....ooo...'] },
};
// How an area dresses its people (chosen in Customize the office; kept in the area as outfit: { style, color }).
// casual: everyday shirts in random colours. suit: dark jacket with lapels, white collar and a tie in the
// colour. coat: a white lab coat, open over a top in the colour. uniform: everyone in a shirt of the colour,
// with a white badge. Letters: j jacket, J its shade, w white (collar, coat, badge), W its shade, t tie, T its shade.
const OUTFITS = ['casual', 'suit', 'coat', 'uniform'];
const DRESS_BODY = {
  suit: {
    down: ['...ojjwSSwjjo...', '.ojjjjwttwjjjjo.', '.ojjJjjttjjJjjo.', '.ojjJjjTTjjJjjo.', '.osoJjjjjjjJoso.', '...oJJJJJJJJo...', '...oppppppppo...'],
    type: ['...ojjwSSwjjo...', '.ojjjjwttwjjjjo.', '.ojjJjjttjjJjjo.', '.osoJjjTTjjJoso.', '..oooJjjjjJooo..', '...oJJJJJJJJo...', '...oppppppppo...'],
    back: r => r.replace(/c/g, 'j').replace(/C/g, 'J'),
  },
  coat: {
    down: ['...owwcSScwwo...', '.owwwwccccwwwwo.', '.owwWwccccwWwwo.', '.owwWwccccwWwwo.', '.osoWwwwwwwWoso.', '...oWWWWWWWWo...', '...oppppppppo...'],
    type: ['...owwcSScwwo...', '.owwwwccccwwwwo.', '.owwWwccccwWwwo.', '.osoWwccccwWoso.', '..oooWwwwwWooo..', '...oWWWWWWWWo...', '...oppppppppo...'],
    back: r => r.replace(/c/g, 'w').replace(/C/g, 'W'),
  },
  uniform: {
    down: ['...occcSSccco...', '.occcccccccccco.', '.occCcccccwCcco.', '.occCcccccwCcco.', '.osoCccccccCoso.', '...oCCCCCCCCo...', '...oppppppppo...'],
    type: ['...occcSSccco...', '.occcccccccccco.', '.occCcccccwCcco.', '.osoCcccccwCoso.', '..oooCccccCooo..', '...oCCCCCCCCo...', '...oppppppppo...'],
    back: r => r,
  },
};
const dressBody = (style, d, pose) => { const b = DRESS_BODY[style]; return pose === 'type' ? b.type : d === 'down' ? b.down : BODY[d].map(b.back); };
const DRESS_COLORS = { jacket: '#2b3040', white: '#eeeae0' };
const HEX = /^#[0-9a-f]{6}$/i;
// an area's outfit, normalized (the first version kept just "suit"); null: everyday clothes
export function dressOfArea(a) {
  if (!a || !a.outfit) return null;
  const o = typeof a.outfit === 'string' ? { style: a.outfit } : a.outfit;
  if (!OUTFITS.includes(o.style) || o.style === 'casual') return null;
  return { style: o.style, color: HEX.test(o.color || '') ? o.color : a.color };
}
// a cap over the hair (Codex sessions): the crown in the cap colour and a darker brim that sticks out in front
const CAP = (rows, d) => rows.map((r, i) => {
  if (i >= 1 && i <= 3) return r.replace(/[hH]/g, 'k');
  if (i === 4 && d === 'down') return '..oKKKKKKKKKKo..';
  if (i === 4 && d === 'up') return r.replace(/[hH]/g, 'k');
  if (i === 4 && d === 'side') return '...okkkkkKKKKKKo';
  return r;
});
const spriteCache = new Map();
// one frame of a character, drawn once at world size and kept: dir down|up|left|right, pose stand|step|sit|type
function sprite(look, dir, pose) {
  const key = `${look.key}|${dir}|${pose}`;
  if (spriteCache.has(key)) return spriteCache.get(key);
  const p = pal();
  const side = dir === 'left' || dir === 'right';
  const d = side ? 'side' : dir;
  const head = look.cap ? CAP(HEAD[d], d) : HEAD[d];
  const dress = look.dress;
  const rows = [...head, ...(dress ? dressBody(dress.style, d, pose) : pose === 'type' ? BODY.type : BODY[d])];
  if (pose !== 'sit' && pose !== 'type') rows.push(...LEGS[side ? 'side' : 'front'][pose === 'step' ? 'step' : 'stand']);
  const colors = { o: p.outline, h: look.hair, H: shade(look.hair, 0.72), s: look.skin, S: shade(look.skin, 0.84), e: p.outline, c: look.shirt, C: shade(look.shirt, 0.78), k: look.cap, K: look.cap && shade(look.cap, 0.74), p: p.pants, P: shade(p.pants, 0.75), b: p.shoe };
  if (dress) {
    const W = { w: DRESS_COLORS.white, W: shade(DRESS_COLORS.white, 0.82) };
    if (dress.style === 'suit') Object.assign(colors, W, { j: DRESS_COLORS.jacket, J: shade(DRESS_COLORS.jacket, 0.72), t: dress.color, T: shade(dress.color, 0.75), p: shade(DRESS_COLORS.jacket, 0.85), P: shade(DRESS_COLORS.jacket, 0.65) });
    if (dress.style === 'coat') Object.assign(colors, W, { c: dress.color, C: shade(dress.color, 0.78), p: shade(dress.color, 0.7), P: shade(dress.color, 0.55) });
    if (dress.style === 'uniform') Object.assign(colors, W, { c: dress.color, C: shade(dress.color, 0.78) });
  }
  const c = document.createElement('canvas');
  c.width = 16; c.height = rows.length;
  const x = c.getContext('2d');
  rows.forEach((r, y) => {
    const line = dir === 'left' ? r.split('').reverse().join('') : r;
    for (let i = 0; i < 16; i++) { const k = line[i]; if (k !== '.' && colors[k]) { x.fillStyle = colors[k]; x.fillRect(i, y, 1, 1); } }
  });
  spriteCache.set(key, c);
  return c;
}
// dress: the area's outfit (dressOfArea), null for everyday clothes
const dressKey = d => (d ? `${d.style}${d.color}` : '');
function lookOf(id, agent, dress = null) {
  const p = pal(), h = hash(id);
  const cap = agent === 'codex' ? p.cap : '';
  return { key: `${h}${cap ? 'c' : ''}${dressKey(dress)}`, cap, dress, dk: dressKey(dress), skin: p.skin[h % p.skin.length], hair: p.hair[(h >>> 4) % p.hair.length], shirt: p.shirt[(h >>> 9) % p.shirt.length] };
}

// a few people dressed in an outfit, standing, for the Customize dialog: canvases at world size
export function dressPreview(dress, n = 3) {
  return Array.from({ length: n }, (_, i) => sprite(lookOf(`preview-${i * 7 + 3}`, null, dress), 'down', 'stand'));
}

// ---------------------------------------------------------------- the floor (static layer)
let layout = null; // { rooms, cols, rows, W, H }
let staticLayer = null;

function roomsNow() {
  const rooms = [];
  const vis = g => pickSessions(sessionsFor(g), { recent: true });
  // an area picked in the rail: only its room
  if (S.area) rooms.push({ key: S.area.folder, name: S.area.name, color: S.area.color, sessions: vis(S.area) });
  else if (!S.areas.length) rooms.push({ key: '', name: t('Tudo'), color: null, sessions: vis(null) });
  else {
    for (const a of S.areas) rooms.push({ key: a.folder, name: a.name, color: a.color, sessions: vis(a) });
    const loose = vis(null);
    if (loose.length) rooms.push({ key: '', name: t('Recepção'), color: null, sessions: loose });
  }
  return rooms;
}

// as many rooms side by side as fit with at least 2 device pixels per art pixel
// the rooms in the grid that shows them biggest in the space there is (width and height of the screen)
function buildLayout(availW, availH, extra = 0) {
  const rooms = roomsNow();
  const size = c => { const r = Math.ceil(rooms.length / c); return { W: c * ROOM_W + (c + 1) * GAP, H: r * ROOM_H + (r + 1) * GAP, rows: r }; };
  const fitOf = c => { const z = size(c); return Math.min(availW / z.W, availH / z.H); };
  setWidth(0);
  let cols = 1, best = -1;
  for (let c = Math.min(rooms.length, 4) || 1; c >= 1; c--) {
    const fit = fitOf(c);
    if (fit > best * 1.02) { best = fit; cols = c; }
  }
  setWidth(extra);
  const { W, H, rows } = size(cols);
  rooms.forEach((r, i) => { r.ox = GAP + (i % cols) * (ROOM_W + GAP); r.oy = GAP + Math.floor(i / cols) * (ROOM_H + GAP); });
  return { rooms, cols, rows, W, H };
}
// floor tile (tx, ty) of a room → world pixel of its top-left corner
const tileX = (room, tx) => room.ox + SIDE + tx * TS;
const tileY = (room, ty) => room.oy + WALL + ty * TS;

function drawStatic() {
  const p = pal();
  const c = document.createElement('canvas');
  c.width = layout.W; c.height = layout.H;
  const x = c.getContext('2d');
  const R = (a, b, w, h, col) => { x.fillStyle = col; x.fillRect(a, b, w, h); };
  // corridor
  for (let ty = 0; ty * TS < layout.H; ty++) for (let tx = 0; tx * TS < layout.W; tx++) R(tx * TS, ty * TS, TS, TS, (tx + ty) % 2 ? p.corridor : p.corridor2);
  for (const room of layout.rooms) drawRoom(x, R, room, p);
  return c;
}

function drawRoom(x, R, room, p) {
  const { ox, oy } = room;
  const accent = room.color || p.metal;
  // floor: wooden planks
  for (let ty = 0; ty < RH; ty++) for (let tx = 0; tx < RW; tx++) {
    const a = tileX(room, tx), b = tileY(room, ty);
    R(a, b, TS, TS, (ty % 2) ? p.floorA : p.floorB);
    R(a, b + TS - 1, TS, 1, shade(p.floorB, 0.8));
    if ((tx + ty * 3) % 4 === 0) R(a + ((ty * 5) % 12), b, 1, TS - 1, shade(p.floorA, 0.85));
  }
  // rug in the area's color under the desks
  R(tileX(room, 0) + 6, tileY(room, 1) + 4, RW * TS - 12, 6 * TS - 8, shade(accent, 0.55));
  R(tileX(room, 0) + 8, tileY(room, 1) + 6, RW * TS - 16, 6 * TS - 12, shade(accent, 0.42));
  // walls
  R(ox, oy, ROOM_W, WALL, p.wall);
  R(ox, oy, ROOM_W, 3, p.wallTop);
  R(ox, oy + WALL - 3, ROOM_W, 3, p.trim);
  R(ox, oy, SIDE, ROOM_H, p.wallTop);
  R(ox + ROOM_W - SIDE, oy, SIDE, ROOM_H, p.wallTop);
  R(ox, oy + ROOM_H - BOTTOM, ROOM_W, BOTTOM, p.wallTop);
  // door (gap in the bottom wall)
  R(tileX(room, DOOR.x), oy + ROOM_H - BOTTOM, 2 * TS, BOTTOM, p.floorB);
  // sign plate with the area color (the name is drawn as text later)
  R(ox + SIDE + 6, oy + 7, 92, 15, p.outline);
  R(ox + SIDE + 7, oy + 8, 90, 13, shade(p.wall, 1.25));
  R(ox + SIDE + 7, oy + 8, 4, 13, accent);
  // window (the sky is drawn every frame, it follows the time of day)
  const wx = ox + ROOM_W - 40;
  R(wx, oy + 6, 32, 36, p.outline);
  R(wx - 2, oy + 42, 36, 3, p.trim);
  // lower band of the wall: whiteboard, clock, a poster in the area's colour and a bookshelf
  const bx = ox + SIDE + 22, by = oy + 27;
  R(bx, by, 48, 16, p.outline);
  R(bx + 1, by + 1, 46, 13, p.board);
  R(bx + 1, by + 14, 46, 2, p.metal);
  const ink = [p.shirt[1], p.shirt[3], p.outline];
  for (let i = 0; i < 4; i++) R(bx + 4, by + 3 + i * 3, 8 + ((hash(room.key + i) % 9)), 1, ink[i % 3]);
  R(bx + 3, by + 13, 4, 1, p.shirt[3]);
  R(bx + 9, by + 13, 4, 1, p.shirt[1]);
  const cx = ox + SIDE + 82, cy = oy + 35;
  for (const [dy, w] of [[-6, 6], [-5, 10], [-4, 12], [-3, 12], [-2, 14], [-1, 14], [0, 14], [1, 14], [2, 12], [3, 12], [4, 10], [5, 6]]) R(cx - w / 2, cy + dy, w, 1, p.outline);
  for (const [dy, w] of [[-5, 4], [-4, 8], [-3, 10], [-2, 10], [-1, 12], [0, 12], [1, 10], [2, 10], [3, 8], [4, 4]]) R(cx - w / 2, cy + dy, w, 1, p.board);
  for (const [dx, dy] of [[0, -4], [4, 0], [0, 3], [-5, 0]]) R(cx + dx, cy + dy, 1, 1, p.metal);
  const px = ox + SIDE + 94, py = oy + 27;
  R(px, py, 36, 16, p.desk);
  R(px + 2, py + 2, 32, 12, shade(accent, 1.35));
  for (let i = 0; i < 16; i++) { const hgt = Math.max(0, 7 - Math.abs(i - 8)); R(px + 4 + i, py + 14 - hgt, 1, hgt, shade(accent, 0.7)); }
  for (let i = 0; i < 12; i++) { const hgt = Math.max(0, 5 - Math.abs(i - 6)); R(px + 18 + i, py + 14 - hgt, 1, hgt, shade(accent, 0.85)); }
  R(px + 26, py + 4, 3, 3, p.sun);
  // bookshelves: one, and more along a wider wall up to the window
  for (let shx = ox + SIDE + 138, n = 0; n === 0 || shx + 44 <= ox + ROOM_W - 46; shx += 60, n++) {
    const shy = oy + 25;
    R(shx, shy, 44, 20, p.deskDark);
    R(shx + 1, shy + 1, 42, 18, shade(p.wall, 0.8));
    R(shx, shy + 9, 44, 2, p.desk);
    R(shx, shy + 18, 44, 2, p.desk);
    for (const [row, top] of [[0, shy + 2], [1, shy + 11]]) {
      let x0 = shx + 2;
      for (let i = 0; x0 < shx + 40; i++) {
        const h = hash(`${room.key}b${n || ''}${row}${i}`);
        const w = 2 + (h % 3), hgt = 5 + ((h >>> 3) % 3);
        if ((h >>> 6) % 7 === 0) { x0 += 3; continue; } // a gap
        if (x0 + w > shx + 42) break;
        R(x0, top + 7 - hgt, w, hgt, p.shirt[(h >>> 9) % p.shirt.length]);
        R(x0, top + 7 - hgt, w, 1, shade(p.shirt[(h >>> 9) % p.shirt.length], 1.25));
        x0 += w + ((h >>> 12) % 2);
      }
    }
  }
  // desks with a laptop each
  for (const d of DESKS) {
    const a = tileX(room, d.x), b = tileY(room, d.y);
    R(a + 1, b + 14, 3 * TS - 2, 2, 'rgba(0,0,0,.28)');
    R(a, b + 2, 3 * TS, 12, p.outline);
    R(a + 1, b + 3, 3 * TS - 2, 6, p.deskTop);
    R(a + 1, b + 9, 3 * TS - 2, 4, p.desk);
    R(a + 1, b + 12, 3 * TS - 2, 1, p.deskDark);
    // papers and a mug, varying per desk
    const k = hash(`${room.key}${d.x}${d.y}`);
    if (k % 3) R(a + 4 + (k % 5), b + 4, 6, 4, p.mug);
    if (k % 2) { R(a + 38, b + 3, 4, 4, p.outline); R(a + 39, b + 4, 2, 2, p.mug); }
  }
  // lounge: sofa, coffee machine, plants
  const sx = tileX(room, SOFA.x), sy = tileY(room, SOFA.y);
  R(sx, sy - 4, SOFA.w * TS, 8, p.outline);
  R(sx + 1, sy - 3, SOFA.w * TS - 2, 6, shade(p.sofa, 0.8));
  R(sx, sy + 3, SOFA.w * TS, 12, p.outline);
  R(sx + 1, sy + 4, SOFA.w * TS - 2, 10, p.sofa);
  for (let i = 1; i < SOFA.w; i++) R(sx + i * TS, sy + 5, 1, 8, shade(p.sofa, 0.75));
  const mx = tileX(room, RW - 1), my = tileY(room, 6);
  R(mx + 2, my - 8, 12, 22, p.outline);
  R(mx + 3, my - 7, 10, 20, p.machine);
  R(mx + 5, my - 4, 6, 4, p.screenOff);
  R(mx + 6, my + 4, 4, 3, p.mug);
  R(mx + 10, my - 6, 1, 1, p.led);
  for (const [tx, ty] of [[0, 7], [RW - 1, 0]]) {
    const a = tileX(room, tx), b = tileY(room, ty);
    R(a + 4, b + 9, 8, 7, p.pot);
    R(a + 3, b + 9, 10, 2, shade(p.pot, 1.2));
    R(a + 3, b - 1, 10, 10, p.plant);
    R(a + 5, b - 3, 6, 4, p.plant);
    R(a + 5, b + 1, 2, 2, p.plantLight);
    R(a + 9, b - 2, 2, 2, p.plantLight);
  }
  // water cooler, printer and a floor lamp beside the sofa
  {
    const a = tileX(room, COOLER.x), b = tileY(room, COOLER.y);
    R(a + 3, b - 1, 10, 16, p.outline);
    R(a + 4, b, 8, 14, p.machine);
    R(a + 5, b + 3, 2, 2, p.shirt[3]);
    R(a + 9, b + 3, 2, 2, p.water);
    R(a + 4, b - 11, 8, 11, p.outline);
    R(a + 5, b - 10, 6, 9, p.water);
    R(a + 5, b - 10, 2, 9, shade(p.water, 1.18));
  }
  {
    const a = tileX(room, PRINTER.x), b = tileY(room, PRINTER.y);
    R(a + 1, b - 1, 14, 15, p.outline);
    R(a + 2, b, 12, 13, p.machine);
    R(a + 3, b + 2, 10, 2, p.outline);
    R(a + 3, b + 8, 10, 4, shade(p.machine, 0.8));
    R(a + 11, b + 5, 2, 1, p.led);
  }
  {
    const a = tileX(room, LAMP.x), b = tileY(room, LAMP.y);
    R(a + 5, b + 12, 6, 2, p.outline);
    R(a + 7, b - 6, 2, 18, p.outline);
    R(a + 3, b - 13, 10, 8, p.outline);
    R(a + 4, b - 12, 8, 6, p.lamp);
    R(a + 4, b - 7, 8, 1, shade(p.lamp, 0.75));
  }
}

// ---------------------------------------------------------------- walking (BFS on the room's tiles)
const blocked = (tx, ty) => tx < 0 || ty < 0 || tx >= RW || ty >= RH
  || DESKS.some(d => ty === d.y && tx >= d.x && tx < d.x + 3)
  || (tx === RW - 1 && (ty === 6 || ty === 0)) || (tx === 0 && ty === 7)
  || [COOLER, PRINTER, LAMP].some(f => f.x === tx && f.y === ty);
function route(from, to) {
  const key = (x, y) => y * RW + x;
  const prev = new Map([[key(from.x, from.y), null]]);
  const queue = [from];
  while (queue.length) {
    const cur = queue.shift();
    if (cur.x === to.x && cur.y === to.y) break;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const n = { x: cur.x + dx, y: cur.y + dy };
      const k = key(n.x, n.y);
      if (prev.has(k)) continue;
      if (blocked(n.x, n.y) && !(n.x === to.x && n.y === to.y)) continue;
      prev.set(k, cur);
      queue.push(n);
    }
  }
  const path = [];
  for (let c = to; c && prev.has(key(c.x, c.y)); c = prev.get(key(c.x, c.y))) path.unshift(c);
  return path.length ? path.slice(1) : [to];
}

// ---------------------------------------------------------------- characters
const people = new Map(); // id → character
// where a session goes in its room: desk seat (working), in front of the desk (waiting), lounge (idle)
function spotsFor(room) {
  const out = new Map();
  const extra = [];
  const atDesk = (s, d) => (s.status === 'working' ? { x: d.x + 1, y: d.y - 1, pose: 'type', dir: 'down', desk: d } : { x: d.x + 1, y: d.y + 1, pose: 'stand', dir: 'down', desk: d });
  const onSeat = l => ({ x: l.x, y: l.y, pose: l.sit ? 'sit' : 'stand', dir: l.face || 'down', seat: l });
  const usedDesks = new Set(), usedSeats = new Set();
  // first, everyone keeps the desk or seat they already have (so a change of state doesn't reshuffle the room)
  for (const s of room.sessions) {
    const g = people.get(s.id)?.room === room.key ? people.get(s.id).goal : null;
    if (s.status !== 'idle' && g?.desk && DESKS.includes(g.desk) && !usedDesks.has(g.desk)) { usedDesks.add(g.desk); out.set(s.id, atDesk(s, g.desk)); }
    else if (s.status === 'idle' && g?.seat && LOUNGE.includes(g.seat) && !usedSeats.has(g.seat)) { usedSeats.add(g.seat); out.set(s.id, onSeat(g.seat)); }
  }
  // then the rest take the first free one; a session started from another one in the room (nested under it
  // in the Claude app) takes the free place closest to it, after it
  const ids = new Set(room.sessions.map(s => s.id));
  const depth = s => { let n = 0; for (let p = s.parent, seen = new Set(); p && ids.has(p) && !seen.has(p); p = room.sessions.find(x => x.id === p).parent) { seen.add(p); n++; } return n; };
  const closest = (list, used, s) => {
    const free = list.filter(x => !used.has(x));
    const p = s.parent && out.get(s.parent);
    if (!p || !free.length) return free[0];
    const d = x => Math.abs(x.x - p.x) + Math.abs(x.y - p.y);
    return free.reduce((b, x) => (d(x) < d(b) ? x : b));
  };
  for (const s of [...room.sessions].sort((a, b) => depth(a) - depth(b))) {
    if (out.has(s.id)) continue;
    const free = s.status === 'idle' ? closest(LOUNGE, usedSeats, s) : closest(DESKS, usedDesks, s);
    if (!free) { extra.push(s); continue; }
    if (s.status === 'idle') { usedSeats.add(free); out.set(s.id, onSeat(free)); } else { usedDesks.add(free); out.set(s.id, atDesk(s, free)); }
  }
  room.extra = extra.length;
  return out;
}

// the outfit of a room's area
const dressOf = key => dressOfArea(key ? S.areas.find(x => x.folder === key) : null);

function syncPeople() {
  const seen = new Set();
  for (const room of layout.rooms) {
    const dress = dressOf(room.key);
    const spots = spotsFor(room);
    for (const s of room.sessions) {
      const spot = spots.get(s.id);
      if (!spot) continue;
      seen.add(s.id);
      let c = people.get(s.id);
      if (!c || c.room !== room.key) {
        const start = c ? { x: DOOR.x, y: DOOR.y } : (reduced() ? spot : { x: DOOR.x, y: DOOR.y });
        c = { id: s.id, look: lookOf(s.id, s.agent, dress), room: room.key, tx: start.x, ty: start.y, px: 0, py: 0, path: [], dir: 'up', leaving: false };
        people.set(s.id, c);
        const r = room;
        c.px = tileX(r, c.tx); c.py = tileY(r, c.ty);
      }
      c.session = s;
      c.leaving = false;
      if (c.look.dk !== dressKey(dress)) c.look = lookOf(s.id, s.agent, dress); // the area changed how it dresses
      if (c.goal && c.goal.x === spot.x && c.goal.y === spot.y) { c.goal = spot; continue; }
      c.goal = spot;
      if (reduced()) { c.tx = spot.x; c.ty = spot.y; c.path = []; const r = layout.rooms.find(x => x.key === c.room); c.px = tileX(r, c.tx); c.py = tileY(r, c.ty); }
      else c.path = route({ x: c.tx, y: c.ty }, spot);
    }
  }
  for (const [id, c] of people) {
    if (seen.has(id) || c.leaving) continue;
    // gone from the room: walk out through the door
    if (reduced() || !layout.rooms.some(r => r.key === c.room)) { people.delete(id); continue; }
    c.leaving = true;
    c.goal = { x: DOOR.x, y: DOOR.y, pose: 'stand', dir: 'down' };
    c.path = route({ x: c.tx, y: c.ty }, c.goal);
  }
}

function step(c, dt) {
  const room = layout.rooms.find(r => r.key === c.room);
  if (!room) return;
  if (!c.path.length) {
    if (c.leaving) people.delete(c.id);
    return;
  }
  const n = c.path[0];
  const gx = tileX(room, n.x), gy = tileY(room, n.y);
  const dx = gx - c.px, dy = gy - c.py;
  const dist = Math.hypot(dx, dy);
  const move = SPEED * dt;
  c.dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up');
  if (dist <= move) { c.px = gx; c.py = gy; c.tx = n.x; c.ty = n.y; c.path.shift(); }
  else { c.px += (dx / dist) * move; c.py += (dy / dist) * move; }
}


// ---------------------------------------------------------------- the room's own life (drawn every frame)
// the sky in the window follows the hour: night, dawn, day, dusk
function drawWindow(room, p, now, tick) {
  const x0 = room.ox + ROOM_W - 39, y0 = room.oy + 7, w = 30, h = 34;
  const d = new Date();
  const hr = d.getHours() + d.getMinutes() / 60;
  const night = hr < 6 || hr >= 19.5, dusk = (hr >= 17.5 && hr < 19.5) || (hr >= 6 && hr < 7.5);
  ctx.save();
  ctx.beginPath(); ctx.rect(x0, y0, w, h); ctx.clip();
  ctx.fillStyle = night ? p.sky : dusk ? p.skyDusk : p.skyDay;
  ctx.fillRect(x0, y0, w, h);
  const seed = hash(room.key) % 97;
  if (night) {
    for (let i = 0; i < 9; i++) {
      const sx = x0 + 2 + ((i * 11 + seed) % 27), sy = y0 + 2 + ((i * 7 + seed) % 28);
      if (reduced() || (tick + i * 3) % 11) { ctx.fillStyle = p.star; ctx.fillRect(sx, sy, 1, 1); }
    }
    ctx.fillStyle = p.moon; ctx.fillRect(x0 + 20, y0 + 5, 5, 5); ctx.fillRect(x0 + 19, y0 + 6, 7, 3);
    ctx.fillStyle = p.sky; ctx.fillRect(x0 + 22, y0 + 4, 4, 4);
  } else {
    // the sun crosses the window during the day; at dusk and dawn it sits low and orange
    const f = Math.max(0, Math.min(1, (hr - 6) / 13.5));
    const sx = x0 + 2 + f * (w - 8), sy = dusk ? y0 + h - 9 : y0 + 4 + Math.abs(f - 0.5) * 16;
    ctx.fillStyle = p.sun; ctx.fillRect(sx + 1, sy, 4, 6); ctx.fillRect(sx, sy + 1, 6, 4);
    const drift = reduced() ? 0 : now / 1000 * 2.2;
    ctx.fillStyle = p.cloud;
    for (let i = 0; i < 2; i++) {
      const cx = x0 - 14 + ((drift + seed * 3 + i * 23) % (w + 18)), cy = y0 + 8 + i * 13;
      ctx.fillRect(cx, cy + 2, 12, 3); ctx.fillRect(cx + 3, cy, 6, 3);
    }
  }
  ctx.restore();
  ctx.fillStyle = p.trim;
  ctx.fillRect(x0 + 14, y0, 1, h);
  ctx.fillRect(x0, y0 + 16, w, 1);
  return night;
}
// the wall clock shows the real time
function drawClock(room, p) {
  const cx = room.ox + SIDE + 82, cy = room.oy + 35;
  const d = new Date();
  const hand = (turns, len, col) => {
    const a = turns * Math.PI * 2 - Math.PI / 2;
    ctx.fillStyle = col;
    for (let r = 0; r <= len; r += 0.5) ctx.fillRect(Math.round(cx + Math.cos(a) * r), Math.round(cy + Math.sin(a) * r), 1, 1);
  };
  hand(((d.getHours() % 12) + d.getMinutes() / 60) / 12, 2.5, p.outline);
  hand(d.getMinutes() / 60, 4, p.outline);
  ctx.fillStyle = p.shirt[3]; ctx.fillRect(cx, cy, 1, 1);
}
// a sticky note on the whiteboard per session of the room: yellow waits for you, blue works
function drawNotes(room, p) {
  const bx = room.ox + SIDE + 22 + 20, by = room.oy + 27 + 2;
  const w = room.sessions.filter(isWaiting).length, k = room.sessions.filter(s => s.status === 'working').length;
  const notes = [...Array(Math.min(w, 8)).fill(p.alert), ...Array(Math.min(k, 8)).fill(p.screenOn)].slice(0, 8);
  notes.forEach((col, i) => {
    const x = bx + (i % 4) * 6, y = by + Math.floor(i / 4) * 6;
    ctx.fillStyle = shade(col, 0.8); ctx.fillRect(x, y + 4, 5, 1);
    ctx.fillStyle = col; ctx.fillRect(x, y, 5, 4);
  });
}
// floor lamp: a warm pool of light when it's dark outside
function drawLampGlow(room, p, night) {
  if (!night) return;
  // the room a little darker at night, so the lamp and the lit screens stand out
  ctx.fillStyle = 'rgba(13,12,20,.24)';
  ctx.fillRect(room.ox + SIDE, room.oy + WALL, ROOM_W - 2 * SIDE, ROOM_H - WALL - BOTTOM);
  const a = tileX(room, LAMP.x) + 8, b = tileY(room, LAMP.y) - 6;
  const g = ctx.createRadialGradient(a, b, 2, a, b + 6, 34);
  g.addColorStop(0, 'rgba(246,217,139,.38)');
  g.addColorStop(1, 'rgba(246,217,139,0)');
  ctx.fillStyle = g;
  ctx.fillRect(a - 36, b - 30, 72, 64);
}
// a page coming out of the printer now and then, while someone in the room works
function drawPrinter(room, p, now) {
  if (reduced() || !room.sessions.some(s => s.status === 'working')) return;
  const ph = ((now / 1000) + (hash(room.key) % 7)) % 9;
  if (ph > 2) return;
  const a = tileX(room, PRINTER.x), b = tileY(room, PRINTER.y);
  const out = Math.min(5, Math.round(ph * 4));
  ctx.fillStyle = p.board; ctx.fillRect(a + 4, b + 3 - out, 8, out + 1);
  ctx.fillStyle = p.metal; ctx.fillRect(a + 5, b + 4 - out, 5, 1);
}
// steam over the mug of whoever is working at that desk
function drawSteam(a, b, tick, i) {
  ctx.fillStyle = 'rgba(250,241,233,.55)';
  for (let j = 0; j < 3; j++) {
    const ph = (tick + j * 2 + i) % 6;
    ctx.fillRect(a + 40 + ((ph + j) % 2), b + 2 - ph, 1, 1);
  }
}
// a little "z" rising over whoever dozes on the sofa (and the cat)
function drawZ(x, y, now, seed, col) {
  const ph = ((now / 1000 + seed % 5) % 3) / 3;
  const zx = Math.round(x + ph * 4), zy = Math.round(y - ph * 9);
  ctx.globalAlpha = 1 - ph;
  ctx.fillStyle = col;
  ctx.fillRect(zx, zy, 3, 1); ctx.fillRect(zx + 1, zy + 1, 1, 1); ctx.fillRect(zx, zy + 2, 3, 1);
  ctx.globalAlpha = 1;
}

// ---------------------------------------------------------------- the office cat
// 12 × 8, facing right: f fur, d darker fur (stripes, closed eyes), e eye
const CAT = {
  walk: [
    ['........f..f', 'f.......ffff', '.f......ffef', '.fffffffffff', '..fdfdfdfff.', '..ffffffff..', '..f.f..f.f..', '..d.d..d.d..'],
    ['........f..f', 'f.......ffff', '.f......ffef', '.fffffffffff', '..fdfdfdfff.', '..ffffffff..', '...f.f..f.f.', '...d.d..d.d.'],
  ],
  sit: [['......f..f..', '......ffff..', '......ffef..', '.....fffff..', '....ffdfff..', '...fffdfff..', 'ff.ffffffff.', '.ffffdffdf..']],
  sleep: [['............', '............', '............', '............', '...ffffff...', '..ffdfdffdff', '.ffffffffffd', '..fffffffff.']],
};
let cat = null;
function catSprite(mode, frame, dir) {
  const key = `cat|${mode}|${frame}|${dir}`;
  if (spriteCache.has(key)) return spriteCache.get(key);
  const p = pal();
  const rows = CAT[mode][frame % CAT[mode].length];
  const c = document.createElement('canvas');
  c.width = 12; c.height = 8;
  const x = c.getContext('2d');
  const col = { f: p.cat, d: p.catDark, e: p.outline };
  rows.forEach((r, y) => {
    const line = dir === 'left' ? r.split('').reverse().join('') : r;
    for (let i = 0; i < 12; i++) if (col[line[i]]) { x.fillStyle = col[line[i]]; x.fillRect(i, y, 1, 1); }
  });
  spriteCache.set(key, c);
  return c;
}
const taken = room => new Set([...people.values()].filter(c => c.room === room.key && c.goal).map(c => `${c.goal.x},${c.goal.y}`));
function catPlan(now) {
  const room = layout.rooms.find(r => r.key === cat.room);
  if (!room) return;
  const busy = taken(room);
  const seats = LOUNGE.filter(l => l.sit && !busy.has(`${l.x},${l.y}`));
  let to = null;
  if (seats.length && Math.random() < 0.3) { to = seats[Math.floor(Math.random() * seats.length)]; cat.next = 'sleep'; }
  else {
    for (let i = 0; i < 20 && !to; i++) {
      const x = Math.floor(Math.random() * RW), y = Math.floor(Math.random() * RH);
      if (!blocked(x, y) && !busy.has(`${x},${y}`)) to = { x, y };
    }
    cat.next = 'sit';
  }
  if (!to) { cat.until = now + 4000; return; }
  cat.path = route({ x: cat.tx, y: cat.ty }, to);
  cat.mode = 'walk';
}
function catStep(dt, now) {
  if (!layout.rooms.length) return;
  if (!cat || !layout.rooms.some(r => r.key === cat.room)) {
    // the cat lives in the busiest room
    const home = [...layout.rooms].sort((a, b) => b.sessions.length - a.sessions.length)[0];
    cat = { room: home.key, tx: 2, ty: 0, px: tileX(home, 2), py: tileY(home, 0), path: [], dir: 'right', mode: 'sit', until: now + 2500, next: 'sit', meow: 0 };
  }
  const room = layout.rooms.find(r => r.key === cat.room);
  if (cat.path.length) {
    const n = cat.path[0];
    const gx = tileX(room, n.x), gy = tileY(room, n.y);
    const dx = gx - cat.px, dy = gy - cat.py, dist = Math.hypot(dx, dy), move = 20 * dt;
    if (Math.abs(dx) > 0.1) cat.dir = dx > 0 ? 'right' : 'left';
    if (dist <= move) { cat.px = gx; cat.py = gy; cat.tx = n.x; cat.ty = n.y; cat.path.shift(); if (!cat.path.length) { cat.mode = cat.next; cat.until = now + (cat.mode === 'sleep' ? 16000 : 3000 + Math.random() * 6000); } }
    else { cat.px += (dx / dist) * move; cat.py += (dy / dist) * move; }
    return;
  }
  // somebody needs its sofa seat: up it gets
  if (cat.mode === 'sleep' && taken(room).has(`${cat.tx},${cat.ty}`)) cat.until = 0;
  if (now >= cat.until) catPlan(now);
}
function catDraw(tick) {
  const mode = cat.path.length ? 'walk' : cat.mode;
  const spr = catSprite(mode, tick, cat.dir);
  const y = cat.py + (mode === 'sleep' ? 2 : 7);
  ctx.fillStyle = 'rgba(0,0,0,.22)';
  ctx.fillRect(cat.px + 3, cat.py + 14, 10, 1);
  ctx.drawImage(spr, Math.round(cat.px + 2), Math.round(y));
  return { x: cat.px + 2, y };
}

// ---------------------------------------------------------------- drawing each frame
let canvas = null, ctx = null, scale = 2, zoom = 0, raf = 0, timer = 0, last = 0, hits = [], hover = null, catHit = null;

const short = (s, n) => (s.length > n ? s.slice(0, n - 1) + '…' : s);

function frame(now) {
  raf = 0;
  if (S.view !== 'office' || !canvas) return;
  const dt = Math.min(0.1, last ? (now - last) / 1000 : 0);
  last = now;
  let moving = false;
  if (!reduced()) {
    for (const c of [...people.values()]) { step(c, dt); if (c.path.length) moving = true; }
    catStep(dt, now);
    if (cat && cat.path.length) moving = true;
  }
  draw(now);
  // smooth while someone (or the cat) walks; otherwise a few frames a second is enough for typing, steam,
  // clouds and stars (the art moves in 260 ms steps). Reduced motion: once a minute, for the clock.
  if (reduced()) { timer = setTimeout(() => { timer = 0; kick(); }, 60000); return; }
  if (moving && !document.hidden) raf = requestAnimationFrame(frame);
  else timer = setTimeout(() => { timer = 0; kick(); }, document.hidden ? 2000 : 140);
}

function draw(now) {
  const p = pal();
  const dpr = window.devicePixelRatio || 1;
  const k = scale * dpr;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.setTransform(k, 0, 0, k, 0, 0);
  ctx.drawImage(staticLayer, 0, 0);
  const tick = Math.floor(now / 260);
  // laptops: lit when someone works at the desk
  for (const room of layout.rooms) {
    const night = drawWindow(room, p, now, tick);
    drawClock(room, p);
    drawNotes(room, p);
    drawLampGlow(room, p, night);
    drawPrinter(room, p, now);
    const busy = new Set([...people.values()].filter(c => c.room === room.key && !c.path.length && c.goal && c.goal.desk && c.session && c.session.status === 'working').map(c => c.goal.desk));
    for (const d of DESKS) {
      const a = tileX(room, d.x) + 18, b = tileY(room, d.y);
      ctx.fillStyle = p.outline; ctx.fillRect(a - 1, b - 3, 14, 9);
      ctx.fillStyle = busy.has(d) ? p.screenOn : p.metal; ctx.fillRect(a, b - 2, 12, 7);
      if (busy.has(d) && !reduced()) {
        ctx.fillStyle = p.outline; ctx.fillRect(a + 2 + (tick % 4) * 2, b, 2, 1); ctx.fillRect(a + 2, b + 2, 4 + (tick % 3) * 2, 1);
        const k = hash(`${room.key}${d.x}${d.y}`);
        if (k % 2) drawSteam(a - 18, b, tick, d.x);
      }
    }
    // empty rooms with the lights off
    if (!room.sessions.length) { ctx.fillStyle = p.night; ctx.globalAlpha = 0.5; ctx.fillRect(room.ox, room.oy, ROOM_W, ROOM_H); ctx.globalAlpha = 1; }
  }
  // characters, back to front
  hits = [];
  const list = [...people.values()].filter(c => layout.rooms.some(r => r.key === c.room));
  if (cat && layout.rooms.some(r => r.key === cat.room)) list.push({ isCat: true, py: cat.py + 1 });
  list.sort((a, b) => a.py - b.py);
  catHit = null;
  for (const c of list) {
    if (c.isCat) {
      const at = catDraw(tick);
      catHit = { x: at.x * scale, y: at.y * scale, w: 12 * scale, h: 8 * scale };
      if (!reduced() && !cat.path.length && cat.mode === 'sleep') drawZ(at.x + 9, at.y - 1, now, 3, p.star);
      continue;
    }
    const walking = c.path.length > 0;
    const pose = walking ? (tick % 2 ? 'step' : 'stand') : (c.goal ? c.goal.pose : 'stand');
    const dir = walking ? c.dir : (c.goal ? c.goal.dir : 'down');
    const spr = sprite(c.look, dir, pose);
    const s = c.session || {};
    let x = c.px, y = c.py + TS - spr.height;
    if (pose === 'type') y = c.py + 5 + (!reduced() && tick % 2 ? 1 : 0) - 11; // sits behind the desk
    if (pose === 'sit') y = c.py + 2;
    if (!walking && s.status === 'waiting' && !reduced()) y -= (tick % 4 === 0 ? 1 : 0);
    ctx.fillStyle = 'rgba(0,0,0,.25)';
    if (pose !== 'type') ctx.fillRect(x + 3, c.py + TS - 2, 10, 2);
    ctx.drawImage(spr, Math.round(x), Math.round(y));
    // helpers (subagents) as small characters typing beside it
    if (pose === 'type' && s.helpers) {
      [17, -9, 24].slice(0, Math.min(3, s.helpers)).forEach((dx, i) => {
        const mini = sprite(lookOf(`${c.id}:${i}`, c.session && c.session.agent, c.look.dress), 'down', 'type');
        ctx.drawImage(mini, Math.round(x + dx), Math.round(c.py + 7 - (!reduced() && (tick + i) % 2 ? 1 : 0)), 8, mini.height / 2);
      });
    }
    if (pose === 'sit' && s.status === 'idle' && !reduced()) drawZ(x + 12, y - 1, now, hash(c.id), p.star);
    hits.push({ id: c.id, x: x * scale, y: y * scale, w: 16 * scale, h: spr.height * scale, c, top: y, walking });
  }
  // text layer at screen resolution
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.textBaseline = 'middle';
  for (const room of layout.rooms) {
    ctx.font = `600 ${Math.max(12, 5.5 * scale)}px ${p.font}`;
    ctx.fillStyle = p.bubble;
    // the name fits its plate and the count fits before the window; a small room shows only the name
    ctx.fillText(fitText(short(room.name, 16), 82 * scale), (room.ox + SIDE + 14) * scale, (room.oy + 14.5) * scale);
    const n = room.sessions.length;
    ctx.font = `500 ${Math.max(11, 4.5 * scale)}px ${p.font}`;
    ctx.fillStyle = p.star;
    const sub = n ? tn(n, '{n} sessão', '{n} sessões') + (room.extra ? ' · ' + t('{n} fora da sala', { n: room.extra }) : '') : t('Ninguém aqui');
    const subW = (ROOM_W - 44 - SIDE - 102) * scale;
    if (ctx.measureText(sub.slice(0, 8)).width <= subW) ctx.fillText(fitText(sub, subW), (room.ox + SIDE + 102) * scale, (room.oy + 14.5) * scale);
  }
  // the hovered one last, so its full name and bubble stay on top
  const order = [...hits].sort((a, b) => (a.id === hover) - (b.id === hover));
  const room = 4 * TS * scale - 6; // the space between two desks
  for (const h of order) {
    const s = h.c.session || {};
    const cx = h.x + h.w / 2;
    const labelY = h.y + h.h + 7;
    const isHover = hover === h.id;
    const maxW = isHover ? 280 : room;
    // name under the character (the ones resting in the lounge only on hover: the sofa is too tight for names)
    if (s.status === 'idle' && !isHover && !h.walking) continue;
    const waiting = !h.walking && s.status === 'waiting';
    ctx.font = `600 ${Math.max(10.5, 4.2 * scale)}px ${p.font}`;
    const name = fitText((waiting ? '! ' : '') + (s.title || ''), maxW - 8);
    const nw = ctx.measureText(name).width + 8;
    ctx.fillStyle = waiting ? p.alert : isHover ? p.bubble : 'rgba(13,12,20,.78)';
    roundRect(cx - nw / 2, labelY - 7, nw, 14, 4); ctx.fill();
    ctx.fillStyle = waiting ? p.alertInk : isHover ? p.bubbleInk : p.bubble;
    ctx.textAlign = 'center';
    ctx.fillText(name, cx, labelY);
    // bubble above the head: what it is doing, or the question it is waiting on (hover)
    if (waiting) bubble(cx, h.y - 6, isHover ? (s.question || t('Esperando você')) : '!', p.alert, p.alertInk, maxW);
    else if (!h.walking && s.status === 'working') bubble(cx, h.y - 6, activityText(s), p.bubble, p.bubbleInk, maxW);
    ctx.textAlign = 'left';
  }
  if (catHit && cat && now < cat.meow) { bubble(catHit.x + catHit.w / 2, catHit.y - 2, t('Miau'), p.bubble, p.bubbleInk, 120); ctx.textAlign = 'left'; }
}
// cuts text with "…" to fit a width in screen pixels (uses the current font)
function fitText(text, maxW) {
  if (ctx.measureText(text).width <= maxW) return text;
  let lo = 0, hi = text.length;
  while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (ctx.measureText(text.slice(0, mid) + '…').width <= maxW) lo = mid; else hi = mid - 1; }
  return text.slice(0, Math.max(1, lo)).trimEnd() + '…';
}
function roundRect(x, y, w, h, r) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); }
function bubble(cx, bottom, text, bg, ink, maxW) {
  const p = pal();
  ctx.font = `${text === '!' ? 800 : 600} ${Math.max(10.5, 4.2 * scale)}px ${p.font}`;
  const label = fitText(text, maxW - 12);
  const w = Math.max(16, ctx.measureText(label).width + 12), h = 16;
  ctx.fillStyle = bg;
  roundRect(cx - w / 2, bottom - h - 4, w, h, 5); ctx.fill();
  ctx.beginPath(); ctx.moveTo(cx - 4, bottom - 4); ctx.lineTo(cx + 4, bottom - 4); ctx.lineTo(cx, bottom + 1); ctx.fill();
  ctx.fillStyle = ink;
  ctx.textAlign = 'center';
  ctx.fillText(label, cx, bottom - h / 2 - 4);
}

// ---------------------------------------------------------------- the view
function counts() {
  const all = S.area ? sessionsFor(S.area) : S.csess.enabled ? S.csess.sessions : [];
  return { waiting: all.filter(isWaiting).length, working: all.filter(s => s.status === 'working').length };
}

export function renderOffice() {
  const el = $('#office');
  if (!el || !S.root) return;
  if (!S.csess.enabled) {
    stop();
    el.innerHTML = `<div class="office-inner"><div class="office-off">
      <span class="office-off-ico">${svg('<rect x="3" y="7" width="18" height="13" rx="1.5"/><path d="M3 11h18M8 7V4h8v3M9 15h1M14 15h1"/>', 28)}</span>
      <h1>${t('Escritório')}</h1>
      <p>${t('Cada cliente vira uma sala e cada sessão do Claude Code ou do Codex deste computador vira alguém trabalhando nela. Ligue as sessões dos agentes para abrir o escritório.')}</p>
      <button class="btn primary small" data-act="sessions">${t('Ligar as sessões dos agentes')}</button>
    </div></div>`;
    return;
  }
  const c = counts();
  if (!el.querySelector('canvas')) {
    el.innerHTML = `<div class="office-inner">
      <header class="office-head">
        <div><h1>${t('Escritório')}</h1><p class="office-sum"></p></div>
        <span class="grow"></span>
        <button class="icon-btn" data-zoom="-1" title="${t('Diminuir')}">${svg('<path d="M5 12h14"/>', 15)}</button>
        <button class="icon-btn" data-zoom="1" title="${t('Aumentar')}">${svg('<path d="M12 5v14M5 12h14"/>', 15)}</button>
        <button class="btn small" data-act="dress">${t('Personalizar')}</button>
        <button class="btn small" data-act="sessions">${t('Pastas e sessões')}</button>
      </header>
      <div class="office-stage"><canvas aria-label="${t('Escritório com as sessões dos agentes')}"></canvas></div>
      <p class="office-foot">${t('Cada boneco é uma sessão: os de boné são do Codex e os outros, do Claude Code. Na mesa, trabalhando; de pé com “!”, esperando você; no sofá, parou há pouco. Clique para ver os detalhes.')}</p>
    </div>`;
    canvas = el.querySelector('canvas');
    ctx = canvas.getContext('2d');
    canvas.addEventListener('mousemove', onMove);
    canvas.addEventListener('mouseleave', () => { hover = null; canvas.style.cursor = ''; kick(); });
    canvas.addEventListener('click', e => {
      const h = hitAt(e);
      if (h) { sessionPanel(h.id); return; }
      if (onCat(e)) { cat.meow = performance.now() + 1600; if (cat.mode === 'sleep') cat.until = 0; kick(); }
    });
  }
  el.querySelector('.office-sum').textContent = [
    c.waiting ? tn(c.waiting, '{n} esperando você', '{n} esperando você') : t('ninguém esperando você'),
    c.working && tn(c.working, '{n} trabalhando', '{n} trabalhando'),
  ].filter(Boolean).join(' · ');
  layoutNow();
}

function layoutNow() {
  const stage = $('#office .office-stage');
  if (!stage || !canvas) return;
  const dpr = window.devicePixelRatio || 1;
  // the space left on screen: the stage's width, and the height below the header minus the line under it
  const el = $('#office');
  const foot = el.querySelector('.office-foot');
  const pad = parseFloat(getComputedStyle(el.querySelector('.office-inner')).paddingBottom) || 0;
  const top = stage.getBoundingClientRect().top - el.getBoundingClientRect().top + el.scrollTop;
  const availW = Math.max(160, stage.clientWidth);
  const availH = Math.max(160, el.clientHeight - top - (foot ? foot.offsetHeight + parseFloat(getComputedStyle(foot).marginTop || 0) : 0) - pad - 2);
  layout = buildLayout(availW, availH);
  // device pixels per art pixel: whole ones keep the art crisp, unless that wastes much of the screen;
  // never wider than the stage (no sideways scroll); taller only when zoomed in
  const fitW = (availW * dpr) / layout.W;
  const fit = Math.min(fitW, (availH * dpr) / layout.H);
  const whole = Math.floor(fit);
  let k = whole >= 1 && whole / fit >= 0.8 ? whole : fit;
  if (zoom) k = Math.max(1, Math.floor(fit) + zoom);
  scale = Math.min(k, fitW) / dpr;
  // space left on the sides at this size: the rooms grow into it a tile at a time, so the screen
  // doesn't get bars (not when zoomed in, which needs that room to grow)
  if (zoom <= 0) {
    const extra = Math.min(MAX_EXTRA, Math.floor((availW / scale - layout.W) / (layout.cols * TS)));
    if (extra > 0) layout = buildLayout(availW, availH, extra);
  }
  canvas.style.width = `${layout.W * scale}px`;
  canvas.style.height = `${layout.H * scale}px`;
  canvas.width = Math.round(layout.W * scale * dpr);
  canvas.height = Math.round(layout.H * scale * dpr);
  staticLayer = drawStatic();
  // the rooms may have moved or changed width: put everyone back on their tile in the new place
  for (const c of [...people.values(), cat].filter(Boolean)) {
    const r = layout.rooms.find(x => x.key === c.room);
    if (!r) continue;
    c.tx = Math.min(c.tx, RW - 2);
    c.px = tileX(r, c.tx); c.py = tileY(r, c.ty);
    if (c.path.length) c.path = route({ x: c.tx, y: c.ty }, c.path[c.path.length - 1]);
  }
  syncPeople();
  kick();
}

function kick() {
  if (timer) { clearTimeout(timer); timer = 0; }
  if (!raf && S.view === 'office') { last = 0; raf = requestAnimationFrame(frame); }
}
function stop() { if (raf) cancelAnimationFrame(raf); if (timer) clearTimeout(timer); raf = 0; timer = 0; canvas = null; ctx = null; }

function hitAt(e) {
  const r = canvas.getBoundingClientRect();
  const x = e.clientX - r.left, y = e.clientY - r.top;
  for (let i = hits.length - 1; i >= 0; i--) { const h = hits[i]; if (x >= h.x && x <= h.x + h.w && y >= h.y && y <= h.y + h.h + 14) return h; }
  return null;
}
function onCat(e) {
  if (!catHit) return false;
  const r = canvas.getBoundingClientRect();
  const x = e.clientX - r.left, y = e.clientY - r.top;
  return x >= catHit.x - 4 && x <= catHit.x + catHit.w + 4 && y >= catHit.y - 4 && y <= catHit.y + catHit.h + 4;
}
function onMove(e) {
  const h = hitAt(e);
  const id = h ? h.id : null;
  canvas.style.cursor = h || onCat(e) ? 'pointer' : '';
  canvas.title = h && h.c.session ? h.c.session.title + (h.c.session.parent ? `
${t('Aberta a partir de')}: ${h.c.session.parentTitle || t('Sessão principal')}` : '') : '';
  if (id !== hover) { hover = id; kick(); }
}

$('#office').addEventListener('click', e => {
  const z = e.target.closest('[data-zoom]');
  if (z) { zoom = Math.max(-4, Math.min(6, zoom + Number(z.dataset.zoom))); layoutNow(); return; }
  if (e.target.closest('[data-act="dress"]')) { dressDialog(); return; }
  const a = e.target.closest('[data-act="sessions"]');
  if (a) sessionsDialog();
});
// the window, the sidebar or the panel beside it changed the space: fit again
new ResizeObserver(() => { if (S.view === 'office' && canvas) layoutNow(); }).observe($('#office'));
