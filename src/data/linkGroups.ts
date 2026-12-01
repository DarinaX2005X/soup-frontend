import type { Link } from './types';

export interface LinkGroup {
  /** A known kind, or 'other' for every kind the site has no word for. */
  kind: string;
  /** Interface word for the group, e.g. "Source code". */
  label: string;
  links: Link[];
}

// Kinds from the site.json schema, in the order a visitor looks for them.
const KIND_LABELS: Record<string, string> = {
  site: 'Website',
  docs: 'Documentation',
  github: 'Source code',
  download: 'Downloads',
  paper: 'Papers',
  video: 'Video',
  community: 'Community',
  social: 'Social media',
};

/**
 * Links grouped by kind, groups in a fixed order, links in data order.
 * Unknown kinds go to one last group, called "Links" when it is the only one.
 */
export function groupLinks(links: Link[]): LinkGroup[] {
  const groups = new Map<string, Link[]>();
  for (const link of links) {
    const kind = link.kind in KIND_LABELS ? link.kind : 'other';
    groups.set(kind, [...(groups.get(kind) ?? []), link]);
  }
  const order = [...Object.keys(KIND_LABELS), 'other'];
  return order
    .filter((kind) => groups.has(kind))
    .map((kind) => ({
      kind,
      label: KIND_LABELS[kind] ?? (groups.size === 1 ? 'Links' : 'More links'),
      links: groups.get(kind)!,
    }));
}
