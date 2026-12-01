// The footer is a place, not a line of links. The company's whole family of marks stands on
// its edge (the company first, featured projects taller, archived ones grey); below, on the
// darker ground, the company's about text in full, its email and its links by kind.
// Every part appears only when the data has it, so a company with nothing but a name still
// gets a finished footer.

import { groupLinks, type Company, type Link, type Project, type Site } from '../data';
import { dataLink, dataText, h } from '../dom';
import { companyMarkSVG, createProjectMark, emptyMarkSVG, pixelIcon } from '../kit';
import { kitElement, reducedMotion } from './kitDom';

/** Marks after this one start their greeting together, so the wave stays short with 40 projects. */
const LAST_DELAYED_MARK = 12;

export function createFooter(site: Site): HTMLElement {
  const { company } = site;
  const contact = contactColumn(company);
  const parade = createParade(site);

  return h(
    'footer',
    { class: 'site-footer' },
    h('div', { class: 'container' }, parade),
    h(
      'div',
      { class: 'site-footer__ground' },
      h(
        'div',
        { class: 'container site-footer__grid' },
        h(
          'div',
          { class: 'site-footer__about' },
          company.name &&
            h(
              'div',
              { class: 'site-footer__company' },
              kitElement(companyMarkSVG(company.name, { className: 'mark--m' })),
              dataText('h2', company.name, { class: 't-heading' }),
            ),
          company.about.map((paragraph) => dataText('p', paragraph, { class: 't-body t-reading' })),
        ),
        contact,
      ),
    ),
  );
}

function contactColumn(company: Company): HTMLElement | null {
  const groups = groupLinks(company.links);
  if (!company.email && groups.length === 0) return null;
  return h(
    'div',
    { class: 'site-footer__contact' },
    company.email &&
      h(
        'div',
        { class: 'site-footer__group site-footer__email' },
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

/**
 * The footer for the screen where the data did not load: the same ground, with empty tiles
 * standing where the marks of the projects would be. Decorative only.
 */
export function createEmptyGround(): HTMLElement {
  const sizes = ['mark--m', 'mark--s', 'mark--s'];
  return h(
    'div',
    { class: 'site-footer', 'aria-hidden': 'true' },
    h(
      'div',
      { class: 'container' },
      h('div', { class: 'site-footer__parade site-footer__parade--empty' }, sizes.map((size) => kitElement(emptyMarkSVG({ className: size })))),
    ),
    h('div', { class: 'site-footer__ground' }),
  );
}

/**
 * The row of marks on the footer's edge. Decorative (the same projects are listed with names
 * on the page), so it is hidden from screen readers. When it scrolls into view the sprites
 * step once in a short wave, and each one steps under the pointer.
 */
function createParade(site: Site): HTMLElement {
  const tile = (mark: Element, index: number) => {
    const host = h('span', { class: 'mark-host' }, mark);
    host.style.setProperty('--i', String(Math.min(index, LAST_DELAYED_MARK)));
    return host;
  };
  const projectTile = (p: Project) => {
    const classes = [p.featured ? 'mark--m' : 'mark--s', p.status.kind === 'archived' ? 'mark--muted' : ''];
    return createProjectMark(p.id, p.name, { className: classes.join(' ') });
  };

  const parade = h(
    'div',
    { class: 'site-footer__parade', 'aria-hidden': 'true' },
    tile(kitElement(companyMarkSVG(site.company.name, { className: 'mark--m' })), 0),
    site.projects.map((p, i) => tile(projectTile(p), i + 1)),
  );

  if (!reducedMotion() && 'IntersectionObserver' in window) {
    // Greets every time the footer comes into view, then rests on the first frame.
    new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) parade.classList.add('is-awake');
    }).observe(parade);
    parade.addEventListener('animationend', (event) => {
      if ((event.target as Element).closest('.mark-host')?.matches(':last-child')) parade.classList.remove('is-awake');
    });
  }
  return parade;
}
