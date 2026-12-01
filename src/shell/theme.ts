// Colour theme: follow the system (the default), light or dark. An explicit choice is kept in
// localStorage and set as data-theme on <html>; "system" removes both. The inline script in
// index.html applies the stored choice before the first paint, so the wrong theme never flashes.
//
// Changing the theme is a change of light, made of the site's material: the new theme grows
// out of the button as a front of pixels (pixelFront.ts), and no surface ever passes through
// an in-between colour. Reduced motion, or a browser without view transitions: the theme
// changes at once.

import { pixelIcon, type IconName } from '../kit';
import { h } from '../dom';
import { kitElement, reducedMotion } from './kitDom';
import { cancelFront, frontRunning, startFront } from './pixelFront';

export type ThemeChoice = 'system' | 'light' | 'dark';

const STORAGE_KEY = 'theme'; // the same key as in index.html
const systemDark = matchMedia('(prefers-color-scheme: dark)');
const root = document.documentElement;

const OPTIONS: Array<{ value: ThemeChoice; text: string; icon: IconName }> = [
  { value: 'system', text: 'Same as system', icon: 'auto' },
  { value: 'light', text: 'Light', icon: 'sun' },
  { value: 'dark', text: 'Dark', icon: 'moon' },
];

export function currentChoice(): ThemeChoice {
  const forced = root.dataset.theme;
  return forced === 'light' || forced === 'dark' ? forced : 'system';
}

function shownTheme(choice: ThemeChoice): 'light' | 'dark' {
  if (choice !== 'system') return choice;
  return systemDark.matches ? 'dark' : 'light';
}

function applyChoice(choice: ThemeChoice): void {
  try {
    if (choice === 'system') localStorage.removeItem(STORAGE_KEY);
    else localStorage.setItem(STORAGE_KEY, choice);
  } catch {
    // Storage can be blocked; the choice then lasts until the page is closed.
  }
  if (choice === 'system') delete root.dataset.theme;
  else root.dataset.theme = choice;
}

// ---------- the change ----------

const REVEAL_MS = 760;

/** The choice being shown or on its way. */
let target: ThemeChoice = currentChoice();

/** The switch on the page. */
let shown: { render(): void; close(): void } | null = null;

/**
 * Switches the theme with the pixel front growing out of `from` (the theme button). While
 * the previous switch is still growing, it ends that one and switches at once.
 */
function switchTheme(choice: ThemeChoice, from: Element): void {
  const before = shownTheme(target);
  target = choice;
  // No colour transition starts with the change, so no surface passes through an in-between
  // colour: data-theme-swap turns the hover transitions off (shell.css) in the same style
  // change as the new colours, and is taken away once the new theme is all on screen. (Asking
  // every animation to finish after the fact made the browser create and then end hundreds
  // of transitions, the slowest part of the change on a phone.)
  const swap = () => {
    root.dataset.themeSwap = '';
    applyChoice(choice);
  };
  const settle = () => {
    // Two frames: the new colours have been painted once without transitions.
    requestAnimationFrame(() => requestAnimationFrame(() => delete root.dataset.themeSwap));
  };
  if (frontRunning() || !document.startViewTransition || reducedMotion() || shownTheme(choice) === before) {
    cancelFront();
    swap();
    settle();
    return;
  }

  const box = from.getBoundingClientRect();
  const transition = startFront('theme', swap, {
    x: box.left + box.width / 2,
    y: box.top + box.height / 2,
    duration: REVEAL_MS,
  });
  transition.finished.catch(() => {}).finally(settle);
}

// ---------- the switch ----------

/**
 * One button in the header showing the theme in use (system, light or dark); it opens a
 * small menu with the three choices in words. Keyboard: Enter, Space or the down arrow open
 * it on the chosen item, arrows move, Enter chooses, Escape closes and returns to the button.
 */
export function createThemeSwitch(): HTMLElement {
  const label = (choice: ThemeChoice) => OPTIONS.find((o) => o.value === choice)!;
  const button = h('button', {
    type: 'button',
    class: 'btn btn--secondary btn--icon',
    'aria-haspopup': 'menu',
    'aria-expanded': 'false',
    'aria-controls': 'theme-menu',
  });
  const items = OPTIONS.map((option) => {
    const item = h(
      'button',
      { type: 'button', class: 'px menu__item', role: 'menuitemradio', tabindex: '-1', 'data-value': option.value },
      kitElement(pixelIcon(option.icon)),
      h('span', { class: 'menu__label' }, option.text),
      kitElement(pixelIcon('check', 'icon menu__check')),
    );
    item.addEventListener('click', () => choose(option.value));
    return item;
  });
  const menu = h('div', { class: 'px menu', id: 'theme-menu', role: 'menu', 'aria-label': 'Colour theme', hidden: true }, items);
  const host = h('div', { class: 'menu-host site-header__theme' }, button, menu);

  function render(): void {
    const { icon, text } = label(target);
    button.replaceChildren(kitElement(pixelIcon(icon)));
    button.setAttribute('aria-label', `Colour theme: ${text}`);
    button.title = `Colour theme: ${text}`;
    for (const item of items) item.setAttribute('aria-checked', String(item.dataset.value === target));
  }

  function open(): void {
    menu.hidden = false;
    button.setAttribute('aria-expanded', 'true');
    (items.find((item) => item.dataset.value === target) ?? items[0]).focus();
    document.addEventListener('pointerdown', outside, true);
  }

  function close(focusButton: boolean): void {
    if (menu.hidden) return;
    menu.hidden = true;
    button.setAttribute('aria-expanded', 'false');
    document.removeEventListener('pointerdown', outside, true);
    if (focusButton) button.focus();
  }

  function outside(event: Event): void {
    if (!host.contains(event.target as Node)) close(false);
  }

  function choose(choice: ThemeChoice): void {
    close(true);
    if (choice !== target) switchTheme(choice, button);
    render();
  }

  button.addEventListener('click', () => (menu.hidden ? open() : close(true)));
  button.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      open();
    }
  });
  menu.addEventListener('keydown', (event) => {
    const at = items.indexOf(document.activeElement as HTMLButtonElement);
    const move = (to: number) => items[(to + items.length) % items.length].focus();
    if (event.key === 'ArrowDown') move(at + 1);
    else if (event.key === 'ArrowUp') move(at - 1);
    else if (event.key === 'Home') move(0);
    else if (event.key === 'End') move(items.length - 1);
    else if (event.key === 'Escape') close(true);
    else if (event.key === 'Tab') {
      close(false);
      return;
    } else return;
    event.preventDefault();
  });

  // A header drawn again (the data came on a second try) replaces the switch.
  shown?.close();
  shown = { render, close: () => close(false) };
  render();
  return host;
}

// Another tab changed the choice. One listener for the page, whichever switch is shown.
addEventListener('storage', (event) => {
  if (event.key !== STORAGE_KEY && event.key !== null) return;
  const stored = event.newValue;
  if (stored === 'light' || stored === 'dark') root.dataset.theme = stored;
  else delete root.dataset.theme;
  target = currentChoice();
  shown?.render();
});
