import { describe, expect, it } from 'vitest';
import { normalizeSite } from '../../src/data/normalize';
import { nestChildren } from '../../src/data/projects';

const SITE_URL = 'http://127.0.0.1:8000/site.json';

function projects(list: Array<{ id: string; parent?: string }>) {
  const site = { company: { name: 'Test' }, projects: list.map((p) => ({ ...p, name: p.id, status: 'released' })) };
  // Keep the data order: normalizeSite sorts by name, and the ids are chosen to sort as listed.
  return normalizeSite(site, SITE_URL).projects;
}

const ids = (list: { id: string }[]) => list.map((p) => p.id);

describe('nestChildren', () => {
  it('moves children and grandchildren right after their parent', () => {
    const list = projects([{ id: 'a' }, { id: 'b', parent: 'd' }, { id: 'c' }, { id: 'd' }, { id: 'e', parent: 'b' }, { id: 'f', parent: 'd' }]);
    expect(ids(nestChildren(list))).toEqual(['a', 'c', 'd', 'b', 'e', 'f']);
  });

  it('leaves a child in place when its parent is not in the list', () => {
    const list = projects([{ id: 'a' }, { id: 'b', parent: 'z' }, { id: 'c', parent: 'a' }]);
    expect(ids(nestChildren(list.slice(1)))).toEqual(['b', 'c']);
  });

  it('keeps every project once when parents form a cycle', () => {
    const list = projects([{ id: 'a', parent: 'b' }, { id: 'b', parent: 'a' }, { id: 'c' }]);
    const nested = nestChildren(list);
    expect(nested).toHaveLength(3);
    expect(new Set(ids(nested))).toEqual(new Set(['a', 'b', 'c']));
  });
});
