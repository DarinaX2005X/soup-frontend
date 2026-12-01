// Small pixel pictures for the states a visitor meets: the four readiness groups, an unknown
// status, a search with no results and an address with no project. They are general, never
// about one project, and drawn on a 12 × 12 grid in the same pixel language as the marks.
//
// Letters in the drawings: s status colour, d its shade, w its wash, k ink, c and C cream,
// b, h and x parts that move (a bubble, a block on its way, a blinking cursor), . empty.
// The archive box sets the weight: a one-pixel outline in the shade, the wash inside and one
// solid part in the status colour.
// Colours come from CSS (.pic[data-kind]); moving parts rest under reduced motion.

export type PictureKind = 'released' | 'beta' | 'in_development' | 'archived' | 'other' | 'no-results' | 'not-found';

const PICTURES: Record<PictureKind, readonly string[]> = {
  // A switch turned on: ready to use. The knob stands at the "on" end of a lit track, the
  // "on" mark shows at the other end.
  released: [
    '............',
    '............',
    '..dddddddd..',
    '.dssssssssd.',
    'dsssssccccsd',
    'dsCsssccccsd',
    'dsCsssccccsd',
    'dsssssccccsd',
    '.dssssssssd.',
    '..dddddddd..',
    '............',
    '............',
  ],
  // A flask with bubbles rising: being tried out.
  beta: [
    '...dddddd...',
    '....dwwd..b.',
    '....dwwd.b..',
    '....dwwd....',
    '...dwwwwd.b.',
    '..dwwwwwwd..',
    '.dwwwwbwwwd.',
    'dssssssssssd',
    'dsssssCssssd',
    'dssssssssssd',
    'dssssssssssd',
    '.dddddddddd.',
  ],
  // A screen with a line still being written, its cursor blinking: being built.
  in_development: [
    '............',
    'dddddddddddd',
    'dwwwwwwwwwwd',
    'dwsssswssswd',
    'dwwwwwwwwwwd',
    'dwwssswsswwd',
    'dwwwwwwwwwwd',
    'dwssxwwwwwwd',
    'dwwwwwwwwwwd',
    'dddddddddddd',
    '....dddd....',
    '..dddddddd..',
  ],
  // A closed archive box.
  archived: [
    '............',
    'ssssssssssss',
    'ssssssssssss',
    'dddddddddddd',
    '.dwwwwwwwwd.',
    '.dwwwwwwwwd.',
    '.dwwwkkwwwd.',
    '.dwwwwwwwwd.',
    '.dwwwwwwwwd.',
    '.dwwwwwwwwd.',
    '.dddddddddd.',
    '............',
  ],
  // A plain question: a status nobody defined.
  other: [
    '............',
    '...ssssss...',
    '..ss....ss..',
    '..ss....ss..',
    '........ss..',
    '.......ss...',
    '.....sss....',
    '.....ss.....',
    '............',
    '.....ss.....',
    '.....ss.....',
    '............',
  ],
  // A lens over nothing: no project matches.
  'no-results': [
    '..kkkkk.....',
    '.kwwwwwk....',
    'kwwwwwwwk...',
    'kwwwwwwwk...',
    'kwwwwwwwk...',
    '.kwwwwwk....',
    '..kkkkkss...',
    '.......sss..',
    '........sss.',
    '.........sss',
    '..........s.',
    '............',
  ],
  // A question in a viewfinder: nothing at this address.
  'not-found': [
    'kkk......kkk',
    'k..........k',
    'k...ssss...k',
    '...ss..ss...',
    '.......ss...',
    '......ss....',
    '.....ss.....',
    '.....ss.....',
    '............',
    'k....ss....k',
    'k..........k',
    'kkk......kkk',
  ],
};

const CLASS: Record<string, string> = {
  s: 'pic__s',
  d: 'pic__d',
  w: 'pic__w',
  k: 'pic__k',
  c: 'pic__c',
  C: 'pic__c',
  b: 'pic__s pic__float',
  x: 'pic__s pic__blink',
  h: 'pic__s pic__hover',
  H: 'pic__d pic__hover',
};

export interface PictureOptions {
  /** Extra classes after "pic", e.g. "pic--l". */
  className?: string;
}

/** The drawing of a state picture as rows of letters (see above), e.g. for the pixel field. */
export function statePictureRows(kind: PictureKind): readonly string[] {
  return PICTURES[kind in PICTURES ? kind : 'other'];
}

/** SVG markup of a state picture. Decorative: the state is always said in words next to it. */
export function statePictureSVG(kind: PictureKind, options: PictureOptions = {}): string {
  if (!(kind in PICTURES)) kind = 'other';
  const rows = PICTURES[kind];
  const paths = new Map<string, string>();
  rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      const cls = CLASS[row[x]];
      if (cls) paths.set(cls, (paths.get(cls) ?? '') + `M${x} ${y}h1v1h-1z`);
    }
  });
  const body = [...paths].map(([cls, d]) => `<path class="${cls}" d="${d}"/>`).join('');
  const cls = ['pic', options.className ?? ''].join(' ').trim().replace(/[^\w\s-]/g, '');
  return (
    `<svg class="${cls}" data-kind="${kind}" viewBox="0 0 12 12" aria-hidden="true" focusable="false" xmlns="http://www.w3.org/2000/svg">` +
    body +
    `</svg>`
  );
}
