// Light and dark theme. The site follows the system until the visitor picks the other theme;
// that choice is kept in localStorage. A small inline script in index.html applies it before
// the first paint, so the wrong theme never flashes.
//
// Only a choice that differs from the system is stored: switching back to the system's
// theme clears it, and the site follows the system again.

import { pixelIcon } from '../kit';
import { h } from '../dom';
import { kitElement, reducedMotion } from './kitDom';

export type Theme = 'light' | 'dark';

const STORAGE_KEY = 'theme'; // the same key as in index.html
const systemDark = matchMedia('(prefers-color-scheme: dark)');
const root = document.documentElement;

export function currentTheme(): Theme {
  const forced = root.dataset.theme;
  if (forced === 'light' || forced === 'dark') return forced;
  return systemDark.matches ? 'dark' : 'light';
}

function applyTheme(theme: Theme): void {
  const system: Theme = systemDark.matches ? 'dark' : 'light';
  try {
    if (theme === system) localStorage.removeItem(STORAGE_KEY);
    else localStorage.setItem(STORAGE_KEY, theme);
  } catch {
    // Storage can be blocked; the choice then lasts until the page is closed.
  }
  if (theme === system) delete root.dataset.theme;
  else root.dataset.theme = theme;
}

/**
 * Switches every colour at once. Component transitions are paused for the swap, so surfaces
 * do not fade through in-between colours; where view transitions exist, the new theme is
 * revealed in pixel steps from the button's corner.
 */
function switchTheme(theme: Theme): void {
  const swap = () => {
    root.dataset.switching = 'theme';
    applyTheme(theme);
  };
  const settle = () => requestAnimationFrame(() => requestAnimationFrame(() => delete root.dataset.switching));

  if (!document.startViewTransition || reducedMotion()) {
    swap();
    settle();
    return;
  }
  root.dataset.transition = 'theme';
  const transition = document.startViewTransition(swap);
  transition.finished.finally(() => {
    delete root.dataset.transition;
    settle();
  });
}

/** The header button. Its icon and name always describe what pressing it will do. */
export function createThemeToggle(): HTMLButtonElement {
  const button = h('button', { type: 'button', class: 'btn btn--secondary btn--icon site-header__theme' });
  const render = () => {
    const next: Theme = currentTheme() === 'dark' ? 'light' : 'dark';
    const name = `Switch to ${next} theme`;
    button.setAttribute('aria-label', name);
    button.title = name;
    button.replaceChildren(kitElement(pixelIcon(next === 'dark' ? 'moon' : 'sun')));
  };
  button.addEventListener('click', () => {
    switchTheme(currentTheme() === 'dark' ? 'light' : 'dark');
    render();
  });
  systemDark.addEventListener('change', render);
  render();
  return button;
}
