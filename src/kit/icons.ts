// Interface icons, drawn on an 8 × 8 pixel grid in the same pixel language as the marks.
// They inherit currentColor. Show them at 16 px (.icon) or 24 px (.icon--l).

const ICONS = {
  copy: ['..######', '..#....#', '######.#', '#....#.#', '#....###', '#....#..', '#....#..', '######..'],
  check: ['........', '......##', '.....##.', '##..##..', '.####...', '..##....', '........', '........'],
  search: ['.####...', '#....#..', '#....#..', '#....#..', '#....#..', '.####...', '.....##.', '......##'],
  external: ['..######', '......##', '.....#.#', '....#..#', '...#...#', '..#.....', '.#......', '#.......'],
  back: ['...#....', '..#.....', '.#......', '########', '.#......', '..#.....', '...#....', '........'],
  close: ['##....##', '.##..##.', '..####..', '...##...', '...##...', '..####..', '.##..##.', '##....##'],
  sun: ['...#....', '.#...#..', '..###...', '#.###.#.', '..###...', '.#...#..', '...#....', '........'],
  moon: ['..###...', '.##.....', '##......', '##......', '##.....#', '###...##', '.######.', '..####..'],
  // Three sliders: more ways to narrow a list.
  filter: ['.#......', '########', '.#......', '.....#..', '########', '.....#..', '..#.....', '########'],
  // A star: a project the company puts forward (featured).
  star: ['...##...', '...##...', '########', '.######.', '..####..', '.######.', '.##..##.', '##....##'],
  // Half light, half dark: the theme follows the system.
  auto: ['..####..', '.###..#.', '####...#', '####...#', '####...#', '####...#', '.###..#.', '..####..'],
} as const;

export type IconName = keyof typeof ICONS;

/** SVG markup of an icon. Decorative: the control it sits in carries the name. */
export function pixelIcon(name: IconName, className = 'icon'): string {
  let d = '';
  ICONS[name].forEach((row, y) => {
    for (let x = 0; x < row.length; x++) if (row[x] === '#') d += `M${x} ${y}h1v1h-1z`;
  });
  const cls = className.replace(/[^\w\s-]/g, '');
  return `<svg class="${cls}" viewBox="0 0 8 8" aria-hidden="true" focusable="false" xmlns="http://www.w3.org/2000/svg"><path d="${d}"/></svg>`;
}
