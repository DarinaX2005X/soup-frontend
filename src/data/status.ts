import type { Project, Status, StatusKind } from './types';

const KNOWN: Record<Exclude<StatusKind, 'other'>, string> = {
  released: 'Ready to use',
  beta: 'In beta',
  in_development: 'In development',
  archived: 'Archived',
};

/** Display order: what can be used today comes first, archived last. */
export const STATUS_ORDER: StatusKind[] = ['released', 'beta', 'in_development', 'other', 'archived'];

export function toStatus(value: string): Status {
  // "Released", "in-development" and "In development" still count as known statuses.
  const key = value.trim().toLowerCase().replace(/[\s-]+/g, '_');
  if (key in KNOWN) {
    const kind = key as keyof typeof KNOWN;
    return { kind, raw: value, label: KNOWN[kind], key: kind };
  }
  // Unknown values are shown exactly as given.
  return { kind: 'other', raw: value, label: value || 'Status not given', key: value };
}

export interface StatusGroup {
  key: string;
  kind: StatusKind;
  label: string;
  projects: Project[];
}

/** Groups projects by status in display order. Each unknown status gets its own group. */
export function groupByStatus(projects: Project[]): StatusGroup[] {
  const groups = new Map<string, StatusGroup>();
  for (const project of projects) {
    const { key, kind, label } = project.status;
    const group = groups.get(key) ?? { key, kind, label, projects: [] };
    group.projects.push(project);
    groups.set(key, group);
  }
  return [...groups.values()].sort(compareGroups);
}

export interface StatusCount {
  key: string;
  kind: StatusKind;
  label: string;
  count: number;
}

/** "2 ready to use, 1 in beta, ...": only statuses that occur, in display order. */
export function statusSummary(projects: Project[]): StatusCount[] {
  return groupByStatus(projects).map(({ key, kind, label, projects: list }) => ({
    key,
    kind,
    label,
    count: list.length,
  }));
}

export function compareStatus(a: Status, b: Status): number {
  return STATUS_ORDER.indexOf(a.kind) - STATUS_ORDER.indexOf(b.kind) || a.key.localeCompare(b.key);
}

function compareGroups(a: StatusGroup, b: StatusGroup): number {
  return compareStatus(a.projects[0].status, b.projects[0].status);
}
