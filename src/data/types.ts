// The shape the views work with. Everything here is already cleaned by normalizeSite():
// an empty field is always '' (text), [] (list) or null (object), never undefined.

export type StatusKind = 'released' | 'beta' | 'in_development' | 'archived' | 'other';

export interface Status {
  kind: StatusKind;
  /** The value from the data, shown as is when kind is 'other'. */
  raw: string;
  /**
   * What the status plate says: the site's word for the four exact values of the brief
   * ("Ready to use"), otherwise the value as the data wrote it ("RELEASED", "paused").
   */
  label: string;
  /** Name of the readiness group: "Ready to use" for "RELEASED" too; the value itself when unknown. */
  group: string;
  /** Stable key for grouping and filters: the kind, or the raw value for 'other'. */
  key: string;
}

export interface Link {
  /** Lower-case kind from the data, 'other' when missing. */
  kind: string;
  /** Text to show. Falls back to the URL when the data has no label. */
  label: string;
  /** The URL exactly as given in the data. */
  url: string;
  /** Safe http, https or mailto address, or null: then show `label` as plain text. */
  href: string | null;
}

export interface Highlight {
  value: string;
  label: string;
}

export interface Feature {
  title: string;
  text: string;
}

/**
 * local: a file on this site (or a data: image), safe to put in <img src>.
 * external: a file on another host. It is never requested while the page loads; the project
 * page shows its address as a link the visitor can follow on purpose.
 * unusable: a value that is not an address of a picture (javascript:, garbage). Shown as text.
 * `raw` is always the value exactly as the data gave it.
 */
export type ProjectImage =
  | { kind: 'local'; src: string; raw: string }
  | { kind: 'external'; url: string; host: string; raw: string }
  | { kind: 'unusable'; raw: string };

export interface Project {
  id: string;
  name: string;
  tagline: string;
  summary: string;
  /** Paragraphs of the description. */
  description: string[];
  audience: string;
  status: Status;
  statusNote: string;
  category: string;
  /** Unique within the project, in data order. */
  tags: string[];
  license: string;
  install: string;
  links: Link[];
  highlights: Highlight[];
  features: Feature[];
  image: ProjectImage | null;
  /** id of an existing other project, otherwise null. */
  parentId: string | null;
  /**
   * The parent as the data names it when it is not another project of the list (an id that
   * does not exist, or the project itself). Shown as plain text; '' otherwise.
   */
  parentText: string;
  featured: boolean;
  /** YYYY-MM-DD as given, '' when missing. See formatDate(). */
  updated: string;
}

export interface Company {
  name: string;
  tagline: string;
  /** Paragraphs of the about text. */
  about: string[];
  email: string;
  /** mailto: address, or null when the email does not look like one. */
  emailHref: string | null;
  links: Link[];
}

export interface Site {
  company: Company;
  /** In display order: by readiness, then featured, then most recently updated, then name. */
  projects: Project[];
}
