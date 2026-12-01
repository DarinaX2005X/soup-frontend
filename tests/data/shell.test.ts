// Data helpers used by the shell: the footer's link groups and the "did you mean" list
// on the page for an unknown project.
import { describe, expect, it } from 'vitest';
import { groupLinks } from '../../src/data/linkGroups';
import { normalizeSite } from '../../src/data/normalize';
import { similarProjects } from '../../src/data/similar';
import type { Link } from '../../src/data/types';
import publicSite from '../../public/site.json';
import stressSite from '../fixtures/site.stress.json';

const SITE_URL = 'http://127.0.0.1:8000/site.json';
const soup = normalizeSite(publicSite, SITE_URL);
const acme = normalizeSite(stressSite, SITE_URL);
const link = (kind: string, label: string): Link => ({ kind, label, url: `https://x.test/${label}`, href: `https://x.test/${label}` });

describe('groupLinks for the footer', () => {
  it('groups the company links of the public site by kind', () => {
    expect(groupLinks(soup.company.links).map((g) => [g.label, g.links.map((l) => l.label)])).toEqual([
      ['Source code', ['GitHub']],
      ['Video', ['YouTube']],
      ['Community', ['Discord', 'Telegram']],
      ['Social media', ['LinkedIn', 'X']],
    ]);
  });

  it('calls a lone group of unknown kinds simply "Links"', () => {
    expect(groupLinks([link('mirror', 'A'), link('other', 'B')]).map((g) => g.label)).toEqual(['Links']);
  });
});

describe('similarProjects', () => {
  it('finds a project from a mistyped or reformatted address', () => {
    for (const typo of ['soup-cl', 'Soup_CLI', 'soupcli', 'soup-clii', 'layer-steaming']) {
      expect(similarProjects(soup, typo).length, typo).toBeGreaterThan(0);
    }
    expect(similarProjects(soup, 'soup-clii')[0].id).toBe('soup-cli');
    expect(similarProjects(soup, 'layer-steaming')[0].id).toBe('layer-streaming');
  });

  it('suggests nothing for an address that is not close to any project', () => {
    expect(similarProjects(soup, 'no-such-project')).toEqual([]);
    expect(similarProjects(acme, 'xy')).toEqual([]);
    expect(similarProjects(acme, '')).toEqual([]);
  });

  it('never returns more than asked', () => {
    expect(similarProjects(acme, acme.projects[0].id, 2).length).toBeLessThanOrEqual(2);
  });
});
