// Lantern Labyrinth — game state and loop. You carry a lantern through a
// fogged maze: the map inks in where you walk, stars hide in dead ends,
// violet gates want keys, sentries patrol, portals fold the dark, and the
// exit beacon glows through the fog. Every run is timed, counted and scored.

import {
  TILE, PLAYER_RADIUS, PLAYER_SPEED, SENTRY_SPEED, LANTERN_RADIUS,
  HINT_SECONDS, HINT_COST, STAR_POINTS, PERFECT_CLEAR_BONUS, CATCH_PENALTY, levelRecipe,
} from './config.js';
import { generateMaze, findPath, cellKey } from './maze.js';
import { drawScene, drawMinimap } from './render.js';
import { createInput } from './input.js';
import { sfx, setMuted, isMuted } from './audio.js';

const board = document.getElementById('board');
const ctx = board.getContext('2d');
const minimap = document.getElementById('minimap');
const mapCtx = minimap.getContext('2d');
const el = (id) => document.getElementById(id);

const params = new URLSearchParams(location.search);
const baseSeed = Number(params.get('seed')) || Math.floor(Math.random() * 1e9);
const shotMode = params.get('shot');

const game = {
  state: 'title', // title | playing | paused | complete
  levelIndex: 0,
  recipe: null,
  maze: null,
  player: { x: 0, y: 0, faceX: 1, moving: false, cellX: 0, cellY: 0 },
  explored: new Set(),
  starsLeft: [],
  keysLeft: [],
  gatesShut: [],
  sentries: [],
  particles: [],
  embers: [],
  hintPath: null,
  hintUntil: 0,
  walkPath: null,
  time: 0,
  moves: 0,
  score: 0,
  starsGot: 0,
  keysHeld: 0,
  immuneUntil: 0,
  portalCooldownUntil: 0,
  lastCellKey: '',
  emberTimer: 0,
  stepTimer: 0,
  toastUntil: 0,
};

function cellCenter(cell) {
  return { x: (cell.x + 0.5) * TILE, y: (cell.y + 0.5) * TILE };
}

function startLevel(index, keepScore = true) {
  game.levelIndex = index;
  game.recipe = levelRecipe(index);
  game.maze = generateMaze(game.recipe, baseSeed + index * 7919);
  const start = cellCenter(game.maze.start);
  game.player.x = start.x;
  game.player.y = start.y;
  game.player.faceX = 1;
  game.player.cellX = game.maze.start.x;
  game.player.cellY = game.maze.start.y;
  game.explored = new Set();
  game.starsLeft = [...game.maze.stars];
  game.keysLeft = [...game.maze.keys];
  game.gatesShut = [...game.maze.gates];
  game.sentries = game.maze.sentries.map((s, i) => {
    const first = cellCenter(s.route[0]);
    return {
      route: s.route, seg: 0, dir: 1, x: first.x, y: first.y,
      faceX: 1, phase: i * 1.7,
    };
  });
  game.particles = [];
  game.embers = [];
  game.hintPath = null;
  game.walkPath = null;
  game.time = 0;
  game.moves = 0;
  if (!keepScore) game.score = 0;
  game.starsGot = 0;
  game.keysHeld = 0;
  game.immuneUntil = 0;
  game.portalCooldownUntil = 0;
  game.lastCellKey = cellKey(game.maze.start.x, game.maze.start.y);
  markExplored();
  el('level-name').textContent = `Level ${index + 1} · ${game.recipe.name}`;
  el('level-sub').textContent = game.recipe.brief;
  el('hud-par').textContent = formatTime(game.recipe.par, false);
  updateHud(true);
}

function markExplored() {
  const pcx = game.player.x / TILE;
  const pcy = game.player.y / TILE;
  const r = Math.ceil(LANTERN_RADIUS);
  for (let y = Math.floor(pcy) - r; y <= Math.floor(pcy) + r; y++) {
    for (let x = Math.floor(pcx) - r; x <= Math.floor(pcx) + r; x++) {
      if (x < 0 || y < 0 || x >= game.maze.cols || y >= game.maze.rows) continue;
      const dx = x + 0.5 - pcx;
      const dy = y + 0.5 - pcy;
      if (dx * dx + dy * dy <= LANTERN_RADIUS * LANTERN_RADIUS) {
        game.explored.add(cellKey(x, y));
      }
    }
  }
}

function exploredPct() {
  return Math.round((game.explored.size / (game.maze.cols * game.maze.rows)) * 100);
}

function formatTime(seconds, tenths = true) {
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  const ss = tenths ? s.toFixed(1).padStart(4, '0') : String(Math.floor(s)).padStart(2, '0');
  return `${m}:${ss}`;
}

let lastHud = '';
function updateHud(force = false) {
  const snapshot = [
    formatTime(game.time), game.moves, game.score, game.starsGot,
    game.maze.stars.length, game.keysHeld, exploredPct(),
  ].join('|');
  if (!force && snapshot === lastHud) return;
  lastHud = snapshot;
  el('hud-time').textContent = formatTime(game.time);
  el('hud-time').style.color = game.time > game.recipe.par ? '#ff9db1' : '';
  el('hud-moves').textContent = game.moves;
  el('hud-score').textContent = game.score;
  el('hud-stars').innerHTML = `${game.starsGot}<small> / ${game.maze.stars.length}</small>`;
  el('hud-keys').textContent = game.keysHeld;
  el('map-pct').textContent = `${exploredPct()}% inked`;
}

function toast(message, now) {
  const node = el('toast');
  node.textContent = message;
  node.classList.add('show');
  game.toastUntil = now + 2400;
}

function burst(x, y, color, count = 16, speed = 130) {
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2;
    const v = speed * (0.35 + Math.random() * 0.85);
    game.particles.push({
      x, y,
      vx: Math.cos(angle) * v,
      vy: Math.sin(angle) * v - 26,
      age: 0,
      life: 0.55 + Math.random() * 0.6,
      color,
      size: 2.6 + Math.random() * 2.6,
    });
  }
}

// Wall rectangles around a point, for circle collision. Locked gates are
// solid too, until a key opens them.
function solidRectsNear(x, y) {
  const rects = [];
  const thick = 9;
  const cx = Math.floor(x / TILE);
  const cy = Math.floor(y / TILE);
  for (let gy = cy - 1; gy <= cy + 1; gy++) {
    for (let gx = cx - 1; gx <= cx + 1; gx++) {
      if (gx < 0 || gy < 0 || gx >= game.maze.cols || gy >= game.maze.rows) continue;
      const cell = game.maze.cells[gy][gx];
      if (cell.n) rects.push({ x: gx * TILE - thick / 2, y: gy * TILE - thick / 2, w: TILE + thick, h: thick });
      if (cell.s) rects.push({ x: gx * TILE - thick / 2, y: (gy + 1) * TILE - thick / 2, w: TILE + thick, h: thick });
      if (cell.w) rects.push({ x: gx * TILE - thick / 2, y: gy * TILE - thick / 2, w: thick, h: TILE + thick });
      if (cell.e) rects.push({ x: (gx + 1) * TILE - thick / 2, y: gy * TILE - thick / 2, w: thick, h: TILE + thick });
    }
  }
  for (const gate of game.gatesShut) {
    rects.push({ x: gate.x * TILE + 2, y: gate.y * TILE + 2, w: TILE - 4, h: TILE - 4, gate });
  }
  return rects;
}

function circleHitsRect(x, y, r, rect) {
  const nx = Math.max(rect.x, Math.min(x, rect.x + rect.w));
  const ny = Math.max(rect.y, Math.min(y, rect.y + rect.h));
  const dx = x - nx;
  const dy = y - ny;
  return dx * dx + dy * dy < r * r;
}

// Move along one axis, stopping at the first solid the lantern-bearer meets.
// Brushing a locked gate with a key in hand opens it.
function moveAxis(dx, dy, now) {
  const p = game.player;
  let nx = p.x + dx;
  let ny = p.y + dy;
  for (const rect of solidRectsNear(nx, ny)) {
    if (!circleHitsRect(nx, ny, PLAYER_RADIUS, rect)) continue;
    if (rect.gate && game.keysHeld > 0) {
      openGate(rect.gate, now);
      continue;
    }
    if (rect.gate && now > (game.lockedToastAt || 0)) {
      game.lockedToastAt = now + 2600;
      toast('Locked. A violet key opens this gate.', now);
      sfx.locked();
    }
    if (dx > 0) nx = Math.min(nx, rect.x - PLAYER_RADIUS);
    else if (dx < 0) nx = Math.max(nx, rect.x + rect.w + PLAYER_RADIUS);
    if (dy > 0) ny = Math.min(ny, rect.y - PLAYER_RADIUS);
    else if (dy < 0) ny = Math.max(ny, rect.y + rect.h + PLAYER_RADIUS);
  }
  p.x = nx;
  p.y = ny;
}

function openGate(gate, now) {
  game.keysHeld -= 1;
  game.gatesShut = game.gatesShut.filter((g) => g !== gate);
  game.score += 50;
  const c = cellCenter(gate);
  burst(c.x, c.y, '#9d7bff', 26, 160);
  toast('Gate opened. +50', now);
  sfx.gate();
  updateHud(true);
}

function blockedSet() {
  return new Set(game.gatesShut.map((g) => cellKey(g.x, g.y)));
}

function useHint(now) {
  if (game.state !== 'playing') return;
  const from = { x: Math.floor(game.player.x / TILE), y: Math.floor(game.player.y / TILE) };
  const path = findPath(game.maze, from, game.maze.exit, game.keysHeld > 0 ? new Set() : blockedSet())
    || findPath(game.maze, from, game.maze.exit, new Set());
  if (!path) return;
  game.hintPath = path;
  game.hintUntil = now + HINT_SECONDS * 1000;
  game.score = Math.max(0, game.score - HINT_COST);
  toast(`The lantern remembers the way. −${HINT_COST}`, now);
  sfx.hint();
  updateHud(true);
}

function walkTo(px, py, now) {
  if (game.state !== 'playing') return;
  const view = camera();
  const wx = px + view.camX;
  const wy = py + view.camY;
  const target = {
    x: Math.max(0, Math.min(game.maze.cols - 1, Math.floor(wx / TILE))),
    y: Math.max(0, Math.min(game.maze.rows - 1, Math.floor(wy / TILE))),
  };
  const from = { x: Math.floor(game.player.x / TILE), y: Math.floor(game.player.y / TILE) };
  const path = findPath(game.maze, from, target, game.keysHeld > 0 ? new Set() : blockedSet());
  if (!path || path.length < 2) return;
  game.walkPath = path.slice(1).map(cellCenter);
  burst(wx, wy, '#ffd98a', 8, 70);
}

function camera() {
  const w = board.width;
  const h = board.height;
  const mazeW = game.maze.cols * TILE;
  const mazeH = game.maze.rows * TILE;
  const camX = mazeW <= w ? (mazeW - w) / 2
    : Math.max(0, Math.min(mazeW - w, game.player.x - w / 2));
  const camY = mazeH <= h ? (mazeH - h) / 2
    : Math.max(0, Math.min(mazeH - h, game.player.y - h / 2));
  return { w, h, camX, camY };
}

function updateSentries(dt, now) {
  for (const sentry of game.sentries) {
    const targetCell = sentry.route[sentry.seg + sentry.dir];
    if (!targetCell) {
      sentry.dir *= -1;
      continue;
    }
    const target = cellCenter(targetCell);
    const dx = target.x - sentry.x;
    const dy = target.y - sentry.y;
    const dist = Math.hypot(dx, dy);
    const step = SENTRY_SPEED * dt;
    if (dist <= step) {
      sentry.x = target.x;
      sentry.y = target.y;
      sentry.seg += sentry.dir;
      if (sentry.seg >= sentry.route.length - 1 || sentry.seg <= 0) sentry.dir *= -1;
    } else {
      sentry.x += (dx / dist) * step;
      sentry.y += (dy / dist) * step;
      if (Math.abs(dx) > 2) sentry.faceX = dx > 0 ? 1 : -1;
    }
    const pdx = game.player.x - sentry.x;
    const pdy = game.player.y - sentry.y;
    if (game.state === 'playing' && now > game.immuneUntil && pdx * pdx + pdy * pdy < 27 * 27) {
      game.time += CATCH_PENALTY;
      const start = cellCenter(game.maze.start);
      burst(game.player.x, game.player.y, '#ff6b8a', 24, 170);
      game.player.x = start.x;
      game.player.y = start.y;
      game.walkPath = null;
      game.immuneUntil = now + 1800;
      toast(`Caught by a sentry! +${CATCH_PENALTY}s, back to the start.`, now);
      sfx.caught();
      updateHud(true);
    }
  }
}

function checkPickups(now) {
  const p = game.player;
  game.starsLeft = game.starsLeft.filter((star) => {
    const c = cellCenter(star);
    if (Math.hypot(p.x - c.x, p.y - c.y) > 25) return true;
    game.starsGot += 1;
    game.score += STAR_POINTS;
    burst(c.x, c.y, '#ffd98a', 20, 150);
    toast(`Star gathered. +${STAR_POINTS}`, now);
    sfx.star();
    updateHud(true);
    return false;
  });
  game.keysLeft = game.keysLeft.filter((key) => {
    const c = cellCenter(key);
    if (Math.hypot(p.x - c.x, p.y - c.y) > 25) return true;
    game.keysHeld += 1;
    game.score += 25;
    burst(c.x, c.y, '#9d7bff', 18, 140);
    toast('Violet key in hand. +25', now);
    sfx.key();
    updateHud(true);
    return false;
  });
}

function checkPortals(now) {
  if (now < game.portalCooldownUntil) return;
  const cellX = Math.floor(game.player.x / TILE);
  const cellY = Math.floor(game.player.y / TILE);
  for (const portal of game.maze.portals) {
    for (const [from, to] of [[portal.a, portal.b], [portal.b, portal.a]]) {
      if (cellX !== from.x || cellY !== from.y) continue;
      const c = cellCenter(game.player);
      if (Math.hypot(game.player.x - c.x, game.player.y - c.y) > 16) continue;
      const dest = cellCenter(to);
      burst(game.player.x, game.player.y, '#4de3c2', 22, 160);
      game.player.x = dest.x;
      game.player.y = dest.y;
      game.walkPath = null;
      game.portalCooldownUntil = now + 1400;
      game.immuneUntil = Math.max(game.immuneUntil, now + 900);
      burst(dest.x, dest.y, '#4de3c2', 22, 160);
      toast('The portal folds the dark.', now);
      sfx.portal();
      markExplored();
      return;
    }
  }
}

function completeLevel(now) {
  game.state = 'complete';
  const parBonus = Math.max(0, Math.round((game.recipe.par - game.time) * 10));
  const perfect = game.maze.stars.length > 0 && game.starsGot === game.maze.stars.length;
  const gained = 250 + parBonus + (perfect ? PERFECT_CLEAR_BONUS : 0);
  game.score += gained;
  const exitC = cellCenter(game.maze.exit);
  burst(exitC.x, exitC.y, '#4de3c2', 42, 220);
  burst(exitC.x, exitC.y, '#ffd98a', 30, 170);
  sfx.win();
  let bestNote = '';
  try {
    const key = `lantern-best-${game.levelIndex}`;
    const prev = Number(localStorage.getItem(key)) || Infinity;
    if (game.time < prev) {
      localStorage.setItem(key, String(game.time));
      bestNote = ' A new best time for this level.';
    } else {
      bestNote = ` Best here: ${formatTime(prev)}.`;
    }
  } catch { /* storage unavailable; the run still counts */ }
  showOverlay({
    title: 'Out of the dark!',
    text: `${game.recipe.name} cleared in ${formatTime(game.time)} against a par of ${formatTime(game.recipe.par, false)}.${perfect ? ` Every star found — perfect clear, +${PERFECT_CLEAR_BONUS}.` : ''}${bestNote}`,
    stats: [
      [formatTime(game.time), 'Time'],
      [String(game.moves), 'Moves'],
      [`${game.starsGot}/${game.maze.stars.length}`, 'Stars'],
      [`${exploredPct()}%`, 'Map inked'],
      [String(game.score), 'Score'],
    ],
    button: `Level ${game.levelIndex + 2} — deeper in`,
  });
  updateHud(true);
}

function showOverlay({ title, text, stats = null, button }) {
  el('overlay-title').textContent = title;
  el('overlay-text').textContent = text;
  const statsNode = el('overlay-stats');
  if (stats) {
    statsNode.style.display = 'flex';
    statsNode.innerHTML = stats
      .map(([n, l]) => `<div><div class="n">${n}</div><div class="l">${l}</div></div>`)
      .join('');
  } else {
    statsNode.style.display = 'none';
    statsNode.innerHTML = '';
  }
  el('overlay-btn').textContent = button;
  el('overlay').classList.remove('hidden');
}

function hideOverlay() {
  el('overlay').classList.add('hidden');
}

function confirmOverlay() {
  sfx.click();
  if (game.state === 'title') {
    game.state = 'playing';
    hideOverlay();
  } else if (game.state === 'complete') {
    startLevel(game.levelIndex + 1, true);
    game.state = 'playing';
    hideOverlay();
  } else if (game.state === 'paused') {
    game.state = 'playing';
    hideOverlay();
  }
}

const input = createInput({
  canvas: board,
  onAction(action) {
    const now = performance.now();
    if (action === 'hint') useHint(now);
    else if (action === 'restart' && game.state !== 'title') {
      startLevel(game.levelIndex, true);
      game.state = 'playing';
      hideOverlay();
      toast('Back to the first corridor.', now);
    } else if (action === 'pause') togglePause();
    else if (action === 'sound') toggleSound();
    else if (action === 'confirm') confirmOverlay();
  },
  onWalkTarget({ px, py }) {
    walkTo(px, py, performance.now());
  },
});

function togglePause() {
  if (game.state === 'playing') {
    game.state = 'paused';
    showOverlay({
      title: 'Lantern lowered',
      text: 'Paused. The dark waits with you.',
      button: 'Raise the lantern',
    });
  } else if (game.state === 'paused') {
    game.state = 'playing';
    hideOverlay();
  }
}

function toggleSound() {
  setMuted(!isMuted());
  el('btn-sound').textContent = isMuted() ? 'Muted' : 'Sound';
  if (!isMuted()) sfx.click();
}

el('overlay-btn').addEventListener('click', confirmOverlay);
el('btn-hint').addEventListener('click', () => useHint(performance.now()));
el('btn-restart').addEventListener('click', () => {
  if (game.state === 'title') return;
  startLevel(game.levelIndex, true);
  game.state = 'playing';
  hideOverlay();
});
el('btn-pause').addEventListener('click', togglePause);
el('btn-sound').addEventListener('click', toggleSound);

function resize() {
  const side = document.getElementById('side');
  const narrow = window.innerWidth <= 860;
  const availW = narrow ? window.innerWidth - 20 : window.innerWidth - side.offsetWidth - 48;
  const availH = narrow ? window.innerHeight * 0.58 : window.innerHeight - 28;
  board.width = Math.max(420, Math.min(980, Math.floor(availW)));
  board.height = Math.max(380, Math.min(780, Math.floor(availH)));
}
window.addEventListener('resize', resize);

function update(dt, now) {
  for (const p of game.particles) {
    p.age += dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += 190 * dt;
    p.vx *= 0.985;
  }
  game.particles = game.particles.filter((p) => p.age < p.life);
  for (const ember of game.embers) ember.age += dt;
  game.embers = game.embers.filter((e) => e.age < e.life);
  if (game.toastUntil && now > game.toastUntil) {
    el('toast').classList.remove('show');
    game.toastUntil = 0;
  }
  if (game.state !== 'playing') return;

  game.time += dt;
  const axis = input.axis();
  let vx = 0;
  let vy = 0;
  if (axis.x !== 0 || axis.y !== 0) {
    game.walkPath = null;
    const len = Math.hypot(axis.x, axis.y);
    vx = (axis.x / len) * PLAYER_SPEED;
    vy = (axis.y / len) * PLAYER_SPEED;
  } else if (game.walkPath && game.walkPath.length > 0) {
    const target = game.walkPath[0];
    const dx = target.x - game.player.x;
    const dy = target.y - game.player.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 5) game.walkPath.shift();
    else {
      vx = (dx / dist) * PLAYER_SPEED;
      vy = (dy / dist) * PLAYER_SPEED;
    }
  }
  game.player.moving = vx !== 0 || vy !== 0;
  if (vx !== 0) game.player.faceX = vx > 0 ? 1 : -1;
  if (vx !== 0) moveAxis(vx * dt, 0, now);
  if (vy !== 0) moveAxis(0, vy * dt, now);

  const cellX = Math.floor(game.player.x / TILE);
  const cellY = Math.floor(game.player.y / TILE);
  const key = cellKey(cellX, cellY);
  if (key !== game.lastCellKey) {
    game.lastCellKey = key;
    game.moves += 1;
  }
  game.player.cellX = cellX;
  game.player.cellY = cellY;
  markExplored();

  if (game.player.moving) {
    game.emberTimer -= dt;
    if (game.emberTimer <= 0) {
      game.emberTimer = 0.09;
      game.embers.push({ x: game.player.x, y: game.player.y + 8, age: 0, life: 1.15 });
    }
    game.stepTimer -= dt;
    if (game.stepTimer <= 0) {
      game.stepTimer = 0.34;
      sfx.step();
    }
  }

  checkPickups(now);
  checkPortals(now);
  updateSentries(dt, now);

  const exitC = cellCenter(game.maze.exit);
  if (Math.hypot(game.player.x - exitC.x, game.player.y - exitC.y) < 23) {
    completeLevel(now);
  }
  updateHud();
}

// Screenshot stagings: deterministic mid-run moments of the game's own code,
// reached with ?shot=cover|play|deep|complete&seed=N. The player is walked
// along the solution so the map, HUD and fog all show a real run in progress.
function stageShot(kind) {
  const now = performance.now();
  if (kind === 'cover') {
    startLevel(1, false);
    walkAlongSolution(0.34);
    game.time = 23.4;
    game.moves = 41;
    game.score = 125;
    game.starsGot = 1;
    game.starsLeft = game.starsLeft.slice(1);
    game.state = 'title';
    showOverlay({
      title: 'Lantern Labyrinth',
      text: 'Your lantern lights only a few steps of the dark. Find the glowing exit, ink the map as you go, and mind the sentries — being caught costs five seconds.',
      button: 'Light the lantern',
    });
  } else if (kind === 'play') {
    startLevel(2, false);
    walkAlongSolution(0.46);
    game.time = 38.7;
    game.moves = 63;
    game.score = 275;
    game.starsGot = 2;
    game.starsLeft = game.starsLeft.slice(2);
    game.keysHeld = 1;
    game.keysLeft = [];
    game.state = 'playing';
    hideOverlay();
    useHint(now);
    game.score = 275;
    toast('Violet key in hand. +25', now);
  } else if (kind === 'deep') {
    startLevel(4, false);
    walkAlongSolution(0.58);
    game.time = 71.2;
    game.moves = 118;
    game.score = 640;
    game.starsGot = 3;
    game.starsLeft = game.starsLeft.slice(3);
    game.keysHeld = 1;
    game.state = 'playing';
    hideOverlay();
    // Bring a sentry into lantern range for the shot.
    if (game.sentries[0]) {
      game.sentries[0].x = game.player.x + TILE * 2.1;
      game.sentries[0].y = game.player.y - TILE * 0.6;
      game.sentries[0].faceX = -1;
    }
    toast('A sentry patrols ahead…', now);
  } else if (kind === 'complete') {
    startLevel(2, false);
    walkAlongSolution(1);
    game.time = 52.6;
    game.moves = 94;
    game.score = 515;
    game.starsGot = 3;
    game.starsLeft = game.starsLeft.slice(3);
    hideOverlay();
    completeLevel(now);
  }
  updateHud(true);
}

function walkAlongSolution(fraction) {
  const path = game.maze.solution;
  const upto = Math.max(1, Math.floor(path.length * fraction));
  for (let i = 0; i < upto; i++) {
    const c = cellCenter(path[i]);
    game.player.x = c.x;
    game.player.y = c.y;
    markExplored();
    if (i % 3 === 0) {
      game.embers.push({ x: c.x, y: c.y + 8, age: (upto - i) * 0.05, life: 2.4 });
    }
  }
  const last = path[upto - 1];
  const next = path[Math.min(upto, path.length - 1)];
  game.player.faceX = next.x >= last.x ? 1 : -1;
  game.player.cellX = last.x;
  game.player.cellY = last.y;
  game.lastCellKey = cellKey(last.x, last.y);
  // Open any gate the staged walk has already passed, key spent.
  game.gatesShut = game.gatesShut.filter(
    (gate) => path.findIndex((c) => c.x === gate.x && c.y === gate.y) >= upto,
  );
}

resize();
if (shotMode) {
  stageShot(shotMode);
} else {
  startLevel(0, false);
  game.state = 'title';
}

let lastFrame = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - lastFrame) / 1000);
  lastFrame = now;
  update(dt, now);
  drawScene(ctx, game, camera(), now);
  drawMinimap(mapCtx, game, minimap.width, minimap.height);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
