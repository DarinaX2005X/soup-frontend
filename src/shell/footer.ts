// The footer is a place, not a line of links: on its own darker ground stand the company's
// name, the rest of its about text (the first thought is on the first screen), its email
// and its links as tiles with pixel icons. Every part appears only
// when the data has it, so a company with nothing but a name still gets a finished footer.
//
// Above the ground the kit's footer scene: the company's name in large glowing pixels on a
// strip of pixel ground, the company mark at home and a few project marks walking across in
// front of the name (decorative, hidden from screen readers).

import { groupLinks, splitAbout, type Company, type Link, type Project, type Site } from '../data';
import { dataLink, dataText, h } from '../dom';
import { companyMarkSVG, createFooterScene, linkTile } from '../kit';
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

/**
 * The scene's strip of pixel ground in the dawn, without a name, walkers or the footer's
 * block of text, for the screen where the data did not load: there is nothing to say there.
 */
export function createEmptyGround(signal?: AbortSignal): HTMLElement {
  const slot = sceneSlot();
  slot.append(createFooterScene({ walkers: [], signal }));
  return h('div', { class: 'site-footer site-footer--bare', 'aria-hidden': 'true' }, slot);
}

function sceneSlot(): HTMLElement {
  return h('div', { class: 'site-footer__scene', 'aria-hidden': 'true' });
}

/**
 * Email and links as one set of tiles, each with a pixel icon for where it leads (the kit picks
 * it from the address, then the kind) and the kind of place in words under its label.
 */
function contactColumn(company: Company): HTMLElement | null {
  const groups = groupLinks(company.links);
  if (!company.email && groups.length === 0) return null;
  const email =
    company.email &&
    h(
      'li',
      // The address on a tile of its own across the row, so it is never squeezed.
      { class: 'link-tiles__wide' },
      linkTile(company.emailHref ? dataText('a', company.email, { href: company.emailHref }) : dataText('span', company.email), {
        kind: 'email',
        note: 'Email',
      }),
    );
  const links = groups.flatMap((group) =>
    group.links.map((link: Link) =>
      h('li', {}, linkTile(dataLink(link), { kind: link.kind, note: group.kind === 'other' ? null : group.label })),
    ),
  );
  return h(
    'div',
    { class: 'site-footer__contact', id: 'contact', tabindex: '-1' },
    h('h3', { class: 't-label t-quiet' }, 'Contact'),
    h('ul', { class: 'link-tiles link-tiles--compact' }, email, links),
  );
}
