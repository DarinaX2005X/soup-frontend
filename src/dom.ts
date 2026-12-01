// The only way views create DOM. Strings always become text nodes, never HTML,
// so text from site.json cannot turn into tags or scripts.

import type { Link } from './data';

/** What every screen returns: the document title and the content for #app. */
export interface View {
  title: string;
  content: Node;
  /** Settles when content still being added after the first frame is all there. */
  ready?: Promise<void>;
  /**
   * Called once the content is on the page, before the scroll position and focus are set:
   * whatever lays itself out in later frames does it here, so they are set on the final layout.
   */
  shown?: () => void;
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

// ---------- the lifetime of a screen ----------
// Screens are drawn again on every route change, and a screen can start things that outlive
// its elements: listeners on the window or on a media query, observers, timers, an animation
// loop, a list still being built. Each of them ties itself to the signal of the screen being
// built (screenSignal) and lets go when that signal aborts, which happens when the next screen
// is on the page.

let screen = new AbortController();

/** The signal of the screen being built now; it aborts once another screen replaces it. */
export function screenSignal(): AbortSignal {
  return screen.signal;
}

/**
 * Starts building a new screen. Returns the function that ends the previous one: call it once
 * the new screen is on the page.
 */
export function startScreen(): () => void {
  const previous = screen;
  screen = new AbortController();
  return () => previous.abort();
}

/** Runs `stop` when the screen of `signal` is gone (at once if it already is). */
export function whenGone(signal: AbortSignal, stop: () => void): void {
  if (signal.aborted) stop();
  else signal.addEventListener('abort', stop, { once: true });
}

/**
 * The next frame, then a fresh task in it: work split this way lets the browser paint between
 * the pieces. A hidden tab (no frames) goes on after a moment.
 */
export function nextFrame(): Promise<void> {
  return new Promise((resolve) => {
    let done = false;
    const go = () => {
      if (done) return;
      done = true;
      setTimeout(resolve, 0);
    };
    requestAnimationFrame(go);
    setTimeout(go, 120);
  });
}
