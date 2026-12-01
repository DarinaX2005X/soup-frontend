import { describe, expect, it } from 'vitest';
import { groupLinks } from '../../src/data/linkGroups';
import { timeSince } from '../../src/data/since';
import type { Link } from '../../src/data/types';

const link = (kind: string, label: string): Link => ({ kind, label, url: `https://x.test/${label}`, href: `https://x.test/${label}` });

describe('groupLinks', () => {
  it('puts known kinds in a fixed order and keeps data order inside a group', () => {
    const groups = groupLinks([link('github', 'Repo'), link('docs', 'Guide'), link('site', 'Home'), link('docs', 'API')]);
    expect(groups.map((g) => [g.label, g.links.map((l) => l.label)])).toEqual([
      ['Website', ['Home']],
      ['Documentation', ['Guide', 'API']],
      ['Source code', ['Repo']],
    ]);
  });

  it('collects unknown and missing kinds into one plain group at the end', () => {
    const groups = groupLinks([link('mirror', 'Mirror'), link('other', 'Plain'), link('video', 'Talk')]);
    expect(groups.map((g) => [g.kind, g.label, g.links.length])).toEqual([
      ['video', 'Video', 1],
      ['other', 'More links', 2],
    ]);
  });

  it('gives no groups for no links', () => {
    expect(groupLinks([])).toEqual([]);
  });
});

describe('timeSince', () => {
  const now = new Date(2026, 11, 1, 15, 30);

  it('says how long ago in words', () => {
    expect(timeSince('2026-12-01', now)).toBe('today');
    expect(timeSince('2026-11-30', now)).toBe('yesterday');
    expect(timeSince('2026-11-20', now)).toBe('11 days ago');
    expect(timeSince('2026-11-10', now)).toBe('3 weeks ago');
    expect(timeSince('2026-10-25', now)).toBe('5 weeks ago');
    expect(timeSince('2026-09-12', now)).toBe('2 months ago');
    expect(timeSince('2025-11-01', now)).toBe('a year ago');
    expect(timeSince('2019-05-05', now)).toBe('7 years ago');
  });

  it('gives nothing for future or unreadable dates', () => {
    expect(timeSince('2027-01-01', now)).toBeNull();
    expect(timeSince('soon', now)).toBeNull();
    expect(timeSince('', now)).toBeNull();
  });
});
