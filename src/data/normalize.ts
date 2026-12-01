import { emailHref, safeHref } from './links';
import { compareStatus, compareText, toStatus } from './status';
import type { Company, Feature, Highlight, Link, Project, ProjectImage, Site } from './types';

/** site.json is not an object we can read at all. */
export class SiteFormatError extends Error {}

type Raw = Record<string, unknown>;

/**
 * Turns whatever site.json contains into a clean Site.
 * Missing, null, '' and [] all become the same empty value; fields we do not know are dropped.
 * `siteUrl` is the address of site.json: image paths are relative to it.
 */
export function normalizeSite(input: unknown, siteUrl: string): Site {
  if (!isObject(input)) throw new SiteFormatError('site.json is not a JSON object');
  const company = normalizeCompany(isObject(input.company) ? input.company : {});

  const usedIds = new Set<string>();
  const projects = list(input.projects)
    .filter(isObject)
    .map((raw, index) => normalizeProject(raw, index, usedIds, siteUrl));

  const ids = new Set(projects.map((p) => p.id));
  for (const project of projects) {
    if (project.parentId === project.id || (project.parentId && !ids.has(project.parentId))) {
      // Not a link to another project, but still a field of the data: kept as text.
      project.parentText = project.parentId;
      project.parentId = null;
    }
  }

  return { company, projects: projects.sort(compareProjects) };
}

function normalizeCompany(raw: Raw): Company {
  const email = text(isObject(raw.contact) ? raw.contact.email : undefined);
  return {
    name: text(raw.name),
    tagline: text(raw.tagline),
    about: paragraphs(text(raw.about)),
    email,
    emailHref: emailHref(email),
    links: links(raw.links),
  };
}

function normalizeProject(raw: Raw, index: number, usedIds: Set<string>, siteUrl: string): Project {
  const id = uniqueId(text(raw.id) || `project-${index + 1}`, usedIds);
  return {
    id,
    name: text(raw.name) || id,
    tagline: text(raw.tagline),
    summary: text(raw.summary),
    description: paragraphs(text(raw.description)),
    audience: text(raw.audience),
    status: toStatus(text(raw.status)),
    statusNote: text(raw.status_note),
    category: text(raw.category),
    tags: [...new Set(list(raw.tags).map(text).filter(Boolean))],
    license: text(raw.license),
    install: text(raw.install),
    links: links(raw.links),
    highlights: list(raw.highlights)
      .filter(isObject)
      .map((h): Highlight => ({ value: text(h.value), label: text(h.label) }))
      .filter((h) => h.value || h.label),
    features: list(raw.features)
      .filter(isObject)
      .map((f): Feature => ({ title: text(f.title), text: text(f.text) }))
      .filter((f) => f.title || f.text),
    image: resolveImage(text(raw.image), siteUrl),
    parentId: text(raw.parent) || null,
    parentText: '',
    featured: raw.featured === true,
    updated: text(raw.updated),
  };
}

/** Ready to use first, then beta, in development, unknown, archived; featured and fresh first inside. */
function compareProjects(a: Project, b: Project): number {
  return (
    compareStatus(a.status, b.status) ||
    Number(b.featured) - Number(a.featured) ||
    compareText(b.updated, a.updated) ||
    compareText(a.name.toLowerCase(), b.name.toLowerCase())
  );
}

/**
 * Same host as site.json (or an inline data: image) → local, shown as <img>.
 * Another host → external: never requested on load, the gate forbids requests outside 127.0.0.1.
 * Anything else (javascript:, file:, garbage) → unusable: never a picture, shown as text.
 */
export function resolveImage(value: string, siteUrl: string): ProjectImage | null {
  if (!value) return null;
  const raw = value;
  if (/^data:image\/(png|jpe?g|gif|webp|avif|svg\+xml)[;,]/i.test(value)) {
    return { kind: 'local', src: value, raw };
  }
  let url: URL;
  try {
    url = new URL(value, siteUrl);
  } catch {
    return { kind: 'unusable', raw };
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return { kind: 'unusable', raw };
  if (url.origin === new URL(siteUrl).origin) return { kind: 'local', src: url.href, raw };
  return { kind: 'external', url: url.href, host: url.host, raw };
}

function links(value: unknown): Link[] {
  return list(value)
    .filter(isObject)
    .map((raw): Link => {
      const url = text(raw.url);
      return {
        kind: text(raw.kind).toLowerCase() || 'other',
        label: text(raw.label) || url,
        url,
        href: safeHref(url),
      };
    })
    .filter((link) => link.label);
}

/** Any text field: strings are trimmed, numbers become text, everything else is empty. */
function text(value: unknown): string {
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  if (typeof value !== 'string') return '';
  return value.replace(/\r\n?/g, '\n').trim();
}

function paragraphs(value: string): string[] {
  return value
    .split(/\n[ \t]*\n/)
    .map((p) => p.trim())
    .filter(Boolean);
}

/** A list field. A single string is read as a list of one, so `"tags": "AI"` still shows. */
function list(value: unknown): unknown[] {
  if (Array.isArray(value)) return value;
  if (typeof value === 'string' && value.trim()) return [value];
  return [];
}

function uniqueId(id: string, used: Set<string>): string {
  let result = id;
  for (let n = 2; used.has(result); n++) result = `${id}-${n}`;
  used.add(result);
  return result;
}

function isObject(value: unknown): value is Raw {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
