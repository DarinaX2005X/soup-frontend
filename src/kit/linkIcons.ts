// Pixel icons for links, on a 12 × 12 grid (shown at 24 px, two screen pixels per pixel), in
// the same pixel language as the marks and the interface icons. The icon follows what the link
// leads to: first the address (a GitHub page, a Discord invite, a Telegram channel, a YouTube
// video, LinkedIn, X, an email address), then the kind from the data (site, docs, github,
// download, paper, video, community, social), and a plain link icon for anything else.
// Only the hosts are recognised; nothing about a particular company is written here.

const LINK_ICONS = {
  site: [
    '....####....',
    '..##.##.##..',
    '.#..#..#..#.',
    '.#..#..#..#.',
    '############',
    '#...#..#...#',
    '#...#..#...#',
    '############',
    '.#..#..#..#.',
    '.#..#..#..#.',
    '..##.##.##..',
    '....####....',
  ],
  docs: [
    '............',
    '.####..####.',
    '#....##....#',
    '#.##.##.##.#',
    '#....##....#',
    '#.##.##.##.#',
    '#....##....#',
    '#.##.##.##.#',
    '#....##....#',
    '######.#####',
    '.....##.....',
    '............',
  ],
  paper: [
    '.######.....',
    '.#....##....',
    '.#....#.#...',
    '.#....####..',
    '.#.......#..',
    '.#.#####.#..',
    '.#.......#..',
    '.#.#####.#..',
    '.#.......#..',
    '.#.###...#..',
    '.#.......#..',
    '.#########..',
  ],
  download: [
    '.....##.....',
    '.....##.....',
    '.....##.....',
    '.....##.....',
    '..#..##..#..',
    '..##.##.##..',
    '...######...',
    '....####....',
    '.....##.....',
    '##........##',
    '##........##',
    '############',
  ],
  video: [
    '............',
    '############',
    '#..........#',
    '#...#......#',
    '#...###....#',
    '#...#####..#',
    '#...#####..#',
    '#...###....#',
    '#...#......#',
    '#..........#',
    '############',
    '............',
  ],
  community: [
    '########....',
    '#......#....',
    '#.####.#....',
    '#......####.',
    '#.##...#..#.',
    '###.####..##',
    '..#.#.....##',
    '....#.##..##',
    '....#.....##',
    '....####.###',
    '.......#.#..',
    '.......##...',
  ],
  social: [
    '....####....',
    '...######...',
    '...######...',
    '...######...',
    '....####....',
    '............',
    '..########..',
    '.##########.',
    '############',
    '############',
    '############',
    '............',
  ],
  // The cat cut out of a disc, as on the real mark: two ears, the head, the body down to the
  // edge and the tail curling up on the left.
  github: [
    '...######...',
    '..########..',
    '.##.####.##.',
    '###..##..###',
    '###......###',
    '##........##',
    '##........##',
    '###......###',
    '#..##...####',
    '.##.....###.',
    '..##....##..',
    '...#....#...',
  ],
  // A "P" cut out of a disc.
  producthunt: [
    '...######...',
    '.##########.',
    '.##########.',
    '###.....####',
    '###.###..###',
    '###.####.###',
    '###.###..###',
    '###.....####',
    '###.########',
    '.##.#######.',
    '.##########.',
    '...######...',
  ],
  discord: [
    '............',
    '..##....##..',
    '.##########.',
    '.##########.',
    '############',
    '###..##..###',
    '###..##..###',
    '############',
    '############',
    '.###....###.',
    '..#......#..',
    '............',
  ],
  telegram: [
    '............',
    '..........##',
    '........####',
    '......###.##',
    '....###..##.',
    '..###...###.',
    '####...#.##.',
    '..###.#..##.',
    '....##...#..',
    '....#.#.##..',
    '....#..##...',
    '............',
  ],
  youtube: [
    '............',
    '............',
    '.##########.',
    '############',
    '####.#######',
    '####..######',
    '####...#####',
    '####..######',
    '####.#######',
    '############',
    '.##########.',
    '............',
  ],
  linkedin: [
    '.##########.',
    '############',
    '##..########',
    '############',
    '##..#....###',
    '##..#..#..##',
    '##..#..##.##',
    '##..#..##.##',
    '##..#..##.##',
    '##..#..##.##',
    '############',
    '.##########.',
  ],
  x: [
    '##........##',
    '.##......##.',
    '..##....##..',
    '...##..##...',
    '....####....',
    '.....##.....',
    '....####....',
    '...##..##...',
    '..##....##..',
    '.##......##.',
    '##........##',
    '............',
  ],
  mail: [
    '............',
    '############',
    '##........##',
    '#.#......#.#',
    '#..#....#..#',
    '#...#..#...#',
    '#....##....#',
    '#..........#',
    '#..........#',
    '#..........#',
    '############',
    '............',
  ],
  link: [
    '............',
    '......####..',
    '.....#....#.',
    '.....#....#.',
    '..####....#.',
    '.#...#.##.#.',
    '.#.##.#...#.',
    '.#....####..',
    '.#....#.....',
    '.#....#.....',
    '..####......',
    '............',
  ],
  arrow: [
    '............',
    '............',
    '....######..',
    '........##..',
    '.......#.#..',
    '......#..#..',
    '.....#...#..',
    '....#.......',
    '...#........',
    '..#.........',
    '............',
    '............',
  ],
} as const;

export type LinkIconName = keyof typeof LINK_ICONS;

// Hosts that have their own icon. Matched on the end of the host name.
const HOSTS: Array<[RegExp, LinkIconName]> = [
  [/(^|\.)github\.com$/, 'github'],
  [/(^|\.)(discord\.gg|discord\.com|discordapp\.com)$/, 'discord'],
  [/(^|\.)(t\.me|telegram\.me|telegram\.org)$/, 'telegram'],
  [/(^|\.)(youtube\.com|youtu\.be)$/, 'youtube'],
  [/(^|\.)linkedin\.com$/, 'linkedin'],
  [/(^|\.)(x\.com|twitter\.com)$/, 'x'],
  [/(^|\.)producthunt\.com$/, 'producthunt'],
];

const KINDS: Record<string, LinkIconName> = {
  site: 'site',
  docs: 'docs',
  github: 'github',
  download: 'download',
  paper: 'paper',
  video: 'video',
  community: 'community',
  social: 'social',
};

/** Which icon a link gets: from its address when the host is known, otherwise from its kind. */
export function linkIconName(kind: string | null | undefined, href: string | null | undefined): LinkIconName {
  const url = (href ?? '').trim();
  if (/^mailto:/i.test(url)) return 'mail';
  try {
    const host = new URL(url).hostname.toLowerCase();
    for (const [re, name] of HOSTS) if (re.test(host)) return name;
  } catch {
    // Not an absolute address: the kind decides.
  }
  return KINDS[(kind ?? '').toLowerCase()] ?? 'link';
}

/** SVG markup of a link icon. Decorative: the link's own text names it. */
export function linkIconSVG(name: LinkIconName, className = 'icon icon--l'): string {
  let d = '';
  (LINK_ICONS[name] ?? LINK_ICONS.link).forEach((row, y) => {
    for (let x = 0; x < row.length; x++) if (row[x] === '#') d += `M${x} ${y}h1v1h-1z`;
  });
  const cls = className.replace(/[^\w\s-]/g, '');
  return `<svg class="${cls}" viewBox="0 0 12 12" aria-hidden="true" focusable="false" xmlns="http://www.w3.org/2000/svg"><path d="${d}"/></svg>`;
}

function fromMarkup(markup: string): Element {
  const t = document.createElement('template');
  t.innerHTML = markup;
  return t.content.firstElementChild!;
}

export interface LinkTileOptions {
  /** The kind from the data (site, docs, github …). */
  kind?: string | null;
  /** A second, quieter line under the label, e.g. what kind of place it leads to. */
  note?: string | null;
}

/**
 * Turns a link the screen already made safe (its href checked, its text set as text) into a
 * link tile: the pixel icon on a small plate, the label, the note under it and, for a link that
 * leaves the site, the external mark. A link the data gave without a usable address comes as a
 * plain element (no href): it gets the same tile, without the mark, and stays text. Returns
 * the same element.
 */
export function linkTile<T extends HTMLElement>(anchor: T, options: LinkTileOptions = {}): T {
  const label = anchor.textContent ?? '';
  const href = anchor.getAttribute('href') ?? '';
  anchor.classList.add('link-tile');
  if (!href) anchor.classList.add('link-tile--plain');
  anchor.replaceChildren();
  const plate = document.createElement('span');
  plate.className = 'link-tile__icon';
  plate.append(fromMarkup(linkIconSVG(href ? linkIconName(options.kind, href) : 'link')));
  const text = document.createElement('span');
  text.className = 'link-tile__text';
  const name = document.createElement('span');
  name.className = 'link-tile__label';
  name.dir = 'auto';
  // An address breaks only after its @, never inside the name or the domain.
  const at = /^\S+@\S+$/.test(label) ? label.indexOf('@') + 1 : 0;
  if (at) name.append(label.slice(0, at), document.createElement('wbr'), label.slice(at));
  else name.textContent = label;
  text.append(name);
  if (options.note) {
    const note = document.createElement('span');
    note.className = 'link-tile__note';
    note.dir = 'auto';
    note.textContent = options.note;
    text.append(note);
  }
  anchor.append(plate, text);
  if (href && !/^mailto:/i.test(href)) {
    const out = document.createElement('span');
    out.className = 'link-tile__out';
    out.append(fromMarkup(linkIconSVG('arrow', 'icon')));
    anchor.append(out);
  }
  return anchor;
}
