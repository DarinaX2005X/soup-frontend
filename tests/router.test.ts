import { describe, expect, it } from 'vitest';
import { parseHash, projectHref } from '../src/router';

describe('parseHash', () => {
  it('reads home and project routes', () => {
    expect(parseHash('')).toMatchObject({ name: 'home' });
    expect(parseHash('#/')).toMatchObject({ name: 'home' });
    expect(parseHash('#/?status=beta')).toMatchObject({ name: 'home' });
    expect((parseHash('#/?status=beta') as { params: URLSearchParams }).params.get('status')).toBe('beta');
    expect(parseHash('#/projects/soup-cli')).toEqual({ name: 'project', id: 'soup-cli' });
    expect(parseHash('#/projects/soup-cli/')).toEqual({ name: 'project', id: 'soup-cli' });
  });

  it('sends unknown paths to not found', () => {
    expect(parseHash('#/projects/')).toEqual({ name: 'not-found' });
    expect(parseHash('#/about')).toEqual({ name: 'not-found' });
    expect(parseHash('#/projects/%E0%A4%A')).toEqual({ name: 'not-found' });
  });

  it('leaves in-page anchors alone', () => {
    expect(parseHash('#main')).toBeNull();
  });

  it('round-trips any id', () => {
    for (const id of ['soup-cli', 'a b', 'проект', 'x/y?z']) {
      expect(parseHash(projectHref(id))).toEqual({ name: 'project', id });
    }
  });
});
