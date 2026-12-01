import { compareText, OTHER_LABEL, statusGroupKey } from './status';
import type { Project, Site } from './types';

export function findProject(site: Site, id: string): Project | null {
  return site.projects.find((p) => p.id === id) ?? null;
}

export function getParent(site: Site, project: Project): Project | null {
  return project.parentId ? findProject(site, project.parentId) : null;
}

/** Children in display order. */
export function getChildren(site: Site, project: Project): Project[] {
  return site.projects.filter((p) => p.parentId === project.id);
}

/**
 * The same projects, each one moved to just after its parent when the parent is in the list
 * too (grandchildren after their own parent). Everything else keeps its order. A parent
 * cycle (a → b → a) has no top, so its projects simply keep their places.
 */
export function nestChildren(projects: Project[]): Project[] {
  const ids = new Set(projects.map((p) => p.id));
  const children = new Map<string, Project[]>();
  for (const p of projects) {
    if (p.parentId && ids.has(p.parentId)) {
      children.set(p.parentId, [...(children.get(p.parentId) ?? []), p]);
    }
  }
  const out: Project[] = [];
  const placed = new Set<Project>();
  const place = (p: Project): void => {
    if (placed.has(p)) return;
    placed.add(p);
    out.push(p);
    for (const child of children.get(p.id) ?? []) place(child);
  };
  for (const p of projects) if (!p.parentId || !ids.has(p.parentId)) place(p);
  for (const p of projects) place(p);
  return out;
}

export interface ProjectFilter {
  /** Free text; every word has to be found somewhere in the project. */
  query?: string;
  /** Status group (see statusGroupKey): a kind, or OTHER_GROUP for every other status. */
  status?: string;
  category?: string;
  tag?: string;
}

export function filterProjects(projects: Project[], filter: ProjectFilter): Project[] {
  const words = fold(filter.query ?? '').split(/\s+/).filter(Boolean);
  return projects.filter(
    (p) =>
      (!filter.status || statusGroupKey(p.status) === filter.status) &&
      (!filter.category || p.category === filter.category) &&
      (!filter.tag || p.tags.includes(filter.tag)) &&
      words.every((word) => searchText(p).includes(word)),
  );
}

export interface FilterOption {
  value: string;
  label: string;
  count: number;
}

/** Values that occur in the data, for filter controls. Statuses in display order, the rest A–Z. */
export function filterOptions(projects: Project[]): {
  statuses: FilterOption[];
  categories: FilterOption[];
  tags: FilterOption[];
} {
  const statuses = new Map<string, FilterOption>();
  const categories = new Map<string, FilterOption>();
  const tags = new Map<string, FilterOption>();
  for (const p of projects) {
    // Statuses outside the four of the brief share one filter, like their group on the list.
    const key = statusGroupKey(p.status);
    const seen = statuses.get(key);
    count(statuses, key, seen && seen.label !== p.status.group ? OTHER_LABEL : p.status.group);
    if (p.category) count(categories, p.category, p.category);
    for (const tag of p.tags) count(tags, tag, tag);
  }
  const byLabel = (a: FilterOption, b: FilterOption) => compareText(a.label.toLowerCase(), b.label.toLowerCase()) || compareText(a.label, b.label);
  return {
    // projects are already in status order, so insertion order is display order
    statuses: [...statuses.values()],
    categories: [...categories.values()].sort(byLabel),
    tags: [...tags.values()].sort(byLabel),
  };
}

/** "2026-11-20" → { text: "20 Nov 2026", iso: "2026-11-20" }. Anything else is shown as given. */
export function formatDate(value: string): { text: string; iso: string | null } {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return { text: value, iso: null };
  const [year, month, day] = match.slice(1).map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  // Rejects dates like 2026-02-31 that Date would quietly roll over.
  if (date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return { text: value, iso: null };
  const text = date.toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
  return { text, iso: value };
}

function count(map: Map<string, FilterOption>, value: string, label: string): void {
  const option = map.get(value) ?? { value, label, count: 0 };
  option.label = label;
  option.count++;
  map.set(value, option);
}

const searchCache = new WeakMap<Project, string>();

function searchText(p: Project): string {
  let result = searchCache.get(p);
  if (result === undefined) {
    result = fold(
      [
        p.name,
        p.tagline,
        p.summary,
        p.audience,
        p.category,
        p.status.label,
        p.status.group,
        p.statusNote,
        ...p.tags,
        ...p.description,
        ...p.features.flatMap((f) => [f.title, f.text]),
      ].join('\n'),
    );
    searchCache.set(p, result);
  }
  return result;
}

/** Case- and accent-insensitive form for search: "Résumé" matches "resume". */
function fold(value: string): string {
  return value.normalize('NFKD').replace(/\p{M}/gu, '').toLocaleLowerCase();
}
