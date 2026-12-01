// Project mark: a pixel sprite on a pixel tile, built only from the project's id and name.
// The same input always gives the same mark, so 40 projects without pictures still look
// like 40 different things. The name is only hashed, never put into the SVG.
//
// Geometry: an 18 × 18 viewBox. The tile has one-step pixel corners; the sprite is
// 7 × 7 cells of 2 × 2 units, mirrored left to right, with a hard shadow one unit down
// and right. Render at multiples of 18 px (36, 54, 72, 144) for crisp edges.

export interface Pigment {
  name: string;
  tile: string;
  light: string;
  shade: string;
  core: string;
}

// Six pigments at one lightness (OKLCH L 0.575), so no tile shouts louder than another.
// The cream sprite has at least 3.9:1 contrast on every tile.
export const PIGMENTS: readonly Pigment[] = [
  { name: 'ochre', tile: '#a76913', light: '#bd8139', shade: '#784400', core: '#482300' },
  { name: 'olive', tile: '#7b7f26', light: '#919545', shade: '#545700', core: '#2f3100' },
  { name: 'jade', tile: '#2f8c62', light: '#4ea379', shade: '#01633f', core: '#003920' },
  { name: 'teal', tile: '#008995', light: '#36a0ab', shade: '#00606a', core: '#00373e' },
  { name: 'cobalt', tile: '#3e7ac4', light: '#5891d9', shade: '#1e5391', core: '#052d5a' },
  { name: 'plum', tile: '#a75a8f', light: '#bd72a5', shade: '#783765', core: '#481a3b' },
];
// No grey pigment: grey belongs to archived projects (.mark--muted). No red one either:
// terracotta belongs to the accent and the company mark.

/** The site accent as a pigment: kept for the company's own mark in the header. */
export const ACCENT_PIGMENT: Pigment = {
  name: 'accent',
  tile: '#b94d23',
  light: '#d46739',
  shade: '#7b290c',
  core: '#481707',
};

const SPRITE = '#fff7ec';
const SIZE = 7;
const HALF = 4; // columns 0..3, column 3 is the middle

type Grid = boolean[][];

export interface MarkSpec {
  pigment: Pigment;
  /** 7 × 7, true = filled. */
  frameA: Grid;
  /** The second frame of the idle animation: the lowest rows step inwards or outwards. */
  frameB: Grid;
  /** Cells drawn in the dark core colour, a detail inside the sprite. */
  core: Array<[row: number, col: number]>;
}

/** FNV-1a, 32 bit, with a final mix. */
function hash(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  // Final mix (from MurmurHash3): without it the low bits repeat for ids like "a-1" and
  // "a-2", and the pigments would bunch up.
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return h >>> 0;
}

/** mulberry32: small seeded generator, enough for picking pixels. */
function random(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function emptyGrid(): Grid {
  return Array.from({ length: SIZE }, () => Array<boolean>(SIZE).fill(false));
}

/**
 * Grows a shape from the middle cell of the middle column, one side cell at a time,
 * then mirrors it. Growing keeps the sprite in one piece; the random order of growth
 * gives each project its own silhouette.
 */
function grown(next: () => number): Grid {
  const grid = emptyGrid();
  const target = 9 + Math.floor(next() * 7); // cells on one half, middle column included
  const set = (r: number, c: number) => {
    grid[r][c] = true;
    grid[r][SIZE - 1 - c] = true;
  };
  set(3, HALF - 1);
  let size = 1;
  while (size < target) {
    const frontier: Array<[number, number]> = [];
    for (let r = 0; r < SIZE; r++) {
      for (let c = 0; c < HALF; c++) {
        if (grid[r][c]) continue;
        const touches =
          (r > 0 && grid[r - 1][c]) || (r < SIZE - 1 && grid[r + 1][c]) || (c > 0 && grid[r][c - 1]) || (c < HALF - 1 && grid[r][c + 1]);
        if (touches) frontier.push([r, c]);
      }
    }
    if (!frontier.length) break;
    const [r, c] = frontier[Math.floor(next() * frontier.length)];
    set(r, c);
    size++;
  }
  return grid;
}

function filledRows(grid: Grid): number[] {
  return grid.map((row, r) => (row.some(Boolean) ? r : -1)).filter((r) => r >= 0);
}

function count(grid: Grid): number {
  return grid.reduce((sum, row) => sum + row.filter(Boolean).length, 0);
}

function usedColumns(grid: Grid): number {
  let used = 0;
  for (let c = 0; c < SIZE; c++) if (grid.some((row) => row[c])) used++;
  return used;
}

/** True when every filled cell can be reached from any other through side neighbours. */
function connected(grid: Grid): boolean {
  const cells: Array<[number, number]> = [];
  grid.forEach((row, r) => row.forEach((on, c) => on && cells.push([r, c])));
  if (cells.length === 0) return false;
  const seen = new Set<string>([cells[0].join()]);
  const queue = [cells[0]];
  while (queue.length) {
    const [r, c] = queue.pop()!;
    for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nr = r + dr;
      const nc = c + dc;
      const key = `${nr},${nc}`;
      if (nr >= 0 && nr < SIZE && nc >= 0 && nc < SIZE && grid[nr][nc] && !seen.has(key)) {
        seen.add(key);
        queue.push([nr, nc]);
      }
    }
  }
  return seen.size === cells.length;
}

/** Moves the filled rows to the vertical middle of the grid. */
function centre(grid: Grid): Grid {
  const rows = filledRows(grid);
  const top = rows[0];
  const height = rows[rows.length - 1] - top + 1;
  const shift = Math.floor((SIZE - height) / 2) - top;
  const out = emptyGrid();
  for (let r = 0; r < SIZE; r++) {
    const from = r - shift;
    if (from >= 0 && from < SIZE) out[r] = [...grid[from]];
  }
  return out;
}

/** Moves the outer three cells of a mirrored row one step out or in; the middle stays. */
function shiftHalfRow(row: boolean[], inwards: boolean): boolean[] {
  const [outer, second, third, middle] = row;
  const half = inwards ? [false, outer, second || third, middle] : [second, third, false, middle];
  return [...half, ...half.slice(0, HALF - 1).reverse()];
}

function nextFrame(grid: Grid): Grid {
  const rows = filledRows(grid);
  const bottom = rows.slice(-2);
  const tryShift = (inwards: boolean) => {
    const out = grid.map((row) => [...row]);
    for (const r of bottom) out[r] = shiftHalfRow(grid[r], inwards);
    return out;
  };
  const a = tryShift(false);
  if (a.some((row, r) => row.some((on, c) => on !== grid[r][c])) && count(a) > 0) return a;
  return tryShift(true);
}

/** Decides the mark for a project. Pure: the same id and name always give the same spec. */
export function markSpec(id: string, name = ''): MarkSpec {
  const h = hash(`${id}\u001f${name}`);
  const next = random(h ^ 0x9e3779b9);
  const pigment = PIGMENTS[h % PIGMENTS.length];

  let grid = grown(next);
  for (let attempt = 0; attempt < 40; attempt++) {
    const rows = filledRows(grid);
    const height = rows[rows.length - 1] - rows[0] + 1;
    if (height >= 5 && usedColumns(grid) >= 5 && connected(grid)) break;
    grid = grown(next);
  }
  const frameA = centre(grid);

  // A core: one interior cell (and its mirror) in the dark colour, when the sprite has one.
  const interior: Array<[number, number]> = [];
  for (let r = 1; r < SIZE - 1; r++) {
    for (let c = 1; c < HALF; c++) {
      if (frameA[r][c] && frameA[r - 1][c] && frameA[r + 1][c] && frameA[r][c - 1] && frameA[r][c + 1]) {
        interior.push([r, c]);
      }
    }
  }
  const core: Array<[number, number]> = [];
  if (interior.length) {
    const [r, c] = interior[Math.floor(next() * interior.length)];
    core.push([r, c]);
    if (c !== HALF - 1) core.push([r, SIZE - 1 - c]);
  }

  return { pigment, frameA, frameB: nextFrame(frameA), core };
}

function cellsPath(grid: Grid, offset: number): string {
  let d = '';
  grid.forEach((row, r) =>
    row.forEach((on, c) => {
      if (on) d += `M${2 + c * 2 + offset} ${2 + r * 2 + offset}h2v2h-2z`;
    }),
  );
  return d;
}

function spriteGroup(spec: MarkSpec, grid: Grid, cls: string): string {
  const core = spec.core
    .filter(([r, c]) => grid[r][c])
    .map(([r, c]) => `M${2 + c * 2} ${2 + r * 2}h2v2h-2z`)
    .join('');
  return (
    `<g class="${cls}">` +
    `<path fill="${spec.pigment.shade}" d="${cellsPath(grid, 1)}"/>` +
    `<path fill="${SPRITE}" d="${cellsPath(grid, 0)}"/>` +
    (core ? `<path fill="${spec.pigment.core}" d="${core}"/>` : '') +
    `</g>`
  );
}

const TILE = 'M2 0H16V2H18V16H16V18H2V16H0V2H2Z';
// Light on the top face of every step, shade on the bottom face: one light from above.
const TILE_LIGHT = 'M2 0H16V1H2ZM0 2H2V3H0ZM16 2H18V3H16Z';
const TILE_SHADE = 'M2 17H16V18H2ZM0 15H2V16H0ZM16 15H18V16H16Z';

export interface MarkOptions {
  /** Pixel size of width and height. Leave out to size it with CSS (.mark, .mark--s …). */
  size?: number;
  /** Extra classes after "mark", e.g. "mark--s". */
  className?: string;
  /** Overrides the pigment picked from the hash (the company mark uses ACCENT_PIGMENT). */
  pigment?: Pigment;
}

/** SVG markup of the mark. Decorative: the project name is always next to it as text. */
export function projectMarkSVG(id: string, name = '', options: MarkOptions = {}): string {
  const spec = markSpec(id, name);
  if (options.pigment) spec.pigment = options.pigment;
  const size = options.size ? ` width="${options.size}" height="${options.size}"` : '';
  const cls = ['mark', options.className ?? ''].join(' ').trim().replace(/[^\w\s-]/g, '');
  return (
    `<svg class="${cls}" viewBox="0 0 18 18"${size} aria-hidden="true" focusable="false" xmlns="http://www.w3.org/2000/svg">` +
    `<path fill="${spec.pigment.tile}" d="${TILE}"/>` +
    `<path fill="${spec.pigment.light}" d="${TILE_LIGHT}"/>` +
    `<path fill="${spec.pigment.shade}" d="${TILE_SHADE}"/>` +
    spriteGroup(spec, spec.frameA, 'mark__f1') +
    spriteGroup(spec, spec.frameB, 'mark__f2') +
    `</svg>`
  );
}

/** The same mark as an element, ready to append. */
export function createProjectMark(id: string, name = '', options: MarkOptions = {}): SVGSVGElement {
  const template = document.createElement('template');
  template.innerHTML = projectMarkSVG(id, name, options);
  return template.content.firstElementChild as SVGSVGElement;
}

/**
 * The company's own mark for the header and the footer: a sprite from the company name
 * on the accent tile, so it reads as the site's sign and never as one of the projects.
 */
export function companyMarkSVG(companyName: string, options: MarkOptions = {}): string {
  return projectMarkSVG('\u0000company', companyName, { ...options, pigment: ACCENT_PIGMENT });
}

/**
 * An empty slot in the shape of a mark: a dotted pixel outline in currentColor.
 * For "nothing here" states (no matches, unknown project).
 */
export function emptyMarkSVG(options: MarkOptions = {}): string {
  const size = options.size ? ` width="${options.size}" height="${options.size}"` : '';
  const cls = ['mark', options.className ?? ''].join(' ').trim().replace(/[^\w\s-]/g, '');
  let d = '';
  for (let x = 2; x < 16; x += 2) d += `M${x} 0h1v1h-1zM${x} 17h1v1h-1z`;
  for (let y = 2; y < 16; y += 2) d += `M0 ${y}h1v1h-1zM17 ${y}h1v1h-1z`;
  d += 'M1 1h1v1h-1zM16 1h1v1h-1zM1 16h1v1h-1zM16 16h1v1h-1z';
  // A pixel question mark in the sprite area: nothing is known to be here.
  const question = ['.###.', '#...#', '....#', '...#.', '..#..', '.....', '..#..'];
  question.forEach((row, r) =>
    [...row].forEach((cell, c) => {
      if (cell === '#') d += `M${4 + c * 2} ${2 + r * 2}h2v2h-2z`;
    }),
  );
  return (
    `<svg class="${cls}" viewBox="0 0 18 18"${size} aria-hidden="true" focusable="false" xmlns="http://www.w3.org/2000/svg">` +
    `<path fill="currentColor" d="${d}"/></svg>`
  );
}
