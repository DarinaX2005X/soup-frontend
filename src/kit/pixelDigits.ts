// Pixel numerals: counts drawn on a 5 × 7 grid, for the few numbers that carry a screen
// (how many projects can be used today). Only digits are drawn; anything else is dropped.
// Each pixel gets --i, its order from top to bottom, for the "assemble" entrance in
// components.css (.pixnum.is-entering).

const DIGITS: Record<string, readonly string[]> = {
  '0': ['.###.', '#...#', '#..##', '#.#.#', '##..#', '#...#', '.###.'],
  '1': ['..#..', '.##..', '..#..', '..#..', '..#..', '..#..', '.###.'],
  '2': ['.###.', '#...#', '....#', '...#.', '..#..', '.#...', '#####'],
  '3': ['#####', '...#.', '..#..', '...#.', '....#', '#...#', '.###.'],
  '4': ['...#.', '..##.', '.#.#.', '#..#.', '#####', '...#.', '...#.'],
  '5': ['#####', '#....', '####.', '....#', '....#', '#...#', '.###.'],
  '6': ['..##.', '.#...', '#....', '####.', '#...#', '#...#', '.###.'],
  '7': ['#####', '....#', '...#.', '..#..', '.#...', '.#...', '.#...'],
  '8': ['.###.', '#...#', '#...#', '.###.', '#...#', '#...#', '.###.'],
  '9': ['.###.', '#...#', '#...#', '.####', '....#', '...#.', '.##..'],
};

const W = 5;
const H = 7;
const GAP = 1;

export interface PixelNumberOptions {
  /** Extra classes after "pixnum". */
  className?: string;
}

/**
 * SVG markup for a number in pixel digits, or '' when the value has no digits.
 * It carries role="img" and the digits as its accessible name.
 */
export function pixelNumberSVG(value: number | string, options: PixelNumberOptions = {}): string {
  const digits = String(value).replace(/\D/g, '');
  if (!digits) return '';
  const width = digits.length * W + (digits.length - 1) * GAP;
  const rects: Array<{ x: number; y: number }> = [];
  [...digits].forEach((digit, n) => {
    DIGITS[digit].forEach((row, y) => {
      [...row].forEach((cell, x) => {
        if (cell === '#') rects.push({ x: n * (W + GAP) + x, y });
      });
    });
  });
  // Order of arrival: row by row, left to right, so the number settles from the top.
  rects.sort((a, b) => a.y - b.y || a.x - b.x);
  // All shadows (a quarter pixel down and right) under all faces. Faces overlap their
  // neighbours slightly, so no seam shows between two pixels at any size.
  const layer = (dx: number, size: number) =>
    rects
      .map((r, i) => `<rect x="${r.x + dx}" y="${r.y + dx}" width="${size}" height="${size}" style="--i:${i}"/>`)
      .join('');
  const body = `<g class="pixnum__shade">${layer(0.25, 1)}</g><g>${layer(0, 1.04)}</g>`;
  const cls = ['pixnum', options.className ?? ''].join(' ').trim().replace(/[^\w\s-]/g, '');
  return (
    `<svg class="${cls}" viewBox="0 0 ${width + 0.25} ${H + 0.25}" role="img" aria-label="${digits}" xmlns="http://www.w3.org/2000/svg">` +
    body +
    `</svg>`
  );
}
