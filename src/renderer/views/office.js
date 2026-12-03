// The Office: a pixel-art floor with one room per client area and one character per Claude Code or Codex
// session (Codex ones wear a cap).
// Working sessions sit at a desk and type, sessions waiting for you stand up with a "!" and the ones that
// stopped recently rest in the lounge. Clicking a character opens the session panel. Prototype: the art is
// drawn in code (canvas), colors come from the --px-* tokens and the area colors; text is drawn at screen
// resolution so it stays sharp at any zoom.
import { t, tn } from '../../core/i18n/index.js';
import { isWaiting, pickSessions, sessionPanel, sessionsDialog, sessionsFor } from '../connections/sessions.js';
import { $ } from '../lib/dom.js';
import { svg } from '../lib/icons.js';
import { S } from '../lib/state.js';

const TS = 16; // tile, in world pixels
const RW = 14, RH = 8; // room floor, in tiles
const WALL = 2 * TS; // wall face above the floor
const SIDE = 4, BOTTOM = 4; // thin side and bottom walls
const ROOM_W = RW * TS + 2 * SIDE;
const ROOM_H = WALL + RH * TS + BOTTOM;
const GAP = TS / 2; // corridor between rooms
const DESKS = [0, 1, 2, 3, 4, 5].map(i => ({ x: 1 + (i % 3) * 4, y: i < 3 ? 2 : 5 })); // 3 tiles wide
const SOFA = { x: 8, y: 7, w: 3 };
const LOUNGE = [{ x: 8, y: 7, sit: true }, { x: 9, y: 7, sit: true }, { x: 10, y: 7, sit: true }, { x: 12, y: 7, face: 'right' }, { x: 12, y: 5, face: 'right' }];
const DOOR = { x: 5, y: 7 };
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
  const rows = [...head, ...(pose === 'type' ? BODY.type : BODY[d])];
  if (pose !== 'sit' && pose !== 'type') rows.push(...LEGS[side ? 'side' : 'front'][pose === 'step' ? 'step' : 'stand']);
  const colors = { o: p.outline, h: look.hair, H: shade(look.hair, 0.72), s: look.skin, S: shade(look.skin, 0.84), e: p.outline, c: look.shirt, C: shade(look.shirt, 0.78), k: look.cap, K: look.cap && shade(look.cap, 0.74), p: p.pants, P: shade(p.pants, 0.75), b: p.shoe };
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
function lookOf(id, agent) {
  const p = pal(), h = hash(id);
  const cap = agent === 'codex' ? p.cap : '';
  return { key: `${h}${cap ? 'c' : ''}`, cap, skin: p.skin[h % p.skin.length], hair: p.hair[(h >>> 4) % p.hair.length], shirt: p.shirt[(h >>> 9) % p.shirt.length] };
}

// ---------------------------------------------------------------- the floor (static layer)
let layout = null; // { rooms, cols, rows, W, H }
let staticLayer = null;

function roomsNow() {
  const rooms = [];
  const vis = g => pickSessions(sessionsFor(g), { recent: true });
  if (!S.areas.length) rooms.push({ key: '', name: t('Tudo'), color: null, sessions: vis(null) });
  else {
    for (const a of S.areas) rooms.push({ key: a.folder, name: a.name, color: a.color, sessions: vis(a) });
    const loose = vis(null);
    if (loose.length) rooms.push({ key: '', name: t('Recepção'), color: null, sessions: loose });
  }
  return rooms;
}

// as many rooms side by side as fit with at least 2 device pixels per art pixel
function buildLayout(availW, dpr) {
  const rooms = roomsNow();
  let cols = Math.min(rooms.length, 3) || 1;
  const width = c => c * ROOM_W + (c + 1) * GAP;
  while (cols > 1 && Math.floor((availW * dpr) / width(cols)) < 2) cols--;
  const rows = Math.ceil(rooms.length / cols);
  rooms.forEach((r, i) => { r.ox = GAP + (i % cols) * (ROOM_W + GAP); r.oy = GAP + Math.floor(i / cols) * (ROOM_H + GAP); });
  return { rooms, cols, rows, W: width(cols), H: rows * ROOM_H + (rows + 1) * GAP };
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
  // two windows with a night sky
  for (const wx of [ox + ROOM_W - 40]) {
    R(wx, oy + 6, 32, 18, p.outline);
    R(wx + 1, oy + 7, 30, 16, p.sky);
    for (let i = 0; i < 6; i++) R(wx + 3 + ((i * 11 + wx) % 26), oy + 9 + ((i * 7) % 12), 1, 1, p.star);
    R(wx + 15, oy + 7, 1, 16, p.trim);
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
  const mx = tileX(room, 13), my = tileY(room, 6);
  R(mx + 2, my - 8, 12, 22, p.outline);
  R(mx + 3, my - 7, 10, 20, p.machine);
  R(mx + 5, my - 4, 6, 4, p.screenOff);
  R(mx + 6, my + 4, 4, 3, p.mug);
  R(mx + 10, my - 6, 1, 1, p.led);
  for (const [tx, ty] of [[0, 7], [13, 0]]) {
    const a = tileX(room, tx), b = tileY(room, ty);
    R(a + 4, b + 9, 8, 7, p.pot);
    R(a + 3, b + 9, 10, 2, shade(p.pot, 1.2));
    R(a + 3, b - 1, 10, 10, p.plant);
    R(a + 5, b - 3, 6, 4, p.plant);
    R(a + 5, b + 1, 2, 2, p.plantLight);
    R(a + 9, b - 2, 2, 2, p.plantLight);
  }
}

// ---------------------------------------------------------------- walking (BFS on the room's tiles)
const blocked = (tx, ty) => tx < 0 || ty < 0 || tx >= RW || ty >= RH
  || DESKS.some(d => ty === d.y && tx >= d.x && tx < d.x + 3)
  || (tx === 13 && (ty === 6 || ty === 0)) || (tx === 0 && ty === 7);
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
    if (s.status !== 'idle' && g?.desk && !usedDesks.has(g.desk)) { usedDesks.add(g.desk); out.set(s.id, atDesk(s, g.desk)); }
    else if (s.status === 'idle' && g?.seat && !usedSeats.has(g.seat)) { usedSeats.add(g.seat); out.set(s.id, onSeat(g.seat)); }
  }
  // then the rest take the first free one
  for (const s of room.sessions) {
    if (out.has(s.id)) continue;
    const free = s.status === 'idle' ? LOUNGE.find(l => !usedSeats.has(l)) : DESKS.find(d => !usedDesks.has(d));
    if (!free) { extra.push(s); continue; }
    if (s.status === 'idle') { usedSeats.add(free); out.set(s.id, onSeat(free)); } else { usedDesks.add(free); out.set(s.id, atDesk(s, free)); }
  }
  room.extra = extra.length;
  return out;
}

function syncPeople() {
  const seen = new Set();
  for (const room of layout.rooms) {
    const spots = spotsFor(room);
    for (const s of room.sessions) {
      const spot = spots.get(s.id);
      if (!spot) continue;
      seen.add(s.id);
      let c = people.get(s.id);
      if (!c || c.room !== room.key) {
        const start = c ? { x: DOOR.x, y: DOOR.y } : (reduced() ? spot : { x: DOOR.x, y: DOOR.y });
        c = { id: s.id, look: lookOf(s.id, s.agent), room: room.key, tx: start.x, ty: start.y, px: 0, py: 0, path: [], dir: 'up', leaving: false };
        people.set(s.id, c);
        const r = room;
        c.px = tileX(r, c.tx); c.py = tileY(r, c.ty);
      }
      c.session = s;
      c.leaving = false;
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

// ---------------------------------------------------------------- drawing each frame
let canvas = null, ctx = null, scale = 2, zoom = 0, raf = 0, timer = 0, last = 0, hits = [], hover = null;

function activityText(s) {
  const a = s.activity;
  if (s.helpers > 1) return t('Com {n} ajudantes', { n: s.helpers });
  if (!a) return t('Pensando');
  if (a.kind === 'edit') return a.file ? t('Editando {file}', { file: a.file }) : t('Editando');
  if (a.kind === 'read') return a.file ? t('Lendo {file}', { file: a.file }) : t('Lendo');
  if (a.kind === 'search') return t('Procurando no código');
  if (a.kind === 'run') return t('Rodando um comando');
  if (a.kind === 'web') return t('Pesquisando na web');
  if (a.kind === 'agent') return s.helpers ? t('Com um ajudante') : t('Trabalhando');
  return t('Trabalhando');
}
const short = (s, n) => (s.length > n ? s.slice(0, n - 1) + '…' : s);

function frame(now) {
  raf = 0;
  if (S.view !== 'office' || !canvas) return;
  const dt = Math.min(0.1, last ? (now - last) / 1000 : 0);
  last = now;
  let moving = false;
  if (!reduced()) for (const c of [...people.values()]) { step(c, dt); if (c.path.length) moving = true; }
  draw(now);
  // smooth while someone walks; while they only type or wait, a few frames a second is enough (the art
  // moves in 260 ms steps); nothing moving, no timer at all. Reduced motion: redrawn only on changes.
  if (reduced()) return;
  if (moving) raf = requestAnimationFrame(frame);
  else if ([...people.values()].some(c => c.session && c.session.status !== 'idle')) timer = setTimeout(() => { timer = 0; kick(); }, 130);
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
    const busy = new Set([...people.values()].filter(c => c.room === room.key && !c.path.length && c.goal && c.goal.desk && c.session && c.session.status === 'working').map(c => c.goal.desk));
    for (const d of DESKS) {
      const a = tileX(room, d.x) + 18, b = tileY(room, d.y);
      ctx.fillStyle = p.outline; ctx.fillRect(a - 1, b - 3, 14, 9);
      ctx.fillStyle = busy.has(d) ? p.screenOn : p.metal; ctx.fillRect(a, b - 2, 12, 7);
      if (busy.has(d) && !reduced()) { ctx.fillStyle = p.outline; ctx.fillRect(a + 2 + (tick % 4) * 2, b, 2, 1); ctx.fillRect(a + 2, b + 2, 4 + (tick % 3) * 2, 1); }
    }
    // empty rooms with the lights off
    if (!room.sessions.length) { ctx.fillStyle = p.night; ctx.globalAlpha = 0.5; ctx.fillRect(room.ox, room.oy, ROOM_W, ROOM_H); ctx.globalAlpha = 1; }
  }
  // characters, back to front
  hits = [];
  const list = [...people.values()].filter(c => layout.rooms.some(r => r.key === c.room)).sort((a, b) => a.py - b.py);
  for (const c of list) {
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
        const mini = sprite(lookOf(`${c.id}:${i}`, c.session && c.session.agent), 'down', 'type');
        ctx.drawImage(mini, Math.round(x + dx), Math.round(c.py + 7 - (!reduced() && (tick + i) % 2 ? 1 : 0)), 8, mini.height / 2);
      });
    }
    hits.push({ id: c.id, x: x * scale, y: y * scale, w: 16 * scale, h: spr.height * scale, c, top: y, walking });
  }
  // text layer at screen resolution
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.textBaseline = 'middle';
  for (const room of layout.rooms) {
    ctx.font = `600 ${Math.max(12, 5.5 * scale)}px ${p.font}`;
    ctx.fillStyle = p.bubble;
    ctx.fillText(short(room.name, 16), (room.ox + SIDE + 14) * scale, (room.oy + 14.5) * scale);
    const n = room.sessions.length;
    ctx.font = `500 ${Math.max(11, 4.5 * scale)}px ${p.font}`;
    ctx.fillStyle = p.star;
    const sub = n ? tn(n, '{n} sessão', '{n} sessões') + (room.extra ? ' · ' + t('{n} fora da sala', { n: room.extra }) : '') : t('Ninguém aqui');
    ctx.fillText(sub, (room.ox + SIDE + 102) * scale, (room.oy + 14.5) * scale);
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
  const all = S.csess.enabled ? S.csess.sessions : [];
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
        <button class="btn small" data-act="sessions">${t('Pastas e sessões')}</button>
      </header>
      <div class="office-stage"><canvas aria-label="${t('Escritório com as sessões dos agentes')}"></canvas></div>
      <p class="office-foot">${t('Cada boneco é uma sessão: os de boné são do Codex e os outros, do Claude Code. Na mesa, trabalhando; de pé com “!”, esperando você; no sofá, parou há pouco. Clique para ver os detalhes.')}</p>
    </div>`;
    canvas = el.querySelector('canvas');
    ctx = canvas.getContext('2d');
    canvas.addEventListener('mousemove', onMove);
    canvas.addEventListener('mouseleave', () => { hover = null; canvas.style.cursor = ''; kick(); });
    canvas.addEventListener('click', e => { const h = hitAt(e); if (h) sessionPanel(h.id); });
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
  const avail = stage.clientWidth || 900;
  const dpr = window.devicePixelRatio || 1;
  layout = buildLayout(avail, dpr);
  // whole device pixels per art pixel, so the art stays crisp at any Windows scaling
  const fit = Math.max(1, Math.floor((avail * dpr) / layout.W));
  scale = Math.max(1, Math.min(10, fit + zoom)) / dpr;
  canvas.style.width = `${layout.W * scale}px`;
  canvas.style.height = `${layout.H * scale}px`;
  canvas.width = Math.round(layout.W * scale * dpr);
  canvas.height = Math.round(layout.H * scale * dpr);
  staticLayer = drawStatic();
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
function onMove(e) {
  const h = hitAt(e);
  const id = h ? h.id : null;
  canvas.style.cursor = h ? 'pointer' : '';
  canvas.title = h && h.c.session ? h.c.session.title : '';
  if (id !== hover) { hover = id; kick(); }
}

$('#office').addEventListener('click', e => {
  const z = e.target.closest('[data-zoom]');
  if (z) { zoom = Math.max(-4, Math.min(6, zoom + Number(z.dataset.zoom))); layoutNow(); return; }
  const a = e.target.closest('[data-act="sessions"]');
  if (a) sessionsDialog();
});
window.addEventListener('resize', () => { if (S.view === 'office' && canvas) layoutNow(); });
