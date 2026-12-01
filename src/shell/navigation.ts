// What happens between two screens: where the page is scrolled, where focus goes and how
// the change looks.
//
// Going forward (a link was followed): the new screen starts at the top and focus moves to
// its h1, so a screen reader announces the new page. Going back or forward in history: the
// screen comes back at the scroll position it was left at, with focus on the link that was
// followed from it. Going from a project back to the list ("All projects"): the list comes
// back with the filters it had, scrolled to the card of the project just left. The browser's
// own scroll restoration is off because the screens are redrawn on every route change.
//
// The pixel change between screens plays only for a link the visitor pressed (a click or
// Enter), and never over a change that is still running. An address typed or changed by a
// script, the browser's back and forward buttons and a second press during a change all
// draw the new screen at once.

import { homeHref, parseHash, projectHref } from '../router';
import { reducedMotion } from './kitDom';
import { cancelFront, frontRunning, startFront } from './pixelFront';

/** The link the visitor followed: its href, and which of the links with that href it was. */
interface Via {
  href: string;
  index: number;
}

interface Left {
  scrollY: number;
  via: Via | null;
}

export type Arrival =
  | { kind: 'forward' }
  | { kind: 'history'; left: Left | null }
  /** Back to the list from a project: the card of `projectId`, or the old scroll position. */
  | { kind: 'return'; projectId: string | null; scrollY: number | null }
  /** To a part of home, e.g. the list of projects from the header. */
  | { kind: 'section'; id: string };

const leftScreens = new Map<string, Left>();
let followed: (Via & { arrival: Arrival }) | null = null;
// The list as it was last left: its address with the filters, and how far it was scrolled.
let lastHome: { hash: string; scrollY: number } | null = null;

const SCREEN_MS = 640;
// A press older than this did not cause the route change that follows it.
const PRESS_MS = 1000;
let pressed: { x: number; y: number; at: number } | null = null;

const screenKey = (hash: string) => (hash === '' || hash === '#' ? '#/' : hash);
const linksTo = (href: string) => document.querySelectorAll<HTMLElement>(`#app a[href="${CSS.escape(href)}"]`);
const isHome = (hash: string) => parseHash(hash)?.name === 'home';
const shownProject = () => {
  const route = parseHash(location.hash);
  return route?.name === 'project' ? route.id : null;
};

/** The address of the list as the visitor left it, filters included. */
export function homeAddress(): string {
  return lastHome?.hash ?? homeHref();
}

/**
 * Marks a link as the way back to the list. It is pointed at the list as the visitor left
 * it, and when followed, the list scrolls to the card of the project being left.
 */
export function asReturnLink(link: HTMLAnchorElement): HTMLAnchorElement {
  link.href = homeAddress();
  link.dataset.return = '';
  return link;
}

/** Call before startRouter(): this hashchange listener has to run before the router's one. */
export function watchNavigation(): void {
  history.scrollRestoration = 'manual';

  document.addEventListener(
    'click',
    (event) => {
      const link = (event.target as Element).closest?.<HTMLAnchorElement>('a[href^="#/"]');
      const plain = event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;
      if (!link || !plain || event.defaultPrevented) return;
      const href = link.getAttribute('href')!;
      // The next screen grows from here: the pointer, or the middle of the link from a keyboard.
      const box = link.getBoundingClientRect();
      pressed =
        event.detail > 0
          ? { x: event.clientX, y: event.clientY, at: performance.now() }
          : { x: box.left + box.width / 2, y: box.top + box.height / 2, at: performance.now() };
      // A link to the screen already shown does not change the hash, so nothing follows.
      if (screenKey(href) === screenKey(location.hash)) return;
      let arrival: Arrival = { kind: 'forward' };
      if (link.dataset.section) arrival = { kind: 'section', id: link.dataset.section };
      else if (link.dataset.return !== undefined && lastHome) {
        arrival = { kind: 'return', projectId: shownProject(), scrollY: lastHome.scrollY };
      }
      const within = link.closest('#app') ? [...linksTo(href)].indexOf(link) : -1;
      followed = { href, index: within, arrival };
    },
    true,
  );

  addEventListener('hashchange', (event) => {
    const old = new URL(event.oldURL).hash;
    leftScreens.set(screenKey(old), { scrollY, via: followed && followed.index >= 0 ? followed : null });
    if (isHome(old)) lastHome = { hash: screenKey(old), scrollY };
  });
}

/** How the visitor got to the screen that is about to be drawn. Read once per route change. */
export function takeArrival(): Arrival {
  // A press whose link did not change the address (its handler kept it on the page) says
  // nothing about this change.
  if (followed && screenKey(followed.href) === screenKey(location.hash)) {
    const { arrival } = followed;
    followed = null;
    return arrival;
  }
  followed = null;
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
  if (arrival.kind === 'return') {
    const card = arrival.projectId ? app.querySelector<HTMLElement>(`a.card__link[href="${CSS.escape(projectHref(arrival.projectId))}"]`) : null;
    if (arrival.scrollY !== null) scrollTo(0, arrival.scrollY);
    if (card) {
      // The card of the project just left, in view: where it was if it still is, centred if not.
      const box = card.closest('.card')!.getBoundingClientRect();
      if (box.top < 0 || box.bottom > innerHeight) scrollBy(0, box.top + box.height / 2 - innerHeight / 2);
      card.focus({ preventScroll: true });
    } else if (arrival.scrollY === null) {
      focusHeading(app, false);
    }
    return;
  }
  if (arrival.kind === 'section') {
    const section = document.getElementById(arrival.id);
    if (section) {
      section.scrollIntoView({ block: 'start' });
      section.focus({ preventScroll: true });
      return;
    }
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
export function wireSkipLink(link: HTMLAnchorElement, app: HTMLElement): void {
  link.addEventListener('click', (event) => {
    // A plain #app would replace #/projects/<id> in the address and lose the page on reload.
    event.preventDefault();
    focusHeading(app, false);
  });
}

/**
 * The point the change grows from, when the visitor's own press caused it: the pointer, or
 * the middle of the link pressed from the keyboard. Null for every other route change.
 */
function takePress(): { x: number; y: number } | null {
  const recent = pressed && performance.now() - pressed.at < PRESS_MS ? pressed : null;
  pressed = null;
  return recent;
}

/**
 * Draws the next screen. When the visitor pressed a link, view transitions exist, motion is
 * allowed and no other change is running, the new screen grows over the old one as a front
 * of pixels from what was pressed (pixelFront.ts), the header stays still, and a project's
 * mark travels between its card and its page (`fromId`: project of the screen being left,
 * `toId`: of the next one). Otherwise the screen is drawn at once, and a change still
 * running is ended first.
 */
export function changeScreen(update: () => void, fromId: string | null, toId: string | null): void {
  const press = takePress();
  if (!press || frontRunning() || !document.startViewTransition || reducedMotion()) {
    cancelFront();
    update();
    return;
  }
  const before = toId ? markNear(toId) : fromId ? heroMark() : null;
  name(before, 'project-mark');
  // The header holds still only when it is on screen on both sides; otherwise it would
  // slide in from above the window.
  const header = document.querySelector<HTMLElement>('.site-header');
  const onScreen = () => (header?.getBoundingClientRect().bottom ?? 0) > 0;
  name(onScreen() ? header : null, 'site-header');

  let after: HTMLElement | null = null;
  const transition = startFront(
    'page',
    () => {
      name(before, '');
      update();
      after = toId ? heroMark() : fromId ? markNear(fromId) : null;
      // The mark flies only to a place the visitor sees; otherwise it simply goes.
      if (after && !inView(after)) after = null;
      if (before) name(after, 'project-mark');
      if (!onScreen()) name(header, '');
    },
    { ...press, duration: SCREEN_MS },
  );
  transition.finished.finally(() => {
    name(after, '');
    name(header, '');
  });
}

function inView(element: HTMLElement): boolean {
  const box = element.getBoundingClientRect();
  return box.bottom > 0 && box.top < innerHeight && box.right > 0 && box.left < innerWidth;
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
  return document.querySelector<HTMLElement>('#app main .pp-intro .mark, #app main .pp-intro .mark-img');
}
