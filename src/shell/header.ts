// The header on every screen: the company's mark and name as the way home, a few ways on
// (to the projects, to the contacts, to the company's own site or code when the data has one)
// and the theme switch (system, light, dark). Without data (the page that says the content
// did not load) only the switch is shown.
//
// The bar is already in index.html, empty, so the page does not jump when it is filled.

import { groupLinks, type Company, type Link } from '../data';
import { dataText, h } from '../dom';
import { companyMarkSVG, pixelIcon } from '../kit';
import { homeHref, parseHash } from '../router';
import { kitElement } from './kitDom';
import { homeAddress } from './navigation';
import { createThemeSwitch } from './theme';

export interface SiteHeader {
  element: HTMLElement;
  /** Marks the home link as the current page while the home screen is shown. */
  setHome(isHome: boolean): void;
}

export interface HeaderPlaces {
  /** There is a list of projects to go to. */
  projects: boolean;
  /** id of the footer part with the contacts, and what to call it; null when there is none. */
  contact: { id: string; label: string } | null;
}

// A company link in the header has to stay a short word, like "GitHub" or "Website".
const HEADER_LINK_MAX = 16;

export function createHeader(company: Company | null, places: HeaderPlaces | null = null): SiteHeader {
  const element = document.querySelector<HTMLElement>('body > .site-header') ?? h('header', { class: 'site-header' });
  const bar = element.querySelector('.site-header__bar') ?? element.appendChild(h('div', { class: 'container site-header__bar' }));
  const home = company && brandLink(company);
  if (company?.name) setTabIcon(companyMarkSVG(company.name, { size: 32 }));
  const nav = company && places ? navigation(company, places) : null;
  const end = h('div', { class: 'site-header__end' }, nav, createThemeSwitch());
  if (home) bar.replaceChildren(home, end);
  else bar.replaceChildren(end);
  return {
    element,
    setHome(isHome) {
      // From a project page the list opens with the filters it was left with.
      bar.querySelector('.site-nav__projects')?.setAttribute('href', homeAddress());
      if (!home) return;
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
      : h('span', { class: 'visually-hidden' }, 'Home'),
  );
}

function navigation(company: Company, places: HeaderPlaces): HTMLElement | null {
  const items: HTMLElement[] = [];

  if (places.projects) {
    const projects = h('a', { class: 'site-nav__link site-nav__projects', href: homeHref(), 'data-section': 'projects' }, 'Projects');
    projects.addEventListener('click', (event) => {
      if (parseHash(location.hash)?.name !== 'home') return;
      event.preventDefault();
      goTo('projects');
    });
    items.push(projects);
  }

  if (places.contact) {
    const { id, label } = places.contact;
    const contact = h('a', { class: 'site-nav__link', href: `#${id}` }, label);
    // The footer is on every screen: no route change, only a scroll (the address keeps its route).
    contact.addEventListener('click', (event) => {
      event.preventDefault();
      goTo(id);
    });
    items.push(contact);
  }

  const own = ownLink(company.links);
  if (own) items.push(own);

  if (items.length === 0) return null;
  return h('nav', { class: 'site-nav', 'aria-label': 'Site' }, h('ul', { class: 'site-nav__list' }, items.map((item) => h('li', {}, item))));
}

/** The company's own website or code, when the data has one with a short name. */
function ownLink(links: Link[]): HTMLElement | null {
  for (const kind of ['site', 'github']) {
    const link = groupLinks(links)
      .find((g) => g.kind === kind)
      ?.links.find((l) => l.href && [...l.label].length <= HEADER_LINK_MAX);
    if (link) {
      const element = dataText('a', link.label, { class: 'site-nav__link site-nav__link--out', href: link.href!, rel: 'noopener noreferrer' });
      element.append(kitElement(pixelIcon('external')));
      return element;
    }
  }
  return null;
}

function goTo(id: string): void {
  const target = document.getElementById(id);
  if (!target) return;
  const smooth = !matchMedia('(prefers-reduced-motion: reduce)').matches;
  target.scrollIntoView({ behavior: smooth ? 'smooth' : 'auto', block: 'start' });
  target.focus({ preventScroll: true });
}

/** The company's pixel mark as the tab icon, inline (a data: address asks the server for nothing). */
function setTabIcon(markup: string): void {
  const link = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
  if (!link) return;
  const svg = markup.replace(/\s(class|aria-hidden|focusable)="[^"]*"/g, '');
  link.href = `data:image/svg+xml,${encodeURIComponent(svg)}`;
}
