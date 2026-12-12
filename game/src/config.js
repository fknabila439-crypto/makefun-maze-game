// Lantern Labyrinth — level recipes, palette and tuning in one place.
// The maze itself is generated per level from a seed; these recipes say how
// big it is and which hazards and tools join the run.

export const TILE = 40;            // world units per maze cell
export const PLAYER_RADIUS = 11;   // collision circle, world units
export const PLAYER_SPEED = 215;   // world units per second
export const SENTRY_SPEED = 74;    // patrol speed, world units per second
export const LANTERN_RADIUS = 3.15; // lit radius, in cells
export const HINT_SECONDS = 2.6;   // how long a hint path stays drawn
export const HINT_COST = 150;      // score points a hint costs
export const STAR_POINTS = 100;
export const PERFECT_CLEAR_BONUS = 300; // every star in the level collected
export const CATCH_PENALTY = 5;    // seconds added when a sentry catches you

// Six authored levels, then endless procedurally growing ones.
// cols/rows are maze cells; braid is the share of dead ends knocked through
// into loops; par is the time to beat, in seconds.
export const LEVELS = [
  { name: 'First Light',      cols: 15, rows: 11, braid: 0.10, stars: 3, keys: 0, sentries: 0, portals: 0, par: 35,
    brief: 'Find the glowing exit. Your map inks in as you walk.' },
  { name: 'Ember Halls',      cols: 19, rows: 13, braid: 0.14, stars: 3, keys: 1, sentries: 0, portals: 0, par: 50,
    brief: 'A violet gate bars the way. The key is never behind its own gate.' },
  { name: 'The Watchers',     cols: 21, rows: 15, braid: 0.16, stars: 4, keys: 1, sentries: 2, portals: 0, par: 65,
    brief: 'Sentries patrol the dark. Caught means +5s and back to the start.' },
  { name: 'Twin Doors',       cols: 25, rows: 17, braid: 0.18, stars: 4, keys: 2, sentries: 2, portals: 1, par: 85,
    brief: 'Portal rings fold the maze in half. Step through, come out elsewhere.' },
  { name: 'Deep Ink',         cols: 29, rows: 19, braid: 0.20, stars: 5, keys: 2, sentries: 3, portals: 1, par: 110,
    brief: 'Bigger dark, thinner light. Trust the map you have inked.' },
  { name: 'The Long Dark',    cols: 33, rows: 21, braid: 0.22, stars: 5, keys: 3, sentries: 4, portals: 2, par: 140,
    brief: 'Everything the labyrinth has, at once. Beat par if you can.' },
];

// Level 7 and beyond: keep growing, capped so a run stays finishable.
export function levelRecipe(index) {
  if (index < LEVELS.length) return LEVELS[index];
  const extra = index - LEVELS.length + 1;
  return {
    name: `Endless Dark ${extra}`,
    cols: Math.min(45, 33 + extra * 2),
    rows: Math.min(31, 21 + extra),
    braid: 0.22,
    stars: 5,
    keys: 3,
    sentries: Math.min(6, 4 + Math.floor(extra / 2)),
    portals: 2,
    par: 140 + extra * 15,
    brief: 'The labyrinth keeps growing. So does the dark.',
  };
}

export const PALETTE = {
  floor: '#1c1533',
  floorAlt: '#211a3d',
  floorSeen: '#171126',
  wallTop: '#4a3a75',
  wallFace: '#33265a',
  wallEdge: '#6b54a8',
  fog: '#050310',
  amber: '#ffb84d',
  amberHot: '#ffd98a',
  violet: '#9d7bff',
  teal: '#4de3c2',
  rose: '#ff6b8a',
  ink: '#f3e9d2',
};
