import type { Project, Status, StatusKind } from './types';

const KNOWN: Record<Exclude<StatusKind, 'other'>, string> = {
  released: 'Ready to use',
  beta: 'In beta',
  in_development: 'In development',
  archived: 'Archived',
};

/** Display order: what can be used today comes first, archived last. */
export const STATUS_ORDER: StatusKind[] = ['released', 'beta', 'in_development', 'other', 'archived'];

/** Name of the one group for every status the site cannot read. */
export const OTHER_LABEL = 'Other statuses';

/**
 * The brief names four values: released, beta, in_development, archived. Data written by
 * hand spells them in other ways too ("RELEASED", "In development", "in-development"), and
 * those plainly mean the same thing: case, spaces, hyphens and underscores are ignored when
 * the status is read. Nothing else is guessed ("in-dev", "Released!", "beta2" stay unknown).
 *
 * "Any other value is shown as given": the words the data wrote are what the status plate
 * shows whenever they differ from the four exact values, so "RELEASED" reads "RELEASED" on
 * its card, in the group "Ready to use". An unknown value is shown as given and its readiness
 * is not guessed at all.
 */
export function toStatus(value: string): Status {
  const canonical = value.toLowerCase().replace(/[\s_-]+/g, '_').replace(/^_+|_+$/g, '');
  if (Object.hasOwn(KNOWN, canonical)) {
    const kind = canonical as keyof typeof KNOWN;
    const label = value === kind ? KNOWN[kind] : value;
    return { kind, raw: value, label, key: kind, group: KNOWN[kind] };
  }
  const label = value || 'Status not given';
  return { kind: 'other', raw: value, label, key: value, group: label };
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
    const { kind, group: label } = project.status;
    const groupKey = statusGroupKey(project.status);
    const group = groups.get(groupKey) ?? { key: groupKey, kind, label, projects: [] };
    if (group.label !== label) group.label = OTHER_LABEL;
    group.projects.push(project);
    groups.set(groupKey, group);
  }
  return [...groups.values()].sort(compareGroups);
}

/** Key of the one group for every status outside the four of the brief. */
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

/** Plain comparison: the order only has to be stable, and the locale-aware one is slow to start. */
export function compareText(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

export function compareStatus(a: Status, b: Status): number {
  return STATUS_ORDER.indexOf(a.kind) - STATUS_ORDER.indexOf(b.kind) || compareText(a.key, b.key);
}

function compareGroups(a: StatusGroup, b: StatusGroup): number {
  return compareStatus(a.projects[0].status, b.projects[0].status);
}
