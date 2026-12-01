import type { Project, Status, StatusKind } from './types';

const KNOWN: Record<Exclude<StatusKind, 'other'>, string> = {
  released: 'Ready to use',
  beta: 'In beta',
  in_development: 'In development',
  archived: 'Archived',
};

/** Display order: what can be used today comes first, archived last. */
export const STATUS_ORDER: StatusKind[] = ['released', 'beta', 'in_development', 'other', 'archived'];

/**
 * The brief names four values: released, beta, in_development, archived. "Any other value is
 * shown as given", so only those exact words get the site's own wording; "RELEASED" or
 * "In development" are other values and appear on the page exactly as the data has them.
 */
export function toStatus(value: string): Status {
  if (Object.hasOwn(KNOWN, value)) {
    const kind = value as keyof typeof KNOWN;
    return { kind, raw: value, label: KNOWN[kind], key: kind };
  }
  return { kind: 'other', raw: value, label: value || 'Status not given', key: value };
}

export interface StatusGroup {
  key: string;
  kind: StatusKind;
  label: string;
  projects: Project[];
}

/**
 * Groups projects by status in display order. Statuses the site has no word for share one
 * group, so a list with five odd values does not break into five groups of one; it is named
 * by the value itself when they all have the same one.
 */
export function groupByStatus(projects: Project[]): StatusGroup[] {
  const groups = new Map<string, StatusGroup>();
  for (const project of projects) {
    const { kind, label } = project.status;
    const groupKey = statusGroupKey(project.status);
    const group = groups.get(groupKey) ?? { key: groupKey, kind, label, projects: [] };
    if (group.label !== label) group.label = 'Other statuses';
    group.projects.push(project);
    groups.set(groupKey, group);
  }
  return [...groups.values()].sort(compareGroups);
}

/** Key of the one group for every status outside the four the brief names. */
export const OTHER_GROUP = 'other';

/** The group a status belongs to: its kind for the four of the brief, OTHER_GROUP for the rest. */
export function statusGroupKey(status: Status): string {
  return status.kind === 'other' ? OTHER_GROUP : status.key;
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
