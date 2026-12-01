import { describe, expect, it } from 'vitest';
import { normalizeSite, resolveImage, SiteFormatError } from '../../src/data/normalize';
import { formatDate } from '../../src/data/projects';
import { groupByStatus } from '../../src/data/status';
import type { Project } from '../../src/data/types';
import publicSite from '../../public/site.json';
import stressSite from '../fixtures/site.stress.json';

const SITE_URL = 'http://127.0.0.1:8000/site.json';

function project(fields: Record<string, unknown>): Project {
  const site = normalizeSite({ company: { name: 'Co' }, projects: [{ id: 'p', name: 'P', status: 'beta', ...fields }] }, SITE_URL);
  return site.projects[0];
}

describe('normalizeSite', () => {
  it('reads the public data', () => {
    const site = normalizeSite(publicSite, SITE_URL);
    expect(site.company.name).toBe('Soup');
    expect(site.company.about).toHaveLength(2);
    expect(site.projects.map((p) => p.id)).toEqual(['soup-cli', 'soup-wall', 'layer-streaming', 'soup-zero']);
  });

  it('treats missing, null, empty string and empty list the same', () => {
    const empties = [{}, { tagline: null, tags: null }, { tagline: '', tags: [] }, { tagline: '   ', tags: [''] }];
    for (const fields of empties) {
      const p = project(fields);
      expect(p.tagline).toBe('');
      expect(p.tags).toEqual([]);
    }
  });

  it('keeps a project whose every optional field is null', () => {
    const site = normalizeSite(stressSite, SITE_URL);
    const nulls = site.projects.find((p) => p.id === 'acme-nulls')!;
    expect(nulls).toMatchObject({
      name: 'Nulls',
      summary: '',
      description: [],
      links: [],
      highlights: [],
      features: [],
      image: null,
      parentId: null,
      featured: false,
    });
  });

  it('keeps a parent that does not exist or points to itself as text, not as a link', () => {
    const site = normalizeSite(
      {
        company: { name: 'Co' },
        projects: [
          { id: 'a', name: 'A', status: 'beta', parent: 'no-such-project' },
          { id: 'b', name: 'B', status: 'beta', parent: 'b' },
          { id: 'c', name: 'C', status: 'beta', parent: 'a' },
        ],
      },
      SITE_URL,
    );
    expect(site.projects.map((p) => [p.id, p.parentId, p.parentText])).toEqual([
      ['a', null, 'no-such-project'],
      ['b', null, 'b'],
      ['c', 'a', ''],
    ]);
  });

  it('keeps an unknown status as given and sorts it after known ones but before archived', () => {
    const site = normalizeSite(stressSite, SITE_URL);
    const unknown = site.projects.find((p) => p.id === 'acme-status')!;
    expect(unknown.status).toMatchObject({ kind: 'other', label: 'sunset_2027', key: 'sunset_2027' });
    const kinds = site.projects.map((p) => p.status.kind);
    expect(kinds.indexOf('other')).toBeGreaterThan(kinds.lastIndexOf('in_development'));
    expect(kinds.indexOf('other')).toBeLessThan(kinds.indexOf('archived'));
  });

  it('reads the four statuses of the brief whatever their case, spaces, hyphens or underscores', () => {
    for (const [raw, kind, group] of [
      ['RELEASED', 'released', 'Ready to use'],
      ['Released ', 'released', 'Ready to use'],
      ['In development', 'in_development', 'In development'],
      ['in-development', 'in_development', 'In development'],
      ['IN_DEVELOPMENT', 'in_development', 'In development'],
      ['in development', 'in_development', 'In development'],
      ['Beta', 'beta', 'In beta'],
      ['ARCHIVED', 'archived', 'Archived'],
    ]) {
      const status = project({ status: raw }).status;
      expect(status.kind, raw).toBe(kind);
      expect(status.group, raw).toBe(group);
      // "Any other value is shown as given": the plate keeps the words of the data.
      expect(status.label, raw).toBe(raw.trim());
    }
    expect(project({ status: 'released' }).status).toMatchObject({ kind: 'released', label: 'Ready to use', group: 'Ready to use' });
    expect(project({ status: 'in_development' }).status).toMatchObject({ kind: 'in_development', label: 'In development' });
  });

  it('does not guess at values that only look like a known status', () => {
    for (const raw of ['in-dev', 'Released!', 'beta2', 'paused', 'sunset_2027', 'Coming soon', 'pre-release']) {
      const status = project({ status: raw }).status;
      expect(status.kind, raw).toBe('other');
      expect(status.label, raw).toBe(raw);
      expect(status.group, raw).toBe(raw);
    }
    expect(project({ status: '' }).status).toMatchObject({ kind: 'other', label: 'Status not given' });
  });

  it('puts spellings of a known status into its group, and only the unknown ones into the other group', () => {
    const site = normalizeSite(
      {
        company: { name: 'Co' },
        projects: [
          { id: 'a', name: 'A', status: 'RELEASED' },
          { id: 'b', name: 'B', status: 'paused' },
          { id: 'c', name: 'C', status: 'beta' },
          { id: 'd', name: 'D', status: 'released' },
          { id: 'e', name: 'E', status: 'In development' },
          { id: 'f', name: 'F', status: 'in-dev' },
        ],
      },
      SITE_URL,
    );
    const groups = groupByStatus(site.projects);
    expect(groups.map((g) => [g.kind, g.label, g.projects.map((p) => p.id).sort().join()])).toEqual([
      ['released', 'Ready to use', 'a,d'],
      ['beta', 'In beta', 'c'],
      ['in_development', 'In development', 'e'],
      ['other', 'Other statuses', 'b,f'],
    ]);
    expect(groupByStatus(site.projects.filter((p) => p.id === 'b'))[0].label).toBe('paused');
  });

  it('keeps a date that cannot be read as the text it is', () => {
    expect(project({ updated: 'not a date' }).updated).toBe('not a date');
    expect(formatDate('not a date')).toEqual({ text: 'not a date', iso: null });
    expect(formatDate('2026-02-31')).toEqual({ text: '2026-02-31', iso: null });
    expect(formatDate('2026-11-20').iso).toBe('2026-11-20');
  });

  it('keeps HTML as plain text and makes unsafe links unclickable', () => {
    const site = normalizeSite(stressSite, SITE_URL);
    const html = site.projects.find((p) => p.id === 'acme-html')!;
    expect(html.name).toBe('<b>Not bold</b> & <i>not italic</i>');
    expect(html.links[0]).toMatchObject({ label: 'javascript link', href: null });
  });

  it('ignores fields it does not know', () => {
    const p = project({ secret: 'x', summary: 'S' }) as unknown as Record<string, unknown>;
    expect(p.secret).toBeUndefined();
  });

  it('splits about and description into paragraphs', () => {
    expect(project({ description: 'One\n\nTwo\r\n\r\nThree\n \nFour' }).description).toEqual([
      'One',
      'Two',
      'Three',
      'Four',
    ]);
  });

  it('turns numbers into text and drops items with nothing to show', () => {
    const p = project({
      highlights: [{ value: 23, label: 'methods' }, { value: null, label: '' }, 'bad'],
      features: [{ title: '', text: 'Only text' }, {}],
      links: [{ kind: 'docs', label: '', url: 'https://example.com/' }, { kind: 'x' }],
    });
    expect(p.highlights).toEqual([{ value: '23', label: 'methods' }]);
    expect(p.features).toEqual([{ title: '', text: 'Only text' }]);
    expect(p.links).toEqual([{ kind: 'docs', label: 'https://example.com/', url: 'https://example.com/', href: 'https://example.com/' }]);
  });

  it('removes repeated tags', () => {
    expect(project({ tags: ['AI', 'AI', 'Tools'] }).tags).toEqual(['AI', 'Tools']);
  });

  it('only counts featured when it is true', () => {
    expect(project({ featured: 'true' }).featured).toBe(false);
    expect(project({ featured: true }).featured).toBe(true);
  });

  it('keeps every project even with missing or repeated ids', () => {
    const site = normalizeSite(
      { company: { name: 'Co' }, projects: [{ id: 'x', name: 'One', status: 'beta' }, { id: 'x', name: 'Two', status: 'beta' }, { name: 'Three', status: 'beta' }, 'junk'] },
      SITE_URL,
    );
    expect(site.projects.map((p) => p.id).sort()).toEqual(['project-3', 'x', 'x-2']);
  });

  it('reads a company with nothing but a name', () => {
    const site = normalizeSite({ company: { name: 'Co' } }, SITE_URL);
    expect(site.company).toEqual({ name: 'Co', tagline: '', about: [], email: '', emailHref: null, links: [] });
    expect(site.projects).toEqual([]);
  });

  it('rejects data that is not an object', () => {
    expect(() => normalizeSite([1, 2], SITE_URL)).toThrow(SiteFormatError);
    expect(() => normalizeSite(null, SITE_URL)).toThrow(SiteFormatError);
  });

  it('puts ready projects first, featured and fresh first inside a group', () => {
    const site = normalizeSite(
      {
        company: { name: 'Co' },
        projects: [
          { id: 'old', name: 'Old', status: 'released', updated: '2025-01-01' },
          { id: 'arch', name: 'Arch', status: 'archived', featured: true },
          { id: 'new', name: 'New', status: 'released', updated: '2026-01-01' },
          { id: 'star', name: 'Star', status: 'released', featured: true },
          { id: 'beta', name: 'Beta', status: 'beta' },
        ],
      },
      SITE_URL,
    );
    expect(site.projects.map((p) => p.id)).toEqual(['star', 'new', 'old', 'beta', 'arch']);
  });
});

describe('resolveImage', () => {
  it('resolves paths next to site.json as local files', () => {
    expect(resolveImage('images/a.svg', SITE_URL)).toEqual({ kind: 'local', src: 'http://127.0.0.1:8000/images/a.svg', raw: 'images/a.svg' });
  });

  it('marks other hosts as external so they are not loaded with the page', () => {
    expect(resolveImage('https://cdn.example.com/a.png', SITE_URL)).toEqual({
      kind: 'external',
      url: 'https://cdn.example.com/a.png',
      host: 'cdn.example.com',
      raw: 'https://cdn.example.com/a.png',
    });
    expect(resolveImage('//cdn.example.com/a.png', SITE_URL)).toMatchObject({ kind: 'external', raw: '//cdn.example.com/a.png' });
  });

  it('allows inline data images and keeps other schemes only as text to show', () => {
    expect(resolveImage('data:image/png;base64,AAAA', SITE_URL)).toMatchObject({ kind: 'local' });
    for (const value of ['javascript:alert(1)', 'data:text/html,<script>', 'file:///etc/passwd']) {
      expect(resolveImage(value, SITE_URL)).toEqual({ kind: 'unusable', raw: value });
    }
    expect(resolveImage('', SITE_URL)).toBeNull();
  });
});
