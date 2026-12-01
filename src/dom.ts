// The only way views create DOM. Strings always become text nodes, never HTML,
// so text from site.json cannot turn into tags or scripts.

import type { Link } from './data';

/** What every screen returns: the document title and the content for #app. */
export interface View {
  title: string;
  content: Node;
}

export type Child = Node | string | false | null | undefined;
export type Attrs = Record<string, string | boolean | null | undefined>;

/** h('p', { class: 'note' }, 'text', otherNode). false/null/undefined children are skipped. */
export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs: Attrs = {},
  ...children: (Child | Child[])[]
): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  for (const [name, value] of Object.entries(attrs)) {
    if (value === true) element.setAttribute(name, '');
    else if (typeof value === 'string') element.setAttribute(name, value);
  }
  for (const child of children.flat()) {
    if (child) element.append(child);
  }
  return element;
}

/** An element holding text from the data. dir="auto" lets Arabic or Hebrew run right to left. */
export function dataText<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  value: string,
  attrs: Attrs = {},
): HTMLElementTagNameMap[K] {
  return h(tag, { dir: 'auto', ...attrs }, value);
}

/** A link from the data: <a> when the address is safe, plain text otherwise. */
export function dataLink(link: Link, attrs: Attrs = {}): HTMLElement {
  if (!link.href) return dataText('span', link.label, attrs);
  return dataText('a', link.label, { href: link.href, rel: 'noopener noreferrer', ...attrs });
}
