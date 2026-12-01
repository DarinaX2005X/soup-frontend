// Project page, #/projects/<id>.
// It answers three questions first, in plain words: what this is, who it is for and whether it
// can be used today. Everything else (numbers, features, the long description, links, related
// projects and details) follows for whoever wants more. Every block is built only when its
// field has a value, so a project with three fields gets a short page, not a page of holes.
import './project/project.css';
import { getChildren, getParent, groupLinks, type Project, type Site } from '../data';
import { dataLink, dataText, h, type View } from '../dom';
import { homeHref, projectHref } from '../router';
import { createStatusChip } from '../kit';
import { block, icon, mark, projectRow } from './project/parts';
import { projectPicture } from './project/picture';
import { readinessPanel } from './project/readiness';

export function renderProject(site: Site, p: Project): View {
  const parent = getParent(site, p);
  const picture = projectPicture(p);

  // Desktop: the story on the left, the panel and the facts on the right. On a phone the
  // same pieces become one column: intro, panel, links, story, related, details.
  const content = h(
    'main',
    { class: 'pp container' },
    crumbs(parent),
    h(
      'div',
      { class: 'pp-layout' },
      h('div', { class: 'pp-main' }, intro(p, picture.tile), picture.frame, ...story(p)),
      h(
        'div',
        { class: 'pp-side' },
        readinessPanel(p),
        links(p),
        related(site, p, parent),
        details(site, p, picture.remote),
      ),
    ),
    pageEnd(site, p),
  );

  return { title: p.name, content };
}

function crumbs(parent: Project | null): HTMLElement {
  return h(
    'nav',
    { class: 'pp-crumbs', 'aria-label': 'Breadcrumb' },
    h(
      'ol',
      { class: 'pp-crumbs__list t-label' },
      h('li', {}, h('a', { class: 'pp-crumbs__home link', href: homeHref() }, icon('back'), 'All projects')),
      parent &&
        h(
          'li',
          {},
          h('span', { class: 'pp-crumbs__sep', 'aria-hidden': 'true' }, '/'),
          dataText('a', parent.name, { class: 'link', href: projectHref(parent.id) }),
        ),
    ),
  );
}

function intro(p: Project, tile: Element): HTMLElement {
  return h(
    'header',
    { class: 'pp-intro' },
    h('div', { class: 'pp-intro__tile mark-host' }, tile),
    h(
      'div',
      { class: 'pp-intro__names' },
      dataText('h1', p.name, { class: 'pp-intro__name t-title', tabindex: '-1' }),
      p.tagline && dataText('p', p.tagline, { class: 'pp-intro__tagline t-lead t-quiet t-reading' }),
    ),
    p.summary && dataText('p', p.summary, { class: 'pp-intro__summary t-lead t-reading' }),
    p.audience &&
      h(
        'div',
        { class: 'pp-intro__for t-reading' },
        h('p', { class: 't-label t-strong t-quiet' }, 'Who it is for'),
        dataText('p', p.audience, { class: 't-body' }),
      ),
  );
}

/** Numbers, features and the long description: the detail for whoever reads on. */
function story(p: Project): HTMLElement[] {
  const parts: HTMLElement[] = [];

  if (p.highlights.length > 0) {
    parts.push(
      block(
        'numbers',
        'In numbers',
        't-heading',
        h(
          'ul',
          { class: 'facts facts--large' },
          p.highlights.map((x) =>
            h(
              'li',
              { class: 'fact' },
              x.value && dataText('span', x.value, { class: 'fact__value' }),
              x.label && dataText('span', x.label, { class: 'fact__label' }),
            ),
          ),
        ),
      ),
    );
  }

  if (p.features.length > 0) {
    parts.push(
      block(
        'features',
        'What it can do',
        't-heading',
        h(
          'ul',
          { class: 'pp-features' },
          p.features.map((f) =>
            h(
              'li',
              { class: 'pp-feature' },
              f.title && dataText('h3', f.title, { class: 't-subheading' }),
              f.text && dataText('p', f.text, { class: 't-body' }),
            ),
          ),
        ),
      ),
    );
  }

  if (p.description.length > 0) {
    parts.push(
      block(
        'about',
        'About',
        't-heading',
        h(
          'div',
          { class: 'pp-about t-reading' },
          p.description.map((paragraph) => dataText('p', paragraph, { class: 't-body' })),
        ),
      ),
    );
  }

  return parts;
}

/** Links grouped by what they lead to: website, documentation, download and so on. */
function links(p: Project): HTMLElement | false {
  const groups = groupLinks(p.links);
  if (groups.length === 0) return false;
  // Only links of kinds the site has no word for: a plain list, without a label that repeats the heading.
  const body =
    groups.length === 1 && groups[0].kind === 'other'
      ? h('ul', { class: 'pp-links' }, groups[0].links.map((link) => h('li', { class: 't-body' }, externalLink(dataLink(link)))))
      : h(
          'dl',
          { class: 'pp-list' },
          groups.map((group) =>
            h(
              'div',
              { class: 'pp-list__item' },
              h('dt', { class: 't-label t-quiet' }, group.label),
              group.links.map((link) => h('dd', { class: 't-body' }, externalLink(dataLink(link)))),
            ),
          ),
        );
  return block('links', 'Links', 't-subheading', body);
}

function externalLink(element: HTMLElement): HTMLElement {
  if (element instanceof HTMLAnchorElement) {
    element.classList.add('link');
    element.append(icon('external'));
  }
  return element;
}

function related(site: Site, p: Project, parent: Project | null): HTMLElement | false {
  const children = getChildren(site, p);
  if (!parent && children.length === 0) return false;
  const group = (caption: string, projects: Project[]) =>
    h(
      'div',
      { class: 'pp-related__group' },
      h('h3', { class: 't-label t-quiet' }, caption),
      h('ul', { class: 'pp-related' }, projects.map((x) => h('li', {}, projectRow(x)))),
    );
  return block(
    'related',
    'Related projects',
    't-subheading',
    parent && group('Part of', [parent]),
    children.length > 0 && group('Includes', children),
  );
}

function details(site: Site, p: Project, remote: HTMLElement | null): HTMLElement | false {
  const rows: [string, Node][] = [];
  if (p.category) rows.push(['Category', dataText('span', p.category)]);
  if (p.license) rows.push(['License', dataText('span', p.license)]);
  if (p.tags.length > 0) {
    rows.push(['Tags', h('ul', { class: 'cluster' }, p.tags.map((tag) => h('li', {}, dataText('span', tag, { class: 'tag' }))))]);
  }
  if (p.featured) {
    rows.push(['Featured', h('span', {}, 'One of the main projects of ', dataText('span', site.company.name))]);
  }
  if (remote) rows.push(['Picture', remote]);
  return (
    rows.length > 0 &&
    block(
      'details',
      'Details',
      't-subheading',
      h(
        'dl',
        { class: 'pp-list' },
        rows.map(([term, value]) =>
          h('div', { class: 'pp-list__item' }, h('dt', { class: 't-label t-quiet' }, term), h('dd', { class: 't-body' }, value)),
        ),
      ),
    )
  );
}

/** The way on: back to every project, or straight to the next one. */
function pageEnd(site: Site, p: Project): HTMLElement {
  const count = site.projects.length;
  const next = count > 1 ? site.projects[(site.projects.indexOf(p) + 1) % count] : null;
  return h(
    'nav',
    { class: 'pp-end', 'aria-label': 'More projects' },
    // Back on the left, where its arrow points; the next project on the right, ahead.
    h(
      'div',
      { class: 'pp-end__all' },
      h('p', { class: 't-label t-strong t-quiet' }, 'More from ', dataText('span', site.company.name)),
      h('a', { class: 'btn btn--secondary', href: homeHref() }, icon('back'), count > 1 ? `All ${count} projects` : 'All projects'),
    ),
    next &&
      h(
        'div',
        { class: 'pp-end__next' },
        h('h2', { class: 't-label t-strong t-quiet', id: 'pp-next' }, 'Next project'),
        nextCard(next),
      ),
  );
}

/** The next project as the same card the home page uses, so it reads as one of the list. */
function nextCard(p: Project): HTMLElement {
  return h(
    'article',
    { class: 'card' },
    h(
      'div',
      { class: 'card__head' },
      mark(p, 'm'),
      h(
        'div',
        { class: 'card__titles' },
        h('h3', { class: 'card__name' }, dataText('a', p.name, { class: 'card__link', href: projectHref(p.id) })),
        h('div', { class: 'status-line' }, createStatusChip(p.status), p.statusNote && dataText('span', p.statusNote, { class: 'status-note' })),
      ),
    ),
    p.summary && dataText('p', p.summary, { class: 'card__summary' }),
  );
}
