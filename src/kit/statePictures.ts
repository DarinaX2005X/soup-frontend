// Small pixel pictures for the states a visitor meets: the four readiness groups, an unknown
// status, a search with no results and an address with no project. They are general, never
// about one project, and drawn on a 12 × 12 grid in the same pixel language as the marks.
//
// Letters in the drawings: s status colour, d its shade, w its wash, k ink, c cream,
// b and h parts that move (a bubble, a block on its way), . empty.
// Colours come from CSS (.pic[data-kind]); moving parts rest under reduced motion.

export type PictureKind = 'released' | 'beta' | 'in_development' | 'archived' | 'other' | 'no-results' | 'not-found';

const PICTURES: Record<PictureKind, readonly string[]> = {
  // A tile with a check, drawn as an outline like the other pictures: ready to use.
  released: [
    '............',
    '.ssssssssss.',
    'swwwwwwwwwws',
    'swwwwwwwwwws',
    'swwwwwwwssws',
    'swwwwwwsswws',
    'swsswwsswwws',
    'swwsssswwwws',
    'swwwsswwwwws',
    'swwwwwwwwwws',
    '.dddddddddd.',
    '............',
  ],
  // A flask with bubbles rising: being tried out.
  beta: [
    '...kkkkkk...',
    '....kwwk..b.',
    '....kwwk.b..',
    '....kwwk....',
    '...kwwwwk.b.',
    '..kwwwwwwk..',
    '.kwwwwbwwwk.',
    'kssssssssssk',
    'ksssssdssssk',
    'kssssssssssk',
    'kssssssssssk',
    '.kkkkkkkkkk.',
  ],
  // Blocks being stacked, one still on its way to its place: being built.
  in_development: [
    '......hhhh..',
    '......hhhh..',
    '......HHHH..',
    '............',
    '......k..k..',
    '............',
    '..sssss.....',
    '..sssss.....',
    '..dddddk..k.',
    'ssssswwwwwss',
    'ssssswwwwwss',
    'dddddddddddd',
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
  b: 'pic__s pic__float',
  h: 'pic__s pic__hover',
  H: 'pic__d pic__hover',
};

export interface PictureOptions {
  /** Extra classes after "pic", e.g. "pic--l". */
  className?: string;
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
