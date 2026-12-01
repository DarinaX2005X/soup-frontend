// The footer is a place, not a line of links: on its own darker ground stand the company's
// name, the rest of its about text (the first thought is on the first screen), its email
// and its links by kind. Every part appears only
// when the data has it, so a company with nothing but a name still gets a finished footer.
//
// Above the ground the kit's footer scene: a strip of pixel ground with the company mark at
// home and a few project marks walking across (decorative, hidden from screen readers).

import { groupLinks, splitAbout, type Company, type Link, type Project, type Site } from '../data';
import { dataLink, dataText, h } from '../dom';
import { companyMarkSVG, createFooterScene, pixelIcon } from '../kit';
import { kitElement } from './kitDom';

export function createFooter(site: Site): HTMLElement {
  const { company } = site;
  const slot = sceneSlot();
  const footer = h(
    'footer',
    { class: 'site-footer' },
    slot,
    h(
      'div',
      { class: 'site-footer__ground' },
      h(
        'div',
        { class: 'container site-footer__grid' },
        h(
          'div',
          { class: 'site-footer__about', id: 'about', tabindex: '-1' },
          company.name &&
            h(
              'div',
              { class: 'site-footer__company' },
              kitElement(companyMarkSVG(company.name, { className: 'mark--m' })),
              dataText('h2', company.name, { class: 't-heading' }),
            ),
          // The first thought of the about text opens the site; the footer goes on from it.
          splitAbout(company.about).rest.map((paragraph) => dataText('p', paragraph, { class: 't-body t-reading' })),
        ),
        contactColumn(company),
      ),
    ),
  );
  slot.append(createFooterScene({ companyName: company.name, walkers: walkers(site.projects), listenOn: footer }));
  return footer;
}

/**
 * Up to five projects walk: featured ones first, then those ready to use, then the rest in
 * list order. Archived projects walk only when there is nothing else.
 */
function walkers(projects: Project[]): Project[] {
  const live = projects.filter((p) => p.status.kind !== 'archived');
  const pool = live.length > 0 ? live : projects;
  const rank = (p: Project) => (p.featured ? 0 : p.status.kind === 'released' ? 1 : 2);
  return pool
    .map((p, i) => ({ p, i }))
    .sort((a, b) => rank(a.p) - rank(b.p) || a.i - b.i)
    .slice(0, 5)
    .map(({ p }) => p);
}

/** The same ground without content, for the screen where the data did not load. */
export function createEmptyGround(): HTMLElement {
  const slot = sceneSlot();
  slot.append(createFooterScene({ walkers: [] }));
  return h('div', { class: 'site-footer', 'aria-hidden': 'true' }, slot, h('div', { class: 'site-footer__ground' }));
}

function sceneSlot(): HTMLElement {
  return h('div', { class: 'site-footer__scene', 'aria-hidden': 'true' });
}

function contactColumn(company: Company): HTMLElement | null {
  const groups = groupLinks(company.links);
  if (!company.email && groups.length === 0) return null;
  return h(
    'div',
    { class: 'site-footer__contact', id: 'contact', tabindex: '-1' },
    company.email &&
      h(
        'div',
        { class: 'site-footer__group' },
        h('h3', { class: 't-label t-quiet' }, 'Email'),
        h(
          'p',
          { class: 'site-footer__item t-lead' },
          company.emailHref
            ? dataText('a', company.email, { class: 'link', href: company.emailHref })
            : dataText('span', company.email),
        ),
      ),
    groups.length > 0 &&
      h(
        'div',
        { class: 'site-footer__groups' },
        groups.map((group) =>
          h(
            'div',
            { class: 'site-footer__group' },
            h('h3', { class: 't-label t-quiet' }, group.label),
            h('ul', {}, group.links.map((link) => h('li', { class: 'site-footer__item' }, companyLink(link)))),
          ),
        ),
      ),
  );
}

/** A link that leaves the site carries the small external mark; mailto and plain text do not. */
function companyLink(link: Link): HTMLElement {
  const element = dataLink(link, link.href ? { class: 'link' } : {});
  if (link.href && !link.href.startsWith('mailto:')) element.append(kitElement(pixelIcon('external')));
  return element;
}
