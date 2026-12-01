import { describe, expect, it } from 'vitest';
import { normalizeSite } from '../../src/data/normalize';
import { filterOptions, filterProjects, findProject, formatDate, getChildren, getParent } from '../../src/data/projects';
import { groupByStatus, OTHER_GROUP, statusSummary } from '../../src/data/status';
import publicSite from '../../public/site.json';
import stressSite from '../fixtures/site.stress.json';

const SITE_URL = 'http://127.0.0.1:8000/site.json';
const soup = normalizeSite(publicSite, SITE_URL);
const acme = normalizeSite(stressSite, SITE_URL);

describe('status groups', () => {
  it('counts projects by status in display order', () => {
    expect(statusSummary(soup.projects).map((s) => [s.label, s.count])).toEqual([
      ['Ready to use', 1],
      ['In beta', 2],
      ['In development', 1],
    ]);
  });

  it('gives every project exactly one group', () => {
    const groups = groupByStatus(acme.projects);
    expect(groups.flatMap((g) => g.projects)).toHaveLength(acme.projects.length);
    expect(groups.map((g) => g.key)).toEqual(['released', 'beta', 'in_development', OTHER_GROUP, 'archived']);
  });
});

describe('parent and children', () => {
  it('links a project to its parent and back', () => {
    const streaming = findProject(soup, 'layer-streaming')!;
    const cli = findProject(soup, 'soup-cli')!;
    expect(getParent(soup, streaming)).toBe(cli);
    expect(getChildren(soup, cli)).toEqual([streaming]);
  });

  it('has no parent for an id that does not exist', () => {
    expect(getParent(acme, findProject(acme, 'acme-orphan')!)).toBeNull();
    expect(getParent(acme, findProject(acme, 'acme-child')!)?.id).toBe('acme-01');
  });
});

describe('filterProjects', () => {
  it('returns everything for an empty filter', () => {
    expect(filterProjects(acme.projects, {})).toEqual(acme.projects);
    expect(filterProjects(acme.projects, { query: '   ' })).toEqual(acme.projects);
  });

  it('searches case- and accent-insensitively, every word must match', () => {
    expect(filterProjects(soup.projects, { query: 'MAC fine' }).map((p) => p.id)).toEqual(['soup-cli']);
    const site = normalizeSite({ company: { name: 'C' }, projects: [{ id: 'r', name: 'Résumé builder', status: 'beta' }] }, SITE_URL);
    expect(filterProjects(site.projects, { query: 'resume' })).toHaveLength(1);
  });

  it('finds text in any script', () => {
    expect(filterProjects(acme.projects, { query: 'العربية' }).map((p) => p.id)).toEqual(['acme-i18n']);
  });

  it('filters by status, category and tag together', () => {
    expect(filterProjects(soup.projects, { status: 'beta' }).map((p) => p.id)).toEqual(['soup-wall', 'layer-streaming']);
    expect(filterProjects(soup.projects, { status: 'beta', category: 'Research' }).map((p) => p.id)).toEqual(['layer-streaming']);
    expect(filterProjects(soup.projects, { tag: 'Fine-tuning' })).toHaveLength(2);
    expect(filterProjects(acme.projects, { status: OTHER_GROUP })).toHaveLength(1);
  });

  it('filters a spelling of a known status with it, and every unknown status under one filter', () => {
    const odd = normalizeSite(
      {
        company: { name: 'Co' },
        projects: [
          { id: 'a', name: 'A', status: 'RELEASED' },
          { id: 'b', name: 'B', status: 'paused' },
          { id: 'c', name: 'C', status: 'released' },
          { id: 'd', name: 'D', status: 'Released!' },
        ],
      },
      'http://127.0.0.1:8000/site.json',
    );
    expect(filterOptions(odd.projects).statuses.map((s) => [s.value, s.label, s.count])).toEqual([
      ['released', 'Ready to use', 2],
      [OTHER_GROUP, 'Other statuses', 2],
    ]);
    expect(filterOptions(odd.projects.filter((p) => p.id === 'a')).statuses[0].label).toBe('Ready to use');
    expect(filterOptions(odd.projects.filter((p) => p.id === 'b')).statuses[0].label).toBe('paused');
    expect(filterProjects(odd.projects, { status: 'released' }).map((p) => p.id).sort()).toEqual(['a', 'c']);
    expect(filterProjects(odd.projects, { status: OTHER_GROUP }).map((p) => p.id).sort()).toEqual(['b', 'd']);
    // A search finds the project by the words the data used and by the group it belongs to.
    expect(filterProjects(odd.projects, { query: 'ready to use' }).map((p) => p.id).sort()).toEqual(['a', 'c']);
    expect(filterProjects(odd.projects, { query: 'RELEASED' }).map((p) => p.id).sort()).toEqual(['a', 'd']);
  });
});

describe('filterOptions', () => {
  it('lists only values that occur, with counts', () => {
    const options = filterOptions(soup.projects);
    expect(options.statuses.map((s) => s.value)).toEqual(['released', 'beta', 'in_development']);
    expect(options.categories.map((c) => c.value)).toEqual(['Desktop app', 'Developer tool', 'Research', 'Security']);
    expect(options.tags.find((t) => t.value === 'Fine-tuning')?.count).toBe(2);
  });
});

describe('formatDate', () => {
  it('formats a valid date and keeps anything else as given', () => {
    expect(formatDate('2026-11-20')).toEqual({ text: '20 Nov 2026', iso: '2026-11-20' });
    expect(formatDate('2026-02-31')).toEqual({ text: '2026-02-31', iso: null });
    expect(formatDate('last week')).toEqual({ text: 'last week', iso: null });
  });
});
