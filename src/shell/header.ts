// The header on every screen: the company's mark and name as the way home, and the theme
// switch (system, light, dark). Without data (the page that says the content did not load) only the switch is shown.

import type { Company } from '../data';
import { dataText, h } from '../dom';
import { companyMarkSVG } from '../kit';
import { homeHref } from '../router';
import { kitElement } from './kitDom';
import { createThemeSwitch } from './theme';

export interface SiteHeader {
  element: HTMLElement;
  /** Marks the home link as the current page while the home screen is shown. */
  setHome(isHome: boolean): void;
}

export function createHeader(company: Company | null): SiteHeader {
  const home = company && brandLink(company);
  const element = h(
    'header',
    { class: 'site-header' },
    h('div', { class: 'container site-header__bar' }, home, createThemeSwitch()),
  );
  return {
    element,
    setHome(isHome) {
      if (!home) return;
      // Home opens with the company name as its large heading, so the header keeps only
      // the mark there; the name stays in the link for screen readers.
      home.querySelector('.site-brand__name')?.classList.toggle('visually-hidden', isHome);
      if (isHome) home.setAttribute('aria-current', 'page');
      else home.removeAttribute('aria-current');
    },
  };
}

function brandLink(company: Company): HTMLAnchorElement {
  // The sprite steps while the pointer is on the link (.mark-host), like a project card.
  return h(
    'a',
    { class: 'site-brand mark-host', href: homeHref() },
    kitElement(companyMarkSVG(company.name, { className: 'mark--s' })),
    company.name
      ? dataText('span', company.name, { class: 'site-brand__name' })
      : h('span', { class: 'visually-hidden' }, 'All projects'),
  );
}
