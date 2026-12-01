// What happens between two screens: where the page is scrolled, where focus goes and how
// the change looks.
//
// Going forward (a link was followed): the new screen starts at the top and focus moves to
// its h1, so a screen reader announces the new page. Going back or forward in history: the
// screen comes back at the scroll position it was left at, with focus on the link that was
// followed from it. The browser's own scroll restoration is off because the screens are
// redrawn on every route change.

import { projectHref } from '../router';
import { reducedMotion } from './kitDom';
import { startFront, type Front } from './pixelFront';

/** The link the visitor followed: its href, and which of the links with that href it was. */
interface Via {
  href: string;
  index: number;
}

interface Left {
  scrollY: number;
  via: Via | null;
}

export type Arrival = { kind: 'forward' } | { kind: 'history'; left: Left | null };

const leftScreens = new Map<string, Left>();
let followed: Via | null = null;
// The screen change: how long the front takes, the one running, and where it starts.
const SCREEN_MS = 640;
let screenFront: Front | null = null;
let pressed: { x: number; y: number; at: number } | null = null;

const screenKey = (hash: string) => (hash === '' || hash === '#' ? '#/' : hash);
const linksTo = (href: string) => document.querySelectorAll<HTMLElement>(`#app a[href="${CSS.escape(href)}"]`);

/** Call before startRouter(): this hashchange listener has to run before the router's one. */
export function watchNavigation(): void {
  history.scrollRestoration = 'manual';

  document.addEventListener(
    'click',
    (event) => {
      const link = (event.target as Element).closest?.<HTMLElement>('a[href^="#/"]');
      const plain = event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;
      if (!link || !plain) return;
      const href = link.getAttribute('href')!;
      // The next screen grows from here: the pointer, or the middle of the link from a keyboard.
      const box = link.getBoundingClientRect();
      pressed =
        event.detail > 0
          ? { x: event.clientX, y: event.clientY, at: performance.now() }
          : { x: box.left + box.width / 2, y: box.top + box.height / 2, at: performance.now() };
      // A link to the screen already shown does not change the hash, so nothing follows.
      if (screenKey(href) !== screenKey(location.hash)) followed = { href, index: [...linksTo(href)].indexOf(link) };
    },
    true,
  );

  addEventListener('hashchange', (event) => {
    leftScreens.set(screenKey(new URL(event.oldURL).hash), { scrollY, via: followed });
  });
}

/** How the visitor got to the screen that is about to be drawn. Read once per route change. */
export function takeArrival(): Arrival {
  if (followed) {
    followed = null;
    return { kind: 'forward' };
  }
  return { kind: 'history', left: leftScreens.get(screenKey(location.hash)) ?? null };
}

/** Puts scroll and focus where the visitor expects them on the screen just drawn. */
export function settle(arrival: Arrival, app: HTMLElement): void {
  if (arrival.kind === 'history' && arrival.left) {
    const { via, scrollY: y } = arrival.left;
    const links = via ? [...linksTo(via.href)] : [];
    const link = via ? (links[via.index] ?? links[0]) : null;
    if (link) link.focus({ preventScroll: true });
    else focusHeading(app, true);
    scrollTo(0, y);
    return;
  }
  scrollTo(0, 0);
  focusHeading(app, true);
}

function focusHeading(app: HTMLElement, preventScroll: boolean): void {
  const heading = app.querySelector<HTMLElement>('h1');
  if (!heading) return;
  if (!heading.hasAttribute('tabindex')) heading.tabIndex = -1;
  heading.focus({ preventScroll });
}

/** "Skip to content": moves focus to the screen's heading without touching the route. */
export function createSkipLink(app: HTMLElement): HTMLAnchorElement {
  const link = document.createElement('a');
  link.className = 'skip-link';
  link.href = '#app';
  link.textContent = 'Skip to content';
  link.addEventListener('click', (event) => {
    // A plain #app would replace #/projects/<id> in the address and lose the page on reload.
    event.preventDefault();
    focusHeading(app, false);
  });
  return link;
}


/** Where the next screen grows from: the point that was clicked, or the top corner. */
function frontOrigin(): { x: number; y: number } {
  const recent = pressed && performance.now() - pressed.at < 1500 ? pressed : null;
  pressed = null;
  return recent ?? { x: 0, y: 0 };
}

/**
 * Draws the next screen. With view transitions and motion allowed, the new screen grows over
 * the old one as a front of pixels from what was clicked (pixelFront.ts), the header stays
 * still, and a project's mark travels between its card and its page (`fromId`: project of
 * the screen being left, `toId`: of the next one).
 */
export function changeScreen(update: () => void, fromId: string | null, toId: string | null): void {
  screenFront?.cancel();
  if (!document.startViewTransition || reducedMotion()) {
    update();
    return;
  }
  const root = document.documentElement;
  const before = toId ? markNear(toId) : fromId ? heroMark() : null;
  name(before, 'project-mark');
  // The header holds still only when it is on screen on both sides; otherwise it would
  // slide in from above the window.
  const header = document.querySelector<HTMLElement>('.site-header');
  const onScreen = () => (header?.getBoundingClientRect().bottom ?? 0) > 0;
  name(onScreen() ? header : null, 'site-header');

  let after: HTMLElement | null = null;
  const { transition, front } = startFront(
    'page',
    () => {
      name(before, '');
      update();
      after = toId ? heroMark() : fromId ? markNear(fromId) : null;
      if (before) name(after, 'project-mark');
      if (!onScreen()) name(header, '');
    },
    { ...frontOrigin(), duration: SCREEN_MS },
  );
  screenFront = front;
  transition.finished.finally(() => {
    name(after, '');
    name(header, '');
    if (screenFront !== front) return;
    screenFront = null;
    delete root.dataset.transition;
  });
}

function name(element: HTMLElement | null, value: string): void {
  if (element) element.style.viewTransitionName = value;
}

/**
 * The mark shown next to a link to the project: in its card on home, or beside a parent or
 * child link. Links without a mark (a breadcrumb, a line of text) are skipped.
 */
function markNear(id: string): HTMLElement | null {
  for (const link of linksTo(projectHref(id))) {
    const holder = link.closest('.card, li') ?? link;
    const mark = holder.querySelector<HTMLElement>('.mark, .mark-img');
    if (mark) return mark;
  }
  return null;
}

/** The project's own large mark at the top of its page. */
function heroMark(): HTMLElement | null {
  return document.querySelector<HTMLElement>('#app main .mark, #app main .mark-img');
}
