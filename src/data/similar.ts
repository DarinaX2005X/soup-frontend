import type { Project, Site } from './types';

/**
 * Projects whose id or name is close to an address that matched nothing, best first.
 * Catches a typo, a changed case or a missing dash: "Soup_CLI" and "soupcli" find "soup-cli".
 */
export function similarProjects(site: Site, missingId: string, limit = 3): Project[] {
  const wanted = squash(missingId);
  if (wanted.length < 3) return [];
  return site.projects
    .map((project) => ({ project, distance: Math.min(...[project.id, project.name].map((s) => closeness(wanted, squash(s)))) }))
    .filter((x) => x.distance <= Math.max(2, Math.floor(wanted.length / 4)))
    .sort((a, b) => a.distance - b.distance)
    .slice(0, limit)
    .map((x) => x.project);
}

/** Lower case, without accents, spaces and punctuation. */
function squash(text: string): string {
  return text
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLocaleLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, '');
}

/** 0 when one contains the other, otherwise the edit distance. */
function closeness(a: string, b: string): number {
  if (!b) return Infinity;
  if (b.includes(a) || (b.length >= 3 && a.includes(b))) return 0;
  return editDistance(a, b);
}

function editDistance(a: string, b: string): number {
  let previous = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      row[j] = Math.min(previous[j] + 1, row[j - 1] + 1, previous[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    previous = row;
  }
  return previous[b.length];
}
