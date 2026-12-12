// Maze generation: a recursive-backtracker labyrinth, braided with loops,
// then dressed with an exit worth finding, stars in dead ends, keys that are
// never behind their own gate, portal pairs and sentry patrol routes.
// Everything is derived from the seed, and placement is verified by
// reachability simulation before the level is handed to the game.

import { makeRng, rngInt, shuffle } from './random.js';

export const DIRS = [
  { name: 'north', dx: 0, dy: -1, wall: 'n', opposite: 's' },
  { name: 'east', dx: 1, dy: 0, wall: 'e', opposite: 'w' },
  { name: 'south', dx: 0, dy: 1, wall: 's', opposite: 'n' },
  { name: 'west', dx: -1, dy: 0, wall: 'w', opposite: 'e' },
];

export function cellKey(x, y) {
  return `${x},${y}`;
}

export function parseKey(key) {
  const [x, y] = key.split(',').map(Number);
  return { x, y };
}

function blankGrid(cols, rows) {
  const cells = [];
  for (let y = 0; y < rows; y++) {
    const row = [];
    for (let x = 0; x < cols; x++) {
      row.push({ x, y, n: true, e: true, s: true, w: true, visited: false });
    }
    cells.push(row);
  }
  return cells;
}

function carve(cells, cols, rows, rng) {
  const stack = [cells[0][0]];
  cells[0][0].visited = true;
  while (stack.length > 0) {
    const cell = stack[stack.length - 1];
    const options = DIRS.filter((d) => {
      const nx = cell.x + d.dx;
      const ny = cell.y + d.dy;
      return nx >= 0 && ny >= 0 && nx < cols && ny < rows && !cells[ny][nx].visited;
    });
    if (options.length === 0) {
      stack.pop();
      continue;
    }
    const dir = options[rngInt(rng, options.length)];
    const next = cells[cell.y + dir.dy][cell.x + dir.dx];
    cell[dir.wall] = false;
    next[dir.opposite] = false;
    next.visited = true;
    stack.push(next);
  }
}

// Knock through some dead ends so the maze has loops: a wrong turn then
// costs time instead of forcing a full backtrack, and sentries can be dodged.
function braid(cells, cols, rows, rng, share) {
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const cell = cells[y][x];
      const walls = DIRS.filter((d) => cell[d.wall]);
      if (walls.length !== 3 || rng() > share) continue;
      const knockable = walls.filter((d) => {
        const nx = x + d.dx;
        const ny = y + d.dy;
        return nx >= 0 && ny >= 0 && nx < cols && ny < rows;
      });
      if (knockable.length === 0) continue;
      const dir = knockable[rngInt(rng, knockable.length)];
      cell[dir.wall] = false;
      cells[y + dir.dy][x + dir.dx][dir.opposite] = false;
    }
  }
}

export function openNeighbors(maze, x, y) {
  const cell = maze.cells[y][x];
  const out = [];
  for (const d of DIRS) {
    if (cell[d.wall]) continue;
    const nx = x + d.dx;
    const ny = y + d.dy;
    if (nx < 0 || ny < 0 || nx >= maze.cols || ny >= maze.rows) continue;
    out.push({ x: nx, y: ny });
  }
  return out;
}

// Breadth-first distances from a cell. `blocked` is a Set of cellKeys that
// may not be entered (locked gates); the start cell itself is always allowed.
export function bfsDistances(maze, from, blocked = new Set()) {
  const dist = new Map([[cellKey(from.x, from.y), 0]]);
  const queue = [from];
  for (let head = 0; head < queue.length; head++) {
    const cell = queue[head];
    const d = dist.get(cellKey(cell.x, cell.y));
    for (const next of openNeighbors(maze, cell.x, cell.y)) {
      const key = cellKey(next.x, next.y);
      if (dist.has(key) || blocked.has(key)) continue;
      dist.set(key, d + 1);
      queue.push(next);
    }
  }
  return dist;
}

// Shortest path as a list of cells, or null when unreachable.
export function findPath(maze, from, to, blocked = new Set()) {
  const prev = new Map([[cellKey(from.x, from.y), null]]);
  const queue = [from];
  for (let head = 0; head < queue.length; head++) {
    const cell = queue[head];
    if (cell.x === to.x && cell.y === to.y) break;
    for (const next of openNeighbors(maze, cell.x, cell.y)) {
      const key = cellKey(next.x, next.y);
      if (prev.has(key) || blocked.has(key)) continue;
      prev.set(key, cell);
      queue.push(next);
    }
  }
  if (!prev.has(cellKey(to.x, to.y))) return null;
  const path = [];
  let cursor = to;
  while (cursor) {
    path.push(cursor);
    cursor = prev.get(cellKey(cursor.x, cursor.y));
  }
  return path.reverse();
}

function deadEndsOf(maze) {
  const ends = [];
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      if (openNeighbors(maze, x, y).length === 1) ends.push({ x, y });
    }
  }
  return ends;
}

function farthestCell(dist) {
  let best = null;
  let bestDist = -1;
  for (const [key, d] of dist) {
    if (d > bestDist) {
      bestDist = d;
      best = parseKey(key);
    }
  }
  return { cell: best, dist: bestDist };
}

// Place gates on the solution path, then each key in the region reachable
// with earlier gates open and its own gate still shut — so the level can
// always be finished in order, however the braid loops fall.
function placeKeysAndGates(maze, recipe, rng, solution, taken) {
  const gates = [];
  const keys = [];
  if (recipe.keys === 0) return { gates, keys };
  const fractions = recipe.keys === 1 ? [0.55] : recipe.keys === 2 ? [0.38, 0.72] : [0.3, 0.55, 0.8];
  for (const f of fractions) {
    let i = Math.floor(solution.length * f);
    while (i < solution.length - 2 && taken.has(cellKey(solution[i].x, solution[i].y))) i++;
    const gate = solution[Math.min(i, solution.length - 2)];
    gates.push(gate);
    taken.add(cellKey(gate.x, gate.y));
  }
  const solutionKeys = new Set(solution.map((c) => cellKey(c.x, c.y)));
  for (let i = 0; i < gates.length; i++) {
    const stillShut = new Set(gates.slice(i).map((g) => cellKey(g.x, g.y)));
    const reachable = bfsDistances(maze, maze.start, stillShut);
    const candidates = [...reachable.entries()]
      .filter(([key, d]) => d >= 4 && !taken.has(key) && key !== cellKey(maze.exit.x, maze.exit.y))
      .map(([key, d]) => ({ cell: parseKey(key), d, offPath: !solutionKeys.has(key) }))
      .sort((a, b) => (b.offPath - a.offPath) || (b.d - a.d));
    const pool = candidates.slice(0, Math.max(3, Math.floor(candidates.length / 4)));
    const chosen = pool.length ? pool[rngInt(rng, pool.length)].cell : maze.start;
    keys.push(chosen);
    taken.add(cellKey(chosen.x, chosen.y));
  }
  return { gates, keys };
}

function placeStars(maze, recipe, rng, dist, taken) {
  const ends = shuffle(rng, deadEndsOf(maze))
    .filter((c) => !taken.has(cellKey(c.x, c.y)) && (dist.get(cellKey(c.x, c.y)) || 0) >= 5)
    .sort((a, b) => (dist.get(cellKey(b.x, b.y)) || 0) - (dist.get(cellKey(a.x, a.y)) || 0));
  const stars = [];
  for (const end of ends) {
    if (stars.length >= recipe.stars) break;
    if (stars.some((s) => Math.abs(s.x - end.x) + Math.abs(s.y - end.y) < 4)) continue;
    stars.push(end);
    taken.add(cellKey(end.x, end.y));
  }
  return stars;
}

function placePortals(maze, recipe, rng, dist, taken) {
  const portals = [];
  const far = [...dist.entries()]
    .filter(([key, d]) => d >= 8 && !taken.has(key))
    .map(([key]) => parseKey(key));
  shuffle(rng, far);
  for (let i = 0; i < recipe.portals && far.length >= 2; i++) {
    const a = far.pop();
    let bIndex = far.findIndex((c) => Math.abs(c.x - a.x) + Math.abs(c.y - a.y) >= Math.floor((maze.cols + maze.rows) / 3));
    if (bIndex < 0) bIndex = 0;
    const b = far.splice(bIndex, 1)[0];
    portals.push({ a, b });
    taken.add(cellKey(a.x, a.y));
    taken.add(cellKey(b.x, b.y));
  }
  return portals;
}

// A sentry patrols the shortest route between two far-apart cells, turning
// at each end. Routes avoid the start so the opening seconds stay fair.
function placeSentries(maze, recipe, rng, dist) {
  const sentries = [];
  const candidates = [...dist.entries()]
    .filter(([, d]) => d >= 9)
    .map(([key]) => parseKey(key));
  shuffle(rng, candidates);
  for (let i = 0; i < recipe.sentries && candidates.length >= 2; i++) {
    const a = candidates.pop();
    const fromA = bfsDistances(maze, a);
    const far = candidates
      .filter((c) => (fromA.get(cellKey(c.x, c.y)) || 0) >= 7)
      .sort((p, q) => (fromA.get(cellKey(q.x, q.y)) || 0) - (fromA.get(cellKey(p.x, p.y)) || 0));
    if (far.length === 0) break;
    const b = far[rngInt(rng, Math.min(4, far.length))];
    candidates.splice(candidates.indexOf(b), 1);
    const route = findPath(maze, a, b);
    if (route && route.length >= 6) sentries.push({ route });
  }
  return sentries;
}

export function generateMaze(recipe, seed) {
  const rng = makeRng(seed);
  const cells = blankGrid(recipe.cols, recipe.rows);
  carve(cells, recipe.cols, recipe.rows, rng);
  braid(cells, recipe.cols, recipe.rows, rng, recipe.braid);

  const maze = {
    cols: recipe.cols,
    rows: recipe.rows,
    cells,
    start: { x: 0, y: 0 },
    exit: null,
    stars: [],
    keys: [],
    gates: [],
    portals: [],
    sentries: [],
    solution: [],
  };

  const dist = bfsDistances(maze, maze.start);
  maze.exit = farthestCell(dist).cell;
  maze.solution = findPath(maze, maze.start, maze.exit) || [];

  const taken = new Set([cellKey(maze.start.x, maze.start.y), cellKey(maze.exit.x, maze.exit.y)]);
  const placed = placeKeysAndGates(maze, recipe, rng, maze.solution, taken);
  maze.gates = placed.gates;
  maze.keys = placed.keys;
  maze.stars = placeStars(maze, recipe, rng, dist, taken);
  maze.portals = placePortals(maze, recipe, rng, dist, taken);
  maze.sentries = placeSentries(maze, recipe, rng, dist);
  return maze;
}

// A level is fair when, collecting keys in gate order, the exit is reachable.
export function verifySolvable(maze) {
  const shut = new Set(maze.gates.map((g) => cellKey(g.x, g.y)));
  for (let i = 0; i < maze.gates.length; i++) {
    const reachable = bfsDistances(maze, maze.start, shut);
    const key = maze.keys[i];
    if (!key || !reachable.has(cellKey(key.x, key.y))) return false;
    shut.delete(cellKey(maze.gates[i].x, maze.gates[i].y));
  }
  return bfsDistances(maze, maze.start, shut).has(cellKey(maze.exit.x, maze.exit.y));
}
