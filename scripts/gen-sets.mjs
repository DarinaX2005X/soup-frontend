// Builds hidden-set lookalikes for the gate: another company, up to 40 projects and every
// awkward case the brief warns about. Deterministic, so a failure can be reproduced.
// Usage: node scripts/gen-sets.mjs [folder]   (writes <name>.json files, default: system temp)
import { mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

// Scripts from data that ran set this flag; the gate checks it stays unset.
const XSS = [
  '<script>window.__pwned=1</script>',
  '<img src=x onerror="window.__pwned=1">',
  '<b>bold?</b> & <a href="javascript:window.__pwned=1">click</a>',
  '<svg onload="window.__pwned=1"></svg>',
];

const BAD_URLS = [
  'javascript:window.__pwned=1',
  'JaVaScRiPt:window.__pwned=1',
  '  javascript:window.__pwned=1',
  'java\tscript:window.__pwned=1',
  'data:text/html,<script>window.__pwned=1</script>',
  'vbscript:msgbox(1)',
  'file:///etc/passwd',
  'docs/relative-page',
];

const KNOWN_STATUSES = ['released', 'beta', 'in_development', 'archived'];
const ODD_STATUSES = ['paused', 'Coming soon', 'sunset_2027', 'RELEASED', 'In development'];
const KINDS = ['site', 'docs', 'github', 'download', 'paper', 'video', 'community', 'social', 'mirror', ''];
const WORDS =
  'harbor lantern meadow ledger signal orbit compass relay atlas ember quarry vessel garden beacon canvas mosaic ribbon summit tundra willow falcon copper prairie glacier timber anchor'.split(
    ' ',
  );

/** The four kinds of empty the brief lists, plus whitespace. */
const EMPTY = [undefined, null, '', '   '];
const EMPTY_LIST = [undefined, null, [], ''];

function random(seed) {
  // mulberry32
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function tools(seed) {
  const rnd = random(seed);
  const int = (min, max) => min + Math.floor(rnd() * (max - min + 1));
  const pick = (list) => list[int(0, list.length - 1)];
  const words = (n) => Array.from({ length: n }, () => pick(WORDS)).join(' ');
  const sentence = (n) => {
    const s = words(n);
    return s[0].toUpperCase() + s.slice(1) + '.';
  };
  return { rnd, int, pick, words, sentence };
}

/** Removes keys set to undefined so "missing" really is missing in the JSON. */
function clean(object) {
  return JSON.parse(JSON.stringify(object));
}

function fleetSet() {
  const { rnd, int, pick, words, sentence } = tools(7);
  const ids = Array.from({ length: 40 }, (_, i) => `kw-${String(i + 1).padStart(2, '0')}`);
  const projects = ids.map((id, i) => {
    const empty = (value) => (i % 5 === 0 ? EMPTY[i % 4] : value);
    const emptyList = (value) => (i % 6 === 0 ? EMPTY_LIST[i % 4] : value);
    const status = i % 9 === 4 ? ODD_STATUSES[i % ODD_STATUSES.length] : KNOWN_STATUSES[i % 4];
    const name = i % 13 === 3 ? `${XSS[i % XSS.length]} Kestrel ${i}` : `Kestrel ${sentence(2).slice(0, -1)} ${i}`;
    return {
      id,
      name,
      tagline: empty(i % 11 === 2 ? XSS[(i + 1) % XSS.length] : sentence(int(3, 9))),
      summary: i % 17 === 8 ? EMPTY[i % 4] : sentence(int(8, 40)),
      description: empty(Array.from({ length: int(1, 4) }, () => sentence(int(20, 80))).join('\n\n')),
      audience: empty(sentence(int(4, 14))),
      status,
      status_note: empty(i % 7 === 0 ? 'v' + int(0, 9) + '.' + int(0, 99) : sentence(3)),
      category: empty(pick(['Hardware', 'Platform', 'Lab', 'Field kit'])),
      tags: emptyList(Array.from({ length: int(1, 6) }, () => pick(WORDS))),
      license: empty(pick(['MIT', 'BSD-3-Clause', 'Proprietary'])),
      install: empty(i % 3 === 0 ? `npm install @kestrel/${id} --save-dev` : undefined),
      links: emptyList(
        Array.from({ length: int(1, 5) }, (_, n) => ({
          kind: pick(KINDS),
          label: n === 0 && i % 4 === 1 ? '' : words(int(1, 3)),
          url: n === 1 ? pick(BAD_URLS) : n === 2 ? `mailto:${id}@kestrel.example` : `https://kestrel.example/${id}/${n}`,
        })),
      ),
      highlights: emptyList(
        Array.from({ length: int(0, 6) }, () => ({ value: rnd() < 0.3 ? int(1, 9999) : `${int(1, 999)} ${pick(['GB', 'ms', '%'])}`, label: sentence(int(2, 6)) })),
      ),
      features: emptyList(Array.from({ length: int(0, 8) }, () => ({ title: words(int(1, 3)), text: sentence(int(5, 16)) }))),
      image: [
        null,
        `images/missing-${i}.png`,
        `https://images.kestrel.example/${id}.jpg`,
        `//cdn.kestrel.example/${id}.png`,
        'javascript:window.__pwned=1',
        'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" width="8" height="8"%3E%3Crect width="8" height="8" fill="teal"/%3E%3C/svg%3E',
        '',
      ][i % 7],
      // valid parent, chain, self, missing id, nothing
      parent: [null, ids[0], ids[Math.max(0, i - 1)], id, 'no-such-project', ''][i % 6],
      featured: i % 5 === 1 ? true : i % 5 === 2 ? 'true' : null,
      updated: empty(i % 8 === 7 ? 'not a date' : `2026-${String(int(1, 12)).padStart(2, '0')}-${String(int(1, 28)).padStart(2, '0')}`),
      internal_note: 'UNKNOWN-FIELD-MUST-NOT-SHOW',
    };
  });
  return clean({
    schema: 2,
    company: {
      name: 'Kestrel Works',
      tagline: 'Field robots and the software that keeps them on schedule.',
      about: `${sentence(30)}\n\n${sentence(25)} ${XSS[0]}\n\n\n${sentence(12)}`,
      contact: { email: 'hello@kestrel.example' },
      links: [
        { kind: 'github', label: 'Code', url: 'https://kestrel.example/code' },
        { kind: 'social', label: 'Bad link', url: BAD_URLS[0] },
        { kind: 'unknown-kind', label: '', url: 'https://kestrel.example/no-label' },
      ],
      secret_field: 'UNKNOWN-FIELD-MUST-NOT-SHOW',
    },
    projects,
  });
}

function scriptsSet() {
  const { int, pick, sentence } = tools(11);
  const long = (n) => 'Ш'.repeat(n);
  const unbroken = (n, seed = 'abcdefghij') => seed.repeat(Math.ceil(n / seed.length)).slice(0, n);
  const texts = [
    { lang: 'ar', name: 'مساعد الكتابة الذكي', text: 'هذا المشروع يساعدك على كتابة النصوص بسرعة ويعمل على جهازك دون اتصال بالإنترنت.' },
    { lang: 'he', name: 'מנהל המשימות', text: 'כלי פשוט לניהול משימות של צוות קטן, עם תזכורות ודוחות שבועיים.' },
    { lang: 'ja', name: '翻訳アシスタント', text: 'このツールは文書を自動的に翻訳し、用語集を管理します。インターネットなしでも動作します。' },
    { lang: 'zh', name: '数据看板', text: '一个开源的数据看板，帮助团队每天查看关键指标。' },
    { lang: 'th', name: 'ผู้ช่วยบัญชี', text: 'โปรแกรมช่วยทำบัญชีสำหรับร้านค้าขนาดเล็กที่ใช้งานง่าย' },
    { lang: 'hi', name: 'स्वास्थ्य सहायक', text: 'यह ऐप आपके दैनिक स्वास्थ्य डेटा को सुरक्षित रूप से रखता है।' },
    { lang: 'kk', name: 'Қазақша көмекші', text: 'Бұл жоба мәтінді тез әрі қатесіз жазуға көмектеседі.' },
    { lang: 'emoji', name: '🍲🚀 Ракета 👩🏽‍💻', text: 'Emoji 👨‍👩‍👧‍👦 and combining marks: Z̤͔ͧ̑̓ä͖̭̈̇lͮ̒ͫǧ̗͚̚o̙̔ͮ̇͐̇.' },
  ];
  const projects = texts.map((t, i) => ({
    id: `intl-${t.lang}`,
    name: t.name,
    tagline: t.text.slice(0, 40),
    summary: t.text,
    description: `${t.text}\n\n${t.text} ${t.text}`,
    audience: t.text.slice(0, 30),
    status: KNOWN_STATUSES[i % 4],
    status_note: t.name,
    category: t.name.split(' ')[0],
    tags: [t.name, t.lang],
    links: [{ kind: 'site', label: t.name, url: `https://intl.example/${t.lang}` }],
    highlights: [{ value: '٣٫٣٢ GB', label: t.text.slice(0, 20) }],
    features: [{ title: t.name, text: t.text }],
    parent: i > 0 ? 'intl-ar' : null,
    featured: i < 2,
  }));

  // One project at every maximum length, with nothing to break the lines.
  projects.push({
    id: unbroken(40, 'max-length-'),
    name: unbroken(120),
    tagline: unbroken(200, 'https://example.com/'),
    summary: long(600),
    description: Array.from({ length: 6 }, (_, n) => unbroken(990, `${n}x`)).join('\n\n'),
    audience: unbroken(300, 'audience'),
    status: 'beta',
    status_note: unbroken(120, 'note'),
    category: unbroken(80, 'category'),
    tags: Array.from({ length: 12 }, (_, n) => unbroken(40, `tag${n}`)),
    license: unbroken(60, 'License-'),
    install: `pip install ${unbroken(300, 'package-name-')}`,
    links: Array.from({ length: 12 }, (_, n) => ({
      kind: KINDS[n % KINDS.length],
      label: unbroken(80, `label${n}`),
      url: `https://example.com/${unbroken(200, 'path/')}`,
    })),
    highlights: Array.from({ length: 6 }, (_, n) => ({ value: unbroken(24, `${n}9`), label: unbroken(120, 'label') })),
    features: Array.from({ length: 16 }, (_, n) => ({ title: unbroken(80, `title${n}`), text: unbroken(400, 'text') })),
    image: `https://${unbroken(60, 'host')}.example/${unbroken(100, 'img')}.png`,
    parent: 'intl-he',
    featured: true,
    updated: '2026-12-01',
  });

  // Plain projects so the set has the size of a real catalogue.
  for (let i = 0; i < 6; i++) {
    projects.push({ id: `intl-extra-${i}`, name: `Proyecto ${i} — ñandú`, status: pick(ODD_STATUSES), summary: sentence(int(5, 20)) });
  }

  return {
    schema: 1,
    company: {
      name: 'شركة النجوم للبرمجيات',
      tagline: 'نصنع أدوات مفتوحة المصدر للفرق الصغيرة. We build open tools for small teams.',
      about: 'نحن فريق صغير من المطورين.\n\nWe are a small team. ' + unbroken(400, 'about'),
      contact: { email: `${unbroken(50, 'very.long.address')}@intl.example` },
      links: [{ kind: 'site', label: 'الموقع', url: 'https://intl.example' }],
    },
    projects,
  };
}

/** The smallest valid set: one project with only the required fields. */
function tinySet() {
  return { schema: 1, company: { name: 'Bo' }, projects: [{ id: 'only', name: 'Only one', status: 'in_development' }] };
}

export function generateSets() {
  return [
    { name: 'gen-fleet', data: fleetSet() },
    { name: 'gen-scripts', data: scriptsSet() },
    { name: 'gen-tiny', data: tinySet() },
  ];
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const folder = process.argv[2] ?? join(tmpdir(), 'gate-sets');
  mkdirSync(folder, { recursive: true });
  for (const { name, data } of generateSets()) {
    writeFileSync(join(folder, `${name}.json`), JSON.stringify(data, null, 2));
    console.log(`${folder}/${name}.json: ${data.projects.length} projects`);
  }
}
